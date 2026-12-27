        try {
            await utils.wait(900)
            const web=this._view.webView;this._view.grab_focus();const stage=GLib.getenv('FIXED_ZOOM_STAGE'),format=GLib.getenv('FIXED_ZOOM_FORMAT')
            const measure=async(label)=>{const r=await web.eval(`(()=>{const v=reader.view,ren=v.renderer,doc=ren.getContents()[0]?.doc,frame=doc?.defaultView?.frameElement,b=frame?.parentElement?.getBoundingClientRect(),canvas=doc?.querySelector('canvas');return{fixed:v.isFixedLayout,index:ren.index,innerWidth,innerHeight,width:b?.width,height:b?.height,hostW:ren.clientWidth,hostH:ren.clientHeight,zoomAttr:ren.getAttribute('zoom'),fitZoom:ren.getAttribute('fit-zoom'),scrollWidth:ren.scrollWidth,scrollHeight:ren.scrollHeight,scrollTop:ren.scrollTop,scrollLeft:ren.scrollLeft,canvasW:canvas?.width??0,canvasH:canvas?.height??0}})()`);console.log('FIXED_ZOOM '+JSON.stringify({label,z:web.zoom_level,...r}));return r}
            if(stage==='initial'){
                this._view.zoomRestore();await utils.wait(450);await measure('fit')
                for(let i=0;i<5;i++)this._view.actionGroup.activate_action('zoom-in',null)
                await utils.wait(750);await measure('zoom')
                await web.eval(`(()=>{const ren=reader.view.renderer;ren.scrollTop=ren.scrollHeight;ren.scrollLeft=ren.scrollWidth;return true})()`);await utils.wait(160);await measure('scroll')
                await this._view.next();await utils.wait(650);await measure('next')
            }else{
                await measure('reopened');this._view.zoomRestore();await utils.wait(650);await measure('reset')
                // Explicit numeric zoom remains independent of fit multiplier.
                await web.eval(`(()=>{const ren=reader.view.renderer;ren.setAttribute('zoom','1');return true})()`);await utils.wait(500);await measure('numeric')
                await web.eval(`(()=>{reader.view.renderer.setAttribute('fit-zoom','2');return true})()`);await utils.wait(500);await measure('numeric-independent')
                await web.eval(`(()=>{const ren=reader.view.renderer;ren.removeAttribute('zoom');ren.removeAttribute('fit-zoom');return true})()`);await utils.wait(500);await measure('numeric-restore')
            }
            console.log('FIXED_ZOOM_COMPLETE '+stage)
        }catch(e){console.error('FIXED_ZOOM_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
