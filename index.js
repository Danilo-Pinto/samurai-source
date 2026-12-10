const getAnime = require("./src/scraping/getAnime");
const getEpisodios = require("./src/scraping/getEpisodios");
const getAnimeTypes = require("./src/scraping/getAnimeTypes");
const getListByType = require("./src/scraping/getListByType");
const searchAnime = require("./src/scraping/searchAnime");
const getVideo = require("./src/scraping/getVideo");
const streamVideo = require("./src/scraping/streamVideo");
const { episodeSlug } = require("./src/episodeSlug");
const { withWatchLinks } = require("./src/watchLinks");
const cache = require("./src/cache");
const { asyncHandler, errorHandler } = require("./src/asyncHandler");

const express = require("express");
const { Readable } = require("stream");
const { pipeline } = require("stream/promises");
const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
    // /watch forwards the upstream content-type; nosniff stops browsers
    // from second-guessing it into something executable.
    res.set("x-content-type-options", "nosniff");
    next();
});

// Slugs become part of the origin URL, so only the characters the origin
// site itself uses in slugs may pass: anything else (../, ?, #) could
// reach arbitrary routes on the origin host with this server's IP.
const SLUG_RE = /^[a-z0-9-]+$/;
function validSlug(raw) {
    const slug = String(raw).replace(/ /g, "-").toLowerCase();
    return SLUG_RE.test(slug) ? slug : null;
}

// Data answers change slowly; video links are signed and expire in hours.
// Caching both avoids re-scraping the origin site on every request.
const DATA_TTL_MS = 10 * 60 * 1000;
const VIDEO_TTL_MS = 60 * 60 * 1000;

app.get("/anime/:source", asyncHandler(async (req, res) => {
    const animeSource = validSlug(req.params.source);
    if (!animeSource) return res.status(400).json({ error: "invalid slug" });
    const animeInfo = await cache.remember(`anime:${animeSource}`, DATA_TTL_MS, () => getAnime(animeSource));

    if(animeInfo[0]){
        return res.json(withWatchLinks(animeInfo, `${req.protocol}://${req.get("host")}`));
    }

    return res.status(404).send();
}));


app.get("/type/:source", asyncHandler(async (req, res) => {
    const typeSource = validSlug(req.params.source);
    if (!typeSource) return res.status(400).json({ error: "invalid slug" });
    const findType = await cache.remember(`type:${typeSource}`, DATA_TTL_MS, () => getListByType(typeSource));
    
    if(findType[0]){
        return res.json(findType);
    }

    return res.status(404).send();
}));

app.get("/search/:source", asyncHandler(async (req, res) => {
    const animeSource = encodeURIComponent(req.params.source).replace(/%20/g, '+');
    const findAnime = await cache.remember(`search:${animeSource}`, DATA_TTL_MS, () => searchAnime(animeSource));
    
    if(findAnime[0]){
        return res.json(findAnime);
    }

    return res.status(404).send();
}));

app.get("/types", asyncHandler(async (req, res) => {
    const animesTypes = await cache.remember("types", DATA_TTL_MS, () => getAnimeTypes());
    return res.json(animesTypes);
}));

app.get("/episodios", asyncHandler(async (req, res) => {
    const episodios = await cache.remember("episodios", DATA_TTL_MS, () => getEpisodios());
    return res.json(withWatchLinks(episodios, `${req.protocol}://${req.get("host")}`));
}));

async function sendVideoLinks(episodeSource, res) {
    const videos = await cache.remember(`video:${episodeSource}`, VIDEO_TTL_MS, () => getVideo(episodeSource));

    if(videos[0]){
        return res.json(videos);
    }

    return res.status(404).json({ error: "video not found for this episode" });
}

async function sendVideoStream(episodeSource, req, res) {
    // If the client closes the tab mid-download, abort the upstream fetch
    // too: without this the server keeps downloading ~247 MB from Google
    // for nobody, holding the connection and the bandwidth.
    const clientGone = new AbortController();
    res.on("close", () => {
        if (!res.writableEnded) clientGone.abort();
    });

    let stream;
    try {
        stream = await streamVideo(episodeSource, {
            quality: req.query.quality,
            range: req.headers.range,
            signal: clientGone.signal,
        });
    } catch (err) {
        if (clientGone.signal.aborted) return; // nobody left to answer
        throw err;
    }

    if (!stream) {
        return res.status(404).json({ error: "video not found for this episode" });
    }
    if (clientGone.signal.aborted) {
        if (stream.body && typeof stream.body.cancel === "function") {
            try { await stream.body.cancel(); } catch { /* already closed */ }
        }
        return;
    }

    res.status(stream.status);
    if (stream.contentType) res.set("content-type", stream.contentType);
    if (stream.contentLength) res.set("content-length", stream.contentLength);
    if (stream.contentRange) res.set("content-range", stream.contentRange);
    if (stream.acceptRanges) res.set("accept-ranges", stream.acceptRanges);
    if (!stream.body) return res.end();

    try {
        // pipeline (unlike .pipe) propagates errors and destroys both
        // sides, so a mid-stream failure cannot crash the process.
        await pipeline(Readable.fromWeb(stream.body), res);
    } catch (err) {
        if (clientGone.signal.aborted) return;
        if (!res.headersSent) {
            for (const header of ["content-type", "content-length", "content-range", "accept-ranges"]) {
                res.removeHeader(header);
            }
            return res.status(502).json({ error: "origin site unavailable" });
        }
        res.end();
    }
}

app.get("/video/:source", asyncHandler((req, res) => {
    const slug = validSlug(req.params.source);
    if (!slug) return res.status(400).json({ error: "invalid slug" });
    return sendVideoLinks(slug, res);
}));

app.get("/video/:source/watch", asyncHandler((req, res) => {
    const slug = validSlug(req.params.source);
    if (!slug) return res.status(400).json({ error: "invalid slug" });
    return sendVideoStream(slug, req, res);
}));

// Friendly form: just the anime name and the episode number,
// e.g. /video/golden-time/1 and /video/golden-time/1/watch
app.get("/video/:name/:episode", asyncHandler((req, res) => {
    const slug = episodeSlug(req.params.name, req.params.episode);
    if (!slug) {
        return res.status(400).json({ error: "invalid anime name or episode number" });
    }
    return sendVideoLinks(slug, res);
}));

app.get("/video/:name/:episode/watch", asyncHandler((req, res) => {
    const slug = episodeSlug(req.params.name, req.params.episode);
    if (!slug) {
        return res.status(400).json({ error: "invalid anime name or episode number" });
    }
    return sendVideoStream(slug, req, res);
}));


// Last stop for every failure forwarded by asyncHandler.
app.use(errorHandler);

const PORT = process.env.PORT || 3333;
app.listen(PORT, () => console.log(`Running in port ${PORT}`))

