        await utils.wait(900)
        const root = this.root
        const tts = this._navbar.tts_box
        const assert = (ok, label) => { if (!ok) throw Error(label); console.log('NARRATION_SPACE_PASS ' + label) }
        const waitFor = async f => { for(let i=0;i<80;i++){if(f())return true;await utils.wait(50)}return false }
        const key = async (value='space') => {
            const [, , , status] = GLib.spawn_sync(null,['xdotool','key',value],null,GLib.SpawnFlags.SEARCH_PATH,null)
            if(status!==0)throw Error('xdotool key failed')
            await utils.wait(350)
        }
        try {
            if(GLib.getenv('SPACE_TEST_MODE')!=='baseline'){
                const prefs = utils.settings('narration')
                assert(!prefs.get_boolean('space-playback'), 'fresh profile defaults to page navigation')
                this._view.webView.grab_focus()
                tts.start()
                await utils.wait(750)
                assert(tts.state==='playing','default-mode narration playing')
                const defaultBefore=await this._view.webView.eval('reader.view.lastLocation?.cfi')
                await key()
                const defaultAfter=await this._view.webView.eval('reader.view.lastLocation?.cfi')
                assert(defaultBefore!==defaultAfter&&this.get_root()===root&&tts.state==='stopped','default Space turns page during narration')
                const dialog=new ViewPreferencesWindow({view_settings:this._view.viewSettings,font_settings:this._view.fontSettings})
                dialog.present(root)
                await utils.wait(350)
                assert(!dialog._space_playback.active,'preference switch defaults off')
                dialog._space_playback.active=true
                await utils.wait(150)
                assert(prefs.get_boolean('space-playback'),'switch persists opt-in')
                dialog.close()
                await utils.wait(350)
                const reopened=new ViewPreferencesWindow({view_settings:this._view.viewSettings,font_settings:this._view.fontSettings})
                reopened.present(root)
                await utils.wait(350)
                assert(reopened._space_playback.active,'reopened preference reflects opt-in')
                reopened.close()
                await utils.wait(350)
            }
            // The real toolbar can retain focus on Back to Library when the
            // reader starts narration; let GTK receive a physical Space.
            this._flap.show_sidebar=true
            await utils.wait(180)
            tts.start()
            await utils.wait(750)
            this._library_button.grab_focus()
            assert(root.get_focus()===this._library_button,'library button focused')
            assert(tts.state==='playing','silent SSIP narration playing')
            await key()
            if(GLib.getenv('SPACE_TEST_MODE')==='baseline'){
                const exited=this.get_root()!==root
                console.log('NARRATION_SPACE_BASELINE '+JSON.stringify({exited,title:root.title}))
                if(!exited)throw Error('baseline did not reproduce library exit')
                Gio.Application.get_default().quit()
                return
            }
            assert(this.get_root()===root&&tts.state==='paused','Space pauses and keeps book open')
            await key()
            assert(await waitFor(()=>tts.state==='playing')&&this.get_root()===root,'Space resumes and keeps book open')
            // A native editable search field must still accept ordinary spaces.
            this.toggleSearch()
            await utils.wait(400)
            this._search_entry.text='one'
            this._search_entry.grab_focus()
            await utils.wait(100)
            const focus=root.get_focus()
            console.log('NARRATION_SPACE_EDIT_FOCUS '+JSON.stringify({name:focus?.constructor.name,editable:focus instanceof Gtk.Editable,text:this._search_entry.text,mapped:this._search_entry.get_mapped()}))
            this._search_entry.set_position(-1)
            await key()
            assert(this._search_entry.text==='one '&&tts.state==='playing','editing search preserves space and narration '+JSON.stringify({text:this._search_entry.text,state:tts.state,focus:root.get_focus()?.constructor.name}))
            this._search_bar.search_mode_enabled=false
            this._view.webView.grab_focus()
            await key()
            assert(tts.state==='paused'&&this.get_root()===root,'reading surface Space pauses')
            await key()
            assert(tts.state==='playing','reading surface Space resumes')
            // Hold Space long enough to produce repeats: no unwanted toggles.
            const [, , , holdStatus]=GLib.spawn_sync(null,['xdotool','keydown','space','sleep','0.9','keyup','space'],null,GLib.SpawnFlags.SEARCH_PATH,null)
            assert(holdStatus===0,'real held key generated')
            await utils.wait(300)
            assert(tts.state==='paused'&&this.get_root()===root,'held Space pauses once')
            await tts.stop()
            this._view.webView.grab_focus()
            const before=await this._view.webView.eval('reader.view.lastLocation?.cfi')
            await key()
            const after=await this._view.webView.eval('reader.view.lastLocation?.cfi')
            assert(before!==after&&this.get_root()===root&&tts.state==='stopped','stopped Space retains ordinary page turn')
            Gio.Settings.sync()
            console.log('NARRATION_SPACE_COMPLETE')
        } catch(e) { console.error('NARRATION_SPACE_FAILED '+e.message+' '+String(e.stack??e)) }
        Gio.Application.get_default().quit()
