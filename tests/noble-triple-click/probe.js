        try {
            await utils.wait(900)
            const web=this._view.webView;this._view.grab_focus();const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds')
            const point=await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc, f=d.defaultView.frameElement.getBoundingClientRect(),p=d.querySelector('p'), t=p.firstChild,r=d.createRange();r.setStart(t,2);r.setEnd(t,4);const b=r.getBoundingClientRect();return{x:f.x+(b.left+b.right)/2,y:f.y+(b.top+b.bottom)/2,expected:p.textContent}})()`)
            const command=cmd=>GLib.spawn_command_line_sync('xdotool '+cmd)
            const window=new TextDecoder().decode(command('search --onlyvisible --name "Foliate Pagination Regression"')[1]).trim().split('\n')[0]
            if(!window)throw Error('missing fixture X11 window')
            const children=function*(w){yield w;for(let x=w.get_first_child();x;x=x.get_next_sibling())yield* children(x)}
            const pops=()=>[...children(this.root)].filter(w=>w instanceof Gtk.Popover&&w.visible)
            const selected=()=>web.eval('reader.view.renderer.getContents()[0].doc.getSelection().toString()')
            const pos=`${Math.round(r.get_x()+point.x)} ${Math.round(r.get_y()+point.y)}`
            const click=async n=>{command(`mousemove --window ${window} ${pos} click --repeat ${n} --delay 80 1`);await utils.wait(420);return{selection:await selected(),popovers:pops().length}}
            this.selection_popup=true;const double=await click(2);await utils.wait(600);const triple=await click(3)
            command('click 3');await utils.wait(350);const right={selection:await selected(),popovers:pops().length}
            pops().forEach(p=>p.popdown());await utils.wait(350);this.selection_popup=false;await utils.wait(600);const disabled=await click(3);command('click 3');await utils.wait(350);const disabledRight={selection:await selected(),popovers:pops().length}
            console.log('TRIPLE_CLICK '+JSON.stringify({expected:point.expected,double,triple,right,disabled,disabledRight}))
            console.log('TRIPLE_CLICK_COMPLETE '+JSON.stringify({word:double.selection==='Chapter'&&!double.popovers,paragraph:triple.selection.trim()===point.expected.trim()&&!triple.popovers,right:right.popovers===1&&right.selection.trim()===point.expected.trim(),disabled:disabled.selection.trim()===point.expected.trim()&&!disabled.popovers&&disabledRight.popovers===0}))
        } catch(e) {console.error('TRIPLE_CLICK_FAILED '+String(e.stack??e))}
        this.root.close()
