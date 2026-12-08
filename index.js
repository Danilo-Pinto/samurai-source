const getAnime = require("./src/scraping/getAnime");
const getEpisodios = require("./src/scraping/getEpisodios");
const getAnimeTypes = require("./src/scraping/getAnimeTypes");
const getListByType = require("./src/scraping/getListByType");
const searchAnime = require("./src/scraping/searchAnime");
const getVideo = require("./src/scraping/getVideo");
const streamVideo = require("./src/scraping/streamVideo");
const cache = require("./src/cache");

const express = require("express");
const { Readable } = require("stream");
const app = express();

// Data answers change slowly; video links are signed and expire in hours.
// Caching both avoids re-scraping the origin site on every request.
const DATA_TTL_MS = 10 * 60 * 1000;
const VIDEO_TTL_MS = 60 * 60 * 1000;

app.get("/anime/:source", async  (req, res ) => {
    const animeSource = req.params.source.replace(/ /g, '-');
    const animeInfo = await cache.remember(`anime:${animeSource}`, DATA_TTL_MS, () => getAnime(animeSource));

    if(animeInfo[0]){
        return res.json(animeInfo);
    }

    return res.status(404).send();
});


app.get("/type/:source", async (req,res) => {
    const typeSource = req.params.source.replace(/ /g, '-');
    const findType = await cache.remember(`type:${typeSource}`, DATA_TTL_MS, () => getListByType(typeSource));
    
    if(findType[0]){
        return res.json(findType);
    }

    return res.status(404).send();
});

app.get("/search/:source", async (req,res) => {
    const animeSource = req.params.source.replace(/ /g, '+');
    const findAnime = await cache.remember(`search:${animeSource}`, DATA_TTL_MS, () => searchAnime(animeSource));
    
    if(findAnime[0]){
        return res.json(findAnime);
    }

    return res.status(404).send();
});

app.get("/types", async  (req, res ) => {
    const animesTypes = await cache.remember("types", DATA_TTL_MS, () => getAnimeTypes());
    return res.json(animesTypes);
});

app.get("/episodios", async  (req, res ) => {
    const episodios = await cache.remember("episodios", DATA_TTL_MS, () => getEpisodios());
    return res.json(episodios);
});

app.get("/video/:source", async (req,res) => {
    const episodeSource = req.params.source.replace(/ /g, '-');
    const videos = await cache.remember(`video:${episodeSource}`, VIDEO_TTL_MS, () => getVideo(episodeSource));

    if(videos[0]){
        return res.json(videos);
    }

    return res.status(404).json({ error: "video not found for this episode" });
});

app.get("/video/:source/watch", async (req, res) => {
    const episodeSource = req.params.source.replace(/ /g, '-');
    const stream = await streamVideo(episodeSource, {
        quality: req.query.quality,
        range: req.headers.range,
    });

    if (!stream) {
        return res.status(404).json({ error: "video not found for this episode" });
    }

    res.status(stream.status);
    if (stream.contentType) res.set("content-type", stream.contentType);
    if (stream.contentLength) res.set("content-length", stream.contentLength);
    if (stream.contentRange) res.set("content-range", stream.contentRange);
    if (stream.acceptRanges) res.set("accept-ranges", stream.acceptRanges);
    if (stream.body) Readable.fromWeb(stream.body).pipe(res);
    else res.end();
});


const PORT = process.env.PORT || 3333;
app.listen(PORT, () => console.log(`Running in port ${PORT}`))

