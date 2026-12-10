const test = require("node:test");
const assert = require("node:assert/strict");
const cache = require("../src/cache");

test.beforeEach(() => cache.clear());

test("cache returns the stored value within the TTL", () => {
    cache.set("k", [1, 2, 3], 60_000);
    assert.deepEqual(cache.get("k"), [1, 2, 3]);
});

test("cache expires entries after the TTL", async () => {
    cache.set("k", "v", 20);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(cache.get("k"), undefined);
});

test("remember calls the producer once and then serves the cache", async () => {
    let calls = 0;
    const producer = async () => { calls += 1; return ["hit"]; };
    assert.deepEqual(await cache.remember("a", 60_000, producer), ["hit"]);
    assert.deepEqual(await cache.remember("a", 60_000, producer), ["hit"]);
    assert.equal(calls, 1);
});

test("remember caches empty results only for the short negative TTL", async () => {
    let calls = 0;
    const producer = async () => { calls += 1; return []; };
    await cache.remember("empty", 60_000, producer, 20);
    await cache.remember("empty", 60_000, producer, 20);
    assert.equal(calls, 1); // a made-up slug cannot force a scrape per request
    await new Promise((r) => setTimeout(r, 30));
    await cache.remember("empty", 60_000, producer, 20);
    assert.equal(calls, 2); // but the empty answer does not stick around
});

test("remember shares one producer run between concurrent requests", async () => {
    let calls = 0;
    const producer = async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return ["hit"];
    };
    const results = await Promise.all(
        Array.from({ length: 10 }, () => cache.remember("hot", 60_000, producer))
    );
    assert.equal(calls, 1);
    for (const result of results) assert.deepEqual(result, ["hit"]);
});

test("remember does not cache a producer failure", async () => {
    let calls = 0;
    const producer = async () => {
        calls += 1;
        if (calls === 1) throw new Error("origin down");
        return ["recovered"];
    };
    await assert.rejects(cache.remember("flaky", 60_000, producer));
    assert.deepEqual(await cache.remember("flaky", 60_000, producer), ["recovered"]);
    assert.equal(calls, 2);
});

test("updating an existing key at capacity evicts nobody and renews its place", () => {
    for (let i = 0; i < 500; i += 1) cache.set(`k${i}`, i, 60_000);
    cache.set("k0", "renewed", 60_000);
    assert.equal(cache.get("k1"), 1); // not evicted by the update
    cache.set("new", true, 60_000);
    assert.equal(cache.get("k1"), undefined); // now the oldest, evicted first
    assert.equal(cache.get("k0"), "renewed");
});
