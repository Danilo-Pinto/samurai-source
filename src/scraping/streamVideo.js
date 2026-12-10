const getVideo = require("./getVideo");
const { USER_AGENT, fetchStream } = require("../http");
const cache = require("../cache");

// The direct googlevideo URLs are signed for the IP that requested them:
// opening one in a browser on another machine or network answers 403.
// So instead of handing the signed URL to the browser, the API fetches the
// video itself (from the same IP that signed it) and streams it back.
// Range requests are forwarded so the browser player can seek.
//
// One remaining hole: if this server's IP changes between fetching the
// link and downloading the video (free hosting rotates IPs), Google
// answers 403 even to us. When that happens, fetch a fresh signed link
// and try once more.
const STREAM_HEADERS = {
    "user-agent": USER_AGENT,
    referer: "https://www.blogger.com/",
};

// Every Range request (every seek in the player) used to re-scrape the
// episode page and the player page. The signed link is bound to this
// server's IP, which is exactly who downloads it, so caching the resolved
// links for a few minutes is safe and removes 2+ upstream fetches per
// seek. A 403 means the link went stale (IP rotation/expiry): the entry
// is invalidated below before the single retry with a fresh link.
const WATCH_TTL_MS = 5 * 60 * 1000;

async function fetchVideo(episodeSource, quality, range, signal) {
    const videos = await cache.remember(
        `watch:${episodeSource}`,
        WATCH_TTL_MS,
        () => getVideo(episodeSource)
    );
    const video = videos.find((v) => v.quality === quality) || videos[0];
    if (!video) return null;

    const upstream = await fetchStream(video.url, {
        headers: { ...STREAM_HEADERS, ...(range ? { range } : {}) },
        signal,
    });

    return {
        status: upstream.status,
        contentType: upstream.headers.get("content-type"),
        contentLength: upstream.headers.get("content-length"),
        contentRange: upstream.headers.get("content-range"),
        acceptRanges: upstream.headers.get("accept-ranges"),
        body: upstream.body,
    };
}

module.exports = async function streamVideo(episodeSource, { quality, range, signal } = {}) {
    const first = await fetchVideo(episodeSource, quality, range, signal);
    if (!first || first.status !== 403) return first;

    // Signed for a previous IP (or expired): discard this attempt and
    // retry once with a freshly signed link from the current IP.
    if (first.body && typeof first.body.cancel === "function") {
        try { await first.body.cancel(); } catch { /* already closed */ }
    }
    cache.remove(`watch:${episodeSource}`);
    return fetchVideo(episodeSource, quality, range, signal);
};
