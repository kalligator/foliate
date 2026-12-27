        try {
            await utils.wait(900)
            const p=new SelectionToolPopover()
            this._view.add_overlay(p);p.pointing_to=new Gdk.Rectangle({x:100,y:100,width:10,height:10});p.popup();await utils.wait(300)
            const result=await p.testDictionary();console.log('WIKTIONARY_NATIVE_COMPLETE '+JSON.stringify(result));p.popdown();await utils.wait(100);this._view.remove_overlay(p)
        } catch(e) {console.error('WIKTIONARY_NATIVE_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
