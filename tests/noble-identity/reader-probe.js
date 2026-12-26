            if (GLib.getenv('IDENTITY_REOPEN')) {
                const phase = this.identityProbePhase ?? 0
                const fixture = GLib.getenv('IDENTITY_FIXTURE')
                console.log('IDENTITY_REAL_READER '+JSON.stringify({key:this.#data.key,title:book.metadata.title,source:book.metadata.identifier}))
                if (phase === 0) {
                    if (book.metadata.title !== 'Bravo') throw Error('expected Bravo')
                    this.#data.saveReadingMarker({column:0,ratio:.37,section:0})
                    this.identityProbePhase=1
                    this.root.openFile(Gio.File.new_for_path(fixture+'/a.epub'))
                    return
                }
                if (phase === 1) {
                    if (book.metadata.title !== 'Delta' || this.#data.readingMarker) throw Error('marker leaked to other edition')
                    this.identityProbePhase=2
                    this.root.openFile(Gio.File.new_for_path(fixture+'/b-moved.epub'))
                    return
                }
                if (book.metadata.title !== 'Bravo' || this.#data.readingMarker?.ratio !== .37) throw Error('per-edition marker lost')
                console.log('IDENTITY_SWITCH_PASS')
                await utils.wait(1300)
                this.#data.storage.saveNow()
                this.root.application.quit()
            }
