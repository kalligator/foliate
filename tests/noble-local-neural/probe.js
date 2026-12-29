        const tts = this._navbar.tts_box
        const provider = GLib.getenv('NEURAL_TEST_PROVIDER'), stage = GLib.getenv('NEURAL_TEST_STAGE')
        const label = provider === 'kokoro-heart' ? 'kokoro · Heart' : 'pocket · Eleni'
        const voice = provider === 'kokoro-heart' ? 'Heart (en-US)' : 'Eleni (el-GR)'
        const waitFor = async (condition, ms = 30000) => {
            for (let i=0;i<ms/100;i++){if(await condition())return true;await utils.wait(100)}return false
        }
        const sinkActive = () => {
            const p=Gio.Subprocess.new(['/usr/bin/pactl','list','short','sink-inputs'],Gio.SubprocessFlags.STDOUT_PIPE|Gio.SubprocessFlags.STDERR_SILENCE)
            const [,text]=p.communicate_utf8(null,null);return text.trim().length>0
        }
        const streams = () => {
            const p=Gio.Subprocess.new(['/usr/bin/pactl','-f','json','list','sink-inputs'],Gio.SubprocessFlags.STDOUT_PIPE|Gio.SubprocessFlags.STDERR_SILENCE)
            const [,text]=p.communicate_utf8(null,null)
            return JSON.parse(text)
        }
        const assertStreamGain = () => {
            const requested = GLib.getenv('NEURAL_TEST_GAIN_PERCENT')
            if (requested == null) return
            const p=Gio.Subprocess.new(['/usr/bin/pactl','-f','json','list','sink-inputs'],Gio.SubprocessFlags.STDOUT_PIPE|Gio.SubprocessFlags.STDERR_SILENCE)
            const [,text]=p.communicate_utf8(null,null), streams=JSON.parse(text)
            const values=streams.flatMap(stream=>Object.values(stream.volume).map(channel=>channel.value))
            if(streams.length!==1||!values.length||values.some(v=>v!==Math.round(65536*Number(requested)/100)))throw Error('Incorrect private stream gain '+JSON.stringify(values))
            console.log('NEURAL_UI_GAIN_PASS '+requested+'% '+values.join(','))
        }
        const current = () => this.#data.narrationPosition
        await utils.wait(950)
        await tts.loadVoices()
        const model=tts._tts_module_dropdown.model
        const index=Array.from({length:model.get_n_items()},(_,i)=>i).find(i=>model.get_string(i)===label)
        if(index==null||model.get_n_items()!==4)throw Error('local provider registry missing')
        const saved=current()
        if(stage==='initial')tts._tts_module_dropdown.selected=index
        if(!await waitFor(()=>tts._tts_voice_dropdown.model?.get_n_items()===1&&tts._tts_voice_dropdown.model.get_string(0)===voice,5000))throw Error('local voice choices missing')
        tts._tts_voice_dropdown.selected=0
        await utils.wait(400)
        if(tts._tts_pitch_scale.sensitive||tts._tts_rate_scale.sensitive!==(provider==='kokoro-heart'))throw Error('incorrect capabilities')
        console.log('NEURAL_UI_CAPABILITIES '+JSON.stringify({provider,rate:tts._tts_rate_scale.sensitive,pitch:tts._tts_pitch_scale.sensitive}))
        if(tts.state!=='stopped'||sinkActive())throw Error('selection auto-started playback')
        if(stage==='reopen'&&(!saved||saved.precision==='mark'))throw Error('persisted fallback position missing')
        if(stage==='initial'){
            this._navbar._tts_quick_play.emit('clicked');await utils.wait(180)
            this._navbar._tts_quick_stop.emit('clicked');await utils.wait(500)
            if(tts.state!=='stopped'||sinkActive())throw Error('cold-start cancel leaked playback')
            console.log('NEURAL_UI_COLD_CANCEL_OK')
        }
        this._navbar._tts_quick_play.emit('clicked')
        if(!await waitFor(()=>tts.state==='playing'&&sinkActive()&&current()&&current().precision!=='mark',45000))throw Error('local native narration did not start or mark position')
        assertStreamGain()
        const initial=current();console.log('NEURAL_UI_STARTED '+JSON.stringify({provider,stage,precision:initial.precision,cfi:initial.cfi,index:initial.index}))
        if(stage==='reopen'&&saved.cfi!==initial.cfi)throw Error('fallback restart did not resume same utterance')
        const toggle = async () => {
            if(stage==='initial'){
                utils.settings('narration').set_boolean('space-playback',true)
                this._view.webView.grab_focus()
                const [ok,,,status]=GLib.spawn_sync(null,['xdotool','key','space'],null,GLib.SpawnFlags.SEARCH_PATH,null)
                if(!ok||status!==0)throw Error('real Space key failed')
            }else this._navbar._tts_quick_play.emit('clicked')
        }
        await utils.wait(700)
        const streamId=streams()[0]?.index
        if(streamId==null)throw Error('missing active stream')
        await toggle()
        if(!await waitFor(()=>tts.state==='paused'&&streams().some(s=>s.index===streamId&&s.corked),4000))throw Error('pause did not retain and cork actual sink')
        await utils.wait(1600)
        if(!streams().some(s=>s.index===streamId&&s.corked))throw Error('paused stream was discarded')
        console.log('NEURAL_UI_PAUSE_OK retained stream '+streamId)
        await toggle()
        if(!await waitFor(()=>tts.state==='playing'&&streams().some(s=>s.index===streamId&&!s.corked),4000))throw Error('resume did not uncork same stream')
        console.log('NEURAL_UI_RESUME_SAME_STREAM '+streamId)
        assertStreamGain()
        await utils.wait(500)
        this._navbar._tts_quick_stop.emit('clicked')
        if(!await waitFor(()=>tts.state==='stopped'&&!sinkActive(),4000))throw Error('stop did not stop actual sink')
        console.log('NEURAL_UI_STOP_OK')
        if(stage==='initial'){
            this._navbar._tts_quick_play.emit('clicked')
            if(!await waitFor(()=>tts.state==='playing'&&sinkActive(),30000))throw Error('local provider start before switch failed')
            await utils.wait(600)
            this._navbar._tts_quick_play.emit('clicked')
            if(!await waitFor(()=>tts.state==='paused'&&streams().some(s=>s.corked),4000))throw Error('pause before change failed')
            tts._tts_module_dropdown.selected=0
            if(!await waitFor(()=>tts.state==='paused'&&!sinkActive()&&tts._tts_pitch_scale.sensitive&&tts._tts_rate_scale.sensitive,5000))throw Error('system switch failed to pause and unload local')
            tts._tts_module_dropdown.selected=index
            if(!await waitFor(()=>tts._tts_voice_dropdown.model?.get_string(0)===voice,5000))throw Error('local provider failed to reselect')
            if(sinkActive()||tts.state==='playing')throw Error('provider switch auto-started')
            tts.stop();console.log('NEURAL_UI_SWITCH_OK')
            tts.forward();await utils.wait(400)
            if(tts.state==='playing')throw Error('stopped forward started audio')
            this._navbar._tts_quick_play.emit('clicked')
            if(!await waitFor(()=>tts.state==='playing'&&sinkActive(),30000))throw Error('after-skip speech failed')
            await utils.wait(500)
            await this._view.next()
            if(!await waitFor(()=>tts.state==='stopped'&&!sinkActive(),4000))throw Error('page turn did not stop native neural audio')
            console.log('NEURAL_UI_SKIP_NAV_OK')
            // Playback after manual page turn establishes the true fallback position for reopening.
            this._navbar._tts_quick_play.emit('clicked')
            if(!await waitFor(()=>tts.state==='playing'&&sinkActive()&&current()&&current().precision!=='mark',30000))throw Error('post-navigation narration failed')
            await utils.wait(500)
        }
        if(stage==='reopen'){
            // Start again and close while the real stream is corked.
            this._navbar._tts_quick_play.emit('clicked')
            if(!await waitFor(()=>tts.state==='playing'&&sinkActive(),30000))throw Error('close-while-paused start failed')
            await utils.wait(500)
            this._navbar._tts_quick_play.emit('clicked')
            if(!await waitFor(()=>tts.state==='paused'&&streams().some(s=>s.corked),4000))throw Error('close-while-paused did not cork')
            console.log('NEURAL_UI_CLOSE_WHILE_PAUSED')
        }
        const position=current();if(!position||position.precision==='mark')throw Error('fallback position did not persist')
        console.log('NEURAL_UI_COMPLETE '+JSON.stringify({provider,stage,precision:position.precision,cfi:position.cfi,index:position.index}))
        Gio.Application.get_default().quit()
