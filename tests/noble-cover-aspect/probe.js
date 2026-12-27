        try {
            await utils.wait(900)
            const web=this._view.webView;Adw.StyleManager.get_default().color_scheme=Adw.ColorScheme.FORCE_DARK
            let id=0
            for(const [width,zoom] of [[900,1],[1650,1],[1650,1.3],[1650,1.7],[900,1.3]]){
                this.root.set_default_size(width,820);web.zoom_level=zoom;await utils.wait(450)
                for(const index of [0,1]){
                    await this._view.goTo(index);await utils.wait(550)
                    const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds');const offset={x:r.get_x(),y:r.get_y(),w:r.get_width(),h:r.get_height()}
                    const m=await web.eval(`(()=>{const r=reader.view.renderer,d=r.getContents()[0].doc,e=d.querySelector('img,svg'),b=e.getBoundingClientRect();return{index:r.getContents()[0].index,box:{x:b.x,y:b.y,w:b.width,h:b.height},fit:d.defaultView.getComputedStyle(e).objectFit}})()`)
                    const file=GLib.getenv('COVER_ASPECT_DIR')+'/cover-'+id+'.png';const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Native Aspect Fixture" | tail -1); test -n "$w" && import -window "$w" "$1"','_',file],null,GLib.SpawnFlags.SEARCH_PATH,null);if(!success||status!==0)throw Error('capture failed');console.log('COVER_ASPECT '+JSON.stringify({id:id++,width,zoom,offset,...m}))
                }
            }
            console.log('COVER_ASPECT_COMPLETE '+id)
        } catch(e) {console.error('COVER_ASPECT_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
