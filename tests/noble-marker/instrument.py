from pathlib import Path
import sys
root=Path(sys.argv[1]);p=root/'book-viewer.js';s=p.read_text();n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1;p.write_text(s.replace(n,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
p=root/'reader/reader.js';s=p.read_text();changes=[
('        if (!this.#showReadingMarker) return\n        const tts = this.view.tts','        if (!this.#showReadingMarker) { console.log("MOCK_DISABLED_BEGIN "+readingMarker.style.display); return }\n        const tts = this.view.tts'),
('        this.#markNarrationRange(range, epoch)\n    }\n    async setNarrationMark', '        this.#markNarrationRange(range, epoch)\n        console.log("MOCK_BEGIN_MARKER "+readingMarker.style.display)\n    }\n    async setNarrationMark'),
('        this.#markNarrationRange(range, epoch)\n    }\n    stopNarrationTracking()', '''        this.#markNarrationRange(range, epoch)
        const doc=range.startContainer.ownerDocument, rect=range.getClientRects()[0], frame=doc.defaultView.frameElement, bounds=frame.getBoundingClientRect(), mr=readingMarker.getBoundingClientRect()
        const sy=frame.offsetHeight ? bounds.height/frame.offsetHeight : 1
        console.log("MOCK_WORD_MARKER "+readingMarker.style.display+" "+Math.abs(mr.top+mr.height/2-(bounds.top+sy*(rect.top+rect.bottom)/2)))
    }
    stopNarrationTracking()'''),
('        ++this.#narrationEpoch\n        // Persist', '        ++this.#narrationEpoch\n        console.log("MOCK_STOP_MARKER "+readingMarker.style.display)\n        // Persist'),
("        emit({ type: 'reading-marker-clear' })\n    }", "        emit({ type: 'reading-marker-clear' })\n        console.log('MOCK_MANUAL_CLEAR '+readingMarker.style.display)\n    }")]
for old,new in changes:
 assert old in s,old;s=s.replace(old,new,1)
p.write_text(s)
