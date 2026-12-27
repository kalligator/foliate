        try {
            await utils.wait(900)
            const web=this._view.webView;const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds')
            const offset={x:r.get_x(),y:r.get_y()};const out=[];const seen=new Set()
            for(let i=0;i<13;i++){
                await utils.wait(400)
                const m=await web.eval(`(()=>{const renderer=reader.view.renderer,doc=renderer.getContents()[0].doc,frame=doc.defaultView.frameElement,f=frame.getBoundingClientRect(),c=frame.parentElement.parentElement.getBoundingClientRect();const lines=[...doc.querySelectorAll('pre code span')].flatMap(e=>{const r=doc.createRange();r.selectNodeContents(e);const color=doc.defaultView.getComputedStyle(e).color,bg=doc.defaultView.getComputedStyle(e).backgroundColor;return [...r.getClientRects()].filter(x=>f.left+x.left>=c.left+1&&f.left+x.right<=c.right-1&&f.top+x.top>=c.top+1&&f.top+x.bottom<=c.bottom-1).map(x=>({id:e.id,x:f.left+x.left,y:f.top+x.top,w:x.width,h:x.height,color,bg}))});return{index:renderer.getContents()[0].index,start:renderer.start,lines,c:{x:c.x,w:c.width},fg:doc.defaultView.getComputedStyle(doc.body).color,bg:doc.defaultView.getComputedStyle(doc.body).backgroundColor}})()`)
                for(const l of m.lines)seen.add(l.id)
                out.push({i,offset,...m});console.log('PRE_FRAGMENT '+JSON.stringify(out.at(-1)))
                const capture=GLib.getenv('PRE_CAPTURE_DIR')+'/spread-'+i+'.png'
                const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Native Pre Fragment Fixture" | tail -1); test -n "$w" && import -window "$w" "$1"','_',capture],null,GLib.SpawnFlags.SEARCH_PATH,null)
                if(!success||status!==0)throw Error('capture failed')
                if(seen.size===150)break
                await this._view.next()
            }
            console.log('PRE_FRAGMENT_COMPLETE '+JSON.stringify({unique:seen.size,spreads:out.length}))
        } catch(e) {console.error('PRE_FRAGMENT_FAILED '+String(e.stack??e))}
        this.root.close()
