const cheerio = require("cheerio");
const { anime } = require("../config/config");
const { slugFromEpisodeUrl } = require("../episodeSlug");
const { fetchHtml } = require("../http");

module.exports = async function getAnime(animeSource) {
    const html = await fetchHtml(anime+animeSource);
    const $ = cheerio.load(html);

    return $('.episodios li').map((i, elem) => {
        const episode = {
            image: $(elem).find('img').attr('src'),
            episodio: $(elem).text().trim()
        };
        const slug = slugFromEpisodeUrl($(elem).find('a').attr('href'));
        if (slug) episode.slug = slug;
        return episode;
    }).get();

};
