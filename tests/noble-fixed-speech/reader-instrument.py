from pathlib import Path
import sys
p=Path(sys.argv[1])/'reader/reader.js';s=p.read_text()
needle='    #showSelection({ index, range, lang, value, pos, text }) {'
assert s.count(needle)==1
method='''    // Test-only entrypoint: use the actual reader selection handler and
    // real app message bridge; only the popup's returned choice is mocked.
    async testSetup(stage) {
        if(this.view.isFixedLayout) {
            this.view.renderer.setAttribute('spread','both')
            this.view.renderer.setAttribute('max-column-count','2')
            await this.view.renderer.respread()
            if(stage==='initial') await this.view.goTo(1)
        } else await this.view.goTo(0)
        await new Promise(resolve=>setTimeout(resolve,200))
        return {index:this.view.renderer.index,contents:this.view.renderer.getContents().map(c=>c.index)}
    }
    testSpeakSelection(index, token) {
        const {doc}=this.view.renderer.getContents().find(x=>x.index===index)
        const spans=Array.from(doc.querySelectorAll(this.view.isFixedLayout?'.textLayer span':'p,h1'))
        const node=spans.find(x=>x.textContent.includes(token))?.firstChild
        if(!node)throw Error('missing text layer token '+token)
        const range=doc.createRange()
        const start=node.nodeValue.indexOf(token)
        range.setStart(node,start)
        range.setEnd(node,start+token.length)
        const original=globalThis.showSelection
        globalThis.showSelection=()=>Promise.resolve('speak-from-here')
        this.#showSelection({index,range,lang:'en',value:this.view.getCFI(index,range),pos:{}})
        globalThis.showSelection=original
        return {token, index, active:this.view.renderer.index, text:range.toString()}
    }
'''
p.write_text(s.replace(needle,method+needle,1))
