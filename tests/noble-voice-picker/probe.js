        const tts = this._navbar.tts_box
        const mode = GLib.getenv('NOBLE_VOICE_PICKER_MODE')
        const assert = (ok, label) => { if (!ok) throw Error(label); console.log('VOICE_PICKER_PASS ' + label) }
        const names = dropdown => Array.from({ length: dropdown.model.get_n_items() }, (_, i) => dropdown.model.get_string(i))
        const modules = tts._tts_module_dropdown, voices = tts._tts_voice_dropdown, basic = tts._show_other_engines
        const waitFor = async f => { for (let i = 0; i < 80; i++) { if (f()) return true; await utils.wait(50) } return false }
        await utils.wait(900)
        await tts.loadVoices()
        if (mode === 'mixed') {
            assert(basic.visible && !basic.active && names(modules).length === 3 && !names(modules).some(m => ['espeak-ng', 'openjtalk', 'dummy', 'espeak-ng-mbrola-generic', 'espeak-mbrola-generic'].includes(m)), 'only MBROLA and two neural choices in normal picker')
            assert(names(modules).includes('kokoro · Heart') && names(modules).includes('pocket · Eleni'), 'neural providers retained')
            assert(modules.model.get_string(modules.selected) === 'espeak-ng-mbrola' && names(voices).length === 2, 'MBROLA fallback selected')
            basic.active = true
            assert(names(modules).includes('espeak-ng') && names(modules).includes('openjtalk') && names(voices).length === 2, 'reveal includes Japanese and basic voices without changing current')
            modules.selected = names(modules).indexOf('espeak-ng')
            assert(await waitFor(() => voices.model.get_n_items() === 1000 && voices.sensitive), 'basic catalog loaded on request only')
        } else if (mode === 'saved-basic') {
            assert(basic.visible && basic.active && modules.model.get_string(modules.selected) === 'espeak-ng', 'explicit saved basic engine preserved')
            assert(voices.selected === 987, 'explicit saved basic voice restored')
        } else {
            assert(!basic.visible && names(modules).includes('espeak-ng') && voices.model.get_n_items() === 1000, 'basic-only system stays usable')
        }
        assert(voices.enable_search && voices.model.get_n_items() === 1000, 'large list searchable')
        // Open real narration and dropdown popovers, enter a unique term,
        // then select the native filtered row (not an index into our fixture).
        this._navbar._tts_popover.popup()
        await utils.wait(150)
        voices.activate()
        await utils.wait(250)
        const walk = function* (w) {
            yield w
            for(let child = w.get_first_child(); child; child = child.get_next_sibling()) yield* walk(child)
        }
        const search = [...walk(voices)].find(w => w instanceof Gtk.SearchEntry && w.get_mapped())
        assert(!!search, 'native dropdown search entry visible')
        search.set_text('Greek Voice 987')
        await utils.wait(350)
        const filtered = [...walk(voices)].find(w => w instanceof Gtk.ListView && w.get_mapped() && w.model?.get_n_items() === 1)
        assert(!!filtered, 'search filters one thousand voices to one')
        filtered.emit('activate', 0)
        assert(await waitFor(() => voices.selected === 987 && voices.sensitive), 'filtered selection maps original voice index')
        const settings = utils.settings('narration')
        assert(settings.get_string('voice-name') === 'Greek Voice 987' && settings.get_string('voice-language') === 'el', 'filtered voice and language saved')
        if (mode !== 'basic-only') {
            basic.active = false
            assert(await waitFor(() => !names(modules).includes('espeak-ng') && voices.model.get_n_items() === 2 && voices.sensitive), 'hide active basic engine returns to MBROLA')
            assert(!voices.enable_search, 'compact MBROLA menu has no redundant search')
            assert(settings.get_string('output-module') === 'espeak-ng-mbrola', 'fallback persisted')
        }
        console.log('VOICE_PICKER_COMPLETE ' + mode)
        Gio.Application.get_default().quit()
