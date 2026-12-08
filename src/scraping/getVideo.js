const cheerio = require("cheerio");
const { episodio } = require("../config/config");

// The episode page embeds a single Blogger player iframe. Its src is a
// https://www.blogger.com/video.g?token=... URL. That page is an HTML player
// whose data contains the direct video files hosted on googlevideo.com
// (videoplayback URLs, signed and time-limited), one per quality.
const BLOGGER_VIDEO_RE = /https:\/\/www\.blogger\.com\/video\.g\?token=[A-Za-z0-9_-]+/;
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
    for (const match of bloggerHtml.matchAll(VIDEO_URL_RE)) {
        const url = decodeEscapes(match[0]).split(/["'\],\s]/)[0];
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

module.exports = async function getVideo(episodeSource, url = episodio + episodeSource) {
    const html = await (await fetch(url)).text();
    const $ = cheerio.load(html);

    let playerUrl = $('iframe[src*="blogger.com/video.g"]').attr("src");
    if (!playerUrl) {
        const found = html.match(BLOGGER_VIDEO_RE);
        playerUrl = found ? found[0] : null;
    }
    if (!playerUrl) return [];

    const playerHtml = await (await fetch(playerUrl)).text();
    return extractVideos(playerHtml);
};
