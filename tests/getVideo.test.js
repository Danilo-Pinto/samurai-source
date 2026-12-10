const test = require("node:test");
const assert = require("node:assert/strict");
const getVideo = require("../src/scraping/getVideo");

const episodeHtml = `
<div class="player"><iframe src="https://www.blogger.com/video.g?token=TESTTOKEN123"></iframe></div>
<ul class="options"><li><a href="#option-1">HD</a></li></ul>
`;

// Mimics the real Blogger player page: the direct video URLs are embedded
// in a JSON-ish string with \\u003d (=) and \\u0026 (&) escapes, wrapped in
// &quot;. String.raw keeps the backslashes literal, like the real page.
const bloggerHtml = String.raw`
<script>
var data = ["&quot;https://rr4---sn-abc.googlevideo.com/videoplayback?expire\\u003d1796716935\\u0026itag\\u003d22\\u0026mime\\u003dvideo/mp4\\u0026dur\\u003d1420.132\\u0026sig\\u003dAAA&quot;", "&quot;https://rr4---sn-abc.googlevideo.com/videoplayback?expire\\u003d1796716935\\u0026itag\\u003d18\\u0026mime\\u003dvideo/mp4\\u0026dur\\u003d1420.132\\u0026sig\\u003dBBB&quot;"];
</script>
`;

function stubFetch(episode, blogger, capture) {
    const originalFetch = global.fetch;
    global.fetch = async (url, options) => {
        if (capture && !String(url).includes("blogger.com")) {
            capture.url = url;
            capture.options = options;
        }
        const html = String(url).includes("blogger.com") ? blogger : episode;
        return { ok: true, status: 200, text: async () => html };
    };
    return () => { global.fetch = originalFetch; };
}

test("getVideo returns the direct mp4 links for 720p and 360p", async () => {
    const restore = stubFetch(episodeHtml, bloggerHtml);
    try {
        const result = await getVideo("psyren-episodio-7", "https://example.com/episodio/psyren-episodio-7");
        assert.deepEqual(result, [
            {
                quality: "720p",
                itag: 22,
                mime: "video/mp4",
                duration: 1420.132,
                url: "https://rr4---sn-abc.googlevideo.com/videoplayback?expire=1796716935&itag=22&mime=video/mp4&dur=1420.132&sig=AAA",
            },
            {
                quality: "360p",
                itag: 18,
                mime: "video/mp4",
                duration: 1420.132,
                url: "https://rr4---sn-abc.googlevideo.com/videoplayback?expire=1796716935&itag=18&mime=video/mp4&dur=1420.132&sig=BBB",
            },
        ]);
    } finally {
        restore();
    }
});

test("getVideo keeps a comma inside the signed URL (met param)", async () => {
    // Regression test: the real Blogger page puts a comma inside the URL
    // (met=1796688135,&mh=_v) BEFORE mime= and dur=. Splitting the URL on
    // commas cuts it before those params and the video is wrongly rejected.
    const commaHtml = String.raw`
<script>
var data = ["&quot;https://rr4---sn-abc.googlevideo.com/videoplayback?expire\\u003d1796716935\\u0026itag\\u003d22\\u0026met\\u003d1796688135,\\u0026mh\\u003d_v\\u0026mime\\u003dvideo/mp4\\u0026dur\\u003d1420.132\\u0026sig\\u003dAAA&quot;"];
</script>
`;
    const restore = stubFetch(episodeHtml, commaHtml);
    try {
        const result = await getVideo("psyren-episodio-7", "https://example.com/episodio/psyren-episodio-7");
        assert.equal(result.length, 1);
        assert.equal(result[0].quality, "720p");
        assert.equal(result[0].duration, 1420.132);
        assert.equal(
            result[0].url,
            "https://rr4---sn-abc.googlevideo.com/videoplayback?expire=1796716935&itag=22&met=1796688135,&mh=_v&mime=video/mp4&dur=1420.132&sig=AAA"
        );
    } finally {
        restore();
    }
});

test("getVideo falls back to the raw HTML when the iframe has no src", async () => {
    const noSrcHtml = `
        <div class="player"><iframe></iframe></div>
        <script>var player = "https://www.blogger.com/video.g?token=TOKEN456";</script>
    `;
    const restore = stubFetch(noSrcHtml, bloggerHtml);
    try {
        const result = await getVideo("psyren-episodio-7", "https://example.com/episodio/psyren-episodio-7");
        assert.equal(result.length, 2);
        assert.equal(result[0].quality, "720p");
    } finally {
        restore();
    }
});

test("getVideo accepts a protocol-relative player URL", async () => {
    const protocolRelativeHtml = `
        <div class="player"><iframe src="//www.blogger.com/video.g?token=TOKEN789"></iframe></div>
    `;
    const capture = {};
    const restore = stubFetch(protocolRelativeHtml, bloggerHtml, capture);
    try {
        const result = await getVideo("psyren-episodio-7", "https://example.com/episodio/psyren-episodio-7");
        assert.equal(result.length, 2);
        assert.equal(result[0].quality, "720p");
    } finally {
        restore();
    }
});

test("getVideo returns an empty list when the episode has no player", async () => {
    const restore = stubFetch("<html><body><p>no player here</p></body></html>", bloggerHtml);
    try {
        assert.deepEqual(await getVideo("psyren-episodio-7", "https://example.com/episodio/psyren-episodio-7"), []);
    } finally {
        restore();
    }
});

test("getVideo uses the default episodios URL when none is given", async () => {
    const capture = {};
    const restore = stubFetch(episodeHtml, bloggerHtml, capture);
    try {
        await getVideo("psyren-episodio-7");
        assert.equal(capture.url, "https://animesonlinecc.to/episodio/psyren-episodio-7/");
    } finally {
        restore();
    }
});

test("getVideo asks as a browser, not as bare Node fetch", async () => {
    const capture = {};
    const restore = stubFetch(episodeHtml, bloggerHtml, capture);
    try {
        await getVideo("psyren-episodio-7");
        assert.match(capture.options.headers["user-agent"], /Mozilla\/5\.0/);
    } finally {
        restore();
    }
});

// Some episodes embed a backup player because the first upload was removed:
// the dead player's page loads but has no video URLs, the second one works
// (seen live on darling-in-the-franxx-episodio-1).
const twoPlayersHtml = `
<div class="player"><iframe src="https://www.blogger.com/video.g?token=DEADTOKEN"></iframe></div>
<div class="player"><iframe src="https://www.blogger.com/video.g?token=ALIVETOKEN"></iframe></div>
`;

const deadPlayerHtml = `<html><body><div class="error">Video unavailable</div></body></html>`;

function stubFetchByToken(episode, playersByToken, fetchedTokens) {
    const originalFetch = global.fetch;
    global.fetch = async (url) => {
        const text = String(url);
        if (!text.includes("blogger.com")) return { ok: true, status: 200, text: async () => episode };
        const token = (text.match(/token=([A-Za-z0-9_-]+)/) || [])[1];
        if (fetchedTokens) fetchedTokens.push(token);
        return { ok: true, status: 200, text: async () => playersByToken[token] || deadPlayerHtml };
    };
    return () => { global.fetch = originalFetch; };
}

test("getVideo tries the next player when the first one is dead", async () => {
    const fetchedTokens = [];
    const restore = stubFetchByToken(
        twoPlayersHtml,
        { DEADTOKEN: deadPlayerHtml, ALIVETOKEN: bloggerHtml },
        fetchedTokens
    );
    try {
        const result = await getVideo("darling-in-the-franxx-episodio-1", "https://example.com/episodio/darling-in-the-franxx-episodio-1");
        assert.equal(result.length, 2);
        assert.equal(result[0].quality, "720p");
        assert.deepEqual(fetchedTokens, ["DEADTOKEN", "ALIVETOKEN"]);
    } finally {
        restore();
    }
});

test("getVideo returns an empty list when every player is dead", async () => {
    const restore = stubFetchByToken(twoPlayersHtml, {
        DEADTOKEN: deadPlayerHtml,
        ALIVETOKEN: deadPlayerHtml,
    });
    try {
        assert.deepEqual(
            await getVideo("golden-time-episodio-1", "https://example.com/episodio/golden-time-episodio-1"),
            []
        );
    } finally {
        restore();
    }
});

test("getVideo does not fetch the backup player when the first one works", async () => {
    const fetchedTokens = [];
    const restore = stubFetchByToken(
        twoPlayersHtml,
        { DEADTOKEN: bloggerHtml, ALIVETOKEN: bloggerHtml },
        fetchedTokens
    );
    try {
        const result = await getVideo("darling-in-the-franxx-episodio-1", "https://example.com/episodio/darling-in-the-franxx-episodio-1");
        assert.equal(result.length, 2);
        assert.deepEqual(fetchedTokens, ["DEADTOKEN"]);
    } finally {
        restore();
    }
});

test("getVideo finds the mp4 entry behind a non-mp4 entry in the player page", async () => {
    // Regression test: the real player page lists entries back to back,
    // wrapped in &quot;. Matching URLs on the raw page swallowed every
    // entry into one greedy match, so when the first entry was itag 13
    // (video/3gpp, not MP4) the itag 18 MP4 behind it was lost and the
    // episode wrongly answered "video not found"
    // (darling-in-the-franxx-episodio-1, seen live).
    const mixedHtml = String.raw`
<script>
var data = [[&quot;https://rr1---sn-x.googlevideo.com/videoplayback?expire\u003d123\u0026itag\u003d13\u0026mime\u003dvideo/3gpp\u0026dur\u003d1420.1\u0026sig\u003dAAA&quot;,[13]],[&quot;https://rr1---sn-x.googlevideo.com/videoplayback?expire\u003d123\u0026itag\u003d18\u0026mime\u003dvideo/mp4\u0026dur\u003d1420.1\u0026sig\u003dBBB&quot;,[18]]];
</script>
`;
    const restore = stubFetch(episodeHtml, mixedHtml);
    try {
        const result = await getVideo("darling-in-the-franxx-episodio-1", "https://example.com/episodio/darling-in-the-franxx-episodio-1");
        assert.equal(result.length, 1);
        assert.equal(result[0].quality, "360p");
        assert.equal(result[0].itag, 18);
    } finally {
        restore();
    }
});

test("getVideo never fetches a fake player URL that only mentions blogger.com", async () => {
    // The iframe selector matches by substring; hostname validation must
    // stop this server from fetching an arbitrary third-party URL.
    const episode = `
        <iframe src="https://evil.example/x?blogger.com/video.g"></iframe>
        <iframe src="http://www.blogger.com/video.g?token=PLAINHTTP"></iframe>
        <iframe src="https://www.blogger.com/video.g?token=REAL"></iframe>`;
    const fetched = [];
    const originalFetch = global.fetch;
    global.fetch = async (url) => {
        fetched.push(String(url));
        const html = String(url).includes("blogger.com") ? bloggerHtml : episode;
        return { ok: true, status: 200, text: async () => html };
    };
    try {
        const videos = await getVideo("psyren-episodio-7", "https://example.com/episodio/psyren-episodio-7");
        assert.equal(videos.length, 2);
        assert.ok(!fetched.some((url) => url.includes("evil.example")), fetched.join(", "));
        assert.ok(!fetched.some((url) => url.startsWith("http://")), fetched.join(", "));
    } finally {
        global.fetch = originalFetch;
    }
});
