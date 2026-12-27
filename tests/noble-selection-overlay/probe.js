        try {
            await utils.wait(900)
            const web=this._view.webView
            const selection=await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc, f=d.defaultView.frameElement.getBoundingClientRect(),t=d.querySelector('p').firstChild,r=d.createRange();r.setStart(t,0);r.setEnd(t,9);const b=r.getBoundingClientRect();return{point:{x:f.x+(b.left+b.right)/2,y:f.y+b.bottom},value:reader.view.getCFI(0,r),text:r.toString()}})()`)
            let shown=[];const original=this._view.showPopover.bind(this._view)
            this._view.showPopover=(p,point,dir)=>{shown.push(p);original(p,point,dir)}
            let shared, detached=0, cycles=0, reused=true
            for(const name of ['dictionary','wikipedia','translate','dictionary','wikipedia','translate','dictionary','wikipedia','translate']) {
                this.#showSelection({type:'selection',value:selection.value,text:selection.text,content:selection.text,lang:'en',fontSize:18,pos:{point:selection.point,dir:'down'}})
                await utils.wait(130)
                const menu=shown.at(-1);if(!menu.visible)throw Error('selection menu not visible')
                if(!menu.activate_action('selection-tools.'+name,null))throw Error('tool action missing: '+name)
                await utils.wait(280)
                const tool=shown.at(-1);if(tool===menu||!tool.visible||tool.get_parent()!==this._view)throw Error('selection tool not shown: '+name)
                if(menu.visible)menu.popdown()
                if(!shared)shared=tool;else reused&&=tool===shared
                tool.popdown();await utils.wait(260)
                if(!tool.get_parent()&&!tool.visible)detached++
                cycles++
            }
            console.log('SELECTION_OVERLAY_COMPLETE '+JSON.stringify({cycles,detached,reused,actions:shared.testActions}))
        } catch(e) {console.error('SELECTION_OVERLAY_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
