const test = require("node:test");
const assert = require("node:assert/strict");
const getAnime = require("../src/scraping/getAnime");

const fixtureHtml = `
<ul class="episodios">
  <li><a href="https://animesonlinecc.to/episodio/golden-time-episodio-1/"><img src="https://example.com/ep1.jpg">Ep - 1 Episode 1 Oct. 04, 2013</a></li>
  <li><a href="https://animesonlinecc.to/episodio/golden-time-episodio-2/"><img src="https://example.com/ep2.jpg">Ep - 2 Episode 2 Oct. 11, 2013</a></li>
</ul>
`;

test("getAnime parses episode image, title and slug from the episode list", async () => {
    const originalFetch = global.fetch;
    const capture = {};
    global.fetch = async (url) => {
        capture.url = url;
        return { ok: true, status: 200, text: async () => fixtureHtml };
    };
    try {
        const result = await getAnime("golden-time");
        assert.equal(capture.url, "https://animesonlinecc.to/anime/golden-time");
        assert.deepEqual(result, [
            { image: "https://example.com/ep1.jpg", episodio: "Ep - 1 Episode 1 Oct. 04, 2013", slug: "golden-time-episodio-1" },
            { image: "https://example.com/ep2.jpg", episodio: "Ep - 2 Episode 2 Oct. 11, 2013", slug: "golden-time-episodio-2" },
        ]);
    } finally {
        global.fetch = originalFetch;
    }
});

test("getAnime returns an empty list when the anime has no episodes", async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => ({ ok: true, status: 200, text: async () => "<html><body></body></html>" });
    try {
        assert.deepEqual(await getAnime("unknown-anime"), []);
    } finally {
        global.fetch = originalFetch;
    }
});
