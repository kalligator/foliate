        try {
            await utils.wait(900)
            Adw.StyleManager.get_default().color_scheme=Adw.ColorScheme.FORCE_DARK;this._view.viewSettings.theme='default';this._view.viewSettings.animated=true;await utils.wait(600)
            const web=this._view.webView;const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds');await import('gi://GdkX11?version=4.0');const xid=this.root.get_surface().get_xid()
            const geom=GLib.spawn_command_line_sync('xdotool getwindowgeometry --shell '+xid);const s=new TextDecoder().decode(geom[1]),x=Number(/^X=(\d+)$/m.exec(s)?.[1]??0),y=Number(/^Y=(\d+)$/m.exec(s)?.[1]??0)
            const w=Math.floor(r.get_width()*.8/2)*2,h=Math.floor(r.get_height()*.64/2)*2,left=Math.round(x+r.get_x()+r.get_width()*.1),top=Math.round(y+r.get_y()+r.get_height()*.18)
            const target=GLib.getenv('FLASH_DIR')+'/frames.raw';const display=GLib.getenv('DISPLAY')
            const [success,pid]=GLib.spawn_async(null,['ffmpeg','-hide_banner','-loglevel','error','-y','-f','x11grab','-draw_mouse','0','-framerate','30','-video_size',`${w}x${h}`,'-i',`${display}+${left},${top}`,'-t','5','-vf','scale=160:90','-pix_fmt','rgb24','-f','rawvideo',target],null,GLib.SpawnFlags.SEARCH_PATH|GLib.SpawnFlags.DO_NOT_REAP_CHILD,null)
            if(!success)throw Error('ffmpeg capture failed')
            const finished=new Promise(resolve=>GLib.child_watch_add(GLib.PRIORITY_DEFAULT,pid,(_,status)=>{GLib.spawn_close_pid(pid);resolve(status)}))
            const idx=()=>web.eval('reader.view.renderer.index')
            const indices=[await idx()];await utils.wait(450)
            for(const i of [1,2,1,3,4,0]){await this._view.goTo(i);await utils.wait(360);indices.push(await idx())}
            const status=await finished;if(status!==0)throw Error('capture failed '+status)
            console.log('FLASH_COMPLETE '+JSON.stringify({format:GLib.getenv('FLASH_FORMAT'),indices,region:{w,h,left,top}}))
        } catch(e) {console.error('FLASH_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
