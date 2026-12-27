        try {
            await utils.wait(900)
            const web=this._view.webView; const format=GLib.getenv('ENDPOINT_FORMAT');const last=book.sections.length-1
            this._view.viewSettings.max_column_count=1; this._view.viewSettings.animated=false;await utils.wait(400)
            await import('gi://GdkX11?version=4.0');const xid=this.root.get_surface().get_xid()
            const command=cmd=>GLib.spawn_command_line_sync('xdotool '+cmd)
            const snap=async label=>{await utils.wait(350);const m=await web.eval(`(()=>{const v=reader.view,r=v.renderer;return {index:r.index??r.getContents()[0]?.index,atStart:r.atStart,atEnd:r.atEnd,scrolled:r.scrolled??false,start:r.start??null,end:r.end??null,view:r.viewSize??null,page:r.page??null,pages:r.pages??null,cfi:v.lastLocation?.cfi}})()`);console.log('BOOK_ENDPOINT_METRIC '+label+' '+JSON.stringify(m));return m}
            let count=0,fail=0;const check=(condition,label)=>{count++;if(!condition){fail++;console.error('BOOK_ENDPOINT_FAIL '+label)}else console.log('BOOK_ENDPOINT_PASS '+label)}
            const goMiddle=async()=>{await this._view.goTo(1); await utils.wait(250)}
            const key=async k=>{this._view.grab_focus();command(`windowfocus ${xid}`);await utils.wait(120);command('key '+k)}
            const start=m=>m.index===0&&(format==='epub'?(m.scrolled?m.start<3:m.atStart):m.atStart)
            const end=m=>m.index===last&&(format==='epub'?(m.scrolled?m.view-m.end<3:m.atEnd):m.atEnd)
            await goMiddle();await key('Home');check(start(await snap('home')), 'physical Home first reading position')
            await goMiddle();await key('End');const endPosition=await snap('end');check(end(endPosition), 'physical End last reading position')
            await this._view.back();const back=await snap('history-back');check(back.index===1,'boundary history returns to middle')
            await this._view.forward();const forward=await snap('history-forward');check(end(forward)&&forward.cfi===endPosition.cfi,'forward restores exact last location')
            await goMiddle();await key('ctrl+Home');check(start(await snap('ctrl-home')), 'physical Ctrl+Home')
            await goMiddle();await key('ctrl+End');check(end(await snap('ctrl-end')), 'physical Ctrl+End')
            if(format==='epub'){
                this._view.viewSettings.scrolled=true;await utils.wait(500)
                await goMiddle();await key('Home');const sh=await snap('scroll-home');check(start(sh),'continuous mode Home')
                await key('Page_Up');const up=await snap('scroll-boundary-up');check(start(up)&&up.cfi===sh.cfi,'cover PageUp stays at first location')
                await key('Page_Down');const down=await snap('scroll-boundary-down');check(down.start>up.start||down.index>up.index,'PageDown works after cover boundary')
                await goMiddle();await key('End');const se=await snap('scroll-end');check(end(se),'continuous mode End')
                await key('Page_Down');const ed=await snap('end-boundary-down');check(end(ed)&&ed.cfi===se.cfi,'last PageDown stays at end')
                await key('Page_Up');const eu=await snap('end-boundary-up');check(eu.start<ed.start||eu.index<ed.index,'PageUp works after final boundary')
                // The native search input's normal cursor controls must remain native.
                await goMiddle();this._search_bar.search_mode_enabled=true;await utils.wait(100);const entry=this._search_entry;entry.text='abcdefgh';entry.grab_focus();entry.set_position(4);await utils.wait(150);command('key Home');await utils.wait(100);const hs=await snap('entry-home');check(entry.get_position()===0&&hs.index===1,'search input Home not captured')
                command('key End');await utils.wait(100);const es=await snap('entry-end');check(entry.get_position()===8&&es.index===1,'search input End not captured')
            }else{
                const action=async(name)=>{this._view.actionGroup.lookup_action(name).activate(null);return snap(name)}
                await goMiddle();check((await action('last-section')).index===last,'actual GTK fixed last-section action')
                await goMiddle();check((await action('first-section')).index===0,'actual GTK fixed first-section action')
                await goMiddle();check((await action('next-section')).index===2,'actual GTK fixed next-section action')
                await goMiddle();check((await action('prev-section')).index===0,'actual GTK fixed prev-section action')
            }
            console.log('BOOK_ENDPOINT_COMPLETE '+JSON.stringify({format,count,fail}))
        }catch(e){console.error('BOOK_ENDPOINT_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
