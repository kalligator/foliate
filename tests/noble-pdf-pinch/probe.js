        try {
            await utils.wait(900)
            await this._view.goTo(1)
            await utils.wait(400)
            const w=this._view.webView
            // Controlled event in test-only document, not simulated hardware.
            await w.eval(`(() => {
                globalThis.__testPinchScale=1
                Object.defineProperty(visualViewport,'scale',{configurable:true,get:()=>globalThis.__testPinchScale})
                reader.view.renderer.setAttribute('zoom','1')
                return true
            })()`)
            await utils.wait(600)
            const measure=()=>w.eval(`reader.view.renderer.getContents().filter(x=>x.doc.defaultView.frameElement.style.display!=='none' && x.doc.defaultView.frameElement.parentElement.style.display!=='none').map(x=>{
                const c=x.doc.querySelector('#canvas canvas'),s=x.doc.querySelector('.textLayer span')
                const f=c.getBoundingClientRect(),r=x.doc.createRange();r.selectNodeContents(s)
                return {index:x.index,w:c.width,h:c.height,cw:f.width,ch:f.height,tw:r.getBoundingClientRect().width,text:r.toString()}
            })`)
            const a=await measure()
            console.log('NATIVE_PINCH_BASE '+JSON.stringify(a))
            if(a.length!==2||a.map(x=>x.index).join(',')!=='1,2')throw Error('expected two text pages in visible spread')
            const set=async n=>{
                await w.eval(`(globalThis.__testPinchScale=${n},visualViewport.dispatchEvent(new Event('resize')),true)`)
                for(let i=0;i<20;i++){
                    await utils.wait(150)
                    const x=await measure()
                    if(x.length===2&&x.every((z,j)=>Math.abs(z.w-a[j].w*n)<=2 && Math.abs(z.h-a[j].h*n)<=2))return x
                }
                throw Error('canvas density did not settle at '+n)
            }
            for(const n of [2,1]){
                const b=await set(n)
                console.log('NATIVE_PINCH '+n+' '+JSON.stringify(b))
                if(!b.every((z,j)=>z.index===a[j].index&&z.text===a[j].text&&Math.abs(z.cw-a[j].cw)<=1.5&&Math.abs(z.ch-a[j].ch)<=1.5&&Math.abs(z.tw-a[j].tw)<=1.5))throw Error('logical page geometry changed')
            }
            console.log('NATIVE_PINCH_COMPLETE')
        } catch(e) {console.error('NATIVE_PINCH_FAILED '+String(e.stack??e))}
        this.root.close()
