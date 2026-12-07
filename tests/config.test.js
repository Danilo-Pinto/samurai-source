const test = require("node:test");
const assert = require("node:assert/strict");
const config = require("../src/config/config");

test("config exposes the four source URLs", () => {
    assert.deepEqual(Object.keys(config).sort(), ["anime", "animeTypes", "episodio", "search"]);
});

test("every config URL is an https address on animesonlinecc.to", () => {
    for (const [key, url] of Object.entries(config)) {
        assert.equal(typeof url, "string", `${key} should be a string`);
        assert.ok(url.startsWith("https://animesonlinecc.to/"), `${key} should point to animesonlinecc.to, got ${url}`);
    }
});
