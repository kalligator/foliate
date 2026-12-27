        if (GLib.getenv('FOLIATE_WINDOW_FIXTURE')) {
            ;(async()=>{
                await utils.wait(1800)
                const books = this.get_windows().filter(w=>w.file)
                if (books.length !== 2) throw Error(`expected two book windows, got ${books.length}`)
                const [a,b]=books
                const size=w=>({dw:w.default_width,dh:w.default_height,w:w.get_width(),h:w.get_height()})
                const settings=utils.settings('window')
                const start=[size(a),size(b)]
                a.set_default_size(950,620); await utils.wait(550)
                const afterA=[size(a),size(b)]
                b.set_default_size(710,540); await utils.wait(550)
                const afterB=[size(a),size(b)]
                const saved=[settings.get_int('default-width'),settings.get_int('default-height')]
                a.newWindow();await utils.wait(750)
                const third=this.get_windows().find(w=>!w.file)
                if(!third)throw Error('missing third library window')
                const snapshot={start,afterA,afterB,saved,third:size(third)}
                console.log('WINDOW_SIZES '+JSON.stringify(snapshot))
                console.log('WINDOW_SIZES_COMPLETE '+JSON.stringify({aChanges:afterA[0].dw===950&&afterA[0].dh===620,bIndependent:afterA[1].dw===start[1].dw&&afterA[1].dh===start[1].dh,bChanges:afterB[1].dw===710&&afterB[1].dh===540,aIndependent:afterB[0].dw===afterA[0].dw&&afterB[0].dh===afterA[0].dh,saved:saved.join(',')==='710,540',newWindow:third.default_width===710&&third.default_height===540}))
                this.quit()
            })().catch(e=>{console.error('WINDOW_SIZES_FAILED '+String(e));this.quit()})
        }
