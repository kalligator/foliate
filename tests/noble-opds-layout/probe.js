        if (GLib.getenv('OPDS_FIXTURE_PORT')) {
            ;(async()=>{
                await utils.wait(500)
                const base='http://127.0.0.1:'+GLib.getenv('OPDS_FIXTURE_PORT')
                this.#addCatalog(base+'/opds')
                let ready=false
                for(let i=0;i<60;i++){
                    await utils.wait(150)
                    try {ready=await this._opds_view.child.eval('document.querySelectorAll("opds-nav").length===3')}catch{}
                    if(ready)break
                }
                if(!ready)throw Error('catalog not rendered')
                const metrics=[]
                for(const width of [1250,900,700,600,500,1250]){
                    this.root.set_default_size(width,760);await utils.wait(600)
                    const r=await this._opds_view.child.eval(`(()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};const rows=[...document.querySelectorAll('opds-nav')].map(e=>{const s=e.shadowRoot;const a=s.querySelector('h1 a'),h=s.querySelector('h1'),n=s.querySelector('#count');const style=getComputedStyle(h);const range=document.createRange();range.selectNodeContents(a);return{host:box(e),title:box(h),number:box(n),lines:[...range.getClientRects()].map(r=>({w:r.width,h:r.height})),font:style.fontSize,lineHeight:style.lineHeight,text:a.textContent}});return{innerWidth,feed:box(document.querySelector('#feed')),scrollWidth:document.querySelector('#feed').scrollWidth,rows}})()`)
                    metrics.push(r);console.log('OPDS_LAYOUT '+JSON.stringify({width,...r}))
                }
                console.log('OPDS_LAYOUT_COMPLETE '+JSON.stringify({n:metrics.length,allTitles:metrics.every(m=>m.rows.length===3&&m.rows.every(x=>x.title.w>0&&x.title.h>0&&x.lines.every(l=>l.h>0))),horizontalOverflow:metrics.map(m=>m.scrollWidth-m.feed.w)}))
                this.root.application.quit()
            })().catch(e=>{console.error('OPDS_LAYOUT_FAILED '+String(e));this.root.application.quit()})
        }
