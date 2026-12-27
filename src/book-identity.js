import { getURIStore, fileFromURI } from './library.js'
import { fingerprintFile } from './book-fingerprint.js'
import { hasBookRecordShape } from './utils.js'

const INVALID_RECORD = Symbol('invalid book record')
const readRecord = key => {
    const record = pkg.datafile(`${encodeURIComponent(key)}.json`)
    if (!record.query_exists(null)) return null
    // A corrupt or unreadable record is occupied, never silently replaced.
    try {
        const [success, bytes] = record.load_contents(null)
        if (success) {
            const record = JSON.parse(new TextDecoder().decode(bytes))
            if (hasBookRecordShape(record)) return record
        }
    } catch (e) { console.warn(e) }
    return INVALID_RECORD
}

// Serialize the check and in-process reservation, including before a view has
// saved its first relocation. No concurrent imports/readers may claim a key
// for different files. The app is a single GApplication instance per profile.
const reservations = new Map()
let queue = Promise.resolve()
const selectKey = async (identifier, file) => {
    const fingerprint = await fingerprintFile(file)
    const store = getURIStore()
    const known = key => {
        const record = readRecord(key)
        if (record === INVALID_RECORD) return undefined
        return reservations.get(key) ?? record?.sourceFingerprint
    }
    const isOccupied = key => reservations.has(key) || readRecord(key) !== null || store.getCached(key) != null
    const reserve = key => {
        reservations.set(key, fingerprint)
        return { key, fingerprint }
    }
    const collisionBase = `foliate:sha256:${fingerprint}`
    // Preserve the key assigned to a collision even if its primary sibling was
    // later removed. Guard against arbitrary publisher IDs in this namespace.
    let collisionKey = collisionBase
    for (let suffix = 2; isOccupied(collisionKey); suffix++) {
        if (known(collisionKey) === fingerprint) return reserve(collisionKey)
        collisionKey = `${collisionBase}:${suffix}`
    }
    if (known(identifier) === fingerprint || !isOccupied(identifier)) return reserve(identifier)
    if (!known(identifier) && readRecord(identifier) !== INVALID_RECORD) {
        // Pre-upgrade records have no fingerprint. Reuse an existing live file
        // association only when we can verify its current bytes. A missing URI
        // or missing book is not proof of identity; retain that legacy record.
        try {
            const previous = fileFromURI(store.getCached(identifier))
            // Legacy same-file reuse preserves reading positions on upgrade.
            if (previous?.is_native() && previous.query_exists(null)
                && (previous.equal(file) || await fingerprintFile(previous) === fingerprint))
                return reserve(identifier)
        } catch (e) { console.warn(e) }
    }
    return reserve(collisionKey)
}

export const resolveBookIdentity = (identifier, file) => {
    const result = queue.then(() => selectKey(identifier, file))
    queue = result.catch(() => {})
    return result
}
