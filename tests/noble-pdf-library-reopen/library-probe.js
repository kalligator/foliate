        if (GLib.getenv('PDF_REOPEN_STAGE') === 'reopen') {
            ;(async()=>{
                await utils.wait(600)
                books.loadMore(Infinity)
                const items=Array.from(utils.gliter(books),x=>x[1])
                if(items.length!==1)throw Error('expected exactly one saved PDF library record')
                const record=items[0], key=books.getRecordKey(record), cached=getURIStore().getCached(key)
                if(!cached)throw Error('PDF URI missing after restart')
                console.log('PDF_REOPEN_LIBRARY '+JSON.stringify({key,cached}))
                this._books_view.emit('activate',record)
            })().catch(e=>{console.error('PDF_REOPEN_FAILED '+String(e));this.root.application.quit()})
        }
