import Gio from 'gi://Gio'
import GLib from 'gi://GLib'

class SSIPConnection {
    #connection
    #inputStream
    #outputStream
    #onResponse
    #eventData = []
    constructor(onEvent) {
        this.onEvent = onEvent
    }
    spawn() {
        const flags = Gio.SubprocessFlags.NONE
        const launcher = new Gio.SubprocessLauncher({ flags })
        const cmd = GLib.getenv('SPEECHD_CMD') ?? 'speech-dispatcher'
        const proc = launcher.spawnv([cmd, '--spawn'])
        return new Promise(resolve => proc.wait_check_async(null, () => resolve()))
    }
    connect() {
        const path = GLib.getenv('SPEECHD_ADDRESS')?.split(':')?.[1]
            ?? GLib.build_filenamev([GLib.get_user_runtime_dir(),
                'speech-dispatcher/speechd.sock'])
        try {
            const address = Gio.UnixSocketAddress.new(path)
            this.#connection = new Gio.SocketClient().connect(address, null)
        } catch (e){
            throw new Error(`Error connecting to ${path}: ${e}`)
        }
        this.#outputStream = Gio.DataOutputStream.new(this.#connection.get_output_stream())
        this.#inputStream = Gio.DataInputStream.new(this.#connection.get_input_stream())
        this.#inputStream.newline_type = Gio.DataStreamNewlineType.TYPE_CR_LF
        this.#receive()
    }
    #receive() {
        this.#inputStream.read_line_async(0, null, (stream, res) => {
            let line
            try { [line] = stream.read_line_finish_utf8(res) }
            catch (e) { console.debug(e); return }
            if (line == null) return
            const code = line.slice(0, 3)
            const end = line.slice(3, 4) === ' '
            const text = line.slice(4).replace(/\r$/, '')
            if (code.startsWith('7')) this.#onEvent(code, end, text)
            else this.#onResponse(code, end, text)
            this.#receive()
        })
    }
    #onEvent(code, end, message) {
        if (!end) return this.#eventData.push(message)
        else {
            const [msgID,, mark] = this.#eventData
            this.onEvent?.(msgID, { code, message, mark })
            this.#eventData = []
        }
    }
    send(command) {
        return new Promise((resolve, reject) => {
            if (!this.#connection?.is_connected()) return reject(new Error('Speech Dispatcher disconnected'))
            this.#outputStream.put_string(command + '\r\n', null)
            const data = []
            this.#onResponse = (code, end, message) => {
                if (!end) return data.push(message)
                if (code.startsWith('2'))
                    resolve(Object.assign(data, { code, message }))
                else reject(new Error(code + ' ' + message))
            }
        })
    }
}

export class SSIPClient {
    #initialized
    #pending = Promise.resolve()
    #promises = new Map()
    #connection = new SSIPConnection((msgID, result) =>
        this.#promises.get(msgID)?.resolve?.(result))
    async init() {
        if (this.#initialized) return
        this.#initialized = true
        try {
            await this.#connection.spawn()
        } catch (e) {
            console.debug(e)
        }
        try {
            this.#connection.connect()
            const clientName = `${GLib.get_user_name()}:foliate:tts`
            await this.#connection.send('SET SELF CLIENT_NAME ' + clientName)
            await this.#connection.send('SET SELF SSML_MODE on')
            await this.#connection.send('SET SELF NOTIFICATION ALL on')
        } catch (e) {
            this.#initialized = false
            throw e
        }
    }
    #makePromise(msgID){
        return new Promise((resolve, reject) => this.#promises.set(msgID, {
            resolve: value => (resolve(value), this.#promises.delete(msgID)),
            reject: value => (reject(value), this.#promises.delete(msgID)),
        }))
    }
    #makeIter(msgID) {
        let promise = this.#makePromise(msgID)
        return {
            next: async () => {
                const data = await promise
                promise = this.#makePromise(msgID)
                return data
            },
            return: () => {
                promise = null
                this.#promises.delete(msgID)
            },
        }
    }
    #enqueue(operation) {
        const result = this.#pending.then(operation)
        this.#pending = result.catch(() => {})
        return result
    }
    send(command) {
        return this.#enqueue(async () => {
            await this.init()
            return this.#connection.send(command)
        })
    }
    async speak(str) {
        const msgID = await this.#enqueue(async () => {
            await this.init()
            // SPEAK and its message body are one protocol transaction.
            // A STOP/CANCEL must never interrupt the input body.
            await this.#connection.send('SPEAK')
            const text = str.replace(/\r\n\./g, '\r\n..') + '\r\n.'
            const [id] = await this.#connection.send(text)
            return id
        })
        const iter = this.#makeIter(msgID)
        let done = false
        const next = async () => {
            if (done) return { done }
            const value = await iter.next()
            const { code } = value
            if (code === '702' || code === '703') {
                iter.return()
                done = true
                return { value, done: false }
            }
            return { value, done }
        }
        return {
            next,
            [Symbol.asyncIterator]: () => ({
                next,
                return: () => { iter.return(); done = true; return { done: true } },
            }),
        }
    }
    pause() {
        return this.send('PAUSE self')
    }
    resume() {
        return this.send('RESUME self')
    }
    stop() {
        return this.#enqueue(async () => {
            // Do not start Speech Dispatcher just to stop unused narration.
            if (!this.#initialized) return
            try {
                await this.#connection.send('STOP self')
            } catch (e) { console.debug(e) } finally {
                try { await this.#connection.send('CANCEL self') }
                finally {
                    for (const { resolve } of this.#promises.values())
                        resolve({ code: '703', message: 'CANCEL' })
                    this.#promises.clear()
                }
            }
        })
    }
    setRate(rate) {
        return this.send(`SET self RATE ${rate}`)
    }
    setPitch(rate) {
        return this.send(`SET self PITCH ${rate}`)
    }
    setLanguage(lang) {
        if (typeof lang !== 'string' || !/^[a-zA-Z0-9]+(?:[-_][a-zA-Z0-9]+)*$/.test(lang))
            return Promise.reject(new Error('Invalid synthesis language'))
        return this.send(`SET SELF LANGUAGE ${lang.replaceAll('_', '-')}`)
    }
    setVoice(name) {
        if (typeof name !== 'string' || !name || /[\r\n]/.test(name))
            return Promise.reject(new Error('Invalid synthesis voice'))
        return this.send(`SET self SYNTHESIS_VOICE ${name}`)
    }
    async listOutputModules() {
        return Array.from(await this.send('LIST OUTPUT_MODULES'))
    }
    async getOutputModule() {
        return (await this.send('GET OUTPUT_MODULE'))[0]
    }
    setOutputModule(name) {
        if (typeof name !== 'string' || !name || /[\r\n\s]/.test(name))
            return Promise.reject(new Error('Invalid speech output module'))
        return this.send(`SET SELF OUTPUT_MODULE ${name}`)
    }
    async listSynthesisVoices() {
        const data = await this.send('LIST SYNTHESIS_VOICES')
        return data.map(row => {
            const [name, lang, variant] = row.split('\t')
            return { name, lang, variant }
        })
    }
}
