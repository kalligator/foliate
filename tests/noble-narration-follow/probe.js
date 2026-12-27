        const tts = this._navbar.tts_box
        await utils.wait(900)
        tts.start()
        await utils.wait(GLib.getenv('FOLLOW_MODE')==='marked-off' ? 2000 : 4800)
        if (tts.state !== 'playing') throw Error('automatic narration stopped unexpectedly')
        tts.stop(); await utils.wait(300)
        console.log('FOLLOW_NATIVE_COMPLETE')
        Gio.Application.get_default().quit()
