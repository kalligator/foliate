        if (GLib.getenv('COVER_REPAIR_FIXTURE')) {
            ;(async()=>{
                await utils.wait(900)
                const p=GLib.getenv('COVER_REPAIR_FIXTURE')
                const names=['missing','corrupt','valid','link']
                const covers=()=>Object.fromEntries(names.map(id=>{const x=books.readCover(id);return [id,x?Array.from(x.get_pixels().slice(0,3)):null]}))
                const children=function*(w){yield w;for(let x=w.get_first_child();x;x=x.get_next_sibling())yield* children(x)}
                const grid=()=>[...children(this._books_view)].filter(w=>w.constructor.$gtype.name==='FoliateBookItem').map(w=>({title:w._title.text,generated:w._image._generated.visible}))
                const before={covers:covers(),grid:grid()};console.log('COVER_REPAIR_BEFORE '+JSON.stringify(before))
                const {importFiles}=await import('./book-viewer.js');const results=await importFiles(names.map(id=>Gio.File.new_for_path(p+'/'+id+'.epub')));await utils.wait(1000)
                const after={covers:covers(),grid:grid(),imported:results.every(x=>x[1]===true)}; console.log('COVER_REPAIR_AFTER '+JSON.stringify(after))
                const capture=p+'/grid.png';const [ok,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Foliate" | tail -1); test -n "$w" && import -window "$w" "$1"','_',capture],null,GLib.SpawnFlags.SEARCH_PATH,null)
                if(!ok||status!==0)throw Error('capture failed')
                console.log('COVER_REPAIR_COMPLETE '+JSON.stringify({before:!before.covers.missing&&!before.covers.corrupt&&!!before.covers.valid,imported:after.imported,missing:after.covers.missing?.join(',')==='230,35,55',corrupt:after.covers.corrupt?.join(',')==='20,110,220',valid:after.covers.valid?.join(',')==='20,180,90',grid:after.grid.length===4&&after.grid.every(x=>x.generated===(x.title==='Linked invalid cover')),link:after.covers.link===null}))
                this.root.application.quit()
            })().catch(e=>{console.error('COVER_REPAIR_FAILED '+String(e.stack??e));this.root.application.quit()})
        }
