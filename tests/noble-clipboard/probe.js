        await utils.wait(900)
        const choose = async (popup) => {
            const result = await this._view.webView.eval(`(() => {
                const doc=reader.view.renderer.getContents()[0].doc
                const p=doc.querySelector('p'), t=doc.createTreeWalker(p,NodeFilter.SHOW_TEXT).nextNode()
                const range=doc.createRange();range.setStart(t,0);range.setEnd(t,Math.min(t.length,18))
                const sel=doc.getSelection();sel.removeAllRanges();sel.addRange(range)
                if (${popup}) p.dispatchEvent(new doc.defaultView.MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2}))
                return sel.toString()
            })()`)
            await utils.wait(200)
            return result
        }
        const ctrlC = async (label,popup,enabled) => {
            this.selection_popup=enabled
            this._view.grab_focus()
            utils.setClipboardText('SENTINEL',this.root)
            const expected=await choose(popup)
            GLib.spawn_command_line_sync('xdotool key --clearmodifiers ctrl+c')
            await utils.wait(400)
            const copied=await utils.getClipboardText().catch(e=>String(e))
            console.log('CLIPBOARD_RESULT '+JSON.stringify({label,expected,copied,pass:expected===copied}))
            for(let c=this._view.get_first_child();c;c=c.get_next_sibling()) if(c instanceof SelectionPopover&&c.visible)c.popdown()
            await utils.wait(250)
        }
        await ctrlC('normal',false,true)
        await ctrlC('popup',true,true)
        await ctrlC('disabled',false,false)
        this._view.grab_focus()
        await this._view.webView.eval('(()=>{reader.view.renderer.getContents().forEach(x=>x.doc.getSelection().removeAllRanges());return true})()')
        utils.setClipboardText('KEEP-ME',this.root)
        GLib.spawn_command_line_sync('xdotool key --clearmodifiers ctrl+c')
        await utils.wait(350)
        const unchanged = await utils.getClipboardText()
        console.log('CLIPBOARD_RESULT '+JSON.stringify({label:'empty',pass:unchanged==='KEEP-ME'}))
        this._search_bar.search_mode_enabled=true
        this._flap.show_sidebar=true
        this._search_entry.text='GTK ENTRY COPY'
        this._search_entry.grab_focus()
        this._search_entry.select_region(0,-1)
        await utils.wait(250)
        GLib.spawn_command_line_sync('xdotool key --clearmodifiers ctrl+c')
        await utils.wait(350)
        const entryCopy=await utils.getClipboardText()
        console.log('CLIPBOARD_RESULT '+JSON.stringify({label:'entry',pass:entryCopy==='GTK ENTRY COPY'}))
        console.log('CLIPBOARD_COMPLETE')
        Gio.Application.get_default().quit()
