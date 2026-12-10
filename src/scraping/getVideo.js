const cheerio = require("cheerio");
const { episodio } = require("../config/config");
const { fetchHtml } = require("../http");

// The episode page embeds one or more Blogger player iframes. Each src is a
// https://www.blogger.com/video.g?token=... URL. That page is an HTML player
// whose data contains the direct video files hosted on googlevideo.com
// (videoplayback URLs, signed and time-limited), one per quality.
// Some episodes list a backup player because the first upload was removed:
// its player page loads but contains no video URLs, while a later player on
// the same page still works (seen live on darling-in-the-franxx-episodio-1).
// So every player is tried in page order until one yields video links.
const BLOGGER_VIDEO_RE = /(?:https?:)?\/\/(?:www\.)?blogger\.com\/video\.g\?token=[A-Za-z0-9_-]+/g;
const VIDEO_URL_RE = /https:\/\/[a-z0-9-]+\.googlevideo\.com\/videoplayback\?[^"'<>\s]*/g;

// Standard Google itags for MP4 files.
const ITAG_QUALITY = { 18: "360p", 22: "720p" };


function decodeEscapes(str) {
    return str
        .replace(/\\\\/g, "\\")
        .replace(/\\u003d/g, "=")
        .replace(/\\u0026/g, "&")
        .replace(/\\u0025/g, "%")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, "&");
}

function extractVideos(bloggerHtml) {
    const byItag = new Map();
    // Decode the whole page first, then match. Matching on the raw page is
    // greedy in the wrong place: URLs are wrapped in &quot;...&quot;, and
    // the raw match does not stop at &quot;, so it swallows the following
    // entries into one giant match. When the first entry is not an MP4
    // (e.g. itag 13, video/3gpp) the real MP4 entry behind it is lost
    // (seen live on darling-in-the-franxx-episodio-1). After decoding,
    // &quot; is a real quote and each URL matches separately.
    const decodedHtml = decodeEscapes(bloggerHtml);
    for (const match of decodedHtml.matchAll(VIDEO_URL_RE)) {
        // The URL ends at the closing quote, a bracket or whitespace. A
        // comma does NOT end it: Google's signed URLs can contain one,
        // e.g. met=1796688135,&mh=_v — splitting on it would cut the URL
        // before mime= and dur=. A trailing backslash is also stripped:
        // the page ends some URLs with \\ before the closing quote, which
        // decodes to a stray "\" after the base64 padding.
        const url = match[0].split(/["'\]\s]/)[0].replace(/\\+$/, "");
        if (!url.startsWith("https://") || !url.includes("videoplayback")) continue;
        if (!url.includes("mime=video/mp4")) continue;
        const itag = Number((url.match(/itag=(\d+)/) || [])[1]);
        if (!Number.isFinite(itag) || byItag.has(itag)) continue;
        const duration = Number((url.match(/dur=([\d.]+)/) || [])[1]);
        byItag.set(itag, {
            quality: ITAG_QUALITY[itag] || `itag ${itag}`,
            itag,
            mime: "video/mp4",
            duration: Number.isFinite(duration) ? duration : undefined,
            url,
        });
    }
    return [...byItag.values()].sort((a, b) => b.itag - a.itag);
}

// Only real Blogger player URLs may be fetched. The iframe selector
// matches by substring, so src="https://evil.com/x?blogger.com/video.g"
// would pass it and make this server fetch an arbitrary URL; parsing the
// URL and checking protocol + hostname + path closes that hole.
function normalizePlayerUrl(playerUrl) {
    let candidate = String(playerUrl).trim();
    if (candidate.startsWith("//")) candidate = `https:${candidate}`;
    else if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`;
    let parsed;
    try {
        parsed = new URL(candidate);
    } catch {
        return null;
    }
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname !== "blogger.com" && parsed.hostname !== "www.blogger.com") return null;
    if (parsed.pathname !== "/video.g") return null;
    return parsed.toString();
}

module.exports = async function getVideo(episodeSource, url = episodio + episodeSource) {
    const pageUrl = url.endsWith("/") ? url : `${url}/`;
    const html = await fetchHtml(pageUrl);
    const $ = cheerio.load(html);

    // Players in page order, deduplicated. The raw-HTML scan is a fallback
    // for players the DOM query misses (e.g. an iframe without src, with
    // the URL only present in a script).
    const playerUrls = [];
    const seen = new Set();
    const addPlayer = (raw) => {
        if (!raw) return;
        const playerUrl = normalizePlayerUrl(raw);
        if (!playerUrl || seen.has(playerUrl)) return;
        seen.add(playerUrl);
        playerUrls.push(playerUrl);
    };
    $('iframe[src*="blogger.com/video.g"]').each((_, el) => addPlayer($(el).attr("src")));
    for (const found of html.matchAll(BLOGGER_VIDEO_RE)) addPlayer(found[0]);

    for (const playerUrl of playerUrls) {
        try {
            const playerHtml = await fetchHtml(playerUrl);
            const videos = extractVideos(playerHtml);
            if (videos.length > 0) return videos;
        } catch {
            // A player that fails to load is treated like a dead one:
            // fall through to the next player on the page.
        }
    }
    return [];
};
