    testHighlightPDF(index,token) {
        const {doc}=this.view.renderer.getContents().find(x=>x.index===index)
        const node=[...doc.querySelectorAll('.textLayer span')].find(x=>x.textContent.includes(token)).firstChild
        const range=doc.createRange(), start=node.nodeValue.indexOf(token)
        range.setStart(node,start);range.setEnd(node,start+token.length)
        const cfi=this.view.getCFI(index,range)
        const resolved=this.view.resolveCFI(cfi)
        const selected=resolved.anchor(doc).toString()
        this.#showSelection({index,range,lang:'en',value:cfi,pos:{point:{x:300,y:150},dir:'down'}})
        return {cfi,selected,index:resolved.index}
    }
