        try {
            await utils.wait(900)
            const web=this._view.webView;this._view.grab_focus();const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds')
            const select=await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc, f=d.defaultView.frameElement.getBoundingClientRect(),p=d.querySelector('p'), t=p.firstChild,r=d.createRange();r.setStart(t,0);r.setEnd(t,9);const b=r.getBoundingClientRect();return{x:f.x+(b.left+b.right)/2,y:f.y+b.bottom,cfi:reader.view.getCFI(0,r),text:r.toString()}})()`)
            await this.#data.addAnnotation({value:select.cfi,text:select.text,color:'yellow',created:new Date().toISOString()});await utils.wait(250)
            const command=cmd=>GLib.spawn_command_line_sync('xdotool '+cmd)
            const window=new TextDecoder().decode(command('search --onlyvisible --name "Foliate Pagination Regression"')[1]).trim().split('\n')[0]
            if(!window)throw Error('missing fixture X11 window')
            let popover;const original=this._view.showPopover.bind(this._view);this._view.showPopover=(p,point,dir)=>{popover=p;original(p,point,dir)}
            const children=function*(w){yield w;for(let x=w.get_first_child();x;x=x.get_next_sibling())yield* children(x)}
            const nested=()=>popover&&[...children(popover)].filter(w=>w instanceof Gtk.Popover&&w!==popover&&w.visible)
            const open=async()=>{this.#showSelection({type:'annotation',value:select.cfi,text:select.text,pos:{point:{x:select.x,y:select.y},dir:'down'}});await utils.wait(450);if(!popover?.visible||!popover._drop_down)throw Error('annotation popover absent')}
            await import('gi://GdkX11?version=4.0')
            const clickWidget=w=>{const native=w.get_native(),surface=native.get_surface(),xid=surface.get_xid();const [ok,b]=w.compute_bounds(native);if(!ok)throw Error('widget bounds unavailable');command(`mousemove --window ${xid} ${Math.round(b.get_x()+b.get_width()/2)} ${Math.round(b.get_y()+b.get_height()/2)} click 1`)}
            const outside=()=>command(`mousemove --window ${window} ${Math.round(r.get_x()+r.get_width()*.8)} ${Math.round(r.get_y()+r.get_height()*.8)} click 1`)
            await open();outside();await utils.wait(400);const beforeMenuOutside=!popover.visible;console.log('ANNOTATION_MENU_OUTSIDE_BASE '+beforeMenuOutside);if(popover.visible){command('key Escape');await utils.wait(350)}
            await open();clickWidget(popover._drop_down);await utils.wait(400);const expanded=nested().length;console.log('ANNOTATION_MENU_EXPANDED '+expanded)
            command('key Escape');await utils.wait(350);const nestedClosed=nested().length===0;outside();await utils.wait(400);const outsideClosed=!popover.visible
            console.log('ANNOTATION_MENU_DISMISS '+JSON.stringify({nestedClosed,outsideClosed}))
            if(popover.visible){command('key Escape');await utils.wait(250)}
            await open();clickWidget(popover._drop_down);await utils.wait(400);const before=popover._drop_down.selected;command('key Down key Return');await utils.wait(400);const after=popover._drop_down.selected;const changed=this.#data.annotations.get(select.cfi)?.color;console.log('ANNOTATION_MENU_CHANGE '+JSON.stringify({before,after,changed,nested:nested().length}))
            const buttons=[...children(popover)].filter(w=>w instanceof Gtk.Button&&w.action_name==='annotation.more');if(!buttons.length)throw Error('more button missing');clickWidget(buttons[0]);await utils.wait(400);const moreClosed=!popover.visible
            await open();clickWidget(popover._drop_down);await utils.wait(250);command('key Escape');await utils.wait(250);const del=[...children(popover)].find(w=>w instanceof Gtk.Button&&w.action_name==='annotation.delete');if(!del)throw Error('delete button missing');clickWidget(del);await utils.wait(500);const deleted=!this.#data.annotations.get(select.cfi)&&!popover.visible
            console.log('ANNOTATION_MENU_COMPLETE '+JSON.stringify({beforeMenuOutside,expanded:expanded===1,nestedClosed,outsideClosed,changed:before!==after&&!!changed,moreClosed,deleted}))
        } catch(e) {console.error('ANNOTATION_MENU_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
