        await utils.wait(900)
        const setup = await this._view.webView.eval(`(() => {
            const doc=reader.view.renderer.getContents()[0].doc
            const fixture=doc.createElement('section')
            fixture.innerHTML='<header><p id="style-title" style="text-align:center;line-height:1.9">Title</p></header><p id="style-prose" class="publisher">Book body <span id="style-inline" class="publisher-inline">inline text</span></p><p id="style-align" align="center">Explicit centered text</p><pre id="style-code">sample code</pre>'
            const css=doc.createElement('style');css.textContent='.publisher {line-height:2.4;text-align:justify;} .publisher-inline {line-height:2.8;} #style-code {line-height:1.8;}'
            doc.head.append(css);doc.body.prepend(fixture);return true
        })()`)
        let pass=0
        for (const [override,justify,height] of [[false,false,1.25],[true,false,1.25],[true,true,1.75],[false,true,1.25]]) {
            this._view.viewSettings.override_font=override
            this._view.viewSettings.justify=justify
            this._view.viewSettings.line_height=height
            await utils.wait(400)
            const a=await this._view.webView.eval(`(() =>{
                const d=reader.view.renderer.getContents()[0].doc
                const metrics=id=>{const s=d.defaultView.getComputedStyle(d.getElementById(id));return {ratio:parseFloat(s.lineHeight)/parseFloat(s.fontSize),align:s.textAlign}}
                return {prose:metrics('style-prose'),inline:metrics('style-inline'),title:metrics('style-title'),center:metrics('style-align'),code:metrics('style-code')}
            })()`)
            const close=(a,b)=>Math.abs(a-b)<0.035
            const ok=close(a.prose.ratio,override?height:2.4)&&close(a.inline.ratio,override?height:2.8)
                &&(justify?a.prose.align==='justify':['start','left'].includes(a.prose.align))
                &&a.title.align==='center'&&close(a.title.ratio,1.9)&&a.center.align==='center'&&close(a.code.ratio,1.8)
            console.log('STYLE_RESULT '+JSON.stringify({override,justify,height,...a,pass:ok}))
            if(ok)pass++
        }
        console.log('STYLE_COMPLETE '+pass+'/4')
        Gio.Application.get_default().quit()
