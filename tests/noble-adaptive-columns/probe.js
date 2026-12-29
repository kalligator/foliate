        await utils.wait(900)
        this._flap.show_sidebar = true
        await utils.wait(400)
        const prefs = new ViewPreferencesWindow({
            view_settings:this._view.viewSettings, font_settings:this._view.fontSettings })
        prefs.present(this.root)
        await utils.wait(200)
        const settings = utils.settings('viewer.view')
        const snap = async () => {
            await utils.wait(550)
            return this._view.webView.eval(`(()=>{const r=reader.view.renderer,doc=r.getContents()[0]?.doc,style=doc?.defaultView.getComputedStyle(doc.documentElement);return {columns:r.heads?.length,size:r.size,inline:r.getAttribute('max-inline-size'),max:r.getAttribute('max-column-count'),gap:parseFloat(style.columnGap),columnWidth:parseFloat(style.columnWidth),font:style.fontSize,cfi:reader.view.lastLocation?.cfi}})()`)
        }
        let count = 0
        // The end of the visible range legitimately changes with column width.
        // Its start must remain anchored.
        const base = await snap()
        const assert = (ok, label, detail) => { if (!ok) throw Error(label + ' ' + JSON.stringify(detail)) }
        const check = async (label, max, width, wanted) => {
            prefs._max_column_count.value = max
            prefs._max_inline_size.value = width
            const m = await snap()
            assert(m.columns === wanted && m.columns <= max && m.columnWidth <= width + 1 &&
                settings.get_uint('max-column-count') === max && settings.get_uint('max-inline-size') === width &&
                m.cfi.split(',').slice(0,2).join(',') === base.cfi.split(',').slice(0,2).join(','), label, m)
            console.log('NATIVE_ADAPTIVE_PASS ' + label + ' ' + JSON.stringify(m))
            count++
        }
        const width2 = Math.ceil(base.size / 2 - base.gap) + 2
        const width1 = Math.ceil(base.size - base.gap) + 2
        await check('max3 medium width', 3, 760, 3)
        await check('max3 actual two-column width', 3, width2, 2)
        await check('max3 actual one-column width', 3, width1, 1)
        await check('max4 narrow width', 4, 500, 4)
        await check('max4 3 columns', 4, 760, 3)
        await check('max4 2 columns', 4, width2, 2)
        await check('max4 1 column', 4, width1, 1)
        await check('max4 restore width', 4, 760, 3)
        prefs.close()
        console.log('NATIVE_ADAPTIVE_COMPLETE ' + count)
        Gio.Application.get_default().quit()
