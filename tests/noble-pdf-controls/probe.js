        try {
            await utils.wait(900)
            const w=this._view.webView
            const settings=this._view.viewSettings
            const snap=()=>w.eval(`({count:reader.view.renderer.getAttribute('max-column-count'), index:reader.view.renderer.index, pages:reader.view.renderer.getContents().map(c=>({i:c.index, w:c.doc.defaultView.frameElement.parentElement.getBoundingClientRect().width,h:c.doc.defaultView.frameElement.parentElement.getBoundingClientRect().height})), atStart:reader.view.renderer.atStart,atEnd:reader.view.renderer.atEnd})`)
            const check=async(i,pages,label)=>{
                await utils.wait(500)
                const x=await snap();console.log('NATIVE_PDF_CONTROL '+label+' '+JSON.stringify(x))
                if(x.index!==i||x.pages.map(p=>p.i).join(',')!==pages.join(',')||x.pages.some(p=>!(p.w>0&&p.h>0)))throw Error('spread mismatch '+label)
                return x
            }
            await this._view.goTo(1)
            await check(1,[1,2],'two pages from settings')
            settings.max_column_count=1
            await check(1,[1],'switch to one')
            await this._view.next(); await check(2,[2],'next inside spread')
            await this._view.next(); const end=await check(3,[3],'last page'); if(!end.atEnd)throw Error('end not recognized')
            await this._view.prev(); await check(2,[2],'previous to right')
            settings.max_column_count=2
            await check(2,[1,2],'restore two pages')
            settings.max_column_count=1
            await check(2,[2],'one page preserves right index')
            await this._view.prev(); await check(1,[1],'previous within spread')
            await this._view.prev(); const start=await check(0,[0],'first page');if(!start.atStart)throw Error('start not recognized')
            console.log('NATIVE_PDF_CONTROL_COMPLETE')
        } catch(e) {console.error('NATIVE_PDF_CONTROL_FAILED '+String(e.stack??e))}
        this.root.close()
