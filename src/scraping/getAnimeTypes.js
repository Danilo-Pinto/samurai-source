const cheerio = require("cheerio");
const { animeTypes } = require("../config/config");
const { fetchHtml } = require("../http");

module.exports = async function getAnimeTypes() {
    const html = await fetchHtml(animeTypes);
    const $ = cheerio.load(html);

    // Empty paragraphs are page noise, not genres.
    return $('p').map((i, elem) => $(elem).text().trim()).get().filter(Boolean);
};