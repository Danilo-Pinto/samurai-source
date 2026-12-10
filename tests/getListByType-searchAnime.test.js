const test = require("node:test");
const assert = require("node:assert/strict");
const getListByType = require("../src/scraping/getListByType");
const searchAnime = require("../src/scraping/searchAnime");

const fixtureHtml = `
<div class="item">
  <div class="poster"><img src="https://example.com/img1.jpg"></div>
  <div class="data"><h3><a>Golden Time</a></h3></div>
</div>
`;

function stubFetch(html, capture) {
    const originalFetch = global.fetch;
    global.fetch = async (url) => {
        if (capture) capture.url = url;
        return { ok: true, status: 200, text: async () => html };
    };
    return () => { global.fetch = originalFetch; };
}

test("getListByType requests the genero URL for the given type", async () => {
    const capture = {};
    const restore = stubFetch(fixtureHtml, capture);
    try {
        const result = await getListByType("adventure");
        assert.equal(capture.url, "https://animesonlinecc.to/genero/adventure");
        assert.deepEqual(result, [{ url: "https://example.com/img1.jpg", name: "Golden Time" }]);
    } finally {
        restore();
    }
});

test("searchAnime requests the search URL for the given query", async () => {
    const capture = {};
    const restore = stubFetch(fixtureHtml, capture);
    try {
        const result = await searchAnime("golden+time");
        assert.equal(capture.url, "https://animesonlinecc.to/search/golden+time");
        assert.deepEqual(result, [{ url: "https://example.com/img1.jpg", name: "Golden Time" }]);
    } finally {
        restore();
    }
});
