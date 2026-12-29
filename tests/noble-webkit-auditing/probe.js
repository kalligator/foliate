import Gtk from 'gi://Gtk?version=4.0'
import WebKit from 'gi://WebKit?version=6.0'
import GLib from 'gi://GLib'
Gtk.init()
const [source] = ARGV
globalThis.pkg={name:'com.github.johnfactotum.Foliate'}
const module = await import(GLib.filename_to_uri(source,null))
const assert=(condition,message)=>{if(!condition)throw Error(message)}
assert(typeof module.legacyHyperlinkAuditingSettings==='function','Missing runtime WebKit compatibility guard')
for(const [major,minor,legacy] of [[2,40,true],[2,48,true],[2,49,true],[2,50,false],[2,52,false],[3,0,false]]){
    const result=module.legacyHyperlinkAuditingSettings(major,minor)
    assert(JSON.stringify(result)===JSON.stringify(legacy?{enable_hyperlink_auditing:false}:{}),`Incorrect guard for ${major}.${minor}`)
}
const actual=new WebKit.Settings({ ...module.legacyHyperlinkAuditingSettings(), enable_html5_local_storage:false })
assert(actual.enable_html5_local_storage===false,'Unrelated setting changed')
if(WebKit.get_major_version()===2 && WebKit.get_minor_version()<50)assert(actual.enable_hyperlink_auditing===false,'Legacy API must remain disabled')
print(`WEBKIT_AUDITING_PASS ${WebKit.get_major_version()}.${WebKit.get_minor_version()}.${WebKit.get_micro_version()} / 6 version boundaries`)
