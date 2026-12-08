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
    const number = Number(episode);
    if (!anime || !Number.isInteger(number) || number < 1) return null;
    return `${anime}-episodio-${number}`;
}

module.exports = { episodeSlug, slugifyName };
