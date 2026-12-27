        await utils.wait(900)
        const navbar = this._navbar
        const scale = navbar._progress_scale
        const snapshot = async () => {
            const result = await this._view.webView.eval('({ index:reader.view.renderer.index, fraction:reader.view.lastLocation.fraction, location:reader.view.lastLocation.location, ticks:reader.sectionFractions })')
            return {...result, slider: scale.get_value(), loc: navbar._loc_entry.text, total: navbar._loc_total.label}
        }
        const check = async (index, label) => {
            const p=await snapshot()
            console.log('FIXED_NATIVE '+label+' '+JSON.stringify(p))
            if(p.index!==index || Math.abs(p.fraction-(index+1)/7)>1e-8
                || Math.abs(p.slider-(index+1)/7)>1e-8 || p.loc!==String(index+1)
                || p.location.total!==7 || p.ticks.length!==8 || p.ticks.some((x,i)=>Math.abs(x-i/7)>1e-8))
                throw Error('fixed progress mismatch '+label)
        }
        await check(0,'first page')
        scale.set_value(4/7)
        await utils.wait(600)
        await check(3,'GTK slider')
        navbar._loc_entry.text='6'
        navbar._loc_entry.emit('activate')
        await utils.wait(600)
        await check(5,'GTK location entry')
        scale.set_value(1)
        await utils.wait(600)
        await check(6,'last page')
        console.log('FIXED_NATIVE_COMPLETE')
        Gio.Application.get_default().quit()
