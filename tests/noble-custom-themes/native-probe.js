        await utils.wait(900)
        const mode = GLib.getenv('FOLIATE_CUSTOM_THEME_TEST')
        const names = themes.map(x=>x.name)
        const assert = (condition,message)=>{if(!condition)throw Error(message)}
        assert(names.includes('oled.json'),'OLED missing from loaded themes')
        const prefs=new ViewPreferencesWindow({view_settings:this._view.viewSettings,font_settings:this._view.fontSettings})
        prefs.present(this.root)
        await utils.wait(300)
        const cards=[]
        for(let child=prefs._theme_flow_box.get_first_child();child;child=child.get_next_sibling()) cards.push(child.get_child().get_first_child())
        assert(JSON.stringify(cards.map(b=>b.action_target.deep_unpack()))===JSON.stringify(names),'Native selector does not match loaded themes')
        if(mode==='select') {
            assert(this._view.viewSettings.theme==='default','New profile should retain Default')
            cards.find(b=>b.action_target.deep_unpack()==='oled.json').activate()
            await utils.wait(300)
        } else assert(cards.find(b=>b.action_target.deep_unpack()==='oled.json').active,'OLED card not active after restart')
        assert(this._view.viewSettings.theme==='oled.json','OLED selection not applied')
        assert(utils.settings('viewer.view').get_string('theme')==='oled.json','Selection not persisted as filename')
        this._view.viewSettings.invert=false
        const manager=Adw.StyleManager.get_default()
        for(const dark of [false,true]){
            manager.color_scheme=dark?Adw.ColorScheme.FORCE_DARK:Adw.ColorScheme.FORCE_LIGHT
            await utils.wait(350)
            const result=await this._view.webView.eval(`(()=>{const doc=reader.view.renderer.getContents()[0]?.doc;const link=doc.createElement('a');link.href='#fixture';link.textContent='fixture';doc.body.append(link);const r={dark:reader.style.dark,bg:getComputedStyle(document.body).backgroundColor,fg:doc.defaultView.getComputedStyle(doc.documentElement).color,link:doc.defaultView.getComputedStyle(link).color};link.remove();return r})()`)
            assert(result.dark===dark&&result.bg==='rgb(0, 0, 0)','OLED not pure black '+JSON.stringify(result))
            assert(result.fg===(dark?'rgb(184, 184, 184)':'rgb(230, 230, 230)'),'OLED ink lightness mismatch '+JSON.stringify(result))
            assert(result.link===(dark?'rgb(255, 179, 107)':'rgb(128, 207, 255)'),'OLED link hue mismatch '+JSON.stringify(result))
        }
        Gio.Settings.sync()
        console.log('OLED_NATIVE_PASS '+mode+' '+cards.length+' cards / both schemes black')
        prefs.close()
        Gio.Application.get_default().quit()
