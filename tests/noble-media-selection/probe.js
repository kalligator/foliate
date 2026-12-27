        const stage = GLib.getenv('OVERLAY_EXPECT')
        const box = this._navbar.media_overlay_box, tts=this._navbar.tts_box
        await utils.wait(900)
        const setup=await this._view.webView.exec('reader.testOverlaySetup')
        console.log('OVERLAY_SETUP '+JSON.stringify(setup))
        if(!setup.hasOverlay || setup.duration!==12)throw Error('fixture metadata')
        const select=token=>this._view.webView.exec('reader.testOverlaySelection',token)
        const snapshot=async(label)=>{
            const state=await this._view.webView.exec('reader.testOverlayState')
            const result={box:box.state,tts:tts.state,...state}
            console.log('OVERLAY_STATE '+label+' '+JSON.stringify(result));return result
        }
        await select('BRAVO');await utils.wait(1100)
        let r=await snapshot('bravo')
        if(stage==='baseline'){
            if(r.tts!=='playing'||r.box!=='stopped'||r.audio.length!==0)throw Error('baseline mismatch')
            tts.stop();this.root.close();return
        }
        const check=(v,m)=>{if(!v)throw Error(m)}
        check(r.box==='playing'&&r.tts==='stopped'&&r.active.join()==='b'&&r.audio.length===1&&r.audio[0].time===5&&!r.audio[0].paused,'selected timed inline cue wrong')
        // Capture the real synthetic reader and its visible embedded-audio controls.
        if (GLib.getenv('OVERLAY_SCREENSHOT')) {
            this._navbar_revealer.reveal_child = true
            await utils.wait(250)
            this._navbar._tts_popover.popup()
            await utils.wait(350)
            const [ok, , , status] = GLib.spawn_sync(null,
                ['import', '-window', 'root', GLib.getenv('OVERLAY_SCREENSHOT')],
                null, GLib.SpawnFlags.SEARCH_PATH, null)
            if (!ok || status !== 0) throw Error('failed synthetic reader screenshot')
            this._navbar._tts_popover.popdown()
        }
        await select('UNMATCHED');await utils.wait(500);r=await snapshot('unmatched')
        check(r.box==='playing'&&r.audio.length===1&&!r.audio[0].paused&&r.active.join()==='b','unmatched selection disturbed current narration')
        box.pause();await utils.wait(250);r=await snapshot('paused')
        check(r.box==='paused'&&r.audio[0].paused,'pause failed')
        await select('ALPHA');await utils.wait(500);r=await snapshot('alpha')
        check(r.box==='playing'&&r.tts==='stopped'&&r.audio.length===2&&r.audio[0].paused&&r.audio[1].time===0&&!r.audio[1].paused&&r.active.join()==='a','start from paused selected cue failed')
        box.stop();await utils.wait(250);r=await snapshot('stopped')
        check(r.box==='stopped'&&r.audio.every(a=>a.paused)&&!r.active.length,'stop failed')
        await this._view.webView.exec('reader.testDelayOverlaySelection')
        await select('BRAVO');await utils.wait(120);box.stop();await utils.wait(1100);r=await snapshot('late')
        check(r.box==='stopped'&&r.audio.length===2&&r.audio.every(a=>a.paused),'late selection escaped Stop')
        await select('UNMATCHED');await utils.wait(900);r=await snapshot('unmatched-stopped')
        check(r.box==='stopped'&&r.tts==='stopped'&&r.audio.length===2,'unmatched stopped selection started audio')
        await select('BRAVO');await utils.wait(100);await select('ALPHA');await utils.wait(1100);r=await snapshot('latest')
        check(r.box==='playing'&&r.tts==='stopped'&&r.audio.length===3&&r.audio[2].time===0&&!r.audio[2].paused&&r.active.join()==='a','older selection escaped latest selection')
        box.stop();await utils.wait(200)
        console.log('OVERLAY_SELECTION_COMPLETE')
        this.root.close()
