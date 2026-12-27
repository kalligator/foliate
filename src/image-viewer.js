import Gtk from 'gi://Gtk'
import GObject from 'gi://GObject'
import Gdk from 'gi://Gdk'
import GdkPixbuf from 'gi://GdkPixbuf'
import * as utils from './utils.js'

// TODO: figure out how to use Gdk.Texture
export const ImageViewer = GObject.registerClass({
    GTypeName: 'FoliateImageViewer',
    Template: pkg.moduleuri('ui/image-viewer.ui'),
    InternalChildren: ['scrolled', 'image'],
    Properties: utils.makeParams({
        'pixbuf': 'object',
    }),
    Signals: {
        'copy': {},
        'save-as': {},
    },
}, class extends Gtk.Box {
    #scale = 1
    #rotation = 0
    #pinchScale = 1
    #svgBytes
    actionGroup = utils.addSimpleActions({
        'zoom-in': () => this.zoom(0.25),
        'zoom-out': () => this.zoom(-0.25),
        'zoom-restore': () => this.zoom(),
        'rotate-left': () => this.rotate(90),
        'rotate-right': () => this.rotate(270),
        'copy': () => this.emit('copy'),
        'save-as': () => this.emit('save-as'),
    })
    constructor({ svgBytes, ...params } = {}) {
        super(params)
        this.#svgBytes = svgBytes
        this._image.set_pixbuf(this.pixbuf)
        this._image.add_controller(utils.connect(new Gtk.GestureDrag(), {
            'drag-begin': () => this._image.cursor =
                Gdk.Cursor.new_from_name('move', null),
            'drag-end': () => this._image.cursor = null,
            'drag-update': (_, x, y) => {
                const { hadjustment, vadjustment } = this._scrolled
                hadjustment.value -= x
                vadjustment.value -= y
            },
        }))
        this._image.add_controller(utils.connect(new Gtk.GestureZoom(), {
            'begin': () => this.#pinchScale = this.#scale,
            'scale-changed': (_, scale) => {
                this.#scale = this.#boundedScale(this.#pinchScale * scale)
                this.#update()
            },
        }))
        this._scrolled.add_controller(utils.connect(new Gtk.EventControllerScroll({
            flags: Gtk.EventControllerScrollFlags.VERTICAL,
        }), {
            'scroll': (controller, _, dy) => {
                const state = controller.get_current_event_state()
                if (state & Gdk.ModifierType.CONTROL_MASK && dy !== 0) {
                    this.zoom(dy < 0 ? 0.1 : -0.1)
                    return true
                }
                return false
            },
        }))
        this.insert_action_group('img', this.actionGroup)
        this.add_controller(utils.addShortcuts({
            '<ctrl>c': 'img.copy',
            '<ctrl>s': 'img.save-as',
            'plus|equal|KP_Add|KP_Equal|<ctrl>plus|<ctrl>equal|<ctrl>KP_Add|<ctrl>KP_Equal': 'img.zoom-in',
            'minus|KP_Subtract|<ctrl>minus|<ctrl>KP_Subtract': 'img.zoom-out',
            '0|1|KP_0|<ctrl>0|<ctrl>KP_0': 'img.zoom-restore',
            '<ctrl>Left': 'img.rotate-left',
            '<ctrl>Right': 'img.rotate-right',
            '<ctrl>i': 'img.invert',
        }))
        this.#updateActions()
    }
    zoom(d) {
        if (d == null) this.#scale = this.#boundedScale(1)
        else this.#scale = this.#boundedScale(this.#scale + d)
        this.#update()
    }
    #maximumScale() {
        if (!this.#svgBytes) return 3
        const { width, height } = this.pixbuf
        // Bound extra vector allocation; retain at least the already decoded
        // original size rather than creating larger pathological images.
        return Math.max(1, Math.min(3, 8192 / width, 8192 / height,
            Math.sqrt(32000000 / (width * height))))
    }
    #boundedScale(scale) {
        return Number.isFinite(scale) ? Math.min(this.#maximumScale(), Math.max(0.25, scale)) : this.#scale
    }
    rotate(degree) {
        this.#rotation = (this.#rotation + degree) % 360
        this.#update()
    }
    #update() {
        const { pixbuf } = this
        const { width, height } = pixbuf
        const scale = this.#scale
        const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale))
        let scaled
        if (scale === 1) scaled = pixbuf
        else if (this.#svgBytes) {
            try {
                // Re-rasterize original in-memory SVG bytes at the requested
                // size with the existing SVG loader (no external base URI).
                const loader = GdkPixbuf.PixbufLoader.new_with_type('svg')
                try {
                    loader.set_size(w, h)
                    loader.write(this.#svgBytes)
                } finally { loader.close() }
                scaled = loader.get_pixbuf()
            } catch (e) { console.warn('Could not render SVG at requested scale') }
        }
        scaled ??= pixbuf.scale_simple(w, h, GdkPixbuf.InterpType.BILINEAR)
        this._image.set_pixbuf(this.#rotation ? scaled.rotate_simple(this.#rotation) : scaled)
        this.#updateActions()
    }
    #updateActions() {
        const scale = this.#scale
        this.actionGroup.lookup_action('zoom-in').enabled = scale < this.#maximumScale()
        this.actionGroup.lookup_action('zoom-out').enabled = scale > 0.25
        this.actionGroup.lookup_action('zoom-restore').enabled = scale !== 1
    }
})
