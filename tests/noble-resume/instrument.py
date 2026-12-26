from pathlib import Path
import sys
root=Path(sys.argv[1]);p=root/'book-viewer.js';s=p.read_text();n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1;p.write_text(s.replace(n,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
