        if (globalThis.annotationRetentionTestMain) {
            globalThis.annotationRetentionTestCopy = this
            return
        }
        globalThis.annotationRetentionTestMain = this
        try {
            await utils.wait(900)
            const w=this._view.webView, stage=GLib.getenv('ANNOT_REPLAY_STAGE')
            const locate=async(start,end)=>w.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc,t=d.querySelector('p').firstChild,r=d.createRange();r.setStart(t,${start});r.setEnd(t,${end});return{value:reader.view.getCFI(0,r),text:r.toString(),color:'yellow',note:'Synthetic original note',created:'2026-01-01T00:00:00Z'}})()`)
            const first=await locate(0,9), second=await locate(10,20), third=await locate(21,29), fourth=await locate(30,40)
            if(stage==='initial'){
                await this.#data.addAnnotation(first)
                await this.#data.addAnnotation(second)
            } else {
                const before=this.#data.storage.get('annotations',[]).map(x=>x.value)
                const model=this.#data.annotations.export().map(x=>x.value)
                if(stage==='reopen'){
                    if(model.length!==2||!model.includes(first.value)||!model.includes(second.value))throw Error('wrong initial model '+JSON.stringify(model))
                    this.root.openCopy()
                    for(let i=0;i<30&&!globalThis.annotationRetentionTestCopy;i++)await utils.wait(100)
                    const copy=globalThis.annotationRetentionTestCopy
                    if(!copy||copy.#data!==this.#data||this.#data.views.size!==2)throw Error('shared book data missing in native copy')
                    await this.#data.addAnnotation(third)
                    this.#data.annotations.get(second.value).note='Edited valid note'
                    await utils.wait(250)
                    await this.#data.deleteAnnotation(this.#data.annotations.get(first.value))
                    await utils.wait(300)
                    const measure=()=>copy._view.webView.eval(`reader.view.renderer.getContents().map(c=>c.overlayer?.element.childElementCount??0).reduce((a,b)=>a+b,0)`)
                    const drawn=await measure();if(drawn!==2)throw Error('valid annotations not shared correctly: '+drawn)
                    copy.root.close();await utils.wait(350)
                    if(this.#data.views.size!==1)throw Error('copy did not close normally')
                    console.log('ANNOT_REPLAY_SHARED_COPY '+drawn)
                }else{
                    if(model.length!==2||!model.includes(second.value)||!model.includes(third.value)||model.includes(first.value))throw Error('wrong reopened model '+JSON.stringify(model))
                    if(this.#data.annotations.get(second.value).note!=='Edited valid note')throw Error('edited valid note not retained')
                    await this.#data.addAnnotation(fourth)
                }
                this.#data.storage.saveNow();await utils.wait(250)
                const after=this.#data.storage.get('annotations',[]).map(x=>x.value)
                console.log('ANNOT_REPLAY_COMPLETE '+JSON.stringify({stage,before,model,after,first:first.value,second:second.value,third:third.value,fourth:fourth.value}))
            }
            this.#data.storage.saveNow()
            console.log('ANNOT_REPLAY_STAGE '+stage)
        } catch(e) {console.error('ANNOT_REPLAY_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
