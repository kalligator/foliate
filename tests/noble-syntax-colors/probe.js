        try {
            await utils.wait(900)
            const web=this._view.webView;const points=[];const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds');const offset={x:r.get_x(),y:r.get_y()}
            for(const [dark,theme] of [[false,'default'],...themes.flatMap(t=>[[false,t.name],[true,t.name]]),[false,'default']]){
                Adw.StyleManager.get_default().color_scheme=dark?Adw.ColorScheme.FORCE_DARK:Adw.ColorScheme.FORCE_LIGHT;this._view.viewSettings.theme=theme;await utils.wait(320)
                const m=await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc;const items=Object.fromEntries(['keyword','literal','comment','plain','prose','invisible','unsafe'].map(id=>{const e=d.getElementById(id),s=d.defaultView.getComputedStyle(e);const range=d.createRange();range.selectNodeContents(e);const rect=range.getBoundingClientRect(),f=d.defaultView.frameElement.getBoundingClientRect();return[id,{color:s.color,bg:s.backgroundColor,marked:e.hasAttribute('data-foliate-syntax-token'),adapted:!!e.style.getPropertyValue('--foliate-syntax-ink'),x:f.x+rect.x,y:f.y+rect.y,w:rect.width,h:rect.height}] }));const k=d.createRange();k.selectNodeContents(d.getElementById('keyword'));return{items,body:d.defaultView.getComputedStyle(d.body).backgroundColor,cfi:reader.view.getCFI(0,k),text:k.toString()}})()`)
                points.push({dark,theme,offset,...m});console.log('SYNTAX_COLORS '+JSON.stringify(points.at(-1)))
                if (['solarized','gray'].includes(theme)) {
                    const capture=GLib.getenv('SYNTAX_CAPTURE_DIR')+'/'+theme+'-'+dark+'.png'
                    const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Native Syntax Fixture" | tail -1); test -n "$w" && import -window "$w" "$1"','_',capture],null,GLib.SpawnFlags.SEARCH_PATH,null)
                    if(!success||status!==0)throw Error('capture failed')
                }
            }
            console.log('SYNTAX_COLORS_COMPLETE '+JSON.stringify({states:points.length}))
        } catch(e) {console.error('SYNTAX_COLORS_FAILED '+String(e.stack??e))}
        this.root.close()
