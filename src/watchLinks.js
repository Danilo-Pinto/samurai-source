// Adds a ready-to-open watch URL to each episode, pointing back at
// this API's /video/:slug/watch route, so clients never need to build
// the address themselves.
//
// The base URL comes from the current request (protocol + Host), so
// the link works via localhost, a LAN IP (phone on the same Wi-Fi) or
// the public demo URL. Returns copies: cached episode lists are
// shared between requests and must never be mutated.

function withWatchLinks(episodes, baseUrl) {
    return episodes.map((episode) => episode && episode.slug
        ? { ...episode, watch: `${baseUrl}/video/${episode.slug}/watch` }
        : episode);
}

module.exports = { withWatchLinks };
