        try {
            await utils.wait(900)
            this._view.viewSettings.animated=false
            const web=this._view.webView
            const snapshot=async label=>{await utils.wait(250);const m=await web.eval(`(()=>{const r=reader.view.renderer,c=r.getContents()[0],doc=c?.doc;return {index:c?.index,page:r.page,pages:r.pages,scrolled:r.scrolled,start:r.start,size:r.size,view:r.viewSize,range:reader.view.lastLocation?.cfi,content:doc?.body?.textContent?.trim()?.length??0,images:[...doc?.images??[]].filter(i=>i.naturalWidth).length}})()`);console.log('ISSUE1712_METRIC '+label+' '+JSON.stringify(m));return m}
            const first=await snapshot('open')
            // Turns use actual native reader navigation. No original text logged.
            for(let i=0;i<8;i++){await this._view.next();await snapshot('next-'+i)}
            for(let i=0;i<6;i++){await this._view.goTo(i);await snapshot('goto-'+i)}
            this._view.viewSettings.scrolled=true;await utils.wait(500)
            await this._view.goTo(0);await snapshot('scrolled-start')
            for(let i=0;i<5;i++){await this._view.next();await snapshot('scrolled-next-'+i)}
            // Native TOC widget emits exactly the same activation as selecting a row.
            const hits=[];this._toc_view.connect('go-to-href',(_,href)=>hits.push(href))
            this._toc_view.emit('activate',0);await utils.wait(350);await snapshot('toc-first')
            this._toc_view.emit('activate',book.toc.length-1);await utils.wait(350);await snapshot('toc-last')
            console.log('ISSUE1712_TOC '+JSON.stringify({activations:hits.length,count:book.toc.length}))
            if(hits.length!==2)throw Error('TOC activation failed')
            console.log('ISSUE1712_COMPLETE')
        }catch(e){console.error('ISSUE1712_FAILED '+String(e.stack??e))}
        this.root.close()
