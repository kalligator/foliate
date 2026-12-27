        try {
            this._view.viewSettings.scrolled=true
            this._view.viewSettings.animated=false
            await utils.wait(900)
            const web=this._view.webView
            const snap=async label=>{await utils.wait(250);const m=await web.eval(`(()=>{const r=reader.view.renderer,doc=r.getContents()[0].doc, viewport=r.getBoundingClientRect(),frame=doc.defaultView.frameElement.getBoundingClientRect();const visible=[...doc.querySelectorAll('p')].filter(p=>{const q=p.getBoundingClientRect();return q.right+frame.x>viewport.left&&q.left+frame.x<viewport.right&&q.bottom+frame.y>viewport.top&&q.top+frame.y<viewport.bottom}).map(p=>Number(p.id.slice(1)));return {index:r.getContents()[0].index,mode:doc.defaultView.getComputedStyle(doc.body).writingMode,dir:r.getAttribute('dir'),scrolled:r.scrolled,animated:r.hasAttribute('animated'),start:r.start,visible,cfi:reader.view.lastLocation?.cfi}})()`);console.log('NATIVE_DIRECTION_METRIC '+label+' '+JSON.stringify(m));return m}
            const check=(v,label)=>{if(!v)throw Error(label)}
            for(const [index,dir,mode] of [[0,'ltr','horizontal-tb'],[1,'rtl','vertical-rl'],[2,'ltr','vertical-lr']]){
                await this._view.goTo(index);const a=await snap('start-'+index);check(a.scrolled&&!a.animated&&a.index===index&&a.mode===mode&&a.dir===dir&&a.visible.includes(0)&&a.cfi?.startsWith('epubcfi('),'wrong start '+index)
                await this._view.next();const b=await snap('next-'+index);check(b.index===index&&b.start>a.start&&b.visible[0]>a.visible[0]&&b.cfi!==a.cfi,'wrong next '+index)
                await this._view.prev();const c=await snap('previous-'+index);check(c.visible.includes(0),'wrong previous '+index)
                await web.eval(`reader.view.renderer.scrollToAnchor(1).then(()=>true)`);const e=await snap('end-'+index);check(e.visible.includes(34),'wrong end '+index)
                await web.eval(`reader.view.renderer.scrollToAnchor(0).then(()=>true)`);const f=await snap('rewind-'+index);check(f.visible.includes(0),'wrong rewind '+index)
            }
            await import('gi://GdkX11?version=4.0');const xid=this.root.get_surface().get_xid();GLib.spawn_command_line_sync(`import -window ${xid} ${GLib.getenv('DIRECTION_FIXTURE')}/vertical-lr.png`)
            console.log('NATIVE_DIRECTION_COMPLETE')
        }catch(e){console.error('NATIVE_DIRECTION_FAILED '+String(e.stack??e))}
        this.root.close()
