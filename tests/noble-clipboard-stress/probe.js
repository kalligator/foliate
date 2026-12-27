        try {
            await utils.wait(900)
            const web=this._view.webView; const [ok,r]=web.compute_bounds(this.root);if(!ok)throw Error('no webview bounds')
            const command=cmd=>GLib.spawn_command_line_sync('xdotool '+cmd)
            const find=title=>new TextDecoder().decode(command('search --onlyvisible --name "'+title+'"')[1]).trim().split('\n')[0]
            const readerWindow=find('Foliate Pagination Regression');if(!readerWindow)throw Error('reader X11 window missing')
            const point=await web.eval(`(()=>{const d=reader.view.renderer.getContents()[0].doc,t=d.querySelector('p').firstChild,r=d.createRange();r.setStart(t,0);r.setEnd(t,7);const b=r.getBoundingClientRect(),f=d.defaultView.frameElement.getBoundingClientRect();return{x:f.x+(b.left+b.right)/2,y:f.y+(b.top+b.bottom)/2}})()`)
            const x=Math.round(r.get_x()+point.x),y=Math.round(r.get_y()+point.y)
            const readPrimary=()=>new Promise(resolve=>{
                const p=Gio.Subprocess.new(['timeout','2','xclip','-o','-selection','primary'],Gio.SubprocessFlags.STDOUT_PIPE|Gio.SubprocessFlags.STDERR_PIPE)
                p.communicate_utf8_async(null,null,(obj,res)=>{try {const [,out,err]=obj.communicate_utf8_finish(res);resolve({out,err})}catch(e){resolve({error:String(e)})}})
            })
            const target=GLib.getenv('CLIPBOARD_STRESS_DIR')+'/middle.txt'
            const terminal=Gio.Subprocess.new(['xterm','-title','Clipboard Paste Receiver','-geometry','40x8','-e','sh','-c','cat > "$1"','_',target],Gio.SubprocessFlags.NONE)
            try {
                await utils.wait(450)
                const receiver=find('Clipboard Paste Receiver');if(!receiver)throw Error('receiver window missing')
                let expectedLines=[], clipboardCycles=0, primaryCycles=0
                for(let i=0;i<18;i++){
                    const enabled=i%3!==0;this.selection_popup=enabled
                    command(`windowraise ${readerWindow} windowfocus ${readerWindow} mousemove --window ${readerWindow} ${x} ${y} click --repeat 2 1`)
                    await utils.wait(120)
                    const expected=await web.eval(`reader.view.renderer.getContents()[0].doc.getSelection().toString()`)
                    if(!expected||expected.length>30)throw Error('actual mouse selection absent or unexpected: '+expected)
                    if(enabled&&i%2===0){command('click 3');await utils.wait(140)}
                    command('key --clearmodifiers ctrl+c');await utils.wait(180)
                    const copied=await utils.getClipboardText();if(copied!==expected)throw Error('clipboard mismatch '+JSON.stringify({expected,copied,i}))
                    clipboardCycles++
                    for(let c=this._view.get_first_child();c;c=c.get_next_sibling())if(c instanceof SelectionPopover&&c.visible)c.popdown()
                    await utils.wait(80)
                    // Select again physically: closing a menu may intentionally clear selection.
                    if(i%2===0){
                        command(`windowraise ${readerWindow} windowfocus ${readerWindow} mousemove --window ${readerWindow} ${x} ${y} click --repeat 2 1`);await utils.wait(120)
                        const primary=await web.eval(`reader.view.renderer.getContents()[0].doc.getSelection().toString()`)
                        if(!primary)throw Error('primary selection empty')
                        console.log('CLIPBOARD_PRIMARY_BEFORE '+JSON.stringify(await readPrimary()))
                        command(`windowraise ${receiver} windowfocus ${receiver}`);await utils.wait(180)
                        console.log('CLIPBOARD_PRIMARY_FOCUSED '+JSON.stringify(await readPrimary()))
                        command(`mousemove --window ${receiver} 90 60 click 2`);await utils.wait(200)
                        command('key Return')
                        await utils.wait(200);expectedLines.push(primary);const [read,bytes]=GLib.file_get_contents(target)
                        const lines=new TextDecoder().decode(bytes).trimEnd().split('\n')
                        if(!read||JSON.stringify(lines)!==JSON.stringify(expectedLines))throw Error('middle-click paste mismatch '+JSON.stringify({lines,expectedLines}))
                        primaryCycles++
                    }
                }
                console.log('CLIPBOARD_STRESS_COMPLETE '+JSON.stringify({clipboardCycles,primaryCycles,expectedLines}))
            }finally{terminal.force_exit()}
        }catch(e){console.error('CLIPBOARD_STRESS_FAILED '+String(e)+' '+String(e.stack??''))}
        this.root.close()
