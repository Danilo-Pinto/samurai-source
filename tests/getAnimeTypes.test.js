const test = require("node:test");
const assert = require("node:assert/strict");
const getAnimeTypes = require("../src/scraping/getAnimeTypes");

test("getAnimeTypes returns the trimmed text of every paragraph", async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => ({
        ok: true, status: 200, text: async () => "<p> Action </p><p>Comedy</p><p>  Adventure  </p>",
    });
    try {
        assert.deepEqual(await getAnimeTypes(), ["Action", "Comedy", "Adventure"]);
    } finally {
        global.fetch = originalFetch;
    }
});

test("getAnimeTypes returns an empty list when the page has no paragraphs", async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => ({ ok: true, status: 200, text: async () => "<html><body></body></html>" });
    try {
        assert.deepEqual(await getAnimeTypes(), []);
    } finally {
        global.fetch = originalFetch;
    }
});

test("getAnimeTypes drops empty paragraphs", async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => ({
        ok: true,
        status: 200,
        text: async () => "<p></p><p>Action</p><p>   </p><p>Comedy</p>",
    });
    try {
        assert.deepEqual(await getAnimeTypes(), ["Action", "Comedy"]);
    } finally {
        global.fetch = originalFetch;
    }
});
