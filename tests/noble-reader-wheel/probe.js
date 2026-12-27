        try {
            await utils.wait(900)
            this._view.grab_focus(); const web=this._view.webView
            const command=cmd=>GLib.spawn_command_line_sync('xdotool '+cmd)
            const window=new TextDecoder().decode(command('search --onlyvisible --name "Foliate Pagination Regression"')[1]).trim().split('\n')[0]
            if(!window)throw Error('missing fixture X11 window')
            const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds')
            command(`mousemove --window ${window} ${Math.round(r.get_x()+r.get_width()/2)} ${Math.round(r.get_y()+r.get_height()/2)}`)
            let manual=0;this._view.connect('manual-navigation',()=>manual++)
            const snap=async label=>{await utils.wait(400);const pos=await web.eval(`(()=>({index:reader.view.renderer.getContents()[0]?.index,cfi:reader.view.lastLocation?.cfi,scrolled:reader.view.renderer.scrolled,start:reader.view.renderer.start}))()`);const out={label,zoom:web.zoom_level,manual,...pos};console.log('READER_WHEEL '+JSON.stringify(out));return out}
            this._view.zoomRestore();const pag=await snap('paginated-start')
            command('keydown Control_L click 4 keyup Control_L');const up=await snap('paginated-ctrl-up')
            command('keydown Control_L click 5 keyup Control_L');const down=await snap('paginated-ctrl-down')
            command('click 5');const normal=await snap('paginated-normal-down')
            this._view.viewSettings.scrolled=true;await utils.wait(700);this._view.zoomRestore();const continuous=await snap('continuous-start')
            command('keydown Control_L click 4 keyup Control_L');const cup=await snap('continuous-ctrl-up')
            command('keydown Control_L click 5 keyup Control_L');const cdown=await snap('continuous-ctrl-down')
            command('click 5');const cnormal=await snap('continuous-normal-down')
            web.zoom_level=3.95;const beforeMax=await snap('before-max')
            command('keydown Control_L click 4 click 4 keyup Control_L');const max=await snap('max')
            web.zoom_level=.25;const beforeMin=await snap('before-min')
            command('keydown Control_L click 5 click 5 keyup Control_L');const min=await snap('min')
            const near=(a,b)=>Math.abs(a-b)<.001
            console.log('READER_WHEEL_COMPLETE '+JSON.stringify({pagZoom:near(up.zoom,1.1)&&near(down.zoom,1),pagNoNav:up.manual===pag.manual&&down.manual===pag.manual,normalPage:normal.cfi!==down.cfi&&normal.manual>down.manual,contZoom:near(cup.zoom,1.1)&&near(cdown.zoom,1),contNoNav:cup.manual===continuous.manual&&cdown.manual===continuous.manual,normalScroll:cnormal.start>cdown.start&&cnormal.manual>cdown.manual,exactRoundTrip:pag.cfi===down.cfi&&continuous.cfi===cdown.cfi,max:near(max.zoom,4)&&max.manual===beforeMax.manual,min:near(min.zoom,.2)&&min.manual===beforeMin.manual}))
        } catch(e) {console.error('READER_WHEEL_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
