// Optional user-installed local voice providers. The app does not download,
// execute or enable a provider without an explicit user-local configuration.
import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
import { SSIPClient } from './speech.js'

const readJSON = path => {
    const [ok, bytes] = Gio.File.new_for_path(path).load_contents(null)
    if (!ok) throw Error('Cannot read local voice registry')
    return JSON.parse(new TextDecoder().decode(bytes))
}
const safeString = x => typeof x === 'string' && x.length && !/[\r\n\0]/.test(x)
const loadRegistry = () => {
    try {
        const config = readJSON(pkg.configpath('neural-voices.json'))
        if (config.enabled !== true) return new Map()
        for (const key of ['python', 'worker', 'registry']) {
            if (!safeString(config[key]) || !GLib.path_is_absolute(config[key])
                || !Gio.File.new_for_path(config[key]).query_exists(null)) return new Map()
        }
        if (!safeString(config.server) || !config.server.startsWith('unix:') || !safeString(config.sink)) return new Map()
        const registry = readJSON(config.registry)
        if (registry.schema !== 1 || !Array.isArray(registry.providers)) return new Map()
        const providers = new Map()
        for (const p of registry.providers) {
            if (!safeString(p.id) || !/^[\w.-]{1,80}$/.test(p.id) || !safeString(p.engine)
                || !safeString(p.label) || !safeString(p.language) || p.exactWordMarks !== false
                || typeof p.rate !== 'boolean' || typeof p.pitch !== 'boolean') continue
            const name = 'local-neural:' + p.id
            if (p.threads != null && (!Number.isInteger(p.threads) || p.threads < 1 || p.threads > 4)) continue
            if (providers.has(name)) continue
            providers.set(name, { ...p, config })
        }
        return providers
    } catch { return new Map() }
}

class Events {
    #items = []
    #resolve
    #closed = false
    push(code, terminal = false) {
        if (this.#closed) return
        const value = { value: { code }, done: false }
        if (this.#resolve) { const resolve = this.#resolve; this.#resolve = null; resolve(value) }
        else this.#items.push(value)
        if (terminal) this.#closed = true
    }
    next() {
        if (this.#items.length) return Promise.resolve(this.#items.shift())
        if (this.#closed) return Promise.resolve({ done: true })
        return new Promise(resolve => this.#resolve = resolve)
    }
    return() {
        this.#closed = true; this.#items.length = 0
        this.#resolve?.({ done: true }); this.#resolve = null
        return Promise.resolve({ done: true })
    }
    [Symbol.asyncIterator]() { return this }
}

const timeout = (promise, ms, message) => new Promise((resolve, reject) => {
    let pending = true
    const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        pending = false; reject(Error(message)); return GLib.SOURCE_REMOVE
    })
    const settle = (f, value) => {
        if (!pending) return
        pending = false; GLib.Source.remove(id); f(value)
    }
    promise.then(value => settle(resolve, value), e => settle(reject, e))
})

// One resident neural model per Foliate process; switching to another local
// provider tears the old worker down before the new worker is loaded.
let resident = null
let residency = Promise.resolve()
const acquire = client => {
    const operation = residency.then(async () => {
        if (resident && resident !== client) await resident.close()
        resident = client
    })
    residency = operation.catch(() => {})
    return operation
}

class LocalVoice {
    #proc = null
    #ready = null
    #readyResolve = null
    #readyReject = null
    #stopResolve = null
    #stopping = null
    #events = new Map()
    #epoch = 0
    #serial = 0
    #idle = 0
    #writes = Promise.resolve()
    #alive = false
    #rate = 0
    #pauseSupported = false
    #controlAck = null
    constructor(provider) { this.provider = provider }
    setRate(value) { this.#rate = this.provider.rate ? value : 0 }
    #clearIdle() { if (this.#idle) { GLib.Source.remove(this.#idle); this.#idle = 0 } }
    #idleEviction() {
        this.#clearIdle()
        if (!this.#alive || this.#events.size) return
        this.#idle = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, 180, () => {
            this.#idle = 0; this.close().catch(() => {}); return GLib.SOURCE_REMOVE
        })
    }
    #fail(proc) {
        if (this.#proc !== proc) return
        this.#clearIdle(); this.#alive = false; this.#proc = null; this.#ready = null
        this.#readyReject?.(Error('Local neural voice unavailable')); this.#readyResolve = this.#readyReject = null
        this.#stopResolve?.(); this.#stopResolve = null
        this.#controlAck?.resolve(false); this.#controlAck = null; this.#pauseSupported = false
        for (const iter of this.#events.values()) iter.push('703', true)
        this.#events.clear()
    }
    #receive(stream, proc) {
        stream.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => {
            if (this.#proc !== proc) return
            let line
            try { [line] = s.read_line_finish_utf8(r) } catch { this.#fail(proc); return }
            if (line == null) { this.#fail(proc); return }
            try {
                const e = JSON.parse(line)
                const iter = this.#events.get(e.id)
                if (e.event === 'READY') {
                    this.#pauseSupported = e.pause === true
                    this.#readyResolve?.(); this.#readyResolve = this.#readyReject = null
                } else if (e.event === 'BEGIN') iter?.push('701')
                else if (['END', 'CANCEL', 'ERROR'].includes(e.event) && iter) {
                    iter.push(e.event === 'END' ? '702' : '703', true); this.#events.delete(e.id); this.#idleEviction()
                } else if (this.#controlAck && e.event === this.#controlAck.event
                    && e.id === this.#controlAck.id) {
                    this.#controlAck.resolve(e.ok === true); this.#controlAck = null
                } else if (e.event === 'STOPPED') { this.#stopResolve?.(); this.#stopResolve = null }
                else if (e.event === 'LOAD_ERROR' || e.event === 'INVALID_REQUEST') {
                    // Fail closed rather than leaving any utterance waiting indefinitely.
                    proc.force_exit(); this.#fail(proc); return
                }
            } catch { proc.force_exit(); this.#fail(proc); return }
            this.#receive(stream, proc)
        })
    }
    async #ensure() {
        if (this.#ready) return this.#ready
        const { config, id } = this.provider
        const launcher = new Gio.SubprocessLauncher({ flags: Gio.SubprocessFlags.STDIN_PIPE
            | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE })
        const proc = launcher.spawnv([config.python, config.worker, '--registry', config.registry,
            '--provider', id, '--server', config.server, '--sink', config.sink, '--threads', String(this.provider.threads ?? 2),
            ...(config.allowUserAudio === true ? ['--allow-user-audio'] : [])])
        this.#proc = proc; this.#alive = true
        this.#ready = timeout(new Promise((resolve, reject) => {
            this.#readyResolve = resolve; this.#readyReject = reject
        }), 45000, 'Local neural voice startup timed out').catch(e => {
            if (this.#proc === proc) { proc.force_exit(); this.#fail(proc) }
            throw e
        })
        const stream = Gio.DataInputStream.new(proc.get_stdout_pipe())
        this.#receive(stream, proc)
        proc.wait_async(null, (p, r) => { try { p.wait_finish(r) } catch {} this.#fail(proc) })
        return this.#ready
    }
    #send(value) {
        const proc = this.#proc
        const data = new TextEncoder().encode(JSON.stringify(value) + '\n')
        const operation = this.#writes.then(() => new Promise((resolve, reject) => {
            if (!proc || this.#proc !== proc) { reject(Error('Local neural voice disconnected')); return }
            const stream = proc.get_stdin_pipe()
            stream.write_all_async(data, GLib.PRIORITY_DEFAULT, null, (s, r) => {
                try { s.write_all_finish(r); resolve() } catch (e) { reject(e) }
            })
        }))
        this.#writes = operation.catch(() => {})
        return operation
    }
    async speak(ssml, lookahead) {
        const epoch = this.#epoch
        const id = 'utterance-' + ++this.#serial
        this.#clearIdle()
        await acquire(this)
        const iter = new Events()
        if (epoch !== this.#epoch) { iter.push('703', true); return iter }
        await this.#ensure()
        if (epoch !== this.#epoch) { iter.push('703', true); return iter }
        this.#events.set(id, iter)
        try { await this.#send({ op: 'speak', id, ssml, rate: this.#rate, pitch: 0,
            ...(typeof lookahead === 'string' && lookahead.length <= 262144 ? { lookaheadSSML: lookahead } : {}) }) }
        catch (e) { this.#events.delete(id); iter.push('703', true); throw e }
        return iter
    }
    async controlPlayback(paused) {
        const id = this.#events.keys().next().value
        if (!this.#pauseSupported || !id || this.#stopping || this.#controlAck) return false
        const event = paused ? 'PAUSED' : 'RESUMED'
        let pending
        const ack = new Promise(resolve => {
            pending = { id, event, resolve }
            this.#controlAck = pending
        })
        try {
            await this.#send({ op: paused ? 'pause' : 'resume', id })
            return await timeout(ack, 3000, 'Local neural voice pause control timed out')
        } catch { return false }
        finally { if (this.#controlAck === pending) this.#controlAck = null }
    }
    stop(preserveLookahead = false) {
        ++this.#epoch; this.#clearIdle()
        this.#controlAck?.resolve(false); this.#controlAck = null
        // A completed automatic boundary retains exactly the prepared next
        // sentence. Do not coalesce it with a concurrent explicit Stop.
        if (preserveLookahead && !this.#events.size && !this.#readyResolve && !this.#stopping) {
            this.#idleEviction(); return Promise.resolve()
        }
        if (this.#stopping) return this.#stopping
        const stopping = this.#stopWorker(preserveLookahead).finally(() => { if (this.#stopping === stopping) this.#stopping = null })
        this.#stopping = stopping
        return stopping
    }
    async #stopWorker(preserveLookahead) {
        const proc = this.#proc
        if (!proc) return
        if (this.#readyResolve) {
            // Cancel during model loading without letting an old utterance enter playback.
            proc.force_exit(); this.#fail(proc); return
        }
        if (!this.#events.size && preserveLookahead) { this.#idleEviction(); return }
        try {
            const ack = new Promise(resolve => this.#stopResolve = resolve)
            await this.#send({ op: 'stop' })
            await timeout(ack, 1000, 'Local neural voice stop timed out')
        } catch { if (this.#proc === proc) { proc.force_exit(); this.#fail(proc) } }
        finally {
            for (const iter of this.#events.values()) iter.push('703', true)
            this.#events.clear(); this.#idleEviction()
        }
    }
    async close() {
        await this.stop(); this.#clearIdle()
        const proc = this.#proc
        if (proc) {
            try { await this.#send({ op: 'shutdown' }) } catch {}
            // Python worker normally drains and exits; make close bounded.
            if (this.#proc === proc) { proc.force_exit(); this.#fail(proc) }
        }
        if (resident === this) resident = null
    }
}

export class SpeechClient {
    #system = new SSIPClient()
    #providers = loadRegistry()
    #local = null
    #module = null
    #rate = 0
    #pitch = 0
    #systemAvailable = true
    async listOutputModules() {
        let modules
        try { modules = await this.#system.listOutputModules(); this.#systemAvailable = true }
        catch (e) { if (!this.#providers.size) throw e; modules = []; this.#systemAvailable = false }
        return [...modules, ...this.#providers.keys()]
    }
    async getOutputModule() {
        if (this.#local) return this.#module
        try { return await this.#system.getOutputModule() }
        catch (e) { if (!this.#providers.size) throw e; return '' }
    }
    moduleLabel(name) { const p = this.#providers.get(name); return p ? `${p.engine} · ${p.label}` : name }
    get isLocal() { return !!this.#local }
    get supportsLookahead() { return this.#local?.provider.engine === 'kokoro' }
    capabilities() { return this.#local ? { rate: this.#local.provider.rate, pitch: false } : { rate: true, pitch: true } }
    async setOutputModule(name) {
        const p = this.#providers.get(name)
        const wasLocal = !!this.#local
        if (this.#local) await this.#local.close()
        else if (p) await this.#system.stop()
        this.#local = p ? new LocalVoice(p) : null; this.#module = this.#local ? name : null
        if (this.#local) this.#local.setRate(this.#rate)
        else {
            await this.#system.setOutputModule(name)
            if (wasLocal) { await this.#system.setRate(this.#rate); await this.#system.setPitch(this.#pitch) }
        }
    }
    async listSynthesisVoices() {
        if (this.#local) { const p = this.#local.provider; return [{ name: p.label, lang: p.language, variant: '' }] }
        try { return await this.#system.listSynthesisVoices() }
        catch (e) { if (!this.#providers.size) throw e; return [] }
    }
    setRate(rate) { this.#rate = rate; return this.#local ? Promise.resolve(this.#local.setRate(rate)) : this.#systemAvailable ? this.#system.setRate(rate) : Promise.resolve() }
    setPitch(pitch) { this.#pitch = pitch; return this.#local || !this.#systemAvailable ? Promise.resolve() : this.#system.setPitch(pitch) }
    setLanguage(lang) {
        if (!this.#local) return this.#system.setLanguage(lang)
        return lang === this.#local.provider.language ? Promise.resolve() : Promise.reject(Error('Unsupported local voice language'))
    }
    setVoice(name) {
        if (!this.#local) return this.#system.setVoice(name)
        return name === this.#local.provider.label ? Promise.resolve() : Promise.reject(Error('Unknown local voice'))
    }
    speak(ssml, lookahead) { return this.#local ? this.#local.speak(ssml, lookahead) : this.#system.speak(ssml) }
    pauseRetained() { return this.#local?.controlPlayback(true) ?? Promise.resolve(false) }
    resumeRetained() { return this.#local?.controlPlayback(false) ?? Promise.resolve(false) }
    stop(preserveLookahead = false) { return this.#local ? this.#local.stop(preserveLookahead) : this.#system.stop() }
    close() { return this.#local ? this.#local.close() : this.#system.stop() }
}
