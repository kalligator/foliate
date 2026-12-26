        const navbar = this._navbar
        const tts = navbar.tts_box
        await utils.wait(900)
        const initial = await this._view.webView.eval('({ fixed:reader.view.isFixedLayout, pages:reader.view.renderer.getContents().map(x=>x.index), index:reader.view.renderer.index })')
        console.log('FIXED_INITIAL '+JSON.stringify(initial))
        if (!initial.fixed || initial.pages.length !== 2) throw Error('fixture did not open a two-page spread')
        navbar._tts_quick_play.emit('clicked')
        await utils.wait(2200)
        const after = await this._view.webView.eval('({ pages:reader.view.renderer.getContents().map(x=>x.index),index:reader.view.renderer.index })')
        console.log('FIXED_AFTER '+JSON.stringify(after)+' state='+tts.state)
        const expected = GLib.getenv('FIXED_EXPECT')
        if (expected === 'guarded' && (after.index < 2 || tts.state !== 'playing')) throw Error('auto advance interrupted')
        if (expected === 'unguarded' && tts.state !== 'stopped') throw Error('unguarded fixture did not reproduce')
        // Resize while still narrating: resize should not clear/stop the saved position.
        if (expected === 'guarded') {
            this.root.set_default_size(1120,760)
            await utils.wait(500)
            if (tts.state !== 'playing') throw Error('resize interrupted speech')
            navbar._tts_quick_stop.emit('clicked')
            await utils.wait(400)
            const pos=this.#data.storage.get('narrationPosition',null)
            console.log('FIXED_RESIZE_SAVED '+JSON.stringify(pos))
            if (pos?.index !== after.index) throw Error('resize cleared resume position')
        }
        this.root.close()
