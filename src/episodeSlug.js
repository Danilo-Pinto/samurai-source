// Builds the episode slug the origin site uses in its URLs:
//   animesonlinecc.to/episodio/<anime-slug>-episodio-<number>/
// The number is never zero-padded (episodio-1, not episodio-01).
//
// This lets the API accept just the anime name and the episode number
// (GET /video/golden-time/1/watch) instead of the full slug
// (GET /video/golden-time-episodio-1/watch).

function slugifyName(name) {
    return String(name)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // strip accents: "ação" -> "acao"
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-") // spaces and punctuation -> hyphen
        .replace(/^-+|-+$/g, "");
}

function episodeSlug(name, episode) {
    const anime = slugifyName(name);
    // Digits only: Number() would also accept "1e3" and "0x10", and a
    // huge digit string would turn into a slug like episodio-1e+21.
    const digits = String(episode).trim();
    if (!anime || !/^\d+$/.test(digits) || digits.length > 6) return null;
    const number = Number(digits);
    if (number < 1) return null;
    return `${anime}-episodio-${number}`;
}

// Extracts the slug from an origin episode URL, absolute or relative:
//   https://animesonlinecc.to/episodio/golden-time-episodio-1/ -> golden-time-episodio-1
function slugFromEpisodeUrl(url) {
    if (!url) return null;
    const match = String(url).match(/(?:^|\/)episodio\/([^/?#]+)/);
    return match ? match[1] : null;
}

module.exports = { episodeSlug, slugifyName, slugFromEpisodeUrl };
