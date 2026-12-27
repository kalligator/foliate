        try {
            await utils.wait(900)
            const p=new SelectionToolPopover()
            this._view.add_overlay(p);p.pointing_to=new Gdk.Rectangle({x:100,y:100,width:10,height:10})
            for(const [size,zoom,dark] of [[16,1,false],[24,1,false],[36,1,false],[24,1.25,true]]){
                this._view.webView.zoom_level=zoom
                Adw.StyleManager.get_default().color_scheme=dark?Adw.ColorScheme.FORCE_DARK:Adw.ColorScheme.FORCE_LIGHT
                await utils.wait(450)
                const test=await this._view.webView.exec('reader.testTranslateSelection',size)
                p.popup();await utils.wait(200)
                const output=await p.testTranslation({...test.payload, fontSize: Number.isFinite(test.payload.fontSize)?test.payload.fontSize*this._view.webView.zoom_level:undefined})
                console.log('TRANSLATE_METRIC '+JSON.stringify({size,zoom,dark,sourceSize:test.sourceSize,payloadFont:test.payload.fontSize,...output}))
                p.popdown();await utils.wait(200)
            }
            this._view.remove_overlay(p)
            console.log('TRANSLATE_COMPLETE')
        } catch(e) {console.error('TRANSLATE_FAILED '+String(e.stack??e))}
        this.root.close()
