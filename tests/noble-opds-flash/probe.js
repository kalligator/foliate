        if (GLib.getenv('OPDS_FIXTURE_PORT')) {
            ;(async()=>{
                await utils.wait(500)
                Adw.StyleManager.get_default().color_scheme=Adw.ColorScheme.FORCE_DARK
                const base='http://127.0.0.1:'+GLib.getenv('OPDS_FIXTURE_PORT'), view=this._opds_view
                this.#addCatalog(base+'/opds?batch=0')
                const waitCovers=async(batch)=>{for(let i=0;i<60;i++){await utils.wait(110);try{const ready=await view.child.eval(`document.querySelector('#feed h1').textContent==='Synthetic Cover Catalog ${batch}' && document.querySelectorAll('opds-pub').length===4 && [...document.querySelectorAll('opds-pub img')].every(i=>i.complete&&i.naturalWidth>0)`);if(ready)return true}catch{}}return false}
                if(!await waitCovers(0))throw Error('initial local covers not rendered')
                const [ok,r]=view.child.compute_bounds(this.root);if(!ok)throw Error('catalog bounds missing');await import('gi://GdkX11?version=4.0');const xid=this.root.get_surface().get_xid()
                const geom=GLib.spawn_command_line_sync('xdotool getwindowgeometry --shell '+xid);const s=new TextDecoder().decode(geom[1]),x=Number(/^X=(\d+)$/m.exec(s)?.[1]??0),y=Number(/^Y=(\d+)$/m.exec(s)?.[1]??0)
                const w=Math.floor(r.get_width()*.84/2)*2,h=Math.floor(r.get_height()*.72/2)*2,left=Math.round(x+r.get_x()+r.get_width()*.08),top=Math.round(y+r.get_y()+r.get_height()*.12)
                const target=GLib.getenv('OPDS_FLASH_DIR')+'/frames.raw';const [success,pid]=GLib.spawn_async(null,['ffmpeg','-hide_banner','-loglevel','error','-y','-f','x11grab','-draw_mouse','0','-framerate','30','-video_size',`${w}x${h}`,'-i',`${GLib.getenv('DISPLAY')}+${left},${top}`,'-t','7','-vf','scale=160:90','-pix_fmt','rgb24','-f','rawvideo',target],null,GLib.SpawnFlags.SEARCH_PATH|GLib.SpawnFlags.DO_NOT_REAP_CHILD,null)
                if(!success)throw Error('capture failed');const finished=new Promise(resolve=>GLib.child_watch_add(GLib.PRIORITY_DEFAULT,pid,(_,status)=>{GLib.spawn_close_pid(pid);resolve(status)}))
                const loaded=[0];await utils.wait(400)
                for(const batch of [1,2,3,4]){view.load(base+'/opds?batch='+batch);if(!await waitCovers(batch))throw Error('cover batch missing '+batch);loaded.push(batch);await utils.wait(180)}
                if(await finished!==0)throw Error('capture failed')
                console.log('OPDS_FLASH_COMPLETE '+JSON.stringify({loaded,region:{w,h,left,top}}));this.root.application.quit()
            })().catch(e=>{console.error('OPDS_FLASH_FAILED '+String(e));this.root.application.quit()})
        }
