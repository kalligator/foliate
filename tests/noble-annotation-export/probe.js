        try {
            await utils.wait(900)
            const web=this._view.webView;this._view.grab_focus();const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds')
            const select=await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc,f=d.defaultView.frameElement.getBoundingClientRect(),t=d.querySelector('p').firstChild,r=d.createRange();r.setStart(t,0);r.setEnd(t,9);const b=r.getBoundingClientRect();return{x:f.x+(b.left+b.right)/2,y:f.y+b.bottom,cfi:reader.view.getCFI(0,r),text:r.toString()}})()`)
            await this.#data.addAnnotation({value:select.cfi,text:select.text,color:'yellow',created:new Date().toISOString()});await utils.wait(200)
            let popover;const original=this._view.showPopover.bind(this._view);this._view.showPopover=(p,point,dir)=>{popover=p;original(p,point,dir)}
            this.#showSelection({type:'annotation',value:select.cfi,text:select.text,pos:{point:{x:select.x,y:select.y},dir:'down'}});await utils.wait(250)
            if(!popover?.visible||!popover.activate_action('annotation.add-note',null))throw Error('note editor missing')
            const tv=popover._text_view,b=tv.buffer;const long='A long original note that should wrap visually without inserting a hard line break. '.repeat(3).trim();b.text=long;tv.grab_focus();b.place_cursor(b.get_end_iter());await utils.wait(320)
            const startLines=b.get_line_count();const it=b.get_start_iter(), visualWrap=tv.forward_display_line(it)&&it.get_line()===0
            GLib.spawn_command_line_sync('xdotool key Return');await utils.wait(120);b.insert_at_cursor('FIRST',-1);GLib.spawn_command_line_sync('xdotool key shift+Return');await utils.wait(120);b.insert_at_cursor('SECOND',-1);const expected=long+'\nFIRST\nSECOND';if(b.text!==expected)throw Error('explicit note newlines mismatch '+JSON.stringify(b.text));GLib.spawn_command_line_sync('xdotool key Escape');await utils.wait(450)
            const note=this.#data.annotations.get(select.cfi)?.note;this.#data.storage.saveNow();const saved=this.#data.storage.get('annotations',[]).find(x=>x.value===select.cfi)?.note
            console.log('ANNOT_EXPORT_NOTE '+JSON.stringify({startLines,visualWrap,closed:!popover.visible,exact:note===expected&&saved===expected,expected}))
            const dir=GLib.getenv('ANNOT_EXPORT_DIR');const data={annotations:[{value:select.cfi,text:select.text,color:'yellow',note:expected},{value:'epubcfi(/6/2)',text:'<img src=x onerror=bad> & text',color:'underline',note:'<script>example</script>'},{value:'epubcfi(/6/4)',text:'Color injection test',color:'red" onmouseover="example',note:'plain'},{value:'epubcfi(/6/6)',text:'custom color',color:'rgb(12, 34, 56)',note:''}]}
            const htmlData={annotations:[...data.annotations,{value:null,text:{raw:'unresolved <svg>'},color:null,note:['stale','note']},{value:null,text:'raw scalar note',color:null,note:false},null]}
            GLib.file_set_contents(dir+'/export.html',exportFunctions.html(htmlData,'Title <script>example</script> & text','7 annotations'))
            GLib.file_set_contents(dir+'/export.json',exportFunctions.json(data))
            GLib.file_set_contents(dir+'/export.md',exportFunctions.md(data,'Safe title','4 annotations'))
            GLib.file_set_contents(dir+'/export.org',exportFunctions.org(data,'Safe title','4 annotations'))
            console.log('ANNOT_EXPORT_COMPLETE')
        }catch(e){console.error('ANNOT_EXPORT_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
