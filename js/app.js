(function () {
  'use strict';
  const T = window.Tou;
  const P = T.pages;

  const ROUTES = [
    ['/', P.home],
    ['/movies', P.browse('movie')],
    ['/series', P.browse('tv')],
    ['/popular', P.grid('popular')],
    ['/search', P.search],
    ['/watchlist', P.watchlist],
    ['/calendar', P.calendar],
    ['/download', P.download],
    ['/movie/:id', P.detail('movie')],
    ['/tv/:id', P.detail('tv')],
    ['/watch/movie/:id', P.watch('movie')],
    ['/watch/tv/:id/:season/:episode', P.watch('tv')],
  ].map(([pattern, render]) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$');
    return { re, keys, render };
  });

  const app = document.getElementById('app');
  let cleanups = [];
  let token = 0;
  let depth = 0;

  function parse() {
    const raw = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = raw.split('?');
    return { path: path || '/', query: new URLSearchParams(qs || '') };
  }

  function render() {
    cleanups.forEach((fn) => { try { fn(); } catch {} });
    cleanups = [];
    const my = ++token;
    const ctx = { alive: () => my === token, onCleanup: (fn) => cleanups.push(fn) };
    const { path, query } = parse();

    let match = null;
    for (const r of ROUTES) {
      const m = path.match(r.re);
      if (m) { match = { r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) }; break; }
    }
    document.title = 'Xenon Movies';
    document.body.style.overflow = '';
    T.closeModal();
    if (T.closeSearch) T.closeSearch();
    app.innerHTML = '';
    window.scrollTo(0, 0);
    setActiveNav(path);
    closeDrawer();
    try {
      (match ? match.r.render : P.notFound)(app, ctx, match ? match.params : {}, query);
    } finally {
      maybeWelcome();
    }
  }

  T.replace = (hash) => {
    history.replaceState(history.state, '', hash);
    render();
  };

  T.back = (fallback = '#/') => {
    if (depth <= 0) return T.replace(fallback);
    const before = location.hash;
    history.back();

    setTimeout(() => { if (location.hash === before) T.replace(fallback); }, 350);
  };

  window.addEventListener('hashchange', () => {

    if (history.state && history.state.tsDepth != null) depth = history.state.tsDepth;
    else { depth++; history.replaceState({ tsDepth: depth }, ''); }
    render();
  });
  history.replaceState({ tsDepth: 0 }, '');

  const NAV = [
    ['#/', 'Home', 'fa-house'],
    ['#/movies', 'Movies', 'fa-film'],
    ['#/series', 'Series', 'fa-tv'],
    ['#/popular', 'Popular', 'fa-fire'],
    ['#/calendar', 'Calendar', 'fa-calendar-days'],
  ];
  const discord = window.TOU_CONFIG.DISCORD_URL;
  document.getElementById('nav').innerHTML = `
    <div class="nb">
      <a href="#/" class="nb-brand"><i class="fa-solid fa-play"></i><span class="nb-logo">Xenon Movies</span></a>
      <div class="mode-switch" title="Switch library">
        <a class="mode-switch-btn active" href="#/"><i class="fas fa-film"></i><span>Movies</span></a>
        <a class="mode-switch-btn" href="anime/"><i class="fas fa-dragon"></i><span>Anime</span></a>
      </div>
      <div class="nb-sep"></div>
      <ul class="nb-links">${NAV.map(([h, l, i]) => `<li><a href="${h}" data-nav="${h}"><i class="fas ${i}"></i> ${l}</a></li>`).join('')}</ul>
      <div class="nb-right">
        <button class="nb-btn" type="button" data-open-search title="Search"><i class="fas fa-magnifying-glass"></i></button>
        <button class="nb-btn" id="surprise" type="button" title="Surprise me"><i class="fas fa-shuffle"></i></button>
        <a href="#/watchlist" class="nb-btn" data-nav="#/watchlist" title="Watchlist"><i class="fas fa-bookmark"></i><span class="nb-wl-badge" id="wl-badge" hidden></span></a>
        <a href="#/download" class="nb-btn nb-dl" data-nav="#/download" title="Download the desktop app"><i class="fas fa-download"></i></a>
        ${discord ? `<div class="nb-sep nb-desktop-only"></div><a class="nb-btn nb-desktop-only" href="${T.esc(discord)}" target="_blank" rel="noopener" title="Discord"><i class="fab fa-discord"></i></a>` : ''}
        <div class="nb-sep"></div>
        <button class="nb-btn nb-desktop-only" type="button" data-open-info title="About & legal"><i class="fas fa-circle-info"></i></button>
        <button class="nb-btn accent" type="button" data-open-settings title="Settings"><i class="fa-solid fa-gear" style="font-size:17px"></i></button>
        <button class="nb-hamburger" id="burger" aria-label="Open menu" aria-expanded="false"><i class="fas fa-bars"></i></button>
      </div>
    </div>
    <nav class="mobile-drawer" id="drawer" aria-label="Mobile navigation">
      <a href="anime/" class="drawer-mode-anime"><i class="fas fa-dragon"></i> Switch to Anime</a>
      <div class="mobile-drawer-divider"></div>
      ${NAV.map(([h, l, i]) => `<a href="${h}" data-nav="${h}"><i class="fas ${i}"></i> ${l}</a>`).join('')}
      <a href="#/watchlist" data-nav="#/watchlist"><i class="fas fa-bookmark"></i> Watchlist</a>
      <a href="#" id="surpriseMobile"><i class="fas fa-shuffle"></i> Surprise me</a>
      <a href="#" data-open-search><i class="fas fa-magnifying-glass"></i> Search</a>
      <a href="#" data-open-info><i class="fas fa-circle-info"></i> About &amp; legal</a>
      <a href="#" data-open-settings><i class="fa-solid fa-gear"></i> Settings</a>
      <div class="mobile-drawer-divider"></div><div class="mobile-drawer-bottom"><a href="#/download" data-nav="#/download"><i class="fas fa-download"></i> Download app</a>${discord ? `<a href="${T.esc(discord)}" target="_blank" rel="noopener"><i class="fab fa-discord"></i> Discord</a>` : ''}</div>
    </nav>`;

  const footerEl = document.getElementById('site-footer');
  if (footerEl) footerEl.innerHTML = T.footerHTML();

  let searchState = null;
  T.closeSearch = () => { if (searchState) searchState.close(); };

  T.openSearch = (trigger) => {
    if (searchState) return;
    const start = trigger ? trigger.getBoundingClientRect() : { left: innerWidth / 2 - 17, top: 60, width: 34, height: 34 };
    const overlay = document.createElement('div');
    overlay.className = 'search-overlay';
    overlay.innerHTML = `<div class="search-scrim" data-search-close></div>
      <div class="search-fly" id="search-fly" role="search">
        <i class="fas fa-magnifying-glass search-fly-icon"></i>
        <input id="search-fly-input" class="search-fly-input" type="search" placeholder="Search movies and series..." autocomplete="off" spellcheck="false" aria-label="Search movies and series">
        <button type="button" class="search-fly-close" data-search-close aria-label="Close search"><i class="fas fa-xmark"></i></button>
      </div>
      <div class="search-popup" id="search-popup">
        <div class="search-popup-top">
          <div class="search-popup-types">
            <button type="button" class="filter-btn active" data-search-type="all">All</button>
            <button type="button" class="filter-btn" data-search-type="movie">Movies</button>
            <button type="button" class="filter-btn" data-search-type="tv">Series</button>
          </div>
          <div class="search-popup-meta"><a href="#/search" id="search-advanced">Advanced filters</a></div>
        </div>
        <div class="search-popup-grid content-grid" id="search-popup-grid">${T.skeletons(10)}</div>
        <div class="search-popup-more" id="search-popup-more"></div>
      </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add('search-open');
    const fly = overlay.querySelector('#search-fly');
    const input = overlay.querySelector('#search-fly-input');
    const popup = overlay.querySelector('#search-popup');
    const grid = overlay.querySelector('#search-popup-grid');
    const moreEl = overlay.querySelector('#search-popup-more');
    const advanced = overlay.querySelector('#search-advanced');
    const size = Math.max(34, Math.min(44, start.width || 34));
    let type = 'all', q = '', page = 1, total = 1, busy = false, gen = 0, debounce, closed = false;
    const vw = innerWidth;
    const vh = innerHeight;
    const targetTop = Math.max(64, Math.round(vh * 0.1));
    fly.style.left = `${start.left}px`;
    fly.style.top = `${start.top}px`;
    fly.style.width = `${size}px`;
    fly.style.height = `${size}px`;
    fly.style.borderRadius = '50%';
    overlay.style.setProperty('--search-top', `${targetTop}px`);

    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(debounce);
      document.removeEventListener('keydown', onKey);
      overlay.classList.add('closing');
      document.body.classList.remove('search-open');
      if (searchState && searchState.overlay === overlay) searchState = null;
      setTimeout(() => overlay.remove(), 180);
      if (trigger && trigger.focus) trigger.focus({ preventScroll: true });
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => {
      if (e.target.closest('[data-search-close]') || e.target.classList.contains('search-scrim')) close();
      if (e.target.closest('a.movie-card')) close();
    });

    const syncAdvanced = () => {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (type !== 'movie') qs.set('type', type === 'all' ? 'movie' : type);
      advanced.href = '#/search' + (qs.toString() ? '?' + qs : '');
    };

    async function load(reset) {
      if (busy && !reset) return;
      const my = reset ? ++gen : gen;
      busy = true;
      const p = reset ? 1 : page + 1;
      if (reset) { page = 1; total = 1; grid.innerHTML = T.skeletons(10); moreEl.innerHTML = ''; }
      try {
        let endpoint, params;
        if (q) {
          endpoint = type === 'all' ? '/search/multi' : `/search/${type}`;
          params = { query: q, page: p };
        } else {
          endpoint = type === 'all' ? '/trending/all/week' : `/trending/${type}/week`;
          params = { page: p };
        }
        const d = await T.tmdb(endpoint, params);
        if (closed || my !== gen) return;
        page = p;
        total = d.total_pages || 1;
        const results = (d.results || []).filter((x) => {
          if (x.media_type === 'person') return false;
          if (type !== 'all') return true;
          return x.media_type === 'movie' || x.media_type === 'tv';
        });
        const html = results.map((x) => T.card({ ...x, media_type: x.media_type || (type === 'tv' ? 'tv' : 'movie') })).join('');
        if (reset) grid.innerHTML = html || T.empty(q ? `No results for "${q}".` : 'No titles found.', 'film');
        else grid.insertAdjacentHTML('beforeend', html);
        moreEl.innerHTML = page < total ? '<button type="button" class="filter-btn" data-search-more>Load more</button>' : '';
      } catch {
        if (my === gen && reset) grid.innerHTML = T.empty('Could not search right now.', 'circle-exclamation');
      } finally { if (my === gen) busy = false; }
    }

    const refresh = (delay = 0) => {
      clearTimeout(debounce);
      syncAdvanced();
      debounce = setTimeout(() => load(true), delay);
    };

    requestAnimationFrame(() => requestAnimationFrame(() => {
      fly.style.transition = 'left .3s cubic-bezier(.2,.8,.2,1), top .3s cubic-bezier(.2,.8,.2,1), width .3s cubic-bezier(.2,.8,.2,1), height .3s cubic-bezier(.2,.8,.2,1), border-radius .3s';
      fly.style.left = `${(vw - 58) / 2}px`;
      fly.style.top = `${targetTop}px`;
      fly.style.width = '58px';
      fly.style.height = '58px';
      fly.style.borderRadius = '50%';
      setTimeout(() => {
        if (closed) return;
        const barW = Math.min(700, vw - 24);
        fly.style.left = `${(vw - barW) / 2}px`;
        fly.style.width = `${barW}px`;
        fly.style.height = '58px';
        fly.style.borderRadius = '999px';
        overlay.classList.add('expanded');
        setTimeout(() => { if (!closed) input.focus(); }, 120);
      }, 300);
    }));

    input.addEventListener('input', () => { q = input.value.trim(); refresh(q ? 320 : 0); });
    overlay.querySelector('.search-popup-types').addEventListener('click', (e) => {
      const b = e.target.closest('[data-search-type]');
      if (!b || b.dataset.searchType === type) return;
      type = b.dataset.searchType;
      overlay.querySelectorAll('[data-search-type]').forEach((x) => x.classList.toggle('active', x === b));
      refresh();
    });
    moreEl.addEventListener('click', (e) => { if (e.target.closest('[data-search-more]')) load(false); });
    popup.addEventListener('scroll', () => {
      if (popup.scrollHeight - popup.scrollTop - popup.clientHeight < 500 && !busy && page < total) load(false);
    }, { passive: true });
    advanced.addEventListener('click', close);

    searchState = { overlay, close };
    load(true);
  };

  document.addEventListener('click', (e) => {
    const settings = e.target.closest('[data-open-settings]');
    if (settings) {
      e.preventDefault();
      closeDrawer();
      if (T.openSettings) T.openSettings();
      return;
    }
    const info = e.target.closest('[data-open-info]');
    if (info) {
      e.preventDefault();
      closeDrawer();
      if (T.openInfo) T.openInfo();
      return;
    }
    const search = e.target.closest('[data-open-search]');
    if (search) {
      e.preventDefault();
      closeDrawer();
      T.openSearch(search);
    }
  });

  async function surprise() {
    closeDrawer();
    let spinTimer, closed = false, pool = [], current = null;
    const m = T.modal(`<h2 class="modal-title">Surprise me</h2>
      <p class="set-note surprise-sub" id="surprise-sub">Finding something random...</p>
      <div class="surprise-stage loading" id="surprise-stage">
        <div class="surprise-poster-wrap"><img id="surprise-poster" src="images/no-poster.svg" alt=""><div class="surprise-loader"><i class="fas fa-circle-notch fa-spin"></i></div></div>
        <div class="surprise-info">
          <span class="surprise-kicker"><i class="fas fa-shuffle"></i> Random pick</span>
          <h3 id="surprise-title">Searching the catalogue...</h3>
          <div class="surprise-meta" id="surprise-meta"></div>
          <p class="surprise-overview" id="surprise-overview">Give it a moment while we shuffle through titles.</p>
          <div class="surprise-actions" id="surprise-actions" hidden>
            <a class="featured-button" id="surprise-watch" href="#/"><i class="fas fa-play"></i> Watch</a>
            <a class="hero-more" id="surprise-more" href="#/"><i class="fas fa-circle-info"></i> More Info</a>
            <button class="hero-wl" id="surprise-wl" type="button" title="Add to watchlist"><i class="fas fa-plus"></i></button>
            <button class="surprise-retry" id="surprise-retry" type="button"><i class="fas fa-rotate-right"></i> Retry</button>
          </div>
        </div>
      </div>`, { label: 'Surprise me', className: 'surprise-modal', onClose: () => { closed = true; clearInterval(spinTimer); } });
    const root = m.el;
    const stage = root.querySelector('#surprise-stage');
    const poster = root.querySelector('#surprise-poster');
    const title = root.querySelector('#surprise-title');
    const meta = root.querySelector('#surprise-meta');
    const overview = root.querySelector('#surprise-overview');
    const actions = root.querySelector('#surprise-actions');
    const sub = root.querySelector('#surprise-sub');
    const watch = root.querySelector('#surprise-watch');
    const more = root.querySelector('#surprise-more');
    const wl = root.querySelector('#surprise-wl');
    const retry = root.querySelector('#surprise-retry');

    const setWl = () => {
      if (!current) return;
      const on = T.wl.has(current.id);
      wl.classList.toggle('on', on);
      wl.innerHTML = `<i class="fas fa-${on ? 'check' : 'plus'}"></i>`;
      wl.title = on ? 'Remove from watchlist' : 'Add to watchlist';
    };
    const reveal = (item) => {
      current = item;
      stage.classList.remove('rolling', 'loading');
      stage.classList.add('revealed');
      poster.src = T.poster(item.poster_path);
      poster.alt = T.titleOf(item);
      title.textContent = T.titleOf(item);
      const type = item.media_type === 'tv' ? 'Series' : 'Movie';
      const rating = item.vote_average ? `★ ${Number(item.vote_average).toFixed(1)}` : '';
      meta.innerHTML = `${rating ? `<span class="hero-rating">${rating}</span>` : ''}<span>${T.yearOf(item) || '—'}</span><span>${type}</span>`;
      overview.textContent = item.overview || 'No description available.';
      watch.href = T.watchHref(item.id, item.media_type === 'tv');
      more.href = T.detailHref(item);
      setWl();
      actions.hidden = false;
      sub.textContent = 'Your random pick is ready.';
    };
    const run = () => {
      if (closed || !pool.length) return;
      clearInterval(spinTimer);
      actions.hidden = true;
      stage.classList.remove('revealed');
      stage.classList.add('rolling');
      sub.textContent = 'Shuffling through titles...';
      title.textContent = 'Picking something...';
      meta.innerHTML = '';
      overview.textContent = 'Hold on while the posters flip past.';
      let ticks = 0;
      const total = 20 + Math.floor(Math.random() * 10);
      spinTimer = setInterval(() => {
        if (closed) { clearInterval(spinTimer); return; }
        const item = pool[Math.floor(Math.random() * pool.length)];
        poster.src = T.poster(item.poster_path);
        poster.alt = '';
        ticks++;
        if (ticks >= total) {
          clearInterval(spinTimer);
          const options = pool.filter((x) => !current || x.id !== current.id || x.media_type !== current.media_type);
          reveal(options[Math.floor(Math.random() * options.length)] || pool[0]);
        }
      }, 85);
    };

    try {
      const picks = [1 + Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 12)];
      const res = await Promise.all([
        ...picks.map((page) => T.tmdb('/discover/movie', { sort_by: 'popularity.desc', 'vote_average.gte': 6.5, 'vote_count.gte': 250, include_adult: 'false', page }).then((d) => (d.results || []).map((x) => ({ ...x, media_type: 'movie' }))).catch(() => [])),
        ...picks.map((page) => T.tmdb('/discover/tv', { sort_by: 'popularity.desc', 'vote_average.gte': 6.5, 'vote_count.gte': 150, include_adult: 'false', page }).then((d) => (d.results || []).map((x) => ({ ...x, media_type: 'tv' }))).catch(() => [])),
      ]);
      if (closed) return;
      const seen = new Set();
      pool = res.flat().filter((x) => {
        if (!x.poster_path || !T.titleOf(x)) return false;
        const key = `${x.media_type}:${x.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (!pool.length) throw new Error('empty');
      pool.forEach((x) => { const img = new Image(); img.src = T.poster(x.poster_path); });
      stage.classList.remove('loading');
      run();
    } catch {
      if (closed) return;
      stage.classList.remove('loading');
      sub.textContent = "Couldn't pick something right now.";
      title.textContent = 'Nothing found';
      overview.textContent = 'Try again in a moment.';
      retry.disabled = true;
    }

    wl.onclick = () => {
      if (!current) return;
      const added = T.wl.toggle(current, current.media_type === 'tv');
      T.toast(added ? `${T.titleOf(current)} added to watchlist` : 'Removed from watchlist', 'success', 'bookmark');
      setWl();
    };
    retry.onclick = () => run();
  }
  const surpriseBtn = document.getElementById('surprise');
  if (surpriseBtn) surpriseBtn.onclick = surprise;
  const surpriseMobile = document.getElementById('surpriseMobile');
  if (surpriseMobile) surpriseMobile.onclick = (e) => { e.preventDefault(); surprise(); };

  function showWelcome(force = false) {
    if (!force && T.settings.welcomeDismissed()) return;
    if (T.modalOpen()) return;
    const m = T.modal(`<h2 class="modal-title">Welcome to Xenon Movies</h2>
      <p class="modal-overview">Xenon Movies is a static front-end. Metadata comes from TMDB and playback comes from third-party providers — nothing is hosted here.</p>
      <ul class="modal-list">
        <li>If a source is empty or low quality, switch to another in the player bar.</li>
        <li>In theaters, newly released, or unreleased titles may have scarce, low-quality, or unavailable streams.</li>
        <li>Your watchlist, watched marks, progress and preferences stay in this browser.</li>
      </ul>
      <p class="modal-tip"><i class="fas fa-shield-halved"></i> <span>Ads and pop-ups come from third-party players. We recommend using an ad blocker — <a href="https://adguard.com/en/welcome.html" target="_blank" rel="noopener">download AdGuard</a>.</span></p>
      <p class="modal-fine">Metadata and images from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      <p class="modal-fine">All content is provided by non-affiliated third parties. If you are a company that is worried about unauthorized distribution of your copyrighted material and desire to prevent it, targeting aggregators (such as Xenon Movies) will not stop distribution. Please send DMCAs to Providers that actually distribute your copyrighted material in order to rightfully protect your content.</p>
      <p class="modal-fine modal-provider-line">Providers to contact: ${T.providerLinksHTML()}.</p>
      <label class="modal-check"><input type="checkbox" id="welcome-never"> Don't show this again</label>
      <div class="modal-actions"><button class="btn-primary" type="button" data-close>Got it</button><a class="btn-secondary" href="#" data-open-info data-close>About &amp; legal</a></div>`, { label: 'Welcome to Xenon Movies' });
    const never = m.el.querySelector('#welcome-never');
    if (never) never.addEventListener('change', (e) => T.settings.setBool('welcome_dismissed', e.target.checked));
  }
  T.showWelcome = showWelcome;

  let welcomeShown = false;
  function maybeWelcome() {
    if (welcomeShown || T.settings.welcomeDismissed()) return;
    if (document.body.classList.contains('app-gate-open')) return; // the gate calls this again when it closes
    const { path } = parse();
    if (/^\/(watch|movie|tv)\//.test(path)) return;
    welcomeShown = true;
    setTimeout(() => {
      const now = parse().path;
      if (T.modalOpen() || /^\/(watch|movie|tv)\//.test(now)) return;
      showWelcome();
    }, 900);
  }


  // ------------------------------------------------- desktop app start-up gate
  // Full-screen "Try the desktop app?" page on every visit until "Don't show
  // this again" is ticked. The first time, Continue unlocks after 10 seconds.
  function appGate() {
    if (T.settings.getBool('app_gate_never')) return;
    if (/^#\/download/.test(location.hash)) return;
    const firstTime = !T.settings.getBool('app_gate_seen');
    let left = firstTime ? 10 : 0;
    document.body.classList.add('app-gate-open');
    const g = document.createElement('div');
    g.className = 'app-gate';
    g.setAttribute('role', 'dialog');
    g.setAttribute('aria-modal', 'true');
    g.setAttribute('aria-label', 'Try Xenon Movies Desktop');
    g.innerHTML = `<div class="app-gate-inner">
        <div class="app-gate-brand"><i class="fa-solid fa-play"></i><span>Xenon Movies</span></div>
        <div class="app-gate-icon"><i class="fab fa-windows"></i></div>
        <h1 class="app-gate-title">Try Xenon Movies Desktop</h1>
        <p class="app-gate-sub">Would you like to try the Xenon Movies app for Windows, or keep watching on the website?</p>
        <ul class="app-gate-feats">
          <li><i class="fas fa-circle-play"></i> Built-in player with many sources</li>
          <li><i class="fas fa-users"></i> Profiles with PIN lock</li>
          <li><i class="fab fa-discord"></i> Discord status</li>
          <li><i class="fas fa-rotate"></i> Automatic updates</li>
        </ul>
        <div class="app-gate-actions">
          <a class="btn-primary" href="#/download" data-gate-app><i class="fas fa-download"></i> Get the desktop app</a>
          <button class="btn-secondary" type="button" data-gate-continue${left ? ' disabled' : ''}></button>
        </div>
        <label class="modal-check app-gate-check"><input type="checkbox" id="app-gate-never"> Don't show this again</label>
      </div>`;
    document.body.appendChild(g);
    const cont = g.querySelector('[data-gate-continue]');
    const never = g.querySelector('#app-gate-never');
    const label = () => { cont.innerHTML = left > 0 ? `<i class="fas fa-lock"></i> Continue to website (${left}s)` : 'Continue to website <i class="fas fa-arrow-right"></i>'; };
    label();
    let timer = null;
    if (left > 0) {
      timer = setInterval(() => {
        left--;
        label();
        if (left <= 0) {
          clearInterval(timer);
          cont.disabled = false;
          T.settings.setBool('app_gate_seen', true);
          cont.focus();
        }
      }, 1000);
    }
    const close = () => {
      clearInterval(timer);
      if (never.checked) T.settings.setBool('app_gate_never', true);
      g.classList.add('closing');
      document.body.classList.remove('app-gate-open');
      setTimeout(() => g.remove(), 220);
      welcomeShown = false;
      maybeWelcome();
    };
    cont.onclick = () => { if (!cont.disabled) close(); };
    g.querySelector('[data-gate-app]').onclick = () => { T.settings.setBool('app_gate_seen', true); close(); };
  }

  const drawer = document.getElementById('drawer');
  const burger = document.getElementById('burger');
  function closeDrawer() {
    drawer.classList.remove('open');
    burger.setAttribute('aria-expanded', 'false');
    burger.innerHTML = '<i class="fas fa-bars"></i>';
  }
  burger.onclick = () => {
    const open = !drawer.classList.contains('open');
    drawer.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.innerHTML = `<i class="fas ${open ? 'fa-xmark' : 'fa-bars'}"></i>`;
  };

  function setActiveNav(path) {
    const h = '#' + path;
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === h));
  }
  function updateBadge() {
    const n = T.wl.all().length;
    const b = document.getElementById('wl-badge');
    b.hidden = !n;
    b.textContent = n;
  }
  T.onStoreChange(updateBadge);
  window.addEventListener('storage', updateBadge);
  updateBadge();

  if (!window.TOU_CONFIG.TMDB_TOKEN && !window.TOU_CONFIG.TMDB_API_KEY) {
    app.innerHTML = '<div style="padding-top:120px">' + T.empty('Add your TMDB token to js/config.js to load titles.', 'key') + '</div>';
  } else {
    appGate();
    render();
  }
})();
