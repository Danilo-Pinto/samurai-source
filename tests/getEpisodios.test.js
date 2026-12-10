const test = require("node:test");
const assert = require("node:assert/strict");
const getEpisodios = require("../src/scraping/getEpisodios");

const fixtureHtml = `
<div class="item">
  <div class="poster"><img src="https://example.com/img1.jpg"></div>
  <div class="data"><h3><a href="https://animesonlinecc.to/episodio/golden-time-episodio-1/">Golden Time Episodio 1</a></h3></div>
</div>
<div class="item">
  <div class="poster"><img src="https://example.com/img2.jpg"></div>
  <div class="eptitle"><h3><a>Bye Bye, Earth</a></h3></div>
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

test("getEpisodios parses poster image, episode name and slug", async () => {
    const restore = stubFetch(fixtureHtml);
    try {
        const result = await getEpisodios("https://example.com/episodio/");
        assert.deepEqual(result, [
            { url: "https://example.com/img1.jpg", name: "Golden Time Episodio 1", slug: "golden-time-episodio-1" },
            { url: "https://example.com/img2.jpg", name: "Bye Bye, Earth" },
        ]);
    } finally {
        restore();
    }
});

test("getEpisodios returns an empty list when there are no posters", async () => {
    const restore = stubFetch("<html><body><p>nothing here</p></body></html>");
    try {
        assert.deepEqual(await getEpisodios("https://example.com/episodio/"), []);
    } finally {
        restore();
    }
});

test("getEpisodios uses the default episodios URL when none is given", async () => {
    const capture = {};
    const restore = stubFetch(fixtureHtml, capture);
    try {
        await getEpisodios();
        assert.equal(capture.url, "https://animesonlinecc.to/episodio/");
    } finally {
        restore();
    }
});
