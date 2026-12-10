const test = require("node:test");
const assert = require("node:assert/strict");
const { fetchHtml, fetchStream, UpstreamError } = require("../src/http");

function stubFetch(impl) {
    const originalFetch = global.fetch;
    global.fetch = impl;
    return () => { global.fetch = originalFetch; };
}

test("fetchHtml asks as a browser and sets a timeout signal", async () => {
    let seen;
    const restore = stubFetch(async (url, options) => {
        seen = options;
        return { ok: true, status: 200, text: async () => "<html></html>" };
    });
    try {
        assert.equal(await fetchHtml("https://example.com/"), "<html></html>");
        assert.match(seen.headers["user-agent"], /Mozilla\/5\.0/);
        assert.ok(seen.signal instanceof AbortSignal);
    } finally {
        restore();
    }
});

test("fetchHtml turns a non-2xx origin answer into an upstream error", async () => {
    const restore = stubFetch(async () => ({
        ok: false,
        status: 403,
        body: { cancel: async () => {} },
        text: async () => "challenge page",
    }));
    try {
        await assert.rejects(fetchHtml("https://example.com/"), (err) => {
            assert.ok(err instanceof UpstreamError);
            assert.equal(err.upstream, true);
            assert.equal(err.status, 403);
            return true;
        });
    } finally {
        restore();
    }
});

test("fetchHtml wraps network failures as upstream errors", async () => {
    const restore = stubFetch(async () => { throw new TypeError("fetch failed"); });
    try {
        await assert.rejects(fetchHtml("https://example.com/"), (err) => err.upstream === true);
    } finally {
        restore();
    }
});

test("fetchStream aborts when the external signal aborts after headers", async () => {
    let upstreamSignal;
    const restore = stubFetch(async (url, options) => {
        upstreamSignal = options.signal;
        return { status: 206, headers: { get: () => null }, body: "bytes" };
    });
    try {
        const client = new AbortController();
        const response = await fetchStream("https://example.com/video", { signal: client.signal });
        assert.equal(response.status, 206);
        assert.equal(upstreamSignal.aborted, false);
        client.abort();
        assert.equal(upstreamSignal.aborted, true);
    } finally {
        restore();
    }
});

test("fetchStream does not relabel a client disconnect as upstream failure", async () => {
    const client = new AbortController();
    const restore = stubFetch(async () => {
        client.abort();
        throw Object.assign(new Error("aborted"), { name: "AbortError" });
    });
    try {
        await assert.rejects(
            fetchStream("https://example.com/video", { signal: client.signal }),
            (err) => err.name === "AbortError" && err.upstream !== true
        );
    } finally {
        restore();
    }
});
