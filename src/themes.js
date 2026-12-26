import Gtk from 'gi://Gtk'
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
        name: 'perfect-black', label: _('Perfect Black'),
        light: { fg: '#cccccc', bg: '#000000', link: '#77bbee' },
        dark: { fg: '#cccccc', bg: '#000000', link: '#77bbee' },
    },
    {
        name: 'rosepine', label: _('Rosepine'),
        light: { fg: '#534e73', bg: '#faf4ed', link: '#705f84' },
        dark: { fg: '#e0def4', bg: '#232136', link: '#c4a7e7' },
    },
    // Curated reading surfaces: a different material / lighting condition
    // for each pair, rather than a hue-rotation of the default palette.
    {
        name: 'linen', label: _('Linen'),
        light: { fg: '#292721', bg: '#f3efe3', link: '#635332' },
        dark: { fg: '#d7d2c4', bg: '#20211e', link: '#c6b387' },
    },
    {
        name: 'copperplate', label: _('Copperplate'),
        light: { fg: '#432b28', bg: '#f3e0d1', link: '#8b432e' },
        dark: { fg: '#efd4bd', bg: '#30211e', link: '#f2a879' },
    },
    {
        name: 'jade', label: _('Jade'),
        light: { fg: '#203b31', bg: '#e5f0e9', link: '#29614f' },
        dark: { fg: '#d3e6dc', bg: '#172e28', link: '#8ad3b7' },
    },
    {
        name: 'blue-hour', label: _('Blue Hour'),
        light: { fg: '#22364b', bg: '#e6edf2', link: '#355f8a' },
        dark: { fg: '#cbd8ef', bg: '#16233a', link: '#94b9ed' },
    },
    {
        name: 'amethyst', label: _('Amethyst'),
        light: { fg: '#392c4c', bg: '#eee8f5', link: '#704286' },
        dark: { fg: '#e4d4ed', bg: '#24172f', link: '#c6a2e6' },
    },
    {
        name: 'amber', label: _('Amber'),
        light: { fg: '#362a13', bg: '#f6e8be', link: '#76502a' },
        dark: { fg: '#edc47a', bg: '#18140e', link: '#ffc266' },
    },
    {
        name: 'graphite', label: _('Graphite'),
        light: { fg: '#272929', bg: '#f0f0f0', link: '#17635e' },
        dark: { fg: '#dedede', bg: '#333333', link: '#7acbc2' },
    },
]

for (const { file, name } of utils.listDir(pkg.configpath('themes'))) try {
    if (!/\.json$/.test(name)) continue
    const theme = utils.readJSONFile(file)
    themes.push({
        name,
        label: theme.label ?? name.replace(/\.json$/, ''),
        light: {
            fg: theme.light.fg,
            bg: theme.light.bg,
            link: theme.light.link,
        },
        dark: {
            fg: theme.dark.fg,
            bg: theme.dark.bg,
            link: theme.dark.link,
        },
    })
} catch (e) {
    console.error(e)
}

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
