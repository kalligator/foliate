        try {
            await utils.wait(900)
            const search = this._search_view
            const entry = this._search_entry
            const list = () => {
                const model = search.model.model
                return Array.from({length:model.get_n_items()},(_,i)=>({pos:i,cfi:model.get_item(i).item.cfi,label:model.get_item(i).item.label}))
            }
            this._search_bar.search_mode_enabled=true
            await utils.wait(150)
            entry.text='lamp'
            await search.search()
            await utils.wait(250)
            const rows=list()
            console.log('NATIVE_PDF_SEARCH_ROWS '+JSON.stringify(rows))
            const hits=rows.filter(x=>x.cfi)
            if(rows.filter(x=>!x.cfi).map(x=>x.label).join(',')!=='1,2,4')throw Error('wrong PDF result group labels')
            if(hits.length!==3)throw Error('expected three actual native result rows')
            search.model.selected=hits[2].pos
            await utils.wait(550)
            const index=await this._view.webView.eval('reader.view.renderer.index')
            console.log('NATIVE_PDF_SEARCH_SELECTED '+index)
            if(index!==3)throw Error('wrong PDF page selected')
            entry.text='LAMP'
            await search.reset()
            search.settings.scope='section'
            await utils.wait(900)
            console.log('NATIVE_PDF_SEARCH_CURRENT '+JSON.stringify(list()))
            if(list().filter(x=>x.cfi).length!==1)throw Error('section search count')
            entry.text='not present anywhere'
            await search.search()
            await utils.wait(100)
            if(list().length!==0||this._sidebar_stack.visible_child_name!=='search-empty')throw Error('no results view')
            console.log('NATIVE_PDF_SEARCH_COMPLETE')
        } catch(e) {console.error('NATIVE_PDF_SEARCH_FAILED '+String(e.stack??e))}
        this.root.close()
