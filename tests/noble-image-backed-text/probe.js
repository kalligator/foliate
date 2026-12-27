        try {
            await utils.wait(900)
            const snap=()=>this._view.webView.eval(`(() => {
                const d=reader.view.renderer.getContents()[0].doc
                const metrics=id=>{let e=d.getElementById(id),s=d.defaultView.getComputedStyle(e);let r=e.getBoundingClientRect();return {position:s.position,color:s.color,bg:s.backgroundColor,image:s.backgroundImage,width:r.width,height:r.height}}
                const r=d.createRange();const text=d.getElementById('invisible-ocr').firstChild;r.setStart(text,0);r.setEnd(text,text.length);const cfi=reader.view.getCFI(0,r);const resolved=reader.view.resolveCFI(cfi)
                return {container:metrics('canvas-page'),layer:metrics('text-layer'),ocr:metrics('invisible-ocr'),visible:metrics('visible-overlay'),normal:metrics('normal-text'),plain:metrics('plain-absolute'),marked:d.getElementById('canvas-page').hasAttribute('data-foliate-image-composite'),spoofed:d.getElementById('normal-text').hasAttribute('data-foliate-image-composite'),range:r.toString(),cfi,roundTrip:resolved.anchor(d).toString()}
            })()`)
            for(const [dark,theme] of [[false,'default'],[false,'solarized'],[true,'solarized']]){
                Adw.StyleManager.get_default().color_scheme=dark?Adw.ColorScheme.FORCE_DARK:Adw.ColorScheme.FORCE_LIGHT
                this._view.viewSettings.theme=theme
                await utils.wait(700)
                console.log('OVERLAY_METRIC '+JSON.stringify({dark,theme,...await snap()}))
                const capture=GLib.getenv('OVERLAY_CAPTURE_DIR')+'/'+theme+'-'+dark+'.png'
                const [ok,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Foliate Pagination Regression" | tail -1); test -n "$w" && import -window "$w" "$1"','_',capture],null,GLib.SpawnFlags.SEARCH_PATH,null)
                if(!ok||status!==0)throw Error('capture failed')

            }
            console.log('OVERLAY_COMPLETE')
        } catch(e) {console.error('OVERLAY_FAILED '+String(e.stack??e))}
        this.root.close()
