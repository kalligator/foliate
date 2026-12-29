import Gtk from 'gi://Gtk'
import Gdk from 'gi://Gdk'
import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
import { gettext as _ } from 'gettext'
import * as utils from './utils.js'

export const themes = [
    {
        name: 'default', label: _('Default'),
        light: { fg: '#000000', bg: '#ffffff', link: '#0066cc' },
        dark: { fg: '#e0e0e0', bg: '#222222', link: '#77bbee' },
    },
    {
        name: 'gray', label: _('Gray'),
        light: { fg: '#222222', bg: '#e0e0e0', link: '#2e5c8b' },
        dark: { fg: '#dbdbdb', bg: '#444444', link: '#88ccee' },
    },
    {
        name: 'sepia', label: _('Sepia'),
        light: { fg: '#5b4636', bg: '#f1e8d0', link: '#006a6a' },
        dark: { fg: '#ffd595', bg: '#342e25', link: '#48d1cc' },
    },
    {
        name: 'grass', label: _('Grass'),
        light: { fg: '#232c16', bg: '#d7dbbd', link: '#12613d' },
        dark: { fg: '#d8deba', bg: '#333627', link: '#a6d608' },
    },
    {
        name: 'cherry', label: _('Cherry'),
        light: { fg: '#4e1609', bg: '#f0d1d5', link: '#9e2828' },
        dark: { fg: '#e5c4c8', bg: '#462f32', link: '#ff868e' },
    },
    {
        name: 'sky', label: _('Sky'),
        light: { fg: '#262d48', bg: '#cedef5', link: '#2849ca' },
        dark: { fg: '#babee1', bg: '#282e47', link: '#ff7881' },
    },
    {
        name: 'solarized', label: _('Solarized'),
        light: { fg: '#46575c', bg: '#fdf6e3', link: '#1d6ba2' },
        dark: { fg: '#a9b4b4', bg: '#002b36', link: '#4da0da' },
    },
    {
        name: 'gruvbox', label: _('Gruvbox'),
        light: { fg: '#3c3836', bg: '#fbf1c7', link: '#076678' },
        dark: { fg: '#ebdbb2', bg: '#282828', link: '#83a598' },
    },
    {
        name: 'nord', label: _('Nord'),
        light: { fg: '#2e3440', bg: '#eceff4', link: '#486384' },
        dark: { fg: '#d8dee9', bg: '#2e3440', link: '#88c0d0' },
    },
    {
        name: 'rosepine', label: _('Rosepine'),
        light: { fg: '#433f5a', bg: '#f8f4ef', link: '#6e568a' },
        dark: { fg: '#b6b5af', bg: '#232136', link: '#9b81bb' },
    },
    // Curated reading surfaces: a different material / lighting condition
    // for each pair, rather than a hue-rotation of the default palette.
    {
        name: 'graphite', label: _('Graphite'),
        light: { fg: '#111212', bg: '#c4c4c4', link: '#155b56' },
        dark: { fg: '#b5b5b5', bg: '#2b2b2b', link: '#7ea5a1' },
    },
]

// A package install has no safe way to modify every user's home directory.
// Seed an editable example on the first launch in each XDG config profile.
const starterTheme = {
    label: 'OLED',
    light: { fg: '#e6e6e6', bg: '#000000', link: '#80cfff' },
    dark: { fg: '#b8b8b8', bg: '#000000', link: '#ffb36b' },
}
const themeDir = pkg.configpath('themes')
const writeNewFile = (file, contents) => {
    let stream
    try { stream = file.create(Gio.FileCreateFlags.PRIVATE, null) }
    catch (e) {
        if (e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS)) return
        throw e
    }
    try { stream.write_all(new TextEncoder().encode(contents), null) }
    finally { stream.close(null) }
}
try {
    if (GLib.mkdir_with_parents(themeDir, 0o700) !== 0)
        throw Error('Cannot create custom themes directory')
    const dir = Gio.File.new_for_path(themeDir)
    const marker = dir.get_child('.starter-v1')
    if (!marker.query_exists(null)) {
        // Exclusive creation protects both an existing OLED file and a second
        // simultaneous launch. The marker respects deliberate later deletion.
        writeNewFile(dir.get_child('oled.json'), JSON.stringify(starterTheme, null, 4) + '\n')
        writeNewFile(marker, '')
    }
} catch (e) { console.warn(`Custom themes: ${e.message}`) }

const parsePalette = palette => Object.fromEntries(['fg', 'bg', 'link'].map(role => {
    const value = palette?.[role]
    const rgba = new Gdk.RGBA()
    if (typeof value !== 'string' || !rgba.parse(value))
        throw Error(`Invalid or missing ${role} color`)
    // Canonical CSS output prevents malformed input contaminating the shared
    // stylesheet and preserves valid color names and functional notation.
    const hex = [rgba.red, rgba.green, rgba.blue].map(v =>
        Math.round(v * 255).toString(16).padStart(2, '0')).join('')
    return [role, rgba.alpha === 1 ? `#${hex}` : rgba.to_string()]
}))
try {
    for (const { file, name } of utils.listDir(themeDir)) try {
        if (!/\.json$/.test(name)) continue
        const theme = utils.readJSONFile(file)
        if (!theme || typeof theme !== 'object' || Array.isArray(theme))
            throw Error('Expected a theme object')
        if (theme.label != null && typeof theme.label !== 'string')
            throw Error('Theme label must be a string')
        themes.push({
            name,
            label: theme.label?.trim() || name.replace(/\.json$/, ''),
            light: parsePalette(theme.light),
            dark: parsePalette(theme.dark),
        })
    } catch (e) { console.warn(`Custom theme ${name}: ${e.message}`) }
} catch (e) { console.warn(`Custom themes: ${e.message}`) }

// Keep the familiar red reading marker distinct from each page surface.
const relativeLuminance = rgb => {
    const linear = x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4
    return .2126 * linear(rgb.red) + .7152 * linear(rgb.green) + .0722 * linear(rgb.blue)
}
const contrast = (a, b) => {
    const x = relativeLuminance(utils.RGBA(a)), y = relativeLuminance(utils.RGBA(b))
    return (Math.max(x, y) + .05) / (Math.min(x, y) + .05)
}
for (const theme of themes) for (const palette of [theme.light, theme.dark]) {
    const reds = ['#c62828', '#ff6b6b']
    palette.marker = reds.sort((a, b) => contrast(b, palette.bg) - contrast(a, palette.bg))[0]
}

// GTK themes may paint GtkListView's own opaque view background, even
// when the enclosing toolbar already follows the book palette. Keep the
// navigation lists transparent and their row states in the active palette.
const sidebarListCss = (selector, { fg }) => `
    ${selector} listview.navigation-sidebar,
    ${selector} listview.card-sidebar {
        color: ${fg};
        background: transparent;
    }
    ${selector} listview.navigation-sidebar > row,
    ${selector} listview.card-sidebar > row {
        color: ${fg};
        background: transparent;
    }
    ${selector} listview.navigation-sidebar > row:hover,
    ${selector} listview.card-sidebar > row:hover {
        background-color: alpha(${fg}, .06);
    }
    ${selector} listview.navigation-sidebar > row:selected,
    ${selector} listview.card-sidebar > row:selected {
        color: ${fg};
        background-color: alpha(${fg}, .11);
    }
    ${selector} listview.card-sidebar .card {
        color: ${fg};
        background: alpha(${fg}, .08);
    }
`

export const themeCssProvider = new Gtk.CssProvider()
themeCssProvider.load_from_data(`
    .theme-container .card {
        padding: 9px;
    }
` + themes.map(theme => {
    const id = `theme-${GLib.uuid_string_random()}`
    theme.id = id
    return `
        .${id}, .sidebar-${id}:not(.background) {
            color: ${theme.light.fg};
            background: ${theme.light.bg};
        }
        .sidebar-${id}:not(.background) toolbarview {
            background: rgba(0, 0, 0, .08);
        }
        .is-dark .${id}, .is-dark .sidebar-${id}:not(.background) {
            color: ${theme.dark.fg};
            background: ${theme.dark.bg};
        }
        .is-dark .sidebar-${id}:not(.background) toolbarview {
            background: rgba(255, 255, 255, .05);
        }
        ${sidebarListCss(`.sidebar-${id}:not(.background)`, theme.light)}
        ${sidebarListCss(`.is-dark .sidebar-${id}:not(.background)`, theme.dark)}
        .${id} highlight {
            background: ${theme.light.link};
        }
        .is-dark .${id} highlight {
            background: ${theme.dark.link};
        }
        .${id} popover highlight, .is-dark .${id} popover highlight {
            background: @accent_bg_color;
        }
    `
}).join(''), -1)

export const invertTheme = ({ light, dark }) => ({
    light, dark, inverted: {
        fg: utils.invertColor(dark.fg),
        bg: utils.invertColor(dark.bg),
        link: utils.invertColor(dark.link),
    }
})
