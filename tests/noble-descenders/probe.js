        try {
            await utils.wait(900)
            const web=this._view.webView;const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds')
            const offset={x:r.get_x(),y:r.get_y()}
            this._view.viewSettings.override_font=true;this._view.viewSettings.line_height=1.6
            const font=this._view.fontSettings;font.default_size=26
            for(const family of [0,1,0]){
                font.default=family;await utils.wait(600)
                const m=await web.eval(`(()=>{const renderer=reader.view.renderer,d=renderer.getContents()[0].doc,frame=d.defaultView.frameElement,f=frame.getBoundingClientRect();const arr=['first','next','single'].map(id=>{const e=d.getElementById(id),r=d.createRange();r.selectNodeContents(e);const rect=r.getBoundingClientRect(),s=d.defaultView.getComputedStyle(e); return{id,x:f.left+rect.left,y:f.top+rect.top,w:rect.width,h:rect.height,color:s.color,bg:s.backgroundColor,font:s.fontFamily,lineHeight:s.lineHeight,rects:r.getClientRects().length}});return{arr}})()`)
                const index=family===1?'sans':(this._descenderFirst?'serif-return':'serif');this._descenderFirst=true
                console.log('DESCENDER '+JSON.stringify({index,offset,...m}))
                const capture=GLib.getenv('DESCENDER_CAPTURE_DIR')+'/'+index+'.png'
                const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Native Descender Fixture" | tail -1); test -n "$w" && import -window "$w" "$1"','_',capture],null,GLib.SpawnFlags.SEARCH_PATH,null)
                if(!success||status!==0)throw Error('capture failed')
            }
            console.log('DESCENDER_COMPLETE')
        } catch(e) {console.error('DESCENDER_FAILED '+String(e.stack??e))}
        this.root.close()
