        const navbar = this._navbar
        const tts = navbar.tts_box
        const stage = GLib.getenv('PARAGRAPH_TEST_STAGE')
        const assert = (ok,msg) => { if(!ok) throw Error(msg) }
        const read = () => this.#data.narrationPosition
        const next = navbar._tts_quick_next
        const prev = navbar._tts_quick_prev
        const play = navbar._tts_quick_play
        const stop = navbar._tts_quick_stop
        const check = (label,state,index,precision) => {
            const position=read()
            console.log('PARAGRAPH_STATE '+JSON.stringify({label,state:tts.state,position}))
            assert(tts.state===state, label+' unexpected state '+tts.state)
            assert(position?.index===index,label+' unexpected section')
            if(precision) assert(position.precision===precision,label+' unexpected precision')
            return position
        }
        // Verify actual controls are shown only for TTS and in sibling order.
        assert(next.visible && prev.visible,'quick buttons absent')
        assert(prev.get_next_sibling()===play && play.get_next_sibling()===next,'quick buttons not around play')
        navbar.setTTSType('media-overlay')
        assert(!next.visible&&!prev.visible,'paragraph controls exposed in media-overlay mode')
        navbar.setTTSType('tts')
        if(stage==='initial') {
            next.emit('clicked'); await utils.wait(900)
            const bravo=check('fresh-silent-next','paused',0,'paragraph')
            prev.emit('clicked'); await utils.wait(350)
            const alpha=check('first-paragraph','paused',0,'paragraph')
            prev.emit('clicked');await utils.wait(350)
            assert(alpha.cfi===check('book-start-boundary','paused',0,'paragraph').cfi,'start boundary moved')
            next.emit('clicked');await utils.wait(350)
            assert(bravo.cfi===check('back-to-bravo','paused',0,'paragraph').cfi,'return to second paragraph failed')
            play.emit('clicked'); await utils.wait(900)
            check('play-bravo','playing',0)
            prev.emit('clicked'); await utils.wait(900)
            check('playing-prev','playing',0)
            next.emit('clicked'); await utils.wait(900)
            check('playing-next','playing',0)
            play.emit('clicked'); await utils.wait(300)
            next.emit('clicked'); await utils.wait(600)
            const charlie=check('paused-next','paused',0,'paragraph')
            assert(bravo.cfi !== charlie.cfi,'paused skip did not change CFI')
            next.emit('clicked'); await utils.wait(900)
            const delta=check('paused-cross-empty-section','paused',2,'paragraph')
            prev.emit('clicked');next.emit('clicked');await utils.wait(1000)
            const back=check('rapid-alternation','paused',2,'paragraph')
            assert(delta.cfi===back.cfi,'rapid alternating skip did not restore target')
            stop.emit('clicked');await utils.wait(350)
            check('stop-saved','stopped',2,'paragraph')
            this.root.close()
        } else {
            check('reopen-saved','stopped',2,'paragraph')
            play.emit('clicked');await utils.wait(1000)
            check('reopen-delta','playing',2)
            play.emit('clicked');await utils.wait(350)
            next.emit('clicked');await utils.wait(400)
            next.emit('clicked');await utils.wait(400)
            const last=check('final-paragraph','paused',2,'paragraph')
            next.emit('clicked');await utils.wait(450)
            assert(last.cfi===check('book-end-boundary','paused',2,'paragraph').cfi,'end boundary moved')
            stop.emit('clicked');await utils.wait(350)
            this.root.close()
        }
