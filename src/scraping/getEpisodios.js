const cheerio = require("cheerio");
const { episodio } = require("../config/config");
const { slugFromEpisodeUrl } = require("../episodeSlug");
const { fetchHtml } = require("../http");

module.exports = async function getEpisodios(url=episodio) {
    const html = await fetchHtml(url);
    const $ = cheerio.load(html);

    return $('.poster').map((i, elem) => {
        const link = $(elem).siblings('.data, .eptitle').find('h3 a');
        const href = link.attr('href')
            || $(elem).closest('a').attr('href')
            || $(elem).find('a').attr('href');
        const episode = {
            url: $(elem).find('img').attr('src'),
            name: link.text().trim()
        };
        // Only episode pages have a slug; search/type listings reuse
        // this parser and link to anime pages instead.
        const slug = slugFromEpisodeUrl(href);
        if (slug) episode.slug = slug;
        return episode;
    }).get();
};
