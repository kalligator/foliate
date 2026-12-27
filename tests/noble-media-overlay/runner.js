import Gtk from 'gi://Gtk?version=4.0'
import WebKit from 'gi://WebKit?version=6.0'
import GLib from 'gi://GLib'
Gtk.init();const v=new WebKit.WebView();v.get_settings().set_enable_write_console_messages_to_stdout(true);const w=new Gtk.Window({default_width:900,default_height:700,child:v});w.present();const loop=new GLib.MainLoop(null,false);v.connect('notify::title',()=>{if(v.get_title()==='foliate-gate-complete')GLib.timeout_add(GLib.PRIORITY_DEFAULT,300,()=>{loop.quit();return GLib.SOURCE_REMOVE})});v.load_uri(ARGV[0]);GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT,90,()=>{loop.quit();return GLib.SOURCE_REMOVE});loop.run();w.destroy()
