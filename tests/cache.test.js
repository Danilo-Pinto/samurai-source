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

test("remember does not cache empty results", async () => {
    let calls = 0;
    const producer = async () => { calls += 1; return []; };
    await cache.remember("empty", 60_000, producer);
    await cache.remember("empty", 60_000, producer);
    assert.equal(calls, 2);
});
