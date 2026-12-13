<p align="center">
  <img src="assets/banner.svg" alt="Samurai Source" width="100%" />
</p>

# Samurai Source

![CI](https://github.com/Danilo-Pinto/samurai-source/actions/workflows/ci.yml/badge.svg)
![JavaScript](assets/badges/javascript.svg)
![Node](assets/badges/node.svg)
![Express](assets/badges/express.svg)
![Cheerio](assets/badges/cheerio.svg)

**Samurai Source** is a REST API for anime data, built with Node.js, Express and Cheerio (web scraping): latest episodes, genres, search, episode lists and direct MP4 video links — plus a `/watch` route that streams the episode through the API so it plays in any browser.

## Quick start

With Docker (recommended — runs the same everywhere):

```bash
docker compose up --build
```

Or with Node.js 18+:

```bash
git clone https://github.com/Danilo-Pinto/samurai-source.git
cd samurai-source
npm install
npm start
```

Either way the API listens on `http://localhost:3333` (override with the `PORT` environment variable). Try it:

```bash
curl http://localhost:3333/episodios
curl http://localhost:3333/search/golden+time
```

Then open `http://localhost:3333/video/psyren/7/watch` in a browser and the episode plays.

## Architecture

```mermaid
flowchart LR
    Client[Client / browser] -->|HTTP| API[Express API]
    API --> Cache[(In-memory cache)]
    API --> Scrapers[Scrapers - Cheerio]
    Scrapers --> Origin[Origin site]
    API -->|/watch proxy + Range| Video[Signed MP4 source]
    Video -->|streamed bytes| Client
```

Data routes are cached so repeated requests do not re-scrape the origin.
The `/watch` route fetches the signed video link from the same IP that
signed it and streams the bytes back, which is what makes seeking work
in any browser.

## Features

- Latest episodes, genres, browsing by genre, search by name, episode lists per anime
- Direct MP4 links per episode (720p and 360p when available)
- `/watch` streaming proxy with `Range` support (seeking works) and one automatic retry when the signed link is rejected
- Ready-to-open `watch` link on every episode in the episode lists
- Backup players: when an episode's first video upload is dead, the next player on the page is tried
- In-memory cache (data routes 10 min, video links 1 h, `/watch` links 5 min) so repeated requests and player seeks don't re-scrape the origin site
- 61 automated tests, CI on every push

## Endpoints

| Route | What it returns |
| --- | --- |
| `GET /episodios` | Latest released episodes, each with `slug` and `watch` link |
| `GET /types` | All anime genres accepted by the API |
| `GET /type/:genre` | Animes of a genre, e.g. `/type/comedia` |
| `GET /search/:name` | Animes matching a name, e.g. `/search/golden+time` |
| `GET /anime/:slug` | Episode list of an anime, each with `slug` and `watch` link |
| `GET /video/:name/:episode/watch` | Streams the episode video (`?quality=720p` default, or `360p`) |
| `GET /video/:name/:episode` | Direct MP4 links for the episode, one per quality |
| `GET /video/:slug/watch` · `GET /video/:slug` | Same two video routes using the full episode slug, e.g. `psyren-episodio-7` |

Errors are JSON: `400` for an invalid slug or episode number, `404` when the anime or video is not found, e.g. `{"error":"video not found for this episode"}`, and `502` (`{"error":"origin site unavailable"}`) when the origin site cannot be reached or answers with an error — upstream requests time out after 10 s instead of hanging.

### Episode lists

`GET /episodios` and `GET /anime/:slug` return episodes carrying a `watch` link that points back at this API, ready to open in a browser or `<video>` tag:

```json
[
  {
    "image": "https://animesonlinecc.to/wp-content/uploads/2020/02/xWnUHvv5sCZtrP9TAyZ8blOedYq-300x170.jpg",
    "episodio": "Ep - 1 Episodio 1 Oct. 04, 2013",
    "slug": "golden-time-episodio-1",
    "watch": "http://localhost:3333/video/golden-time-episodio-1/watch"
  }
]
```

The `watch` URL follows the host you requested through, so it works on `localhost`, a LAN IP or a public demo domain without configuration.

### Watching a video

`GET /video/:name/:episode/watch` streams the episode through the API — just the anime name and the episode number. The name may contain spaces, capitals and accents; the episode number is never zero-padded:

```
GET http://localhost:3333/video/psyren/7/watch
GET http://localhost:3333/video/psyren/7/watch?quality=360p
```

The response is the MP4 bytes (`video/mp4`, `206 Partial Content` when a `Range` header is sent). If the requested quality doesn't exist for that episode, the best available one is served instead.

### Direct video links

`GET /video/:name/:episode` returns the direct MP4 files, one per quality:

```json
[
  {
    "quality": "720p",
    "itag": 22,
    "mime": "video/mp4",
    "duration": 1420.132,
    "url": "https://rr4---sn-abc.googlevideo.com/videoplayback?expire=1796716935&itag=22&mime=video/mp4&dur=1420.132&sig=AAA"
  },
  {
    "quality": "360p",
    "itag": 18,
    "mime": "video/mp4",
    "duration": 1420.132,
    "url": "https://rr4---sn-abc.googlevideo.com/videoplayback?expire=1796716935&itag=18&mime=video/mp4&dur=1420.132&sig=BBB"
  }
]
```

> The direct links are signed for the server's IP address and time-limited: a browser on another machine or network gets `403` from Google. To watch in a browser, use the `/watch` route instead — the API fetches the video from the same IP that signed the link and streams it back.

### Genres and search

`GET /types` lists the genres (in Portuguese, as on the origin site): `["Ação", "Artes Marciais", "Aventura", "Comédia", ...]`. Use the genre slug without accents in `/type/:genre`, e.g. `/type/comedia`, `/type/acao`. Search and browse routes return `url` (poster) and `name` per anime.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3333` | Port the API listens on |

No API key or account is required. Node.js 18+ is required when running
without Docker.

## Limitations

- **Origin dependency:** every answer is scraped live from the origin
  site. If it changes its HTML, blocks the server IP or goes down,
  routes answer `502` until the scrapers are adapted.
- **Signed links expire:** direct MP4 links are IP-bound and
  time-limited; use `/watch` for browser playback.
- **Bandwidth:** `/watch` streams each episode through this server, so
  a public deployment pays the bandwidth for every viewer. It is built
  for personal use and demos, not as a public streaming CDN.
- **Cache is per-process:** restarting the server clears it, and running
  multiple instances means multiple independent caches.

## Troubleshooting

- **`403` opening a direct MP4 link:** expected on another machine or
  network — the link was signed for the server's IP. Use `/watch`.
- **`502 origin site unavailable`:** the origin did not answer in time
  or returned an error. Retry later; check whether the origin opens
  from the same network as the server.
- **Episode not found (`404`):** check the slug format
  (`psyren-episodio-7`) or use the name/episode route
  (`/video/psyren/7/watch`).

## Development

```bash
npm test        # 61 tests, Node's built-in test runner
npm start       # API on http://localhost:3333
```

The scrapers live in `src/scraping/`, one file per route family; `index.js` wires them to Express with the cache and the `watch` links.

## Credits and license

Data is sourced from [animesonlinecc.to](https://animesonlinecc.to).
This is an educational project, not affiliated with the origin site or
with any anime studio or distributor. Licensed under the
[MIT License](LICENSE). Contributions and issues are welcome.
