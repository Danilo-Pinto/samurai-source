const test = require("node:test");
const assert = require("node:assert/strict");
const { episodeSlug } = require("../src/episodeSlug");

test("builds the origin slug from name and episode number", () => {
    assert.equal(episodeSlug("golden-time", 1), "golden-time-episodio-1");
    assert.equal(episodeSlug("psyren", 7), "psyren-episodio-7");
    assert.equal(episodeSlug("golden-time", 24), "golden-time-episodio-24");
});

test("accepts spaces, capitals and accents in the name", () => {
    assert.equal(episodeSlug("Golden Time", 1), "golden-time-episodio-1");
    assert.equal(episodeSlug("Darling in the Franxx", 1), "darling-in-the-franxx-episodio-1");
    assert.equal(episodeSlug("Ação Total", 3), "acao-total-episodio-3");
});

test("keeps numbers that are part of the anime name", () => {
    assert.equal(
        episodeSlug("boku no hero academia 4", 25),
        "boku-no-hero-academia-4-episodio-25"
    );
});

test("episode number is never zero-padded", () => {
    assert.equal(episodeSlug("golden-time", "01"), "golden-time-episodio-1");
    assert.equal(episodeSlug("golden-time", "007"), "golden-time-episodio-7");
});

test("rejects invalid name or episode", () => {
    assert.equal(episodeSlug("", 1), null);
    assert.equal(episodeSlug("golden-time", 0), null);
    assert.equal(episodeSlug("golden-time", -1), null);
    assert.equal(episodeSlug("golden-time", "abc"), null);
    assert.equal(episodeSlug("golden-time", 1.5), null);
});
