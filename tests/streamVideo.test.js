const test = require("node:test");
const assert = require("node:assert/strict");
const streamVideo = require("../src/scraping/streamVideo");
const cache = require("../src/cache");

test.beforeEach(() => cache.clear());

const episodeHtml = `
<div class="player"><iframe src="https://www.blogger.com/video.g?token=TESTTOKEN123"></iframe></div>
`;

const bloggerHtml = String.raw`
<script>
var data = ["&quot;https://rr4---sn-abc.googlevideo.com/videoplayback?expire\\u003d1796716935\\u0026itag\\u003d22\\u0026mime\\u003dvideo/mp4\\u0026dur\\u003d1420.132\\u0026sig\\u003dAAA&quot;", "&quot;https://rr4---sn-abc.googlevideo.com/videoplayback?expire\\u003d1796716935\\u0026itag\\u003d18\\u0026mime\\u003dvideo/mp4\\u0026dur\\u003d1420.132\\u0026sig\\u003dBBB&quot;"];
</script>
`;

function stubFetch(episode, blogger, capture) {
    const originalFetch = global.fetch;
    global.fetch = async (url, options = {}) => {
        if (String(url).includes("googlevideo.com")) {
            if (capture) {
                capture.videoUrl = String(url);
                capture.videoHeaders = options.headers || {};
            }
            return {
                status: 206,
                headers: {
                    get: (name) =>
                        ({
                            "content-type": "video/mp4",
                            "content-length": "1024",
                            "content-range": "bytes 0-1023/14201234",
                            "accept-ranges": "bytes",
                        })[name.toLowerCase()] || null,
                },
                body: "fake-video-bytes",
            };
        }
        const html = String(url).includes("blogger.com") ? blogger : episode;
        return { ok: true, status: 200, text: async () => html };
    };
    return () => { global.fetch = originalFetch; };
}

test("streamVideo returns the 720p stream by default and forwards the range", async () => {
    const capture = {};
    const restore = stubFetch(episodeHtml, bloggerHtml, capture);
    try {
        const result = await streamVideo("psyren-episodio-7", { range: "bytes=0-1023" });
        assert.equal(result.status, 206);
        assert.equal(result.contentType, "video/mp4");
        assert.equal(result.contentRange, "bytes 0-1023/14201234");
        assert.equal(result.body, "fake-video-bytes");
        assert.match(capture.videoUrl, /itag=22/);
        assert.equal(capture.videoHeaders.range, "bytes=0-1023");
    } finally {
        restore();
    }
});

test("streamVideo picks the requested quality", async () => {
    const capture = {};
    const restore = stubFetch(episodeHtml, bloggerHtml, capture);
    try {
        const result = await streamVideo("psyren-episodio-7", { quality: "360p" });
        assert.equal(result.status, 206);
        assert.match(capture.videoUrl, /itag=18/);
    } finally {
        restore();
    }
});

test("streamVideo returns null when the episode has no player", async () => {
    const restore = stubFetch("<html><body><p>no player here</p></body></html>", bloggerHtml);
    try {
        assert.equal(await streamVideo("psyren-episodio-7"), null);
    } finally {
        restore();
    }
});

test("streamVideo retries once with a fresh link when Google answers 403", async () => {
    const originalFetch = global.fetch;
    let videoCalls = 0;
    global.fetch = async (url) => {
        if (String(url).includes("googlevideo.com")) {
            videoCalls += 1;
            const status = videoCalls === 1 ? 403 : 206;
            return {
                status,
                headers: {
                    get: (name) =>
                        ({
                            "content-type": "video/mp4",
                            "content-length": "1024",
                            "content-range": "bytes 0-1023/14201234",
                            "accept-ranges": "bytes",
                        })[name.toLowerCase()] || null,
                },
                body: status === 206 ? "fake-video-bytes" : { cancel: async () => {} },
            };
        }
        const html = String(url).includes("blogger.com") ? bloggerHtml : episodeHtml;
        return { ok: true, status: 200, text: async () => html };
    };
    try {
        const result = await streamVideo("psyren-episodio-7", { range: "bytes=0-1023" });
        assert.equal(result.status, 206);
        assert.equal(result.body, "fake-video-bytes");
        assert.equal(videoCalls, 2);
    } finally {
        global.fetch = originalFetch;
    }
});

test("streamVideo does not retry on a non-403 failure", async () => {
    const originalFetch = global.fetch;
    let videoCalls = 0;
    global.fetch = async (url) => {
        if (String(url).includes("googlevideo.com")) {
            videoCalls += 1;
            return {
                status: 500,
                headers: { get: () => null },
                body: null,
            };
        }
        const html = String(url).includes("blogger.com") ? bloggerHtml : episodeHtml;
        return { ok: true, status: 200, text: async () => html };
    };
    try {
        const result = await streamVideo("psyren-episodio-7");
        assert.equal(result.status, 500);
        assert.equal(videoCalls, 1);
    } finally {
        global.fetch = originalFetch;
    }
});

test("streamVideo forwards the client signal to the video fetch", async () => {
    const capture = {};
    const originalFetch = global.fetch;
    global.fetch = async (url, options = {}) => {
        if (String(url).includes("googlevideo.com")) {
            capture.signal = options.signal;
            return {
                status: 206,
                headers: { get: () => null },
                body: "fake-video-bytes",
            };
        }
        const html = String(url).includes("blogger.com") ? bloggerHtml : episodeHtml;
        return { ok: true, status: 200, text: async () => html };
    };
    try {
        const client = new AbortController();
        const result = await streamVideo("psyren-episodio-7", { signal: client.signal });
        assert.equal(result.status, 206);
        assert.ok(capture.signal instanceof AbortSignal);
        assert.equal(capture.signal.aborted, false);
        client.abort(); // client closed the tab: upstream download must stop
        assert.equal(capture.signal.aborted, true);
    } finally {
        global.fetch = originalFetch;
    }
});

test("streamVideo caches the signed links so seeks do not re-scrape", async () => {
    let episodeFetches = 0;
    let playerFetches = 0;
    let videoFetches = 0;
    const originalFetch = global.fetch;
    global.fetch = async (url) => {
        const text = String(url);
        if (text.includes("googlevideo.com")) {
            videoFetches += 1;
            return { status: 206, headers: { get: () => null }, body: "bytes" };
        }
        if (text.includes("blogger.com")) playerFetches += 1;
        else episodeFetches += 1;
        const html = text.includes("blogger.com") ? bloggerHtml : episodeHtml;
        return { ok: true, status: 200, text: async () => html };
    };
    try {
        await streamVideo("psyren-episodio-7", { range: "bytes=0-1023" });
        await streamVideo("psyren-episodio-7", { range: "bytes=1024-2047" });
        const third = await streamVideo("psyren-episodio-7", { quality: "360p" });
        assert.equal(third.status, 206);
        assert.equal(episodeFetches, 1);
        assert.equal(playerFetches, 1);
        assert.equal(videoFetches, 3);
    } finally {
        global.fetch = originalFetch;
    }
});

test("streamVideo invalidates the cached link on 403 before retrying", async () => {
    let episodeFetches = 0;
    let videoCalls = 0;
    const originalFetch = global.fetch;
    global.fetch = async (url) => {
        const text = String(url);
        if (text.includes("googlevideo.com")) {
            videoCalls += 1;
            const status = videoCalls === 1 ? 403 : 206;
            return {
                status,
                headers: { get: () => null },
                body: status === 206 ? "bytes" : { cancel: async () => {} },
            };
        }
        if (!text.includes("blogger.com")) episodeFetches += 1;
        const html = text.includes("blogger.com") ? bloggerHtml : episodeHtml;
        return { ok: true, status: 200, text: async () => html };
    };
    try {
        const result = await streamVideo("psyren-episodio-7");
        assert.equal(result.status, 206);
        // The retry must re-scrape for a freshly signed link, not reuse
        // the cached one Google just rejected.
        assert.equal(episodeFetches, 2);
    } finally {
        global.fetch = originalFetch;
    }
});
