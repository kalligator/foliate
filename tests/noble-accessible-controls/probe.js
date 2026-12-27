        try {
            await utils.wait(900)
            this._headerbar_revealer.reveal_child=true;this._navbar_revealer.reveal_child=true;await utils.wait(600)
            GLib.file_set_contents(GLib.getenv('ATSPI_FIXTURE')+'/ready','ready')
            for(let i=0;i<80;i++){if(GLib.file_test(GLib.getenv('ATSPI_FIXTURE')+'/open-narration',GLib.FileTest.EXISTS))break;await utils.wait(100)}
            this._navbar._tts_popover.popup();await utils.wait(800)
            GLib.file_set_contents(GLib.getenv('ATSPI_FIXTURE')+'/narration-ready','ready')
            for(let i=0;i<80;i++){if(GLib.file_test(GLib.getenv('ATSPI_FIXTURE')+'/open-search',GLib.FileTest.EXISTS))break;await utils.wait(100)}
            this._navbar._tts_popover.popdown();this.toggleSearch();await utils.wait(700)
            GLib.file_set_contents(GLib.getenv('ATSPI_FIXTURE')+'/search-ready','ready')
            for(let i=0;i<80;i++){if(GLib.file_test(GLib.getenv('ATSPI_FIXTURE')+'/open-annotations',GLib.FileTest.EXISTS))break;await utils.wait(100)}
            const mark=await this._view.webView.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc,r=d.createRange();r.selectNodeContents(d.querySelector('p'));return{value:reader.view.getCFI(0,r),text:r.toString()}})()`)
            await this.#data.addAnnotation({...mark,color:'yellow',created:new Date().toISOString()});this.toggleAnnotations();await utils.wait(700);GLib.file_set_contents(GLib.getenv('ATSPI_FIXTURE')+'/annotations-ready','ready')
            const root=this.root
            for(let i=0;i<80;i++){if(GLib.file_test(GLib.getenv('ATSPI_FIXTURE')+'/open-library',GLib.FileTest.EXISTS))break;await utils.wait(100)}
            root.newWindow();await utils.wait(800)
            const libWindow=root.application.get_windows().find(w=>!w.file)
            const children=function*(w){yield w;for(let x=w.get_first_child();x;x=x.get_next_sibling())yield* children(x)}
            const library=[...children(libWindow)].find(w=>w.constructor.$gtype.name==='FoliateLibrary');if(!library)throw Error('library absent')
            library._search_bar.search_mode_enabled=true;library._search_entry.grab_focus();await utils.wait(600)
            GLib.file_set_contents(GLib.getenv('ATSPI_FIXTURE')+'/library-ready','ready')
            await utils.wait(18000)
        } catch(e) {console.error('ATSPI_FIXTURE_FAILED '+String(e.stack??e))}
        this.root.close()
