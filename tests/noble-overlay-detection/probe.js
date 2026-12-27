        const stage=GLib.getenv('OVERLAY_EXPECT'), variant=GLib.getenv('OVERLAY_VARIANT')
        const box=this._navbar.media_overlay_box, tts=this._navbar.tts_box
        await utils.wait(900)
        const setup=await this._view.webView.exec('reader.testOverlaySetup')
        const nativeSections=this.#book.sections.map(s=>!!s.mediaOverlay)
        const mode=this._navbar._tts_stack.visible_child_name
        console.log('OVERLAY_DETECTION_SETUP '+JSON.stringify({variant,stage,...setup,nativeSections,mode}))
        if(setup.hasOverlay!==(variant==='missing')||nativeSections[0]!==setup.hasOverlay)throw Error('fixture overlay mismatch')
        await this._view.webView.exec('reader.testOverlaySelection','BRAVO');await utils.wait(750)
        const state=await this._view.webView.exec('reader.testOverlayState')
        const r={mode,box:box.state,tts:tts.state,...state}
        console.log('OVERLAY_DETECTION_RESULT '+JSON.stringify(r))
        if(stage==='baseline'){
            if(mode!==(variant==='missing'?'tts':'media-overlay')||r.tts!=='playing'||r.audio.length!==0)throw Error('baseline mismatch')
        }else if(variant==='missing'){
            if(mode!=='media-overlay'||r.tts!=='stopped'||r.box!=='playing'||r.audio.length!==1||r.audio[0].time!==5||r.active.join()!=='b')throw Error('missing-duration recorded selection failed')
        }else{
            if(mode!=='tts'||r.tts!=='playing'||r.box!=='stopped'||r.audio.length!==0)throw Error('ghost duration selected wrong engine')
        }
        tts.stop();box.stop();console.log('OVERLAY_DETECTION_COMPLETE');this.root.close()
