const test = require("node:test");
const assert = require("node:assert/strict");
const getAnime = require("../src/scraping/getAnime");

const fixtureHtml = `
<ul class="episodios">
  <li><img src="https://example.com/ep1.jpg">Ep - 1 Episode 1 Oct. 04, 2013</li>
  <li><img src="https://example.com/ep2.jpg">Ep - 2 Episode 2 Oct. 11, 2013</li>
</ul>
`;

test("getAnime parses episode image and title from the episode list", async () => {
    const originalFetch = global.fetch;
    const capture = {};
    global.fetch = async (url) => {
        capture.url = url;
        return { text: async () => fixtureHtml };
    };
    try {
        const result = await getAnime("golden-time");
        assert.equal(capture.url, "https://animesonlinecc.to/anime/golden-time");
        assert.deepEqual(result, [
            { image: "https://example.com/ep1.jpg", episodio: "Ep - 1 Episode 1 Oct. 04, 2013" },
            { image: "https://example.com/ep2.jpg", episodio: "Ep - 2 Episode 2 Oct. 11, 2013" },
        ]);
    } finally {
        global.fetch = originalFetch;
    }
});

test("getAnime returns an empty list when the anime has no episodes", async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => ({ text: async () => "<html><body></body></html>" });
    try {
        assert.deepEqual(await getAnime("unknown-anime"), []);
    } finally {
        global.fetch = originalFetch;
    }
});
