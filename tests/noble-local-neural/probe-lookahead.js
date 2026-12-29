        const tts = this._navbar.tts_box
        const stage = GLib.getenv('NEURAL_TEST_STAGE')
        const waitFor = async (condition, ms = 45000) => {
            for (let i=0;i<ms/50;i++){if(await condition())return true;await utils.wait(50)}return false
        }
        const sinkActive=()=>{const p=Gio.Subprocess.new(['/usr/bin/pactl','list','short','sink-inputs'],Gio.SubprocessFlags.STDOUT_PIPE|Gio.SubprocessFlags.STDERR_SILENCE); const [,t]=p.communicate_utf8(null,null);return !!t.trim()}
        const assertStreamGain = () => {
            const requested = GLib.getenv('NEURAL_TEST_GAIN_PERCENT')
            if (requested == null) return
            const p=Gio.Subprocess.new(['/usr/bin/pactl','-f','json','list','sink-inputs'],Gio.SubprocessFlags.STDOUT_PIPE|Gio.SubprocessFlags.STDERR_SILENCE)
            const [,text]=p.communicate_utf8(null,null), streams=JSON.parse(text)
            const values=streams.flatMap(stream=>Object.values(stream.volume).map(channel=>channel.value))
            if(streams.length!==1||!values.length||values.some(v=>v!==Math.round(65536*Number(requested)/100)))throw Error('Incorrect private stream gain '+JSON.stringify(values))
            console.log('NEURAL_UI_GAIN_PASS '+requested+'% '+values.join(','))
        }
        const current=()=>this.#data.narrationPosition
        await utils.wait(950); await tts.loadVoices()
        const model=tts._tts_module_dropdown.model
        const index=Array.from({length:model.get_n_items()},(_,i)=>i).find(i=>model.get_string(i)==='kokoro · Heart')
        if(index==null)throw Error('missing Heart')
        if(stage==='initial')tts._tts_module_dropdown.selected=index
        if(!await waitFor(()=>tts._tts_voice_dropdown.model?.get_n_items()===1&&tts._tts_voice_dropdown.model.get_string(0)==='Heart (en-US)',5000))throw Error('missing voice')
        tts._tts_voice_dropdown.selected=0
        await utils.wait(300)
        const saved=current()
        tts.start()
        if(!await waitFor(()=>tts.state==='playing'&&sinkActive()&&current()))throw Error('first audio missing')
        assertStreamGain()
        const first=current()
        if(stage==='reopen'&&saved?.cfi!==first.cfi)throw Error('resume changed CFI')
        if(stage==='initial') {
            const a=await this._view.ttsPeekNext(),b=await this._view.ttsPeekNext()
            if(!a||a!==b||current().cfi!==first.cfi)throw Error('peek mutated current marker')
            if(!await waitFor(()=>tts.state==='playing'&&current()?.cfi!==first.cfi&&sinkActive(),25000))throw Error('automatic next narration missing')
            const next=current(); console.log('NEURAL_UI_LOOKAHEAD_ADVANCE '+JSON.stringify({first:first.cfi,next:next.cfi,precision:next.precision}))
            await utils.wait(200)
        }
        tts.stop();if(!await waitFor(()=>!sinkActive()&&tts.state==='stopped',3000))throw Error('stop leaked sound')
        const position=current();if(!position||position.precision==='mark')throw Error('fallback position did not persist')
        console.log('NEURAL_UI_COMPLETE '+JSON.stringify({stage,precision:position.precision,cfi:position.cfi,index:position.index}))
        Gio.Application.get_default().quit()
