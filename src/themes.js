import Gtk from 'gi://Gtk'
import Gdk from 'gi://Gdk'
import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
import { gettext as _ } from 'gettext'
import * as utils from './utils.js'

export const themes = [
    {
        name: 'default', label: _('Default'),
        light: { fg: '#0a0a0a', bg: '#f7f7f7', link: '#0066cc' },
        dark: { fg: '#c9c9c9', bg: '#1f1f1f', link: '#5b9dcd' },
    },
    {
        name: 'gray', label: _('Gray'),
        light: { fg: '#171717', bg: '#d6d6d6', link: '#2a547e' },
        dark: { fg: '#d1d1d1', bg: '#383838', link: '#7ec0e0' },
    },
    {
        name: 'sepia', label: _('Sepia'),
        light: { fg: '#48392d', bg: '#e9e3d2', link: '#006a6a' },
        dark: { fg: '#d6b685', bg: '#342e25', link: '#6bb8b5' },
    },
    {
        name: 'grass', label: _('Grass'),
        light: { fg: '#232c16', bg: '#d7dac3', link: '#12613d' },
        dark: { fg: '#adb0a0', bg: '#2a2c20', link: '#9cbb35' },
    },
    {
        name: 'cherry', label: _('Cherry'),
        light: { fg: '#240f10', bg: '#c7a9ad', link: '#7b1f1f' },
        dark: { fg: '#d2c1c3', bg: '#372527', link: '#e8969c' },
    },
    {
        name: 'sky', label: _('Sky'),
        light: { fg: '#262d48', bg: '#d0def1', link: '#2849ca' },
        dark: { fg: '#b7bbd1', bg: '#282d43', link: '#e68c91' },
    },
    {
        name: 'solarized', label: _('Solarized'),
        light: { fg: '#3c4e53', bg: '#f4efdc', link: '#1d6ba2' },
        dark: { fg: '#a0acac', bg: '#002b36', link: '#57a3d6' },
    },
    {
        name: 'gruvbox', label: _('Gruvbox'),
        light: { fg: '#302a27', bg: '#cac8bf', link: '#065969' },
        dark: { fg: '#b0a996', bg: '#23201f', link: '#82a497' },
    },
    {
        name: 'nord', label: _('Nord'),
        light: { fg: '#282e39', bg: '#ccd2db', link: '#264973' },
        dark: { fg: '#b4bac5', bg: '#282e39', link: '#65b2c8' },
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
    const preferred = reds.sort((a, b) => contrast(b, palette.bg) - contrast(a, palette.bg))[0]
    // Preserve the usual marker wherever it remains visible. Mid-tone
    // custom papers may need a darker or lighter red without changing the
    // owner's paper, ink or link tokens.
    palette.marker = contrast(preferred, palette.bg) >= 3 ? preferred
        : ['#ad2626', '#ffb3b3', '#5c0000', '#ffe9e9']
            .find(red => contrast(red, palette.bg) >= 3) ?? preferred
}

// GTK themes may paint GtkListView's own opaque view background, even
// when the enclosing toolbar already follows the book palette. Keep the
// navigation lists transparent and their row states in the active palette.
// The sidebar surface is a 5% white tint in dark mode and an 8% black
// tint in light mode. Reduce only the derived selection wash for lower
// contrast palettes, not the owner's foreground or paper tokens.
const sidebarSelectionAlpha = ({ bg, fg }, dark) => {
    const ink = utils.RGBA(fg), paper = utils.RGBA(bg)
    const tint = dark ? .05 : .08
    const surface = Object.fromEntries(['red', 'green', 'blue'].map(k =>
        [k, paper[k] * (1 - tint) + (dark ? tint : 0)]))
    const selected = Object.fromEntries(['red', 'green', 'blue'].map(k =>
        [k, surface[k] * .89 + ink[k] * .11]))
    const a = relativeLuminance(ink), b = relativeLuminance(selected)
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.6 ? .11 : .09
}
const sidebarListCss = (selector, palette, dark) => {
    const { fg } = palette
    const selectedAlpha = sidebarSelectionAlpha(palette, dark)
    return `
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
        background-color: alpha(${fg}, ${selectedAlpha});
    }
    ${selector} listview.card-sidebar .card {
        color: ${fg};
        background: alpha(${fg}, .08);
    }
`
}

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
        ${sidebarListCss(`.sidebar-${id}:not(.background)`, theme.light, false)}
        ${sidebarListCss(`.is-dark .sidebar-${id}:not(.background)`, theme.dark, true)}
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
