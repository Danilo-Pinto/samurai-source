const cheerio = require("cheerio");
const { episodio } = require("../config/config");

// The episode page embeds a single Blogger player iframe. Its src is a
// https://www.blogger.com/video.g?token=... URL. That page is an HTML player
// whose data contains the direct video files hosted on googlevideo.com
// (videoplayback URLs, signed and time-limited), one per quality.
const BLOGGER_VIDEO_RE = /(?:https?:)?\/\/(?:www\.)?blogger\.com\/video\.g\?token=[A-Za-z0-9_-]+/;
const VIDEO_URL_RE = /https:\/\/[a-z0-9-]+\.googlevideo\.com\/videoplayback\?[^"'<>\s]*/g;

// Standard Google itags for MP4 files.
const ITAG_QUALITY = { 18: "360p", 22: "720p" };

// The source site blocks requests with a bare Node fetch user agent, so we
// ask as a regular browser.
const FETCH_OPTIONS = {
    headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
    },
};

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
    for (const match of bloggerHtml.matchAll(VIDEO_URL_RE)) {
        // The URL ends at the closing quote (from &quot;), a bracket or
        // whitespace. A comma does NOT end it: Google's signed URLs can
        // contain one, e.g. met=1796688135,&mh=_v — splitting on it would
        // cut the URL before mime= and dur=. A trailing backslash is also
        // stripped: the page ends some URLs with \\ before the closing
        // quote, which decodes to a stray "\" after the base64 padding.
        const url = decodeEscapes(match[0]).split(/["'\]\s]/)[0].replace(/\\+$/, "");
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

function normalizePlayerUrl(playerUrl) {
    if (playerUrl.startsWith("//")) return `https:${playerUrl}`;
    if (!playerUrl.startsWith("http")) return `https://${playerUrl}`;
    return playerUrl;
}

module.exports = async function getVideo(episodeSource, url = episodio + episodeSource) {
    const pageUrl = url.endsWith("/") ? url : `${url}/`;
    const html = await (await fetch(pageUrl, FETCH_OPTIONS)).text();
    const $ = cheerio.load(html);

    let playerUrl = $('iframe[src*="blogger.com/video.g"]').attr("src");
    if (!playerUrl) {
        const found = html.match(BLOGGER_VIDEO_RE);
        playerUrl = found ? found[0] : null;
    }
    if (!playerUrl) return [];

    const playerHtml = await (await fetch(normalizePlayerUrl(playerUrl), FETCH_OPTIONS)).text();
    return extractVideos(playerHtml);
};
