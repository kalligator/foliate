        await utils.wait(900)
        this.selection_popup=true
        const popovers=()=>{const out=[];for(let c=this._view.get_first_child();c;c=c.get_next_sibling())if(c instanceof SelectionPopover&&c.visible)out.push(c);return out}
        const reset=async()=>{
            popovers().forEach(p=>p.popdown());await utils.wait(200)
            return this._view.webView.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc;d.getSelection().removeAllRanges();return true})()`)
        }
        const coordinate=async offset=>this._view.webView.eval(`(()=>{
            const d=reader.view.renderer.getContents()[0].doc
            const p=d.querySelector('p');const t=d.createTreeWalker(p,NodeFilter.SHOW_TEXT).nextNode()
            const r=d.createRange();r.setStart(t,${offset});r.setEnd(t,${offset+1})
            const b=r.getBoundingClientRect();return {x:(b.left+b.right)/2,y:(b.top+b.bottom)/2}
        })()`)
        const pos=await coordinate(2), pos2=await coordinate(15)
        const send=async(type,point=pos,id=1,primary=true,pointerType='touch')=>this._view.webView.eval(`(()=>{
            const d=reader.view.renderer.getContents()[0].doc,t=d.elementFromPoint(${point.x},${point.y})??d.querySelector('p')
            const e=new d.defaultView.PointerEvent(${JSON.stringify(type)},{bubbles:true,cancelable:true,pointerType:${JSON.stringify(pointerType)},isPrimary:${primary},pointerId:${id},button:0,buttons:${type==='pointerup'?0:1},clientX:${point.x},clientY:${point.y}})
            t.dispatchEvent(e);return true
        })()`)
        const selected=()=>this._view.webView.eval('reader.view.renderer.getContents()[0].doc.getSelection().toString()')
        let count=0
        await reset();await send('pointerdown');await utils.wait(600)
        const single=await selected();await send('pointermove',pos2);await utils.wait(120)
        const multi=await selected();await send('pointerup',pos2);await utils.wait(300)
        const pass=single.trim().length>0&&multi.length>single.length&&popovers().length===1
        console.log('TOUCH_LONG '+JSON.stringify({single,multi,popovers:popovers().length,pass}));if(pass)count++
        await reset();await send('pointerdown');await send('pointermove',{x:pos.x+20,y:pos.y});await utils.wait(600);await send('pointerup')
        let ok=!(await selected())&&!popovers().length;console.log('TOUCH_SWIPE '+ok);if(ok)count++
        await reset();await send('pointerdown');await send('pointerdown',pos,2,false);await utils.wait(600);await send('pointerup');await send('pointerup',pos,2,false)
        ok=!(await selected())&&!popovers().length;console.log('TOUCH_PINCH '+ok);if(ok)count++
        await reset();await send('pointerdown');await utils.wait(600);await send('pointercancel');await utils.wait(120)
        ok=!(await selected())&&!popovers().length;console.log('TOUCH_CANCEL '+ok);if(ok)count++
        await reset();await send('pointerdown',pos,1,true,'mouse');await utils.wait(600);await send('pointerup',pos,1,true,'mouse')
        ok=!(await selected())&&!popovers().length;console.log('TOUCH_MOUSE '+ok);if(ok)count++
        console.log('TOUCH_SELECTION_COMPLETE '+count+'/5')
        Gio.Application.get_default().quit()
