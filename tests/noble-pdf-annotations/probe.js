        try {
            await utils.wait(900)
            const w=this._view.webView, stage=GLib.getenv('PDF_ANNOT_STAGE')
            this.selection_popup=true
            await this._view.goTo(1); await utils.wait(600)
            const original=this._view.showPopover.bind(this._view)
            let clicked=false
            this._view.showPopover=(popover,point,dir)=>{
                original(popover,point,dir)
                if(stage==='initial'&&!clicked){clicked=true;setTimeout(()=>{if(!popover.activate_action('selection.highlight',null))console.error('NATIVE_PDF_ANNOTATION action failed')},250)}
                else setTimeout(()=>popover.popdown(),250)
            }
            const measure=()=>w.eval(`reader.view.renderer.getContents().map(c=>({i:c.index, drawn:c.overlayer?.element.childElementCount??0}))`)
            let cfi
            if(stage==='initial'){
                const sel=await w.eval(`reader.testHighlightPDF(2,'UNIQUE DELTA')`)
                cfi=sel.cfi; console.log('NATIVE_PDF_ANNOTATION SELECT '+JSON.stringify(sel))
                if(sel.selected!=='UNIQUE DELTA'||sel.index!==2)throw Error('wrong PDF selection CFI')
                await utils.wait(950)
            }else{
                const list=this.#data.storage.get('annotations',[])
                if(list.length!==1)throw Error('annotation missing from saved record '+JSON.stringify(list))
                cfi=list[0].value
            }
            const a=this.#data.annotations.get(cfi)
            const before=await measure();console.log('NATIVE_PDF_ANNOTATION '+stage+' '+JSON.stringify({annotation:a?.text,cfi,before}))
            if(a?.text!=='UNIQUE DELTA'||!before.some(x=>x.i===2&&x.drawn===1)||!before.every(x=>x.i===2||x.drawn===0))throw Error('annotation draw/persistence mismatch')
            await this._view.goTo(3);await utils.wait(350);await this._view.goTo(2);await utils.wait(600)
            const after=await measure();console.log('NATIVE_PDF_ANNOTATION RETURN '+JSON.stringify(after))
            if(!after.some(x=>x.i===2&&x.drawn===1))throw Error('annotation not redrawn on return')
            console.log('NATIVE_PDF_ANNOTATION_COMPLETE')
        } catch(e) {console.error('NATIVE_PDF_ANNOTATION_FAILED '+String(e.stack??e))}
        this.root.close()
