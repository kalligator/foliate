        if (GLib.getenv('OPDS_FIXTURE_PORT')) {
            ;(async()=>{
                await utils.wait(500)
                const base='http://127.0.0.1:'+GLib.getenv('OPDS_FIXTURE_PORT'), view=this._opds_view
                this.#addCatalog(base+'/opds')
                let ready=false
                for(let i=0;i<60;i++){await utils.wait(150);try{ready=await view.child.eval('document.querySelectorAll("opds-nav").length===3 && document.querySelectorAll("opds-pub").length===1')}catch{};if(ready)break}
                if(!ready)throw Error('catalog not rendered')
                const settings=new Gio.Settings({schema_id:'org.gnome.desktop.a11y.interface'}),manager=Adw.StyleManager.get_default()
                for(const dark of [false,true])for(const high of [false,true,false]){
                    manager.color_scheme=dark?Adw.ColorScheme.FORCE_DARK:Adw.ColorScheme.FORCE_LIGHT;settings.set_boolean('high-contrast',high);await utils.wait(500)
                    const r=await view.child.eval(`(()=>{const n=document.querySelector('opds-nav'), count=n.shadowRoot.querySelector('#count'),s=getComputedStyle(n),c=getComputedStyle(count),root=getComputedStyle(document.documentElement);const pub=document.querySelector('opds-pub'),a=n.shadowRoot.querySelector('h1 a'),b=pub.shadowRoot.querySelector('h1 a');a.focus();const p=getComputedStyle(pub),f=getComputedStyle(a,':before'),probe=document.createElement('span');probe.style.color='canvas';document.body.append(probe);const canvas=getComputedStyle(probe).color;probe.remove();return{canvas,rootClass:document.documentElement.classList.contains('high-contrast'),outline:s.outlineStyle,width:s.outlineWidth,outlineColor:s.outlineColor,background:s.backgroundColor,countColor:c.color,ink:s.color,shade:root.getPropertyValue('--shade'),pubOutline:p.outlineStyle,pubWidth:p.outlineWidth,navDecoration:getComputedStyle(a).textDecorationLine,pubDecoration:getComputedStyle(b).textDecorationLine,focusVisible:a.matches(':focus-visible'),focusWidth:f.outlineWidth,dark:matchMedia('(prefers-color-scheme: dark)').matches}})()`)
                    console.log('OPDS_HC '+JSON.stringify({dark,high,native:manager.high_contrast,...r}))
                    const capture=GLib.getenv('OPDS_HC_CAPTURE')+'/'+String(dark)+'-'+String(high)+'-'+Date.now()+'.png';const [success,,,status]=GLib.spawn_sync(null,['bash','-c','w=$(xdotool search --onlyvisible --name "Foliate" | tail -1); test -n "$w" && import -window "$w" "$1"','_',capture],null,GLib.SpawnFlags.SEARCH_PATH,null);if(!success||status!==0)throw Error('capture failed')
                }
                settings.set_boolean('high-contrast',true);await utils.wait(180);view.load(base+'/sub')
                let reload=false;for(let i=0;i<60;i++){await utils.wait(150);try{reload=await view.child.eval('document.documentElement.classList.contains("high-contrast") && !!document.querySelector("opds-pub")')}catch{};if(reload)break}
                if(!reload)throw Error('catalog reload did not inherit high contrast')
                await view.child.run(`document.querySelector('opds-pub').shadowRoot.querySelector('h1 a').click()`)
                let btn=false;for(let i=0;i<60;i++){await utils.wait(150);try{btn=await view.child.eval('!!document.querySelector("opds-pub-full [slot=actions] button")')}catch{};if(btn)break}
                if(!btn)throw Error('publication detail control missing')
                const detail=await view.child.eval(`(()=>{const b=document.querySelector('opds-pub-full [slot=actions] button');b.focus();const s=getComputedStyle(b);return{rootClass:document.documentElement.classList.contains('high-contrast'),outline:s.outlineStyle,width:s.outlineWidth,focus:b.matches(':focus-visible'),ink:s.color,outlineColor:s.outlineColor}})()`)
                console.log('OPDS_HC_RELOAD '+JSON.stringify(detail))
                settings.set_boolean('high-contrast',false);await utils.wait(350)
                const restored=await view.child.eval(`!document.documentElement.classList.contains('high-contrast')`);if(!restored)throw Error('detail high contrast not disabled')
                console.log('OPDS_HC_COMPLETE')
                this.root.application.quit()
            })().catch(e=>{console.error('OPDS_HC_FAILED '+String(e));this.root.application.quit()})
        }
