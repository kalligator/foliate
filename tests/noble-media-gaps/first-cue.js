        const stage = GLib.getenv('OVERLAY_EXPECT')
        const box=this._navbar.media_overlay_box, tts=this._navbar.tts_box
        await utils.wait(900)
        const setup=await this._view.webView.exec('reader.testOverlaySetup')
        if(!setup.hasOverlay)throw Error('missing media overlay')
        const snapshot=async(label)=>{
            await utils.wait(700)
            const state=await this._view.webView.exec('reader.testOverlayState')
            const result={box:box.state,icon:box.defaultWidget.icon_name,tts:tts.state,...state}
            console.log('OVERLAY_STATE '+label+' '+JSON.stringify(result));return result
        }
        const check=(v,m)=>{if(!v)throw Error(m)}
        const playing=(r,id)=>r.box==='playing'&&r.active.join()===id&&!r.audio.at(-1)?.paused&&r.tts==='stopped'
        box.play();let r=await snapshot('first-timed')
        check(playing(r,'a')&&r.audio.length===1,'first cue did not start')
        box.backward();r=await snapshot('previous-at-first-timed')
        if(stage==='baseline'){
            check(r.box==='stopped'&&r.audio.length===1&&r.audio[0].paused&&!r.active.length,'baseline first-boundary mismatch')
            console.log('OVERLAY_FIRST_BASELINE');this.root.close();return
        }
        check(playing(r,'a')&&r.audio.length===1&&r.audio[0].plays===1,'previous interrupted first cue')
        this._navbar_revealer.reveal_child = true
        await utils.wait(250)
        this._navbar._tts_popover.popup()
        await utils.wait(350)
        const [ok, , , status] = GLib.spawn_sync(null,
            ['import', '-window', 'root', GLib.getenv('OVERLAY_SCREENSHOT')],
            null, GLib.SpawnFlags.SEARCH_PATH, null)
        if (!ok || status !== 0) throw Error('failed synthetic first-boundary screenshot')
        this._navbar._tts_popover.popdown()
        box.play();r=await snapshot('paused')
        check(r.box==='paused'&&r.audio[0].paused,'pause failed')
        box.backward();r=await snapshot('paused-first-boundary')
        check(r.box==='paused'&&r.active.join()==='a'&&r.audio.length===1&&r.audio[0].paused,'paused first cue lost')
        box.play();r=await snapshot('resume-first')
        check(playing(r,'a')&&r.audio.length===1&&r.audio[0].plays===2,'first cue resume failed')
        box.forward();r=await snapshot('next')
        check(playing(r,'b')&&r.audio.length===2,'next across gap failed')
        box.backward();r=await snapshot('previous-valid')
        check(playing(r,'a')&&r.audio.length===3,'previous actual cue failed')
        box.backward();r=await snapshot('repeated-first-boundary')
        check(playing(r,'a')&&r.audio.length===3,'repeated previous interrupted first cue')
        box.forward();r=await snapshot('later-cue')
        check(playing(r,'b')&&r.audio.length===4,'later cue failed')
        await this._view.webView.exec('reader.testDelayPreviousSMIL','unrelated.smil')
        box.backward();r=await snapshot('previous-pending')
        check(playing(r,'b')&&r.audio.length===4,'pending lookup interrupted playback')
        box.stop();r=await snapshot('stop-pending')
        check(r.box==='stopped'&&r.audio.every(a=>a.paused)&&!r.active.length,'stop failed')
        await this._view.webView.exec('reader.testReleasePrevious')
        r=await snapshot('late-previous-after-stop')
        check(r.box==='stopped'&&r.audio.length===4&&!r.active.length,'late previous restarted audio')
        box.play();r=await snapshot('restart-later')
        check(playing(r,'b')&&r.audio.length===5,'restart later cue failed')
        await this._view.webView.exec('reader.testDelayPreviousSMIL','unrelated.smil')
        box.backward();r=await snapshot('previous-pending-again')
        check(playing(r,'b')&&r.audio.length===5,'pending lookup stopped playback')
        await this._view.webView.exec('reader.testOverlayEvent',[4,'ended'])
        r=await snapshot('natural-end-pending')
        check(r.box==='stopped'&&r.audio.length===5&&!r.active.length,'natural completion failed')
        await this._view.webView.exec('reader.testReleasePrevious')
        r=await snapshot('late-previous-after-end')
        check(r.box==='stopped'&&r.audio.length===5&&!r.active.length,'late Previous restarted ended audio')
        console.log('OVERLAY_FIRST_COMPLETE');this.root.close()
