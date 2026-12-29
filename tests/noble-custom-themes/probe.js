import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
import Gtk from 'gi://Gtk?version=4.0'
Gtk.init()
const [source, mode] = ARGV
const pkgName = 'com.github.johnfactotum.Foliate'
globalThis.pkg = {name: pkgName, configpath: path => GLib.build_filenamev([GLib.get_user_config_dir(),pkgName,path])}
const {themes} = await import(GLib.filename_to_uri(source,null))
const assert = (condition, message) => {if (!condition) throw Error(message)}
const oled = themes.find(x=>x.name==='oled.json')
const file = Gio.File.new_for_path(pkg.configpath('themes/oled.json'))
if (mode==='fresh') {
    assert(file.query_exists(null),'First launch must create editable oled.json')
    const [ok,data] = file.load_contents(null)
    const value=JSON.parse(new TextDecoder().decode(data))
    assert(value.label==='OLED','Starter has OLED label')
    assert(oled?.light.bg==='#000000'&&oled?.dark.bg==='#000000','OLED is pure black in both schemes')
    assert(oled.light.fg==='#e6e6e6'&&oled.dark.fg==='#b8b8b8','Starter demonstrates distinct ink lightness')
    assert(oled.light.link==='#80cfff'&&oled.dark.link==='#ffb36b','Starter demonstrates distinct link hues')
} else if(mode==='edited') {
    assert(oled?.label==='My OLED'&&oled?.dark.fg==='#aabbcc','User edit survives restart')
} else if(mode==='deleted') {
    assert(!file.query_exists(null)&&!oled,'Deleted starter must not return')
} else if(mode==='existing') {
    assert(oled?.label==='My existing OLED'&&oled?.dark.bg==='#101010','Existing file must not be overwritten')
    assert(themes.some(x=>x.name==='valid.json'),'Valid custom theme is loaded')
    assert(!themes.some(x=>['broken.json','bad-color.json','missing-role.json'].includes(x.name)),'Malformed theme cannot poison other themes')
} else if(mode==='blocked') {
    assert(!oled&&themes.some(x=>x.name==='default'),'Unwritable theme directory must not break startup')
} else throw Error('unknown mode')
print('CUSTOM_THEME_PASS '+mode)
