    async testTranslation(payload) {
        const tool=tools.translate
        await this.loadTool(tool,tool.run(this,payload))
        await utils.wait(180)
        if(!await this.#webView.eval('globalThis.__fakeFetch===true'))throw Error('missing local mock')
        return this.#webView.eval(`(() => {
            const out=document.querySelector('#output'), main=document.querySelector('main'), header=document.querySelector('header'),footer=document.querySelector('footer')
            const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}}
            const css=getComputedStyle(out);main.scrollTop=main.scrollHeight
            const a=rect(main),b=rect(header),c=rect(footer)
            return {font:parseFloat(css.fontSize),line:parseFloat(css.lineHeight),bodyBg:getComputedStyle(document.body).backgroundColor,output:out.textContent,client:main.clientWidth,scroll:main.scrollWidth,scrollHeight:main.scrollHeight,mainHeight:main.clientHeight,scrollTop:main.scrollTop,headerBottom:b.bottom,mainTop:a.y,mainBottom:a.bottom,footerTop:c.y,outputWidth:rect(out).width}
        })()`)
    }
