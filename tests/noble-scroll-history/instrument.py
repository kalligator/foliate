from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text()
needle='        else await this._view.next()\n    }\n    #onRelocate'
assert s.count(needle)==1
p.write_text(s.replace(needle,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
