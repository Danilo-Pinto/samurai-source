# Samurai Source

![CI](https://github.com/Danilo-Pinto/samurai-source/actions/workflows/ci.yml/badge.svg)
![JavaScript](assets/badges/javascript.svg)
![Node](assets/badges/node.svg)
![Express](assets/badges/express.svg)
![Cheerio](assets/badges/cheerio.svg)

**Samurai Source** is a REST API for anime data, built with Node.js, Express and Cheerio (web scraping). It provides up-to-date data on episodes and anime types, anime search, and direct MP4 video links for each episode.

## Features

- Latest released episodes
- Anime genres and browsing by type
- Anime search by name
- Episode lists per anime
- Direct MP4 video links (720p and 360p) per episode

## Requirements

- Node.js (v18 or higher)
- npm (or yarn)

## Installation

To get started with the Samurai Source API, follow these steps:

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Danilo-Pinto/samurai-source.git
   ```

2. **Navigate to the project directory:**
   ```bash
   cd samurai-source
   ```

3. **Install the dependencies:**
   ```bash
   npm install
   ```

4. **Start the server:**
   ```bash
   npm start
   ```

## Endpoints

### `/episodes`

Returns the latest released episodes.

**Request Example:**
```
GET http://localhost:3333/episodes
```

**Response Example:**
```json
[
  {
    "url": "https://animesonlinecc.to/wp-content/uploads/2024/09/4PujGDMsmKPDO4bObWK2ieIj8s0-300x170.jpg",
    "name": "Hazurewaku no “Joutai Ijou Skill” de Saikyou ni Natta Ore ga Subete wo Juurin suru made Episodio 9"
  },
  ...
]
```

### `/types`

Lists all anime types accepted by the API.

**Request Example:**
```
GET http://localhost:3333/types
```

**Response Example:**
```json
[
  "Action",
  "Martial Arts",
  "Adventure",
  "Comedy",
  ...
]
```

### `/type/:source`

Returns animes of a specific type.

**Request Example:**
```
GET http://localhost:3333/type/adventure
```

**Response Example:**
```json
[
  {
    "url": "https://animesonlinecc.to/wp-content/uploads/2024/07/iuo2jor1Hya3bT1imNxEScgoh5o-185x278.jpg",
    "name": "Bye Bye, Earth"
  },
  ...
]
```

### `/search/:source`

Searches for animes by name.

**Request Example:**
```
GET http://localhost:3333/search/golden%20time
```

**Response Example:**
```json
[
  {
    "url": "https://animesonlinecc.to/wp-content/uploads/2020/02/qp4eHCZMR14dtubvzr67PZqH5fa-185x278.jpg",
    "name": "Golden Time"
  }
]
```

### `/anime/:source`

Fetches detailed information about episodes of a specific anime.

**Request Example:**
```
GET http://localhost:3333/anime/golden%20time
```

**Response Example:**
```json
[
  {
    "image": "https://animesonlinecc.to/wp-content/uploads/2020/02/xWnUHvv5sCZtrP9TAyZ8blOedYq-300x170.jpg",
    "episode": "Ep - 1 Episode 1 Oct. 04, 2013"
  },
  ...
]
```

### `/video/:source`

Returns the direct video files (MP4) for a specific episode, one per quality.

**Request Example:**
```
GET http://localhost:3333/video/psyren-episodio-7
```

**Response Example:**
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

> The video links are signed and time-limited: use them right away. Returns `404` when the episode has no video player.

### `/video/:source/watch`

Streams the episode video through the API (for example, to play it in a `<video>` tag). Use this instead of opening the direct links above: those links are signed for the server's IP address and a browser on another machine or network gets `403` from Google. Accepts an optional `?quality=720p` (default) or `?quality=360p`, and forwards `Range` requests so the player can seek.

**Request Example:**
```
GET http://localhost:3333/video/psyren-episodio-7/watch
GET http://localhost:3333/video/psyren-episodio-7/watch?quality=360p
```

**Response:** the MP4 video bytes (`video/mp4`, `206 Partial Content` when a `Range` is sent).

### `/video/:name/:episode` and `/video/:name/:episode/watch`

Same as the two routes above, but with just the anime name and the episode number instead of the full episode slug. The name may contain spaces, capitals and accents; the episode number is never zero-padded.

**Request Example:**
```
GET http://localhost:3333/video/golden-time/1
GET http://localhost:3333/video/golden-time/1/watch
GET http://localhost:3333/video/golden-time/1/watch?quality=360p
```

## Credits

Data for Samurai Source is sourced from [animesonlinecc.to](https://animesonlinecc.to). Special thanks to the team at Anime Online CC for their extensive and up-to-date anime database.

## Contributing

Contributions are welcome! If you want to help improve Samurai Source, please follow these steps:

1. Fork the repository.
2. Create a new branch (`git checkout -b feature/new-feature`).
3. Make your changes and commit (`git commit -am 'Add new feature'`).
4. Push the branch to the remote repository (`git push origin feature/new-feature`).
5. Open a pull request.

## License

This project is licensed under the [MIT License](LICENSE).

---

If you have any questions or suggestions, feel free to open an issue or contact the maintainers. Enjoy Samurai Source!

---
