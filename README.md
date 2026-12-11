# Xenon Movies

A clean, ad-free static frontend for browsing movies and TV shows using TMDB metadata and third-party embed players.

## Features

- Browse movies, series, trending, popular titles
- Search with filters
- Watchlist and continue watching (stored in browser localStorage)
- Multiple embed sources (switchable in the player)
- Settings for language, image quality, autoplay, etc.
- Responsive design (mobile + desktop)
- No ads or analytics trackers

## Quick Start

1. Clone or download this repository
2. Serve the files with any static file server (required because of CORS / module-like loading and localStorage)

   Examples:

   ```bash
   # Python
   python -m http.server 8080

   # Node (npx)
   npx serve .

   # VS Code Live Server, etc.
   ```

3. Open `http://localhost:8080` in your browser

## Configuration

Edit `js/config.js`:

```js
window.TOU_CONFIG = {
  TMDB_TOKEN: 'your_tmdb_read_access_token',  // Required – get one free at https://www.themoviedb.org/settings/api
  TMDB_API_KEY: '',                           // Optional alternative
  PLAYER_COLOR: 'e63946',
  WATCH_REGION: 'US',
  LANGUAGE: 'en-US',
  DISCORD_URL: '',                            // Optional
};
```

A working TMDB token is already included for convenience. You should replace it with your own for production use.

## Ads.txt

The repository includes an `ads.txt` file with:

```
google.com, pub-5521219086088837, DIRECT, f08c47fec0942fa0
```

## Notes

- This is a **static front-end only**. It does not host any video content.
- Playback comes from third-party embed providers listed in `js/sources.js`.
- All user data (watchlist, progress, settings) is stored in the browser.
- Images/posters are loaded from TMDB. A local SVG placeholder is used when no poster is available.
- The original site included ad scripts and Google Analytics — those have been completely removed.

## License / Disclaimer

Metadata and images from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.

All streaming content is provided by non-affiliated third parties. For copyright concerns, contact the actual providers (listed in Settings → Providers / About).


## Anime API (search backend)

The Anime mode search prefers the local **HiAnime API** in `anime-api/`.

```bash
cd anime-api
bun install
bun run dev
# http://localhost:5000/api/v2/search?keyword=rezero
```

Point the frontend at a deployed API:

```js
localStorage.setItem('ts.animeApi', 'https://YOUR-DEPLOYMENT/api/v2')
```

If the API is offline, search falls back to scraping HiAnime HTML via a CORS proxy.

## Folders

- `movies/` — Movies / TV site (delete this folder to remove movies)
- `anime/` — Anime site (delete this folder to remove anime)
  - `anime/anime-api/` — optional HiAnime API server (Bun). Not required for the static TMDB anime UI.
- `index.html` — redirects to `movies/`

### Optional anime-api

```bash
cd anime/anime-api
bun install
bun run dev
```

Open `movies/` or `anime/` directly. Mode switcher links between them.

