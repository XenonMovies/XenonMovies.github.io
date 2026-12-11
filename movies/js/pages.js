(function () {
  'use strict';
  const T = window.Tou;
  const esc = T.esc;
  const P = (T.pages = {});

  const gmp = (g) => ({ with_genres: g, sort_by: 'popularity.desc' });
  const HOME_ROWS = [
    { title: 'Now Playing', endpoint: '/movie/now_playing' },
    { title: 'Popular', endpoint: '/movie/popular' },
    { title: 'Top Rated', endpoint: '/movie/top_rated' },
    { title: 'Trending', endpoint: '/trending/all/day' },
    { title: 'Action', endpoint: '/discover/movie', params: gmp('28') },
    { title: 'Horror', endpoint: '/discover/movie', params: gmp('27') },
    { title: 'Comedy', endpoint: '/discover/movie', params: gmp('35') },
    { title: 'Sci-Fi', endpoint: '/discover/movie', params: gmp('878') },
    { title: 'Thriller', endpoint: '/discover/movie', params: gmp('53') },
    { title: 'Romance', endpoint: '/discover/movie', params: gmp('10749') },
    { title: 'Animation', endpoint: '/discover/movie', params: gmp('16') },
    { title: 'Documentary', endpoint: '/discover/movie', params: gmp('99') },
    { title: 'Crime', endpoint: '/discover/movie', params: gmp('80') },
    { title: 'Fantasy', endpoint: '/discover/movie', params: gmp('14') },
    { title: 'Mystery', endpoint: '/discover/movie', params: gmp('9648') },
    { title: 'Series', endpoint: '/discover/tv', isTv: true },
  ];

  P.home = (app, ctx) => {
    app.innerHTML = '<div class="container"><div id="hero-slot"></div><div id="rows"></div></div>';
    hero(app.querySelector('#hero-slot'), ctx);
    const rows = app.querySelector('#rows');
    const seen = new Set();
    const seeds = [];
    for (const e of T.cw.list()) {
      const key = `${e.media_type || 'movie'}:${e.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      seeds.push(e);
      if (seeds.length === 8) break;
    }
    const cwSlot = document.createElement('div');
    const recSlots = seeds.map(() => document.createElement('div'));
    const rowSlots = HOME_ROWS.map((r, i) => {
      if (i === 1) {
        rows.appendChild(cwSlot);
        if (recSlots[0]) rows.appendChild(recSlots[0]);
      }
      const slot = document.createElement('div');
      rows.appendChild(slot);
      if (i >= 2 && recSlots[i - 1]) rows.appendChild(recSlots[i - 1]);
      return slot;
    });
    continueRow(cwSlot, ctx);
    recommendedRows(recSlots, seeds, ctx);
    HOME_ROWS.forEach((r, i) => T.row(rowSlots[i], ctx, { ...r, filter: r.endpoint.includes('trending') ? (x) => x.media_type !== 'person' : undefined }));
  };

  function hero(slot, ctx) {
    slot.innerHTML = '<div class="hero-skeleton"></div>';
    T.tmdb('/trending/all/day').then(async (d) => {
      if (!ctx.alive()) return;
      const base = (d.results || [])
        .filter((x) => x.media_type !== 'person' && x.backdrop_path && T.titleOf(x))
        .slice(0, 6);
      const items = await Promise.all(base.map(async (h) => {
        try {
          const detail = await T.tmdb(`/${h.media_type}/${h.id}`, { append_to_response: 'images,external_ids' });
          return { ...h, ...detail, media_type: h.media_type };
        } catch { return h; }
      }));
      if (!ctx.alive()) return;
      if (!items.length) { slot.innerHTML = ''; return; }
      slot.innerHTML = `<section class="hero-carousel" id="hero" aria-roledescription="carousel">
        <div class="hero-track">
          ${items.map((h, i) => {
            const tv = h.media_type === 'tv';
            const type = tv ? 'Series' : 'Movie';
            const rating = h.vote_average ? Number(h.vote_average).toFixed(1) : '';
            const year = T.yearOf(h);
            const on = T.wl.has(h.id);
            const logo = heroLogo(h);
            const genres = heroGenres(h);
            return `<article class="hero-slide${i === 0 ? ' on' : ''}" aria-hidden="${i === 0 ? 'false' : 'true'}">
              <img class="hero-slide-img" src="${T.backdrop(h.backdrop_path, 'original')}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>
              <div class="hero-slide-shade"></div>
              <div class="hero-inner">
                <p class="hero-eyebrow">#${i + 1} Trending <span>·</span> ${type}${year ? ` <span>·</span> ${year}` : ''}</p>
                <h1 class="featured-title">${logo ? `<img class="hero-logo" src="${T.image(logo.file_path, 'w500')}" alt="${esc(T.titleOf(h))}">` : esc(T.titleOf(h))}</h1>
                <div class="hero-meta">${rating ? `<span class="hero-rating">★ ${rating}</span>` : ''}${genres.length ? `<span class="hero-genres">${genres.map(esc).join(' / ')}</span>` : ''}${h.original_language ? `<span>${esc(h.original_language.toUpperCase())}</span>` : ''}</div>
                <p class="featured-desc">${esc(h.overview || 'No description available.')}</p>
                <div class="hero-actions">
                  <a class="featured-button" href="${T.watchHref(h.id, tv)}"><i class="fas fa-play"></i> Watch</a>
                  <a class="hero-more" href="${T.detailHref(h)}"><i class="fas fa-circle-info"></i> More Info</a>
                  <button class="hero-wl${on ? ' on' : ''}" type="button" data-hero-wl="${i}" aria-pressed="${on}" title="${on ? 'Remove from watchlist' : 'Add to watchlist'}">
                    <i class="fas fa-${on ? 'check' : 'plus'}"></i></button>
                </div>
              </div>
            </article>`;
          }).join('')}
        </div>
        ${items.length > 1 ? `<button class="hero-arrow hero-prev" type="button" aria-label="Previous slide"><i class="fas fa-chevron-left"></i></button>
        <button class="hero-arrow hero-next" type="button" aria-label="Next slide"><i class="fas fa-chevron-right"></i></button>
        <div class="hero-dots">${items.map((_, i) => `<button class="hero-dot${i === 0 ? ' on' : ''}" type="button" data-hero-dot="${i}" aria-label="Go to slide ${i + 1}"><i></i></button>`).join('')}</div>` : ''}
      </section>`;
      const el = slot.querySelector('#hero');
      const track = el.querySelector('.hero-track');
      const slides = [...el.querySelectorAll('.hero-slide')];
      const dots = [...el.querySelectorAll('[data-hero-dot]')];
      const wlButtons = [...el.querySelectorAll('[data-hero-wl]')];
      const FILL_MS = 5000;
      const SLIDE_MS = 750;
      let index = 0;
      let paused = false;
      let raf = null;
      let startedAt = 0;
      let elapsed = 0;

      const drawWl = (btn, item) => {
        const on = T.wl.has(item.id);
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', String(on));
        btn.title = on ? 'Remove from watchlist' : 'Add to watchlist';
        btn.innerHTML = `<i class="fas fa-${on ? 'check' : 'plus'}"></i>`;
      };

      const syncWl = () => wlButtons.forEach((btn) => drawWl(btn, items[+btn.dataset.heroWl]));
      const offWl = T.onStoreChange(syncWl);
      ctx.onCleanup(offWl);

      const goTo = (n) => {
        index = (n + items.length) % items.length;
        track.style.transform = `translateX(-${index * 100}%)`;
        slides.forEach((s, i) => {
          const on = i === index;
          s.classList.toggle('on', on);
          s.setAttribute('aria-hidden', String(!on));
          s.toggleAttribute('inert', !on);
        });
        dots.forEach((dot, i) => {
          dot.classList.toggle('on', i === index);
          const bar = dot.querySelector('i');
          if (bar) bar.style.transform = 'scaleX(0)';
        });
        cancelAnimationFrame(raf);
        if (items.length < 2) return;
        elapsed = -SLIDE_MS;
        startedAt = performance.now();
        const frame = (now) => {
          const dt = Math.min(now - startedAt, 100);
          startedAt = now;
          if (!paused) elapsed += dt;
          const p = Math.max(0, Math.min(1, elapsed / FILL_MS));
          const bar = dots[index] && dots[index].querySelector('i');
          if (bar) bar.style.transform = `scaleX(${p})`;
          if (!paused && elapsed >= FILL_MS) { raf = null; goTo(index + 1); return; }
          raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
      };

      wlButtons.forEach((btn) => {
        btn.onclick = () => {
          const item = items[+btn.dataset.heroWl];
          const added = T.wl.toggle(item, item.media_type === 'tv');
          T.toast(added ? `${T.titleOf(item)} added to watchlist` : 'Removed from watchlist', 'success', 'bookmark');
        };
      });
      dots.forEach((dot) => { dot.onclick = () => goTo(+dot.dataset.heroDot); });
      const prev = el.querySelector('.hero-prev');
      const next = el.querySelector('.hero-next');
      if (prev) prev.onclick = () => goTo(index - 1);
      if (next) next.onclick = () => goTo(index + 1);
      el.addEventListener('mouseenter', () => { paused = true; el.classList.add('paused'); });
      el.addEventListener('mouseleave', () => { paused = false; el.classList.remove('paused'); });
      goTo(0);
      ctx.onCleanup(() => cancelAnimationFrame(raf));
    }).catch(() => { slot.innerHTML = ''; });
  }

  function heroLogo(item) {
    const logos = ((item.images && item.images.logos) || []).filter((x) => x.file_path);
    if (!logos.length) return null;
    const lang = ((window.TOU_CONFIG && window.TOU_CONFIG.LANGUAGE) || 'en-US').slice(0, 2);
    return logos.find((x) => x.iso_639_1 === lang) || logos.find((x) => !x.iso_639_1) || logos.find((x) => x.iso_639_1 === 'en') || logos[0];
  }

  function heroGenres(item) {
    if (item.genres && item.genres.length) return item.genres.map((g) => g.name).slice(0, 3);
    const genres = item.media_type === 'tv' ? TV_GENRES : MOVIE_GENRES;
    const map = new Map(genres);
    return (item.genre_ids || []).map((id) => map.get(id)).filter(Boolean).slice(0, 3);
  }

  function continueRow(slot, ctx) {
    const draw = () => {
      const list = T.cw.list();
      if (!list.length) { slot.innerHTML = ''; return; }
      slot.innerHTML = `<div class="movie-list-container"><h1 class="movie-list-title">Continue Watching</h1>
        <div class="movie-list-wrapper"><div class="movie-list">${list.map((e) => {
          const tv = e.media_type === 'tv';
          const href = T.detailHref(e, tv);
          return `<a class="movie-card cw-card" href="${href}"><div class="movie-card-overlay"></div>
            <div class="cw-badge">${tv ? `S${e.season} E${e.episode}` : 'Resume'}</div>
            <button class="cw-remove-btn" title="Remove" data-remove="${esc(e.id)}"><i class="fas fa-times"></i></button>
            <img src="${T.poster(e.poster_path)}" alt="${esc(e.title)}" loading="lazy">
            <div class="movie-card-info"><div class="movie-card-title">${esc(e.title)}</div>
            <div class="movie-card-meta"><span class="movie-card-rating">★ ${e.vote_average ? Number(e.vote_average).toFixed(1) : '—'}</span>
            <span>${tv ? `S${e.season}·E${e.episode}` : 'Movie'}</span></div></div></a>`;
        }).join('')}</div></div></div>`;
    };
    slot.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-remove]');
      if (!b) return;
      ev.preventDefault(); ev.stopPropagation();
      T.cw.remove(b.dataset.remove);
      T.toast('Removed from continue watching', 'success', 'circle-xmark');
    });
    draw();
    ctx.onCleanup(T.onStoreChange(draw));
  }

  async function recommendedRows(slots, seeds, ctx) {
    if (!slots.length || !seeds.length) return;
    const results = await Promise.all(seeds.map((e) =>
      T.tmdb(`/${e.media_type === 'tv' ? 'tv' : 'movie'}/${e.id}/recommendations`).then((d) => (d.results || []).slice(0, 20)).catch(() => [])));
    if (!ctx.alive()) return;
    slots.forEach((slot, i) => {
      const seed = seeds[i];
      if (!seed) { slot.remove(); return; }
      const items = (results[i] || []).filter((x) => {
        const type = x.media_type || seed.media_type || 'movie';
        if (type === (seed.media_type || 'movie') && x.id === seed.id) return false;
        return !!(x.poster_path || x.backdrop_path);
      }).slice(0, 20);
      if (!items.length) { slot.remove(); return; }
      slot.innerHTML = `<div class="movie-list-container"><h1 class="movie-list-title">Because you watched ${esc(seed.title)}</h1>
        <div class="movie-list-wrapper"><div class="movie-list">${items.map((x) => T.card(x, (x.media_type || seed.media_type) === 'tv')).join('')}</div></div></div>`;
    });
  }

  const TABS = {
    movies: { title: 'Movies', tabs: [
      { label: 'Now Playing', endpoint: '/movie/now_playing' },
      { label: 'Popular', endpoint: '/movie/popular' },
      { label: 'Top Rated', endpoint: '/movie/top_rated' },
      { label: 'Upcoming', endpoint: '/movie/upcoming' }] },
    series: { title: 'Series', tabs: [
      { label: 'Popular', endpoint: '/tv/popular', isTv: true },
      { label: 'Top Rated', endpoint: '/tv/top_rated', isTv: true },
      { label: 'On The Air', endpoint: '/tv/on_the_air', isTv: true },
      { label: 'Airing Today', endpoint: '/tv/airing_today', isTv: true }] },
    popular: { title: 'Popular', tabs: [
      { label: 'Movies', endpoint: '/movie/popular' },
      { label: 'Series', endpoint: '/tv/popular', isTv: true }] },
  };

  const BROWSE_LANGS = [['', 'Any language'], ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['pt', 'Portuguese'], ['nl', 'Dutch'], ['pl', 'Polish'], ['ru', 'Russian'], ['uk', 'Ukrainian'], ['ro', 'Romanian'], ['sv', 'Swedish'], ['da', 'Danish'], ['no', 'Norwegian'], ['fi', 'Finnish'], ['tr', 'Turkish'], ['ar', 'Arabic'], ['he', 'Hebrew'], ['hi', 'Hindi'], ['ta', 'Tamil'], ['te', 'Telugu'], ['th', 'Thai'], ['vi', 'Vietnamese'], ['id', 'Indonesian'], ['tl', 'Filipino'], ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese']];

  const BROWSE = {
    movie: {
      title: 'Movies',
      type: 'movie',
      sorts: [
        { key: 'trending', label: 'Trending' },
        { key: 'popular', label: 'Popular' },
        { key: 'top', label: 'Top Rated' },
        { key: 'new', label: 'Newest' },
        { key: 'theatres', label: 'In Theatres', heading: 'In Theatres' },
        { key: 'soon', label: 'Coming Soon', heading: 'Coming Soon' },
      ],
      runtimes: [['', 'Any runtime'], ['0-90', 'Under 90 min'], ['90-120', '90-120 min'], ['120-150', '120-150 min'], ['150-999', 'Over 150 min']],
    },
    tv: {
      title: 'Series',
      type: 'tv',
      sorts: [
        { key: 'trending', label: 'Trending' },
        { key: 'popular', label: 'Popular' },
        { key: 'top', label: 'Top Rated' },
        { key: 'new', label: 'Newest' },
        { key: 'airing', label: 'Airing This Week', heading: 'Airing This Week' },
      ],
      runtimes: [['', 'Any length'], ['0-30', 'Under 30 min'], ['30-60', '30-60 min'], ['60-999', 'Over 60 min']],
    },
  };

  P.grid = (which) => (app, ctx, params, query) => {
    const cfg = TABS[which];
    let active = Math.min(Math.max(parseInt(query.get('tab')) || 0, 0), cfg.tabs.length - 1);
    app.innerHTML = `<div class="page-header"><h1>${cfg.title}</h1></div>
      <div class="filter-bar" id="filter-bar">${cfg.tabs.map((t, i) => `<button class="filter-btn${i === active ? ' active' : ''}" data-i="${i}">${t.label}</button>`).join('')}</div>
      <div class="page-content"><div class="content-grid"></div><div class="load-more-wrap"></div></div>`;
    const grid = app.querySelector('.content-grid');
    const moreWrap = app.querySelector('.load-more-wrap');
    let page = 1, total = 1, busy = false, gen = 0;

    async function load(reset) {
      if (busy && !reset) return;
      const my = reset ? ++gen : gen;
      const tab = cfg.tabs[active];
      busy = true;
      if (reset) { page = 1; grid.innerHTML = T.skeletons(18); moreWrap.innerHTML = ''; } else page++;
      try {
        const d = await T.tmdb(tab.endpoint, { ...(tab.params || {}), page });
        if (!ctx.alive() || my !== gen) return;
        total = d.total_pages || 1;
        const html = (d.results || []).filter((x) => !T.isPerson(x)).map((x) => T.card(x, tab.isTv)).join('');
        if (reset) grid.innerHTML = html || T.empty('Nothing found.'); else grid.insertAdjacentHTML('beforeend', html);
        moreWrap.innerHTML = page < total ? '<div style="text-align:center;padding:40px 0"><button class="btn-secondary" style="padding:14px 48px;font-family:var(--font-display);letter-spacing:2px">LOAD MORE</button></div>' : '';
      } catch {
        if (my !== gen) return;
        if (reset) grid.innerHTML = T.empty('Could not load.', 'circle-exclamation'); else page--;
      } finally { if (my === gen) busy = false; }
    }

    app.querySelector('#filter-bar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      active = +b.dataset.i;
      app.querySelectorAll('.filter-btn').forEach((x) => x.classList.toggle('active', x === b));
      history.replaceState(history.state, '', `#/${which}${active ? '?tab=' + active : ''}`);
      load(true);
    });
    moreWrap.addEventListener('click', (e) => { if (e.target.closest('button')) load(false); });
    T.infiniteScroll(ctx, () => { if (!busy && page < total) load(false); });
    load(true);
  };

  P.browse = (kind) => (app, ctx, params, query) => {
    const cfg = BROWSE[kind];
    const genres = kind === 'tv' ? TV_GENRES : MOVIE_GENRES;
    const maxYear = new Date().getFullYear() + 1;
    const years = Array.from({ length: maxYear - 1919 }, (_, i) => maxYear - i);
    const state = {
      sort: cfg.sorts.some((s) => s.key === query.get('sort')) ? query.get('sort') : 'trending',
      genre: query.get('genre') || '',
      from: query.get('from') || '',
      to: query.get('to') || '',
      rating: query.get('rating') || '',
      runtime: query.get('runtime') || '',
      lang: query.get('lang') || '',
    };
    const base = kind === 'tv' ? '/series' : '/movies';
    const clearLabel = kind === 'tv' ? 'Clear filters' : 'Clear filters';

    app.innerHTML = `<div class="page-header browse-head"><span class="browse-eyebrow">Browse</span><h1 id="browse-title">${cfg.title}</h1></div>
      <div class="filter-bar browse-tabs" id="browse-tabs">${cfg.sorts.map((s) => `<button type="button" class="filter-btn${s.key === state.sort ? ' active' : ''}" data-sort="${s.key}">${s.label}</button>`).join('')}</div>
      <div class="browse-filter-bar">
        <button type="button" class="browse-adv-toggle" id="browse-adv-toggle" aria-expanded="false" aria-controls="browse-filters"><i class="fas fa-sliders"></i> <span>Advanced filters</span> <span class="browse-adv-count" id="browse-adv-count" hidden></span><i class="fas fa-chevron-down browse-adv-chevron"></i></button>
        <button type="button" class="browse-clear" id="browse-clear" hidden><i class="fas fa-xmark"></i> ${clearLabel}</button>
      </div>
      <div class="browse-filters" id="browse-filters" hidden>
        <div class="browse-filter-grid">
          <label class="browse-field"><span>Genre</span><select class="picker-input" data-filter="genre"><option value="">All genres</option>${genres.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
          <label class="browse-field"><span>From year</span><select class="picker-input" data-filter="from"><option value="">Any</option>${years.map((y) => `<option value="${y}">${y}</option>`).join('')}</select></label>
          <label class="browse-field"><span>To year</span><select class="picker-input" data-filter="to"><option value="">Any</option>${years.map((y) => `<option value="${y}">${y}</option>`).join('')}</select></label>
          <label class="browse-field"><span>Rating</span><select class="picker-input" data-filter="rating"><option value="">Any rating</option><option value="5">5+</option><option value="6">6+</option><option value="7">7+</option><option value="8">8+</option></select></label>
          <label class="browse-field"><span>${kind === 'tv' ? 'Episode length' : 'Runtime'}</span><select class="picker-input" data-filter="runtime">${cfg.runtimes.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
          <label class="browse-field"><span>Language</span><select class="picker-input" data-filter="lang">${BROWSE_LANGS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        </div>
      </div>
      <div class="page-content"><div class="content-grid"></div><div class="load-more-wrap"></div></div>`;

    const grid = app.querySelector('.content-grid');
    const moreWrap = app.querySelector('.load-more-wrap');
    const titleEl = app.querySelector('#browse-title');
    const clearBtn = app.querySelector('#browse-clear');
    const advToggle = app.querySelector('#browse-adv-toggle');
    const advPanel = app.querySelector('#browse-filters');
    const advCount = app.querySelector('#browse-adv-count');
    let page = 1, total = 1, busy = false, gen = 0;

    const hasFilters = () => ['genre', 'from', 'to', 'rating', 'runtime', 'lang'].some((k) => state[k]);
    const filterCount = () => ['genre', 'from', 'to', 'rating', 'runtime', 'lang'].filter((k) => state[k]).length;
    const setAdvanced = (open) => {
      advPanel.hidden = !open;
      advToggle.classList.toggle('open', open);
      advToggle.setAttribute('aria-expanded', String(open));
    };
    const displayTitle = () => {
      const genre = genres.find(([id]) => String(id) === state.genre);
      const sort = cfg.sorts.find((s) => s.key === state.sort);
      if (genre) return `${genre[1]} ${cfg.title}`;
      return sort.heading || `${sort.label} ${cfg.title}`;
    };
    const syncControls = () => {
      const count = filterCount();
      app.querySelectorAll('[data-sort]').forEach((b) => b.classList.toggle('active', b.dataset.sort === state.sort));
      app.querySelectorAll('[data-filter]').forEach((s) => { s.value = state[s.dataset.filter] || ''; });
      clearBtn.hidden = !count;
      advCount.textContent = count;
      advCount.hidden = !count;
      advToggle.classList.toggle('has-filters', !!count);
      titleEl.textContent = displayTitle();
    };
    const syncUrl = () => {
      const qs = new URLSearchParams();
      if (state.sort !== 'trending') qs.set('sort', state.sort);
      ['genre', 'from', 'to', 'rating', 'runtime', 'lang'].forEach((k) => { if (state[k]) qs.set(k, state[k]); });
      history.replaceState(history.state, '', `#${base}${qs.toString() ? '?' + qs : ''}`);
    };

    const build = (p) => {
      if (!hasFilters()) {
        if (state.sort === 'trending') return [`/trending/${cfg.type}/week`, { page: p }];
        if (kind === 'movie' && state.sort === 'theatres') return ['/movie/now_playing', { page: p, region: T.userRegion() }];
        if (kind === 'movie' && state.sort === 'soon') return ['/movie/upcoming', { page: p, region: T.userRegion() }];
        if (kind === 'tv' && state.sort === 'airing') return ['/tv/on_the_air', { page: p }];
      }
      const params = { page: p, include_adult: 'false', sort_by: 'popularity.desc' };
      const dateField = kind === 'tv' ? 'first_air_date' : 'primary_release_date';
      let dateGte = state.from ? `${state.from}-01-01` : '';
      let dateLte = state.to ? `${state.to}-12-31` : '';
      const today = T.todayKey();
      if (state.genre) params.with_genres = state.genre;
      if (state.lang) params.with_original_language = state.lang;
      if (state.rating) {
        params['vote_average.gte'] = state.rating;
        params['vote_count.gte'] = +state.rating >= 8 ? 200 : 50;
      }
      if (state.runtime) {
        const [lo, hi] = state.runtime.split('-');
        if (lo) params['with_runtime.gte'] = lo;
        if (hi && hi !== '999') params['with_runtime.lte'] = hi;
      }
      if (state.sort === 'top') {
        params.sort_by = 'vote_average.desc';
        params['vote_count.gte'] = Math.max(+params['vote_count.gte'] || 0, kind === 'tv' ? 200 : 500);
      }
      if (state.sort === 'new') {
        params.sort_by = `${dateField}.desc`;
        params['vote_count.gte'] = Math.max(+params['vote_count.gte'] || 0, 15);
        if (!dateLte) dateLte = today;
      }
      if (kind === 'movie' && state.sort === 'theatres') {
        if (!dateGte) dateGte = T.dayKey(T.addDays(today, -60));
        if (!dateLte) dateLte = today;
        params.with_release_type = '2|3';
      }
      if (kind === 'movie' && state.sort === 'soon' && !dateGte) dateGte = today;
      if (kind === 'tv' && state.sort === 'airing') {
        if (!dateGte) dateGte = today;
        if (!dateLte) dateLte = T.dayKey(T.addDays(today, 7));
      }
      if (dateGte) params[`${dateField}.gte`] = dateGte;
      if (dateLte) params[`${dateField}.lte`] = dateLte;
      return [`/discover/${cfg.type}`, params];
    };

    async function load(reset) {
      if (busy && !reset) return;
      const my = reset ? ++gen : gen;
      busy = true;
      if (reset) { page = 1; grid.innerHTML = T.skeletons(18); moreWrap.innerHTML = ''; }
      else page++;
      try {
        const [endpoint, params] = build(page);
        const d = await T.tmdb(endpoint, params);
        if (!ctx.alive() || my !== gen) return;
        total = d.total_pages || 1;
        const html = (d.results || []).filter((x) => !T.isPerson(x)).map((x) => T.card(x, kind === 'tv')).join('');
        if (reset) grid.innerHTML = html || T.empty('Nothing found.', 'film'); else grid.insertAdjacentHTML('beforeend', html);
        moreWrap.innerHTML = page < total ? '<div style="text-align:center;padding:40px 0"><button class="btn-secondary" style="padding:14px 48px;font-family:var(--font-display);letter-spacing:2px">LOAD MORE</button></div>' : '';
      } catch {
        if (my !== gen) return;
        if (reset) grid.innerHTML = T.empty('Could not load.', 'circle-exclamation'); else page--;
      } finally { if (my === gen) busy = false; }
    }

    app.querySelector('#browse-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sort]');
      if (!b || b.dataset.sort === state.sort) return;
      state.sort = b.dataset.sort;
      syncControls();
      syncUrl();
      load(true);
    });
    advToggle.addEventListener('click', () => setAdvanced(advPanel.hidden));
    advPanel.addEventListener('change', (e) => {
      const field = e.target.closest('[data-filter]');
      if (!field) return;
      state[field.dataset.filter] = field.value;
      if (state.from && state.to && +state.from > +state.to) [state.from, state.to] = [state.to, state.from];
      syncControls();
      syncUrl();
      load(true);
    });
    clearBtn.addEventListener('click', () => {
      ['genre', 'from', 'to', 'rating', 'runtime', 'lang'].forEach((k) => { state[k] = ''; });
      setAdvanced(false);
      syncControls();
      syncUrl();
      load(true);
    });
    moreWrap.addEventListener('click', (e) => { if (e.target.closest('button')) load(false); });
    T.infiniteScroll(ctx, () => { if (!busy && page < total) load(false); });
    syncControls();
    setAdvanced(hasFilters());
    load(true);
  };

  P.watchlist = (app, ctx, params, query) => {
    const requested = query.get('tab');
    const tab = requested === 'movie' || requested === 'tv' ? requested : 'all';
    const draw = () => {
      const all = T.wl.all();
      const counts = {
        all: all.length,
        movie: all.filter((x) => x.media_type === 'movie').length,
        tv: all.filter((x) => x.media_type === 'tv').length,
      };
      const list = tab === 'all' ? all : all.filter((x) => x.media_type === tab);
      const label = tab === 'all' ? 'Your watchlist is empty.' : `No ${tab === 'tv' ? 'series' : 'movies'} saved yet.`;
      app.innerHTML = `<div class="page-header"><h1>Watchlist</h1><p>Saved movies and series, all in one place.</p></div>
        <div class="filter-bar">
          ${[['all', 'All'], ['movie', 'Movies'], ['tv', 'Series']].map(([key, name]) =>
            `<a class="filter-btn${tab === key ? ' active' : ''}" href="#/watchlist${key === 'all' ? '' : '?tab=' + key}">${name} <span class="filter-count">${counts[key]}</span></a>`).join('')}
        </div>
        <div class="page-content">${list.length
          ? `<div class="content-grid">${list.map((x) => `<div class="watchlist-item">${T.card(x, x.media_type === 'tv')}
              <button class="watchlist-remove" type="button" data-remove-wl="${esc(x.id)}" title="Remove from watchlist" aria-label="Remove ${esc(x.title)} from watchlist"><i class="fas fa-xmark"></i></button></div>`).join('')}</div>`
          : T.empty(label, 'bookmark')}</div>`;
      app.querySelectorAll('[data-remove-wl]').forEach((btn) => {
        btn.onclick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          T.wl.remove(btn.dataset.removeWl);
          T.toast('Removed from watchlist', 'success', 'bookmark');
        };
      });
    };
    draw();
    ctx.onCleanup(T.onStoreChange(draw));
  };

  P.calendar = async (app, ctx, params, query) => {
    const requested = query.get('f');
    const filter = requested === 'movie' || requested === 'tv' || requested === 'watchlist' ? requested : 'all';
    const region = T.userRegion();
    const today = T.asDay(new Date());
    const start = T.dayKey(T.addDays(today, -7));
    const end = T.dayKey(T.addDays(today, 90));
    const inRange = (date) => {
      const key = T.dayKey(date);
      return !!key && key >= start && key <= end;
    };
    const pageSkeleton = `<div class="page-header"><h1>Calendar</h1><p>Release dates and new episodes for the next few months.</p></div>
      <div class="filter-bar">
        ${[['all', 'All'], ['movie', 'Movies'], ['tv', 'Series'], ['watchlist', 'Watchlist']].map(([key, name]) =>
          `<a class="filter-btn${filter === key ? ' active' : ''}" href="#/calendar${key === 'all' ? '' : '?f=' + key}">${name}</a>`).join('')}
      </div>
      <div class="page-content"><div class="calendar-wrap">
        <div class="cal-days" id="cal-days">${Array.from({ length: 7 }, () => '<span class="cal-day-loading"></span>').join('')}</div>
        <div class="agenda" id="cal-list">${Array.from({ length: 5 }, () => '<div class="agenda-item agenda-loading"><span class="agenda-img"></span><span class="agenda-text"><i></i><i></i></span></div>').join('')}</div>
      </div></div>`;
    app.innerHTML = pageSkeleton;

    const daysEl = app.querySelector('#cal-days');
    const listEl = app.querySelector('#cal-list');
    const seen = new Set();
    const itemMap = new Map();
    const events = [];

    const itemOf = (raw, type) => {
      const item = {
        id: raw.id,
        media_type: type,
        title: T.titleOf(raw),
        poster_path: raw.poster_path,
        backdrop_path: raw.backdrop_path,
        vote_average: raw.vote_average,
        overview: raw.overview,
        release_date: raw.release_date || raw.first_air_date || '',
      };
      itemMap.set(`${type}:${raw.id}`, item);
      return item;
    };

    const addEvent = (date, item, tag, tone, extra = {}) => {
      const key = T.dayKey(date);
      if (!key || !inRange(key)) return;
      const eventKey = `${item.media_type}:${item.id}:${key}`;
      if (seen.has(eventKey)) return;
      seen.add(eventKey);
      events.push({ date: key, item, tag, tone, ...extra });
    };

    const episodeTag = (show, ep) => {
      if (ep.season_number === 1 && ep.episode_number === 1) return ['Series premiere', 'premiere'];
      if (ep.episode_type === 'finale') return [show.status === 'Ended' || show.status === 'Canceled' ? 'Series finale' : `Season ${ep.season_number} finale`, 'finale'];
      if (ep.episode_type === 'mid_season') return ['Midseason finale', 'finale'];
      if (ep.episode_number === 1) return [`Season ${ep.season_number} premiere`, 'premiere'];
      return ['New episode', 'episode'];
    };

    const addEpisode = (show, ep, recent = false) => {
      const date = T.episodeAirDate(show.id, ep);
      if (!inRange(date)) return;
      const item = itemOf(show, 'tv');
      const [tag, tone] = recent ? ['Recently aired', 'recent'] : episodeTag(show, ep);
      addEvent(date, item, tag, tone, {
        season: ep.season_number,
        episode: ep.episode_number,
        episodeName: ep.name && !/^Episode \d+$/i.test(ep.name) ? ep.name : '',
      });
    };

    const mapLimit = async (list, limit, fn) => {
      const out = [];
      let cursor = 0;
      const workers = Array.from({ length: Math.min(limit, list.length) }, async () => {
        while (cursor < list.length) {
          const at = cursor++;
          try { out[at] = await fn(list[at]); } catch { out[at] = null; }
        }
      });
      await Promise.all(workers);
      return out;
    };

    const results = await Promise.allSettled([
      T.tmdb('/discover/movie', { region, 'release_date.gte': start, 'release_date.lte': end, with_release_type: '2|3', sort_by: 'popularity.desc', page: 1 }),
      T.tmdb('/discover/movie', { region, 'release_date.gte': start, 'release_date.lte': end, with_release_type: '2|3', sort_by: 'popularity.desc', page: 2 }),
      T.tmdb('/discover/movie', { region, 'release_date.gte': start, 'release_date.lte': end, with_release_type: '4', sort_by: 'popularity.desc', page: 1 }),
      T.tmdb('/movie/upcoming', { region, page: 1 }),
      T.tmdb('/discover/tv', { 'first_air_date.gte': start, 'first_air_date.lte': end, sort_by: 'popularity.desc', page: 1 }),
      T.tmdb('/discover/tv', { 'air_date.gte': start, 'air_date.lte': end, 'vote_count.gte': 20, sort_by: 'popularity.desc', page: 1 }),
      T.tmdb('/discover/tv', { 'air_date.gte': start, 'air_date.lte': end, 'vote_count.gte': 20, sort_by: 'popularity.desc', page: 2 }),
      T.tmdb('/trending/tv/day'),
      T.tmdb('/trending/tv/week'),
      T.tmdb('/tv/on_the_air', { page: 1 }),
    ]);
    if (!ctx.alive()) return;

    const ok = (i) => results[i].status === 'fulfilled' ? results[i].value : null;
    const movieMap = new Map();
    const tvMap = new Map();
    T.wl.all().forEach((x) => {
      if (x.media_type === 'tv') tvMap.set(x.id, x);
      else movieMap.set(x.id, x);
    });
    [7, 8, 9, 4, 5, 6].forEach((i) => ((ok(i) || {}).results || []).forEach((x) => {
      if (x && x.id && !T.isPerson(x) && (x.poster_path || x.backdrop_path)) tvMap.set(x.id, x);
    }));
    [3, 0, 1, 2].forEach((i) => ((ok(i) || {}).results || []).forEach((x) => {
      if (x && x.id && !T.isPerson(x) && (x.poster_path || x.backdrop_path)) movieMap.set(x.id, x);
    }));

    await mapLimit([...movieMap.values()].slice(0, 36), 6, async (raw) => {
      let detail;
      try { detail = await T.tmdb(`/movie/${raw.id}`); } catch { detail = raw; }
      let releases = null;
      try { releases = await T.tmdb(`/movie/${raw.id}/release_dates`, { language: '' }); } catch {}
      const item = itemOf({ ...detail, ...raw }, 'movie');
      const block = ((releases && releases.results) || []).find((x) => x.iso_3166_1 === region)
        || ((releases && releases.results) || []).find((x) => x.iso_3166_1 === 'US');
      const dates = ((block && block.release_dates) || [])
        .map((x) => ({ type: x.type, date: T.dayKey(x.release_date) }))
        .filter((x) => x.date && inRange(x.date));
      const theatrical = dates.filter((x) => x.type === 2 || x.type === 3).sort((a, b) => a.date.localeCompare(b.date))[0];
      const digital = dates.filter((x) => x.type === 4).sort((a, b) => a.date.localeCompare(b.date))[0];
      if (theatrical) addEvent(theatrical.date, item, 'In theatres', 'theatre');
      if (digital) addEvent(digital.date, item, 'Digital release', 'digital');
      if (!theatrical && !digital) {
        const release = T.releaseDate({ ...detail, release_dates: releases }, region);
        if (inRange(release)) addEvent(release, item, 'Release', 'theatre');
      }
    });

    await mapLimit([...tvMap.values()].slice(0, 60), 6, async (raw) => {
      let show;
      try { show = await T.tmdb(`/tv/${raw.id}`); } catch { show = raw; }
      if (show.next_episode_to_air) addEpisode(show, show.next_episode_to_air);
      if (show.last_episode_to_air) addEpisode(show, show.last_episode_to_air, true);
      if (!show.next_episode_to_air && !show.last_episode_to_air && inRange(show.first_air_date)) {
        addEvent(show.first_air_date, itemOf(show, 'tv'), 'Series premiere', 'premiere', { season: 1, episode: 1 });
      }
      if (!T.wl.has(show.id)) return;
      const focus = new Set([show.next_episode_to_air && show.next_episode_to_air.season_number, show.last_episode_to_air && show.last_episode_to_air.season_number].filter(Boolean));
      if (!focus.size && show.number_of_seasons) focus.add(show.number_of_seasons);
      for (const season of focus) {
        let data;
        try { data = await T.tmdb(`/tv/${show.id}/season/${season}`); } catch { continue; }
        ((data && data.episodes) || []).forEach((ep) => addEpisode(show, ep));
      }
    });

    if (!ctx.alive()) return;
    const filtered = () => events
      .filter((e) => filter === 'all' || (filter === 'watchlist' ? T.wl.has(e.item.id) : e.item.media_type === filter))
      .sort((a, b) => a.date.localeCompare(b.date) || (b.item.vote_average || 0) - (a.item.vote_average || 0));

    const dayName = (key) => {
      const d = T.asDay(key);
      const diff = Math.round((d - today) / 864e5);
      if (diff === 0) return 'Today';
      if (diff === 1) return 'Tomorrow';
      if (diff === -1) return 'Yesterday';
      return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    };

    const setWlButton = (btn, item) => {
      const on = T.wl.has(item.id);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.title = on ? 'Remove from watchlist' : 'Add to watchlist';
      btn.innerHTML = `<i class="fas fa-${on ? 'check' : 'plus'}"></i>`;
    };

    const draw = () => {
      const list = filtered();
      if (!list.length) {
        daysEl.innerHTML = '';
        daysEl.style.display = 'none';
        listEl.innerHTML = T.empty('Nothing scheduled yet. No releases or new episodes match this filter.', 'calendar-days');
        return;
      }
      const groups = new Map();
      list.forEach((event) => {
        if (!groups.has(event.date)) groups.set(event.date, []);
        groups.get(event.date).push(event);
      });
      daysEl.style.display = '';
      daysEl.innerHTML = [...groups.keys()].map((key) => {
        const d = T.asDay(key);
        return `<button class="cal-day" type="button" data-jump="${key}">
          <small>${d.toLocaleDateString(undefined, { weekday: 'short' })}</small>
          <b>${d.getDate()}</b><i>${groups.get(key).length}</i></button>`;
      }).join('');
      listEl.innerHTML = [...groups.entries()].map(([key, rows]) => `<section class="agenda-day" id="day-${key}">
        <h3>${dayName(key)} <small>${rows.length} release${rows.length === 1 ? '' : 's'}</small></h3>
        ${rows.map((event, i) => {
          const item = event.item;
          const type = item.media_type;
          const wlKey = `${type}:${item.id}`;
          const on = T.wl.has(item.id);
          const episode = type === 'tv' && event.season
            ? `S${event.season} E${event.episode}${event.episodeName ? ` · ${esc(event.episodeName)}` : ''}`
            : '';
          const rating = item.vote_average ? `★ ${Number(item.vote_average).toFixed(1)}` : '';
          return `<article class="agenda-item">
            <a class="agenda-link" href="${T.detailHref(item)}">
              <span class="agenda-img">${item.backdrop_path
                ? `<img src="${T.backdrop(item.backdrop_path, 'w780')}" alt="" loading="lazy">`
                : `<i class="fas fa-${type === 'tv' ? 'tv' : 'film'}"></i>`}</span>
              <span class="agenda-text"><strong>${esc(item.title)}</strong>
                <span><em class="cal-tag cal-tone-${event.tone}">${esc(event.tag)}</em>${type === 'tv' ? 'Series' : 'Movie'}${episode ? ' · ' + episode : ''}${rating ? ' · ' + rating : ''}</span>
              </span>
            </a>
            <button class="cal-wl${on ? ' on' : ''}" type="button" data-cal-wl="${wlKey}" aria-pressed="${on}" title="${on ? 'Remove from watchlist' : 'Add to watchlist'}"><i class="fas fa-${on ? 'check' : 'plus'}"></i></button>
          </article>`;
        }).join('')}
      </section>`).join('');
      daysEl.querySelectorAll('[data-jump]').forEach((btn) => {
        btn.onclick = () => {
          const section = document.getElementById('day-' + btn.dataset.jump);
          if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
      });
    };

    listEl.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-cal-wl]');
      if (!btn) return;
      ev.preventDefault();
      const item = itemMap.get(btn.dataset.calWl);
      if (!item) return;
      const added = T.wl.toggle(item, item.media_type === 'tv');
      T.toast(added ? `${item.title} added to watchlist` : 'Removed from watchlist', 'success', 'bookmark');
      if (filter === 'watchlist') draw();
      else listEl.querySelectorAll('[data-cal-wl]').forEach((b) => {
        if (b.dataset.calWl === btn.dataset.calWl) setWlButton(b, item);
      });
    });

    draw();
  };

  const MOVIE_GENRES = [[28, 'Action'], [12, 'Adventure'], [16, 'Animation'], [35, 'Comedy'], [80, 'Crime'], [99, 'Documentary'], [18, 'Drama'], [10751, 'Family'], [14, 'Fantasy'], [36, 'History'], [27, 'Horror'], [10402, 'Music'], [9648, 'Mystery'], [10749, 'Romance'], [878, 'Science Fiction'], [10770, 'TV Movie'], [53, 'Thriller'], [10752, 'War'], [37, 'Western']];
  const TV_GENRES = [[10759, 'Action & Adventure'], [16, 'Animation'], [35, 'Comedy'], [80, 'Crime'], [99, 'Documentary'], [18, 'Drama'], [10751, 'Family'], [10762, 'Kids'], [9648, 'Mystery'], [10763, 'News'], [10764, 'Reality'], [10765, 'Sci-Fi & Fantasy'], [10766, 'Soap'], [10767, 'Talk'], [10768, 'War & Politics'], [37, 'Western']];

  P.search = (app, ctx, params, query) => {
    const st = { type: query.get('type') === 'tv' ? 'tv' : 'movie', q: query.get('q') || '', genre: '', year: '', sort: 'popularity.desc', providers: [], allProviders: [], provSearch: '' };
    const region = window.TOU_CONFIG.WATCH_REGION || 'US';

    app.innerHTML = `<div class="search-hero"><h1>Search</h1><p>Find any movie or series!</p>
      <div class="search-box-wrap"><i class="fas fa-magnifying-glass search-icon"></i>
        <input class="search-input" id="sq" type="text" placeholder="Type a title or keyword…" autocomplete="off"></div>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:20px" id="type-btns">
        <button class="filter-btn" data-type="movie">Movies</button><button class="filter-btn" data-type="tv">Series</button></div>
      <div class="filter-row" style="margin-top:16px">
        <select class="filter-select" id="sgenre"></select>
        <input class="filter-input" id="syear" type="number" placeholder="Year" min="1900" max="2035">
        <select class="filter-select" id="ssort">
          <option value="popularity.desc">Most popular</option><option value="vote_average.desc">Highest rated</option>
          <option value="release_date.desc">Newest first</option><option value="release_date.asc">Oldest first</option></select>
        <div class="prov-dd" id="prov">
          <button class="prov-btn" type="button"><i class="fas fa-tv"></i><span id="prov-label">Streaming on…</span><i class="fas fa-chevron-down prov-chev"></i></button>
          <div class="prov-menu" hidden>
            <div class="prov-search"><i class="fas fa-magnifying-glass"></i><input type="text" placeholder="Search providers…"></div>
            <div class="prov-list"></div>
            <div class="prov-foot" hidden><span id="prov-count"></span><button type="button" id="prov-clear">Clear all</button></div>
          </div>
        </div>
      </div>
      <div style="margin-top:14px;min-height:28px"><div id="sel-provs"></div></div>
      </div>
      <div class="page-content"><div class="content-grid"></div></div>`;

    const $ = (s) => app.querySelector(s);
    const input = $('#sq'), grid = $('.content-grid'), prov = $('#prov'), menu = prov.querySelector('.prov-menu');
    input.value = st.q;
    setTimeout(() => input.focus(), 0);

    let page = 1, total = 1, busy = false, gen = 0, debounce;
    const isSearch = () => !!st.q.trim();

    function drawControls() {
      app.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('active', b.dataset.type === st.type));
      const genres = st.type === 'tv' ? TV_GENRES : MOVIE_GENRES;
      $('#sgenre').innerHTML = '<option value="">All genres</option>' + genres.map(([id, n]) => `<option value="${id}"${String(id) === st.genre ? ' selected' : ''}>${n}</option>`).join('');
      $('#ssort').style.display = isSearch() ? 'none' : '';
      prov.classList.toggle('disabled', isSearch());
      prov.querySelector('.prov-btn').title = isSearch() ? 'Provider filter unavailable during keyword search' : '';
      $('#prov-label').textContent = st.providers.length ? `${st.providers.length} provider${st.providers.length > 1 ? 's' : ''}` : 'Streaming on…';
      prov.classList.toggle('has-sel', st.providers.length > 0);
      const byId = new Map(st.allProviders.map((p) => [p.provider_id, p]));
      if (!isSearch() && st.providers.length) {
        $('#sel-provs').innerHTML = `<span class="sel-provs-label">Browsing ${st.type === 'tv' ? 'Series' : 'Movies'} on</span>` +
          st.providers.map((id) => byId.get(id)).filter(Boolean).map((p) =>
            `<span class="sel-prov"><img src="${T.logo(p.logo_path)}" alt="" data-nofallback="1">${esc(p.provider_name)}<button type="button" data-unprov="${p.provider_id}" aria-label="Remove"><i class="fas fa-xmark"></i></button></span>`).join('');
      } else {
        $('#sel-provs').innerHTML = '';
      }
      drawProvList();
    }

    function drawProvList() {
      const f = st.provSearch.toLowerCase();
      const list = st.allProviders.filter((p) => p.provider_name.toLowerCase().includes(f));
      prov.querySelector('.prov-list').innerHTML = !st.allProviders.length ? '<div class="prov-msg">Loading…</div>' : !list.length ? '<div class="prov-msg">No providers found</div>'
        : list.map((p) => { const on = st.providers.includes(p.provider_id); return `<div class="prov-item${on ? ' on' : ''}" data-prov="${p.provider_id}"><img src="${T.logo(p.logo_path)}" alt="" loading="lazy" data-nofallback="1"><span>${esc(p.provider_name)}</span><i class="prov-check">${on ? '<i class="fas fa-check"></i>' : ''}</i></div>`; }).join('');
      prov.querySelector('.prov-foot').hidden = !st.providers.length;
      $('#prov-count').textContent = `${st.providers.length} selected`;
    }

    function loadProviders() {
      st.allProviders = [];
      T.tmdb(`/watch/providers/${st.type}`, { watch_region: region }).then((d) => {
        if (!ctx.alive()) return;
        st.allProviders = (d.results || []).sort((a, b) => a.display_priority - b.display_priority);
        drawControls();
      }).catch(() => {});
    }

    function build(p) {
      const q = st.q.trim();
      if (q) {
        const params = { query: q, page: p };
        if (st.year) params[st.type === 'tv' ? 'first_air_date_year' : 'year'] = st.year;
        return [`/search/${st.type}`, params];
      }
      const params = { sort_by: st.sort, page: p, 'vote_count.gte': 30, watch_region: region };
      if (st.genre) params.with_genres = st.genre;
      if (st.year) params[st.type === 'tv' ? 'first_air_date_year' : 'primary_release_year'] = st.year;
      if (st.providers.length) params.with_watch_providers = st.providers.join('|');
      return [`/discover/${st.type}`, params];
    }

    async function load(reset) {
      if (busy && !reset) return;
      const my = reset ? ++gen : gen;
      busy = true;
      const p = reset ? 1 : page + 1;
      if (reset) grid.innerHTML = T.skeletons(20);
      try {
        const [ep, params] = build(p);
        const d = await T.tmdb(ep, params);
        if (!ctx.alive() || my !== gen) return;
        page = p; total = d.total_pages || 1;
        const html = (d.results || []).map((r) => T.card({ ...r, media_type: st.type })).join('');
        if (reset) grid.innerHTML = html || T.empty('Nothing found.'); else grid.insertAdjacentHTML('beforeend', html);
      } catch {
        if (my === gen && reset) grid.innerHTML = T.empty('Could not load results.', 'circle-exclamation');
      } finally { if (my === gen) busy = false; }
    }

    const refresh = (delay = 0) => {
      clearTimeout(debounce);
      drawControls();
      debounce = setTimeout(() => load(true), delay);
      const qs = new URLSearchParams();
      if (st.q.trim()) qs.set('q', st.q.trim());
      if (st.type === 'tv') qs.set('type', 'tv');
      history.replaceState(history.state, '', '#/search' + (qs.toString() ? '?' + qs : ''));
    };
    ctx.onCleanup(() => clearTimeout(debounce));

    input.addEventListener('input', () => { st.q = input.value; refresh(st.q.trim() ? 380 : 0); });
    $('#type-btns').addEventListener('click', (e) => {
      const b = e.target.closest('[data-type]');
      if (!b || b.dataset.type === st.type) return;
      st.type = b.dataset.type; st.genre = ''; st.providers = [];
      loadProviders(); refresh();
    });
    $('#sgenre').addEventListener('change', (e) => { st.genre = e.target.value; refresh(); });
    $('#syear').addEventListener('input', (e) => { st.year = e.target.value; refresh(300); });
    $('#ssort').addEventListener('change', (e) => { st.sort = e.target.value; refresh(); });

    prov.querySelector('.prov-btn').addEventListener('click', () => {
      if (isSearch()) return;
      menu.hidden = !menu.hidden;
      prov.classList.toggle('open', !menu.hidden);
      if (!menu.hidden) {
        const r = prov.getBoundingClientRect();
        prov.classList.toggle('open-left', r.left + Math.min(268, innerWidth - 24) > innerWidth - 12);
        menu.querySelector('input').focus();
      }
    });
    menu.querySelector('input').addEventListener('input', (e) => { st.provSearch = e.target.value; drawProvList(); });
    menu.addEventListener('click', (e) => {
      const it = e.target.closest('[data-prov]');
      if (it) {
        const id = +it.dataset.prov;
        st.providers = st.providers.includes(id) ? st.providers.filter((x) => x !== id) : [...st.providers, id];
        refresh();
      }
      if (e.target.closest('#prov-clear')) { st.providers = []; refresh(); }
    });
    $('#sel-provs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-unprov]');
      if (b) { st.providers = st.providers.filter((x) => x !== +b.dataset.unprov); refresh(); }
    });
    const outside = (e) => { if (!prov.contains(e.target)) { menu.hidden = true; prov.classList.remove('open'); } };
    document.addEventListener('mousedown', outside);
    ctx.onCleanup(() => document.removeEventListener('mousedown', outside));

    T.infiniteScroll(ctx, () => { if (!busy && page < total) load(false); });
    loadProviders();
    refresh();
  };

  function detailFacts(d, isTv) {
    const items = [];
    if (d.status) items.push(['Status', d.status]);
    const date = isTv ? d.first_air_date : T.releaseDate(d);
    if (date) items.push([isTv ? 'First aired' : 'Release date', T.fmtDate(date)]);
    if (isTv) {
      if (d.next_episode_to_air) {
        const ep = d.next_episode_to_air;
        const air = T.episodeAirDate(d.id, ep);
        if (air) items.push(['Next episode', `S${ep.season_number} E${ep.episode_number} · ${T.fmtDate(air)}`]);
      }
      if (d.number_of_seasons) items.push(['Seasons', d.number_of_seasons]);
      if (d.number_of_episodes) items.push(['Episodes', d.number_of_episodes]);
    } else if (d.runtime) items.push(['Runtime', `${d.runtime} min`]);
    if (d.genres && d.genres.length) items.push(['Genres', d.genres.map((g) => g.name).join(', ')]);
    if (d.original_language) items.push(['Original language', T.langName(d.original_language)]);
    const makers = isTv ? (d.networks || []) : (d.production_companies || []).slice(0, 3);
    if (makers.length) items.push([isTv ? 'Networks' : 'Studios', makers.map((m) => m.name).join(', ')]);
    if (d.production_countries && d.production_countries.length) items.push(['Country', d.production_countries.map((c) => c.name).join(', ')]);
    return items.length ? `<div class="detail-facts">${items.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : '';
  }

  function watchProvidersBlock(d, type, id) {
    const region = T.userRegion();
    const all = (d['watch/providers'] && d['watch/providers'].results) || {};
    const block = all[region] || all.US;
    if (!block) return '';
    const groups = [
      ['Stream', [...(block.flatrate || []), ...(block.free || []), ...(block.ads || [])]],
      ['Rent', block.rent || []],
      ['Buy', block.buy || []],
    ];
    const rows = groups.map(([label, list]) => {
      const seen = new Set();
      const uniq = list.filter((p) => { if (seen.has(p.provider_id)) return false; seen.add(p.provider_id); return true; });
      if (!uniq.length) return '';
      return `<div class="wp-group"><span class="wp-label">${label}</span><div class="wp-list">${uniq.map((p) =>
        `<a class="wp-prov" href="${esc(block.link || `https://www.themoviedb.org/${type}/${id}/watch`)}" target="_blank" rel="noopener" title="${esc(p.provider_name)}">
          <img src="${T.logo(p.logo_path)}" alt="${esc(p.provider_name)}" loading="lazy" data-nofallback="1"><span>${esc(p.provider_name)}</span></a>`).join('')}</div></div>`;
    }).join('');
    if (!rows) return '';
    return `<div class="detail-section wp-box"><h2 class="detail-h2">Where to watch</h2>${rows}
      <p class="wp-note">Availability from TMDB / JustWatch in ${esc(region)}.</p></div>`;
  }

  function moreLikeBlock(d, isTv) {
    const seen = new Set([d.id]);
    const list = [...((d.recommendations && d.recommendations.results) || []), ...((d.similar && d.similar.results) || [])]
      .filter((x) => {
        if (!x || seen.has(x.id) || !(x.poster_path || x.backdrop_path)) return false;
        seen.add(x.id); return true;
      }).slice(0, 20);
    if (!list.length) return '';
    return `<div class="detail-section"><h2 class="detail-h2">More Like This</h2>
      <div class="movie-list-wrapper detail-rail-wrap"><i class="arrow arrow-left fas fa-chevron-left"></i>
      <div class="movie-list">${list.map((x) => T.card(x, isTv)).join('')}</div>
      <i class="arrow arrow-right fas fa-chevron-right"></i></div></div>`;
  }

  P.detail = (type) => async (app, ctx, params) => {
    const id = params.id;
    const isTv = type === 'tv';
    app.innerHTML = '<div class="page-content" style="min-height:60vh"></div>';
    let d;
    try {
      d = await T.tmdb(`/${type}/${id}`, isTv
        ? { append_to_response: 'recommendations,similar,watch/providers,external_ids' }
        : { append_to_response: 'recommendations,similar,release_dates,watch/providers,external_ids' });
    } catch {
      if (ctx.alive()) app.innerHTML = '<div style="min-height:60vh;padding-top:100px">' + T.empty('Not found.', 'circle-exclamation') + '</div>';
      return;
    }
    if (!ctx.alive()) return;
    document.title = `${T.titleOf(d)} — Xenon Movies`;

    const title = T.titleOf(d), year = T.yearOf(d), rating = d.vote_average ? d.vote_average.toFixed(1) : '—';
    const cw = T.cw.get(d.id);

    let seasonObjs = (d.seasons || []).filter((s) => s.season_number > 0);
    if (isTv && T.settings.hideUnreleased()) {
      const aired = seasonObjs.filter((s) => !T.future(s.air_date));
      const future = seasonObjs.filter((s) => T.future(s.air_date)).sort((a, b) => T.dayKey(a.air_date).localeCompare(T.dayKey(b.air_date)));
      seasonObjs = future.length ? [...aired, future[0]] : aired;
      if (!seasonObjs.length) seasonObjs = (d.seasons || []).filter((s) => s.season_number > 0).slice(-1);
    }
    const seasons = seasonObjs.map((s) => s.season_number);
    let season = isTv ? (cw && cw.media_type === 'tv' && cw.season) || seasons[0] || 1 : null;

    let warn = false;
    if (!isTv) {
      const rel = (d.release_dates && d.release_dates.results) || [];
      const hasType = (t) => rel.some((c) => (c.release_dates || []).some((r) => r.type === t));
      const release = T.releaseDate(d);
      const days = release ? (T.asDay(T.todayKey()) - T.asDay(release)) / 864e5 : null;
      warn = hasType(3) && !hasType(4) && (['Rumored', 'In Production', 'Post Production', 'Planned'].includes(d.status) || (days !== null && days >= 0 && days <= 45));
    } else {
      warn = T.future(d.first_air_date) || ['Rumored', 'Planned', 'In Production', 'Post Production'].includes(d.status);
    }

    const movieKey = T.watched.movieKey(d.id);
    const epKey = (s, e) => T.watched.episodeKey(d.id, s, e);
    const facts = detailFacts(d, isTv);
    const providers = watchProvidersBlock(d, type, id);

    app.innerHTML = `<div class="detail-page">
      <div class="detail-hero"${d.backdrop_path ? ` style="background-image:linear-gradient(to top, var(--bg, #0a0a0f), transparent 60%), url(${T.backdrop(d.backdrop_path, 'original')})"` : ''}>
        <button class="player-back-btn detail-back" id="back">‹ Back</button></div>
      <div class="container detail-body">
        <div class="modal-meta"><span class="modal-badge">${isTv ? 'Series' : 'Movie'}</span><span class="modal-rating">★ ${rating}</span>
          ${year ? `<span>${year}</span>` : ''}${d.original_language ? `<span>${esc(d.original_language.toUpperCase())}</span>` : ''}
          ${d.number_of_seasons ? `<span>${d.number_of_seasons} Season${d.number_of_seasons > 1 ? 's' : ''}</span>` : ''}</div>
        <h1 class="detail-title">${esc(title)}</h1>
        ${d.tagline ? `<p class="detail-tagline">${esc(d.tagline)}</p>` : ''}
        ${warn ? '<div class="theater-warn">⚠ In theaters, newly released, or unreleased — Streams may be scarce, low quality, or not available</div>' : ''}
        <p class="modal-overview" style="max-width:720px">${esc(d.overview || 'No description available.')}</p>
        <div class="modal-actions" style="margin-top:22px">
          <a class="btn-primary" id="play" href="#">▶ ${isTv ? (cw && cw.media_type === 'tv' ? `CONTINUE S${cw.season} E${cw.episode}` : 'PLAY') : 'WATCH NOW'}</a>
          <button class="btn-secondary" id="wl"></button>
          ${isTv ? '' : '<button class="btn-secondary" id="watched"></button>'}
          <a class="btn-secondary" href="https://www.themoviedb.org/${type}/${id}" target="_blank" rel="noopener">TMDB</a></div>
        ${facts}
        ${providers}
        ${isTv ? `<div style="margin-top:34px"><div class="ep-head"><div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
          <h2 class="movie-list-title" style="margin:0">Episodes</h2>
          <select class="picker-input" id="season" style="min-width:130px">${seasons.map((s) => `<option value="${s}"${s === season ? ' selected' : ''}>Season ${s}</option>`).join('')}</select>
          <button class="btn-secondary btn-compact" id="mark-season" type="button">Mark season watched</button></div></div>
          <div id="eps" style="display:flex;flex-direction:column;gap:10px"></div></div>` : ''}
        <div id="more"></div>
      </div></div>`;

    app.querySelector('#back').onclick = () => T.back('#/');
    app.querySelector('#play').href = isTv
      ? T.watchHref(id, true, (cw && cw.media_type === 'tv' && cw.season) || season, (cw && cw.media_type === 'tv' && cw.episode) || 1)
      : T.watchHref(id, false);

    const wlBtn = app.querySelector('#wl');
    const drawWl = () => {
      const inWl = T.wl.has(d.id);
      wlBtn.textContent = inWl ? '✓ IN WATCHLIST' : '+ WATCHLIST';
      wlBtn.style.borderColor = inWl ? 'var(--accent)' : '';
      wlBtn.style.color = inWl ? 'var(--accent)' : '';
    };
    wlBtn.onclick = () => {
      if (T.wl.has(d.id)) { T.wl.remove(d.id); T.toast('Removed from watchlist', 'success', 'bookmark'); }
      else { T.wl.add({ ...d, media_type: type }, isTv); T.toast(`${title} added to watchlist`, 'success', 'bookmark'); }
      drawWl();
    };
    drawWl();

    if (!isTv) {
      const wBtn = app.querySelector('#watched');
      const drawWatched = () => {
        const on = T.watched.isMovie(d.id);
        wBtn.innerHTML = on ? '<i class="fas fa-check"></i> WATCHED' : 'MARK WATCHED';
        wBtn.classList.toggle('is-on', on);
      };
      wBtn.onclick = () => {
        const on = T.watched.toggle(movieKey);
        T.toast(on ? 'Marked watched' : 'Marked unwatched', 'success', on ? 'circle-check' : 'circle-xmark');
        drawWatched();
      };
      drawWatched();

      const more = app.querySelector('#more');
      if (more) {
        more.innerHTML = moreLikeBlock(d, false);
        const wrap = more.querySelector('.detail-rail-wrap');
        if (wrap) {
          const rail = wrap.querySelector('.movie-list');
          wrap.querySelector('.arrow-left').onclick = () => rail.scrollBy({ left: -560, behavior: 'smooth' });
          wrap.querySelector('.arrow-right').onclick = () => rail.scrollBy({ left: 560, behavior: 'smooth' });
        }
      }
    } else {
      const eps = app.querySelector('#eps');
      const seasonBtn = app.querySelector('#mark-season');
      let epList = [];
      const airDate = (ep) => T.episodeAirDate(d.id, ep);

      const filterEps = (list) => {
        if (!T.settings.hideUnreleased()) return list;
        const aired = list.filter((e) => !T.future(airDate(e)));
        const future = list.filter((e) => T.future(airDate(e))).sort((a, b) => T.dayKey(airDate(a)).localeCompare(T.dayKey(airDate(b))));
        if (future.length) aired.push(future[0]);
        return aired;
      };

      const updateSeasonBtn = () => {
        const aired = epList.filter((e) => !T.future(airDate(e)));
        const all = aired.length > 0 && aired.every((e) => T.watched.has(epKey(season, e.episode_number)));
        seasonBtn.textContent = all ? 'Unmark season' : 'Mark season watched';
        seasonBtn.classList.toggle('is-on', all);
        seasonBtn.disabled = !aired.length;
      };

      const renderEps = () => {
        const s = season;
        const hideSpoilers = T.settings.hideSpoilers();
        eps.innerHTML = epList.length ? epList.map((ep) => {
          const key = epKey(s, ep.episode_number);
          const watched = T.watched.has(key);
          const spoiler = hideSpoilers && !watched;
          const air = airDate(ep);
          const soon = T.future(air);
          return `<a class="ep-row${watched ? ' is-watched' : ''}${soon ? ' is-unreleased' : ''}" href="${T.watchHref(id, true, s, ep.episode_number)}">
            <div class="ep-thumb${spoiler ? ' is-spoiler' : ''}" style="position:relative">${ep.still_path
              ? `<img src="${T.poster(ep.still_path, 'w185')}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:6px">`
              : '<div class="ep-thumb-fallback">▶</div>'}</div>
            <div class="ep-info"><div class="ep-title"><span class="ep-num">E${ep.episode_number}</span> ${esc(ep.name || 'Episode ' + ep.episode_number)}
              ${watched ? '<span class="ep-watched-tag"><i class="fas fa-check"></i> Watched</span>' : ''}
              ${soon ? `<span class="ep-soon-tag">Upcoming${air ? ' · ' + esc(T.fmtDate(air)) : ''}</span>` : ''}</div>
              ${ep.overview ? `<div class="ep-desc${spoiler ? ' is-spoiler' : ''}" ${spoiler ? 'data-reveal title="Hidden until watched — click to reveal"' : ''}>${esc(ep.overview)}</div>` : ''}</div>
            <span class="ep-watch-btn${watched ? ' on' : ''}" role="button" tabindex="0" data-watch="${key}" title="${watched ? 'Mark unwatched' : 'Mark watched'}" aria-label="${watched ? 'Mark unwatched' : 'Mark watched'}"><i class="fas fa-check"></i></span></a>`;
        }).join('') : '<div style="color:var(--muted);padding:8px 0">No episodes found.</div>';
        updateSeasonBtn();
      };

      const loadSeason = async () => {
        eps.innerHTML = '<div style="color:var(--muted);padding:8px 0">Loading episodes…</div>';
        const s = season;
        let list = [];
        try { list = (await T.tmdb(`/tv/${id}/season/${s}`)).episodes || []; } catch {}
        if (!ctx.alive() || s !== season) return;
        epList = filterEps(list);
        renderEps();
      };

      eps.addEventListener('click', (ev) => {
        const reveal = ev.target.closest('[data-reveal]');
        if (reveal) {
          ev.preventDefault(); ev.stopPropagation();
          reveal.classList.remove('is-spoiler');
          reveal.removeAttribute('data-reveal');
          reveal.removeAttribute('title');
          return;
        }
        const btn = ev.target.closest('[data-watch]');
        if (!btn) return;
        ev.preventDefault(); ev.stopPropagation();
        const on = T.watched.toggle(btn.dataset.watch);
        T.toast(on ? 'Marked watched' : 'Marked unwatched', 'success', on ? 'circle-check' : 'circle-xmark');
        renderEps();
      });
      eps.addEventListener('keydown', (ev) => {
        const btn = ev.target.closest('[data-watch]');
        if (!btn || (ev.key !== 'Enter' && ev.key !== ' ')) return;
        ev.preventDefault(); ev.stopPropagation();
        const on = T.watched.toggle(btn.dataset.watch);
        T.toast(on ? 'Marked watched' : 'Marked unwatched', 'success', on ? 'circle-check' : 'circle-xmark');
        renderEps();
      });

      seasonBtn.onclick = () => {
        const aired = epList.filter((e) => !T.future(airDate(e)));
        if (!aired.length) return;
        const keys = aired.map((e) => epKey(season, e.episode_number));
        const all = aired.every((e) => T.watched.has(epKey(season, e.episode_number)));
        T.watched.setMany(keys, !all);
        T.toast(!all ? 'Season marked watched' : 'Season marked unwatched', 'success', !all ? 'circle-check' : 'circle-xmark');
        renderEps();
      };

      app.querySelector('#season').onchange = (e) => {
        season = +e.target.value;
        loadSeason();
      };
      loadSeason();

      const more = app.querySelector('#more');
      if (more) {
        more.innerHTML = moreLikeBlock(d, true);
        const wrap = more.querySelector('.detail-rail-wrap');
        if (wrap) {
          const rail = wrap.querySelector('.movie-list');
          wrap.querySelector('.arrow-left').onclick = () => rail.scrollBy({ left: -560, behavior: 'smooth' });
          wrap.querySelector('.arrow-right').onclick = () => rail.scrollBy({ left: 560, behavior: 'smooth' });
        }
      }
    }

    if (warn && !T.settings.theaterDismissed()) {
      setTimeout(() => {
        if (!ctx.alive() || T.modalOpen()) return;
        const m = T.modal(`<h2 class="modal-title">Heads up</h2>
          <p class="modal-overview"><strong>In theaters, newly released, or unreleased</strong> — streams may be scarce, low quality, or not available.</p>
          <p class="modal-overview">This title is still in cinemas or hasn't had a digital release yet. If the player is empty or cam-quality, try another source or check back later.</p>
          <label class="modal-check"><input type="checkbox" id="theater-never"> Don't show this warning again</label>
          <div class="modal-actions"><button class="btn-primary" type="button" data-close>Got it</button></div>`, { label: 'Stream quality warning' });
        const never = m.el.querySelector('#theater-never');
        if (never) never.addEventListener('change', (e) => T.settings.setBool('theater_dismissed', e.target.checked));
      }, 450);
    }
  };

  P.watch = (kind) => async (app, ctx, params, query) => {
    const id = params.id;
    const isTv = kind === 'tv';
    const season = isTv ? parseInt(params.season) || 1 : null;
    const episode = isTv ? parseInt(params.episode) || 1 : null;
    const fallback = isTv ? `#/tv/${id}` : `#/movie/${id}`;
    const sources = T.sourcesFor(kind);
    let current = sources.find((s) => s.name === 'vidrift') || sources[0] || null;

    app.innerHTML = `<div class="watch-page">
      <div class="watch-bar">
        <button class="player-back-btn" id="back">‹ Back</button>
        <div class="watch-title" id="wtitle">Loading…</div>
        <div class="watch-bar-right">
          <button class="player-ep-btn" id="reload-player" title="Reload if an ad page appears"><i class="fas fa-rotate"></i> Reload</button>
          <button class="player-ep-btn watch-mark" id="watched" title="Mark watched"><i class="fas fa-check"></i></button>
          ${isTv ? `<select class="ep-pick" id="ep" title="Episode"><option>S${season} E${episode}</option></select>
            <button class="player-ep-btn" id="prev">‹ Prev</button><button class="player-ep-btn" id="next">Next ›</button>` : ''}
        </div>
      </div>
      <div class="watch-frame" id="frame" style="position:relative">
        <div id="click-shield" style="position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;justify-content:flex-end;background:linear-gradient(0deg,rgba(0,0,0,.65) 0%,transparent 40%)">
          <div style="display:flex;gap:8px;justify-content:center;align-items:center;padding:14px;flex-wrap:wrap">
            <button type="button" id="ctl-play" class="player-ep-btn" style="padding:10px 16px;font-weight:700">Play</button>
            <button type="button" id="ctl-pause" class="player-ep-btn" style="padding:10px 16px;font-weight:700">Pause</button>
            <button type="button" id="ctl-fs" class="player-ep-btn" style="padding:10px 16px;font-weight:700">Fullscreen</button>
            <button type="button" id="ctl-unlock" class="player-ep-btn" style="padding:10px 16px" title="Allows clicks into the player (may trigger ads)">Unlock clicks</button>
          </div>
          <div style="text-align:center;color:#9aa;font-size:12px;padding:0 12px 12px">Clicks are blocked so ad redirects cannot fire. Use these controls instead.</div>
        </div>
      </div></div>`;
    document.body.classList.add('is-watch');
    ctx.onCleanup(() => document.body.classList.remove('is-watch'));
    app.querySelector('#back').onclick = () => T.back(fallback);

    const frame = app.querySelector('#frame');
    if (!current) { frame.innerHTML = T.empty('No sources configured for this type. Add one in js/sources.js.', 'triangle-exclamation'); return; }

    let info = null;
    try { info = await T.tmdb(`/${kind}/${id}`, { append_to_response: 'external_ids' }); } catch {}
    if (!ctx.alive()) return;

    // Resume where you stopped (2-95% in), a few seconds early so you catch the line.
    const resumeAt = () => {
      const p = T.progress.get(id, isTv, season, episode);
      return p && p.time / p.duration > 0.02 && p.time / p.duration < 0.95 ? Math.max(0, Math.floor(p.time - 5)) : 0;
    };
    const meta = {
      type: kind, tmdbId: id, season, episode, startAt: resumeAt(),
      imdbId: (info && (info.imdb_id || (info.external_ids && info.external_ids.imdb_id))) || null,
      title: info ? T.titleOf(info) : '', year: info ? T.yearOf(info) : '',
    };
    const name = info ? T.titleOf(info) : 'Now Playing';
    app.querySelector('#wtitle').textContent = isTv ? `${name} — S${season} E${episode}` : name;
    document.title = (isTv ? `${name} S${season}E${episode}` : name) + ' — Xenon Movies';
    if (info) T.cw.set({ ...info, media_type: kind }, isTv, season, episode);

    const watchKey = isTv ? T.watched.episodeKey(id, season, episode) : T.watched.movieKey(id);
    if (T.settings.autoWatched()) T.watched.setMany(watchKey, true);
    const markBtn = app.querySelector('#watched');
    const drawMark = () => {
      const on = T.watched.has(watchKey);
      markBtn.innerHTML = on ? '<i class="fas fa-check"></i> Watched' : '<i class="fas fa-check"></i> Mark';
      markBtn.classList.toggle('is-on', on);
      markBtn.title = on ? 'Mark unwatched' : 'Mark watched';
    };
    markBtn.onclick = () => {
      const on = T.watched.toggle(watchKey);
      T.toast(on ? 'Marked watched' : 'Marked unwatched', 'success', on ? 'circle-check' : 'circle-xmark');
      drawMark();
    };
    drawMark();

    let iframe = null;
    const playerSrcdoc = (url) => {
      const u = String(url).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
      return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style></head><body><iframe id="p" src="${u}" allow="autoplay;encrypted-media;fullscreen;picture-in-picture;web-share" allowfullscreen webkitallowfullscreen mozallowfullscreen referrerpolicy="origin"></iframe><script>
window.open=function(){return null};
window.addEventListener('message',function(e){
  try{
    var p=document.getElementById('p');
    if(!p||!p.contentWindow)return;
    // forward parent control messages into the embed
    if(e.data&&e.data.__xenon){ p.contentWindow.postMessage(e.data.payload,'*'); return; }
    // bubble embed events up to parent
    if(e.source===p.contentWindow) parent.postMessage(e.data,'*');
  }catch(err){}
});
<\/script></body></html>`;
    };
    let playAttempt = 0;
    let adRestores = 0;
    let cleanSrc = '';
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isMobile = isIOS || /Android|Mobile/i.test(navigator.userAgent);
    const play = (opts = {}) => {
      const auto = !!opts.auto;
      const fromAd = !!opts.fromAd;
      if (!auto && !fromAd) { playAttempt = 0; adRestores = 0; }
      playAttempt += 1;
      const f = document.createElement('iframe');
      f.setAttribute('allowfullscreen', '');
      f.setAttribute('webkitallowfullscreen', '');
      f.setAttribute('mozallowfullscreen', '');
      // Nested player: outer iframe sandboxed (blocks redirects/top-nav/popups).
      // Inner embed has no sandbox so vidrift pause still works.
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-presentation allow-fullscreen');
      f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; web-share';
      f.removeAttribute('title');
      f.referrerPolicy = 'origin';
      const base = T.sourceURL(current, meta);
      cleanSrc = base + (base.indexOf('?') >= 0 ? '&' : '?') + '_ts=' + Date.now() + '&_try=' + playAttempt;
      f.removeAttribute('src');
      f.srcdoc = playerSrcdoc(cleanSrc);
      if (iframe) iframe.replaceWith(f); else frame.appendChild(f);
      iframe = f;

      // If the embed navigates to an interstitial/ad document, the iframe fires another load.
      // Bounce back to the clean player URL (limited times to avoid loops).
      let loads = 0;
      f.addEventListener('load', () => {
        loads += 1;
        if (loads <= 1) return;
        if (adRestores >= 2) return;
        if (iframe !== f) return;
        adRestores += 1;
        setTimeout(() => {
          if (iframe !== f) return;
          const restored = base + (base.indexOf('?') >= 0 ? '&' : '?') + '_ts=' + Date.now() + '&_restore=' + adRestores;
          cleanSrc = restored;
          f.srcdoc = playerSrcdoc(restored);
          if (T.toast) T.toast('Blocked an in-player ad page — restored stream', 'info', 'shield-halved');
        }, 120);
      });

      // Low-end / flaky first load: automatically rebuild the player once
      if (playAttempt === 1 && !fromAd) {
        const retryMs = isMobile ? 2200 : 3500;
        const timer = setTimeout(() => {
          if (playAttempt === 1 && iframe === f) play({ auto: true });
        }, retryMs);
        f.addEventListener('load', () => {
          if (isMobile && playAttempt === 1) {
            clearTimeout(timer);
            setTimeout(() => {
              if (playAttempt === 1 && iframe === f) play({ auto: true });
            }, 900);
          }
        }, { once: true });
      }
    };
    play();
    const reloadBtn = app.querySelector('#reload-player');
    if (reloadBtn) reloadBtn.onclick = () => { playAttempt = 0; adRestores = 0; play(); if (T.toast) T.toast('Player reloaded', 'info', 'rotate'); };

    const shield = app.querySelector('#click-shield');
    const sendPlayer = (payload) => {
      try {
        if (!iframe || !iframe.contentWindow) return;
        // Try several common control payloads
        const msgs = [
          { __xenon: true, payload },
          payload,
          { event: payload.action || payload.type },
          { type: payload.action || payload.type },
          { action: payload.action || payload.type },
        ];
        msgs.forEach((m) => { try { iframe.contentWindow.postMessage(m, '*'); } catch (_) {} });
      } catch (_) {}
    };
    const ctlPlay = app.querySelector('#ctl-play');
    const ctlPause = app.querySelector('#ctl-pause');
    const ctlFs = app.querySelector('#ctl-fs');
    const ctlUnlock = app.querySelector('#ctl-unlock');
    if (ctlPlay) ctlPlay.onclick = (e) => { e.preventDefault(); sendPlayer({ action: 'play', type: 'play', command: 'play' }); };
    if (ctlPause) ctlPause.onclick = (e) => { e.preventDefault(); sendPlayer({ action: 'pause', type: 'pause', command: 'pause' }); };
    if (ctlFs) ctlFs.onclick = (e) => {
      e.preventDefault();
      const el = frame;
      if (!document.fullscreenElement) (el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen || (()=>{})).call(el);
      else (document.exitFullscreen || document.webkitExitFullscreen || (()=>{})).call(document);
    };
    if (ctlUnlock) ctlUnlock.onclick = (e) => {
      e.preventDefault();
      if (shield) shield.style.display = 'none';
      if (T.toast) T.toast('Player clicks unlocked — ads may trigger', 'info', 'hand-pointer');
    };

    if (T.setWatchGuard) T.setWatchGuard(true);
    ctx.onCleanup(() => { if (T.setWatchGuard) T.setWatchGuard(false); });

    /* ---------- progress -> continue watching (ported from Showman) ----------
       Players post playback progress to this page. readMsg() digs the numbers
       out of whichever shape arrives (Vidy's PLAYER_EVENT, Vidstuck's
       { timestamp, duration, season, episode }, Vidora's nested media data…). */
    let lastSave = 0;
    let lastEnded = false;
    let endedPending = false;
    let autoMarked = false;
    let onEnded = null;
    let lastCur = 0, lastDur = 0, finished = false;
    const markWatched = () => {
      if (!isTv || autoMarked) return;
      autoMarked = true;
      if (T.watched.has(watchKey)) return;
      T.watched.setMany(watchKey, true);
      drawMark();
      T.toast('Marked watched', 'success', 'circle-check');
    };
    const save = () => { if (lastDur > 60) T.progress.set(id, isTv, season, episode, Math.min(lastCur, lastDur), lastDur); };
    // Finished (95% in, or the player said "ended"): movies leave Continue
    // watching; series move on to the next aired episode.
    const finish = async () => {
      if (finished) return;
      finished = true;
      if (lastDur > 60) T.progress.set(id, isTv, season, episode, lastDur, lastDur);
      if (!isTv) { T.cw.remove(id); return; }
      const target = await nextAired().catch(() => null);
      if (target && info) T.cw.set({ ...info, media_type: 'tv' }, true, target.season, target.episode);
      else T.cw.remove(id);
    };
    const onMsg = (e) => {
      if (!iframe) return;
      // Nested player: events may come from inner embed window
      try {
        const outer = iframe.contentWindow;
        if (e.source !== outer && !(e.source && e.source.parent === outer)) return;
      } catch (_) { return; }
      const m = T.readPlayerMsg(e.data);
      if (!m) return;
      if (m.id != null && String(m.id) !== String(id)) return;
      if (isTv && m.season != null && m.episode != null && (Number(m.season) !== season || Number(m.episode) !== episode)) return;
      if (m.dur) {
        lastCur = m.cur; lastDur = m.dur;
        if (m.cur < m.dur - 5) lastEnded = false;
        const now = Date.now();
        if (now - lastSave > 5000) { lastSave = now; save(); }
        if (m.dur - m.cur <= 60) markWatched();
        if (m.dur > 60 && m.cur / m.dur >= 0.95) finish();
      }
      if (m.ended || (m.dur > 0 && m.cur >= m.dur - 2)) {
        save(); finish(); markWatched();
        if (!lastEnded) {
          lastEnded = true;
          if (onEnded) onEnded();
          else endedPending = true;
        }
      }
    };
    // save if the tab is hidden or closed mid-episode, and when leaving the page
    const onHide = () => { if (document.visibilityState === 'hidden') save(); };
    window.addEventListener('message', onMsg);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    ctx.onCleanup(() => {
      save();
      window.removeEventListener('message', onMsg);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
    });

    // The next aired episode after this one (crossing into the next season).
    async function nextAired() {
      const aired = (x) => !x.air_date || new Date(x.air_date) <= new Date();
      const eps = ((await T.tmdb(`/tv/${id}/season/${season}`)).episodes || []).filter((x) => x.episode_number > 0 && aired(x)).sort((a, b) => a.episode_number - b.episode_number);
      const nxt = eps.find((x) => x.episode_number > episode);
      if (nxt) return { season, episode: nxt.episode_number };
      const later = ((info && info.seasons) || []).filter((x) => x.season_number > season && aired(x)).sort((a, b) => a.season_number - b.season_number)[0];
      return later ? { season: later.season_number, episode: 1 } : null;
    }

    if (!isTv) return;

    const go = (s, ep) => T.replace(T.watchHref(id, true, s, ep, current.name));
    const seasonList = ((info && info.seasons) || []).filter((x) => x.season_number > 0).map((x) => x.season_number).sort((a, b) => a - b);
    const epsOf = async (s) => {
      try { return ((await T.tmdb(`/tv/${id}/season/${s}`)).episodes || []).filter((x) => x.episode_number > 0).sort((a, b) => a.episode_number - b.episode_number); }
      catch { return []; }
    };
    const thisSeason = await epsOf(season);
    if (!ctx.alive()) return;
    const epSel = app.querySelector('#ep');
    if (thisSeason.length) {
      epSel.innerHTML = thisSeason.map((x) => `<option value="${x.episode_number}"${x.episode_number === episode ? ' selected' : ''}>S${season} E${x.episode_number}${x.name ? ' · ' + esc(x.name) : ''}</option>`).join('');
      epSel.onchange = () => go(season, +epSel.value);
    }
    const nums = thisSeason.map((x) => x.episode_number);
    const idx = nums.indexOf(episode);

    const nextEpisode = async () => {
      if (idx !== -1 && idx < nums.length - 1) return go(season, nums[idx + 1]);
      const ns = seasonList.find((n) => n > season);
      if (ns) return go(ns, 1);
      if (!nums.length) return go(season, episode + 1);
      T.toast('This is the last episode', 'info', 'circle-info');
    };
    app.querySelector('#next').onclick = nextEpisode;
    onEnded = () => {
      if (T.settings.autoplay()) nextEpisode();
    };
    if (endedPending) { endedPending = false; onEnded(); }
    app.querySelector('#prev').onclick = async () => {
      if (idx > 0) return go(season, nums[idx - 1]);
      const ps = [...seasonList].reverse().find((n) => n < season);
      if (ps) { const pe = await epsOf(ps); return go(ps, pe.length ? pe[pe.length - 1].episode_number : 1); }
      if (!nums.length && episode > 1) return go(season, episode - 1);
      T.toast('This is the first episode', 'info', 'circle-info');
    };
  };

  const LANGUAGES = [['en-US', 'English'], ['es-MX', 'Spanish'], ['fr-FR', 'French'], ['nl-NL', 'Dutch'], ['pt-PT', 'Portuguese'], ['tl-PH', 'Filipino'], ['pl-PL', 'Polish'], ['ru-RU', 'Russian'], ['ro-RO', 'Romanian'], ['de-DE', 'German'], ['sv-SE', 'Swedish'], ['he-IL', 'Hebrew'], ['hi-IN', 'Hindi'], ['ja-JP', 'Japanese'], ['ko-KR', 'Korean'], ['it-IT', 'Italian']];

  T.openSettings = () => {
    const all = SOURCES;
    const m = T.modal('<div class="settings-wrap" id="settings-root"></div>', { label: 'Settings', className: 'settings-modal' });
    const app = m.el.querySelector('#settings-root');
    const draw = () => {
      const def = T.settings.defaultSource();
      const quality = T.settings.imageQuality();
      const lang = T.settings.language();
      const providers = T.providerLinks();
      app.innerHTML = `<h2 class="modal-title">Settings</h2>
        <p class="set-note settings-intro">Preferences are saved in this browser only.</p>
        <span class="api-label">Appearance</span>
        <div class="set-row"><div class="set-copy"><span>Image quality</span><small>Lower quality loads faster on slow connections.</small></div>
          <select class="picker-input" id="img-q">
            ${[['high', 'High'], ['medium', 'Medium (default)'], ['low', 'Low']].map(([v, l]) => `<option value="${v}"${v === quality ? ' selected' : ''}>${l}</option>`).join('')}
          </select></div>

        <div class="set-divider"></div>
        <span class="api-label">Content</span>
        <div class="set-row"><div class="set-copy"><span>Metadata language</span><small>Titles and descriptions from TMDB. Doesn't change the audio language.</small></div>
          <select class="picker-input" id="lang">
            ${LANGUAGES.map(([v, l]) => `<option value="${v}"${v === lang ? ' selected' : ''}>${l}</option>`).join('')}
          </select></div>
        <div class="set-row"><div class="set-copy"><span>Hide unreleased</span><small>Hide seasons and episodes that haven't aired yet (the next one still shows).</small></div>
          <label class="switch"><input type="checkbox" id="hide-unreleased"${T.settings.hideUnreleased() ? ' checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="set-copy"><span>Hide spoilers</span><small>Blur thumbnails and descriptions of episodes you haven't watched.</small></div>
          <label class="switch"><input type="checkbox" id="hide-spoilers"${T.settings.hideSpoilers() ? ' checked' : ''}><span></span></label></div>

        <div class="set-divider"></div>
        <span class="api-label">Playback</span>
        <div class="set-row"><div class="set-copy"><span>Autoplay &amp; auto-next</span><small>Start playback automatically and move to the next episode when the current one ends.</small></div>
          <label class="switch"><input type="checkbox" id="autoplay"${T.settings.autoplay() ? ' checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="set-copy"><span>Auto-mark as watched</span><small>Mark a movie or episode as watched as soon as you open it.</small></div>
          <label class="switch"><input type="checkbox" id="auto-watched"${T.settings.autoWatched() ? ' checked' : ''}><span></span></label></div>

        <div class="set-divider"></div>
        <span class="api-label">Providers</span>
        <div class="provider-grid">${providers.map((p) => (p.url
          ? `<a class="provider-chip" href="${esc(p.url)}" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i><span>${esc(p.label)}</span></a>`
          : `<span class="provider-chip"><i class="fas fa-server"></i><span>${esc(p.label)}</span></span>`)).join('')}</div>

        <div class="set-divider"></div>
        <span class="api-label">Your data</span>
        <p class="set-note">Watchlist, watched marks, progress and preferences are saved in this browser only. Use a backup file to move them to another device.</p>
        <div class="set-row"><span>Backup</span><div class="set-btns">
          <button class="filter-btn" id="export"><i class="fas fa-download"></i> Export</button>
          <label class="filter-btn" style="cursor:pointer"><i class="fas fa-upload"></i> Import<input type="file" id="import" accept="application/json,.json" hidden></label></div></div>
        <div class="set-row"><span>Clear data</span><div class="set-btns">
          <button class="filter-btn" id="clr-cw">Continue watching</button>
          <button class="filter-btn" id="clr-wl">Watchlist</button>
          <button class="filter-btn" id="clr-watched">Watched marks</button></div></div>

        <div class="set-divider"></div>
        <span class="api-label">About</span>
        <div class="set-row"><div class="set-copy"><span>Info, providers &amp; legal</span><small>How streaming works, DMCA contacts and credits.</small></div>
          <button class="filter-btn" type="button" data-open-info><i class="fas fa-circle-info"></i> Open Info</button></div>
        <div class="set-row"><div class="set-copy"><span>Welcome message</span><small>Show the intro popup again on your next visit.</small></div>
          <button class="filter-btn" id="show-welcome"><i class="fas fa-rotate-left"></i> Show again</button></div>`;
      const $ = (s) => app.querySelector(s);
      $('#img-q').onchange = (e) => { T.settings.setImageQuality(e.target.value); T.toast('Image quality saved', 'success', 'image'); };
      $('#lang').onchange = (e) => {
        T.settings.setLanguage(e.target.value); T.tmdbClear();
        T.toast('Language saved — reloading…', 'success', 'language');
        setTimeout(() => location.reload(), 350);
      };
      $('#hide-unreleased').onchange = (e) => { T.settings.setBool('hide_unreleased', e.target.checked); T.toast(e.target.checked ? 'Unreleased titles hidden' : 'Unreleased titles shown', 'success', 'eye'); };
      $('#hide-spoilers').onchange = (e) => { T.settings.setBool('hide_spoilers', e.target.checked); T.toast(e.target.checked ? 'Spoilers hidden' : 'Spoilers shown', 'success', 'eye'); };
      $('#autoplay').onchange = (e) => { localStorage.setItem('ts_autoplay', e.target.checked ? '1' : '0'); T.toast(e.target.checked ? 'Autoplay enabled' : 'Autoplay disabled', 'success', 'play'); };
      $('#auto-watched').onchange = (e) => { T.settings.setBool('auto_watched', e.target.checked); T.toast('Auto-mark saved', 'success', 'circle-check'); };
      $('#export').onclick = exportData;
      $('#import').onchange = (e) => importData(e.target.files[0]).then(draw);
      $('#clr-cw').onclick = () => { if (confirmClear('continue watching')) { T.cw.clear(); T.toast('Continue watching cleared', 'success', 'trash'); } };
      $('#clr-wl').onclick = () => { if (confirmClear('watchlist')) { T.wl.clear(); T.toast('Watchlist cleared', 'success', 'trash'); } };
      $('#clr-watched').onclick = () => { if (confirmClear('watched marks')) { T.watched.clear(); T.toast('Watched marks cleared', 'success', 'trash'); } };
      $('#show-welcome').onclick = () => {
        T.settings.setBool('welcome_dismissed', false);
        if (T.showWelcome) T.showWelcome(true);
        else T.toast('Welcome message will show again', 'success', 'circle-info');
      };
    };
    draw();
  };

  let pendingClear = null, pendingTimer;
  function confirmClear(what) {
    if (pendingClear === what) { pendingClear = null; return true; }
    pendingClear = what;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => (pendingClear = null), 4000);
    T.toast(`Click again to clear ${what}`, 'error', 'triangle-exclamation');
    return false;
  }

  const DATA_KEYS = (k) => k.startsWith('ts_') || k.startsWith('progress_');
  function exportData() {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (DATA_KEYS(k)) out[k] = localStorage.getItem(k); }
    const blob = new Blob([JSON.stringify({ app: 'toustream', version: 1, data: out }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `xenon-movies-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function importData(file) {
    if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      const data = j && j.data;
      if (!data || typeof data !== 'object') throw 0;
      let n = 0;
      for (const [k, v] of Object.entries(data)) if (DATA_KEYS(k) && typeof v === 'string') { localStorage.setItem(k, v); n++; }
      T.toast(`Imported ${n} item${n === 1 ? '' : 's'}`, 'success', 'circle-check');
    } catch { T.toast('That file is not a Xenon Movies backup', 'error', 'triangle-exclamation'); }
  }

  T.openInfo = () => {
    const providers = T.providerLinks();
    let timers = [];
    const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
    const m = T.modal(`<h2 class="modal-title">About &amp; legal</h2>
      <p class="set-note info-intro">How Xenon Movies works, who provides playback, and where to send legal notices.</p>
      <div class="info-tabs" role="tablist">
        <button type="button" class="filter-btn active" data-info-tab="about" role="tab" aria-selected="true"><i class="fas fa-circle-info"></i> About</button>
        <button type="button" class="filter-btn" data-info-tab="streaming" role="tab" aria-selected="false"><i class="fas fa-play"></i> Streaming</button>
        <button type="button" class="filter-btn" data-info-tab="providers" role="tab" aria-selected="false"><i class="fas fa-server"></i> Providers</button>
        <button type="button" class="filter-btn" data-info-tab="legal" role="tab" aria-selected="false"><i class="fas fa-scale-balanced"></i> Legal</button>
      </div>
      <div class="info-panel" id="info-panel"></div>`, { label: 'About and legal', className: 'info-modal', onClose: clearTimers });
    const root = m.el;
    const panel = root.querySelector('#info-panel');
    const tabs = [...root.querySelectorAll('[data-info-tab]')];
    const bodyFor = (key) => {
      if (key === 'streaming') return `<div class="info-stack">
        <section class="info-card"><h2>How streaming works</h2><ul>
          <li>Metadata, posters and ratings come from TMDB.</li>
          <li>Playback is provided by non-affiliated third-party sources.</li>
          <li>If one source is empty or low quality, switch to another in the player bar.</li>
          <li>In theaters, newly released, or unreleased titles may have scarce, low-quality, or unavailable streams.</li>
        </ul></section>
        <section class="info-card"><h2>Block ads</h2><p>Ads and pop-ups come from third-party players, not Xenon Movies. We recommend using an ad blocker - <a href="https://adguard.com/en/welcome.html" target="_blank" rel="noopener">download AdGuard</a>.</p></section>
      </div>`;
      if (key === 'providers') return `<div class="info-stack">
        <section class="info-card"><h2>Providers to contact</h2><p>These are the third-party services used by the player.</p>
        <div class="provider-grid">${providers.map((p) => (p.url
          ? `<a class="provider-chip" href="${esc(p.url)}" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i><span>${esc(p.label)}</span></a>`
          : `<span class="provider-chip"><i class="fas fa-server"></i><span>${esc(p.label)}</span></span>`)).join('')}</div></section>
      </div>`;
      if (key === 'legal') return `<div class="info-stack">
        <section class="info-card"><h2>Copyright / DMCA</h2><p>All content is provided by non-affiliated third parties. If you are a company that is worried about unauthorized distribution of your copyrighted material and desire to prevent it, targeting aggregators (such as Xenon Movies) will not stop distribution. Please send DMCAs to Providers that actually distribute your copyrighted material in order to rightfully protect your content.</p></section>
        <section class="info-card"><h2>Metadata &amp; images</h2><p>Metadata and images from <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</p></section>
      </div>`;
      return `<div class="info-stack">
        <section class="info-card"><h2>About Xenon Movies</h2><p>Xenon Movies is a static front-end for finding movies and series with metadata from TMDB and playing them through third-party providers. Nothing is hosted here - the player loads an embed from the source you pick.</p></section>
        <section class="info-card"><h2>Metadata &amp; images</h2><p>Metadata and images from <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</p></section>
      </div>`;
    };
    const show = (key, initial = false) => {
      tabs.forEach((b) => {
        const on = b.dataset.infoTab === key;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
      });
      clearTimers();
      if (initial) { panel.innerHTML = bodyFor(key); panel.style.height = ''; return; }
      panel.style.height = `${panel.getBoundingClientRect().height}px`;
      panel.classList.add('switching');
      timers.push(setTimeout(() => {
        panel.innerHTML = '<div class="info-loading"><i class="fas fa-circle-notch fa-spin"></i><span>Loading section</span></div>';
        panel.style.height = '84px';
        timers.push(setTimeout(() => {
          panel.innerHTML = bodyFor(key);
          const target = panel.scrollHeight;
          panel.style.height = `${target}px`;
          timers.push(setTimeout(() => {
            panel.style.height = '';
            panel.classList.remove('switching');
            panel.scrollTop = 0;
          }, 240));
        }, 220));
      }, 150));
    };
    tabs.forEach((b) => { b.onclick = () => show(b.dataset.infoTab); });
    show('about', true);
  };

  // Desktop app download page.
  P.download = (app) => {
    document.title = 'Download Xenon Movies Desktop · Xenon Movies';
    app.innerHTML = `<div class="page-header"><h1>Xenon Movies Desktop</h1><p>The Xenon Movies app for Windows.</p></div>
      <div class="page-content dl-page">
        <div class="dl-box">
          <div class="dl-box-icon"><i class="fab fa-windows"></i></div>
          <h2 class="dl-box-title">Download Xenon Movies Desktop <span>(EXE)</span></h2>
          <p class="dl-box-sub">Windows 10 / 11 · 64-bit. Grab <b>XenonMovies-Setup-…exe</b> from the latest release — it installs in a few seconds and updates itself after that.</p>
          <a class="btn-primary dl-box-btn" href="${T.esc(T.DESKTOP_RELEASES)}" target="_blank" rel="noopener"><i class="fab fa-github"></i> Go to GitHub</a>
          <p class="dl-box-fine">Windows may show a SmartScreen warning because the app isn't code-signed: choose <b>More info → Run anyway</b>.</p>
        </div>
        <ul class="dl-feats">
          <li><i class="fas fa-circle-play"></i><span><b>Built-in player</b> with many sources, picked and checked for you</span></li>
          <li><i class="fas fa-users"></i><span><b>Profiles</b> with their own watchlist and progress, plus PIN lock</span></li>
          <li><i class="fab fa-discord"></i><span><b>Discord status</b> showing what you're watching</span></li>
          <li><i class="fas fa-rotate"></i><span><b>Automatic updates</b> from GitHub</span></li>
        </ul>
      </div>`;
  };

  P.notFound = (app) => {
    app.innerHTML = '<div style="padding-top:120px">' + T.empty('Page not found.', 'circle-exclamation') + '<p style="text-align:center"><a class="btn-primary" href="#/">Go home</a></p></div>';
  };
})();

if (localStorage.getItem('ts_autoplay') === null) {
    localStorage.setItem('ts_autoplay', '1');
}