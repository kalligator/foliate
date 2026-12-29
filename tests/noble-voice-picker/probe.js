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
        const filter = tts._tts_voice_search
        const count = tts._tts_voice_count
        assert(tts._tts_voice_filter_box.visible && voices.model.get_n_items() === 1000 && count.label === '1000 / 1000', 'all 1000 choices, filter available')
        this._navbar._tts_popover.popup()
        await utils.wait(180)
        assert(filter.get_mapped(), 'native voice filter visible')
        for (const [query, expected] of [['eng', 2], ['eng york', 1], ['eng+york', 1], [' ENG + YORK ', 1], ['york', 0], ['en-us york', 1], ['chinese eng', 2], ['chinese york eng', 1], ['eng chinese', 0], ['franc montreal', 1], ['', 1000]]) {
            filter.text = query
            assert(await waitFor(() => voices.model.get_n_items() === expected && count.label.startsWith(expected + ' / ')), `search ${query || 'clear'} => ${expected}`)
        }
        filter.text = 'eng+york'
        assert(await waitFor(() => voices.model.get_n_items() === 1), 'conjunctive search selects only English New York')
        voices.activate()
        await utils.wait(250)
        const walk = function* (w) {
            yield w
            for(let child = w.get_first_child(); child; child = child.get_next_sibling()) yield* walk(child)
        }
        const longRow = [...walk(voices)].find(w => w instanceof Gtk.Label && w.get_mapped() && w.label?.includes('intentionally long'))
        assert(!!longRow && longRow.wrap && !longRow.get_layout().is_ellipsized(), 'long popup choice wraps without ellipsis')
        const filtered = [...walk(voices)].find(w => w instanceof Gtk.ListView && w.get_mapped() && w.model?.get_n_items() === 1)
        assert(!!filtered, 'native dropdown contains all matching results')
        filtered.model.selected = 0
        filtered.emit('activate', 0)
        assert(await waitFor(() => voices.selected === 0 && voices.sensitive), 'native filtered selection applied')
        const settings = utils.settings('narration')
        assert(settings.get_string('voice-language') === 'en-US-NYC', 'filtered long voice saved with original language')
        filter.text = ''
        assert(await waitFor(() => voices.model.get_n_items() === 1000 && voices.selected === 12), 'clear restores same original selection')
        filter.text = 'Greek Voice 987'
        assert(await waitFor(() => voices.model.get_n_items() === 1 && voices.selected === Gtk.INVALID_LIST_POSITION), 'filter excluding selected voice does not change saved selection')
        assert(settings.get_string('voice-language') === 'en-US-NYC', 'filter alone does not silently change preference')
        voices.selected = 0
        assert(await waitFor(() => voices.sensitive && settings.get_string('voice-language') === 'el'), 'filtered Greek voice and language saved')
        filter.text = ''
        assert(await waitFor(() => voices.model.get_n_items() === 1000 && voices.selected === 987), 'original Greek choice restored after clear')
        if (mode !== 'basic-only') {
            basic.active = false
            assert(await waitFor(() => !names(modules).includes('espeak-ng') && voices.model.get_n_items() === 2 && voices.sensitive), 'hide active basic engine returns to MBROLA')
            assert(!tts._tts_voice_filter_box.visible, 'compact MBROLA menu has no redundant search')
            assert(settings.get_string('output-module') === 'espeak-ng-mbrola', 'fallback persisted')
        }
        console.log('VOICE_PICKER_COMPLETE ' + mode)
        Gio.Application.get_default().quit()
