        try {
            await utils.wait(800)
            if(!GLib.getenv('COLUMN_TEST'))return
            const w=this._view.webView; await import('gi://GdkX11?version=4.0');const xid=this.root.get_surface().get_xid()
            const resize=async(a,b)=>{GLib.spawn_command_line_sync(`xdotool windowsize ${xid} ${a} ${b}`);await utils.wait(100)}
            const snap=async label=>{await utils.wait(220); const m=await w.eval(`(()=>{const r=reader.view.renderer,c=r.getContents()[0],d=c?.doc,f=d?.defaultView?.frameElement,a=f?.getBoundingClientRect(),b=d?.documentElement?.getBoundingClientRect(),p=f?.parentElement?.parentElement?.getBoundingClientRect();let visible=0,clips=0; if(a&&p&&d.body){const walker=d.createTreeWalker(d.body,NodeFilter.SHOW_TEXT);for(let n;n=walker.nextNode();){if(!n.nodeValue.trim())continue;const range=d.createRange();range.selectNodeContents(n); for(const q of range.getClientRects()){const l=q.left+a.left,rr=q.right+a.left,t=q.top+a.top,bb=q.bottom+a.top;if(rr<=p.left+2||l>=p.right-2||bb<=p.top+2||t>=p.bottom-2)continue;visible++;if(l<p.left-2.5||rr>p.right+2.5)clips++}}}return {index:c?.index,size:r.size,start:r.start,rootWidth:b?.width,rootHeight:b?.height,frameWidth:a?.width,frameHeight:a?.height,viewWidth:p?.width,viewHeight:p?.height,columns:d?.defaultView.getComputedStyle(d.documentElement).columnWidth,dpr:window.devicePixelRatio,visible,clips}})()`); console.log('COLUMN_METRIC '+label+' '+JSON.stringify(m));if(m.clips||Math.abs(m.rootWidth-m.size)>2.5||Math.abs(m.rootHeight-m.frameHeight)>2.5||Math.abs(m.start-Math.round(m.start/m.size)*m.size)>2.5){GLib.spawn_command_line_sync(`import -window ${xid} ${GLib.getenv('COLUMN_TEST')}/${label}.png`)}return m}
            this._view.viewSettings.max_column_count=2;this._view.viewSettings.animated=false
            for(const z of [1,1.25,1.3,0.8]){
                w.zoom_level=z;await utils.wait(350)
                for(let i=0;i<5;i++){
                    await resize(1250+i,830+i);await this._view.goTo(0);await snap(`z${z}-${i}-intro`)
                    await this._view.goTo(1);await snap(`z${z}-${i}-short`)
                    await resize(1900-i,1030-i);await this._view.goTo(0);await snap(`z${z}-${i}-return`)
                    await this._view.next();await snap(`z${z}-${i}-next`)
                }
            }
            console.log('COLUMN_COMPLETE');this.root.close()
        }catch(e){console.error('COLUMN_FAILED '+String(e.stack??e));this.root.close()}
