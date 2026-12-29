import Gtk from 'gi://Gtk'
import GObject from 'gi://GObject'
import GLib from 'gi://GLib'
import Pango from 'gi://Pango'
import { gettext as _ } from 'gettext'

import * as utils from './utils.js'
import { SpeechClient } from './neural-speech.js'

const searchable = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
const voiceLabel = ({ name, lang }) => lang ? `${name} (${lang})` : name
const voiceFilter = query => {
    // First term anchors to the language-leading voice name or language code.
    // Remaining space/plus-separated terms match anywhere, as conjunctions.
    const [prefix, ...terms] = searchable(query).split(/[\s+]+/).filter(Boolean)
    if (!prefix) return () => true
    return voice => (searchable(voice.name).startsWith(prefix)
        || searchable(voice.lang ?? '').startsWith(prefix))
        && terms.every(term => searchable(voiceLabel(voice)).includes(term))
}
const voiceFactory = wrap => {
    const factory = new Gtk.SignalListItemFactory()
    factory.connect('setup', (_, item) => {
        item.child = new Gtk.Label({ xalign: 0, wrap, wrap_mode: Pango.WrapMode.WORD_CHAR,
            max_width_chars: 44, ellipsize: wrap ? Pango.EllipsizeMode.NONE : Pango.EllipsizeMode.END })
    })
    factory.connect('bind', (_, item) => {
        const label = item.item?.string ?? ''
        item.child.label = label
        item.child.tooltip_text = label
    })
    return factory
}

GObject.registerClass({
    GTypeName: 'FoliateTTSBox',
    Template: pkg.moduleuri('ui/tts-box.ui'),
    Signals: {
        'init': { return_type: GObject.TYPE_JSOBJECT },
        'start': { return_type: GObject.TYPE_JSOBJECT },
        'resume': { return_type: GObject.TYPE_JSOBJECT },
        'seek-paragraph': {
            param_types: [GObject.TYPE_STRING, GObject.TYPE_BOOLEAN, GObject.TYPE_BOOLEAN],
            return_type: GObject.TYPE_JSOBJECT,
        },
        'backward': { return_type: GObject.TYPE_JSOBJECT },
        'forward': { return_type: GObject.TYPE_JSOBJECT },
        'peek-next': { return_type: GObject.TYPE_JSOBJECT },
        'backward-paused': {},
        'forward-paused': {},
        'highlight': {
            param_types: [GObject.TYPE_STRING],
            return_type: GObject.TYPE_JSOBJECT,
        },
        'next-section': { return_type: GObject.TYPE_JSOBJECT },
        'utterance-begin': { return_type: GObject.TYPE_JSOBJECT },
        'narration-inactive': {},
        'voice-changed': {},
    },
    InternalChildren: [
        'tts-rate-scale', 'tts-pitch-scale', 'tts-voice-dropdown', 'tts-module-dropdown',
        'media-buttons', 'play-button', 'stop-button', 'show-other-engines',
        'tts-voice-filter-box', 'tts-voice-search', 'tts-voice-count',
    ],
}, class extends Gtk.Box {
    #ssip = new SpeechClient()
    #generation = 0
    #closed = false
    #state = 'stopped'
    #voices = []
    #visibleVoices = []
    #selectedVoice = null
    #modules = []
    #allModules = []
    #suppressModuleNotify = false
    #suppressVoiceNotify = false
    #loadingVoices = null
    #ready = false
    #settings = utils.settings('narration')
    #settingQueue = Promise.resolve()
    #seekQueue = Promise.resolve()
    #seekEpoch = 0
    #retained = null
    defaultWidget = this._play_button
    constructor(params) {
        super(params)
        this.insert_action_group('tts', utils.addMethods(this, {
            actions: ['play', 'backward', 'forward', 'stop'],
        }))
        utils.setDirection(this._media_buttons, Gtk.TextDirection.LTR)

        this.#connectScale(this._tts_rate_scale, 'rate', this.#ssip.setRate.bind(this.#ssip))
        this.#connectScale(this._tts_pitch_scale, 'pitch', this.#ssip.setPitch.bind(this.#ssip))
        this.state = 'stopped'
        this._tts_voice_dropdown.factory = voiceFactory(false)
        this._tts_voice_dropdown.list_factory = voiceFactory(true)
        this._tts_voice_search.connect('search-changed', () => {
            if (!this.#suppressVoiceNotify) this.#updateVoiceChoices()
        })

        // Voice selection: the dropdown is populated lazily via loadVoices()
        // when the Narration popover is first shown, so SSIP is not
        // initialized at application startup for users who never use TTS.
        this._tts_voice_dropdown.connect('notify::selected', dropdown => {
            if (this.#suppressVoiceNotify) return
            const voice = this.#visibleVoices[dropdown.selected]
            if (!voice) return
            dropdown.sensitive = false
            this._tts_voice_search.sensitive = false
            this.#changeSetting(async () => {
                await this.#selectVoice(voice)
                this.#selectedVoice = voice
                const currentModule = this.#modules[this._tts_module_dropdown.selected]
                if (currentModule) this.#settings?.set_string('output-module', currentModule)
                this.#settings?.set_string('voice-name', voice.name)
                this.#settings?.set_string('voice-language', voice.lang ?? '')
            }, false)
                .then(ok => { if (ok && !this.#closed) this.emit('voice-changed') })
                .finally(() => { dropdown.sensitive = true; this._tts_voice_search.sensitive = true })
        })
        this._tts_module_dropdown.connect('notify::selected', dropdown => {
            if (this.#suppressModuleNotify) return
            const module = this.#modules[dropdown.selected]
            if (module) this.#switchModule(module)
        })
        this._show_other_engines.connect('toggled', toggle => {
            if (this.#suppressModuleNotify) return
            const current = this.#modules[this._tts_module_dropdown.selected]
            const next = this.#setModuleChoices(current, toggle.active)
            if (next && next !== current) this.#switchModule(next)
        })
    }
    #isExtraEngine(name) {
        return ['espeak-ng', 'openjtalk', 'dummy'].includes(name)
            || (this.#allModules.includes('espeak-ng-mbrola')
                && ['espeak-ng-mbrola-generic', 'espeak-mbrola-generic'].includes(name))
    }
    #hasCompactAlternative() {
        return this.#allModules.some(m => this.#isExtraEngine(m))
            && this.#allModules.some(m => !this.#isExtraEngine(m))
    }
    #setModuleChoices(current, showAll) {
        const hide = this.#hasCompactAlternative() && !showAll
        this.#modules = this.#allModules.filter(m => !hide || !this.#isExtraEngine(m))
        const next = this.#modules.includes(current) ? current
            : this.#modules.includes('espeak-ng-mbrola') ? 'espeak-ng-mbrola'
                : this.#modules.find(m => m !== 'dummy') ?? this.#modules[0]
        const suppressed = this.#suppressModuleNotify
        this.#suppressModuleNotify = true
        try {
            this._show_other_engines.visible = this.#hasCompactAlternative()
            this._show_other_engines.active = showAll
            this._tts_module_dropdown.model = Gtk.StringList.new(this.#modules.map(name => this.#ssip.moduleLabel(name)))
            const index = this.#modules.indexOf(next)
            this._tts_module_dropdown.selected = index < 0 ? Gtk.INVALID_LIST_POSITION : index
        } finally { this.#suppressModuleNotify = suppressed }
        return next
    }
    #switchModule(module) {
        const widgets = [this._tts_module_dropdown, this._tts_voice_dropdown, this._show_other_engines, this._tts_voice_search]
        for (const widget of widgets) widget.sensitive = false
        this.#changeSetting(async () => {
            await this.#ssip.setOutputModule(module)
            this.#settings?.set_string('output-module', module)
            this.#settings?.set_string('voice-name', '')
            this.#settings?.set_string('voice-language', '')
            await this.#refreshVoices()
            this.#applyCapabilities()
        }, false).then(async ok => {
            if (!ok && !this.#closed) {
                try {
                    const current = await this.#ssip.getOutputModule()
                    this.#setModuleChoices(current, this.#isExtraEngine(current) || this._show_other_engines.active)
                    await this.#refreshVoices(true)
                    this.#applyCapabilities()
                } catch (e) { console.debug(e) }
            }
        }).finally(() => {
            for (const widget of widgets) widget.sensitive = true
        })
    }
    // Populate the voice dropdown from the synthesis voices registered in
    // Speech Dispatcher. Idempotent and safe to call multiple times.
    loadVoices() {
        if (this.#ready) return Promise.resolve()
        if (this.#loadingVoices) return this.#loadingVoices
        this.#loadingVoices = this.#restoreSettings().then(() => {
            this.#ready = true
        }).finally(() => { this.#loadingVoices = null })
        return this.#loadingVoices
    }
    async #restoreSettings() {
        const widgets = [this._tts_module_dropdown, this._tts_voice_dropdown,
            this._tts_rate_scale, this._tts_pitch_scale, this._show_other_engines, this._tts_voice_search]
        for (const widget of widgets) widget.sensitive = false
        this.#suppressModuleNotify = true
        try {
            const modules = this.#allModules = await this.#ssip.listOutputModules()
            let current = await this.#ssip.getOutputModule()
            const savedModule = this.#settings?.get_string('output-module') ?? ''
            // Match installed modules, never force a module that disappeared.
            if (savedModule && modules.includes(savedModule) && savedModule !== current) {
                try {
                    await this.#ssip.setOutputModule(savedModule)
                    current = savedModule
                } catch (e) { console.debug(e) }
            }
            // Keep the normal picker compact where a preferred engine exists.
            // Preserve explicit advanced choices and all engines on systems
            // without a preferred alternative. No speech packages are removed.
            const showAll = savedModule !== '' && current === savedModule && this.#isExtraEngine(savedModule)
            const next = this.#setModuleChoices(current, showAll)
            if (next && next !== current) {
                try {
                    await this.#ssip.setOutputModule(next)
                    current = next
                } catch (e) {
                    console.debug(e)
                    this.#setModuleChoices(current, true)
                }
            }
            // A saved voice is meaningful only in its original engine.
            await this.#refreshVoices(savedModule !== '' && current === savedModule)
            await this.#ssip.setRate(Math.trunc(this._tts_rate_scale.get_value()))
            await this.#ssip.setPitch(Math.trunc(this._tts_pitch_scale.get_value()))
        } finally {
            this.#suppressModuleNotify = false
            for (const widget of widgets) widget.sensitive = true
            this.#applyCapabilities()
        }
    }
    #applyCapabilities() {
        const { rate, pitch } = this.#ssip.capabilities()
        this._tts_rate_scale.sensitive = rate
        this._tts_pitch_scale.sensitive = pitch
    }
    async #selectVoice(voice) {
        if (voice.lang) await this.#ssip.setLanguage(voice.lang)
        await this.#ssip.setVoice(voice.name)
    }
    #updateVoiceChoices() {
        // Filtering must not select or persist a different voice. Store the
        // actual selection independently of the visible filtered indices.
        this.#visibleVoices = this.#voices.filter(voiceFilter(this._tts_voice_search.text))
        const old = this.#suppressVoiceNotify
        this.#suppressVoiceNotify = true
        try {
            this._tts_voice_dropdown.model = Gtk.StringList.new(this.#visibleVoices.map(voiceLabel))
            const index = this.#visibleVoices.indexOf(this.#selectedVoice)
            this._tts_voice_dropdown.selected = index < 0 ? Gtk.INVALID_LIST_POSITION : index
            this._tts_voice_count.label = `${this.#visibleVoices.length} / ${this.#voices.length}`
        } finally { this.#suppressVoiceNotify = old }
    }
    async #refreshVoices(restore = false) {
        const voices = await this.#ssip.listSynthesisVoices()
        this.#voices = voices
        this.#selectedVoice = null
        this.#suppressVoiceNotify = true
        try {
            this._tts_voice_search.text = ''
            this._tts_voice_filter_box.visible = voices.length > 8
            if (restore) {
                const name = this.#settings?.get_string('voice-name') ?? ''
                const lang = this.#settings?.get_string('voice-language') ?? ''
                const voice = voices.find(v => v.name === name && (v.lang ?? '') === lang)
                if (voice) {
                    try { await this.#selectVoice(voice); this.#selectedVoice = voice }
                    catch (e) { console.debug(e) }
                }
            }
            this.#updateVoiceChoices()
        } finally { this.#suppressVoiceNotify = false }
    }
    #releaseRetained() {
        const held = this.#retained
        this.#retained = null
        held?.release()
        return !!held
    }
    #changeSetting(change, autoResume = true) {
        const retained = this.#releaseRetained()
        const generation = ++this.#generation
        const resume = this.state === 'playing'
        if (resume) this.state = 'paused'
        const stopped = resume || retained ? this.#ssip.stop() : Promise.resolve()
        const operation = this.#settingQueue.then(async () => {
            await stopped
            if (this.#closed) return false
            await this.loadVoices()
            if (this.#closed) return false
            await change()
            return true
        })
        // Serialize engine/language/voice transactions, even if a user
        // changes another setting before the first transaction finishes.
        this.#settingQueue = operation.catch(() => {})
        return operation.then(ok => {
            if (ok && resume && autoResume && this.#current(generation)) this.start()
            return ok
        }).catch(e => { if (this.#current(generation)) this.error(e); return false })
    }
    #connectScale(scale, key, f) {
        scale.set_value(this.#settings?.get_int(key) ?? 0)
        scale.connect('value-changed', scale => {
            const value = Math.trunc(scale.get_value())
            this.#settings?.set_int(key, value)
            if (this.#ready || this.#loadingVoices) this.#changeSetting(() => f(value))
        })
        const reset = new Gtk.GestureClick({ button: 3,
            propagation_phase: Gtk.PropagationPhase.CAPTURE })
        reset.connect('pressed', gesture => {
            scale.set_value(0)
            gesture.set_state(Gtk.EventSequenceState.CLAIMED)
        })
        scale.add_controller(reset)
    }
    #current(generation) {
        return !this.#closed && generation === this.#generation
    }
    get state() {
        return this.#state
    }
    // Public accessor so the navbar's quick play/pause button can mirror
    // the popover play button's icon-name via GObject property binding.
    get playButton() {
        return this._play_button
    }
    get stopButton() { return this._stop_button }
    set state(state) {
        const wasPlaying = this.#state === 'playing'
        this.#state = state
        if (wasPlaying && state !== 'playing') this.emit('narration-inactive')
        this._play_button.icon_name = state === 'playing'
            ? 'media-playback-pause-symbolic'
            : 'media-playback-start-symbolic'
        this._stop_button.sensitive = state !== 'stopped'
    }
    async #init(generation, preserveLookahead = false) {
        await this.#settingQueue
        if (!this.#current(generation)) return false
        await this.loadVoices()
        if (!this.#current(generation)) return false
        await this.#ssip.stop(preserveLookahead)
        if (!this.#current(generation)) return false
        await this.emit('init')
        return this.#current(generation)
    }
    async #speak(ssml, generation, allowSectionAdvance = false) {
        ssml = await ssml
        if (!this.#current(generation) || this.state !== 'playing') return
        if (!ssml) {
            // Do not turn pages in search of speech on start/resume or
            // when switching voices. Only a completed utterance may
            // advance to a genuinely different section, at most once.
            if (allowSectionAdvance && await this.emit('next-section') && this.#current(generation))
                this.#begin(() => this.emit('start'))
            else if (this.#current(generation)) this.stop()
            return
        }
        let lookahead
        if (this.#ssip.supportsLookahead) {
            try { lookahead = await this.emit('peek-next') }
            catch { /* Speculative text must never block ordinary speech. */ }
            if (!this.#current(generation) || this.state !== 'playing') return
        }
        const iter = await this.#ssip.speak(ssml, lookahead)
        let state, beginAt = 0, marked = false
        for await (const { mark, code } of iter) {
            if (this.#retained?.generation === generation) await this.#retained.gate
            if (!this.#current(generation) || this.state !== 'playing') break
            if (code === '701') {
                beginAt = GLib.get_monotonic_time()
                // Optional marker painting must not delay receipt of END: an
                // instant/unsupported utterance must still fail closed.
                this.emit('utterance-begin')?.catch(console.error)
            }
            if (mark) {
                marked = true
                await this.emit('highlight', mark)
            } else state = code
        }
        if (this.#retained?.generation === generation) await this.#retained.gate
        if (!this.#current(generation) || this.state !== 'playing') return
        if (state === '702') {
            // Some output engines acknowledge unsupported language or an
            // empty synthesis with an immediate END. Fail closed rather
            // than silently chewing through the entire book.
            const elapsed = GLib.get_monotonic_time() - beginAt
            if (!marked && (!beginAt || elapsed < 100000)) {
                this.stop()
                return
            }
            this.#begin(() => this.emit('forward'), true)
        } else this.stop()
    }
    #begin(source, allowSectionAdvance = false) {
        this.#releaseRetained()
        const generation = ++this.#generation
        this.state = 'playing'
        this.#seekQueue.then(() => this.#init(generation, allowSectionAdvance)).then(ready => ready && this.#speak(source(), generation, allowSectionAdvance))
            .catch(e => { if (this.#current(generation)) this.error(e) })
    }
    speak(ssml) { this.#begin(() => ssml) }
    play() {
        if (this.state !== 'playing') this.start()
        else this.pause()
    }
    async start() {
        const held = this.#retained
        if (held) {
            if (held.resuming) return
            held.resuming = true
            const retained = await held.pause
            if (this.#closed || this.state !== 'paused') return
            if (this.#retained !== held
                && (!held.fallback || this.#generation !== held.generation + 1)) return
            if (this.#retained === held && retained) {
                const resumed = await this.#ssip.resumeRetained()
                if (this.#retained !== held || this.state !== 'paused') return
                if (resumed) {
                    this.state = 'playing'
                    this.#releaseRetained()
                    // Repaint the same truthful paragraph anchor; no new
                    // synthesis, iterator navigation, or fake word position.
                    this.emit('utterance-begin')?.catch(console.error)
                    return
                }
                this.#releaseRetained()
            }
        }
        const resume = this.state === 'paused'
        this.#begin(() => this.emit(resume ? 'resume' : 'start'))
    }
    pause() {
        if (this.state !== 'playing') return
        if (!this.#ssip.isLocal) {
            const generation = ++this.#generation
            this.state = 'paused'
            return this.#ssip.stop().catch(e => { if (this.#current(generation)) this.error(e) })
        }
        const generation = this.#generation
        const held = { generation, resuming: false }
        held.gate = new Promise(resolve => held.release = resolve)
        this.#retained = held
        this.state = 'paused'
        held.pause = this.#ssip.pauseRetained().then(async ok => {
            if (this.#retained !== held) return false
            if (ok) return true
            // A legacy provider, cold start or completed utterance cannot
            // retain its PCM. Preserve the established paragraph fallback.
            ++this.#generation
            held.fallback = true
            this.#releaseRetained()
            await this.#ssip.stop()
            return false
        }).catch(e => {
            if (this.#retained === held) {
                ++this.#generation
                this.#releaseRetained()
                this.error(e)
            }
            return false
        })
        return held.pause
    }
    stop() {
        this.#releaseRetained()
        const generation = ++this.#generation
        ++this.#seekEpoch
        this.state = 'stopped'
        return this.#ssip.stop().catch(e => { if (this.#current(generation)) this.error(e) })
    }
    #seek(direction) {
        this.#releaseRetained()
        const playing = this.state === 'playing'
        const fresh = this.state === 'stopped'
        const generation = ++this.#generation
        const epoch = this.#seekEpoch
        if (!playing) this.state = 'paused'
        const valid = () => !this.#closed && epoch === this.#seekEpoch
        const operation = this.#seekQueue.then(async () => {
            if (!valid()) return
            await this.#settingQueue
            if (!valid()) return
            if (playing) await this.loadVoices()
            await this.#ssip.stop()
            if (!valid()) return
            // Serialize position changes, so rapid alternating skips each
            // advance the logical iterator once. Only the latest can speak.
            const ssml = await this.emit('seek-paragraph', direction, fresh, !playing)
            if (playing && this.#current(generation))
                this.#speak(ssml, generation).catch(e => {
                    if (this.#current(generation)) this.error(e)
                })
        })
        this.#seekQueue = operation.catch(e => {
            if (this.#current(generation)) this.error(e)
        })
        return this.#seekQueue
    }
    backward() { return this.#seek('backward') }
    forward() { return this.#seek('forward') }
    error(e) {
        this.#releaseRetained()
        this.state = 'stopped'
        console.error(e)
        this.root.error(_('Text-to-Speech Error'), this.#ssip.isLocal
            ? String(e?.message ?? e)
            : _('Make sure Speech Dispatcher is installed and working on your system'))
    }
    kill() {
        if (this.#closed) return Promise.resolve()
        this.#closed = true
        this.#releaseRetained()
        ++this.#seekEpoch
        ++this.#generation
        this.state = 'stopped'
        this.emit = () => {}
        return this.#ssip.close().catch(e => console.error(e))
    }
})


GObject.registerClass({
    GTypeName: 'FoliateMediaOverlayBox',
    Template: pkg.moduleuri('ui/media-overlay-box.ui'),
    Properties: utils.makeParams({
        'rate': 'double',
        'volume': 'double',
    }),
    Signals: {
        'start': {},
        'pause': {},
        'resume': {},
        'stop': {},
        'backward': {},
        'forward': {},
    },
    InternalChildren: [
        'volume-scale',
        'media-buttons', 'play-button',
    ],
}, class extends Gtk.Box {
    #state = 'stopped'
    defaultWidget = this._play_button
    constructor(params) {
        super(params)
        this.set_property('rate', 1)
        const actionGroup = utils.addMethods(this, {
            actions: ['play', 'backward', 'forward', 'stop'],
        })
        utils.addPropertyActions(this, ['rate'], actionGroup)
        this.insert_action_group('media-overlay', actionGroup)

        utils.setDirection(this._media_buttons, Gtk.TextDirection.LTR)

        // GtkScale, y u no implement GtkActionable?
        this._volume_scale.connect('value-changed', scale =>
            this.set_property('volume', scale.get_value()))
    }
    get state() {
        return this.#state
    }
    set state(state) {
        this.#state = state
        this._play_button.icon_name = state === 'playing'
            ? 'media-playback-pause-symbolic'
            : 'media-playback-start-symbolic'
    }
    play() {
        if (this.#state !== 'playing') this.start()
        else this.pause()
    }
    start() {
        if (this.state === 'paused') this.emit('resume')
        else this.emit('start')
        this.state = 'playing'
    }
    pause() {
        this.state = 'paused'
        this.emit('pause')
    }
    stop() {
        this.state = 'stopped'
        this.emit('stop')
    }
    backward() {
        if (this.state === 'stopped') this.state = 'playing'
        this.emit('backward')
    }
    forward() {
        if (this.state === 'stopped') this.state = 'playing'
        this.emit('forward')
    }
})
