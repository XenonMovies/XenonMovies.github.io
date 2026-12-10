# HiAnime API (for TouStream Anime mode)

This is the unofficial HiAnime scraper API used by TouStream's Anime search.

## Run locally

```bash
cd anime-api
bun install
bun run dev
# API: http://localhost:5000/api/v2
```

Search example:
```
GET http://localhost:5000/api/v2/search?keyword=rezero&page=1
```

## Deploy (recommended: Vercel)

1. Push `anime-api` as its own repo (or deploy this folder)
2. Import into Vercel
3. Deploy
4. Set the public URL in Anime search config (see below)

## Point TouStream at your API

On the Anime page console, or in `anime/js/main.js`:

```js
localStorage.setItem('ts.animeApi', 'https://YOUR-API.vercel.app/api/v2')
```

Default is `http://localhost:5000/api/v2`.
