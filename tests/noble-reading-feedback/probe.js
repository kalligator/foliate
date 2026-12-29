        await utils.wait(900)
        this._flap.show_sidebar = true
        await utils.wait(400)
        this._view.viewSettings.invert = false
        const web=this._view.webView
        const manager=Adw.StyleManager.get_default()
        const [ok, offset]=web.compute_bounds(this.root)
        if (!ok) throw Error('No webview bounds')
        const cases=themes.flatMap(t=>[[t.name,false],[t.name,true]])
        const [success, out]=GLib.spawn_command_line_sync('xdotool search --onlyvisible --class Foliate')
        if (!success) throw Error('No native window')
        const window=new TextDecoder().decode(out).trim().split('\n').at(-1)
        for(const [theme,dark] of cases){
            this._view.viewSettings.theme=theme
            manager.color_scheme=dark?Adw.ColorScheme.FORCE_DARK:Adw.ColorScheme.FORCE_LIGHT
            await utils.wait(350)
            await web.eval(`(async()=>{await reader.view.initTTS();reader.view.tts.start();reader.view.tts.next();await reader.followNarrationStart()})()`)
            // Toolbar focus causes exactly the inactive WebKit selection that
            // the owner observed during narration. Real native text pixels.
            this._library_button.grab_focus()
            await utils.wait(250)
            const m=await web.eval(`(()=>{
                const r=reader.view.renderer,doc=r.getContents()[0]?.doc,win=doc.defaultView,frame=win.frameElement.getBoundingClientRect()
                const range=reader.view.tts.getSpeechRange(),style=win.getComputedStyle(doc.documentElement),rects=[...range.getClientRects()]
                const rect=rects.find(x=>x.width>80&&x.height>8&&frame.x+x.left>=0&&frame.x+x.right<=innerWidth&&frame.y+x.top>=0&&frame.y+x.bottom<=innerHeight)
                const marker=document.getElementById('reading-marker').getBoundingClientRect()
                return {paper:style.backgroundColor,ink:style.color,selectionBg:win.getComputedStyle(doc.documentElement,'::selection').backgroundColor,selectionFg:win.getComputedStyle(doc.documentElement,'::selection').color,
                    markerRight:marker.right,markerTop:marker.top,markerWidth:marker.width,markerHeight:marker.height,markerDisplay:document.getElementById('reading-marker').style.display,
                    viewport:innerWidth,spread:r.size,gap:parseFloat(style.columnGap),count:r.heads?.length,
                    customHighlight:!!(win.CSS?.highlights&&win.Highlight),focused:doc.hasFocus(),
                    x:frame.x+rect.x,y:frame.y+rect.y,w:rect.width,h:rect.height}
            })()`)
            const key=theme+'-'+(dark?'dark':'light')
            const filename=GLib.getenv('SCREEN_DIR')+'/'+key+'.png'
            const [, , , status]=GLib.spawn_sync(null,['import','-window',window,filename],null,GLib.SpawnFlags.SEARCH_PATH,null)
            if(status!==0)throw Error('capture failed')
            console.log('READING_FEEDBACK_CASE '+JSON.stringify({key,palette:themes.find(t=>t.name===theme)[dark?'dark':'light'],offset:{x:offset.get_x(),y:offset.get_y()},...m}))
        }
        console.log('READING_FEEDBACK_COMPLETE '+cases.length)
        Gio.Application.get_default().quit()
