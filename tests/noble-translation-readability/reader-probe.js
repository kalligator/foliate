    testTranslateSelection(size) {
        const {doc,index}=this.view.renderer.getContents()[0]
        const el=doc.querySelector('p')
        el.style.fontSize=size+'px'
        const node=el.firstChild,range=doc.createRange()
        range.setStart(node,0); range.setEnd(node,Math.min(20,node.length))
        let captured
        const orig=globalThis.showSelection
        globalThis.showSelection=data=>{captured=data;return Promise.resolve()}
        try {this.#showSelection({index,range,lang:'en',value:this.view.getCFI(index,range),pos:{point:[20,20],dir:'down'}})}
        finally{globalThis.showSelection=orig}
        return {sourceSize:parseFloat(doc.defaultView.getComputedStyle(el).fontSize),payload:captured}
    }
