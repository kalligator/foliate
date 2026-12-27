        try {
            await utils.wait(900)
            const web=this._view.webView;const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('reader bounds unavailable')
            const command=cmd=>GLib.spawn_command_line_sync('xdotool '+cmd)
            const find=title=>new TextDecoder().decode(command('search --onlyvisible --name "'+title+'"')[1]).trim().split('\n')[0]
            const readerWindow=find('Native SVG Bridge Fixture');if(!readerWindow)throw Error('reader X11 window missing')
            for(const id of ['vector','raster']){
                const pt=await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc,im=d.getElementById('${id}'),b=im.getBoundingClientRect(),f=d.defaultView.frameElement.getBoundingClientRect();return{x:f.x+(b.left+b.right)/2,y:f.y+(b.top+b.bottom)/2,loaded:im.complete&&im.naturalWidth===64}})()`)
                if(!pt.loaded)throw Error(id+' not loaded')
                command(`windowraise ${readerWindow} windowfocus ${readerWindow} mousemove --window ${readerWindow} ${Math.round(r.get_x()+pt.x)} ${Math.round(r.get_y()+pt.y)} click --repeat 2 1`)
                let win;for(let i=0;i<30;i++){await utils.wait(100);const list=Gtk.Window.get_toplevels();win=Array.from({length:list.get_n_items()},(_,j)=>list.get_item(j)).find(w=>w.title?.startsWith('Image from')&&w.visible);if(win)break}
                if(!win)throw Error('actual double click did not open image viewer '+id);const viewer=win.content.child
                for(let i=0;i<9;i++)viewer.zoom(0.25)
                await utils.wait(400)
                const capture=label=>{const [ok,b]=viewer._image.compute_bounds(win);if(!ok)throw Error('no image bounds');const p=viewer._image.get_paintable();console.log('SVG_NATIVE '+JSON.stringify({label:id+'-'+label,x:b.get_x(),y:b.get_y(),w:b.get_width(),h:b.get_height(),iw:p.get_intrinsic_width(),ih:p.get_intrinsic_height(),zoomIn:viewer.actionGroup.lookup_action('zoom-in').enabled}));const target=GLib.getenv('SVG_VIEWER_CAPTURE')+'/'+id+'-'+label+'.png';const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Image from" | tail -1); test -n "$w" && import -window "$w" "$1"','_',target],null,GLib.SpawnFlags.SEARCH_PATH,null);if(!success||status!==0)throw Error('capture failed')}
                capture('zoom');viewer.rotate(90);await utils.wait(250);capture('rotated');viewer.rotate(270);for(let i=0;i<15;i++)viewer.zoom(-0.25);await utils.wait(250);capture('minimum');viewer.zoom();await utils.wait(250);capture('restored');win.close();await utils.wait(250)
            }
            console.log('SVG_NATIVE_COMPLETE')
        }catch(e){console.error('SVG_NATIVE_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
