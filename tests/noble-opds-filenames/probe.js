        if (GLib.getenv('OPDS_FIXTURE_PORT')) {
            ;(async()=>{
                await utils.wait(500)
                const base='http://127.0.0.1:'+GLib.getenv('OPDS_FIXTURE_PORT'), view=this._opds_view
                this.#addCatalog(base+'/opds')
                for(let i=0;i<8;i++){
                    if(i)view.load(base+'/opds')
                    let ready=false;for(let j=0;j<60;j++){await utils.wait(150);try{ready=await view.child.eval('document.querySelectorAll("opds-pub").length===8')}catch{};if(ready)break}if(!ready)throw Error('catalog not rendered')
                    await view.child.run(`document.querySelectorAll('opds-pub')[${i}].shadowRoot.querySelector('h1 a').click()`)
                    ready=false;for(let j=0;j<60;j++){await utils.wait(100);try{ready=await view.child.eval('!!document.querySelector("opds-pub-full [slot=actions] button")')}catch{};if(ready)break}if(!ready)throw Error('publication acquisition not rendered')
                    await view.child.run(`document.querySelector('opds-pub-full [slot=actions] button').click()`)
                    ready=false;for(let j=0;j<60;j++){await utils.wait(100);ready=globalThis.catalogDownloadTests?.length===i+1;if(ready)break}if(!ready)throw Error('native download destination not reached')
                    await utils.wait(220)
                }
                console.log('CATALOG_DOWNLOAD_COMPLETE '+JSON.stringify(globalThis.catalogDownloadTests))
                this.root.application.quit()
            })().catch(e=>{console.error('CATALOG_DOWNLOAD_FAILED '+String(e));this.root.application.quit()})
        }
