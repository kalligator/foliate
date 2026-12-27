        if (GLib.getenv('OPDS_FIXTURE_PORT')) {
            ;(async()=>{
                await utils.wait(500)
                const base='http://127.0.0.1:'+GLib.getenv('OPDS_FIXTURE_PORT'), getView=()=>this._opds_view.child
                this.#addCatalog(base+'/opds')
                const waitFor=async expression=>{for(let i=0;i<60;i++){await utils.wait(100);try{if(await getView().eval(expression))return true}catch{}}return false}
                if(!await waitFor('document.querySelectorAll("opds-nav,opds-pub").length===6'))throw Error('catalog not rendered')
                const metrics=await getView().eval(`(()=>{const box=e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height}};return [...document.querySelectorAll('#feed .container')].map(e=>({group:e.classList.contains('carousel'),grid:getComputedStyle(e).gridTemplateColumns,items:[...e.children].map(c=>({tag:c.localName,title:c.getAttribute('heading'),href:c.getAttribute('href'),description:c.getAttribute('description'),cover:c.querySelector('img')?.getAttribute('src'),box:box(c)}))}))})()`)
                console.log('OPDS_NOFILE_METRICS '+JSON.stringify(metrics))
                if(metrics.length!==4 || metrics.some(x=>new Set(x.items.map(i=>i.tag)).size!==1))throw Error('mixed or missing grids')
                const all=metrics.flatMap(x=>x.items)
                for(const [title,cover,actions] of [['Physical book with cover',true,0],['Physical book without cover',false,0],['Grouped physical publication',true,0],['Digital publication',true,1]]){
                    const card=all.find(x=>x.title===title);if(!card||card.tag!=='opds-pub'||Boolean(card.cover)!==cover)throw Error('incorrect card '+title)
                    await getView().eval(`(()=>{[...document.querySelectorAll('opds-pub')].find(e=>e.getAttribute('heading')===${JSON.stringify(title)}).shadowRoot.querySelector('a').click();return true})()`)
                    if(!await waitFor(`document.querySelector('opds-pub-full h1')?.textContent === ${JSON.stringify(title)}`))throw Error('publication did not open: '+title)
                    const detail=await getView().eval(`(()=>{const e=document.querySelector('opds-pub-full');return{title:e.querySelector('h1').textContent,actions:e.querySelector('[slot="actions"]').childElementCount,cover:e.querySelector('img').getAttribute('src')}})()`)
                    if(detail.actions!==actions||Boolean(detail.cover)!==cover)throw Error('incorrect acquisition/cover '+JSON.stringify(detail))
                    console.log('OPDS_NOFILE_DETAIL '+JSON.stringify(detail))
                    await getView().eval(`(()=>{location.hash='';return true})()`)
                    if(!await waitFor(`!document.querySelector('opds-pub-full')`))throw Error('did not restore feed')
                }
                const nav=all.filter(x=>x.tag==='opds-nav');if(nav.length!==2||nav.some(x=>!x.href.endsWith('%2Fsub')))throw Error('navigation lost')
                await getView().eval(`(()=>{document.querySelector('opds-nav[heading="Grouped navigation"]').shadowRoot.querySelector('a').click();return true})()`)
                if(!await waitFor(`location.search.includes('%2Fsub') && document.querySelectorAll('opds-nav').length===1 && document.querySelectorAll('opds-pub').length===0`))throw Error('catalog navigation failed')
                console.log('OPDS_NOFILE_COMPLETE 6 cards, 4 publication details, 2 navigations, 4 homogeneous grids')
                this.root.application.quit()
            })().catch(e=>{console.error('OPDS_NOFILE_FAILED '+String(e));this.root.application.quit()})
        }
