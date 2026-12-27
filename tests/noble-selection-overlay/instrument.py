from pathlib import Path
import sys
root=Path(sys.argv[1]);here=Path(sys.argv[2])
p=root/'selection-tools.js';s=p.read_text();n='    loadTool(tool, init) {';assert s.count(n)==1
# Exercise the real tool actions and shared GTK popover; do not make a network query.
p.write_text(s.replace(n,'    loadTool(tool, init) {\n        this.testActions = (this.testActions ?? 0) + 1; return;\n',1))
p=root/'book-viewer.js';s=p.read_text();n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1
p.write_text(s.replace(n,'        else await this._view.next()\n'+(here/'probe.js').read_text()+'    }\n    #onRelocate'))
