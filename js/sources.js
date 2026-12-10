// Embed sources — cleaned and reordered for better reliability.
// Edit _priority to choose which sources show and in what order.
// The first source in _priority is the default.
var scheme_hex = window.TOU_CONFIG.PLAYER_COLOR;

var _priority = [
    "vidora",
    "vidstuck",
    "vidlink",
    "vixsrc",
    "vidfast",
    "vidsrc.cc",
    "cinesrc",
    "vidzee",
    "superembed",
    "vidrift",
    "vidnest",
    "cinezo",
    "primewire",
    "moviesclub",
    "aeon-watch",
    "vidy"          // moved last – currently triggers unlimitadblocker.pro errors
]

/* =========================================================
   key       id used by _priority above and the saved "Default source"
   label     name shown in the source picker
   movie     URL template for movies
   tv        URL template for episodes
   progress  optional: added to the URL when there's a saved position to
             resume from. {t} = seconds. Only players that report progress
             back to the page need it.
   ads       optional: false = no ads (used by the ad-free filter below)

   Placeholders in movie / tv:
     {id}     TMDB id               {imdb}   IMDb id (tt1234567)
     {s} {e}  season / episode      {color}  theme colour hex, no #
   ========================================================= */
var EMBEDS = [
    {
        key: "vidlink",
        label: "vidlink",
        movie: "https://vidlink.pro/movie/{id}?primaryColor={color}&autoplay=false&poster=true&title=true&nextbutton=false",
        tv: "https://vidlink.pro/tv/{id}/{s}/{e}?primaryColor={color}&autoplay=false&poster=true&title=true&nextbutton=false",
    },
    {
        key: "superembed",
        label: "superembed",
        movie: "https://multiembed.mov/?tmdb=1&video_id={id}",
        tv: "https://multiembed.mov/?tmdb=1&video_id={id}&s={s}&e={e}",
    },
    {
        key: "moviesclub",
        label: "moviesclub",
        movie: "https://moviesapi.club/movie/{id}",
        tv: "https://moviesapi.club/tv/{id}-{s}-{e}",
    },
    {
        key: "primewire",
        label: "primewire",
        movie: "https://primewire.mov/embed/movie?tmdb={id}",
        tv: "https://primewire.mov/embed/tv?tmdb={id}&season={s}&episode={e}",
    },
    {
        key: "aeon-watch",
        label: "aeon-watch",
        movie: "https://thisiscinema.pages.dev/?version=v5&type=movie&id={id}&poster=true&autoPlay=false",
        tv: "https://thisiscinema.pages.dev/?version=v5&type=tv&id={id}&season={s}&episode={e}&poster=true&autoPlay=false",
    },
    {
        key: "vidfast",
        label: "vidfast",
        movie: "https://vidfast.pro/movie/{id}?autoPlay=false&title=true&poster=true&nextButton=false&autoNext=false&theme={color}",
        tv: "https://vidfast.pro/tv/{id}/{s}/{e}?autoPlay=false&title=true&poster=true&nextButton=false&autoNext=false&theme={color}",
    },
    {
        key: "vixsrc",
        label: "vixsrc",
        movie: "https://vixsrc.to/movie/{id}?primaryColor={color}",
        tv: "https://vixsrc.to/tv/{id}/{s}/{e}?primaryColor={color}",
    },
    {
        key: "vidnest",
        label: "vidnest",
        movie: "https://vidnest.fun/movie/{id}",
        tv: "https://vidnest.fun/tv/{id}/{s}/{e}",
    },
    {
        key: "cinesrc",
        label: "cinesrc",
        movie: "https://cinesrc.st/embed/movie/{id}?color=%23{color}",
        tv: "https://cinesrc.st/embed/tv/{id}?s={s}&e={e}&color=%23{color}",
    },
    {
        key: "fmovies",
        label: "fmovies",
        movie: "https://www.fmovies.gd/watch/movie/{id}",
        tv: "https://www.fmovies.gd/watch/tv/{id}/{s}/{e}",
    },
    {
        key: "vidzee",
        label: "vidzee",
        movie: "https://player.vidzee.wtf/embed/movie/{id}",
        tv: "https://player.vidzee.wtf/embed/tv/{id}/{s}/{e}",
    },
    {
        key: "vidsrc.cc",
        label: "vidsrc.cc",
        movie: "https://vidsrc.cc/v2/embed/movie/{id}",
        tv: "https://vidsrc.cc/v2/embed/tv/{id}/{s}/{e}",
    },
    {
        key: "vidy",
        label: "vidy",
        movie: "https://www.vidy.st/movie/{id}?color={color}&autoplay=true&nextEpisode=false&episodeSelector=false&autoplayNextEpisode=false",
        tv: "https://www.vidy.st/tv/{id}/{s}/{e}?color={color}&autoplay=true&nextEpisode=false&episodeSelector=false&autoplayNextEpisode=false",
        progress: "&progress={t}",
    },
    {
        key: "vidrift",
        label: "vidrift",
        movie: "https://embed.vidrift.net/embed/movie/{id}?brandColor={color}&hide=next,episodes",
        tv: "https://embed.vidrift.net/embed/tv/{id}/{s}/{e}?brandColor={color}&hide=next,episodes",
    },
    {
        key: "vidstuck",
        label: "vidstuck",
        movie: "https://vidstuck.cc/embed/movie/{id}?loading=2&color={color}&overlay=true&back=false",
        tv: "https://vidstuck.cc/embed/tv/{id}/{s}/{e}?loading=2&color={color}&overlay=true&back=false&nextEpisode=false&episodeSelector=false&autoplayNextEpisode=false",
        progress: "&progress={t}",
    },
    {
        key: "vidora",
        label: "vidora",
        movie: "https://vidora.ac/movie/{id}?primaryColor={color}&autoplay=true&title=true&poster=true&nextbutton=false",
        tv: "https://vidora.ac/tv/{id}/{s}/{e}?primaryColor={color}&autoplay=true&title=true&poster=true&nextbutton=false",
        progress: "&startAt={t}",
    },
    {
        key: "cinezo",
        label: "cinezo",
        movie: "https://player.cinezo.live/embed/movie/{id}?primarycolor={color}&autoplay=true&poster=true&chromecast=false&download=false&setting=false&pip=true&servericon=true",
        tv: "https://player.cinezo.live/embed/tv/{id}/{s}/{e}?primarycolor={color}&autoplay=true&poster=true&chromecast=false&download=false&setting=false&pip=true&servericon=true",
    },
]

/* Fill a source's template for this movie / episode */
function embedUrl(cfg, meta, isTv) {
    const template = isTv ? cfg.tv : cfg.movie
    if (!template || meta.tmdbId == null) return null
    const values = { id: meta.tmdbId, imdb: meta.imdbId || "", s: meta.season, e: meta.episode, color: scheme_hex }
    let url = template.replace(/\{(id|imdb|s|e|color)\}/g, (_, k) => encodeURIComponent(String(values[k] ?? "")))
    const t = Math.floor(Number(meta.progress != null ? meta.progress : meta.startAt) || 0)
    if (cfg.progress && t > 0) {
        let add = cfg.progress.replaceAll("{t}", String(t))
        const hash = url.indexOf("#")
        const fragment = hash >= 0 ? url.slice(hash) : ""
        if (hash >= 0) url = url.slice(0, hash)
        if (add.startsWith("&") && !url.includes("?")) add = "?" + add.slice(1)
        url += add + fragment
    }
    return url
}

// What TouStream's player, Settings and provider list read:
// { name, label, contact, domain, ads, progress, movie(meta), series(meta) }
const originOf = (t) => { try { return new URL(String(t).replace(/\{[a-z]+\}/g, '1')).origin; } catch { return ''; } };
const SOURCES = _priority
    .map((key) => EMBEDS.find((cfg) => cfg.key === key))
    .filter(Boolean)
    .map((cfg) => {
        const contact = originOf(cfg.movie || cfg.tv);
        return {
            name: cfg.key, label: cfg.label, contact,
            domain: contact ? new URL(contact).hostname.replace(/^(www|player|embed)\./, '') : '',
            ads: cfg.ads !== false, progress: cfg.progress || null,
            movie: cfg.movie ? (meta) => embedUrl(cfg, meta, false) : undefined,
            series: cfg.tv ? (meta) => embedUrl(cfg, meta, true) : undefined,
        };
    });
