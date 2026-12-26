from pathlib import Path
import sys
p=Path(sys.argv[1]); mode=sys.argv[2]; f=p/'library.js';s=f.read_text()
n='const getURIFromTracker = identifier => {'; assert s.count(n)==1;s=s.replace(n,'const getURIFromTrackerRaw = identifier => {')
n='const showCovers ='; assert s.count(n)==1;s=s.replace(n,'''const mockCalls = []
const getURIFromTracker = id => {
    mockCalls.push(id)
    if (id === 'missing-actual') return getURIFromTrackerRaw(id)
    GLib.usleep(300000)
    if (id === 'moved') return Gio.File.new_for_path(GLib.getenv('TRACKER_MOVED')).get_uri()
    return null
}

'''+n)
n='        books.loadMore(10)';assert s.count(n)==1
s=s.replace(n,n+'''
        GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            try {
                const mode = GLib.getenv('TRACKER_TEST_MODE')
                const t = GLib.get_monotonic_time()
                const item = books.get_item(0)
                const file = books.getBook(item)
                const ms = (GLib.get_monotonic_time() - t)/1000
                const firstCalls = mockCalls.length
                if (file.get_path() !== GLib.getenv('TRACKER_LOCAL')) throw Error('wrong local URI')
                if (mode === 'baseline') {
                    if (firstCalls !== 1 || ms < 275) throw Error('baseline did not reproduce slow Tracker')
                } else {
                    if (firstCalls !== 0 || ms > 150) throw Error('known local did not bypass Tracker')
                    const uri = books.getBookFromIdentifier('tilde')
                    if (uri.get_path() !== GLib.getenv('TRACKER_TILDE') || mockCalls.length !== 0) throw Error('tilde URI bypass failed')
                    const moved = books.getBookFromIdentifier('moved')
                    if (moved.get_path() !== GLib.getenv('TRACKER_MOVED') || mockCalls.length !== 1) throw Error('moved fallback failed')
                    const stale = books.getBookFromIdentifier('stale')
                    if (stale.get_path() !== GLib.getenv('TRACKER_STALE') || mockCalls.length !== 2) throw Error('stale would be erased')
                    const m = GLib.get_monotonic_time()
                    if (books.getBookFromIdentifier('missing-actual') !== null) throw Error('missing URI unexpectedly exists')
                    const absentMs = (GLib.get_monotonic_time()-m)/1000
                    if (absentMs > 500) throw Error('no service lookup took '+absentMs)
                    console.log('TRACKER_MISSING_MS '+absentMs)
                }
                console.log('TRACKER_LOCAL_MS '+ms+' CALLS '+firstCalls)
                console.log('TRACKER_ALL_LOOKUPS '+JSON.stringify(mockCalls))
                this.root.openFile(file)
            } catch(e) { console.error(e); this.root.application.quit() }
            return GLib.SOURCE_REMOVE
        })
''')
f.write_text(s)
f=p/'book-viewer.js';s=f.read_text();n='    #onRelocate(payload) {';assert s.count(n)==1;s=s.replace(n,n+'''
        if (!globalThis.__trackerRelocated) {
            globalThis.__trackerRelocated = true
            console.log('TRACKER_REAL_READER_RELOCATE '+JSON.stringify(payload.section))
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => {
                this.root.application.quit()
                return GLib.SOURCE_REMOVE
            })
        }
''');f.write_text(s)
