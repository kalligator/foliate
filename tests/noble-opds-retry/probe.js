        if (GLib.getenv('OPDS_FIXTURE_PORT')) {
            ;(async()=>{
                await utils.wait(500)
                const base='http://127.0.0.1:'+GLib.getenv('OPDS_FIXTURE_PORT'), getView=()=>this._opds_view.child
                this.showCatalog(base+'/retry')
                const waitFor=async expression=>{for(let i=0;i<60;i++){await utils.wait(100);try{if(await getView().eval(expression))return true}catch{}}return false}
                if(!await waitFor(`document.querySelector('#error p').textContent.includes('403 Forbidden')`))throw Error('forbidden error not displayed')
                console.log('OPDS_RETRY_ERROR '+JSON.stringify(await getView().eval(`document.querySelector('#error p').textContent.split('\\n')[0]`)))
                await getView().eval(`(()=>{document.querySelector('#error button').click();return true})()`)
                if(!await waitFor(`document.querySelector('#feed h1').textContent==='Recovered synthetic catalog' && document.querySelectorAll('opds-nav').length===1`))throw Error('retry did not recover')
                console.log('OPDS_RETRY_COMPLETE 403 surfaced; Retry loaded 200 catalog')
                this.root.application.quit()
            })().catch(e=>{console.error('OPDS_RETRY_FAILED '+String(e));this.root.application.quit()})
        }
