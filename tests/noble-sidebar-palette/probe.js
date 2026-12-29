        await utils.wait(900)
        // Recreate the opaque GtkListView theme boundary even on hosts that
        // do not have the elementary Mint theme installed.
        if (GLib.getenv('FOLIATE_SIDEBAR_MODE') === 'opaque') {
            const opaque = new Gtk.CssProvider()
            opaque.load_from_data('listview.navigation-sidebar { background: #313131; color: white; }', -1)
            Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), opaque,
                Gtk.STYLE_PROVIDER_PRIORITY_THEME + 1)
        }
        this._flap.show_sidebar = true
        this._flap.collapsed = false
        this._view.viewSettings.invert = false
        const manager = Adw.StyleManager.get_default()
        const cases = themes.flatMap(t => [[t.name, true], [t.name, false]])
        for (const [theme, dark] of cases) {
            this._view.viewSettings.theme = theme
            manager.color_scheme = dark ? Adw.ColorScheme.FORCE_DARK : Adw.ColorScheme.FORCE_LIGHT
            await utils.wait(550)
            if (this.root.has_css_class('is-dark') !== dark) throw Error('Wrong appearance')
            const [ok, rect] = this._toc_view.compute_bounds(this.root)
            if (!ok || rect.size.width < 100 || rect.size.height < 50) throw Error('TOC not visible')
            const palette = themes.find(t => t.name === theme)[dark ? 'dark' : 'light']
            const key = `${theme}-${dark ? 'dark' : 'light'}`
            const [success, out] = GLib.spawn_command_line_sync('xdotool search --onlyvisible --class Foliate')
            if (!success) throw Error('No native window')
            const window = new TextDecoder().decode(out).trim().split('\n').at(-1)
            const filename = GLib.getenv('SCREEN_DIR') + '/' + key + '.png'
            const [, , , status] = GLib.spawn_sync(null, ['import', '-window', window, filename], null, GLib.SpawnFlags.SEARCH_PATH, null)
            if (status !== 0) throw Error('Could not capture native sidebar')
            const fg = this._toc_view.get_color().to_string()
            console.log('SIDEBAR_CASE ' + JSON.stringify({ key, palette, fg, x: rect.origin.x, y: rect.origin.y, w: rect.size.width, h: rect.size.height }))
        }
        Gio.Application.get_default().quit()
