        await utils.wait(900)
        this._view.grab_focus()
        const web=this._view.webView
        const before=await web.eval(`reader.view.lastLocation.cfi`)
        await web.eval(`(()=>{reader.view.renderer.getContents()[0].doc.getElementById('ref').click();return true})()`)
        await utils.wait(1300)
        const metrics=()=>web.eval(`(()=>{const dialog=document.getElementById('footnote-dialog'),view=dialog.querySelector('foliate-view'),c=view?.renderer?.footnoteTestScroll?.();const r=dialog.getBoundingClientRect();return {open:dialog.open,main:reader.view.lastLocation.cfi,dialog:{x:r.x,y:r.y,w:r.width,h:r.height},scroll:c}})()`)
        const bounds=web.compute_bounds(this.root)
        const r=bounds[1];const offset={x:r.get_x(),y:r.get_y()}
        const current=await metrics()
        console.log('FOOTNOTE_START '+JSON.stringify({before,current,offset}))
        if(!current.open || !current.scroll || current.scroll.max<1000)throw Error('fixture did not open a long scrollable note')
        let manual=0
        const navHandler=this._view.connect('manual-navigation',()=>manual++)
        const command=cmd=>GLib.spawn_command_line_sync('xdotool '+cmd)
        const window = new TextDecoder().decode(command('search --onlyvisible --name "Footnote Fixture"')[1]).trim().split('\n')[0]
        if(!window)throw Error('no fixture X11 window')
        const coord=(x,y)=>`${Math.round(offset.x+x)} ${Math.round(offset.y+y)}`
        const bar=current.scroll
        const centerX=bar.x+bar.w-4,trackY=bar.y+bar.h*.7
        command(`mousemove --window ${window} ${coord(centerX,trackY)} click 1`)
        await utils.wait(400)
        let a=await metrics()
        console.log('FOOTNOTE_TRACK '+JSON.stringify(a))
        if(a.open){
            // reset using real container position for the next pointer gesture
            await web.eval(`document.querySelector('#footnote-dialog foliate-view').renderer.footnoteTestReset()`)
            await utils.wait(250)
            command(`mousemove --window ${window} ${coord(centerX,bar.y+8)} mousedown 1 mousemove --window ${window} ${coord(centerX,bar.y+bar.h*.75)} mouseup 1`)
            await utils.wait(400)
        }
        let b=await metrics();console.log('FOOTNOTE_DRAG '+JSON.stringify(b))
        if(b.open){
            await web.eval(`document.querySelector('#footnote-dialog foliate-view').renderer.footnoteTestReset()`)
            command(`mousemove --window ${window} ${coord(bar.x+bar.w/2,bar.y+bar.h/2)} click 5 click 5`)
            await utils.wait(400)
        }
        let c=await metrics();console.log('FOOTNOTE_WHEEL '+JSON.stringify(c))
        if(c.open){await web.eval(`document.querySelector('#footnote-dialog foliate-view').renderer.footnoteTestReset()`);this._view.grab_focus();command('key --clearmodifiers Page_Down');await utils.wait(450)}
        let d=await metrics();console.log('FOOTNOTE_KEY '+JSON.stringify(d))
        command('key --clearmodifiers Up');await utils.wait(400)
        const up=await metrics()
        command('key --clearmodifiers Down');await utils.wait(400)
        const down=await metrics()
        if(down.open) await web.eval(`document.querySelector('#footnote-dialog foliate-view').renderer.footnoteTestBottom()`)
        await utils.wait(250)
        command('key --clearmodifiers Page_Down');await utils.wait(400)
        const bottom=await metrics()
        if(bottom.open) await web.eval(`document.querySelector('#footnote-dialog foliate-view').renderer.footnoteTestReset()`)
        await utils.wait(250)
        command('key --clearmodifiers Page_Up');await utils.wait(400)
        const top=await metrics()
        const modalManual=manual
        command('key --clearmodifiers Escape');await utils.wait(350)
        const e=await metrics();console.log('FOOTNOTE_ESCAPE '+JSON.stringify(e))
        command('key --clearmodifiers Page_Down');await utils.wait(500)
        const f=await metrics()
        const normal= !f.open&&f.main!==e.main&&manual>modalManual
        this._view.disconnect(navHandler)
        // Explicit Go to note intentionally changes the main section after the dialog closes.
        await web.eval(`(()=>{reader.view.renderer.getContents()[0].doc.getElementById('ref').click();return true})()`)
        await utils.wait(900)
        await web.eval(`(()=>{document.querySelector('#footnote-dialog [value=go]').click();return true})()`)
        await utils.wait(700)
        const go=await metrics()
        const goIndex=await web.eval(`reader.view.renderer.getContents()[0].index`)
        // Upstream also mentioned an unresponsive main continuous-mode scrollbar.
        this._view.viewSettings.scrolled=true
        await utils.wait(900)
        await web.eval(`reader.view.renderer.footnoteTestReset()`)
        const mainBar=await web.eval(`reader.view.renderer.footnoteTestScroll()`)
        command(`mousemove --window ${window} ${coord(mainBar.x+mainBar.w-4,mainBar.y+mainBar.h*.7)} click 1`)
        await utils.wait(350)
        const mainTrack=await web.eval(`reader.view.renderer.footnoteTestScroll()`)
        await web.eval(`reader.view.renderer.footnoteTestReset()`)
        await utils.wait(200)
        const mainThumbY=mainBar.y+Math.max(45,mainBar.h*mainBar.h/(mainBar.max+mainBar.h)/2)
        command(`mousemove --window ${window} ${coord(mainBar.x+mainBar.w-4,mainThumbY)}`)
        await utils.wait(180)
        command(`mousedown 1 mousemove --window ${window} ${coord(mainBar.x+mainBar.w-4,mainBar.y+mainBar.h*.65)} mouseup 1`)
        await utils.wait(350)
        const mainDrag=await web.eval(`reader.view.renderer.footnoteTestScroll()`)
        console.log('FOOTNOTE_MAIN_SCROLL '+JSON.stringify({track:mainTrack.top,drag:mainDrag.top,max:mainBar.max,rect:mainBar,thumbY:mainThumbY}))
        console.log('FOOTNOTE_COMPLETE '+JSON.stringify({track:a.open&&a.scroll.top>0,drag:b.open&&b.scroll.top>0,wheel:c.open&&c.scroll.top>0,key:d.open&&d.scroll.top>0&&d.main===before,arrows:up.open&&up.scroll.top<d.scroll.top&&down.open&&down.scroll.top>up.scroll.top&&down.main===before,bounds:bottom.open&&bottom.scroll.top>=bottom.scroll.max-2&&bottom.main===before&&top.open&&top.scroll.top===0&&top.main===before,modalManual:modalManual===0,escape:!e.open&&e.main===before,normal,go:!go.open&&goIndex===1,mainTrack:mainTrack.top>0,mainDrag:mainDrag.top>0}))
        Gio.Application.get_default().quit()
