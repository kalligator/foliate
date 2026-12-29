        await utils.wait(900)
        const manager = Adw.StyleManager.get_default()
        const settings = Gio.Settings.new('org.gnome.desktop.interface')
        const assert = (condition, message) => { if (!condition) throw Error(message) }
        assert(GLib.getenv('GTK_THEME') == null, 'GTK_THEME must be unset')
        assert(manager.color_scheme === Adw.ColorScheme.DEFAULT, 'App must follow system by default')
        assert(manager.system_supports_color_schemes, 'Runtime must support system color schemes')
        this._view.viewSettings.theme = 'graphite'
        this._view.viewSettings.invert = false
        let count = 0
        for (const [scheme, appScheme, dark] of [
            ['prefer-light', Adw.ColorScheme.DEFAULT, false],
            ['prefer-dark', Adw.ColorScheme.DEFAULT, true],
            ['default', Adw.ColorScheme.DEFAULT, false],
            ['prefer-dark', Adw.ColorScheme.FORCE_LIGHT, false],
            ['prefer-light', Adw.ColorScheme.FORCE_DARK, true],
        ]) {
            manager.color_scheme = appScheme
            settings.set_string('color-scheme', scheme)
            Gio.Settings.sync()
            await utils.wait(500)
            assert(manager.color_scheme === appScheme && manager.dark === dark, 'StyleManager ignored appearance policy')
            assert(this.root.has_css_class('is-dark') === dark, 'Window CSS did not follow system')
            const result = await this._view.webView.eval(`(() => {
                const doc=reader.view.renderer.getContents()[0]?.doc
                const link=doc.createElement('a'); link.href='#fixture'; link.textContent='fixture'; doc.body.append(link)
                const r={dark:reader.style.dark,bg:getComputedStyle(document.body).backgroundColor,fg:doc.defaultView.getComputedStyle(doc.documentElement).color,link:doc.defaultView.getComputedStyle(link).color};link.remove();return r
            })()`)
            const expected = dark ? {dark:true,bg:'rgb(43, 43, 43)',fg:'rgb(181, 181, 181)',link:'rgb(126, 165, 161)'} : {dark:false,bg:'rgb(196, 196, 196)',fg:'rgb(17, 18, 18)',link:'rgb(21, 91, 86)'}
            assert(JSON.stringify(result)===JSON.stringify(expected), 'Reader ignored system preference '+JSON.stringify(result))
            console.log('SYSTEM_APPEARANCE_PASS '+scheme+' app='+appScheme+' '+JSON.stringify(result))
            count++
        }
        console.log('SYSTEM_APPEARANCE_COMPLETE '+count)
        Gio.Application.get_default().quit()
