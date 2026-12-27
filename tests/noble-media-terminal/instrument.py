from pathlib import Path
import sys
root=Path(sys.argv[1])
p=root/'reader/reader.js'; s=p.read_text()
needle='    #showSelection({ index, range, lang, value, pos, text }) {'
assert s.count(needle)==1
p.write_text(s.replace(needle,'''    async testOverlaySetup() {
        await this.view.goTo(0)
        globalThis.testAudio = []
        globalThis.Audio = class extends EventTarget {
            paused = true
            currentTime = 0
            plays = 0
            constructor(src) {
                super();this.src=src;globalThis.testAudio.push(this)
                setTimeout(()=>this.dispatchEvent(new Event('canplaythrough')),20)
            }
            play() { this.paused=false;this.plays++;this.dispatchEvent(new Event('playing'));return Promise.resolve() }
            pause() { this.paused=true }
        }
        return { hasOverlay:!!this.view.mediaOverlay, duration:this.book.media.duration }
    }
    testOverlaySelection(token) {
        const {doc,index}=this.view.renderer.getContents()[0]
        const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT)
        let node
        while(node=walker.nextNode())if(node.nodeValue.includes(token))break
        if(!node)throw Error('missing token '+token)
        const range=doc.createRange(), start=node.nodeValue.indexOf(token)
        range.setStart(node,start);range.setEnd(node,start+token.length)
        const old=globalThis.showSelection
        globalThis.showSelection=()=>Promise.resolve('speak-from-here')
        this.#showSelection({index,range,lang:'en',value:this.view.getCFI(index,range),pos:{}})
        globalThis.showSelection=old
        return range.toString()
    }
    testOverlayState() {
        const doc=this.view.renderer.getContents()[0].doc
        return { audio:globalThis.testAudio.map(a=>({plays:a.plays,paused:a.paused,time:a.currentTime})),
            active:Array.from(doc.querySelectorAll('.active-cue')).map(x=>x.id) }
    }
    testOverlayEvent([index, type]) {
        const a=globalThis.testAudio[index]
        if (!a) throw Error('missing mock audio '+index)
        a.dispatchEvent(new Event(type))
    }
    testFailOverlayBlob() {
        const book=this.book, original=book.loadBlob
        book.loadBlob=async (...args)=>{book.loadBlob=original;throw Error('controlled missing audio blob')}
    }
'''+needle,1))
p=root/'book-viewer.js'; s=p.read_text()
needle='        else await this._view.next()\n    }\n    #onRelocate'
assert s.count(needle)==1
probe=Path(sys.argv[2]).read_text()
p.write_text(s.replace(needle,'        else await this._view.next()\n'+probe+'    }\n    #onRelocate',1))
