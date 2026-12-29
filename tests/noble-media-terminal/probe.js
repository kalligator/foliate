        const stage = GLib.getenv('OVERLAY_EXPECT')
        const box=this._navbar.media_overlay_box, tts=this._navbar.tts_box
        await utils.wait(900)
        const setup=await this._view.webView.exec('reader.testOverlaySetup')
        if(!setup.hasOverlay)throw Error('missing media overlay')
        const select=token=>this._view.webView.exec('reader.testOverlaySelection',token)
        const fire=(index,type)=>this._view.webView.exec('reader.testOverlayEvent',[index,type])
        const snapshot=async(label)=>{
            const state=await this._view.webView.exec('reader.testOverlayState')
            const result={box:box.state,icon:box.defaultWidget.icon_name,tts:tts.state,...state}
            console.log('OVERLAY_STATE '+label+' '+JSON.stringify(result));return result
        }
        const check=(v,m)=>{if(!v)throw Error(m)}
        await select('BRAVO');await utils.wait(650)
        let r=await snapshot('bravo')
        check(r.box==='playing'&&r.active.join()==='b'&&r.audio.length===1,'wrong start')
        if(stage==='candidate'){
            const narrationPrefs=utils.settings('narration')
            check(!narrationPrefs.get_boolean('space-playback'),'recorded default is opt-out')
            narrationPrefs.set_boolean('space-playback',true)
            const root=this.root
            this._flap.show_sidebar=true;await utils.wait(180)
            this._library_button.grab_focus()
            check(root.get_focus()===this._library_button,'recorded playback library button focus')
            const space=async()=>{
                const [ok,,,status]=GLib.spawn_sync(null,['xdotool','key','space'],null,GLib.SpawnFlags.SEARCH_PATH,null)
                check(ok&&status===0,'real Space key failed');await utils.wait(350)
            }
            await space();r=await snapshot('space-pause')
            check(this.get_root()===root&&r.box==='paused'&&r.audio[0].paused&&r.tts==='stopped','recorded Space did not pause in book')
            await space();r=await snapshot('space-resume')
            check(this.get_root()===root&&r.box==='playing'&&!r.audio[0].paused&&r.tts==='stopped','recorded Space did not resume')
        }

        await fire(0,'ended');await utils.wait(500);r=await snapshot('ended')
        if(stage==='baseline'){
            check(r.box==='playing'&&r.audio[0].paused&&!r.active.length,'baseline natural end mismatch')
            box.play();await utils.wait(300);r=await snapshot('wrong-replay')
            check(r.box==='paused'&&r.audio.length===1,'baseline replay unexpectedly worked')
            box.stop();await select('BRAVO');await utils.wait(500)
            await fire(1,'error');await utils.wait(300);r=await snapshot('error')
            check(r.box==='playing'&&!r.audio[1].paused,'baseline error mismatch')
            box.stop();console.log('OVERLAY_TERMINAL_BASELINE');this.root.close();return
        }
        check(r.box==='stopped'&&r.icon==='media-playback-start-symbolic'&&r.audio[0].paused&&!r.active.length,'natural end not reflected in control')
        if (GLib.getenv('OVERLAY_SCREENSHOT')) {
            this._navbar_revealer.reveal_child = true
            await utils.wait(250)
            this._navbar._tts_popover.popup()
            await utils.wait(350)
            const [ok, , , status] = GLib.spawn_sync(null,
                ['import', '-window', 'root', GLib.getenv('OVERLAY_SCREENSHOT')],
                null, GLib.SpawnFlags.SEARCH_PATH, null)
            if (!ok || status !== 0) throw Error('failed synthetic terminal screenshot')
            this._navbar._tts_popover.popdown()
        }
        box.play();await utils.wait(600);r=await snapshot('replayed')
        check(r.box==='playing'&&r.audio.length===2&&!r.audio[1].paused&&r.active.join()==='a','one-click replay failed')
        await fire(0,'error');await fire(0,'ended');await utils.wait(200);r=await snapshot('stale-events')
        check(r.box==='playing'&&!r.audio[1].paused&&r.active.join()==='a','stale event stopped newer audio')
        await fire(1,'error');await utils.wait(350);r=await snapshot('error')
        check(r.box==='stopped'&&r.audio.every(a=>a.paused)&&!r.active.length,'error left native control playing')
        box.play();await utils.wait(600);r=await snapshot('after-error-replay')
        check(r.box==='playing'&&r.audio.length===3&&r.active.join()==='a','replay after error failed')
        box.stop();await utils.wait(200)
        await this._view.webView.exec('reader.testFailOverlayBlob')
        await select('BRAVO');await utils.wait(650);r=await snapshot('blob-failure')
        check(r.box==='stopped'&&r.audio.length===3&&r.audio.every(a=>a.paused)&&!r.active.length,'failed selection set playing')
        await select('BRAVO');await utils.wait(500);r=await snapshot('after-failed-selection')
        check(r.box==='playing'&&r.audio.length===4&&r.active.join()==='b','valid selection after failure failed')
        await fire(3,'ended');await utils.wait(300)
        box.forward();await utils.wait(300);r=await snapshot('no-next')
        check(r.box==='stopped'&&r.audio.length===4,'no-next faked playing')
        box.backward();await utils.wait(300);r=await snapshot('no-prev')
        check(r.box==='stopped'&&r.audio.length===4,'no-prev faked playing')
        check(r.tts==='stopped','hidden synthesizer unexpectedly started')
        console.log('OVERLAY_TERMINAL_COMPLETE')
        this.root.close()
