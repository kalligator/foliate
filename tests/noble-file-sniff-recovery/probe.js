        if(GLib.getenv('FILE_SNIFF_FIXTURE'))try{
            await utils.wait(900)
            const path=this.root.file?.get_basename()
            const contents=await this._view.webView.eval(`reader.view.renderer.getContents().map(c=>({i:c.index,canvas:!!c.doc.querySelector('canvas'),text:c.doc.body.textContent.slice(0,300)}))`)
            if(path==='epub-disguised.pdf'){
                if(!contents.some(x=>x.text.includes('ALPHA CHAPTER'))||contents.some(x=>x.canvas))throw Error('EPUB magic not recognized')
                console.log('FILE_SNIFF_EPUB '+JSON.stringify({name:path,title:book.metadata.title,text:true}))
                this.root.openFile(Gio.File.new_for_path(GLib.getenv('FILE_SNIFF_FIXTURE')+'/invalid-structure.pdf'))
            }else if(path==='pdf-disguised.epub'){
                if(!this.sniffErrorObserved||!contents.some(x=>x.canvas&&x.text.includes('COVER INTRODUCTION')))throw Error('valid PDF recovery failed')
                console.log('FILE_SNIFF_PDF '+JSON.stringify({name:path,canvas:true,text:true,errorRecovered:true}))
                console.log('FILE_SNIFF_COMPLETE');this.root.close()
            }else throw Error('unexpected fixture path '+path)
        }catch(e){console.error('FILE_SNIFF_FAILED '+String(e.stack??e));this.root.close()}
