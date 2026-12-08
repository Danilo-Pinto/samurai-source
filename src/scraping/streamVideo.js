const getVideo = require("./getVideo");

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
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    referer: "https://www.blogger.com/",
};

async function fetchVideo(episodeSource, quality, range) {
    const videos = await getVideo(episodeSource);
    const video = videos.find((v) => v.quality === quality) || videos[0];
    if (!video) return null;

    const upstream = await fetch(video.url, {
        headers: { ...STREAM_HEADERS, ...(range ? { range } : {}) },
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

module.exports = async function streamVideo(episodeSource, { quality, range } = {}) {
    const first = await fetchVideo(episodeSource, quality, range);
    if (!first || first.status !== 403) return first;

    // Signed for a previous IP (or expired): discard this attempt and
    // retry once with a freshly signed link from the current IP.
    if (first.body && typeof first.body.cancel === "function") {
        try { await first.body.cancel(); } catch { /* already closed */ }
    }
    return fetchVideo(episodeSource, quality, range);
};
