        try {
            await utils.wait(900)
            const search=this._search_view,entry=this._search_entry,web=this._view.webView
            this._search_bar.search_mode_enabled=true
            await utils.wait(200)
            const find=async(query,{matchCase=true,matchDiacritics=true,matchWholeWords=false}={})=>{
                await search.reset();search.settings.scope='book';search.settings.match_case=matchCase;search.settings.match_diacritics=matchDiacritics;search.settings.match_whole_words=matchWholeWords;entry.text=query
                await search.search();await utils.wait(200)
                const model=search.model.model
                return Array.from({length:model?.get_n_items()??0},(_,i)=>({pos:i,cfi:model.get_item(i).item.cfi,label:model.get_item(i).item.label})).filter(x=>x.cfi)
            }
            const select=async(query,expected,opts)=>{
                const hits=await find(query,opts);if(hits.length!==1)throw Error('wrong native search count '+query+' '+JSON.stringify(hits))
                search.model.selected=hits[0].pos;await utils.wait(550)
                const m=await web.eval(`(()=>{const v=reader.view,r=v.renderer,c=r.getContents()[0],target=v.resolveNavigation(${JSON.stringify(hits[0].cfi)});return {index:c.index,anchor:target.anchor(c.doc).toString(),selection:c.doc.getSelection().toString()}})()`)
                console.log('NATIVE_TYPO_SEARCH_MATCH '+JSON.stringify({query,...m,label:hits[0].label}));if(m.index!==1||m.anchor!==expected||m.selection!==expected)throw Error('wrong real CFI range/selection '+query)
            }
            await select('Alpha-Beta Gamma','Alpha—Beta\u00a0Gamma')
            await select('"Amber-Blue"','“Amber–Blue”')
            await select("Don't",'Don’t')
            await select('xylophone','xylophone',{matchCase:false,matchDiacritics:true})
            await select('candle','candle',{matchWholeWords:true})
            if((await find('alpha-beta gamma')).length!==0)throw Error('case-sensitive option failed')
            if((await find('3-2')).length!==0)throw Error('mathematical minus conflated')
            // Simulate arriving searches during a pending native generator.
            search.settings.match_whole_words=false
            entry.text="Don't";const older=search.search()
            entry.text='Alpha-Beta Gamma';const newer=search.search()
            await Promise.all([older,newer]);await utils.wait(180)
            const model=search.model.model
            const rapid=Array.from({length:model?.get_n_items()??0},(_,i)=>model.get_item(i).item).filter(x=>x.cfi).map(x=>x.label)
            console.log('NATIVE_TYPO_SEARCH_LATEST '+JSON.stringify(rapid))
            if(rapid.length!==1||!rapid[0].includes('<b>Alpha—Beta'))throw Error('stale earlier search result mixed into new model')
            console.log('NATIVE_TYPO_SEARCH_COMPLETE')
        }catch(e){console.error('NATIVE_TYPO_SEARCH_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
