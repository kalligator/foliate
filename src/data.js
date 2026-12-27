import GLib from 'gi://GLib'
import Gio from 'gi://Gio'
import GdkPixbuf from 'gi://GdkPixbuf'
import * as utils from './utils.js'

import { AnnotationModel, BookmarkModel } from './annotations.js'
import { getURIStore, getBookList } from './library.js'

export class BookData {
    // Failed replays remain in storage, even if they cannot be displayed.
    #unresolvedAnnotations = []
    annotations = utils.connect(new AnnotationModel(), {
        'update-annotation': async (_, annotation) => {
            for (const view of this.views) await view.addAnnotation(annotation)
            await this.#saveAnnotations()
        },
    })
    bookmarks = new BookmarkModel()
    constructor(key, views) {
        this.key = key
        this.views = views
        this.storage = utils.connect(new utils.JSONStorage(pkg.datadir, this.key), {
            'externally-modified': () => {
                // TODO: the file monitor doesn't seem to work
            },
            'modified': storage => getBookList()?.update(storage.path),
        })
        // Protect existing records before asynchronous rendering or another view can save.
        const saved = this.storage.get('annotations', [])
        if (Array.isArray(saved)) this.#unresolvedAnnotations = saved.slice()
    }
    async initView(view, init) {
        const lastLocation = this.storage.get('lastLocation', null)
        await view.init({ lastLocation })

        if (init) {
            const bookmarks = this.storage.get('bookmarks', [])
            for (const bookmark of bookmarks) {
                try {
                    const item = await view.getTOCItemOf(bookmark)
                    this.bookmarks.add(bookmark, item?.label ?? '')
                } catch (e) {
                    console.error(e)
                }
            }
            this.bookmarks.connect('notify::n-items', () => this.#saveBookmarks())
        }

        const annotations = init
            ? this.storage.get('annotations', [])
            : this.annotations.export()
        await this.addAnnotations(annotations, false, init)
        return this
    }
    async addAnnotation(annotation, save = true) {
        try {
            const [view, ...views] = this.views
            const result = await view.addAnnotation(annotation)
            if (!Number.isInteger(result?.index) || result.index < 0) return
            const { index, label } = result
            this.annotations.add(annotation, index, label)
            for (const view of views) view.addAnnotation(annotation)
            if (save) this.#saveAnnotations()
            return annotation
        } catch (e) {
            console.error(e)
        }
    }
    async addAnnotations(annotations, save = true, preserveUnresolved = true) {
        if (preserveUnresolved) for (const annotation of annotations)
            if (!this.#unresolvedAnnotations.includes(annotation))
                this.#unresolvedAnnotations.push(annotation)
        await Promise.all(annotations.map(async annotation => {
            if (await this.addAnnotation(annotation, false) && preserveUnresolved) {
                // Only discard the original record after this exact item was resolved.
                const index = this.#unresolvedAnnotations.indexOf(annotation)
                if (index >= 0) this.#unresolvedAnnotations.splice(index, 1)
            }
        }))
        if (save) this.#saveAnnotations()
    }
    async deleteAnnotation(annotation) {
        try {
            const [view, ...views] = this.views
            const { index } = await view.deleteAnnotation(annotation)
            this.annotations.delete(annotation, index)
            for (const view of views) view.deleteAnnotation(annotation)
            return this.#saveAnnotations()
        } catch (e) {
            console.error(e)
        }
    }
    #saveAnnotations() {
        this.storage.set('annotations', [
            ...this.annotations.export(), ...this.#unresolvedAnnotations,
        ])
    }
    #saveBookmarks() {
        this.storage.set('bookmarks', this.bookmarks.export())
    }
    // the marker drawn in the margin beside the column being read
    // it is kept in storage so that it is still there when the book is opened again
    get readingMarker() {
        const { column, ratio, section } = this.storage.get('readingMarker', null) ?? {}
        if (!Number.isFinite(column) || column < 0
            || !Number.isFinite(ratio) || ratio < 0 || ratio > 1) return null
        return { column, ratio, section: Number.isFinite(section) ? section : null }
    }
    saveReadingMarker(marker) {
        this.storage.set('readingMarker', marker, false)
        // written right away rather than debounced, since it is what
        // the reader relies on to find the place again after a restart
        this.#writeNow()
    }
    clearReadingMarker() {
        this.storage.set('readingMarker', null, false)
        this.#writeNow()
    }
    #narrationDirty = false
    #narrationCheckpoint = 0
    #lastNarrationWrite = 0
    get narrationPosition() {
        const position = this.storage.get('narrationPosition', null)
        if (!position || typeof position.cfi !== 'string'
            || !Number.isInteger(position.index) || position.index < 0
            || !['mark', 'utterance', 'paragraph'].includes(position.precision)) return null
        return position
    }
    rememberNarrationPosition(position) {
        // Only a local CFI, not the spoken text or voice audio, is stored.
        this.storage.set('narrationPosition', position, false)
        this.#narrationDirty = true
        // Coalesce word marks to at most one checkpoint every five seconds.
        // The first actual utterance is recorded immediately; normal pause,
        // stop and close still flush the latest position synchronously.
        const elapsed = GLib.get_monotonic_time() - this.#lastNarrationWrite
        if (position.precision === 'paragraph' || !this.#lastNarrationWrite || elapsed >= 5_000_000) this.flushNarrationPosition()
        else if (!this.#narrationCheckpoint) {
            this.#narrationCheckpoint = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE,
                Math.ceil((5_000_000 - elapsed) / 1000), () => {
                    this.#narrationCheckpoint = 0
                    this.flushNarrationPosition()
                    return GLib.SOURCE_REMOVE
                })
        }
    }
    #cancelNarrationCheckpoint() {
        if (this.#narrationCheckpoint) GLib.source_remove(this.#narrationCheckpoint)
        this.#narrationCheckpoint = 0
    }
    flushNarrationPosition() {
        this.#cancelNarrationCheckpoint()
        if (!this.#narrationDirty) return
        const position = this.narrationPosition
        if (position) {
            this.storage.set('narrationPosition', {
                ...position, viewport: this.storage.get('lastLocation', null) ?? position.viewport,
            }, false)
            this.#writeNow()
            this.#lastNarrationWrite = GLib.get_monotonic_time()
        }
        this.#narrationDirty = false
    }
    clearNarrationPosition() {
        this.#cancelNarrationCheckpoint()
        this.#lastNarrationWrite = 0
        this.#narrationDirty = false
        if (!this.narrationPosition) return
        this.storage.set('narrationPosition', null, false)
        this.#writeNow()
    }
    #writeNow() {
        try {
            this.storage.saveNow()
        } catch (e) {
            console.error(e)
            this.storage.save()
        }
    }
    saveCover(cover) {
        const settings = utils.settings('library')
        if (!(settings?.get_boolean('show-covers') ?? true)) return
        const path = pkg.cachepath(`${encodeURIComponent(this.key)}.png`)
        const file = Gio.File.new_for_path(path)
        let info
        try {
            info = file.query_info('standard::type', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null)
        } catch (e) {
            if (!e.matches?.(Gio.io_error_quark(), Gio.IOErrorEnum.NOT_FOUND)) {
                console.warn(e)
                return
            }
        }
        if (info) {
            // Never replace a symlink, directory or another non-regular file.
            if (info.get_file_type() !== Gio.FileType.REGULAR) return
            try {
                GdkPixbuf.Pixbuf.new_from_file(path)
                return // Retain a valid existing cache.
            } catch { /* A corrupt regular cache can be repaired from the opened book. */ }
        }
        const width = settings?.get_int('cover-size') ?? 256
        const ratio = width / cover.get_width()
        const scaled = ratio >= 1 ? cover
            : cover.scale_simple(width, Math.round(cover.get_height() * ratio),
                GdkPixbuf.InterpType.BILINEAR)
        try {
            const [encoded, buffer] = scaled.save_to_bufferv('png', [], [])
            if (!encoded) return
            const [saved] = file.replace_contents(buffer, null, false,
                Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null)
            if (saved) getBookList()?.invalidateCover(this.key)
        } catch (e) { console.warn(e) } // Cover cache failure must not block opening/importing a book.
    }
    saveURI(file) {
        const path = file.get_path()
        const homeDir = GLib.get_home_dir()
        getURIStore().set(this.key, path.startsWith(homeDir)
            ? path.replace(homeDir, '~')
            : file.get_uri())
    }
}

class BookDataStore {
    #map = new Map()
    #views = new Map()
    #keys = new WeakMap()
    getExisting(key) { return this.#map.get(key) }
    get(key, view, fingerprint) {
        if (this.#keys.has(view) && this.#keys.get(view) !== key) this.delete(view)
        const map = this.#map
        if (map.has(key)) {
            this.#views.get(key).add(view)
            this.#keys.set(view, key)
            const obj = map.get(key)
            if (fingerprint) obj.storage.set('sourceFingerprint', fingerprint, false)
            return obj.initView(view)
        }
        else {
            const views = new Set([view])
            const obj = new BookData(key, views)
            if (fingerprint) obj.storage.set('sourceFingerprint', fingerprint, false)
            map.set(key, obj)
            this.#views.set(key, views)
            this.#keys.set(view, key)
            return obj.initView(view, true)
        }
    }
    delete(view, expectedKey) {
        const key = this.#keys.get(view)
        if (expectedKey !== undefined && key !== expectedKey) return
        const views = this.#views.get(key)
        if (!views) return
        this.#keys.delete(view)
        views.delete(view)
        if (!views.size) {
            const data = this.#map.get(key)
            data?.flushNarrationPosition()
            // The one-second ordinary reading-position debounce must not
            // discard the final relocation when the app exits immediately.
            try { data?.storage.flushPending() }
            catch (e) { console.error(e) }
            this.#map.delete(key)
            this.#views.delete(key)
        }
    }
}

export const dataStore = new BookDataStore()
