        try {
            await utils.wait(900)
            const manager=Adw.StyleManager.get_default();manager.color_scheme=Adw.ColorScheme.FORCE_LIGHT;this._view.viewSettings.theme='default';await utils.wait(500)
            const web=this._view.webView;const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds')
            const select=(index)=>web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc, f=d.defaultView.frameElement.getBoundingClientRect(),p=d.querySelectorAll('p')[${index}], t=p.firstChild,r=d.createRange();r.setStart(t,0);r.setEnd(t,Math.min(t.length,45));const b=r.getBoundingClientRect();return{x:f.x+b.left,y:f.y+b.top,w:b.width,h:b.height,cfi:reader.view.getCFI(0,r),text:r.toString(),rects:r.getClientRects().length}})()`)
            const records=[];for(const [i,color] of [[0,'yellow'],[1,'orange']]){const a=await select(i);if(a.rects!==1)throw Error('fixture selection wrapped');await this.#data.addAnnotation({value:a.cfi,text:a.text,color,created:'2026-01-01T00:00:00Z'});records.push({color,...a})}
            await utils.wait(500);const target=GLib.getenv('NIGHT_HIGHLIGHT_DIR')+'/highlights.png';const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Foliate Pagination Regression" | tail -1); test -n "$w" && import -window "$w" "$1"','_',target],null,GLib.SpawnFlags.SEARCH_PATH,null);if(!success||status!==0)throw Error('capture failed')
            console.log('NIGHT_HIGHLIGHT_COMPLETE '+JSON.stringify({offset:{x:r.get_x(),y:r.get_y()},records}))
        }catch(e){console.error('NIGHT_HIGHLIGHT_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
