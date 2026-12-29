        await utils.wait(900)
        const manager=Adw.StyleManager.get_default()
        const names=['default','gray','sepia','grass','cherry','sky','solarized','gruvbox','nord','rosepine','graphite','oled.json']
        let count=0
        for(const theme of names){
            this._view.viewSettings.theme=theme
            for(const [dark,invert] of [[false,false],[true,false],[true,true]]){
                manager.color_scheme=dark?Adw.ColorScheme.FORCE_DARK:Adw.ColorScheme.FORCE_LIGHT
                this._view.viewSettings.invert=invert
                await utils.wait(240)
                const result=await this._view.webView.eval(`(()=>{
                    const doc=reader.view.renderer.getContents()[0]?.doc
                    const link=doc.createElement('a');link.href='#fixture';link.textContent='fixture link';doc.body.append(link)
                    const st=doc.defaultView.getComputedStyle(doc.documentElement),body=doc.defaultView.getComputedStyle(doc.body),ls=doc.defaultView.getComputedStyle(link),ss=doc.defaultView.getComputedStyle(link,'::selection')
                    const result={dark:reader.style.dark,invert:reader.style.invert,fg:st.color,bgOuter:getComputedStyle(document.body).backgroundColor,bgInner:body.backgroundColor,link:ls.color,decoration:ls.textDecorationLine,selectionFg:ss.color,selectionBg:ss.backgroundColor,marker:getComputedStyle(document.getElementById('reading-marker')).backgroundColor}
                    link.remove();return result
                })()`)
                const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number)
                const filter=c=>{const [r,g,b]=c.map(x=>255-x),y=.213*r+.715*g+.072*b;return [r,g,b].map(x=>Math.max(0,Math.min(255,2*y-x)))}
                const L=c=>c.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0)
                const ratio=(a,b)=>{const [lo,hi]=[L(a),L(b)].sort((a,b)=>a-b);return(hi+.05)/(lo+.05)}
                const visual=s=>dark&&invert?filter(rgb(s)):rgb(s)
                const bg=rgb(result.bgOuter)
                const text=ratio(visual(result.fg),bg),link=ratio(visual(result.link),bg)
                const selection=ratio(visual(result.selectionFg),visual(result.selectionBg))
                const markerContrast=ratio(rgb(result.marker),bg)
                const ok=markerContrast>=3&&result.dark===dark&&result.invert===invert&&text>=4.5&&link>=4.5&&selection>=4.5&&result.decoration.includes('underline')
                console.log('CONTRAST_RESULT '+JSON.stringify({theme,dark,invert,textContrast:text,linkContrast:link,selectionContrast:selection,markerContrast,...result,pass:ok}))
                if(ok)count++
            }
        }
        const prefs=new ViewPreferencesWindow({view_settings:this._view.viewSettings,font_settings:this._view.fontSettings})
        prefs.present(this.root)
        await utils.wait(350)
        let page=prefs._theme_flow_box
        while(page&&!(page instanceof Adw.PreferencesPage))page=page.get_parent()
        if(page)prefs.visible_page=page
        await utils.wait(350)
        const buttons=[]
        for(let child=prefs._theme_flow_box.get_first_child();child;child=child.get_next_sibling()){
            const widget=child.get_child()
            buttons.push(widget.get_first_child())
        }
        const graphite=buttons.find(b=>b.action_target?.deep_unpack()==='graphite')
        if(!graphite)throw Error('Missing curated theme in native selector')
        graphite.activate()
        await utils.wait(300)
        if(this._view.viewSettings.theme!=='graphite')throw Error('Native selection action failed')
        if(JSON.stringify(buttons.map(b=>b.action_target?.deep_unpack()))!==JSON.stringify(names))throw Error('Native selector palette list mismatch')
        console.log('NATIVE_PALETTE_SELECTOR '+buttons.length)
        prefs.close()
        console.log('CONTRAST_COMPLETE '+count+'/36')
        Gio.Application.get_default().quit()
