        try {
            await utils.wait(900)
            if(book.rendition?.layout!=='pre-paginated')throw Error('fixture not fixed KF8 '+JSON.stringify(book.rendition))
            this._view.viewSettings.max_column_count=2
            const web=this._view.webView
            const snap=()=>web.eval(`(()=>{const v=reader.view.renderer;return {type:reader.view.book.type,index:v.index,contents:v.getContents().map(c=>{const doc=c.doc;const img=doc.querySelector('img');const r=img?.getBoundingClientRect();const frame=doc.defaultView.frameElement;const f=frame.getBoundingClientRect();const p=frame.parentElement.getBoundingClientRect();return {i:c.index,inner:[doc.defaultView.innerWidth,doc.defaultView.innerHeight],img:r?{x:r.x,y:r.y,w:r.width,h:r.height,nw:img.naturalWidth,nh:img.naturalHeight}:null,frame:{x:f.x,y:f.y,w:f.width,h:f.height},parent:{x:p.x,y:p.y,w:p.width,h:p.height},body:doc.body.innerHTML.slice(0,250)}})}})()`)
            await this._view.goTo(1); await utils.wait(900); const a=await snap(); console.log('KF8_MANGA_SPREAD '+JSON.stringify(a));
            if(a.contents.length!==2||a.contents.some(x=>!x.img||x.img.nw!==600||x.img.nh!==800))throw Error('missing image')
            const clipped=a.contents.filter(x=>x.img.x<-1||x.img.y<-1||x.img.x+x.img.w>x.inner[0]+1||x.img.y+x.img.h>x.inner[1]+1||x.frame.w>x.parent.w+1||x.frame.h>x.parent.h+1)
            console.log('KF8_MANGA_CLIPPED '+JSON.stringify(clipped)); if(clipped.length)throw Error('spread clipping')
            await import('gi://GdkX11?version=4.0');const xid=this.root.get_surface().get_xid();GLib.spawn_command_line_sync(`import -window ${xid} ${GLib.getenv('KF8_FIXTURE')}/spread.png`)
            this._view.viewSettings.max_column_count=1;await utils.wait(600);const b=await snap();console.log('KF8_MANGA_SINGLE '+JSON.stringify(b)); if(b.contents.length!==1||b.contents[0].img.x!==0||b.contents[0].img.y!==0||b.contents[0].img.w!==600||b.contents[0].img.h!==800)throw Error('single clipping');GLib.spawn_command_line_sync(`import -window ${xid} ${GLib.getenv('KF8_FIXTURE')}/single.png`)
            console.log('KF8_MANGA_COMPLETE '+JSON.stringify({clipped:clipped.length,spread:a.contents.length,single:b.contents.length}))
        } catch(e){console.error('KF8_MANGA_FAILED '+String(e.stack??e))}
        this.root.close()
