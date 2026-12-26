        await utils.wait(900)
        const manager = Adw.StyleManager.get_default()
        let count = 0
        for (const theme of ['default','solarized','perfect-black']) {
            this._view.viewSettings.theme = theme
            for (const dark of [false,true]) for (const invert of [false,true]) {
                manager.color_scheme = dark ? Adw.ColorScheme.FORCE_DARK : Adw.ColorScheme.FORCE_LIGHT
                this._view.viewSettings.invert = invert
                await utils.wait(450)
                const result = await this._view.webView.eval(`(() => {
                    const { style } = reader, palette = style.dark ? style.theme.dark : style.theme.light
                    const doc = reader.view.renderer.getContents()[0]?.doc
                    const link = doc.createElement('a'); link.href='#fixture'; link.textContent='fixture link'; doc.body.append(link)
                    const normal = color => { const x=document.createElement('span'); x.style.color=color; document.body.append(x); const c=getComputedStyle(x).color; x.remove(); return c }
                    const fg = style.dark && style.invert ? style.theme.inverted.fg : palette.fg
                    const l = style.dark && style.invert ? style.theme.inverted.link : palette.link
                    const result = {dark:style.dark,invert:style.invert,bg:getComputedStyle(document.body).backgroundColor,expectedBg:normal(palette.bg),fg:doc.defaultView.getComputedStyle(doc.documentElement).color,expectedFg:normal(fg),link:doc.defaultView.getComputedStyle(link).color,expectedLink:normal(l),darkClass:document.documentElement.classList.contains('scheme-dark'),invertClass:document.body.classList.contains('invert')}
                    link.remove();return result
                })()`)
                console.log('PALETTE '+JSON.stringify({theme,dark,invert,...result}))
                if (result.dark !== dark || result.invert !== invert || result.darkClass !== dark || result.invertClass !== invert || result.bg !== result.expectedBg || result.fg !== result.expectedFg || result.link !== result.expectedLink) throw Error('palette mismatch '+JSON.stringify(result))
                count++
            }
        }
        console.log('PALETTE_COMPLETE '+count)
        Gio.Application.get_default().quit()
