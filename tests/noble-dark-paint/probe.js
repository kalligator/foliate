        try {
            await utils.wait(900)
            const web=this._view.webView;this._headerbar_revealer.reveal_child=false;this._navbar_revealer.reveal_child=false;const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds');const offset={x:r.get_x(),y:r.get_y(),w:r.get_width(),h:r.get_height()};let id=0
            const capture=async (theme,zoom,label)=>{await utils.wait(400);const m=await web.eval(`(()=>{const v=reader.view.renderer,b=v.getBoundingClientRect();return{viewport:{w:innerWidth,h:innerHeight},rect:{x:b.x,y:b.y,w:b.width,h:b.height},index:v.getContents()[0]?.index,start:v.start,rootColor:getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()}})()`);const file=GLib.getenv('DARK_PAINT_CAPTURE_DIR')+'/paint-'+id+'.png';const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Foliate Pagination Regression" | tail -1); test -n "$w" && import -window "$w" "$1"','_',file],null,GLib.SpawnFlags.SEARCH_PATH,null);if(!success||status!==0)throw Error('capture failed');console.log('DARK_PAINT '+JSON.stringify({id:id++,theme,zoom,label,offset,...m}))}
            Adw.StyleManager.get_default().color_scheme=Adw.ColorScheme.FORCE_DARK
            for(const theme of ['default','solarized'])for(const zoom of [1,.9,.8]){
                this._view.viewSettings.theme=theme;web.zoom_level=zoom;await this._view.goTo(0);await utils.wait(650);await capture(theme,zoom,'start');for(let i=1;i<=3;i++){await this._view.next();await capture(theme,zoom,'next'+i)};await this._view.prev();await capture(theme,zoom,'previous');await this._view.goTo(1);await capture(theme,zoom,'new-chapter');await this._view.goTo(2);await capture(theme,zoom,'long-chapter')
            }
            console.log('DARK_PAINT_COMPLETE '+id)
        } catch(e) {console.error('DARK_PAINT_FAILED '+String(e.stack??e))}
        this.root.close()
