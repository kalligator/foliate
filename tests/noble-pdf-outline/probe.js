        try {
            await utils.wait(900)
            this._view.viewSettings.max_column_count=1
            const toc=book.toc
            if(toc?.length!==5||toc[0].label!=='Container without destination'||toc[4].label!=='Valid destination')throw Error('wrong outline fixture')
            const hits=[];this._toc_view.connect('go-to-href',(_,href)=>hits.push(href))
            const index=()=>this._view.webView.eval('reader.view.renderer.index')
            for(const i of [0,1,2]){this._toc_view.emit('activate',i);await utils.wait(150)}
            const nullActivations=hits.length, after=await index()
            this._toc_view.emit('activate',3);await utils.wait(200);const numericActivated=hits.includes(toc[3].href)&&await index()===0;this._toc_view.emit('activate',4);await utils.wait(800)
            const x=await this._view.webView.eval(`(()=>{const v=reader.view.renderer;return {index:v.index,pages:v.getContents().map(c=>({i:c.index,canvas:!!c.doc.querySelector('canvas'),text:c.doc.body.textContent}))}})()`)
            if(after!==0||x.index!==1||!x.pages.some(z=>z.i===1&&z.canvas&&z.text.includes('ORIGINAL OUTLINE SECOND PAGE')))throw Error('valid outline navigation or page failed')
            console.log('PDF_OUTLINE_RESULT '+JSON.stringify({hrefs:toc.map(t=>t.href),nullActivations,numericActivated,validActivated:hits.includes(toc[4].href),index:x.index}))
            if(GLib.getenv('PDF_OUTLINE_MODE')==='candidate'&&(nullActivations!==0||!numericActivated))throw Error('null TOC container should not activate')
            console.log('PDF_OUTLINE_COMPLETE')
        }catch(e){console.error('PDF_OUTLINE_FAILED '+String(e.stack??e))}
        this.root.close()
