        if (GLib.getenv('OPDS_FIXTURE_PORT')) {
            ;(async()=>{
                await utils.wait(500)
                const apps=Gio.AppInfo.get_all_for_type('application/epub+zip').map(x=>x.get_id())
                console.log('CATALOG_OPEN_HANDLERS '+JSON.stringify(apps));if(apps.length!==1||apps[0]!=='synthetic-epub-receiver.desktop')throw Error('test handler not isolated')
                const base='http://127.0.0.1:'+GLib.getenv('OPDS_FIXTURE_PORT'), view=this._opds_view
                this.#addCatalog(base+'/opds')
                let ready=false;for(let j=0;j<60;j++){await utils.wait(150);try{ready=await view.child.eval('document.querySelectorAll("opds-pub").length===1')}catch{};if(ready)break}if(!ready)throw Error('catalog not rendered')
                await view.child.run(`document.querySelector('opds-pub').shadowRoot.querySelector('h1 a').click()`)
                ready=false;for(let j=0;j<60;j++){await utils.wait(100);try{ready=await view.child.eval('!!document.querySelector("opds-pub-full [slot=actions] button")')}catch{};if(ready)break}if(!ready)throw Error('acquisition not rendered')
                await view.child.run(`document.querySelector('opds-pub-full [slot=actions] button').click()`)
                const marker=GLib.getenv('OPDS_OPEN_DIR')+'/received.txt';let received=false,responded=false
                for(let j=0;j<80;j++){
                    await utils.wait(150);received=GLib.file_test(marker,GLib.FileTest.EXISTS);if(received)break
                    const list=Gtk.Window.get_toplevels();const wins=Array.from({length:list.get_n_items()},(_,i)=>list.get_item(i)).filter(w=>w.visible)
                    const dialog=wins.find(w=>typeof w.get_app_info==='function'&&typeof w.response==='function')
                    if(dialog&&!responded){const id=dialog.get_app_info()?.get_id();if(id==='synthetic-epub-receiver.desktop'){dialog.response(Gtk.ResponseType.OK);responded=true}else if(id)throw Error('unexpected handler selected: '+id)}
                }
                const file=GLib.getenv('OPDS_OPEN_DIR')+'/saved.epub';const exists=GLib.file_test(file,GLib.FileTest.EXISTS)
                console.log('CATALOG_OPEN_COMPLETE '+JSON.stringify({exists,received,responded,marker:received?new TextDecoder().decode(GLib.file_get_contents(marker)[1]).trim():null}))
                this.root.application.quit()
            })().catch(e=>{console.error('CATALOG_OPEN_FAILED '+String(e));this.root.application.quit()})
        }
