        const tts = this._navbar.tts_box
        const fallback = GLib.getenv('NOBLE_TTS_EXPECT_FALLBACK') === '1'
        await utils.wait(900)
        // Quick read initializes saved preferences before any popover is opened;
        // an empty utterance must never start actual speech.
        tts.speak(undefined)
        await utils.wait(700)
        await tts.loadVoices()
        if (tts.state !== 'stopped') throw Error('automatic speech')
        if (tts._tts_module_dropdown.selected !== (fallback ? 0 : 1)) throw Error('wrong restored module')
        if (tts._tts_voice_dropdown.selected !== (fallback ? Gtk.INVALID_LIST_POSITION : 0)) throw Error('wrong restored voice')
        if (tts._tts_rate_scale.get_value() !== 35 || tts._tts_pitch_scale.get_value() !== -20) throw Error('wrong restored sliders')
        console.log('PREFS_RESTORED_OK')
        tts._tts_module_dropdown.selected = 0
        await utils.wait(350)
        tts._tts_voice_dropdown.selected = 0
        await utils.wait(200)
        tts._tts_rate_scale.set_value(10)
        tts._tts_pitch_scale.set_value(5)
        await utils.wait(350)
        console.log('PREFS_WRITTEN_OK')
        Gio.Application.get_default().quit()
