        if(GLib.getenv('FILE_SNIFF_FIXTURE'))try{
            await utils.wait(900)
            if(this.root.file?.get_basename()!=='sample.cbz'||!this.sniffErrorObserved)throw Error('wrong recovery fixture')
            const m=await this._view.webView.eval(`reader.view.renderer.getContents().map(c=>({i:c.index,images:[...c.doc.images].filter(x=>x.naturalWidth===480&&x.naturalHeight===640).length}))`)
            if(!m.some(x=>x.images===1))throw Error('CBZ recovery failed')
            console.log('FILE_SNIFF_COMPLETE '+JSON.stringify(m));this.root.close()
        }catch(e){console.error('FILE_SNIFF_FAILED '+String(e.stack??e));this.root.close()}
