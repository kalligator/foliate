        try {
            await utils.wait(900)
            const web=this._view.webView;const stage=GLib.getenv('ZOOM_DEFAULT_STAGE')
            const snap=async label=>{await utils.wait(250);const m=await web.eval(`(()=>{const r=reader.view.renderer,c=r.getContents()[0],d=c.doc,f=d.defaultView.frameElement.getBoundingClientRect(),root=d.documentElement.getBoundingClientRect();return {index:c.index,dpr:window.devicePixelRatio,innerDpr:d.defaultView.devicePixelRatio,rootWidth:root.width,size:r.size,frameHeight:f.height,rootHeight:root.height}})()`);const out={label,zoom:web.zoom_level,...m};console.log('DEFAULT_ZOOM '+JSON.stringify(out));return out}
            if(stage==='set'){
                this._view.zoomRestore();this._view.actionGroup.lookup_action('zoom-in').activate(null);this._view.actionGroup.lookup_action('zoom-in').activate(null);const m=await snap('set');if(Math.abs(m.zoom-1.2)>.005)throw Error('wrong native zoom action result')
            }else{
                const initial=await snap('new-book');await this._view.goTo(1);const chapter=await snap('new-chapter');for(const m of [initial,chapter])if(Math.abs(m.zoom-1.2)>.005||Math.abs(m.rootWidth-m.size)>2.5||Math.abs(m.rootHeight-m.frameHeight)>2.5)throw Error('default zoom or chapter geometry lost');if(chapter.index!==1)throw Error('chapter turn failed')
            }
            console.log('DEFAULT_ZOOM_COMPLETE '+stage)
        }catch(e){console.error('DEFAULT_ZOOM_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
