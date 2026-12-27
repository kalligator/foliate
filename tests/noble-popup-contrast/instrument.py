"""Inject only test-local fake fetch before the real production scripts run."""
from pathlib import Path
import json
import sys
root=Path(sys.argv[1])
payloads={
 'wiktionary': {'en':[{'language':'English','partOfSpeech':'noun','definitions':[{'definition':'A bright <a href="/wiki/fixture">fixture</a>.','examples':['An example sentence.']}]}]},
 'wikipedia': {'titles':{'display':'Fixture'},'description':'Synthetic heading','extract_html':'<p>Original <a href="/wiki/fixture">test article</a>.</p>','dir':'ltr','content_urls':{'desktop':{'page':'https://example.invalid/'}}},
 'translate': [[['Synthetic translation']]],
}
for name,payload in payloads.items():
    p=root/'selection-tools'/f'{name}.html';s=p.read_text()
    n='<meta charset="utf-8">'
    assert s.count(n)==1
    script='<script>globalThis.__fakeFetch=true;globalThis.fetch=async()=>({ok:true,json:async()=>('+json.dumps(payload)+')});</script>'
    p.write_text(s.replace(n,n+script))
p=root/'selection-tools.js';s=p.read_text();n='    loadTool(tool, init) {'
assert s.count(n)==1
# loadTool is the actual production path. Return its existing promise only in test.
s=s.replace(n,n.replace('{','{')+'\n').replace('        this.#webView.loadURI(tool.uri)\n            .then(() => this.#syncAppearance())','        return this.#webView.loadURI(tool.uri)\n            .then(() => this.#syncAppearance())',1)
n='    loadTool(tool, init) {'
s=s.replace(n,'''    async testTheme() {
        return this.#webView.eval(`({appearance: document.documentElement.dataset.appearance, scheme: getComputedStyle(document.documentElement).colorScheme, color: getComputedStyle(document.body).color, bg: getComputedStyle(document.body).backgroundColor})`)
    }
    async testLoad(name) {
        const tool=tools[name]
        await this.loadTool(tool,tool.run(this,{text:'fixture',lang:'en'}))
        if(!await this.#webView.eval('globalThis.__fakeFetch===true')) throw Error('mock must be installed')
        await utils.wait(180)
        const gtkColor=name=>{
            const [ok,c]=this.get_style_context().lookup_color(name)
            return ok?[c.red,c.green,c.blue,c.alpha]:null
        }
        const data=await this.#webView.eval(`(() => {
            const style=e=>e&&({fg:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor,opacity:getComputedStyle(e).opacity})
            return {state:document.body.dataset.state,appearance:document.documentElement.dataset.appearance,scheme:getComputedStyle(document.documentElement).colorScheme,dialog:style(document.querySelector('dialog')),html:style(document.documentElement),body:style(document.body),main:style(document.querySelector('main')),link:style(document.querySelector('main a')),footerLink:style(document.querySelector('footer a')),footer:style(document.querySelector('footer')),header:style(document.querySelector('hgroup')),example:style(document.querySelector('main ul')),output:document.querySelector('main').innerText}
        })()`)
        return {...data,gtkBg:gtkColor('popover_bg_color'),gtkFg:gtkColor('popover_fg_color')}
    }
'''+n,1)
p.write_text(s+'\nexport { SelectionToolPopover }\n')
p=root/'book-viewer.js';s=p.read_text().replace("import { SelectionPopover } from './selection-tools.js'","import { SelectionPopover, SelectionToolPopover } from './selection-tools.js'")
n='        else await this._view.next()\n    }\n    #onRelocate'
assert s.count(n)==1
p.write_text(s.replace(n,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
