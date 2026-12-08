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
        return { text: async () => html };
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
