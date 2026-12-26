        if (GLib.getenv('OPDS_FIXTURE_PORT')) {
            ;(async()=>{
                await utils.wait(500)
                const base='http://127.0.0.1:'+GLib.getenv('OPDS_FIXTURE_PORT')
                const check=async (path,expected,error=false)=>{
                    this.#addCatalog(path.startsWith('file:') ? path : base+path)
                    let result=null
                    for(let i=0;i<80;i++){
                        await utils.wait(120)
                        try {result=await this._opds_view.child.eval(`(()=>({title:globalThis.state?.title??'',rendered:!!document.querySelector('#feed main')?.children.length,detail:document.querySelector('#error p')?.innerText??''}))()`)}catch{}
                        if(result&&(error?result.detail.includes(expected):result.title===expected&&result.rendered))break
                    }
                    const ok=!!result&&(error?result.detail.includes(expected):result.title===expected&&result.rendered)
                    await utils.wait(180)
                    console.log('OPDS_RESULT '+JSON.stringify({path,result,ok}))
                    return ok
                }
                const publicOK=await check('/opds','Public Synthetic Catalog')
                const privateOK=await check('/auth','Private Synthetic Catalog')
                const deniedOK=await check('/denied','401',true)
                const malformedOK=await check('/bad','Invalid XML catalog',true)
                const leadingOK=await check('/leading','Whitespace Synthetic Catalog')
                const discoveryOK=await check('/html','Public Synthetic Catalog')
                this.#addCatalog(base+'/slow')
                await utils.wait(50)
                const replacementOK=await check('/leading','Whitespace Synthetic Catalog')
                const schemeOK=await check('file:///tmp/foliate-non-network-synthetic-catalog','Catalog URL must use HTTP or HTTPS',true)
                let downloadBlocked=false
                const oldError=this.root.error
                this.root.error=()=>{downloadBlocked=true}
                this._opds_view.download({href:'file:///tmp/foliate-non-network-synthetic-catalog',token:'synthetic'})
                await utils.wait(250)
                this.root.error=oldError
                const rows=[]
                for(let i=0;;i++){
                    const row=this._sidebar_list_box.get_row_at_index(i);if(!row)break
                    if(row.child.item.type==='catalog')rows.push([row.child.item.label,row.child.item.value])
                }
                const added=rows.filter(x=>x[1]?.startsWith(base))
                console.log('OPDS_CATALOG_ROWS '+JSON.stringify(added))
                console.log('OPDS_COMPLETE '+JSON.stringify({publicOK,privateOK,deniedOK,malformedOK,leadingOK,discoveryOK,schemeOK,downloadBlocked,replacementOK,saved:added.length===3&&!added.some(x=>x[1].endsWith('/slow'))}))
                await utils.wait(1200)
                this.root.application.quit()
            })().catch(e=>{console.error(e);this.root.application.quit()})
        }
