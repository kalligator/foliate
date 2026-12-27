        const stage = GLib.getenv('OVERLAY_EXPECT')
        const box=this._navbar.media_overlay_box, tts=this._navbar.tts_box
        await utils.wait(900)
        const setup=await this._view.webView.exec('reader.testOverlaySetup')
        if(!setup.hasOverlay)throw Error('missing media overlay')
        const go=async i=>{await this._view.webView.exec('reader.testOverlayGoTo',i);await utils.wait(500)}
        const select=token=>this._view.webView.exec('reader.testOverlaySelection',token)
        const fire=(index,type)=>this._view.webView.exec('reader.testOverlayEvent',[index,type])
        const snapshot=async(label)=>{
            await utils.wait(750)
            const state=await this._view.webView.exec('reader.testOverlayState')
            const result={box:box.state,icon:box.defaultWidget.icon_name,tts:tts.state,...state}
            console.log('OVERLAY_STATE '+label+' '+JSON.stringify(result));return result
        }
        const check=(v,m)=>{if(!v)throw Error(m)}
        const active=(r,id)=>r.box==='playing'&&r.active.join()===id&&!r.audio.at(-1)?.paused&&r.tts==='stopped'
        box.play();let r=await snapshot('leading-empty')
        if(stage==='baseline'){
            check(r.box==='stopped'&&r.audio.length===0,'baseline leading gap mismatch')
            await go(1);box.play();r=await snapshot('a');check(active(r,'a'),'baseline valid cue')
            await fire(0,'ended');r=await snapshot('natural-end-at-gap')
            check(r.box==='stopped'&&r.audio.length===1,'baseline did not stop at empty')
            await go(5);box.play();r=await snapshot('b');check(active(r,'b'),'baseline valid cue b')
            box.backward();r=await snapshot('reverse-gap')
            check(r.box==='stopped'&&r.audio.length===2,'baseline reverse gap mismatch')
            console.log('OVERLAY_GAPS_BASELINE');this.root.close();return
        }
        check(active(r,'a')&&r.audio.length===1,'leading empty stopped playback')
        box.forward();r=await snapshot('forward-across-gaps')
        check(active(r,'b')&&r.audio.length===2,'next did not skip empty and unrelated overlays')
        box.backward();r=await snapshot('backward-across-gaps')
        check(active(r,'a')&&r.audio.length===3,'previous did not skip empty and unrelated overlays')
        await fire(2,'ended');r=await snapshot('natural-end-across-gaps')
        check(active(r,'b')&&r.audio.length===4,'natural audio end did not skip gaps')
        this._navbar_revealer.reveal_child = true
        await utils.wait(250)
        this._navbar._tts_popover.popup()
        await utils.wait(350)
        const [ok, , , status] = GLib.spawn_sync(null,
            ['import', '-window', 'root', GLib.getenv('OVERLAY_SCREENSHOT')],
            null, GLib.SpawnFlags.SEARCH_PATH, null)
        if (!ok || status !== 0) throw Error('failed synthetic gap screenshot')
        this._navbar._tts_popover.popdown()
        await fire(3,'ended');r=await snapshot('trailing-empty')
        check(r.box==='stopped'&&r.audio.length===4&&r.audio.every(a=>a.paused)&&!r.active.length,'trailing empty did not stop')
        await go(3);await select('EMPTY');r=await snapshot('unmatched-selection')
        check(r.box==='stopped'&&r.audio.length===4,'unmatched selection fell through')
        for (const section of [2,3,5]) {
            await this._view.webView.exec('reader.testOverlayStrict',section)
            r=await snapshot('strict-filter-'+section)
            check(r.box==='stopped'&&r.audio.length===4,'strict cue filter fell through')
        }
        box.play();r=await snapshot('restart-from-empty')
        check(active(r,'b')&&r.audio.length===5,'restart from empty failed')
        box.play();r=await snapshot('paused')
        check(r.box==='paused'&&r.audio.at(-1).paused,'pause failed')
        box.backward();r=await snapshot('paused-backward')
        check(r.box==='paused'&&r.audio.length===6&&r.audio.at(-1).paused&&r.active.join()==='a','paused previous lost state')
        box.play();r=await snapshot('resume')
        check(active(r,'a')&&r.audio.length===6,'resume failed')
        box.stop();r=await snapshot('stopped')
        check(r.box==='stopped'&&r.audio.every(a=>a.paused)&&!r.active.length,'stop failed')
        console.log('OVERLAY_GAPS_COMPLETE')
        this.root.close()
