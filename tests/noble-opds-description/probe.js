        if (GLib.getenv('OPDS_FIXTURE_PORT')) {
            ;(async()=>{
                await utils.wait(500)
                const base='http://127.0.0.1:'+GLib.getenv('OPDS_FIXTURE_PORT'), view=this._opds_view
                const cases=[['/atom','VISIBLE ATOM DESCRIPTION'],['/atom-summary','VISIBLE PLAIN SUMMARY'],['/opds-json','VISIBLE JSON DESCRIPTION']]
                for (const [path,marker] of cases) {
                    this.#addCatalog(base+path)
                    let ready=false;for(let i=0;i<60;i++){await utils.wait(150);try{ready=await view.child.eval('document.querySelectorAll("opds-pub").length===1 && !document.querySelector("opds-pub-full")')}catch{};if(ready)break}
                    if(!ready)throw Error('catalog not rendered '+path)
                    await view.child.run(`window.__unsafeMessages=[];window.addEventListener('message',e=>window.__unsafeMessages.push(e.data));document.querySelector('opds-pub').shadowRoot.querySelector('h1 a').click()`)
                    let detail=false;for(let i=0;i<60;i++){await utils.wait(150);try{detail=await view.child.eval('!!document.querySelector("opds-pub-full [slot=actions] button")')}catch{};if(detail)break}if(!detail)throw Error('detail missing '+path)
                    await utils.wait(650)
                    const result=await view.child.eval(`(()=>{const el=document.querySelector('opds-pub-full'),f=el.shadowRoot.querySelector('iframe'),d=f.contentDocument;return{src:f.getAttribute('src'),contentDoc:!!d,text:d?.body?.innerText??'',height:f.getBoundingClientRect().height,unsafe:window.__unsafeMessages,sandbox:f.getAttribute('sandbox')}})()`)
                    console.log('DESCRIPTION_RESULT '+JSON.stringify({path,...result}))
                    if(!result.contentDoc||!result.text.includes(marker)||result.height<12||result.unsafe.length||result.sandbox!=='')throw Error('description or sandbox regression '+path)
                    const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Foliate" | tail -1); test -n "$w" && import -window "$w" "$1"','_',GLib.getenv('DESC_CAPTURE')+path+'.png'],null,GLib.SpawnFlags.SEARCH_PATH,null);if(!success||status!==0)throw Error('capture failed')
                }
                console.log('DESCRIPTION_COMPLETE');this.root.application.quit()
            })().catch(e=>{console.error('DESCRIPTION_FAILED '+String(e));this.root.application.quit()})
        }
