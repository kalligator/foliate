        if (GLib.getenv('IDENTITY_FIXTURE')) {
            this.hold()
            const base = GLib.getenv('IDENTITY_FIXTURE')
            const file = name => Gio.File.new_for_path(base + '/' + name)
            ;(async () => {
                const results = await importFiles(['a.epub','b.epub','c.epub'].map(file))
                console.log('IDENTITY_IMPORT '+JSON.stringify(results.map(([f,v])=>[f.get_basename(),v===true])))
                if (results.some(([,v])=>v!==true)) throw Error('import failed')
                file('b.epub').delete(null)
                const moved = await importFiles([file('b-moved.epub')])
                if (moved[0][1]!==true) throw Error('moved import failed')
                // The original path now contains a different book with the same publisher id.
                file('d.epub').copy(file('a.epub'), Gio.FileCopyFlags.OVERWRITE, null, null)
                if ((await importFiles([file('a.epub')]))[0][1]!==true) throw Error('changed file import failed')
                if (GLib.getenv('IDENTITY_MODE')==='candidate') {
                    const both=await Promise.all([importFiles([file('e.epub')]),importFiles([file('f.epub')])])
                    if (both.some(r=>r[0][1]!==true)) throw Error('concurrent imports failed')
                    console.log('IDENTITY_CONCURRENT_PASS')
                }
                await utils.wait(1400)
                console.log('IDENTITY_DONE')
            })().catch(e=>console.error(e)).finally(()=>{this.release();this.quit()})
            return
        }
