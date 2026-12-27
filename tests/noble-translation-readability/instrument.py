from pathlib import Path
import json,sys
root=Path(sys.argv[1]);here=Path(sys.argv[2])
p=root/'reader/reader.js';s=p.read_text();n='    #showSelection({ index, range, lang, value, pos, text }) {';assert s.count(n)==1
p.write_text(s.replace(n,(here/'reader-probe.js').read_text()+n))
p=root/'selection-tools/translate.html';s=p.read_text();n='<meta charset="utf-8">';assert s.count(n)==1
text='Original synthetic translated passage. '+('A very long sentence that must wrap cleanly in the narrow reading popup. '*8)+'\n'+'X'*100
script='<script>globalThis.__fakeFetch=true;globalThis.fetch=async()=>({ok:true,json:async()=>('+json.dumps([[[text]]])+')});</script>'
p.write_text(s.replace(n,n+script))
p=root/'selection-tools.js';s=p.read_text();n='    loadTool(tool, init) {';assert s.count(n)==1
s=s.replace("        this.#webView.loadURI(tool.uri)\n            .then(() => this.#syncAppearance())","        return this.#webView.loadURI(tool.uri)\n            .then(() => this.#syncAppearance())",1)
p.write_text(s.replace(n,(here/'tool-probe.js').read_text()+n)+'\nexport { SelectionToolPopover }\n')
p=root/'book-viewer.js';s=p.read_text().replace("import { SelectionPopover } from './selection-tools.js'","import { SelectionPopover, SelectionToolPopover } from './selection-tools.js'")
n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1
p.write_text(s.replace(n,'        else await this._view.next()\n'+(here/'probe.js').read_text()+'    }\n    #onRelocate'))
