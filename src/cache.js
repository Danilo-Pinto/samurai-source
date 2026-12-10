// Tiny in-memory TTL cache for API responses.
//
// Every request used to re-scrape the origin site. With many visitors
// asking for the same episode, the origin site blocks the server IP
// quickly. Caching JSON responses for a few minutes (and signed video
// links for up to an hour, before they expire) avoids that.
//
// Demo-scale on purpose: no dependencies, nothing persisted. On a
// multi-instance host each instance keeps its own cache, which is fine.

const store = new Map();
const MAX_ENTRIES = 500;

function get(key) {
    const entry = store.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
        store.delete(key);
        return undefined;
    }
    return entry.value;
}

function set(key, value, ttlMs) {
    if (store.size >= MAX_ENTRIES) {
        // Drop the oldest entry (Map keeps insertion order).
        store.delete(store.keys().next().value);
    }
    store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
}

async function remember(key, ttlMs, producer) {
    const cached = get(key);
    if (cached !== undefined) return cached;
    const value = await producer();
    // Only cache successful, non-empty results: a transient empty answer
    // must not stick around and look like a permanent 404.
    if (Array.isArray(value) ? value[0] : value) {
        set(key, value, ttlMs);
    }
    return value;
}

function remove(key) {
    store.delete(key);
}

function clear() {
    store.clear();
}

module.exports = { get, set, remember, remove, clear };
