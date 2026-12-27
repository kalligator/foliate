        try {
            await utils.wait(900)
            const p=new SelectionToolPopover()
            this._view.add_overlay(p)
            p.pointing_to=new Gdk.Rectangle({x:100,y:100,width:10,height:10})
            for(const scheme of [Adw.ColorScheme.FORCE_LIGHT,Adw.ColorScheme.FORCE_DARK]){
                Adw.StyleManager.get_default().color_scheme=scheme
                await utils.wait(250)
                for(const name of ['dictionary','wikipedia','translate']){
                    p.popup()
                    const metrics=await p.testLoad(name)
                    console.log('POPUP_METRIC '+JSON.stringify({name,dark:Adw.StyleManager.get_default().dark,...metrics}))
                    p.popdown()
                    await utils.wait(100)
                }
            }
            await utils.wait(400)
            p.popup()
            await utils.wait(250)
            if(!p.get_mapped())throw Error('popup must be mapped for live switch')
            await p.testLoad('translate')
            Adw.StyleManager.get_default().color_scheme=Adw.ColorScheme.FORCE_LIGHT
            await utils.wait(350)
            console.log('POPUP_SWITCH '+JSON.stringify({want:Adw.StyleManager.get_default().dark?'dark':'light',mapped:p.get_mapped(),...await p.testTheme()}))
            Adw.StyleManager.get_default().color_scheme=Adw.ColorScheme.FORCE_DARK
            await utils.wait(350)
            console.log('POPUP_SWITCH '+JSON.stringify({want:Adw.StyleManager.get_default().dark?'dark':'light',mapped:p.get_mapped(),...await p.testTheme()}))
            p.popdown()
            this._view.remove_overlay(p)
            console.log('POPUP_COMPLETE')
        } catch(e) {console.error('POPUP_FAILED '+String(e.stack??e))}
        this.root.close()
