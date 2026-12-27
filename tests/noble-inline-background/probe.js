        try {
            await utils.wait(900)
            const web=this._view.webView;const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds')
            const offset={x:r.get_x(),y:r.get_y()}, manager=Adw.StyleManager.get_default()
            this._view.viewSettings.override_font=false
            let count=0
            for(const lineHeight of [1.5,1.2,1.0]) for(const theme of ['default','solarized','nord']) for(const dark of [false,true]){
                this._view.viewSettings.line_height=lineHeight;this._view.viewSettings.theme=theme;manager.color_scheme=dark?Adw.ColorScheme.FORCE_DARK:Adw.ColorScheme.FORCE_LIGHT;this._view.viewSettings.invert=false
                await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc;d.querySelectorAll('p').forEach(p=>p.style.lineHeight='${lineHeight}');return true})()`);await utils.wait(450)
                const result=await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc,f=d.defaultView.frameElement.getBoundingClientRect(),cs=e=>d.defaultView.getComputedStyle(e),arr=['first','next','single'].map(id=>{const e=d.getElementById(id),rg=d.createRange();rg.selectNodeContents(e);const b=rg.getBoundingClientRect(),s=cs(e);return{id,x:f.left+b.left,y:f.top+b.top,w:b.width,h:b.height,color:s.color,bg:cs(d.body).backgroundColor,inlineBg:s.backgroundColor,font:s.fontFamily,lineHeight:s.lineHeight,rects:rg.getClientRects().length}});const heading=['color-only','semantic-em','plain'].map(id=>{const s=cs(d.getElementById(id));return{id,color:s.color,style:s.fontStyle}});const controls=['opaque','block','gradient','nested'].map(id=>{const el=d.getElementById(id),s=cs(el);return{id,bg:s.backgroundColor,marked:el.hasAttribute('data-foliate-transparent-inline')}});return{arr,heading,controls,actualTheme:reader.style.theme.light.bg,dark:reader.style.dark}})()`)
                const index='sample-'+String(count++);console.log('INLINE '+JSON.stringify({index,theme,dark,lineHeight,offset,...result}))
                const capture=GLib.getenv('INLINE_CAPTURE_DIR')+'/'+index+'.png';const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Native Forced Inline Fixture" | tail -1); test -n "$w" && import -window "$w" "$1"','_',capture],null,GLib.SpawnFlags.SEARCH_PATH,null);if(!success||status!==0)throw Error('capture failed')
            }
            this._view.viewSettings.theme='default';manager.color_scheme=Adw.ColorScheme.FORCE_DARK;this._view.viewSettings.invert=true;await utils.wait(450)
            const invert=await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc,cs=id=>d.defaultView.getComputedStyle(d.getElementById(id));return{markers:d.querySelectorAll('[data-foliate-transparent-inline]').length,transparent:cs('first').backgroundColor,opaque:cs('opaque').backgroundColor,authoredColor:cs('color-only').color,plainColor:cs('plain').color,italic:cs('semantic-em').fontStyle,invert:reader.style.invert}})()`)
            console.log('INLINE_INVERT '+JSON.stringify(invert))
            if(!invert.invert||invert.markers||invert.transparent!=='rgba(0, 0, 0, 0)'||invert.opaque==='rgba(0, 0, 0, 0)'||invert.authoredColor===invert.plainColor||invert.italic!=='italic')throw Error('default invert roundtrip changed author styling '+JSON.stringify(invert))
            console.log('INLINE_COMPLETE '+count)
        }catch(e){console.error('INLINE_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
