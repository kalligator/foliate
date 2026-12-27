        if (GLib.getenv('LIBRARY_SEARCH_FIXTURE')) {
            ;(async()=>{
                await utils.wait(900)
                const grid=this._books_view._scrolled.child
                const command=cmd=>GLib.spawn_command_line_sync('xdotool '+cmd)
                const focus=()=>{const f=this.root.get_focus();return f===this._search_entry||f?.is_ancestor(this._search_entry)}
                const snap=async label=>{await utils.wait(400);const row={label,mode:this._search_bar.search_mode_enabled,text:this._search_entry.text,focused:!!focus(),n:grid.model.get_n_items()};console.log('LIBRARY_SEARCH '+JSON.stringify(row));return row}
                grid.grab_focus();const start=await snap('start')
                command('key ctrl+f');const opened=await snap('ctrl-f')
                command('type Alpha');const typed=await snap('typed-alpha')
                grid.grab_focus();command('key ctrl+f');const refocus=await snap('refocus')
                command('key Escape');const esc=await snap('escape')
                grid.grab_focus();command('type Bravo');const direct=await snap('type-to-search')
                command('key Escape');const cleared=await snap('escape-again')
                this._sidebar_list_box.grab_focus();command('key ctrl+f');const sidebar=await snap('sidebar-ctrl-f');command('key Escape');await utils.wait(300)
                this.root.showHelpOverlay();await utils.wait(350)
                const children=function*(w){yield w;for(let x=w.get_first_child();x;x=x.get_next_sibling())yield* children(x)}
                const help=Gtk.Window.list_toplevels().find(w=>w instanceof Gtk.ShortcutsWindow)
                const shortcut=help&&[...children(help)].find(w=>w instanceof Gtk.ShortcutsShortcut&&w.accelerator==='<ctrl>f'&&w.title==='Search library…')
                if(help)help.close()
                console.log('LIBRARY_SEARCH_HELP '+JSON.stringify({shown:!!help,shortcut:!!shortcut}))
                this._main_stack.visible_child=this._catalog_toolbar_view;this._sidebar_list_box.grab_focus();command('key ctrl+f');const catalog=await snap('catalog')
                console.log('LIBRARY_SEARCH_COMPLETE '+JSON.stringify({initial:start.n===2,ctrl:opened.mode&&opened.focused,filter:typed.text==='Alpha'&&typed.n===1,refocus:refocus.mode&&refocus.focused&&refocus.text==='Alpha',escape:!esc.mode&&esc.text===''&&esc.n===2,direct:direct.mode&&direct.focused&&direct.n===1&&direct.text==='Bravo',cleared:!cleared.mode&&cleared.n===2,catalog:!catalog.mode,sidebar:sidebar.mode&&sidebar.focused,help:!!shortcut}))
                this.root.application.quit()
            })().catch(e=>{console.error('LIBRARY_SEARCH_FAILED '+String(e));this.root.application.quit()})
        }
