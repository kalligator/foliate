        if (GLib.getenv('PDF_REOPEN_STAGE')) try {
            const stage=GLib.getenv('PDF_REOPEN_STAGE')
            await utils.wait(900)
            const file=this.root.file?.get_path()
            if(file!==GLib.getenv('PDF_REOPEN_EXPECTED'))throw Error('reopened wrong local PDF')
            if(stage==='initial'){
                this._view.viewSettings.max_column_count=1
                await this._view.goTo(2)
                await utils.wait(650)
            }
            const r=await this._view.webView.eval(`(()=>{const v=reader.view.renderer;return {index:v.index,pages:v.getContents().map(c=>({i:c.index,canvas:!!c.doc.querySelector('canvas'),text:c.doc.body.textContent.slice(0,200)}))}})()`)
            if(r.index!==2||!r.pages.some(x=>x.i===2&&x.canvas&&x.text.includes('RIGHT SIGMA')))throw Error('PDF reader failed to restore page 3 '+JSON.stringify(r))
            console.log('PDF_REOPEN_REAL_READER '+JSON.stringify({stage,key:this.#data.key,file,page:r.index,pages:r.pages}))
            this.root.close()
        } catch(e) { console.error('PDF_REOPEN_FAILED '+String(e));this.root.application.quit() }
