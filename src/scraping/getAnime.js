const cheerio = require("cheerio");
const { anime } = require("../config/config");
const { slugFromEpisodeUrl } = require("../episodeSlug");

module.exports = async function getAnime(animeSource) {
    const html = await (await fetch(anime+animeSource)).text();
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
