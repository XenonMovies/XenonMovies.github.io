(function () {
  'use strict';
  const Tou = (window.Tou = {});
  const CFG = window.TOU_CONFIG;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lsGet = (k, fb) => { try { const v = localStorage.getItem(k); return v == null ? fb : JSON.parse(v); } catch { return fb; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  Tou.esc = esc;
  Tou.lsGet = lsGet;
  Tou.lsSet = lsSet;

  const TMDB_BASE = 'https://api.themoviedb.org/3';
  const IMG = 'https://image.tmdb.org/t/p/';
  const cache = new Map();

  function tmdb(endpoint, params = {}) {
    const url = new URL(TMDB_BASE + endpoint);
    const lang = (Tou.settings && Tou.settings.language && Tou.settings.language()) || CFG.LANGUAGE || 'en-US';
    url.searchParams.set('language', lang);
    for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) url.searchParams.set(k, String(v));
    const headers = { Accept: 'application/json' };
    if (CFG.TMDB_TOKEN) headers.Authorization = 'Bearer ' + CFG.TMDB_TOKEN;
    else if (CFG.TMDB_API_KEY) url.searchParams.set('api_key', CFG.TMDB_API_KEY);
    const key = url.toString();
    if (cache.has(key)) return cache.get(key);
    const p = fetch(key, { headers }).then((r) => {
      if (!r.ok) throw new Error('TMDB ' + r.status);
      return r.json();
    });
    cache.set(key, p);
    p.catch(() => cache.delete(key));
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return p;
  }

  Tou.tmdb = tmdb;
  Tou.tmdbClear = () => cache.clear();
  Tou.poster = (p, size = 'w342') => {
    if (!p) return 'images/no-poster.svg';
    const q = Tou.settings ? Tou.settings.imageQuality() : 'medium';
    return IMG + (q === 'high' ? 'original' : q === 'low' ? 'w200' : 'w500') + p;
  };
  Tou.backdrop = (p, size = 'w1280') => {
    if (!p) return '';
    const q = Tou.settings ? Tou.settings.imageQuality() : 'medium';
    return IMG + (q === 'high' ? 'original' : q === 'low' ? 'w300' : 'w1280') + p;
  };
  Tou.logo = (p) => IMG + 'w92' + p;
  Tou.image = (p, size = 'w500') => (p ? IMG + size + p : '');
  Tou.titleOf = (i) => i.title || i.name || 'Unknown';
  Tou.yearOf = (i) => (i.release_date || i.first_air_date || '').slice(0, 4);
  Tou.isPerson = (i) => i.media_type === 'person';
  const pad2 = (n) => String(n).padStart(2, '0');
  const asDay = (value) => {
    if (value == null || value === '') return null;
    if (value instanceof Date) return new Date(value.getFullYear(), value.getMonth(), value.getDate());
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  };
  Tou.asDay = asDay;
  Tou.dayKey = (value) => {
    const d = asDay(value);
    return d ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` : '';
  };
  Tou.addDays = (value, n) => {
    const d = asDay(value) || asDay(new Date());
    d.setDate(d.getDate() + n);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  };
  Tou.todayKey = () => Tou.dayKey(new Date());
  Tou.future = (date) => {
    const key = Tou.dayKey(date);
    return !!key && key > Tou.todayKey();
  };
  Tou.fmtDate = (date, opts) => {
    const d = asDay(date);
    return d ? d.toLocaleDateString(undefined, opts || { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  };
  Tou.userRegion = () => {
    try {
      const region = new Intl.Locale(navigator.language).region;
      if (region) return region;
    } catch {}
    return CFG.WATCH_REGION || 'US';
  };
  Tou.releaseDate = (item, region) => {
    if (!item) return '';
    const results = item.release_dates && item.release_dates.results;
    if (!results || !results.length) return item.release_date || '';
    const place = region || Tou.userRegion();
    const block = results.find((x) => x.iso_3166_1 === place)
      || results.find((x) => x.iso_3166_1 === CFG.WATCH_REGION)
      || results.find((x) => x.iso_3166_1 === 'US');
    if (!block) return item.release_date || '';
    const dates = (block.release_dates || [])
      .map((x) => ({ type: x.type, date: String(x.release_date || '').slice(0, 10) }))
      .filter((x) => x.date);
    const theatrical = dates.filter((x) => x.type === 3).sort((a, b) => a.date.localeCompare(b.date))[0]
      || dates.filter((x) => x.type === 2).sort((a, b) => a.date.localeCompare(b.date))[0];
    return theatrical ? theatrical.date : (item.release_date || '');
  };
  Tou.episodeAirDate = (showId, ep) => (ep && ep.air_date) || '';
  Tou.langName = (code) => {
    if (!code) return '';
    try { return new Intl.DisplayNames([Tou.settings.language()], { type: 'language' }).of(code) || code.toUpperCase(); }
    catch { return code.toUpperCase(); }
  };

  Tou.detailHref = (item, isTv) => '#/' + (item.media_type === 'tv' || isTv ? 'tv' : 'movie') + '/' + item.id;
  Tou.watchHref = (id, isTv, s = 1, e = 1, src) =>
    (isTv ? `#/watch/tv/${id}/${s}/${e}` : `#/watch/movie/${id}`) + (src ? '?src=' + encodeURIComponent(src) : '');

  const WL = 'ts_watchlist';
  const listeners = new Set();
  const emit = () => listeners.forEach((l) => l());
  Tou.onStoreChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  Tou.wl = {
    all: () => lsGet(WL, []) || [],
    has: (id) => Tou.wl.all().some((x) => x.id == id),
    add(item, isTv) {
      const list = Tou.wl.all();
      if (list.some((x) => x.id == item.id)) return;
      list.unshift({
        id: item.id, title: item.title || item.name, poster_path: item.poster_path, backdrop_path: item.backdrop_path,
        vote_average: item.vote_average, overview: item.overview, release_date: item.release_date || item.first_air_date,
        media_type: isTv ? 'tv' : 'movie', added: Date.now(),
      });
      lsSet(WL, list); emit();
    },
    remove(id) { lsSet(WL, Tou.wl.all().filter((x) => x.id != id)); emit(); },
    toggle(item, isTv) {
      if (Tou.wl.has(item.id)) { Tou.wl.remove(item.id); return false; }
      Tou.wl.add(item, isTv);
      return true;
    },
    clear() { lsSet(WL, []); emit(); },
  };

  const CW = 'ts_continue';
  Tou.cw = {
    map: () => lsGet(CW, {}) || {},
    get: (id) => Tou.cw.map()[id],
    list: () => Object.values(Tou.cw.map()).sort((a, b) => b.updatedAt - a.updatedAt),
    set(item, isTv, season, episode) {
      const d = Tou.cw.map();
      d[item.id] = {
        id: item.id, title: item.title || item.name, poster_path: item.poster_path, backdrop_path: item.backdrop_path,
        overview: item.overview, vote_average: item.vote_average, release_date: item.release_date || item.first_air_date,
        media_type: isTv ? 'tv' : 'movie', season: isTv ? season : null, episode: isTv ? episode : null, updatedAt: Date.now(),
      };
      lsSet(CW, d); emit();
    },
    remove(id) { const d = Tou.cw.map(); delete d[id]; lsSet(CW, d); emit(); },
    clear() { lsSet(CW, {}); emit(); },
  };

  const WT = 'ts_watched';
  const watchers = () => Tou.watched.all();
  Tou.watched = {
    all: () => lsGet(WT, {}) || {},
    has: (key) => !!Tou.watched.all()[key],
    movieKey: (id) => 'm-' + id,
    episodeKey: (id, s, e) => `e-${id}-${s}-${e}`,
    isMovie: (id) => Tou.watched.has('m-' + id),
    isEpisode: (id, s, e) => Tou.watched.has(`e-${id}-${s}-${e}`),
    setMany(keys, on) {
      const d = watchers();
      (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (on) d[k] = 1; else delete d[k]; });
      lsSet(WT, d); emit();
    },
    toggle(key) {
      const d = watchers();
      if (d[key]) delete d[key]; else d[key] = 1;
      lsSet(WT, d); emit();
      return !!d[key];
    },
    toggleMany(keys, on) { Tou.watched.setMany(keys, on); },
    clear() { lsSet(WT, {}); emit(); },
    count: () => Object.keys(Tou.watched.all()).length,
  };

  const progKey = (id, isTv, s, e) => (isTv ? `progress_tv_${id}_s${s}_e${e}` : `progress_movie_${id}`);
  Tou.progress = {
    get(id, isTv, s, e) {
      const p = lsGet(progKey(id, isTv, s, e), null);
      if (!p) return null;
      let duration = Number(p.duration), time = Number(p.time);
      if (duration > 1e5) { duration /= 1000; time /= 1000; }
      return duration > 0 ? { duration, time } : null;
    },
    set(id, isTv, s, e, time, duration) { lsSet(progKey(id, isTv, s, e), { time, duration, updatedAt: Date.now() }); },
    left(p) { if (!p) return null; const l = p.duration - p.time; return l <= 0 ? 0 : l; },
    fmt(sec) {
      if (sec == null) return '';
      sec = Math.max(0, Math.floor(sec));
      const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
      return h ? `${h}h ${m}m left` : m ? `${m}m left` : `${sec % 60}s left`;
    },
  };

  const getPref = (k, fb) => {
    try { const v = localStorage.getItem('ts_' + k); return v == null ? fb : v; } catch { return fb; }
  };
  const setPref = (k, v) => {
    try { if (v == null || v === '') localStorage.removeItem('ts_' + k); else localStorage.setItem('ts_' + k, String(v)); } catch {}
  };
  const getBool = (k, fb = false) => {
    const v = getPref(k, null);
    return v == null ? fb : v === '1';
  };
  const setBool = (k, v) => setPref(k, v ? '1' : '');

  Tou.DESKTOP_RELEASES = 'https://github.com/voucan/toustream-desktop/releases/latest';

  Tou.settings = {
    get: getPref,
    set: setPref,
    getBool,
    setBool,
    defaultSource: () => getPref('default_source', ''),
    setDefaultSource: (n) => setPref('default_source', n),
    imageQuality: () => getPref('image_quality', 'medium'),
    setImageQuality: (v) => setPref('image_quality', v),
    language: () => getPref('language', CFG.LANGUAGE || 'en-US'),
    setLanguage: (v) => setPref('language', v),
    hideUnreleased: () => getBool('hide_unreleased', false),
    hideSpoilers: () => getBool('hide_spoilers', false),
    autoplay: () => getBool('autoplay', true),
    autoWatched: () => getBool('auto_watched', false),
    welcomeDismissed: () => getBool('welcome_dismissed', false),
    theaterDismissed: () => getBool('theater_dismissed', false),
  };

  Tou.sourcesFor = (kind) => SOURCES.filter((s) => typeof s[kind === 'tv' ? 'series' : 'movie'] === 'function');
  Tou.pickSource = (kind, wanted) => {
    const list = Tou.sourcesFor(kind);
    return list.find((s) => s.name === wanted) || list.find((s) => s.name === Tou.settings.defaultSource()) || list[0] || null;
  };
  // Ported from Showman's player: dig playback progress out of whatever shape
  // an embed posts (strings, nested objects, Vidy/Vidstuck/Vidora formats).
  // Returns { cur, dur, id, season, episode, ended } or null.
  Tou.readPlayerMsg = (data) => {
    let o = data;
    if (typeof o === 'string') { try { o = JSON.parse(o); } catch { return null; } }
    if (!o || typeof o !== 'object') return null;
    let found = null, ended = false;
    const walk = (x, depth) => {
      if (!x || typeof x !== 'object' || depth > 4) return;
      if (x.event === 'ended' || x.type === 'ended') ended = true;
      if (!found) {
        let cur = [x.currentTime, x.current_time, x.timestamp, x.position, x.time].find((v) => typeof v === 'number' && isFinite(v));
        let dur = [x.duration, x.total].find((v) => typeof v === 'number' && isFinite(v));
        if (dur > 1e5) { dur /= 1000; if (cur != null) cur /= 1000; } // milliseconds
        if (cur != null && dur > 0 && cur <= dur * 1.05) found = { cur: Math.min(cur, dur), dur, id: x.mediaId ?? x.tmdbId ?? x.id, season: x.season, episode: x.episode };
      }
      for (const v of Object.values(x)) if (v && typeof v === 'object') walk(v, depth + 1);
    };
    walk(o, 0);
    if (found) found.ended = ended;
    else if (ended) found = { ended: true };
    return found;
  };
  Tou.sourceURL = (src, meta) => src[meta.type === 'tv' ? 'series' : 'movie'](meta);

  Tou.providerLinks = () => (typeof SOURCES !== 'undefined' ? SOURCES : []).map((s) => {
    const url = s.contact || '';
    let label = s.domain || '';
    if (!label && url) { try { label = new URL(url).hostname.replace(/^www\./, ''); } catch {} }
    return { name: s.name, label: label || s.name, url };
  });
  Tou.providerLinksHTML = () => `<span class="provider-links">${Tou.providerLinks().map((p) => (p.url
   ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.label)}</a>`
   : `<span>${esc(p.label)}</span>`)).join(', ')}</span>`;

  Tou.footerHTML = () => {
   return `<div class="footer-inner">
      <div class="footer-brand">Xenon Movies</div>
      <p>All content is provided by non-affiliated third parties.</p>
      <p class="footer-links"><a href="#" data-open-info>About &amp; legal</a> <span>·</span> <a href="#" data-open-settings>Settings</a> <span>·</span> <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a></p>
   </div>`;
  };

  let toastTimer;
  Tou.toast = (msg, type = 'success', icon = 'circle-check') => {
    const el = document.getElementById('sync-toast');
    el.className = `sync-toast-show sync-toast--${type}`;
    el.innerHTML = `<i class="fas fa-${icon}"></i> ${esc(msg)}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.className = ''), 3000);
  };

  let activeModal = null;
  Tou.modalOpen = () => !!activeModal;
  Tou.closeModal = () => { if (activeModal) activeModal.close(); };
  Tou.modal = (html, opts = {}) => {
    Tou.closeModal();
    const lastFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay ts-modal-overlay open';
    overlay.innerHTML = `<div class="modal ts-modal${opts.className ? ' ' + esc(opts.className) : ''}" role="dialog" aria-modal="true" aria-label="${esc(opts.label || 'Dialog')}">
      <button class="modal-close" type="button" data-close aria-label="Close"><i class="fas fa-xmark"></i></button>
      <div class="modal-body">${html}</div></div>`;
    document.body.appendChild(overlay);
    document.body.classList.add('modal-open');
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    };
    const close = () => {
      if (!activeModal) return;
      activeModal = null;
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      document.body.classList.remove('modal-open');
      if (opts.onClose) { try { opts.onClose(overlay); } catch {} }
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay || e.target.closest('[data-close]')) close();
    });
    document.addEventListener('keydown', onKey);
    activeModal = { overlay, el: overlay, close };
    requestAnimationFrame(() => {
      const focusable = overlay.querySelector('.modal-body button, .modal-body [href], .modal-body select, .modal-body input');
      if (focusable) focusable.focus({ preventScroll: true });
    });
    return activeModal;
  };

  Tou.card = (item, isTv) => {
    if (Tou.isPerson(item)) return '';
    const tv = item.media_type === 'tv' || !!isTv;
    const rating = item.vote_average ? Number(item.vote_average).toFixed(1) : '—';
    const cw = Tou.cw.get(item.id);
    let badges = '';
    if (cw && cw.media_type === (tv ? 'tv' : 'movie')) {
      badges += `<div class="cw-badge">${tv ? `S${cw.season} E${cw.episode}` : 'Resume'}</div>`;
    }
    if (!tv && Tou.watched.isMovie(item.id)) badges += '<div class="watched-badge" title="Watched"><i class="fas fa-check"></i></div>';
    return `<a class="movie-card" href="${Tou.detailHref(item, tv)}">${badges}<div class="movie-card-overlay"></div>
      <img src="${Tou.poster(item.poster_path)}" alt="${esc(Tou.titleOf(item))}" loading="lazy">
      <div class="movie-card-info"><div class="movie-card-title">${esc(Tou.titleOf(item))}</div>
      <div class="movie-card-meta"><span class="movie-card-rating">★ ${rating}</span><span>${Tou.yearOf(item)}</span><span>${tv ? 'TV' : 'Movie'}</span></div></div></a>`;
  };
  Tou.skeletons = (n) => Array.from({ length: n }, () => '<div class="movie-card"><div class="skeleton" style="height:240px;border-radius:10px"></div></div>').join('');
  Tou.empty = (msg, icon = 'film') => `<div class="empty-state"><i class="fas fa-${icon}"></i><p>${esc(msg)}</p></div>`;

  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && !t.dataset.failed && !t.dataset.nofallback) { t.dataset.failed = '1'; t.src = 'images/no-poster.svg'; }
  }, true);

  Tou.row = (parent, ctx, { title, endpoint, params = {}, isTv, filter }) => {
    const el = document.createElement('div');
    el.className = 'movie-list-container';
    el.innerHTML = `<h1 class="movie-list-title">${esc(title)}</h1>
      <div class="movie-list-wrapper"><i class="arrow arrow-left fas fa-chevron-left"></i>
      <div class="movie-list">${Tou.skeletons(10)}</div><i class="arrow arrow-right fas fa-chevron-right"></i></div>`;
    parent.appendChild(el);
    const wrap = el.querySelector('.movie-list-wrapper');
    const list = el.querySelector('.movie-list');
    let page = 0, busy = false, done = false, first = true;

    async function more() {
      if (busy || done || !ctx.alive()) return;
      busy = true; page++;
      try {
        const d = await tmdb(endpoint, { ...params, page });
        if (!ctx.alive()) return;
        let res = (d.results || []).filter((x) => !Tou.isPerson(x));
        if (filter) res = res.filter(filter);
        if (first) { list.innerHTML = ''; first = false; }
        list.insertAdjacentHTML('beforeend', res.map((x) => Tou.card(x, isTv)).join(''));
        if (!list.children.length) list.innerHTML = Tou.empty('Nothing found.');
        if (page >= (d.total_pages || 1) || !res.length) done = true;
      } catch {
        if (first) { list.innerHTML = Tou.empty('Could not load.', 'circle-exclamation'); first = false; }
        done = true;
      } finally { busy = false; }
    }

    list.addEventListener('scroll', () => {
      wrap.classList.toggle('scrolled', list.scrollLeft > 10);
      if (list.scrollWidth - (list.scrollLeft + wrap.clientWidth) < 1200) more();
    }, { passive: true });
    el.querySelector('.arrow-left').onclick = () => list.scrollBy({ left: -560, behavior: 'smooth' });
    el.querySelector('.arrow-right').onclick = () => list.scrollBy({ left: 560, behavior: 'smooth' });

    const io = new IntersectionObserver((ents) => {
      if (ents.some((x) => x.isIntersecting)) { io.disconnect(); more(); }
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    ctx.onCleanup(() => io.disconnect());
    return el;
  };

  Tou.infiniteScroll = (ctx, onMore, margin = 1200) => {
    const check = () => {
      if (!window.innerHeight) return;
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - margin) onMore();
    };
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check, { passive: true });
    const t = setInterval(check, 500);
    ctx.onCleanup(() => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
      clearInterval(t);
    });
  };



  // ------------------------------------------------------------------
  // Anti-redirect / anti-popup protection for third-party embeds
  // ------------------------------------------------------------------
  // Many embed players try to steal clicks and send the top window to an
  // ad page. We harden the main page + sandboxed iframe against that.

  const _open = window.open.bind(window);
  window.open = function (url, target, features) {
    console.warn('[Xenon Movies] Blocked window.open →', url);
    return null;
  };


  /* ---------- Built-in popup / redirect shield (not a full adblocker) ----------
     Browser extensions can filter network requests inside third-party players.
     A website cannot. This layer only hardens *our* page: popups, some redirects,
     and common malware interstitial hostnames when they try to escape the iframe. */
  const XenonShield = (() => {
    const BLOCK_HOST = /(?:doubleclick|googlesyndication|googletagmanager|googleadservices|adservice|adnxs|adsafeprotected|advertising|popads|popcash|propellerads|taboola|outbrain|mgid|revcontent|exoclick|exosrv|clickadu|adsterra|ad-maven|adexchange|trafficfactory|adblur|unlimitadblocker|clear-vine|adblock[.-]?download|chrome\.google\.com\/webstore)/i;
    let blocked = 0;
    const mark = (why, url) => {
      blocked += 1;
      try { console.warn('[XenonShield]', why, url || ''); } catch (_) {}
    };
    // already replaced window.open above — wrap again to host-filter
    const prevOpen = window.open;
    window.open = function (url, target, features) {
      try {
        const u = String(url || '');
        if (!u || u === 'about:blank') return null;
        if (BLOCK_HOST.test(u)) { mark('popup-host', u); return null; }
        mark('popup', u);
      } catch (_) {}
      return null;
    };
    // Block assign/replace to known ad hosts from our page scripts
    try {
      const desc = Object.getOwnPropertyDescriptor(Location.prototype, 'href');
      // cannot reliably redefine location.href in all browsers; skip
    } catch (_) {}
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest && e.target.closest('a[target="_blank"]');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (BLOCK_HOST.test(href)) {
        e.preventDefault();
        e.stopPropagation();
        mark('click-out', href);
      }
    }, true);
    return {
      blockedCount: () => blocked,
      isBlockedHost: (url) => BLOCK_HOST.test(String(url || '')),
    };
  })();
  T.XenonShield = XenonShield;


  // Block programmatic top-level navigations that some embeds attempt
  try {
    const loc = window.location;
    const originalAssign = loc.assign.bind(loc);
    const originalReplace = loc.replace.bind(loc);
    loc.assign = function (url) {
      if (Tou._watchGuard) {
        console.warn('[Xenon Movies] Blocked location.assign →', url);
        return;
      }
      return originalAssign(url);
    };
    loc.replace = function (url) {
      if (Tou._watchGuard) {
        console.warn('[Xenon Movies] Blocked location.replace →', url);
        return;
      }
      return originalReplace(url);
    };
  } catch (_) { /* some browsers make Location methods non-configurable */ }

  Tou._watchGuard = false;
  Tou._watchHref = null;
  Tou.setWatchGuard = (on) => {
    Tou._watchGuard = !!on;
    Tou._watchHref = on ? location.href : null;
  };

  // If something still manages to change the hash/href while watching, bounce back
  window.addEventListener('hashchange', () => {
    if (!Tou._watchGuard || !Tou._watchHref) return;
    // Allow intentional in-app navigation (source switch updates ?src=)
    const next = location.href;
    const wasWatch = /#\/watch\//.test(Tou._watchHref);
    const isWatch = /#\/watch\//.test(next);
    if (wasWatch && !isWatch) {
      console.warn('[Xenon Movies] Restoring watch URL after redirect attempt');
      history.replaceState(history.state, '', Tou._watchHref);
    } else {
      Tou._watchHref = next;
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (!Tou._watchGuard) return;
    e.preventDefault();
    e.returnValue = '';
  });

  // When an embed opens a popup, the main window often loses focus (blur).
  // Immediately reclaim focus so the user stays on the player.
  let blurTimer = null;
  window.addEventListener('blur', () => {
    if (!Tou._watchGuard) return;
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      try { window.focus(); } catch (_) {}
      // Close any auxiliary windows we can still reach
      try { if (window.opener) window.focus(); } catch (_) {}
    }, 50);
  });

  // Kill common ad-redirect link patterns if they appear on the main document
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (/unlimitadblocker|popads|propeller|adsterra|clickadu|trafficjunky|doubleclick|adnxs|exoclick|adcash/i.test(href)) {
      e.preventDefault();
      e.stopPropagation();
      console.warn('[Xenon Movies] Blocked ad link:', href);
    }
  }, true);

  // Stop middle-click / ctrl-click from opening ad tabs on suspicious links
  document.addEventListener('auxclick', (e) => {
    const a = e.target.closest && e.target.closest('a');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (/unlimitadblocker|popads|propeller|adsterra|clickadu|trafficjunky/i.test(href)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

})();
