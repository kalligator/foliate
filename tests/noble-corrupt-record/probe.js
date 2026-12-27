        try {
            await utils.wait(600)
            const data = this.#data
            const cfi=await this._view.webView.eval('reader.view.lastLocation?.cfi')
            console.log('CORRUPT_OPEN '+JSON.stringify({id:book.metadata.identifier,key:data?.key,cfi}))
            const {corruptTestBooks}=await import('./library.js');const books=corruptTestBooks();books.loadMore(Infinity);console.log('CORRUPT_LIBRARY '+JSON.stringify(Array.from(utils.gliter(books),x=>books.getRecordKey(x[1]))))
            if(!data || !cfi)throw Error('reader not ready')
            await this._view.next(); await utils.wait(300)
            console.log('CORRUPT_END '+await this._view.webView.eval('reader.view.lastLocation?.cfi'))
            console.log('CORRUPT_COMPLETE')
        } catch(e) {console.error('CORRUPT_FAILED '+String(e.stack??e))}
        this.root.close()
