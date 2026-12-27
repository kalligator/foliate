        await utils.wait(900)
        await this._view.webView.eval(`(() => {
            const doc=reader.view.renderer.getContents()[0].doc
            const fixture=doc.createElement('section')
            fixture.innerHTML='<div lang="en-US" id="en-div">internationalization</div><p lang="en-US" id="en-p">internationalization</p><div lang="de-DE" id="de-div">Donaudampfschifffahrt</div><p lang="de-DE" id="de-p">Donaudampfschifffahrt</p><div lang="el-GR" id="el-div">ηλεκτρομαγνητισμός</div><p lang="el-GR" id="el-p">ηλεκτρομαγνητισμός</p><h2 lang="en-US" id="heading">internationalization</h2><p id="explicit" lang="en-US" style="hyphens:none">internationalization</p><div id="explicit-div" lang="en-US" style="hyphens:none">internationalization</div><div id="und" lang="und">internationalization</div><pre id="code" lang="en-US">internationalization</pre><header><p id="header" lang="en-US">internationalization</p></header>'
            fixture.querySelectorAll('[id]').forEach(x=>x.style.cssText += ';width:110px;margin:0;font:20px/1.3 sans-serif;overflow-wrap:normal!important;word-break:normal!important;text-align:start;')
            doc.body.prepend(fixture);return true
        })()`)
        for(const enabled of [true,false,true]){
            this._view.viewSettings.hyphenate=enabled
            await utils.wait(500)
            const a=await this._view.webView.eval(`(() =>{
                const d=reader.view.renderer.getContents()[0].doc
                const metrics=id=>{const el=d.getElementById(id);const s=d.defaultView.getComputedStyle(el);const range=d.createRange();range.selectNodeContents(el);const rects=Array.from(range.getClientRects());return {hyphens:s.hyphens,lines:new Set(rects.map(r=>Math.round(r.top))).size,width:Math.max(...rects.map(r=>r.width))}}
                return Object.fromEntries(['en-div','en-p','de-div','de-p','el-div','el-p','heading','explicit','explicit-div','und','code','header'].map(id=>[id,metrics(id)]))
            })()`)
            console.log('HYPHEN_RESULT '+JSON.stringify({enabled,...a}))
        }
        console.log('HYPHEN_COMPLETE')
        Gio.Application.get_default().quit()
