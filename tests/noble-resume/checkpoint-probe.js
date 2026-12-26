        const navbar = this._navbar
        const tts = navbar.tts_box
        const disk = () => utils.readJSONFile(Gio.File.new_for_path(this.#data.storage.path)).narrationPosition
        await utils.wait(900)
        navbar._tts_quick_play.emit('clicked')
        await utils.wait(5900)
        const position = this.#data.narrationPosition
        if (tts.state !== 'playing' || position?.precision !== 'mark' || disk()?.cfi !== position.cfi || disk()?.precision !== 'mark')
            throw Error('mark was not checkpointed while still speaking: '+JSON.stringify([position,disk()]))
        console.log('CHECKPOINT_ACTIVE '+JSON.stringify(disk()))
        await this._view.nextSection()
        await utils.wait(500)
        navbar._tts_quick_play.emit('clicked')
        await utils.wait(700)
        if (tts.state !== 'playing' || this.#data.narrationPosition?.precision !== 'mark') throw Error('second mark not received')
        await this._view.nextSection()
        await utils.wait(5600)
        if (tts.state !== 'stopped' || this.#data.narrationPosition !== null || disk() !== null)
            throw Error('cancelled checkpoint resurrected old anchor: '+JSON.stringify(disk()))
        console.log('CHECKPOINT_CANCELLED null')
        this.root.close()
