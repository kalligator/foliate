from pathlib import Path
import sys
root=Path(sys.argv[1]);here=Path(sys.argv[2]);p=root/'selection-tools/wiktionary.html';s=p.read_text();test=(here/'test.js').read_text();n='<script>';assert s.count(n)==1;s=s.replace(n,'<script>'+test+'\n',1);p.write_text(s)
p=root/'selection-tools.js';s=p.read_text();n='    loadTool(tool, init) {';assert s.count(n)==1;s=s.replace('        this.#webView.loadURI(tool.uri)\n            .then(() => this.#syncAppearance())','        return this.#webView.loadURI(tool.uri)\n            .then(() => this.#syncAppearance())',1);probe='''    async testDictionary() {
        await this.loadTool(tools.dictionary, tools.dictionary.run(this,{text:'test',lang:'nb'}))
        await utils.wait(180)
        const initial=await this.#webView.eval('document.querySelector("main").innerText')
        const checks=await this.#webView.exec('runDictionaryRegression')
        return {initial:initial.includes('Bokmal only')&&!initial.includes('Nynorsk only'),...checks}
    }
''';p.write_text(s.replace(n,probe+n)+'\nexport { SelectionToolPopover }\n')
p=root/'book-viewer.js';s=p.read_text().replace("import { SelectionPopover } from './selection-tools.js'","import { SelectionPopover, SelectionToolPopover } from './selection-tools.js'");n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1;p.write_text(s.replace(n,'        else await this._view.next()\n'+(here/'probe.js').read_text()+'    }\n    #onRelocate'))
