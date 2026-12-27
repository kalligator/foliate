        try {
            await utils.wait(900)
            const windows=()=>Gtk.Window.list_toplevels()
            const descendants=function*(widget){yield widget;for(let x=widget.get_first_child();x;x=x.get_next_sibling())yield* descendants(x)}
            this.showInfo();await utils.wait(300)
            const info=windows().find(w=>w.title==='About This Book')
            if(!info)throw Error('missing book details window')
            const labels=[...descendants(info)].filter(x=>x instanceof Gtk.Label).map(x=>x.label)
            console.log('NATIVE_SERIES_FONTS DETAILS '+JSON.stringify(labels))
            if(!labels.includes('Series')||!labels.includes('Original Series (2.5)'))throw Error('missing rendered EPUB2 series and fractional position')
            info.close()
            const prefs=new ViewPreferencesWindow({view_settings:this._view.viewSettings,font_settings:this._view.fontSettings})
            prefs.present(this.root);await utils.wait(350)
            const combo=prefs._default_font
            const names=Array.from({length:combo.model.get_n_items()},(_,i)=>combo.model.get_string(i))
            console.log('NATIVE_SERIES_FONTS OPTIONS '+JSON.stringify(names))
            if(names.length!==3||!names[2].toLowerCase().includes('monospace'))throw Error('missing monospace option')
            const family=this._view.fontSettings
            const web=this._view.webView.get_settings()
            const widths=[],glyphs=[]
            const check=async(i,expected)=>{
                combo.selected=i
                await utils.wait(350)
                const actual=web.default_font_family
                const measured=await this._view.webView.eval(`(()=>{const doc=reader.view.renderer.getContents()[0].doc;const range=doc.createRange();range.selectNodeContents(doc.querySelector('p'));const measure=id=>{range.selectNodeContents(doc.getElementById(id));return range.getBoundingClientRect().width};const plain=range.getBoundingClientRect().width;return {plain,i:measure('narrow'),w:measure('wide'),author:doc.defaultView.getComputedStyle(doc.getElementById('author')).fontFamily,size:doc.defaultView.getComputedStyle(doc.querySelector('p')).fontSize}})()`)
                const width=measured.plain
                glyphs.push(measured)
                widths.push(width)
                console.log('NATIVE_SERIES_FONTS FONT '+JSON.stringify({i,actual,expected,property:family.default,width,measured}))
                if(family.default!==i||actual!==expected)throw Error('font change not applied in one selection')
            }
            // Select a real installed family once in the actual GTK dropdown.
            const serif=prefs._serif_font, model=serif.model
            const index=Array.from({length:model.get_n_items()},(_,i)=>i).find(i=>model.get_string(i)==='DejaVu Serif')
            if(index==null)throw Error('missing local fixture font')
            serif.selected=index; await utils.wait(350)
            if(getFamily(family.serif)!=='DejaVu Serif'||web.serif_font_family!=='DejaVu Serif')throw Error('first serif selection not applied')
            for(const i of [0,2,1,0])await check(i,getFamily([family.serif,family.sans_serif,family.monospace][i]))
            if(widths.some(x=>x<=0)||Math.abs(widths[0]-widths[3])>1||Math.abs(glyphs[1].i-glyphs[1].w)>1||Math.abs(glyphs[0].i-glyphs[0].w)<2||Math.abs(glyphs[3].i-glyphs[3].w)<2||glyphs[1].size!==glyphs[0].size||glyphs.some(g=>!g.author.includes('serif')))throw Error('actual monospace glyphs, font size, or publisher styling mismatch')
            prefs.close()
            console.log('NATIVE_SERIES_FONTS_COMPLETE')
        } catch(e) {console.error('NATIVE_SERIES_FONTS_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
