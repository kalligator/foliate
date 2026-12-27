from pathlib import Path
import sys
root=Path(sys.argv[1]);p=root/'book-viewer.js';s=p.read_text();n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1;p.write_text(s.replace(n,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
p=root/'reader/reader.js';s=p.read_text();n='    async followNarrationStart() {';assert s.count(n)==1
s=s.replace(n,'''    reportFollowTest(range, kind) {
        const doc=range.startContainer.ownerDocument, frame=doc.defaultView.frameElement;
        const rect=range.getClientRects()[0], f=frame.getBoundingClientRect(), r=this.view.renderer.getBoundingClientRect();
        const sx=frame.offsetWidth ? f.width/frame.offsetWidth : 1, sy=frame.offsetHeight ? f.height/frame.offsetHeight : 1;
        const x=f.left+rect.left*sx,y=f.top+rect.top*sy;
        const visible=x>=r.left-3&&x<r.right-1&&y>=r.top-3&&y<r.bottom+3;
        console.log('FOLLOW_RANGE '+JSON.stringify({kind,visible,marker:readingMarker.style.display,x,y,left:r.left,right:r.right,top:r.top,bottom:r.bottom,start:this.view.renderer.start,text:range.toString().slice(0,20)}));
    }
'''+n)
s=s.replace("        if (!this.#showReadingMarker) return\n        const epoch = ++this.#narrationEpoch", "        if (!this.#showReadingMarker) { this.reportFollowTest(range,'begin'); return }\n        const epoch = ++this.#narrationEpoch",1)
n='        this.#markNarrationRange(range, epoch)\n    }\n    async setNarrationMark';assert s.count(n)==1;s=s.replace(n,"        this.#markNarrationRange(range, epoch)\n        this.reportFollowTest(range,'begin')\n    }\n    async setNarrationMark")
n='        this.#markNarrationRange(range, epoch)\n    }\n    stopNarrationTracking';assert s.count(n)==1;s=s.replace(n,"        this.#markNarrationRange(range, epoch)\n        this.reportFollowTest(range,'mark')\n    }\n    stopNarrationTracking")
p.write_text(s)
