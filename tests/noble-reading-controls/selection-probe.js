        // Actual DOM → native GTK selection popover. Use a disposable fixture.
        await utils.wait(900)
        const popovers = () => {
            const found = []
            for (let child = this._view.get_first_child(); child; child = child.get_next_sibling())
                if (child instanceof SelectionPopover && child.visible) found.push(child)
            return found
        }
        const event = async (type, pointerType = 'mouse') => {
            const code = `(() => {
                const doc = reader.view.renderer.getContents()[0].doc
                const target = doc.querySelector('p') ?? doc.body
                const walker = doc.createTreeWalker(target, NodeFilter.SHOW_TEXT)
                const text = walker.nextNode()
                if (!text || text.length < 2) throw Error('missing fixture text')
                const range = doc.createRange(); range.setStart(text,0); range.setEnd(text,Math.min(text.length,12))
                const selection = doc.getSelection(); selection.removeAllRanges(); selection.addRange(range)
                const ev = ${JSON.stringify(type)} === 'pointerup'
                    ? new doc.defaultView.PointerEvent('pointerup',{bubbles:true,cancelable:true,button:0,pointerType:${JSON.stringify(pointerType)}})
                    : new doc.defaultView.MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2})
                target.dispatchEvent(ev)
                return true
            })()`
            if (!await this._view.webView.eval(code)) throw Error('selection event failed')
            await utils.wait(350)
        }
        this.selection_popup = true
        await event('pointerup')
        if (popovers().length) throw Error('desktop left-button selection opened menu automatically')
        await event('contextmenu')
        if (popovers().length !== 1) throw Error('enabled context menu must open once')
        console.log('RIGHT_CLICK_OK')
        popovers()[0].popdown(); await utils.wait(300)
        this.selection_popup = false
        await event('contextmenu')
        if (popovers().length) throw Error('disabled popup opened')
        console.log('DISABLED_OK')
        this.selection_popup = true
        await event('pointerup','touch')
        if (popovers().length !== 1) throw Error('touch selection must still open menu')
        console.log('TOUCH_OK');popovers()[0].popdown();await utils.wait(200)
        Gio.Application.get_default().quit()
