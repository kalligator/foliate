import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
Gio._promisify(Gio.File.prototype, 'read_async', 'read_finish')
Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async', 'read_bytes_finish')

// A full, streamed digest distinguishes editions even when publisher metadata
// (or the historical first-10-MB fallback) supplies the same identifier.
export const fingerprintFile = async file => {
    const attributes = ['standard::size', 'time::modified', 'time::modified-usec',
        'unix::device', 'unix::inode']
    const stamp = () => {
        if (!file.is_native()) return null
        const info = file.query_info(attributes.join(','), Gio.FileQueryInfoFlags.NONE, null)
        return attributes.map(attr => info.get_attribute_as_string(attr)).join('/')
    }
    const before = stamp()
    const stream = await file.read_async(GLib.PRIORITY_DEFAULT, null)
    try {
        const checksum = GLib.Checksum.new(GLib.ChecksumType.SHA256)
        for (;;) {
            const bytes = await stream.read_bytes_async(1024 * 1024, GLib.PRIORITY_DEFAULT, null)
            if (!bytes.get_size()) break
            checksum.update(bytes.get_data())
        }
        if (stamp() !== before) throw Error('Book changed while calculating its fingerprint')
        return checksum.get_string()
    } finally { stream.close(null) }
}

