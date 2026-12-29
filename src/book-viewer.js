import Gtk from 'gi://Gtk'
import Adw from 'gi://Adw'
import GLib from 'gi://GLib'
import Gio from 'gi://Gio'
import GObject from 'gi://GObject'
import WebKit from 'gi://WebKit'
import Gdk from 'gi://Gdk'
import Pango from 'gi://Pango'
import { gettext as _ } from 'gettext'

import * as utils from './utils.js'
import * as format from './format.js'
import { WebView, legacyHyperlinkAuditingSettings } from './webview.js'

import './toc.js'
import './search.js'
import './navbar.js'
import { AnnotationPopover, importAnnotations, exportAnnotations } from './annotations.js'
import { SelectionPopover } from './selection-tools.js'
import { ImageViewer } from './image-viewer.js'
import { formatLanguageMap, formatAuthors, makeBookInfoWindow } from './book-info.js'
import { themes, invertTheme, themeCssProvider } from './themes.js'
import { dataStore, BookData } from './data.js'
import { resolveBookIdentity } from './book-identity.js'

// for use in the WebView
const uiText = {
    loc: _('Loc. %s of %s'),
    page: _('Page %s of %s'),
    pageWithoutTotal: _('Page %s'),
    close: _('Close'),
    references: {
        'footnote': _('Footnote'),
        'footnote-go': _('Go to Footnote'),
        'endnote': _('Endnote'),
        'endnote-go': _('Go to Endnote'),
        'note': _('Note'),
        'note-go': _('Go to Note'),
        'glossary': _('Definition'),
        'glossary-go': _('Go to Definition'),
        'biblioentry': _('Bibliography'),
        'biblioentry-go': _('Go to Bibliography'),
    },
}

const userStylesheet = utils.readFile(Gio.File.new_for_path(
    pkg.configpath('user-stylesheet.css')))

const ViewSettings = utils.makeDataClass('FoliateViewSettings', {
    'brightness': 'double',
    'line-height': 'double',
    'justify': 'boolean',
    'hyphenate': 'boolean',
    'gap': 'double',
    'max-inline-size': 'uint',
    'max-block-size': 'uint',
    'max-column-count': 'uint',
    'scrolled': 'boolean',
    'animated': 'boolean',
    'invert': 'boolean',
    'theme': 'string',
    'autohide-cursor': 'boolean',
    'override-font': 'boolean',
    'show-reading-marker': 'boolean',
    'keep-awake-maximized': 'boolean',
})

const FontSettings = utils.makeDataClass('FoliateFontSettings', {
    'serif': 'string',
    'sans-serif': 'string',
    'monospace': 'string',
    'default': 'uint',
    'default-size': 'double',
    'minimum-size': 'double',
    'weight': 'uint',
})

const getFamily = str => Pango.FontDescription.from_string(str).get_family()

const ViewPreferencesWindow = GObject.registerClass({
    GTypeName: 'FoliateViewPreferencesWindow',
    Template: pkg.moduleuri('ui/view-preferences-window.ui'),
    Properties: utils.makeParams({
        'font-settings': 'object',
        'view-settings': 'object',
    }),
    InternalChildren: [
        'default-font', 'override-font', 'font-weight',
        'serif-font', 'sans-serif-font', 'monospace-font',
        'default-font-size', 'minimum-font-size',
        'line-height', 'justify', 'hyphenate', 'gap',
        'max-inline-size', 'max-block-size', 'max-column-count',
        'theme-flow-box',
        'reduce-animation',
        'show-reading-marker', 'keep-awake-maximized', 'space-playback',
    ],
}, class extends Adw.PreferencesDialog {
    constructor(params) {
        super(params)
        // GtkFontChooserWidget can abort in font filtering when Pango returns
        // a missing face (upstream #1450/#1526). These settings choose only a
        // family, so a searchable plain-family list avoids face enumeration
        // and font-preview shaping in the GTK chooser.
        const fontSettings = this.font_settings
        const releases = []
        const release = () => {
            for (const fn of releases.splice(0)) fn()
        }
        this.connect('closed', release)
        this.connect('destroy', release)
        const names = new Set(['Serif', 'Sans', 'Monospace',
            ...this.get_pango_context().list_families().map(family => family.get_name())])
        const bindings = [['serif', this._serif_font],
            ['sans-serif', this._sans_serif_font], ['monospace', this._monospace_font]]
        for (const [key] of bindings) {
            const family = getFamily(fontSettings[key.replaceAll('-', '_')])
            if (family) names.add(family)
        }
        const families = [...names].sort((a, b) => a.localeCompare(b))
        const familyModel = Gtk.StringList.new(families)
        for (const [key, dropdown] of bindings) {
            const property = key.replaceAll('-', '_')
            dropdown.model = familyModel
            dropdown.expression = Gtk.PropertyExpression.new(Gtk.StringObject.$gtype, null, 'string')
            let syncing = false
            const sync = () => {
                syncing = true
                const family = getFamily(fontSettings[property])
                let index = families.indexOf(family)
                if (family && index < 0) {
                    index = families.length
                    families.push(family)
                    familyModel.append(family)
                }
                dropdown.selected = index < 0 ? Gtk.INVALID_LIST_POSITION : index
                syncing = false
            }
            sync()
            dropdown.connect('notify::selected-item', () => {
                const family = dropdown.selected_item?.get_string()
                if (syncing || !family || family === getFamily(fontSettings[property])) return
                const description = new Pango.FontDescription()
                description.set_family(family)
                fontSettings[property] = description.to_string()
            })
            const handler = fontSettings.connect('notify::' + key, sync)
            releases.push(() => fontSettings.disconnect(handler))
        }
        this.font_settings.bindProperties({
            'default': [this._default_font, 'selected'],
            'default-size': [this._default_font_size, 'value'],
            'minimum-size': [this._minimum_font_size, 'value'],
            'weight': [this._font_weight, 'selected'],
        })
        this.viewSettings.bindProperties({
            'line-height': [this._line_height, 'value'],
            'justify': [this._justify, 'active'],
            'hyphenate': [this._hyphenate, 'active'],
            'gap': [this._gap, 'value'],
            'max-inline-size': [this._max_inline_size, 'value'],
            'max-block-size': [this._max_block_size, 'value'],
            'max-column-count': [this._max_column_count, 'value'],
            'animated': [this._reduce_animation, 'active', true],
            'override-font': [this._override_font, 'active'],
            'show-reading-marker': [this._show_reading_marker, 'active'],
            'keep-awake-maximized': [this._keep_awake_maximized, 'active'],
        })

        utils.settings('narration')?.bind('space-playback', this._space_playback,
            'active', Gio.SettingsBindFlags.DEFAULT)

        const actionGroup = utils.addPropertyActions(this.viewSettings, ['theme'])
        this.insert_action_group('view-settings', actionGroup)
        let group = null
        for (const theme of themes) {
            const widget = new Gtk.Box({ spacing: 6 })
            const check = new Gtk.CheckButton({
                group,
                action_name: 'view-settings.theme',
                action_target: new GLib.Variant('s', theme.name),
            })
            group ??= check
            const label = new Gtk.Label({
                label: theme.label,
                hexpand: true,
            })
            widget.append(check)
            widget.append(label)
            widget.add_css_class(theme.id)
            widget.add_css_class('card')
            this._theme_flow_box.append(widget)
        }
        const styleManager = Adw.StyleManager.get_default()
        if (styleManager.dark) this.add_css_class('is-dark')
        const handler = styleManager.connect('notify::dark', ({ dark }) => {
            if (dark) this.add_css_class('is-dark')
            else this.remove_css_class('is-dark')
        })
        releases.push(() => styleManager.disconnect(handler))
    }
})

GObject.registerClass({
    GTypeName: 'FoliateBookView',
    Signals: {
        'book-ready': { param_types: [GObject.TYPE_JSOBJECT] },
        'manual-navigation': {},
        'narration-position': { param_types: [GObject.TYPE_JSOBJECT] },
        'media-overlay-state': { param_types: [GObject.TYPE_JSOBJECT] },
        'book-error': { param_types: [GObject.TYPE_JSOBJECT] },
        'dialog-open': { param_types: [GObject.TYPE_JSOBJECT] },
        'dialog-close': { param_types: [GObject.TYPE_JSOBJECT] },
        'relocate': { param_types: [GObject.TYPE_JSOBJECT] },
        'external-link': { param_types: [GObject.TYPE_JSOBJECT] },
        'selection': { param_types: [GObject.TYPE_JSOBJECT] },
        'create-overlay': { param_types: [GObject.TYPE_JSOBJECT] },
        'add-annotation': { param_types: [GObject.TYPE_JSOBJECT] },
        'delete-annotation': { param_types: [GObject.TYPE_JSOBJECT] },
        'show-image': { param_types: [GObject.TYPE_JSOBJECT] },
        'reading-marker-set': { param_types: [GObject.TYPE_JSOBJECT] },
        'reading-marker-clear': { param_types: [GObject.TYPE_JSOBJECT] },
        'show-selection': {
            param_types: [GObject.TYPE_JSOBJECT],
            return_type: GObject.TYPE_JSOBJECT,
        },
    },
}, class extends Gtk.Overlay {
    #path
    #webView = utils.connect(new WebView({
        settings: new WebKit.Settings({
            enable_write_console_messages_to_stdout: true,
            enable_developer_extras: true,
            enable_back_forward_navigation_gestures: false,
            ...legacyHyperlinkAuditingSettings(),
            enable_html5_database: false,
            enable_html5_local_storage: false,
            enable_smooth_scrolling: false,
        }),
        // needed for playing media overlay
        website_policies: new WebKit.WebsitePolicies({
            autoplay: WebKit.AutoplayPolicy.ALLOW,
        }),
    }), {
        'run-file-chooser': (_, req) =>
            (req.select_files([encodeURI(this.#path)]), true),
        'context-menu': this.#contextMenu.bind(this),
    })
    #bookReady = false
    #pinchFactor = 1
    #dialogOpened = false
    #closed = false
    #styleHandlers = []
    #zoomSettings = utils.settings('viewer.view')
    fontSettings = new FontSettings({
        'serif': 'Serif 12',
        'sans-serif': 'Sans 12',
        'monospace': 'Monospace 12',
        'default': 'serif',
        'default-size': 16,
    })
    viewSettings = new ViewSettings({
        'brightness': 1,
        'line-height': 1.5,
        'justify': true,
        'hyphenate': true,
        'gap': 0.06,
        'max-inline-size': 720,
        'max-block-size': 1440,
        'max-column-count': 2,
        'scrolled': false,
        'animated': true,
        'show-reading-marker': false,
        'keep-awake-maximized': false,
    })
    constructor(params) {
        super(params)
        this.child = this.#webView
        const initSelection = this.#webView.provide('showSelection', payload =>
            this.emit('show-selection', payload))
        this.#webView.registerHandler('viewer', payload => {
            if (payload.type === 'ready') {
                this.#exec('init', { uiText })
                initSelection()
            }
            else if (payload.type === 'pinch-zoom') this.#pinchFactor = payload.scale
            else if (payload.type === 'manual-navigation') this.emit('manual-navigation')
            else if (payload.type === 'history-index-change') {
                this.actionGroup.lookup_action('back').enabled = payload.canGoBack
                this.actionGroup.lookup_action('forward').enabled = payload.canGoForward
            }
            else this.emit(payload.type, payload)
        })
        this.connect('book-ready', () => this.#bookReady = true)
        this.connect('dialog-open', () => this.#dialogOpened = true)
        this.connect('dialog-close', () => this.#dialogOpened = false)

        // handle scroll events
        let isDiscrete = true, dxLast, dyLast
        const scrollPageAsync = utils.debounce((dx, dy) => {
            if (this.#closed || this.#dialogOpened) return
            if (Math.abs(dx) > Math.abs(dy)) {
                if (dx > 0) return this.goRight()
                else if (dx < 0) return this.goLeft()
            } else {
                if (dy > 0) return this.next()
                else if (dy < 0) return this.prev()
            }
        }, 100, true)
        this.#webView.add_controller(utils.connect(new Gtk.EventControllerScroll({
            flags: Gtk.EventControllerScrollFlags.BOTH_AXES,
        }), {
            'scroll-begin': () => isDiscrete = false,
            'scroll': (controller, dx, dy) => {
                // The modal note owns its native scrollbar and wheel; do not
                // mark movement inside it as background-book navigation.
                if (this.#dialogOpened) return false
                // A physical Control+wheel detent is a zoom command, not a
                // page turn. Leave smooth surface scrolling and pinch alone.
                if (controller.get_unit() === Gdk.ScrollUnit.WHEEL
                    && (controller.get_current_event_state() & Gdk.ModifierType.CONTROL_MASK)
                    && Math.abs(dy) > Math.abs(dx)) {
                    if (dy < 0) this.zoomIn()
                    else if (dy > 0) this.zoomOut()
                    return true
                }
                if (dx || dy) this.emit('manual-navigation')
                if (this.#pinchFactor > 1
                    || this.viewSettings.scrolled) return false
                if (isDiscrete) scrollPageAsync(dx, dy)
                else {
                    dxLast = dx
                    dyLast = dy
                    this.#exec('reader.scrollBy', [dx, dy])
                }
                return true
            },
            'scroll-end': () => {
                if (dxLast != null && !this.#dialogOpened) this.#exec('reader.snap', [dxLast, dyLast])
                isDiscrete = false
                dxLast = null
                dyLast = null
            },
        }))

        // Mouse Forward/Backward
        const gestureForward = new Gtk.GestureClick()
        const gestureBack = new Gtk.GestureClick()
        gestureForward.set_button(9)
        gestureBack.set_button(8)
        this.#webView.add_controller(utils.connect(gestureForward, {
            'pressed': () => this.forward(),
        }))
        this.#webView.add_controller(utils.connect(gestureBack, {
            'pressed': () => this.back(),
        }))

        const applyStyle = () => this.#applyStyle().catch(e => console.error(e))
        const styleManager = Adw.StyleManager.get_default()
        this.#styleHandlers = [
            ...this.viewSettings.connectAll(applyStyle).map(id => [this.viewSettings, id]),
            ...this.fontSettings.connectAll(applyStyle).map(id => [this.fontSettings, id]),
            [this, this.connect('book-ready', applyStyle)],
            [styleManager, styleManager.connect('notify::dark', applyStyle)],
        ]

        this.#webView.connect('notify::zoom-level', webView => {
            const z = webView.zoom_level
            if (this.#zoomSettings
                && this.#zoomSettings.get_double('zoom-level') !== z)
                this.#zoomSettings.set_double('zoom-level', z)
            this.actionGroup.lookup_action('zoom-out').enabled = z > 0.2
            this.actionGroup.lookup_action('zoom-in').enabled = z < 4
            if (this.#bookReady && !this.#closed) this.#exec('reader.setFixedZoom', z)
        })

        this.actionGroup = utils.addMethods(this, {
            actions: [
                'reload', 'inspector', 'prev', 'next', 'go-left', 'go-right',
                'scroll-up', 'scroll-down',
                'prev-section', 'next-section', 'first-section', 'last-section',
                'book-start', 'book-end',
                'back', 'forward', 'zoom-in', 'zoom-restore', 'zoom-out', 'print',
            ],
        })
        utils.addPropertyActions(this.viewSettings,
            this.viewSettings.keys, this.actionGroup)

        this.actionGroup.lookup_action('back').enabled = false
        this.actionGroup.lookup_action('forward').enabled = false
        // Persist the user's zoom; the renderer preserves chapter-frame scaling.
        if (this.#zoomSettings)
            this.#webView.zoom_level = Math.max(0.2, Math.min(4,
                this.#zoomSettings.get_double('zoom-level')))
    }
    closeReader() {
        if (this.#closed) return
        this.#closed = true
        for (const [object, id] of this.#styleHandlers) object.disconnect(id)
        this.#styleHandlers = []
        // Clear the Adw.Bin's child property, not merely the child's GTK parent.
        this.child = null
        this.#webView.disposeView()
    }
    #exec(...args) {
        if (this.#closed) return Promise.resolve()
        return this.#webView.exec(...args).catch(e => { if (!this.#closed) console.error(e) })
    }
    async #applyStyle() {
        if (this.#closed) return
        const font = this.fontSettings
        Object.assign(this.#webView.get_settings(), {
            serif_font_family: getFamily(font.serif),
            sans_serif_font_family: getFamily(font.sans_serif),
            monospace_font_family: getFamily(font.monospace),
            default_font_family: getFamily([font.serif, font.sans_serif, font.monospace][font.default]
                ?? font.serif),
            default_font_size: font.default_size,
            // TODO: disable this for fixed-layout
            minimum_font_size: font.minimum_size,
        })
        if (!this.#bookReady) return
        const view = this.viewSettings
        const theme = themes.find(theme => theme.name === view.theme) ?? themes[0]
        await this.#exec('reader.setAppearance', {
            layout: {
                gap: view.gap,
                maxInlineSize: view.max_inline_size,
                maxBlockSize: view.max_block_size,
                maxColumnCount: view.max_column_count,
                flow: view.scrolled ? 'scrolled' : 'paginated',
                animated: view.animated,
            },
            style: {
                lineHeight: view.line_height,
                justify: view.justify,
                hyphenate: view.hyphenate,
                invert: view.invert,
                theme: view.invert ? invertTheme(theme) : theme,
                overrideFont: view.override_font,
                defaultMonospace: font.default === 2 ? font.default_size : null,
                // Pass the app's scheme. WebKit's prefers-color-scheme is reversed.
                dark: Adw.StyleManager.get_default().dark,
                // 0 means don't override; otherwise 1-9 maps to 100-900
                fontWeight: font.weight ? font.weight * 100 : null,
                userStylesheet,
            },
            autohideCursor: view.autohide_cursor,
            showReadingMarker: view.show_reading_marker,
            fixedZoom: this.#webView.zoom_level,
        })
    }
    #contextMenu() {
        return true
    }
    open(file) {
        this.#bookReady = false
        if (file) this.#path = file.get_path()
        this.#webView.loadURI('foliate:///reader/reader.html')
            .catch(e => { if (!this.#closed) console.error(e) })
    }
    reload() {
        this.open()
    }
    zoomIn() {
        this.#webView.zoom_level = Math.min(4, this.#webView.zoom_level + 0.1)
    }
    zoomOut() {
        this.#webView.zoom_level = Math.max(0.2, this.#webView.zoom_level - 0.1)
    }
    zoomRestore() {
        this.#webView.zoom_level = 1
    }
    inspector() {
        this.#webView.get_inspector().show()
    }
    getRect({ x, y }) {
        const factor = this.#pinchFactor * this.#webView.zoom_level
        return new Gdk.Rectangle({ x: factor * x, y: factor * y })
    }
    showPopover(popover, point, dir) {
        this.add_overlay(popover)
        let handlerId = popover.connect('closed', () => utils.wait(0).then(() => {
            if (handlerId) {
                popover.disconnect(handlerId)
                handlerId = null
            }
            if (popover.get_parent() === this)
                this.remove_overlay(popover)
            this.deselect()
        }))
        popover.position = dir === 'up' ? Gtk.PositionType.TOP : Gtk.PositionType.BOTTOM
        popover.pointing_to = this.getRect(point)
        popover.popup()
    }
    showRibbon(x) {
        return this.#webView.run(`document.querySelector('#ribbon').style.visibility =
            '${x ? 'visible' : 'hidden'}'`).catch(e => console.error(e))
    }
    #manualExec(action, ...args) {
        if (this.#closed) return Promise.resolve()
        // Both GTK shortcut controllers and mouse navigation actions call
        // these methods. A modal footnote must own them before the underlying
        // book or its narration state sees any manual navigation event.
        if (this.#dialogOpened) return this.#exec('reader.navigateFootnote',
            [action, args[0] ?? null])
        this.emit('manual-navigation')
        return this.#exec(action, ...args)
    }
    goTo(x) { return this.#manualExec('reader.view.goTo', x) }
    goToFraction(x) { return this.#manualExec('reader.view.goToFraction', x) }
    select(x) { return this.#manualExec('reader.view.select', x) }
    deselect() { return this.#exec('reader.view.deselect') }
    copySelection() { return this.#exec('reader.copySelection') }
    getTOCItemOf(x) { return this.#exec('reader.view.getTOCItemOf', x) }
    prev() { return this.#manualExec('reader.view.prev') }
    next() { return this.#manualExec('reader.view.next') }
    goLeft() { return this.#manualExec('reader.view.goLeft') }
    goRight() { return this.#manualExec('reader.view.goRight') }
    get #scrollDistance() {
        return this.fontSettings.default_size * this.viewSettings.line_height * 3
    }
    scrollUp() { return this.#manualExec('reader.view.prev', this.#scrollDistance) }
    scrollDown() { return this.#manualExec('reader.view.next', this.#scrollDistance) }
    // TODO: these should push history
    prevSection() { return this.#manualExec('reader.view.renderer.prevSection') }
    nextSection() { return this.#manualExec('reader.view.renderer.nextSection') }
    firstSection() { return this.#manualExec('reader.view.renderer.firstSection') }
    lastSection() { return this.#manualExec('reader.view.renderer.lastSection') }
    bookStart() { return this.#manualExec('reader.view.goToBookBoundary', false) }
    bookEnd() { return this.#manualExec('reader.view.goToBookBoundary', true) }
    back() { return this.#manualExec('reader.view.history.back') }
    forward() { return this.#manualExec('reader.view.history.forward') }
    search(x) { return this.#webView.iter('reader.view.search', x) }
    clearSearch() { return this.#webView.iter('reader.view.clearSearch') }
    showAnnotation(x) { return this.#manualExec('reader.view.showAnnotation', x) }
    async addAnnotation(x) {
        if (this.#closed) return
        try {
            return await this.#webView.exec('reader.view.addAnnotation', x)
        } catch (e) {
            // A stale locator must not become a fatal critical on replay.
            // BookData keeps the unresolved raw record for future recovery.
            if (!this.#closed) console.warn('Could not render annotation')
        }
    }
    deleteAnnotation(x) { return this.#exec('reader.view.deleteAnnotation', x) }
    print() { return this.#exec('reader.print') }
    showReadingMarker(x) { return this.#exec('reader.restoreMarker', x) }
    initTTS(x) { return this.#exec('reader.view.initTTS', x) }
    ttsStart(position) { return this.#exec('reader.startNarration', position ?? null) }
    ttsNextSection() { return this.#exec('reader.advanceNarrationSection') }
    ttsSeekParagraph(direction, fresh, saved, paused) { return this.#exec('reader.seekNarrationParagraph', [direction, fresh, saved ?? null, paused]) }
    ttsPrev(x) { return this.#exec('reader.view.tts.prev', x) }
    ttsNext(x) { return this.#exec('reader.view.tts.next', x) }
    ttsPeekNext() { return this.#exec('reader.view.tts.peekNext') }
    ttsResume() { return this.#exec('reader.view.tts.resume') }
    ttsSetMark(x) { return this.#exec('reader.setNarrationMark', x) }
    ttsUtteranceBegin() { return this.#exec('reader.followNarrationStart') }
    ttsInactive() { return this.#exec('reader.stopNarrationTracking') }
    mediaOverlayStart() { return this.#exec('reader.view.startMediaOverlay') }
    mediaOverlayFromCFI(cfi) { return this.#exec('reader.view.startMediaOverlayFromCFI', cfi) }
    cancelMediaOverlaySelection() { return this.#exec('reader.view.cancelMediaOverlaySelection') }
    mediaOverlayPause() { return this.#exec('reader.view.pauseMediaOverlay') }
    mediaOverlayResume() { return this.#exec('reader.view.resumeMediaOverlay') }
    mediaOverlayStop() { return this.#exec('reader.view.stopMediaOverlay') }
    mediaOverlayPrev() { return this.#exec('reader.view.previousMediaOverlay') }
    mediaOverlayNext() { return this.#exec('reader.view.nextMediaOverlay') }
    mediaOverlaySetVolume(x) { return this.#exec('reader.view.mediaOverlay.setVolume', x) }
    mediaOverlaySetRate(x) { return this.#exec('reader.view.mediaOverlay.setRate', x) }
    getCover() { return this.#exec('reader.getCover').then(utils.base64ToPixbuf) }
    init(x) { return this.#exec('reader.view.init', x) }
    get webView() { return this.#webView }
    grab_focus() { return this.#webView.grab_focus() }
})

const autohide = (revealer, shouldStayVisible) => {
    const show = () => revealer.reveal_child = true
    const hide = () => revealer.reveal_child = false
    const sync = () => revealer.reveal_child = shouldStayVisible()
    revealer.add_controller(utils.connect(
        new Gtk.EventControllerMotion(), { 'enter': show, 'leave': sync }))
    revealer.add_controller(utils.connect(
        new Gtk.GestureClick(), { 'pressed': show }))
    return { show, hide, sync }
}

const makeIdentifier = file => {
    try {
        const stream = file.read(null)
        // 10000000 might not be the best value but I guess we will stick to it
        // for compatibility with previous versions
        try {
            const bytes = stream.read_bytes(10000000, null)
            const md5 = GLib.compute_checksum_for_bytes(GLib.ChecksumType.MD5, bytes)
            return `foliate:${md5}`
        } finally { stream.close(null) }
    } catch (e) {
        console.warn(e)
        return null
    }
}

export const importFiles = files => {
    let currentFile
    let resolveFile, rejectFile
    const webView = utils.connect(new WebView({
        settings: new WebKit.Settings({
            enable_write_console_messages_to_stdout: true,
            enable_html5_database: false,
            enable_html5_local_storage: false,
        }),
    }), {
        'run-file-chooser': (_, req) =>
            (req.select_files([encodeURI(currentFile.get_path())]), true),
    })
    const save = async book => {
        book.metadata.identifier ||= makeIdentifier(currentFile)
        const { identifier } = book.metadata
        if (!identifier) throw new Error('Could not get identifier')
        const { key, fingerprint } = await resolveBookIdentity(identifier, currentFile)
        const data = dataStore.getExisting(key) ?? new BookData(key)
        data.storage.set('metadata', book.metadata, false)
        data.storage.set('sourceFingerprint', fingerprint, false)
        data.saveURI(currentFile)
        const cover = await webView.exec('reader.getCover').then(utils.base64ToPixbuf)
        if (cover) data.saveCover(cover)
        data.storage.saveNow()
    }
    const open = async file => {
        currentFile = file
        await webView.exec('loadFile')
        await new Promise((resolve, reject) => {
            resolveFile = resolve
            rejectFile = reject
        })
    }
    return new Promise((resolve, reject) => {
        webView.registerHandler('viewer', payload => {
            if (payload.type === 'ready') webView.exec('initImport')
                .then(async () => {
                    let results = []
                    for (const file of files) {
                        const result = open(file)
                            .then(() => true)
                            .catch(e => new Error(e, { cause: e }))
                        results.push([file, await result])
                    }
                    resolve(results)
                })
                .catch(reject)
            else if (payload.type === 'book-error') rejectFile(payload.id)
            else if (payload.type === 'book-ready')
                save(payload.book).then(resolveFile).catch(rejectFile)
        })
        webView.loadURI('foliate:///reader/reader.html').catch(reject)
    }).finally(() => {
        webView.disposeView()
    })
}

export const BookViewer = GObject.registerClass({
    GTypeName: 'FoliateBookViewer',
    Template: pkg.moduleuri('ui/book-viewer.ui'),
    Properties: utils.makeParams({
        'fold-sidebar': 'boolean',
        'highlight-color': 'string',
        'selection-popup': 'boolean',
    }),
    InternalChildren: [
        'top-overlay-box', 'top-overlay-stack',
        'error-page', 'error-page-expander', 'error-page-details',
        'view', 'flap', 'breakpoint-bin', 'sidebar', 'resize-handle',
        'headerbar-revealer', 'navbar-revealer',
        'book-menu-button', 'bookmark-button',
        'view-popover', 'zoom-button',
        'navbar',
        'library-button', 'pin-button', 'sidebar-stack',
        'contents-stack', 'contents-stack-switcher',
        'toc-view',
        'search-view', 'search-bar', 'search-entry',
        'annotation-stack', 'annotation-view', 'annotation-search-entry',
        'bookmark-stack', 'bookmark-view',
        'book-info', 'book-cover', 'book-title', 'book-author',
    ],
}, class extends Gtk.Overlay {
    #file
    #book
    #cover
    #data
    #closing = false
    #loadingTimer
    constructor(params) {
        super(params)
        utils.connect(this._view, {
            'book-error': (_, x) => this.#onError(x),
            'book-ready': (_, x) => this.#onBookReady(x).catch(e => { if (!this.#closing) console.error(e) }),
            'relocate': (_, x) => this.#onRelocate(x),
            'external-link': (_, x) => new Gtk.UriLauncher({ uri: x.href }).launch(this.root, null, null),
            'selection': (_, x) => this.#onSelection(x),
            'media-overlay-state': (_, { state }) => {
                if (!this.#closing && ['playing', 'paused', 'stopped'].includes(state))
                    this._navbar.media_overlay_box.state = state
            },
            'create-overlay': (_, x) => this.#createOverlay(x),
            'show-image': (_, x) => this.#showImage(x),
            'reading-marker-set': (_, { marker }) => this.#data?.saveReadingMarker(marker),
            'reading-marker-clear': () => this.#data?.clearReadingMarker(),
            'narration-position': (_, { position }) => {
                if (position.precision === 'paragraph' || this._navbar.tts_box.state === 'playing')
                    this.#data?.rememberNarrationPosition(position)
            },
            'show-selection': (_, x) => this.#showSelection(x),
            'dialog-open': () => {
                this._headerbar_revealer.visible = false
                this._navbar_revealer.visible = false
            },
            'dialog-close': () => {
                this._headerbar_revealer.visible = true
                this._navbar_revealer.visible = true
            },
        })
        this.highlight_color = 'yellow'
        this.selection_popup = true
        utils.bindSettings('viewer', this, ['fold-sidebar', 'highlight-color', 'selection-popup'])
        this._view.fontSettings.bindSettings('viewer.font')
        this._view.viewSettings.bindSettings('viewer.view')
        this._view.webView.connect('notify::zoom-level', webView =>
            this._zoom_button.label = format.percent(webView.zoom_level))
        this._zoom_button.label = format.percent(this._view.webView.zoom_level)

        Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(),
            themeCssProvider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)
        let lastThemeClass
        const recolorUI = view => {
            const theme = themes.find(theme => theme.name === view.theme) ?? themes[0]
            const name = theme.id
            if (lastThemeClass) {
                this._sidebar.parent.remove_css_class('sidebar-' + lastThemeClass)
                this._headerbar_revealer.get_first_child().remove_css_class(lastThemeClass)
                this._navbar_revealer.get_first_child().remove_css_class(lastThemeClass)
            }
            this._sidebar.parent.add_css_class('sidebar-' + name)
            this._headerbar_revealer.get_first_child().add_css_class(name)
            this._navbar_revealer.get_first_child().add_css_class(name)
            lastThemeClass = name
        }
        recolorUI(this._view.viewSettings)
        this._view.viewSettings.connect('notify::theme', recolorUI)

        // sidebar
        let breakpointApplied
        this._breakpoint_bin.add_breakpoint(utils.connect(new Adw.Breakpoint({
            // min sidebar width (defaults to 180) + min page width (360) = 540
            condition: Adw.BreakpointCondition.parse('max-width: 540px'),
        }), {
            'apply': () => {
                breakpointApplied = true
                this._flap.collapsed = true
                this._pin_button.hide()
            },
            'unapply': () => {
                breakpointApplied = false
                this._flap.collapsed = this.fold_sidebar
                this._pin_button.show()
            },
        }))
        const setFoldSidebar = () =>
            this._flap.collapsed = breakpointApplied || this.fold_sidebar
        this.connect('notify::fold-sidebar', setFoldSidebar)
        setFoldSidebar()
        this._resize_handle.cursor = Gdk.Cursor.new_from_name('col-resize', null)
        this._resize_handle.add_controller(utils.connect(new Gtk.GestureDrag(), {
            'drag-update': (_, x) => {
                if (this._flap.collapsed) {
                    this._flap.max_sidebar_width += x
                } else {
                    const sidebarWidth = this._sidebar.get_width() + x
                    const totalWidth = this.get_width()
                    this._flap.sidebar_width_fraction =
                        Math.max(0, Math.min(1, sidebarWidth / totalWidth))
                }
            },
        }))
        const onSidebarCollapsedChanged = flap =>
            flap.max_sidebar_width = flap.collapsed ? 300 : 360
        onSidebarCollapsedChanged(this._flap)
        utils.connect(this._flap, {
            'notify::collapsed': onSidebarCollapsedChanged,
            'notify::show-sidebar': flap =>
                (flap.show_sidebar ? this._library_button : this._view).grab_focus(),
        })

        // revealers
        const autohideHeaderbar = autohide(this._headerbar_revealer,
            () => this._view_popover.visible)
        const autohideNavbar = autohide(this._navbar_revealer,
            () => this._navbar.shouldStayVisible)
        this._view_popover.connect('closed', autohideHeaderbar.hide)
        this._bookmark_button.connect('clicked', autohideHeaderbar.hide)
        this._navbar.connect('closed', autohideNavbar.hide)
        this._navbar.connect('opened', autohideNavbar.show)
        this._view.webView.add_controller(utils.connect(new Gtk.GestureClick(), {
            'pressed': () => {
                autohideHeaderbar.hide()
                autohideNavbar.hide()
            },
        }))

        // search
        this._search_view.getGenerator = params => this._view.search(params)
        utils.connect(this._search_view, {
            'show-results': () => this._sidebar_stack.visible_child_name = 'search',
            'no-results': () => this._sidebar_stack.visible_child_name = 'search-empty',
            'clear-results': () => this._view.clearSearch(),
            'show-cfi': (_, cfi) => {
                this._view.select(cfi)
                if (this._flap.collapsed) this._flap.show_sidebar = false
            },
        })
        this.insert_action_group('search', this._search_view.actionGroup)
        this._search_bar.connect_entry(this._search_entry)
        this._search_bar.connect('notify::search-mode-enabled', () => {
            this._search_view.reset().catch(e => console.error(e))
            this._sidebar_stack.visible_child_name = 'main'
        })
        this._sidebar_stack.connect('notify::visible-child-name', stack =>
            this._contents_stack_switcher.visible = stack.visible_child_name === 'main')
        utils.connect(this._search_entry, {
            'activate': this._search_view.doSearch,
            'changed': entry =>
                entry.secondary_icon_name = entry.text ? 'edit-clear-symbolic' : '',
            'icon-release': (entry, pos) =>
                pos === Gtk.EntryIconPosition.SECONDARY ? entry.text = '' : null,
        })
        this._search_entry.add_controller(utils.addShortcuts({
            'Escape': () => this._search_bar.search_mode_enabled = false,
        }))

        // navigation
        this._toc_view.connect('go-to-href', (_, href) => {
            this._view.goTo(href)
            if (this._flap.collapsed) this._flap.show_sidebar = false
            this._view.grab_focus()
        })
        this._navbar.connect('go-to-cfi', (_, x) => this._view.goTo(x))
        this._navbar.connect('go-to-section', (_, x) => this._view.goTo(x))
        this._navbar.connect('go-to-fraction', (_, x) => this._view.goToFraction(x))

        // annotations
        utils.connect(this._bookmark_view, {
            'notify::has-items': view => this._bookmark_stack
                .visible_child_name = view.has_items ? 'main' : 'empty',
            'notify::has-items-in-view': view => {
                const b = view.has_items_in_view
                this._view.showRibbon(b)
                Object.assign(this._bookmark_button, {
                    visible: true,
                    icon_name: b
                        ? 'bookmark-filled-symbolic'
                        : 'bookmark-new-symbolic',
                    tooltip_text: b
                        ? _('Remove bookmark')
                        : _('Add bookmark'),
                })
            },
            'go-to-bookmark': (_, target) => {
                this._view.goTo(target)
                if (this._flap.collapsed) this._flap.show_sidebar = false
            },
        })
        utils.connect(this._annotation_view, {
            'go-to-annotation': (_, annotation) => {
                this._view.showAnnotation(annotation)
                if (this._flap.collapsed) this._flap.show_sidebar = false
            },
            'delete-annotation': (_, annotation) =>
                this.#deleteAnnotation(annotation),
        })
        this._annotation_search_entry.connect('search-changed', entry =>
            this._annotation_view.filter(entry.text))

        // TTS
        this._view.connect('manual-navigation', () => {
            if (this._navbar.tts_box.state !== 'stopped') this._navbar.tts_box.stop()
            if (this.#book?.sections?.some(section => section.mediaOverlay)) {
                this._view.cancelMediaOverlaySelection()
            }
            this.#data?.clearNarrationPosition()
        })
        utils.connect(this._navbar.tts_box, {
            'init': () => this._view.initTTS(),
            'start': () => this._view.ttsStart(this.#data?.narrationPosition),
            'resume': () => this._view.ttsResume(),
            'seek-paragraph': (_, direction, fresh, paused) => this._view.ttsSeekParagraph(direction, fresh, this.#data?.narrationPosition, paused),
            'backward': () => this._view.ttsPrev(),
            'forward': () => this._view.ttsNext(),
            'peek-next': () => this._view.ttsPeekNext(),
            'backward-paused': () => this._view.ttsPrev(true),
            'forward-paused': () => this._view.ttsNext(true),
            'highlight': (_, mark) => this._view.ttsSetMark(mark),
            'utterance-begin': () => this._view.ttsUtteranceBegin(),
            'narration-inactive': () => {
                this.#data?.flushNarrationPosition()
                this._view.ttsInactive().catch(console.error)
            },
            'next-section': () => this._view.ttsNextSection(),
        })
        const mediaControl = method => () => this._view[method]()
        utils.connect(this._navbar.media_overlay_box, {
            'start': mediaControl('mediaOverlayStart'),
            'pause': mediaControl('mediaOverlayPause'),
            'resume': mediaControl('mediaOverlayResume'),
            'stop': mediaControl('mediaOverlayStop'),
            'backward': mediaControl('mediaOverlayPrev'),
            'forward': mediaControl('mediaOverlayNext'),
            'notify::volume': box => this._view.mediaOverlaySetVolume(box.volume),
            'notify::rate': box => this._view.mediaOverlaySetRate(box.rate),
        })

        // setup actions
        const actions = utils.addMethods(this, {
            actions: [
                'toggle-sidebar', 'toggle-search', 'show-location',
                'toggle-toc', 'toggle-annotations', 'toggle-bookmarks',
                'preferences', 'show-help-overlay', 'show-info', 'bookmark',
                'export-annotations', 'import-annotations',
            ],
            props: ['fold-sidebar', 'selection-popup'],
        })
        utils.addPropertyActions(Adw.StyleManager.get_default(), ['color-scheme'], actions)
        this.insert_action_group('view', this._view.actionGroup)
        this.insert_action_group('viewer', actions)
        const shortcuts = {
            'F9': 'viewer.toggle-sidebar',
            '<ctrl>f|slash': 'viewer.toggle-search',
            '<ctrl>l': 'viewer.show-location',
            '<ctrl>i|<alt>Return': 'viewer.show-info',
            '<ctrl>t': 'viewer.toggle-toc',
            '<ctrl><alt>a': 'viewer.toggle-annotations',
            '<ctrl><alt>d': 'viewer.toggle-bookmarks',
            '<ctrl>d': 'viewer.bookmark',
            '<ctrl>comma': 'viewer.preferences',
            '<ctrl>question': 'viewer.show-help-overlay',
            '<ctrl><shift>g': 'search.prev',
            '<ctrl>g': 'search.next',
            '<ctrl>c': 'selection.copy',
            '<ctrl>f': 'selection.search',
            'F12': 'view.inspector',
            '<ctrl>m': 'view.scrolled',
            '<ctrl>r|F5': 'view.reload',
            'plus|equal|KP_Add|KP_Equal|<ctrl>plus|<ctrl>equal|<ctrl>KP_Add|<ctrl>KP_Equal': 'view.zoom-in',
            'minus|KP_Subtract|<ctrl>minus|<ctrl>KP_Subtract': 'view.zoom-out',
            '0|1|KP_0|<ctrl>0|<ctrl>KP_0': 'view.zoom-restore',
            'p|Page_Up|KP_Page_Up|<shift>space|BackSpace': 'view.prev',
            'n|Page_Down|KP_Page_Down|space': 'view.next',
            'k|Up|KP_Up': 'view.scroll-up',
            'j|Down|KP_Down': 'view.scroll-down',
            'h|Left|KP_Left': 'view.go-left',
            'l|Right|KP_Right': 'view.go-right',
            '<alt>Left|<alt>KP_Left': 'view.back',
            '<alt>Right|<alt>KP_Right': 'view.forward',
            '<ctrl>p': 'view.print',
            '<alt>Home': 'win.show-library',
        }
        // Space on a focused GtkButton (e.g. Back to Library) normally
        // activates it before reader navigation. Give an active narration
        // session first refusal, but do not steal input from editing controls.
        const playbackKeys = new Gtk.EventControllerKey({
            propagation_phase: Gtk.PropagationPhase.CAPTURE,
        })
        const narrationSettings = utils.settings('narration')
        let playbackSpaceHeld = false
        playbackKeys.connect('key-pressed', (_, keyval, _keycode, modifiers) => {
            if (keyval !== Gdk.KEY_space || modifiers & Gtk.accelerator_get_default_mod_mask())
                return false
            if (!narrationSettings?.get_boolean('space-playback')) return false
            if (playbackSpaceHeld) return true
            const focus = this.root?.get_focus()
            if (focus instanceof Gtk.Editable || focus instanceof Gtk.TextView
                || focus?.get_ancestor(Gtk.Popover.$gtype)) return false
            const boxes = [this._navbar.tts_box, this._navbar.media_overlay_box]
            const playback = boxes.find(box => box.state === 'playing')
                ?? boxes.find(box => box.state === 'paused')
            if (!playback) return false
            playbackSpaceHeld = true
            playback.play()
            return true
        })
        playbackKeys.connect('key-released', (_, keyval) => {
            if (keyval === Gdk.KEY_space) playbackSpaceHeld = false
        })
        this.add_controller(playbackKeys)
        this.add_controller(utils.addShortcuts(shortcuts))
        // TODO: disable these when pinch zoomed
        // Book endpoints belong to the reading surface. GTK search and note
        // entries retain ordinary Home/End cursor movement.
        const webShortcuts = { ...shortcuts,
            'Home|KP_Home|<ctrl>Home|<ctrl>KP_Home': 'view.book-start',
            'End|KP_End|<ctrl>End|<ctrl>KP_End': 'view.book-end',
        }
        delete webShortcuts['<ctrl>c']
        this._view.webView.add_controller(utils.addShortcuts(webShortcuts))
        // WebKit's default copy may not export a selection in a nested book iframe.
        // Scope this to the reading WebView; GTK entries and popovers retain their own actions.
        this._view.webView.add_controller(utils.addShortcuts({ '<ctrl>c': () => {
            this._view.copySelection().catch(console.error)
            return true
        } }, new Gtk.ShortcutController({ propagation_phase: Gtk.PropagationPhase.CAPTURE })))
    }
    #onError({ id, message, stack }) {
        const desc = id === 'not-found' ? _('File not found')
            : id === 'unsupported-type' ? _('File type not supported')
            : _('An error occurred')
        this._error_page.description = desc
        if (message) {
            this._error_page_details.label =
                'Error: ' + (message ?? '') + '\n' + (stack ?? '')
            this._error_page_expander.show()
        } else this._error_page_expander.hide()
        this._top_overlay_box.show()
        this._top_overlay_stack.visible_child_name = 'error'
    }
    async #onBookReady({ book, reader }) {
        if (this.#closing) return
        clearTimeout(this.#loadingTimer)
        const file = this.#file
        this._top_overlay_box.hide()
        this.#book = book
        book.metadata ??= {}
        this._book_title.label = formatLanguageMap(book.metadata.title)
        this._book_author.label = formatAuthors(book.metadata)
        this._book_author.visible = !!this._book_author.label
        this.root.title = this._book_title.label

        const { language: { direction } } = reader.view
        utils.setDirection(this._book_info, direction)
        for (const x of [
            this._search_view,
            this._toc_view,
            this._annotation_view,
            this._bookmark_view,
        ]) {
            utils.setDirection(x.parent, direction)
            x.dir = direction
        }

        this._toc_view.load(book.toc)
        this._navbar.setDirection(book.dir)
        this._navbar.loadSectionFractions(reader.sectionFractions)
        this._navbar.loadPageList(book.pageList, reader.pageTotal)
        this._navbar.loadLandmarks(book.landmarks)
        // Match View's actual media-overlay creation, not optional or malformed duration metadata.
        this._navbar.setTTSType(book.sections?.some(section => section.mediaOverlay) ? 'media-overlay' : 'tts')

        const view = this._view
        const cover = await view.getCover()
        if (this.#closing || this.#file !== file || !this.root) return
        this.#cover = cover
        if (cover) {
            this._book_cover.set_from_pixbuf(cover)
            this._book_cover.show()
        } else {
            this._book_cover.hide()
        }

        if (this.#closing || this.#file !== file || !this.root) return
        book.metadata.identifier ||= makeIdentifier(file)
        const { identifier } = book.metadata
        if (identifier) {
            const { key, fingerprint } = await resolveBookIdentity(identifier, file)
            if (this.#closing || this.#file !== file || !this.root) return
            const data = await dataStore.get(key, view, fingerprint)
            if (this.#closing || this.#file !== file || !this.root) {
                dataStore.delete(view, key)
                return
            }
            this.#data = data
            const { annotations, bookmarks } = this.#data
            this._annotation_view.setupModel(annotations)
            this._bookmark_view.setupModel(bookmarks)
            const updateAnnotations = () => this._annotation_stack
                .visible_child_name = annotations.n_items > 0 ? 'main' : 'empty'
            const updateBookmarks = () => {
                this._bookmark_view.update()
                this._bookmark_stack.visible_child_name =
                    bookmarks.n_items > 0 ? 'main' : 'empty'
            }
            utils.connectWith(this, annotations, { 'notify::n-items': updateAnnotations })
            utils.connectWith(this, bookmarks, { 'notify::n-items': updateBookmarks })
            updateAnnotations()
            updateBookmarks()
            this.#data.storage.set('metadata', book.metadata, false)
            this.#data.saveURI(file)
            this.#data.storage.saveNow()
            if (cover) this.#data.saveCover(cover)
            // the marker is drawn again where it was left,
            // unless the book happens to open somewhere else in the text
            const marker = this.#data.readingMarker
            if (marker) this._view.showReadingMarker(marker)
        }
        else await this._view.next()
    }
    #onRelocate(payload) {
        const { section, location, tocItem, cfi, fraction } = payload
        this._toc_view.setCurrent(tocItem?.id)
        this._search_view.index = section.current
        this._navbar.update(payload)
        this._bookmark_view.update(payload)
        this._annotation_view.update(payload)
        if (this.#data) {
            const progress = Math.min(1, Math.max(0, fraction))
            this.#data.storage.set('progress', [location.current, location.total, progress])
            this.#data.storage.set('lastLocation', cfi)
        }
    }
    #deleteAnnotation(annotation) {
        this.#data.deleteAnnotation(annotation)
        this.root.add_toast(utils.connect(new Adw.Toast({
            title: _('Annotation deleted'),
            button_label: _('Undo'),
        }), { 'button-clicked': () => this.#data.addAnnotation(annotation) }))
    }
    #showSelection({ type, value, text, content, lang, fontSize, pos: { point, dir } }) {
        if (type !== 'annotation' && !this.selection_popup) return Promise.resolve()
        if (type === 'annotation') return new Promise(resolve => {
            this._annotation_view.scrollToCFI(value)
            const annotation = this.#data.annotations.get(value)
            const popover = utils.connect(new AnnotationPopover({ annotation }), {
                'delete-annotation': () => this.#deleteAnnotation(annotation),
                'select-annotation': () => resolve('select'),
                'color-changed': (_, color) => this.highlight_color = color,
            })
            popover.connect('closed', () => resolve())
            this._view.showPopover(popover, point, dir)
        })
        return new Promise(resolve => {
            let resolved
            const popover = new SelectionPopover()
            popover.insert_action_group('selection', utils.addSimpleActions({
                'copy': () => resolve('copy'),
                'copy-cfi': () => utils.setClipboardText(value, this.root),
                'copy-citation': () => resolve('copy-citation'),
                'highlight': () => {
                    resolved = true
                    const annotation = this.#data.annotations.get(value)
                    // NOTE: `content` is the `Range.toString()`
                    // whereas `text` is the `Selection.toString()`;
                    // not sure which would be better for this use case,
                    // but my understanding is that a `TextQuoteSelector` is
                    // expected to be the text itself, not the rendered result
                    this.#data.addAnnotation(annotation ?? {
                        value, text: content,
                        color: this.highlight_color,
                        created: new Date().toISOString(),
                    }).then(() => resolve('highlight'))
                },
                'search': () => {
                    this._search_entry.text = content
                    this._search_bar.search_mode_enabled = true
                    this._flap.show_sidebar = true
                    this._search_view.doSearch()
                },
                'print': () => resolve('print'),
                'speak-from-here': () => resolve('speak-from-here'),
            }))
            utils.connect(popover, {
                'show-popover': (_, popover) =>
                    this._view.showPopover(popover, point, dir),
                'run-tool': () => ({ text, lang, fontSize: (Number.isFinite(fontSize) ? fontSize : this._view.fontSettings.default_size) * this._view.webView.zoom_level }),
                // it seems `closed` is emitted before the actions are run
                // so it needs the timeout
                'closed': () => setTimeout(() => resolved ? null : resolve(), 0),
            })
            this._view.showPopover(popover, point, dir)
        })
    }
    #onSelection(payload) {
        const { action, text, html } = payload
        if (action === 'copy') {
            utils.getClipboard().set_content(Gdk.ContentProvider.new_union([
                Gdk.ContentProvider.new_for_bytes('text/html',
                    new TextEncoder().encode(html)),
                Gdk.ContentProvider.new_for_value(text)]))
            utils.addClipboardToast(this.root)
        }
        else if (action === 'copy-citation') {
            const page = payload.pageItem?.label
            const title = this._book_title.label
            const author = this._book_author.label
            const result = page
                ? (author
                    ? format.vprintf(_('‘%s’\n—%s, “%s”, p. %s'), [text, author, title, page])
                    : title
                        ? format.vprintf(_('‘%s’\n—“%s”, p. %s'), [text, title, page])
                        : format.vprintf(_('‘%s’ (p. %s)'), [text, page])
                )
                : author
                    ? format.vprintf(_('‘%s’\n—%s, “%s”'), [text, author, title])
                    : title
                        ? format.vprintf(_('‘%s’\n—“%s”'), [text, title])
                        : format.vprintf(_('‘%s’'), [text])
            utils.setClipboardText(result, this.root)
        }
        else if (action === 'media-overlay-from-here') {
            this._view.mediaOverlayFromCFI(payload.cfi)
        }
        else if (action === 'speak-from-here') {
            this.#data?.clearNarrationPosition()
            this._navbar.tts_box.speak(payload.ssml)
        }
    }
    #createOverlay({ index }) {
        if (!this.#data) return
        const list = this.#data.annotations.getForIndex(index)
        if (list) for (const [, annotation] of utils.gliter(list))
            this._view.addAnnotation(annotation)
    }
    #showImage({ base64, mimetype }) {
        const pixbuf = utils.base64ToPixbuf(base64)
        if (!pixbuf) return
        const bytes = GLib.base64_decode(base64)
        const title = this.#book.metadata?.title
        const win = new Adw.Window({
            content: new Adw.ToastOverlay(),
            title: title ? format.vprintf(_('Image from “%s”'), [title]) : _('Image'),
        })
        win.content.child = utils.connect(new ImageViewer({ pixbuf,
            svgBytes: mimetype?.split(';', 1)[0].trim().toLowerCase() === 'image/svg+xml' ? bytes : null }), {
            'copy': () => {
                utils.getClipboard().set_content(Gdk.ContentProvider
                    .new_for_bytes(mimetype, bytes))
                utils.addClipboardToast(win.content)
            },
            'save-as': () => {
                const ext = /\/([^+]*)/.exec(mimetype)?.[1]
                new Gtk.FileDialog({ initial_name: win.title + (ext ? `.${ext}` : '') })
                    .save(win, null, (self, res) => {
                        try {
                            const file = self.save_finish(res)
                            file.replace_contents(bytes, null, false,
                                Gio.FileCreateFlags.REPLACE_DESTINATION, null)
                        } catch (e) {
                            if (e instanceof Gtk.DialogError) console.debug(e)
                            else console.error(e)
                        }
                    })
            },
        })
        win.add_controller(utils.addShortcuts({ '<ctrl>w': () => win.close() }))
        win.present()
    }
    open(file) {
        if (this.#data) {
            this.stopNarration()
            utils.disconnectWith(this, this.#data.annotations)
            utils.disconnectWith(this, this.#data.bookmarks)
            dataStore.delete(this._view)
            this.#data = null
        }
        this._top_overlay_box.show()
        // "It is better not to show spinners for very short periods of time [...]
        // consider only showing the spinner after a period of time has elapsed."
        // -- https://developer.gnome.org/hig/patterns/feedback/spinners.html
        this._top_overlay_stack.visible_child_name = 'nothing'
        clearTimeout(this.#loadingTimer)
        this.#loadingTimer = setTimeout(() => {
            if (!this.#closing && this._top_overlay_stack.visible_child_name === 'nothing')
                this._top_overlay_stack.visible_child_name = 'loading'
        }, 1000)
        this.#file = file
        this._view.open(file)
    }
    showPrimaryMenu() {
        this._flap.show_sidebar = true
        this._book_menu_button.popup()
    }
    toggleSidebar() {
        this._flap.show_sidebar = !this._flap.show_sidebar
    }
    #toggleSidebarContent(name) {
        if (this._flap.show_sidebar
            && this._search_bar.search_mode_enabled === false
            && this._contents_stack.visible_child_name === name)
            this._flap.show_sidebar = false
        else {
            this._search_bar.search_mode_enabled = false
            this._contents_stack.visible_child_name = name
            this._flap.show_sidebar = true
        }
    }
    toggleToc() { this.#toggleSidebarContent('toc') }
    toggleAnnotations() { this.#toggleSidebarContent('annotations') }
    toggleBookmarks() { this.#toggleSidebarContent('bookmarks') }
    toggleSearch() {
        const bar = this._search_bar
        if (this._search_entry.has_focus)
            bar.search_mode_enabled = false
        else {
            bar.search_mode_enabled = true
            this._flap.show_sidebar = true
            this._search_entry.grab_focus()
        }
    }
    showLocation() {
        this._navbar.showLocation()
    }
    showInfo() {
        makeBookInfoWindow(this.root, this.#book.metadata, this.#cover, true)
    }
    preferences() {
        const win = new ViewPreferencesWindow({
            view_settings: this._view.viewSettings,
            font_settings: this._view.fontSettings,
        })
        win.present(this.root)
    }
    bookmark() {
        this._bookmark_view.toggle()
    }
    exportAnnotations() {
        exportAnnotations(this.root, this.#data.storage.export())
    }
    importAnnotations() {
        importAnnotations(this.root, this.#data)
    }
    showHelpOverlay() {
        utils.showHelpOverlay('book-help-overlay', this.root)
    }
    stopNarration() {
        this.#data?.flushNarrationPosition()
        return this._navbar.tts_box.kill()
    }
    vfunc_unroot() {
        this.#closing = true
        clearTimeout(this.#loadingTimer)
        this.stopNarration()
        this._view.viewSettings.unbindSettings()
        this._view.fontSettings.unbindSettings()
        if (this.#data) {
            utils.disconnectWith(this, this.#data.annotations)
            utils.disconnectWith(this, this.#data.bookmarks)
        }
        dataStore.delete(this._view)
        this.#data = null
        for (const key of ['fold-sidebar', 'highlight-color', 'selection-popup'])
            Gio.Settings.unbind(this, key)
        this._view.closeReader()
        // Chain up so GTK unroots the remaining template children normally.
        super.vfunc_unroot()
    }
})
