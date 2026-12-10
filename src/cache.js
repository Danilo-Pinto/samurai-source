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
const pending = new Map();
const MAX_ENTRIES = 500;

// Empty answers are cached only briefly: long enough that a made-up slug
// cannot force a fresh scrape on every request, short enough that a
// transient empty answer never looks like a permanent 404.
const NEGATIVE_TTL_MS = 45 * 1000;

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
    // Updating an existing key renews its position in the eviction queue
    // and must not evict an unrelated entry: the size does not grow.
    if (store.has(key)) {
        store.delete(key);
    } else {
        while (store.size >= MAX_ENTRIES) {
            // Drop the oldest entry (Map keeps insertion order).
            store.delete(store.keys().next().value);
        }
    }
    store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
}

function isEmpty(value) {
    return Array.isArray(value) ? value.length === 0 : !value;
}

async function remember(key, ttlMs, producer, negativeTtlMs = NEGATIVE_TTL_MS) {
    const cached = get(key);
    if (cached !== undefined) return cached;

    // Anti-stampede: concurrent requests for the same cold key share one
    // producer run instead of each scraping the origin site.
    const inFlight = pending.get(key);
    if (inFlight) return inFlight;

    const promise = (async () => {
        const value = await producer();
        set(key, value, isEmpty(value) ? negativeTtlMs : ttlMs);
        return value;
    })();
    pending.set(key, promise);
    try {
        return await promise;
    } finally {
        // On rejection nothing was cached, so the next request retries;
        // either way the in-flight slot is released.
        if (pending.get(key) === promise) pending.delete(key);
    }
}

function remove(key) {
    store.delete(key);
}

function clear() {
    store.clear();
    pending.clear();
}

module.exports = { get, set, remember, remove, clear };
