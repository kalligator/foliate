
        if (GLib.getenv('LIFECYCLE_TEST_FILE')) {
            this.hold()
            ;(async()=>{
                const win=new ApplicationWindow({application})
                new Gtk.WindowGroup().add_window(win)
                win.present()
                const file=Gio.File.new_for_path(GLib.getenv('LIFECYCLE_TEST_FILE'))
                const manager=Adw.StyleManager.get_default()
                for(let i=0;i<6;i++){
                    const expected=(globalThis.lifecycleReady??0)+1
                    win.openFile(file)
                    for(let n=0;n<100&&(globalThis.lifecycleReady??0)<expected;n++)await utils.wait(100)
                    if((globalThis.lifecycleReady??0)<expected)throw Error('reader failed to open '+i)
                    win.showLibrary()
                    await utils.wait(300)
                    gc(); await utils.wait(100); gc(); await utils.wait(100)
                    console.log('LIFECYCLE_CYCLE '+(i+1))
                }
                manager.color_scheme=Adw.ColorScheme.FORCE_DARK
                await utils.wait(150)
                manager.color_scheme=Adw.ColorScheme.FORCE_LIGHT
                await utils.wait(150)
                gc();await utils.wait(250);gc();await utils.wait(250)
                // Rapid cancellation during loading must also detach callbacks/timers.
                for(let i=0;i<3;i++){
                    win.openFile(file)
                    await utils.wait(40)
                    win.showLibrary()
                    await utils.wait(450)
                }
                manager.color_scheme=Adw.ColorScheme.FORCE_DARK
                await utils.wait(120)
                manager.color_scheme=Adw.ColorScheme.FORCE_LIGHT
                await utils.wait(120)
                globalThis.lifecycleDelayCover=true
                win.openFile(file)
                for(let n=0;n<100&&!globalThis.lifecycleCoverWaiting;n++)await utils.wait(40)
                if(!globalThis.lifecycleCoverWaiting)throw Error('cover wait not reached')
                win.showLibrary()
                await utils.wait(450)
                globalThis.lifecycleDelayCover=false
                console.log('LIFECYCLE_CLOSE_DURING_COVER_PASS')
                console.log('LIFECYCLE_RAPID_AND_STYLE_COMPLETE')
                win.close()
            })().catch(e=>console.error(e)).finally(()=>{this.release();this.quit()})
            return
        }

