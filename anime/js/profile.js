/* My Anime. Pages stay the same for every visitor; this script asks the profile API what
   belongs to this browser and paints it in. Loaded only when profiles are switched on. */
(() => {
  'use strict';

  const root = document.getElementById('pf-root');
  if (!root || !window.fetch) return;

  const FOLDERS = { watching: 'Watching', planned: 'Plan to watch', completed: 'Completed', on_hold: 'On hold', dropped: 'Dropped' };
  const KINDS = { feature: 'Idea', problem: 'Problem', other: 'Other', anime: 'Anime request' };
  const STATES = { new: 'Sent', read: 'Read', planned: 'Planned', done: 'Done', declined: 'Not planned' };
  const BLANK = {
    continue: 'Nothing here yet. Play any episode and it waits for you here, at the exact episode.',
    list: 'Your list is empty. Press the plus button on any poster, or Add to list on a show page. No sign-up needed.<br>Had a list on MyAnimeList or AniList? <a href="#import">Bring it here in one step</a>.',
    favorites: 'No favorites yet. Use the heart on a show page to keep it here.',
    history: 'No history yet. Once your list has started, every episode you play is listed here.',
    alerts: 'No notifications. Press the bell on an airing show and new episodes show up here, along with site news.',
    hidden: 'Nothing hidden. Shows you mark as not interesting are listed here so you can bring them back.'
  };
  const KEYS = { tipSeen: 'hk.me.tipn', tipDone: 'hk.me.tipdone', helpX: 'hk.me.helpx' };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const all = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const one = (sel, el) => (el || document).querySelector(sel);
  const ico = (name) => `<svg class="hk-i" aria-hidden="true"><use href="#hk-${name}"/></svg>`;
  const local = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } }
  };
  const json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };

  class Shelf {
    constructor() {
      this.api = root.getAttribute('data-api');
      this.page = root.getAttribute('data-page');
      this.nameKey = root.getAttribute('data-name-key') || 'hk.names';
      this.servers = json(root.getAttribute('data-servers'), []);
      this.pushKey = root.getAttribute('data-push') || '';
      this.guide = root.getAttribute('data-guide') || '';
      this.known = false;
      this.items = {};
      this.prefs = null;
      this.ready = false;
      this.toastTimer = null;
      this.pop = null;
      this.view = { tab: 'continue', folder: 'all', filters: {}, listPage: 1, histPage: 1 };
    }

    /* ------------------------------------------------ plumbing */
    ask(method, action, body, query) {
      const opts = { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } };
      if (body instanceof FormData) opts.body = body;
      else if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
      return fetch(`${this.api}/${action}${query ? '?' + query : ''}`, opts)
        .then((r) => r.json().catch(() => ({ ok: false, error: 'Something went wrong. Please try again.' })))
        .catch(() => ({ ok: false, error: 'You seem to be offline. Please try again.' }));
    }

    say(text) {
      let t = one('.hk-toast');
      if (!t) { t = document.createElement('div'); t.className = 'hk-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
      t.textContent = text;
      t.classList.add('lit');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => t.classList.remove('lit'), 2800);
    }

    lists(ref) { return this.items[ref] || []; }
    has(ref, list) { return this.lists(ref).includes(list); }
    folder(ref) { return Object.keys(FOLDERS).find((f) => this.has(ref, f)) || ''; }

    save(ref, list, on) {
      return this.ask('POST', 'list', { op: on ? 'add' : 'remove', list, ref }).then((d) => {
        if (!d.ok) { this.say(d.error); return d; }
        const s = d.state || {};
        this.known = true;
        if (s.items) this.items[ref] = s.items[ref] || [];
        if (s.prefs) this.prefs = s.prefs;
        this.started();
        this.repaint(ref);
        return d;
      });
    }

    started() {
      if (this.ready || !this.known) return;
      this.ready = true;
      this.tipOff();
      document.documentElement.classList.add('hk-pf-on');
    }

    /* ------------------------------------------------ header button, tip, unread count */
    header() {
      const btn = document.getElementById('hk-me-btn');
      const menu = document.getElementById('hk-me-menu');
      if (btn && menu) {
        const shut = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          menu.hidden = !menu.hidden;
          btn.setAttribute('aria-expanded', String(!menu.hidden));
          this.tipOff();
        });
        document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) shut(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
      }
    }

    tipOn() {
      const tip = one('[data-hk-tip]');
      if (!tip || this.known || location.pathname === this.page || local.get(KEYS.tipDone) || one('[data-pf-watch]')) return;
      const host = tip.closest('.hk-me');
      if (host && getComputedStyle(host).display === 'none') return;
      const n = parseInt(local.get(KEYS.tipSeen) || '0', 10) + 1;
      if (n > 3) { this.tipOff(); return; }
      local.set(KEYS.tipSeen, String(n));
      tip.hidden = false;
      all('[data-hk-newdot]').forEach((d) => { d.hidden = false; });
      const x = one('[data-hk-tip-close]', tip);
      if (x) x.addEventListener('click', (e) => { e.stopPropagation(); this.tipOff(); });
      // fold away on its own after a while; it comes back on the next page, at most three times
      setTimeout(() => { tip.hidden = true; }, 9000);
    }

    tipOff() {
      local.set(KEYS.tipDone, '1');
      all('[data-hk-tip]').forEach((t) => { t.hidden = true; });
      all('[data-hk-newdot]').forEach((d) => { d.hidden = true; });
    }

    unread(n) {
      all('[data-hk-unread]').forEach((b) => { b.textContent = n > 9 ? '9+' : String(n); b.hidden = !n; });
      all('[data-hk-unread-n]').forEach((b) => { b.textContent = n ? String(n) : ''; });
    }

    loadUnread() {
      if (!this.known) return;
      this.ask('GET', 'alerts').then((d) => { if (d.ok) this.unread(d.unread || 0); });
    }

    /* ------------------------------------------------ poster save button and its menu */
    closePop() { if (this.pop) { this.pop.remove(); this.pop = null; } }

    openPop(anchor, ref) {
      if (this.pop && this.popFrom === anchor) { this.closePop(); return; }
      this.closePop();
      const cur = this.folder(ref);
      const fav = this.has(ref, 'favorite');
      const pop = document.createElement('div');
      pop.className = 'hk-pop-menu';
      pop.setAttribute('role', 'menu');
      pop.innerHTML = `<p class="hk-pop-menu__h">Save to</p>` +
        Object.keys(FOLDERS).map((f) => `<button type="button" role="menuitemradio" aria-checked="${cur === f}" data-to="${f}">${ico(cur === f ? 'check' : 'plus')}${FOLDERS[f]}</button>`).join('') +
        `<hr><button type="button" role="menuitemcheckbox" aria-checked="${fav}" data-to="favorite">${ico('heart')}${fav ? 'In favorites' : 'Add to favorites'}</button>` +
        `<button type="button" role="menuitem" data-to="hidden">${ico('eyeoff')}Not interested</button>` +
        (cur ? `<button type="button" role="menuitem" data-to="-">${ico('x')}Remove from my list</button>` : '');
      document.body.appendChild(pop);
      this.pop = pop;
      this.popFrom = anchor;
      const r = anchor.getBoundingClientRect();
      const w = pop.offsetWidth, h = pop.offsetHeight;
      const vw = document.documentElement.clientWidth;
      let left = r.right + window.scrollX - w;
      left = Math.min(Math.max(window.scrollX + 8, left), window.scrollX + vw - w - 8);
      let top = r.bottom + window.scrollY + 6;
      if (r.bottom + h + 12 > window.innerHeight) top = Math.max(window.scrollY + 8, r.top + window.scrollY - h - 6);
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
      pop.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-to]');
        if (!b) return;
        e.stopPropagation();
        const to = b.getAttribute('data-to');
        this.closePop();
        if (to === '-') this.save(ref, cur, false).then((d) => d.ok && this.say('Removed from your list'));
        else if (to === 'favorite') this.save(ref, 'favorite', !fav).then((d) => d.ok && this.say(fav ? 'Removed from favorites' : 'Added to favorites'));
        else if (to === 'hidden') this.save(ref, 'hidden', true).then((d) => { if (d.ok) { this.say('Hidden. Bring it back any time from My list, Not interested.'); this.hideCards(ref); } });
        else this.save(ref, to, true).then((d) => d.ok && this.say(`Saved to ${FOLDERS[to]}`));
      });
      const first = one('button', pop);
      if (first) first.focus();
    }

    hideCards(ref) { all(`[data-pf-card][data-pf-ref="${ref}"]`).forEach((c) => c.classList.add('hk-pf-out')); }

    decorate() {
      all('[data-pf-card][data-pf-ref]').forEach((card) => {
        if (one('.hk-save', card)) return;
        const ref = card.getAttribute('data-pf-ref');
        const host = one('[data-pf-poster]', card) || card;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'hk-save';
        b.setAttribute('aria-label', 'Save to my list');
        b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.openPop(b, ref); });
        host.appendChild(b);
        this.paintCard(card, ref);
      });
    }

    paintCard(card, ref) {
      const b = one('.hk-save', card);
      if (!b) return;
      const saved = !!(this.folder(ref) || this.has(ref, 'favorite'));
      b.classList.toggle('lit', saved);
      b.innerHTML = ico(saved ? 'check' : 'plus');
    }

    /* ------------------------------------------------ browser notifications (Notify me, 2026-10-20)
       Offered after "Tell me about new episodes" / "Remind me"; on/off per device in My Anime.
       The site sends them from cron/push-send.php; the service worker /hk-sw.js shows them. */
    pushState() {
      if (!this.pushKey) return 'off-site';
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return ios && !standalone ? 'ios-home' : 'unsupported';
      if (Notification.permission === 'denied') return 'blocked';
      return 'ok';
    }

    pushSub() {
      if (this.pushState() !== 'ok') return Promise.resolve(null);
      return navigator.serviceWorker.getRegistration('/').then((r) => (r ? r.pushManager.getSubscription() : null)).catch(() => null);
    }

    pushOn() {
      const key = this.pushKey.replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(key + '='.repeat((4 - key.length % 4) % 4));
      const appKey = Uint8Array.from(raw, (c) => c.charCodeAt(0));
      return navigator.serviceWorker.register('/hk-sw.js', { scope: '/' })
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => Notification.requestPermission().then((perm) => {
          if (perm !== 'granted') throw new Error(perm === 'denied' ? 'blocked' : 'dismissed');
          return reg.pushManager.getSubscription().then((s) => s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey }));
        }))
        .then((sub) => this.ask('POST', 'push', sub.toJSON()))
        .then((d) => {
          if (!d.ok) throw new Error(d.error || 'failed');
          this.known = true; this.started();
          local.set('hk-push-asked', String(Date.now()));
          this.say('Notifications are on for this device');
          return true;
        })
        .catch((err) => {
          const m = String(err && err.message || '');
          this.say(m === 'blocked' ? 'Your browser blocked notifications for this site. Allow them in the browser settings, then try again.'
            : m === 'dismissed' ? 'Notifications were not turned on.' : 'Notifications could not be turned on in this browser.');
          return false;
        });
    }

    pushOff() {
      return this.pushSub().then((sub) => {
        if (!sub) return true;
        const endpoint = sub.endpoint;
        return sub.unsubscribe().catch(() => {}).then(() => this.ask('POST', 'unpush', { endpoint })).then(() => { this.say('Notifications are off for this device'); return true; });
      });
    }

    /* The small box under the show buttons after following a show (Notify me v2, 2026-10-21: it always answers,
       also when this browser cannot or will not show notifications, or when they are already on). */
    offerPush(box) {
      const st = this.pushState();
      if (st === 'off-site' || !box) return;
      this.pushSub().then((sub) => {
        if (sub) { this.say('Notifications are on for this device: you will get a pop-up for this show.'); return; }
        const old = one('.hk-pushask'); if (old) old.remove();
        const ask = document.createElement('div');
        ask.className = 'hk-pushask';
        ask.setAttribute('role', 'region');
        ask.setAttribute('aria-label', 'Episode notifications');
        const guide = this.guide ? `<a class="hk-pushask__how" href="${esc(this.guide)}">How it works</a>` : '';
        const later = `<div class="hk-pushask__acts"><button type="button" class="hk-btn hk-btn--line hk-btn--sm" data-push-later>Got it</button></div>`;
        const msg = {
          'ios-home': ['Want a pop-up when the next episode is out?', 'On iPhone, first add Hianime to your Home Screen: tap Share, then Add to Home Screen. Open it from there and press the bell again.'],
          unsupported: ['This browser cannot show notifications here', 'Private or incognito windows block them. Open Hianime in a normal window of Chrome, Edge, Firefox or Safari and press the bell again. The show is saved in My Anime either way.'],
          blocked: ['Notifications are blocked for Hianime', (/Firefox\//.test(navigator.userAgent) ? 'Click the icon left of the web address, find Send notifications and remove the block, then reload the page.' : 'Click the icon left of the web address, set Notifications to Allow, then reload the page.') + ' The show is saved in My Anime either way.']
        }[st];
        ask.innerHTML = msg
          ? `<span class="hk-pushask__ico">${ico('bell')}</span><div class="hk-pushask__txt"><b>${msg[0]}</b><span>${msg[1]}</span>${guide}</div>` + later
          : `<span class="hk-pushask__ico">${ico('bell')}</span><div class="hk-pushask__txt"><b>Get a pop-up when the next episode is out?</b><span>We send one notification to this device per new episode, and rarely important site news. Turn it off any time in My Anime.</span>${guide}</div>` +
            `<div class="hk-pushask__acts"><button type="button" class="hk-btn hk-btn--sm" data-push-yes>Turn on notifications</button><button type="button" class="hk-btn hk-btn--line hk-btn--sm" data-push-later>Not now</button></div>`;
        box.after(ask);
        ask.addEventListener('click', (e) => {
          if (e.target.closest('[data-push-later]')) { local.set('hk-push-later', String(Date.now())); ask.remove(); }
          const yes = e.target.closest('[data-push-yes]');
          if (yes) { yes.disabled = true; this.pushOn().then(() => { ask.remove(); this.pushMenu(); }); }
        });
      });
    }

    /* State line + one button, shared by My Anime Settings and the guide page ([data-push-panel]). */
    pushPaint(note, btn) {
      const paint = () => {
        const st = this.pushState();
        const ff = /Firefox\//.test(navigator.userAgent);
        const again = (label) => {
          btn.textContent = label;
          btn.className = 'hk-btn hk-btn--line hk-btn--sm';
          btn.hidden = false;
          btn.disabled = false;
          btn.onclick = () => { btn.disabled = true; setTimeout(() => { paint(); this.say('Checked again'); }, 250); };
        };
        return this.pushSub().then((sub) => {
          if (st === 'ios-home') { note.textContent = 'On iPhone, add Hianime to your Home Screen first (Share, Add to Home Screen), then open it from there to turn notifications on.'; again('Check again'); return; }
          if (st === 'unsupported') {
            note.textContent = ff
              ? 'Firefox cannot show notifications in this window. Private windows block them: open Hianime in a normal Firefox window and press the button there.'
              : 'This browser cannot show notifications here. Private or incognito windows block them: open Hianime in a normal window and press the button there.';
            again('Check again'); return;
          }
          if (st === 'blocked') {
            note.textContent = ff
              ? 'Firefox is blocking notifications for Hianime. Click the icon left of the web address, find Send notifications, remove the block, then press Check again. If that is not there: Firefox Settings, Privacy & Security, Permissions, Notifications, Settings, untick "Block new requests".'
              : 'Your browser is blocking notifications for Hianime. Click the icon left of the web address, set Notifications to Allow, then press Check again.';
            again('Check again'); return;
          }
          note.textContent = sub ? 'On: this device gets a pop-up when a show you follow has a new episode.' : 'Off: press the button to get a pop-up on this device when a show you follow has a new episode.';
          btn.textContent = sub ? 'Turn off' : 'Turn on notifications';
          btn.className = sub ? 'hk-btn hk-btn--line hk-btn--sm' : 'hk-btn';
          btn.hidden = false;
          btn.disabled = false;
          btn.onclick = () => { btn.disabled = true; (sub ? this.pushOff() : this.pushOn()).then(() => { paint(); this.pushMenu(); }); };
        });
      };
      paint();
    }

    pushPanels() {
      if (this.pushState() === 'off-site') return;
      all('[data-push-panel]').forEach((box) => this.pushPaint(one('[data-push-note]', box), one('[data-push-btn]', box)));
      this.pushMenu();
    }

    /* "Episode pop-ups: On / Off" in the My Anime menu and the phone menu. */
    pushMenu() {
      const marks = all('[data-push-menu-state]');
      if (!marks.length || this.pushState() === 'off-site') return;
      this.pushSub().then((sub) => marks.forEach((m) => { m.textContent = sub ? 'On' : 'Off'; m.classList.toggle('lit', !!sub); }));
    }

    /* Schedule: a bell on every row (all of them are airing), same as "Tell me about new episodes". */
    scheduleBells() {
      const list = one('#hk-sched-list');
      if (!list || this.pushState() === 'off-site') return;
      const wrap = () => {
        const fresh = [];
        all('a.hk-slot[data-pf-ref]', list).forEach((a) => {
          if (a.parentElement && a.parentElement.classList.contains('hk-slotw')) return;
          const w = document.createElement('div');
          w.className = 'hk-slotw';
          a.before(w); w.appendChild(a);
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'hk-slot__bell';
          b.setAttribute('data-pf-bell', a.getAttribute('data-pf-ref'));
          w.appendChild(b);
          const r = a.getAttribute('data-pf-ref');
          if (!(r in this.items)) fresh.push(r);
          this.paintBell(b);
        });
        const need = fresh.filter((r, i) => fresh.indexOf(r) === i);
        if (need.length && this.known) {
          this.ask('GET', 'state', null, 'r=' + encodeURIComponent(need.join(','))).then((d) => {
            if (!d.ok || !d.items || Array.isArray(d.items)) return;
            need.forEach((r) => { this.items[r] = d.items[r] || []; });
            all('[data-pf-bell]', list).forEach((b) => this.paintBell(b));
          });
        }
      };
      wrap();
      new MutationObserver(wrap).observe(list, { childList: true });
    }

    paintBell(b) {
      const on = this.has(b.getAttribute('data-pf-bell'), 'follow');
      b.classList.toggle('lit', on);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'Following new episodes: tap to stop' : 'Tell me about new episodes');
      b.title = on ? 'Following new episodes' : 'Tell me about new episodes';
      b.innerHTML = ico('bell');
    }

    /* Watch page: after the newest episode of an airing show ends, offer to follow it (one tap). */
    watchEndOffer() {
      const bar = one('[data-pf-title]');
      if (!bar || this.pushState() === 'off-site') return;
      let done = false;
      document.addEventListener('hk:ep-ended', (e) => {
        if (done || !e.detail || !e.detail.last || (bar.getAttribute('data-pf-status') || '') !== 'RELEASING') return;
        const ref = bar.getAttribute('data-pf-ref');
        done = true;
        const at = one('.hk-player') || bar;
        if (this.has(ref, 'follow')) { this.offerPush(at); return; }
        const old = one('.hk-pushask'); if (old) old.remove();
        const next = (parseInt(e.detail.ep, 10) || 0) + 1;
        const ask = document.createElement('div');
        ask.className = 'hk-pushask';
        ask.setAttribute('role', 'region');
        ask.setAttribute('aria-label', 'Next episode');
        ask.innerHTML = `<span class="hk-pushask__ico">${ico('bell')}</span><div class="hk-pushask__txt"><b>That was the newest episode${next > 1 ? `. Want a pop-up when episode ${next} is out?` : '. Want a pop-up when the next one is out?'}</b><span>We send it as soon as it is added here. One tap, no sign-up.</span></div>` +
          `<div class="hk-pushask__acts"><button type="button" class="hk-btn hk-btn--sm" data-push-follow>Tell me</button><button type="button" class="hk-btn hk-btn--line hk-btn--sm" data-push-later>No thanks</button></div>`;
        at.after(ask);
        ask.addEventListener('click', (ev) => {
          if (ev.target.closest('[data-push-later]')) { ask.remove(); return; }
          if (!ev.target.closest('[data-push-follow]')) return;
          ask.remove();
          this.save(ref, 'follow', true).then((d) => { if (!d.ok) return; this.say('We will tell you about new episodes'); this.offerPush(at); });
        });
      });
    }

    /* My Anime, Settings: state of this device and one button. */
    pushBox() {
      const box = one('[data-me-push]', this.pg);
      if (!box) return;
      const st = this.pushState();
      if (st === 'off-site') return;
      const note = one('[data-me-push-note]', box), btn = one('[data-me-push-btn]', box), how = one('[data-me-push-guide]', box);
      if (how && this.guide) { how.href = this.guide; how.hidden = false; }
      box.hidden = false;
      this.pushPaint(note, btn);
    }

    /* ------------------------------------------------ actions on show and player pages */
    paintTitle(box) {
      const ref = box.getAttribute('data-pf-ref');
      const status = box.getAttribute('data-pf-status') || '';
      const cur = this.folder(ref);
      const fav = this.has(ref, 'favorite');
      let html = `<button type="button" class="hk-act hk-act--main${cur ? ' lit' : ''}" data-do="list" aria-haspopup="menu">${ico(cur ? 'check' : 'plus')}${cur ? esc(FOLDERS[cur]) : 'Add to list'}${ico('down')}</button>`;
      html += `<button type="button" class="hk-act${fav ? ' lit' : ''}" data-do="favorite" aria-pressed="${fav}">${ico('heart')}${fav ? 'In favorites' : 'Favorite'}</button>`;
      if (ref.charAt(0) === 's' && status === 'RELEASING') {
        const on = this.has(ref, 'follow');
        html += `<button type="button" class="hk-act${on ? ' lit' : ''}" data-do="follow" aria-pressed="${on}">${ico('bell')}${on ? 'Following new episodes' : 'Tell me about new episodes'}</button>`;
      } else if (status === 'NOT_YET_RELEASED') {
        const on = this.has(ref, 'remind');
        html += `<button type="button" class="hk-act${on ? ' lit' : ''}" data-do="remind" aria-pressed="${on}">${ico('clock')}${on ? 'Reminder set' : 'Remind me when it starts'}</button>`;
      }
      html += this.has(ref, 'hidden')
        ? `<button type="button" class="hk-act hk-act--quiet lit" data-do="unhide">${ico('eyeoff')}Show it again</button>`
        : `<button type="button" class="hk-act hk-act--quiet" data-do="hidden">${ico('eyeoff')}Not interested</button>`;
      box.innerHTML = html;
      box.hidden = false;
    }

    bellClicks() {
      document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pf-bell]');
        if (!b) return;
        e.preventDefault();
        const ref = b.getAttribute('data-pf-bell');
        const on = !this.has(ref, 'follow');
        b.disabled = true;
        this.save(ref, 'follow', on).then((d) => {
          b.disabled = false;
          if (!d.ok) return;
          this.say(on ? 'We will tell you about new episodes' : 'No more episode alerts for this show');
          if (on) this.offerPush(b.closest('.hk-slotw') || b);
        });
      });
    }

    titleClicks() {
      document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pf-title] [data-do]');
        if (!b) return;
        const tbox = b.closest('[data-pf-title]');
        const ref = tbox.getAttribute('data-pf-ref');
        const act = b.getAttribute('data-do');
        if (act === 'list') { e.stopPropagation(); this.openPop(b, ref); return; }
        if (act === 'favorite') { const on = !this.has(ref, 'favorite'); this.save(ref, 'favorite', on).then((d) => d.ok && this.say(on ? 'Added to favorites' : 'Removed from favorites')); }
        if (act === 'follow') { const on = !this.has(ref, 'follow'); this.save(ref, 'follow', on).then((d) => { if (!d.ok) return; this.say(on ? 'We will tell you about new episodes' : 'No more episode alerts for this show'); if (on) this.offerPush(tbox); }); }
        if (act === 'remind') { const on = !this.has(ref, 'remind'); this.save(ref, 'remind', on).then((d) => { if (!d.ok) return; this.say(on ? 'We will tell you when it starts' : 'Reminder removed'); if (on) this.offerPush(tbox); }); }
        if (act === 'hidden') this.save(ref, 'hidden', true).then((d) => d.ok && this.say('Hidden from the rows. Undo it here or in My list, Not interested.'));
        if (act === 'unhide') this.save(ref, 'hidden', false);
      });
    }

    repaint(ref) {
      const q = ref ? `[data-pf-ref="${ref}"]` : '';
      all(`[data-pf-title]${q}`).forEach((b) => this.paintTitle(b));
      all(`[data-pf-card]${q}`).forEach((c) => this.paintCard(c, c.getAttribute('data-pf-ref')));
      all(`[data-pf-bell]${ref ? `[data-pf-bell="${ref}"]` : ''}`).forEach((b) => this.paintBell(b));
    }

    /* ------------------------------------------------ player page: plays, ticks, bells, preferred player */
    watchSetup() {
      const box = one('[data-pf-watch]');
      if (!box) return;
      const w = this.w = {
        ref: box.getAttribute('data-pf-ref'),
        ep: parseInt(box.getAttribute('data-pf-ep') || '0', 10) || null,
        epSel: box.getAttribute('data-pf-ep-sel') || '[data-episode]',
        srvSel: box.getAttribute('data-pf-srv-sel') || '[data-server][data-version]',
        cover: one(box.getAttribute('data-pf-overlay') || '#hk-cover'),
        lang: null, server: null, started: false, eps: null, ticking: false
      };
      const lit = one(`${w.srvSel}.lit`) || one(`${w.srvSel}.active`);
      if (lit) { w.lang = lit.getAttribute('data-version'); w.server = lit.getAttribute('data-server'); }
      w.played = () => {
        if (!this.known) return;
        w.started = true;
        // T-0236 (#1214): read the player the page shows now; after an in-page episode change the audio may differ.
        const now = one(`${w.srvSel}.lit`);
        if (now) { w.lang = now.getAttribute('data-version') || w.lang; w.server = now.getAttribute('data-server') || w.server; }
        const body = { ref: w.ref, lang: w.lang, server: w.server };
        if (w.ep) body.e = w.ep;
        this.ask('POST', 'play', body).then(() => {
          if (w.ref.charAt(0) === 's' && w.ep && w.eps && !w.eps.watched.includes(w.ep)) {
            w.eps.watched.push(w.ep);
            this.paintTicks();
            this.paintTools();
          }
        });
      };
      if (w.cover && !w.cover.hidden) w.cover.addEventListener('click', w.played, { once: true });
      document.addEventListener('click', (e) => {
        const ep = e.target.closest(w.epSel);
        if (ep && ep.getAttribute('data-episode')) {
          if (w.ticking) {
            e.preventDefault();
            e.stopImmediatePropagation();
            this.tick(parseInt(ep.getAttribute('data-episode'), 10));
            return;
          }
          const n = parseInt(ep.getAttribute('data-episode'), 10);
          if (n && n !== w.ep) { w.ep = n; setTimeout(w.played, 60); this.paintTools(); }
          return;
        }
        const s = e.target.closest(w.srvSel);
        if (s) {
          w.lang = s.getAttribute('data-version') || w.lang;
          w.server = s.getAttribute('data-server') || w.server;
          setTimeout(w.played, 60);
        }
      }, true);
      document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pf-watch-tools] [data-w]');
        if (b) this.toolClick(b);
      });
    }

    preselect(lang, server) {
      const w = this.w;
      if (!w) return;
      const visible = ':not([hidden])';
      let pick = null;
      if (lang && server) pick = one(`${w.srvSel}[data-version="${lang}"][data-server="${server}"]${visible}`);
      if (!pick && lang) pick = one(`${w.srvSel}[data-version="${lang}"]${visible}`);
      if (!pick && !lang && server) pick = one(`${w.srvSel}[data-version="${w.lang || ''}"][data-server="${server}"]${visible}`) || one(`${w.srvSel}[data-server="${server}"]${visible}`);
      if (!pick || pick.classList.contains('lit')) return;
      const row = pick.closest('[data-hk-lang-row]');
      if (row && row.hidden) return;
      if (w.cover && !w.cover.hidden) {
        all(`${w.srvSel}.lit`).forEach((b) => { b.classList.remove('lit'); b.setAttribute('aria-pressed', 'false'); });
        pick.classList.add('lit');
        pick.setAttribute('aria-pressed', 'true');
        w.lang = pick.getAttribute('data-version');
        w.server = pick.getAttribute('data-server');
      } else {
        pick.click();
      }
    }

    tick(n) {
      const w = this.w;
      if (!n || !w.eps) return;
      const on = !w.eps.watched.includes(n);
      this.ask('POST', 'watched', { ref: w.ref, e: n, op: on ? 'add' : 'remove' }).then((d) => {
        if (!d.ok) { this.say(d.error); return; }
        this.known = true; this.started();
        w.eps.watched = d.watched;
        this.paintTicks(); this.paintTools();
      });
    }

    paintTicks() {
      const w = this.w;
      if (!w || !w.eps) return;
      all(w.epSel).forEach((el) => {
        const n = parseInt(el.getAttribute('data-episode') || '0', 10);
        el.classList.toggle('hk-pf-seen', w.eps.watched.includes(n));
      });
    }

    paintTools() {
      const w = this.w;
      const box = one('[data-pf-watch-tools]');
      if (!box || !w || w.ref.charAt(0) !== 's') return;
      const seen = !!(w.eps && w.ep && w.eps.watched.includes(w.ep));
      let html = '';
      if (w.eps) {
        html += `<button type="button" class="hk-act hk-act--quiet${w.ticking ? ' lit' : ''}" data-w="ticks" aria-pressed="${w.ticking}">${ico('check')}${w.ticking ? 'Done ticking' : 'Tick episodes I\'ve seen'}</button>`;
        if (w.ticking) html += '<span class="hk-act-hint">Tap episodes in the list to tick or untick them.</span>';
      }
      if (w.ep && !w.ticking) {
        html += `<button type="button" class="hk-act${seen ? ' lit' : ''}" data-w="seen" aria-pressed="${seen}">${ico(seen ? 'check' : 'plus')}${seen ? `Episode ${w.ep} watched` : `Mark episode ${w.ep} as watched`}</button>`;
      }
      ((w.eps && w.eps.bellable) || []).forEach((n) => {
        const on = w.eps.bells.includes(n);
        html += `<button type="button" class="hk-act${on ? ' lit' : ''}" data-w="bell" data-n="${n}" aria-pressed="${on}">${ico('bell')}${on ? `Reminder on for episode ${n}` : `Remind me when episode ${n} is out`}</button>`;
      });
      box.innerHTML = html;
      box.hidden = !html;
    }

    toolClick(b) {
      const w = this.w;
      if (!w) return;
      const kind = b.getAttribute('data-w');
      if (kind === 'ticks') {
        w.ticking = !w.ticking;
        document.documentElement.classList.toggle('hk-pf-tickmode', w.ticking);
        this.paintTools();
        return;
      }
      if (kind === 'seen') {
        const on = !(w.eps && w.eps.watched.includes(w.ep));
        this.ask('POST', 'watched', { ref: w.ref, e: w.ep, op: on ? 'add' : 'remove' }).then((d) => {
          if (!d.ok) { this.say(d.error); return; }
          this.known = true; this.started();
          w.eps = w.eps || { watched: [], bells: [], bellable: [] };
          w.eps.watched = d.watched;
          this.paintTicks(); this.paintTools();
        });
        return;
      }
      const n = parseInt(b.getAttribute('data-n'), 10);
      const on = !w.eps.bells.includes(n);
      this.ask('POST', 'bell', { ref: w.ref, e: n, op: on ? 'add' : 'remove' }).then((d) => {
        if (!d.ok) { this.say(d.error); return; }
        this.known = true; this.started();
        w.eps.bells = d.bells;
        this.paintTools();
        this.say(on ? `We will tell you when episode ${n} is out` : 'Reminder removed');
      });
    }

    loadEpisodes() {
      const w = this.w;
      if (!w || w.ref.charAt(0) !== 's') return;
      this.ask('GET', 'eps', null, 'r=' + encodeURIComponent(w.ref)).then((d) => {
        if (!d.ok) return;
        w.eps = d;
        this.paintTicks();
        this.paintTools();
        const p = this.prefs || {};
        this.preselect(p.audio || d.lang || null, p.server || d.server || null);
        if (this.known && (!w.cover || w.cover.hidden) && !w.started) w.played();
      });
    }

    /* ------------------------------------------------ cards built from API rows */
    card(c, extra) {
      const name = esc(c.title);
      return `<article class="hk-shelf-card" data-pf-ref="${esc(c.ref)}">` +
        `<a class="hk-shelf-card__art" href="${esc(c.watch_url || c.url)}"><img src="${esc(c.poster)}" alt="${name}" loading="lazy" width="160" height="240">` +
        (c.episode ? `<span class="hk-shelf-card__ep">EP ${Number(c.episode)}${c.lang ? ' ' + esc(String(c.lang).toUpperCase()) : ''}</span>` : '') + '</a>' +
        `<div class="hk-shelf-card__body"><a class="hk-shelf-card__t hk-dual" href="${esc(c.url)}" data-en="${esc(c.en || c.title)}" data-jp="${esc(c.jp || c.title)}">${name}</a>${extra || ''}</div></article>`;
    }

    // Visitor #531: sub and dub episode counts on My List cards, same tags as the covers elsewhere.
    subDub(c) {
      const s = Number(c.sub) || 0, d = Number(c.dub) || 0;
      if (!s && !d) return '';
      return '<span class="hk-shelf-card__tags">' +
        (s ? `<span class="hk-tag hk-tag--sub" title="${s} subbed">${ico('cc')}${s}</span>` : '') +
        (d ? `<span class="hk-tag hk-tag--dub" title="${d} dubbed">${ico('mic')}${d}</span>` : '') + '</span>';
    }

    resumeExtra(c) {
      // Visitor #756: a small x takes the show off Continue watching (it also leaves History, same call as the History tab).
      const rm = `<button type="button" class="hk-shelf-card__x" data-pf-rmc="${esc(c.ref)}" aria-label="Remove ${esc(c.title)} from Continue watching" title="Remove from Continue watching">${ico('x')}</button>`;
      if (c.up_next) return rm + `<span class="hk-shelf-card__m">Up next</span><a class="hk-shelf-card__go" href="${esc(c.prev_url)}">Back to EP ${Number(c.prev)}</a>`;
      return rm + (c.next ? `<a class="hk-shelf-card__go" href="${esc(c.next_url)}">Next: EP ${Number(c.next)} ${ico('right')}</a>` : '');
    }

    /* One listener per Continue row or tab; drops the card, and the home row when the last one goes. */
    bindResumeRm(el) {
      if (!el || el.dataset.rmcBound) return;
      el.dataset.rmcBound = '1';
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pf-rmc]');
        if (!b) return;
        e.preventDefault();
        const card = b.closest('.hk-shelf-card');
        b.disabled = true;
        this.ask('POST', 'history', { op: 'remove', ref: b.getAttribute('data-pf-rmc') }).then((d) => {
          if (!d.ok) { b.disabled = false; return; }
          if (card) card.remove();
          this.say('Removed from Continue watching');
          const home = one('[data-pf-continue]');
          if (home && !one('.hk-shelf-card', home)) home.hidden = true;
          const tabOut = this.pg ? this.out('continue') : null;
          if (tabOut && !one('.hk-shelf-card', tabOut) && !one('[data-pf-continue]')) tabOut.innerHTML = this.empty(BLANK.continue);
        });
      });
    }

    /* Visitor #727: Select mode on My list, pick many cards and remove them in one go. */
    selBar(panel, target) {
      if (one('[data-me-selbar]', panel)) return;
      const bar = document.createElement('div');
      bar.className = 'hk-me-row hk-me-selbar';
      bar.setAttribute('data-me-selbar', '');
      bar.innerHTML = '<button type="button" class="hk-btn hk-btn--line hk-btn--xs" data-me-sel="on">Select</button>' +
        '<span class="hk-me-selgroup" data-me-selgroup hidden>' +
        '<button type="button" class="hk-btn hk-btn--line hk-btn--xs" data-me-sel="all">Select all</button>' +
        '<button type="button" class="hk-btn hk-btn--xs" data-me-sel="remove" disabled>Remove selected</button>' +
        '<button type="button" class="hk-btn hk-btn--line hk-btn--xs" data-me-sel="off">Cancel</button></span>';
      target.parentNode.insertBefore(bar, target);
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-me-sel]');
        if (!b) return;
        const act = b.getAttribute('data-me-sel');
        if (act === 'on') this.selOn(panel);
        else if (act === 'off') this.selOff(panel);
        else if (act === 'all') { all('.hk-shelf-card', target).forEach((c) => c.classList.add('is-sel')); this.selCount(panel); }
        else if (act === 'remove') this.selRemove(panel, target);
      });
      /* While selecting, a tap on a card ticks it instead of opening the show. */
      target.addEventListener('click', (e) => {
        if (!panel.classList.contains('is-selecting')) return;
        const card = e.target.closest('.hk-shelf-card');
        if (!card) return;
        e.preventDefault();
        e.stopPropagation();
        card.classList.toggle('is-sel');
        this.selCount(panel);
      }, true);
    }

    selOn(panel) {
      panel.classList.add('is-selecting');
      one('[data-me-selgroup]', panel).hidden = false;
      one('[data-me-sel="on"]', panel).hidden = true;
      this.selCount(panel);
    }

    selOff(panel) {
      if (!panel) return;
      panel.classList.remove('is-selecting');
      all('.is-sel', panel).forEach((c) => c.classList.remove('is-sel'));
      const g = one('[data-me-selgroup]', panel);
      if (g) g.hidden = true;
      const on = one('[data-me-sel="on"]', panel);
      if (on) on.hidden = false;
    }

    selCount(panel) {
      const n = all('.hk-shelf-card.is-sel', panel).length;
      const rm = one('[data-me-sel="remove"]', panel);
      rm.disabled = n === 0;
      rm.textContent = n ? `Remove selected (${n})` : 'Remove selected';
    }

    selRemove(panel, target) {
      const cards = all('.hk-shelf-card.is-sel', target);
      if (!cards.length) return;
      if (!window.confirm(`Remove ${cards.length} ${cards.length === 1 ? 'show' : 'shows'} from this list?`)) return;
      const rm = one('[data-me-sel="remove"]', panel);
      rm.disabled = true;
      let done = 0;
      const next = () => {
        const card = cards.shift();
        if (!card) {
          this.say(done === 1 ? 'Removed 1 show' : `Removed ${done} shows`);
          this.selOff(panel);
          this.view.listPage = 1;
          this.pageList(false);
          return;
        }
        const ref = card.getAttribute('data-pf-ref');
        this.save(ref, (this.listOf && this.listOf[ref]) || this.view.folder, false).then((d) => {
          if (d.ok) { done++; card.remove(); }
          next();
        });
      };
      next();
    }

    grid(items, extraFn) {
      return `<div class="hk-shelf-grid">${items.map((c) => this.card(c, extraFn ? extraFn(c) : '')).join('')}</div>`;
    }

    names(el) { if (window.hkRefresh) window.hkRefresh(el); }

    /* T28: import result in plain words; says so when the list was longer than one import takes. */
    importNote(d, why) {
      const cut = d.cut || 0, skipped = (d.skipped || 0) - cut;
      let t = `${d.added} shows added` + (skipped > 0 ? `, ${skipped} skipped${why}` : '');
      if (cut > 0) t += `. Your list is longer than ${(d.limit || 2000).toLocaleString('en-US')} shows, so only the first ${(d.limit || 2000).toLocaleString('en-US')} were brought in.`;
      return t;
    }

    loadResume() {
      const box = one('[data-pf-continue]');
      if (!box || !this.known) return;
      if (this.prefs && this.prefs.show_continue === false) return;
      this.ask('GET', 'continue').then((d) => {
        if (!d.ok || !d.items || !d.items.length) return;
        const row = one('[data-pf-continue-list]', box);
        row.innerHTML = d.items.map((c) => this.card(c, this.resumeExtra(c))).join('');
        this.names(row);
        this.bindResumeRm(row);
        box.hidden = false;
      });
    }

    /* "Picked for you" on Home: only for visitors with enough history (the API returns nothing otherwise). */
    loadPicks() {
      const box = one('[data-pf-picks]');
      if (!box || !this.known) return;
      this.ask('GET', 'picks').then((d) => {
        if (!d.ok || !d.items || d.items.length < 4) return;
        const row = one('[data-pf-picks-list]', box);
        const kinds = { TV: 'TV', MOVIE: 'Movie', OVA: 'OVA', ONA: 'ONA', SPECIAL: 'Special', TV_SHORT: 'TV short' };
        const meta = (c) => [kinds[c.format] || '', c.year, c.rating ? `${esc(c.rating)}/10` : ''].filter(Boolean).join(' · ');
        row.innerHTML = d.items.map((c) => this.card(c, `<span class="hk-shelf-card__m">${meta(c)}</span>`)).join('');
        // T28: Save / Not interested on each pick (Not interested hides it at once).
        all('.hk-shelf-card', row).forEach((card) => {
          card.setAttribute('data-pf-card', '');
          const art = one('.hk-shelf-card__art', card);
          if (art) art.setAttribute('data-pf-poster', '');
        });
        this.decorate();
        this.names(row);
        box.hidden = false;
      });
    }

    /* ------------------------------------------------ schedule: only the shows I follow */
    scheduleSetup() {
      const bar = one('[data-pf-schedule]');
      if (!bar) return;
      const btn = one('[data-pf-schedule-toggle]', bar);
      const list = one(bar.getAttribute('data-pf-schedule') || '#hk-sched-list');
      if (!btn || !list) return;
      let mine = false;
      const memo = {};
      const apply = () => {
        const refs = all('[data-pf-ref]', list).map((el) => el.getAttribute('data-pf-ref'));
        const missing = refs.filter((r) => !(r in memo));
        const paint = () => {
          let shown = 0;
          all('[data-pf-ref]', list).forEach((el) => {
            const keep = !mine || memo[el.getAttribute('data-pf-ref')];
            el.classList.toggle('hk-pf-out', !keep);
            if (keep) shown++;
          });
          const none = one('[data-pf-schedule-empty]', bar);
          if (none) none.hidden = !(mine && shown === 0);
        };
        if (!mine || !missing.length) { paint(); return; }
        this.ask('GET', 'state', null, 'r=' + encodeURIComponent(missing.join(','))).then((d) => {
          missing.forEach((r) => {
            const l = (d.items && d.items[r]) || [];
            memo[r] = l.includes('follow') || l.includes('watching');
          });
          paint();
        });
      };
      btn.hidden = false;
      btn.addEventListener('click', () => {
        if (!this.known) { this.say('Follow a show first, then it shows up here.'); return; }
        mine = !mine;
        btn.setAttribute('aria-pressed', String(mine));
        apply();
      });
      new MutationObserver(() => { if (mine) apply(); }).observe(list, { childList: true });
    }

    /* ------------------------------------------------ EN / JP names saved with the profile */
    namesSetup() {
      document.addEventListener('hk:names', (e) => {
        if (!this.known) return;
        this.ask('POST', 'prefs', { name_lang: e.detail.value }).then((d) => { if (d.ok) this.prefs = d.prefs; });
      });
      const pref = this.prefs && this.prefs.name_lang;
      const now = local.get(this.nameKey) === 'jp' ? 'jp' : 'en';
      if (pref && pref !== now && window.hkNames) window.hkNames.set(pref, true);
    }

    /* ------------------------------------------------ notifications */
    alertLine(a) {
      const t = a.title ? `<b>${esc(a.title.title)}</b>` : '';
      switch (a.kind) {
        case 'episode_out': return `${t}: episode ${Number(a.episode)} is out`;
        case 'dub_out': return `${t}: the English dub now reaches episode ${Number(a.episode)}`;
        case 'released': return `${t} has started`;
        case 'request_planned': return `We planned your request: ${esc(a.label)}`;
        case 'request_done': return `Your request is done: ${esc(a.label)}`;
        case 'request_declined': return `We could not take on your request: ${esc(a.label)}`;
        case 'request_reply': return `We answered your request: ${esc(a.label)}`;
        default: return esc(a.label);
      }
    }

    reply(text, id) {
      if (!text) return '';
      return `<span class="hk-me-reply"><b>Our answer:</b> ${esc(text)}</span>` +
        (id ? `<button type="button" class="hk-me-link" data-pf-reply-rm="${Number(id)}">Got it, remove this</button>` : '');
    }

    /* Announcement body, same plain-text rules as the site popup: blank line = new block,
       "- " = bullet, a short first line = small heading, **x** = bold. */
    newsBody(text) {
      const fmt = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\[([^\][]{1,80})\]\((\/(?!\/)[a-z0-9\-/]{0,100}(?:#[a-z0-9-]{1,40})?)\)/gi, '<a class="hk-nbd__link" href="$2" target="_blank" rel="noopener">$1</a>');
      let out = '';
      String(text || '').replace(/\r\n?/g, '\n').trim().split(/\n[ \t]*\n+/).forEach((block) => {
        let para = [], items = [], first = true;
        const flushP = () => { if (para.length) { out += `<p>${para.join('<br>')}</p>`; para = []; } };
        const flushL = () => { if (items.length) { out += `<ul>${items.join('')}</ul>`; items = []; } };
        block.split('\n').forEach((raw) => {
          const line = raw.trim();
          if (!line) return;
          const isFirst = first; first = false;
          const m = line.match(/^(?:-|\u2022)\s+(.+)$/);
          if (m) { flushP(); items.push(`<li>${fmt(m[1])}</li>`); }
          else if (isFirst && line.length <= 40 && !/[.,;]$|[.!?]\s/.test(line)) { flushP(); flushL(); out += `<h4>${fmt(line)}</h4>`; }
          else { flushL(); para.push(fmt(line)); }
        });
        flushP(); flushL();
      });
      return out;
    }

    /* Site news with its full text: opens in place (no jump to another page); the link is a button inside. */
    newsHtml(title, detail, link, date, id, fresh) {
      return `<li class="hk-me-alert hk-me-alert--news${fresh ? ' fresh' : ''}"${fresh && id ? ` data-me-alert="${id}"` : ''}>` +
        `<details class="hk-me-news"><summary><span class="hk-me-alert__t"><span>${ico('spark')}<b>Site news:</b> ${esc(title)}</span>` +
        `<span class="hk-me-news__more">Read the full message</span><span class="hk-me-news__less">Close the message</span></span>${date ? `<span class="hk-me-alert__d">${esc(date)}</span>` : ''}</summary>` +
        `<div class="hk-me-news__body">${this.newsBody(detail)}<div class="hk-me-news__acts">${link ? `<a class="hk-btn hk-btn--sm" href="${esc(link)}">Take me there</a>` : ''}` +
        `<button type="button" class="hk-btn hk-btn--soft hk-btn--sm" data-me-news-close>Close</button></div></div></details>` +
        (fresh && id ? `<button type="button" class="hk-me-link hk-me-alert__read" data-me-read="${id}">Mark as read</button>` : '') + '</li>';
    }

    alertsHtml(items, news) {
      const top = news && news.text && news.detail
        ? this.newsHtml(news.text, news.detail, news.link, '', 0, false)
        : news && news.text
        ? `<li class="hk-me-alert hk-me-alert--news">${news.link ? `<a href="${esc(news.link)}">` : '<div>'}<span>${ico('spark')}<b>Site news:</b> ${esc(news.text)}</span>${news.link ? '</a>' : '</div>'}</li>`
        : '';
      if (!items.length) return (top ? `<ul class="hk-me-alerts">${top}</ul>` : '') + `<p class="hk-me-empty">${BLANK.alerts}</p>`;
      return `<ul class="hk-me-alerts">${top}${items.map((a) => {
        const inner = `<span class="hk-me-alert__t">${this.alertLine(a)}${this.reply(a.reply, a.fb)}</span><span class="hk-me-alert__d">${esc(a.date)}</span>`;
        const id = Number(a.id) || 0;
        const fresh = !a.read && id;
        if (a.kind === 'announcement' && a.detail) return this.newsHtml(a.label, a.detail, a.link, a.date, id, fresh);
        return `<li class="hk-me-alert${a.read ? '' : ' fresh'}"${fresh ? ` data-me-alert="${id}"` : ''}>${a.link && !a.reply ? `<a href="${esc(a.link)}">${inner}</a>` : `<div>${inner}</div>`}` +
          (fresh ? `<button type="button" class="hk-me-link hk-me-alert__read" data-me-read="${id}">Mark as read</button>` : '') + '</li>';
      }).join('')}</ul>`;
    }

    /* ------------------------------------------------ the My Anime page */
    pageSetup() {
      const pg = this.pg = document.getElementById('hk-me-page');
      if (!pg) return;
      const help = one('[data-me-help]', pg);
      if (help && !local.get(KEYS.helpX)) help.hidden = false;
      pg.addEventListener('click', (e) => this.pageClick(e));
      this.pushBox();
      pg.addEventListener('submit', (e) => this.pageSubmit(e));
      pg.addEventListener('change', (e) => this.pageChange(e));
      let typing = null;
      pg.addEventListener('input', (e) => {
        if (e.target.name !== 'q' || !e.target.closest('[data-me-filters]')) return;
        clearTimeout(typing);
        typing = setTimeout(() => this.pageChange({ target: e.target }), 350);
      });
      const req = one('[data-me-request]', pg);
      if (req) { req.kind.addEventListener('change', () => this.reqForm(req)); this.reqForm(req); }
      const prefs = one('[data-me-prefs] [name="server"]', pg);
      if (prefs) this.servers.forEach(([key, label]) => { const o = document.createElement('option'); o.value = key; o.textContent = label; prefs.appendChild(o); });
      window.addEventListener('hashchange', () => this.tab(location.hash.slice(1)));
      this.tab(location.hash.slice(1) || 'continue');
    }

    out(name) { return one(`[data-me-panel="${name}"] [data-me-out]`, this.pg); }
    empty(text) { return `<p class="hk-me-empty">${text}</p>`; }

    tab(name) {
      const pg = this.pg;
      const known = ['continue', 'list', 'favorites', 'history', 'alerts', 'requests', 'settings'];
      const toImport = name === 'import';   // #import opens Settings at "Bring your list"
      if (toImport) name = 'settings';
      if (!known.includes(name)) name = 'continue';
      this.view.tab = name;
      all('[data-me-tab]', pg).forEach((b) => b.setAttribute('aria-selected', String(b.getAttribute('data-me-tab') === name)));
      all('[data-me-panel]', pg).forEach((p) => { p.hidden = p.getAttribute('data-me-panel') !== name; });
      const panel = one(`[data-me-panel="${name}"]`, pg);
      const target = one('[data-me-list-out]', panel) || one('[data-me-out]', panel);
      if (!this.known && !['settings', 'requests', 'alerts'].includes(name)) { if (target) target.innerHTML = this.empty(BLANK[name]); return; }
      if (name === 'continue') this.pageResume();
      if (name === 'list') { this.view.listPage = 1; this.pageList(false); }
      if (name === 'favorites') this.pageFavs();
      if (name === 'history') { this.view.histPage = 1; this.pageHistory(false); }
      if (name === 'alerts') this.pageAlerts();
      if (name === 'requests') this.pageRequests();
      if (name === 'settings') this.pageSettings();
      if (toImport) {
        const box = one('#hk-me-import', pg);
        if (box) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    }

    pageResume() {
      const out = this.out('continue');
      this.ask('GET', 'continue').then((d) => {
        if (!d.ok) { out.innerHTML = this.empty(esc(d.error)); return; }
        out.innerHTML = d.items.length ? this.grid(d.items, (c) => this.resumeExtra(c)) : this.empty(BLANK.continue);
        this.names(out);
        this.bindResumeRm(out);
      });
    }

    listQuery() {
      const f = this.view.filters;
      let q = `list=${this.view.folder}&page=${this.view.listPage}`;
      ['q', 'genre', 'year', 'type', 'status', 'audio', 'sort'].forEach((k) => { if (f[k]) q += `&${k}=${encodeURIComponent(f[k])}`; });
      return q;
    }

    pageList(more) {
      const panel = one('[data-me-panel="list"]', this.pg);
      const target = one('[data-me-list-out]', panel);
      this.ask('GET', 'list', null, this.listQuery()).then((d) => {
        if (!d.ok) { target.innerHTML = this.empty(esc(d.error)); return; }
        const hiddenView = this.view.folder === 'hidden';
        const extra = hiddenView
          ? (c) => `<button type="button" class="hk-me-link" data-me-rm="hidden" data-ref="${esc(c.ref)}">Show it again</button>`
          : (c) => `<span class="hk-shelf-card__m">${esc(FOLDERS[c.list] || '')}${c.progress ? ' &middot; EP ' + Number(c.progress) : ''}</span>` + this.subDub(c);
        const filtered = Object.keys(this.view.filters).some((k) => this.view.filters[k]);
        this.listOf = Object.assign(more ? (this.listOf || {}) : {}, ...d.items.map((c) => ({ [c.ref]: c.list })));
        this.selBar(panel, target);
        if (!more) this.selOff(panel);
        if (more) {
          const g = one('.hk-shelf-grid', target);
          const tmp = document.createElement('div');
          tmp.innerHTML = this.grid(d.items, extra);
          if (g) all('.hk-shelf-card', tmp).forEach((n) => g.appendChild(n));
        } else {
          target.innerHTML = d.items.length ? this.grid(d.items, extra)
            : this.empty(filtered ? 'Nothing in this folder matches these filters.' : hiddenView ? BLANK.hidden : this.view.folder === 'all' ? BLANK.list : 'Nothing in this folder yet.');
        }
        this.names(target);
        const btn = one('[data-me-more]', panel);
        if (btn) btn.hidden = !d.more;
        this.counts();
      });
    }

    counts() {
      this.ask('GET', 'me').then((d) => {
        if (!d.ok || !d.exists) return;
        let total = 0;
        Object.keys(FOLDERS).forEach((f) => {
          total += d.counts[f] || 0;
          const el = one(`[data-me-count="${f}"]`, this.pg);
          if (el) el.textContent = d.counts[f] || 0;
        });
        const a = one('[data-me-count="all"]', this.pg); if (a) a.textContent = total;
        const h = one('[data-me-count="hidden"]', this.pg); if (h) h.textContent = d.counts.hidden || 0;
      });
    }

    pageFavs() {
      const out = this.out('favorites');
      this.ask('GET', 'list', null, 'list=favorite').then((d) => {
        if (!d.ok) { out.innerHTML = this.empty(esc(d.error)); return; }
        out.innerHTML = d.items.length ? this.grid(d.items, (c) => `<button type="button" class="hk-me-link" data-me-rm="favorite" data-ref="${esc(c.ref)}">Remove</button>`) : this.empty(BLANK.favorites);
        this.names(out);
      });
    }

    pageHistory(more) {
      const out = this.out('history');
      this.ask('GET', 'history', null, 'page=' + this.view.histPage).then((d) => {
        if (!d.ok) { out.innerHTML = this.empty(esc(d.error)); return; }
        const extra = (c) => `<span class="hk-shelf-card__m">${esc(c.at || '')}</span><button type="button" class="hk-me-link" data-me-rmh="${esc(c.ref)}">Remove</button>`;
        if (!more) {
          out.innerHTML = d.items.length
            ? `<div class="hk-me-row"><button type="button" class="hk-btn hk-btn--line hk-btn--xs" data-me-clearh>Clear all history</button></div>${this.grid(d.items, extra)}<button type="button" class="hk-btn hk-btn--soft hk-me-more" data-me-moreh${d.more ? '' : ' hidden'}>Load more</button>`
            : this.empty(BLANK.history);
        } else {
          const g = one('.hk-shelf-grid', out), tmp = document.createElement('div');
          tmp.innerHTML = this.grid(d.items, extra);
          all('.hk-shelf-card', tmp).forEach((n) => g.appendChild(n));
          const m = one('[data-me-moreh]', out); if (m) m.hidden = !d.more;
        }
        this.names(out);
      });
    }

    pageAlerts() {
      const out = this.out('alerts');
      this.ask('GET', 'alerts').then((d) => {
        if (!d.ok) { out.innerHTML = this.empty(esc(d.error)); return; }
        this.unread(d.unread || 0);
        out.innerHTML = (d.unread ? '<div class="hk-me-row"><button type="button" class="hk-btn hk-btn--line hk-btn--xs" data-me-readall>Mark all as read</button></div>' : '') + this.alertsHtml(d.items || [], d.news);
      });
    }

    /* Mark one notification read. When the visitor is leaving through its link, the request uses keepalive so it still lands. */
    readOne(id, li, leaving) {
      if (!id) return;
      const done = (d) => {
        if (!d || !d.ok) return;
        if (typeof d.unread === 'number') this.unread(d.unread);
        if (li) { li.classList.remove('fresh'); li.removeAttribute('data-me-alert'); const b = one('[data-me-read]', li); if (b) b.remove(); }
        if (d.unread === 0) { const all1 = one('[data-me-readall]', this.pg); if (all1) all1.closest('.hk-me-row').remove(); }
      };
      if (leaving) {
        fetch(`${this.api}/alerts`, { method: 'POST', credentials: 'same-origin', keepalive: true,
          headers: { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {});
        return;
      }
      this.ask('POST', 'alerts', { id }).then(done);
    }

    pageRequests() {
      const box = one('[data-me-req-list]', this.pg);
      if (!this.known) { box.innerHTML = ''; return; }
      this.ask('GET', 'requests').then((d) => { if (d.ok) this.paintRequests(box, d.items); });
    }

    paintRequests(box, items) {
      box.innerHTML = items.length ? `<h3 class="hk-me-h3">What you sent us</h3><ul class="hk-me-reqs">${items.map((r) =>
        `<li><span class="hk-tag hk-tag--line">${esc(KINDS[r.kind] || r.kind)}</span><span class="hk-me-reqs__t">${esc(r.text)}</span>` +
        `<span class="hk-me-state" data-st="${esc(r.status)}">${esc(STATES[r.status] || r.status)}</span><span class="hk-me-alert__d">${esc(r.date)}</span>` +
        (r.reply ? `<div class="hk-me-reqs__r">${this.reply(r.reply, r.id)}</div>` : '') + '</li>').join('')}</ul>` : '';
    }

    /* "Hide genres" (#294): a tick list of genres; the server leaves those shows out of rows, search and picks. */
    hideGenresBox(p) {
      const box = one('[data-me-hideg]', this.pg);
      if (!box || !this.known) return;
      const paint = (list) => {
        const on = (p && p.hide_genres) || [];
        box.innerHTML = list.map((g) => `<label class="hk-me-check"><input type="checkbox" value="${esc(g.slug)}"${on.includes(g.slug) ? ' checked' : ''}> ${esc(g.name)}</label>`).join('');
      };
      if (this.genreCache) { paint(this.genreCache); return; }
      this.ask('GET', 'genres').then((d) => { if (d.ok && d.items) { this.genreCache = d.items; paint(d.items); } });
      if (!box.dataset.bound) {
        box.dataset.bound = '1';
        box.addEventListener('change', () => {
          const picked = all('input:checked', box).map((i) => i.value);
          this.ask('POST', 'prefs', { hide_genres: picked }).then((d) => {
            if (!d.ok) { this.say(d.error); return; }
            this.prefs = d.prefs;
            this.say(picked.length ? `Hidden: ${picked.length} genre${picked.length > 1 ? 's' : ''}. Pages you open next leave them out.` : 'No genres hidden');
          });
        });
      }
    }

    pageSettings() {
      const pg = this.pg;
      const p = this.prefs || {};
      const form = one('[data-me-prefs]', pg);
      if (form) {
        const set = (n, v) => all(`[name="${n}"]`, form).forEach((el) => { if (el.type === 'radio') el.checked = el.value === v; else el.value = v; });
        set('audio', p.audio || '');
        set('server', p.server || '');
        set('alert_audio', p.alert_audio || 'both');
        set('name_lang', p.name_lang || (local.get(this.nameKey) === 'jp' ? 'jp' : 'en'));
        one('[name="show_continue"]', form).checked = p.show_continue !== false;
        one('[name="hide_watched"]', form).checked = !!p.hide_watched;
      }
      this.hideGenresBox(p);
      all('[data-me-has]', pg).forEach((el) => { el.hidden = !this.known; });
      all('[data-me-none]', pg).forEach((el) => { el.hidden = this.known; });
      const key = one('[data-me-key]', pg);
      if (!this.known) { if (key) key.classList.remove('shown'); return; }
      if (key && !key.classList.contains('shown')) key.innerHTML = '&bull;&bull;&bull;&bull;-&bull;&bull;&bull;&bull;-&bull;&bull;&bull;&bull;-&bull;&bull;&bull;&bull;';
      this.ask('GET', 'me').then((d) => {
        if (!d.ok || !d.exists) return;
        const em = one('[data-me-email-now]', pg);
        if (em) em.textContent = d.email ? `Saved: ${d.email}` : 'No email saved.';
        const rm = one('[data-me-email-rm]', pg);
        if (rm) rm.hidden = !d.email;
        const st = one('[data-me-stats]', pg);
        if (st) {
          const c = d.counts;
          st.innerHTML = `<div><b>${Number(d.stats.episodes)}</b><span>episodes watched</span></div><div><b>${Number(d.stats.titles)}</b><span>shows started</span></div>` +
            Object.keys(FOLDERS).map((f) => `<div><b>${c[f] || 0}</b><span>${FOLDERS[f]}</span></div>`).join('') +
            `<div><b>${c.favorite || 0}</b><span>Favorites</span></div><div><b>${c.follow || 0}</b><span>Followed</span></div>`;
        }
      });
    }

    pageChange(e) {
      const filters = e.target.closest('[data-me-filters]');
      if (filters) {
        this.view.filters = {};
        all('[name]', filters).forEach((el) => { if (el.value) this.view.filters[el.name] = el.value; });
        this.view.listPage = 1;
        this.pageList(false);
        return;
      }
      const prefs = e.target.closest('[data-me-prefs]');
      if (prefs) {
        const el = e.target;
        const body = {};
        body[el.name] = el.type === 'checkbox' ? el.checked : el.value;
        this.ask('POST', 'prefs', body).then((d) => {
          if (!d.ok) { this.say(d.error); return; }
          this.prefs = d.prefs; this.known = true; this.started();
          if (el.name === 'name_lang' && window.hkNames) window.hkNames.set(el.value, true);
          this.say('Saved');
        });
      }
    }

    pageClick(e) {
      const t = e.target;
      const tab = t.closest('[data-me-tab]');
      if (tab) { e.preventDefault(); location.hash = tab.getAttribute('data-me-tab'); return; }
      const fold = t.closest('[data-me-folder]');
      if (fold) {
        this.view.folder = fold.getAttribute('data-me-folder');
        all('[data-me-folder]', this.pg).forEach((b) => { b.classList.toggle('lit', b === fold); b.setAttribute('aria-selected', String(b === fold)); });
        this.view.listPage = 1;
        this.pageList(false);
        return;
      }
      if (t.closest('[data-me-more]')) { this.view.listPage++; this.pageList(true); return; }
      if (t.closest('[data-me-moreh]')) { this.view.histPage++; this.pageHistory(true); return; }
      if (t.closest('[data-me-help-x]')) { one('[data-me-help]', this.pg).hidden = true; local.set(KEYS.helpX, '1'); return; }
      if (t.closest('[data-me-help-open]')) { one('[data-me-help]', this.pg).hidden = false; return; }
      const rm = t.closest('[data-me-rm]');
      if (rm) { this.save(rm.getAttribute('data-ref'), rm.getAttribute('data-me-rm'), false).then((d) => { if (d.ok) rm.closest('.hk-shelf-card').remove(); }); return; }
      const rmh = t.closest('[data-me-rmh]');
      if (rmh) { this.ask('POST', 'history', { op: 'remove', ref: rmh.getAttribute('data-me-rmh') }).then((d) => { if (d.ok) rmh.closest('.hk-shelf-card').remove(); }); return; }
      if (t.closest('[data-me-clearh]')) {
        if (!window.confirm('Clear your whole watch history and every watched tick?')) return;
        this.ask('POST', 'history', { op: 'clear' }).then((d) => { if (d.ok) this.tab('history'); });
        return;
      }
      if (t.closest('[data-me-readall]')) { this.ask('POST', 'alerts').then(() => { this.unread(0); this.tab('alerts'); }); return; }
      // One notification: "Mark as read", or opening it (the link) marks it read too.
      const one1 = t.closest('[data-me-read]');
      if (one1) { this.readOne(Number(one1.getAttribute('data-me-read')), one1.closest('.hk-me-alert')); return; }
      const shut = t.closest('[data-me-news-close]');
      if (shut) { const d = shut.closest('.hk-me-news'); d.open = false; d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      const news = t.closest('.hk-me-alert[data-me-alert] .hk-me-news > summary');
      if (news) { const li = news.closest('.hk-me-alert'); this.readOne(Number(li.getAttribute('data-me-alert')), li); }
      const opened = t.closest('.hk-me-alert[data-me-alert] > a');
      if (opened) { this.readOne(Number(opened.parentNode.getAttribute('data-me-alert')), opened.parentNode, true); }
      const make = t.closest('[data-me-key-create]');
      if (make) {
        make.disabled = true;
        this.ask('POST', 'start').then((d) => {
          make.disabled = false;
          if (!d.ok) { this.say(d.error); return; }
          this.known = true; this.started();
          this.tab('settings');
          const k = one('[data-me-key]', this.pg);
          if (k && d.key) { k.textContent = d.key; k.classList.add('shown'); }
          this.say('Your key is ready. Copy it and keep it somewhere safe.');
        });
        return;
      }
      if (t.closest('[data-me-key-show]')) {
        this.ask('GET', 'key').then((d) => { const k = one('[data-me-key]', this.pg); if (d.ok && d.key) { k.textContent = d.key; k.classList.add('shown'); } });
        return;
      }
      if (t.closest('[data-me-key-copy]')) {
        this.ask('GET', 'key').then((d) => { if (d.ok && d.key && navigator.clipboard) navigator.clipboard.writeText(d.key).then(() => this.say('Key copied')); });
        return;
      }
      const rr = t.closest('[data-pf-reply-rm]');
      if (rr) {
        if (!window.confirm('Remove this answer? It is deleted from your profile and from our records.')) return;
        this.ask('POST', 'replyremove', { id: Number(rr.getAttribute('data-pf-reply-rm')) }).then((d) => {
          if (!d.ok) { this.say(d.error); return; }
          this.say('Answer removed');
          this.loadUnread();
          this.tab(this.view.tab);
        });
        return;
      }
      if (t.closest('[data-me-email-rm]')) { this.ask('POST', 'email', { op: 'remove' }).then((d) => { if (d.ok) { this.say('Email removed'); this.tab('settings'); } }); return; }
      if (t.closest('[data-me-delete]')) {
        if (!window.confirm('Delete your profile? Your lists, history and notifications are gone for good.')) return;
        this.ask('POST', 'delete', { confirm: 'delete' }).then((d) => {
          if (d.ok) { this.known = false; this.items = {}; this.say('Profile deleted'); this.unread(0); this.tab('settings'); }
        });
        return;
      }
      if (t.closest('[data-me-export]')) {
        const box = one('[data-me-export-box]', this.pg);
        const fmt = (one('[name="fmt"]:checked', box) || {}).value || 'text';
        const group = one('[name="group"]', box).checked ? '1' : '0';
        location.href = `${this.api}/export?fmt=${fmt}&group=${group}`;
      }
    }

    pageSubmit(e) {
      const f = e.target;
      if (f.matches('[data-me-filters], [data-me-prefs]')) { e.preventDefault(); return; }
      if (f.matches('[data-me-key-open]')) {
        e.preventDefault();
        this.ask('POST', 'key', { key: f.key.value }).then((d) => {
          if (!d.ok) { this.say(d.error); return; }
          this.say('Your list is open in this browser');
          f.reset();
          this.boot(true);
        });
      }
      if (f.matches('[data-me-email]')) {
        e.preventDefault();
        this.ask('POST', 'email', { email: f.email.value }).then((d) => {
          if (!d.ok) { this.say(d.error); return; }
          this.known = true; this.started(); f.reset(); this.say('Email saved'); this.tab('settings');
        });
      }
      if (f.matches('[data-me-import-user]')) {
        e.preventDefault();
        const btn = one('button[type="submit"]', f); btn.disabled = true;
        const mode = (one('[name="mode"]:checked', f) || {}).value || 'merge';
        if (mode === 'replace' && !window.confirm('Replace empties your folders first. Go ahead?')) { btn.disabled = false; return; }
        this.say('Importing, this can take a few seconds...');
        this.ask('POST', 'importuser', { source: (one('[name="source"]:checked', f) || {}).value, user: f.user.value, mode }).then((d) => {
          btn.disabled = false;
          if (!d.ok) { this.say(d.error); return; }
          this.known = true; this.started();
          this.say(this.importNote(d, ' (already saved or not on this site)'));
        });
      }
      if (f.matches('[data-me-import-file]')) {
        e.preventDefault();
        const btn = one('button[type="submit"]', f); btn.disabled = true;
        this.ask('POST', 'import', new FormData(f)).then((d) => {
          btn.disabled = false;
          if (!d.ok) { this.say(d.error); return; }
          this.known = true; this.started(); f.reset();
          this.say(this.importNote(d, ''));
        });
      }
      if (f.matches('[data-me-request]')) {
        e.preventDefault();
        const btn = one('button[type="submit"]', f); btn.disabled = true;
        this.ask('POST', 'request', { kind: f.kind.value, message: f.message.value, name: f.elements.name ? f.elements.name.value : '' }).then((d) => {
          btn.disabled = false;
          if (!d.ok) { this.say(d.error); return; }
          this.known = true; this.started(); f.reset(); this.reqForm(f);
          this.say('Thanks, we got your message');
          this.paintRequests(one('[data-me-req-list]', this.pg), d.items);
        });
      }
    }

    reqForm(f) {
      const anime = f.kind.value === 'anime';
      const row = one('[data-me-req-name]', f);
      if (row) { row.hidden = !anime; one('input', row).required = anime; }
    }

    /* ------------------------------------------------ start */
    boot(again) {
      let refs = all('[data-pf-ref]').map((el) => el.getAttribute('data-pf-ref'));
      refs = refs.filter((r, i) => refs.indexOf(r) === i).slice(0, 400);
      this.ask('GET', 'state', null, 'r=' + encodeURIComponent(refs.join(','))).then((d) => {
        if (!d.ok) return;
        this.known = !!d.exists;
        this.items = d.items && !Array.isArray(d.items) ? d.items : {};
        this.prefs = d.prefs || null;
        if (!again) {
          this.decorate();
          (d.hide || []).forEach((r) => this.hideCards(r));
          this.namesSetup();
          this.scheduleSetup();
          this.scheduleBells();
          this.pageSetup();
          this.pushPanels();
          this.watchEndOffer();
        } else if (this.pg) {
          this.tab(this.view.tab);
        }
        this.repaint();
        if (this.known) {
          this.started();
          this.loadUnread();
          this.loadResume();
          this.loadPicks();
        } else if (!again) {
          this.tipOn();
        }
        this.loadEpisodes();
      });
    }

    run() {
      document.addEventListener('click', (e) => { if (this.pop && !this.pop.contains(e.target) && !(this.popFrom && this.popFrom.contains(e.target))) this.closePop(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.pop) { const back = this.popFrom; this.closePop(); if (back && back.focus) back.focus(); } });
      window.addEventListener('resize', () => this.closePop());
      this.header();
      this.titleClicks();
      this.bellClicks();
      this.watchSetup();
      this.boot(false);
    }
  }

  new Shelf().run();
})();
