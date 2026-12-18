// Apoji Admin core: sign-in, your theme from the Nexus app, layout, presence, live updates and notifications.
// Pages live in pages.js, the chat in chat.js, charts in charts.js. Everything goes through Supabase row-level
// security, so nothing here works for an account that isn't in public.admin_roles.
(function () {
  const SB_URL = 'https://yzbnxpkuhlxsuwzbjifx.supabase.co', SB_KEY = 'sb_publishable_LY-EZORCvEQqW6AeQC5a8w_Z7wmeyjn';
  const rawSb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  const $ = id => document.getElementById(id);
  // 2.0.4: the desktop app runs on Windows too. Hub wording says "PC", "system tray" and Ctrl there.
  const IS_WIN = window.apojiDesktop?.platform === 'win32';
  const PC_WORDS = [[/This Mac\b/g, 'This PC'], [/this Mac\b/g, 'this PC'], [/the Mac\b/g, 'the PC'], [/your Mac\b/g, 'your PC'], [/the menu bar/g, 'the system tray'], [/⌘Q quits\./g, 'Exit in the tray icon’s menu quits.'],
    [/Tailscale for Mac/g, 'Tailscale for Windows'], [/tailscale\.com\/download\/mac/g, 'tailscale.com/download/windows'], [/⌘/g, 'Ctrl+']];
  const pc = html => IS_WIN ? PC_WORDS.reduce((h, [a, b]) => h.replace(a, b), String(html)) : html;
  // ---------- 1.9 offline: an OFFLINE chip in the header, and changes made while offline are kept and sent when
  // you're back. Plain saves (a chat message, a task or note edit, a status change) wait in an outbox in this browser;
  // anything that needs an answer straight away (lists, functions) says "You're offline" instead.
  const OUTBOX = 'nx-admin-outbox';
  const outbox = { get() { try { return JSON.parse(localStorage.getItem(OUTBOX) || '[]'); } catch { return []; } }, set(v) { try { localStorage.setItem(OUTBOX, JSON.stringify(v.slice(-300))); } catch {} } };
  const isOffline = () => navigator.onLine === false;
  const OFFLINE_ERR = { message: "You're offline. This will work again when you reconnect.", offline: true };
  function recorder(table) {
    const chain = [];
    const rec = new Proxy({}, { get(_, k) {
      if (k === 'then') return (res, rej) => {
        const writes = chain.some(([m]) => ['insert', 'update', 'upsert', 'delete'].includes(m)), needsData = chain.some(([m]) => ['select', 'single', 'maybeSingle'].includes(m));
        if (writes && !needsData) { outbox.set([...outbox.get(), { table, chain, at: Date.now() }]); setTimeout(() => window.NX?.paintHeader?.(), 0); return Promise.resolve({ data: null, error: null, queued: true }).then(res, rej); }
        return Promise.resolve({ data: null, error: OFFLINE_ERR, count: 0 }).then(res, rej);
      };
      return (...args) => { chain.push([k, JSON.parse(JSON.stringify(args))]); return rec; };
    } });
    return rec;
  }
  const sb = new Proxy(rawSb, { get(t, k) {
    if (k === 'from') return table => isOffline() ? recorder(table) : rawSb.from(table);
    if (k === 'rpc') return (fn, args) => isOffline() ? Promise.resolve({ data: null, error: OFFLINE_ERR }) : rawSb.rpc(fn, args);
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
  } });
  let flushing = false;
  async function flushOutbox() {
    if (flushing || isOffline()) return; const list = outbox.get(); if (!list.length) return;
    flushing = true; let sent = 0, dropped = 0;
    try {
      while (outbox.get().length && !isOffline()) {
        const [item, ...rest] = outbox.get();
        let q = rawSb.from(item.table); for (const [m, a] of item.chain) q = q[m](...a);
        const { error } = await q;
        if (error && /fetch|network|Failed to fetch/i.test(error.message || '')) break;      // still no connection: try later
        if (error) { dropped++; console.warn('outbox dropped', item.table, error.message); } else sent++;
        outbox.set(rest);
      }
    } finally { flushing = false; }
    if (sent || dropped) window.NX?.toast(dropped ? `Back online: sent ${sent}, ${dropped} couldn't be saved (someone may have changed them).` : `✓ Back online: sent ${sent} change${sent === 1 ? '' : 's'} you made offline.`, !!dropped);
    window.NX?.paintHeader?.(); window.NX?.emit?.('poll', {});
  }
  addEventListener('online', () => { setTimeout(flushOutbox, 800); window.NX?.paintHeader?.(); });
  addEventListener('offline', () => window.NX?.paintHeader?.());
  setInterval(flushOutbox, 30e3);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = t => t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
  const ago = t => { if (!t) return 'never'; const s = (Date.now() - new Date(t)) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; if (s < 7 * 86400) return Math.floor(s / 86400) + ' d ago'; return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
  const store = { get(k, d) { try { const v = localStorage.getItem('nx-admin-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('nx-admin-' + k, JSON.stringify(v)); } catch {} } };
  const ERR = { not_admin: 'Admins only.', not_high_admin: 'Only admins and high-admins can do that.', user_not_found: 'No account with that email.', invalid_level: 'Pick a valid level.',
    not_found: 'Not found (or you no longer have access).', conflict: 'Someone else saved this first. Reload to see their version.', name_required: 'Give it a name.', too_many: 'Too many at once (500 max).', bad_action: 'Unknown action.',
    not_allowed: "You can't do that (Editors, the Owner or Axiom managers only).", not_manager: 'Only the Owner and Axiom managers can do that.', owner_only: 'Only the Owner can do that.', already_reviewed: 'Someone already answered this request.' };
  const needSql = m => /does not exist|schema cache|Could not find the function|PGRST20[02]/i.test(m || '');
  async function rpc(fn, args) {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(needSql(error.message) ? `This needs supabase/nexus-v2.2.sql (run it in the SQL editor). (${error.message})` : error.message);
    if (data && data.success === false) throw new Error(ERR[data.error] || data.error);
    return data;
  }

  // ---------- theme: follows the theme you picked in the Mac app (saved to your profile by the app)
  const HEX = /^#[0-9a-f]{6}$/i;
  // 2.10: "admin" = Apoji Admin's own violet look; "nexus" (the default) = the theme you picked in Nexus
  const themeMode = () => store.get('themeMode', 'nexus');
  function clearTheme() {
    const r = document.documentElement.style;
    for (const k of ['--accent', '--rgb', '--bg', '--panel', '--panel2', '--text', '--muted', '--on-accent']) r.removeProperty(k);
    document.querySelector('meta[name="theme-color"]').content = '#0a0817';
    window.apojiDesktop?.titleBar?.('#0a0817', '#e8e6f5');   // 3.5.1: Windows' minimize / maximize / close match the theme
  }
  // 3.9.0: the Observatory look (default) or Classic HUD; Admin's own theme is "Admin Observatory" or "Admin Purple"
  const lookNow = () => store.get('look', 'observatory') === 'classic' ? 'classic' : 'observatory';
  function setLook(v) { store.set('look', v === 'classic' ? 'classic' : 'observatory'); document.documentElement.dataset.look = lookNow(); }
  const adminThemeName = () => lookNow() === 'classic' ? 'Admin Purple' : 'Admin Observatory';
  document.documentElement.dataset.look = lookNow();
  function setThemeMode(m) { store.set('themeMode', m === 'admin' ? 'admin' : 'nexus'); if (m === 'admin') clearTheme(); else applyTheme(store.get('theme', null)); }
  function applyTheme(t) {
    if (!t || !HEX.test(t.accent || '') || !HEX.test(t.bg || '')) return;
    store.set('theme', t);
    if (themeMode() === 'admin') return clearTheme();
    const r = document.documentElement.style;
    r.setProperty('--accent', t.accent); r.setProperty('--rgb', /^\d{1,3},\d{1,3},\d{1,3}$/.test(t.rgb || '') ? t.rgb : '61,255,160'); r.setProperty('--bg', t.bg);
    for (const [k, v] of [['--panel', t.panel], ['--panel2', t.panel2], ['--text', t.text], ['--muted', t.muted], ['--on-accent', t.onAccent]]) if (HEX.test(v || '')) r.setProperty(k, v);
    document.querySelector('meta[name="theme-color"]').content = t.bg;
    window.apojiDesktop?.titleBar?.(t.bg, HEX.test(t.text || '') ? t.text : '#e8e6f5');   // 3.5.1
    store.set('theme', t);
  }
  applyTheme(store.get('theme', null));

  // 1.8: on an iPhone home screen the page can come up shorter than the screen, leaving a blank strip under the tab
  // bar (N28C had the same). Measure the real screen and pin the layout to it.
  function fitStandalone() {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!ios || !(navigator.standalone || matchMedia('(display-mode: standalone)').matches)) return;
    const portrait = matchMedia('(orientation: portrait)').matches, full = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    const h = Math.max(innerHeight, full);
    document.documentElement.classList.add('standalone');
    document.documentElement.style.setProperty('--app-h', h + 'px');
    document.documentElement.style.setProperty('--gap', Math.max(0, h - innerHeight) + 'px');
  }
  fitStandalone(); addEventListener('resize', fitStandalone); addEventListener('orientationchange', () => setTimeout(fitStandalone, 300));

  // ---------- people, avatars, presence
  const COLORS = ['#3dffa0', '#5ce1ff', '#ffd36b', '#ff8fd0', '#b69cff', '#ff9f6b', '#9bd65c', '#9fe7ff'];
  const colorOf = id => COLORS[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
  const nameOf = a => a ? (a.nickname || a.username || String(a.email || '').split('@')[0] || 'Admin') : 'Admin';
  // 3.3.1: one rule for every presence dot: the Admin heartbeat, or any Apoji app that checked in during the last 5 minutes
  // (user_presence, same window as the profile card's "online"). Before, someone using only the Windows app looked offline
  // on their picture and online on their card.
  const SEEN = new Map(), APP_LIVE = 5 * 60e3;
  const markSeen = (uid, at) => { const t = +new Date(at || 0); if (uid && t && t > (SEEN.get(uid) || 0)) SEEN.set(uid, t); };
  const appLive = uid => Date.now() - (SEEN.get(uid) || 0) < APP_LIVE;
  function presence(a) {
    if (!a) return 'offline';
    if (a.id && !a.last_seen && !a.status) a = (NX.A.admins || []).find(x => x.id === a.id) || a;   // a bare { id } gets the admin row
    const fresh = (a.last_seen && Date.now() - new Date(a.last_seen) < 150e3) || appLive(a.id || a.user_id);
    const st = a.id === NX.A.user?.id ? myStatus() : (a.status === 'idle' && a.back_at && new Date(a.back_at) < Date.now() ? 'auto' : a.status);
    if (a.id === NX.A.user?.id) return st === 'invisible' ? 'offline' : st === 'dnd' ? 'dnd' : st === 'idle' || NX.A.idle ? 'idle' : 'online';
    if (!fresh || st === 'invisible') return 'offline';
    return st === 'dnd' ? 'dnd' : st === 'idle' || a.idle ? 'idle' : 'online';
  }
  // 2.8: Idle you picked yourself ends at its "back at" time
  const myStatus = () => { const p = NX.A.prefs; return p.status === 'idle' && p.back_at && new Date(p.back_at) < Date.now() ? 'auto' : p.status; };
  const PRES = { online: 'Online', idle: 'Idle', dnd: 'Do not disturb', offline: 'Offline' };
  // 2.8: "Idle for 12 min" / "Idle until 3:00 PM" / "Last seen 2 h ago"
  function presText(a) {
    const pr = presence(a); if (!a) return PRES.offline;
    if (pr === 'idle') {
      const back = (a.id === NX.A.user?.id ? NX.A.prefs.back_at : a.back_at), since = (a.id === NX.A.user?.id ? NX.A.idleSince : a.idle_since);
      if ((a.id === NX.A.user?.id ? myStatus() : a.status) === 'idle' && back) return 'Idle until ' + new Date(back).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      if (since) { const m = Math.max(1, Math.round((Date.now() - new Date(since)) / 60e3)); return m < 60 ? `Idle for ${m} min` : `Idle for ${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim(); }
      return 'Idle';
    }
    if (pr === 'offline' && a.last_seen) return 'Last seen ' + when(a.last_seen);
    return PRES[pr];
  }
  // 2.9: one Apoji profile everywhere. Pictures and profile frames come from the Nexus account (apoji_profiles, nexus-v4.0.1.sql),
  // so anything that only has a user id still shows the right picture, and your frame from Nexus shows here too.
  const PROF = new Map(); let profQ = new Set(), profT = null;   // (window.NX doesn't exist yet here: it's made further down)
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function wantProfile(id) {
    if (!UUID.test(id) || PROF.has(id) || profQ.has(id)) return;
    profQ.add(id); clearTimeout(profT);
    profT = setTimeout(async () => {
      const ids = [...profQ].slice(0, 200); profQ = new Set();
      ids.forEach(x => PROF.set(x, PROF.get(x) || null));
      try {
        const { data, error } = await rawSb.rpc('apoji_profiles', { p_ids: ids });
        if (error) return;
        (data || []).forEach(p => { PROF.set(p.id, p); paintProfile(p); });
      } catch {}
    }, 250);
  }
  function frameKey(f) { return /^frame:[a-z0-9_-]+$/.test(f || '') ? f.slice(6) : ''; }
  function paintProfile(p) {
    const safe = /^https:\/\//.test(p.avatar_url || '') ? p.avatar_url.replace(/["'()\\]/g, '') : '', fk = frameKey(p.frame);
    document.querySelectorAll(`.av[data-uid="${p.id}"]`).forEach(el => {
      if (safe && !el.classList.contains('img')) { el.classList.add('img'); el.style.backgroundImage = `url('${safe}')`; }
      [...el.classList].filter(c => c.startsWith('nxp-f-')).forEach(c => el.classList.remove(c));
      if (fk) el.classList.add('nxp-f-' + fk, 'framed');
    });
  }
  function av(a, size = '', pres = null) {
    if (pres === null) pres = !!(a && (a.id || a.user_id) && NX.A.admins?.some(x => x.id === (a.id || a.user_id)));   // 2.8: every admin's picture shows if they're online, idle or away
    const id = a?.id || a?.user_id || a?.email || '?', P = PROF.get(id);
    if (P === undefined) wantProfile(id);
    const url = a?.avatar_url || P?.avatar_url, fk = frameKey(P?.frame);
    const safe = url && /^https:\/\//.test(url) ? url.replace(/["'()\\]/g, '') : '';
    const crown = (NX.A.tiers || {})[id] === 'owner' ? '<i class="av-crown" title="Owner">👑</i>' : '';   // 2.0.4: the Owner's picture wears a crown everywhere (chat too)
    // 3.3: frames people made themselves (Nexus "Make your own"): their colors, or their approved picture
    let mineCls = '', mineVars = '', mineImg = '';
    if (fk === 'mine' && window.NexusCosmetics?.cleanCustom) {
      const f = window.NexusCosmetics.cleanCustom(P?.custom).frame;
      if (f.style === 'image') { mineCls = ' nxp-fm-image'; if (window.NexusCosmetics.SAFE_MINE.test(P?.frame_img || '')) mineImg = `<img class="nxp-fimg" src="${esc(P.frame_img)}" alt="">`; }
      else { mineCls = ` nxp-fm-${f.style} nxp-ma-${f.anim}`; mineVars = `--ca:${f.a};--cb:${f.b};--cw:${f.width};--cg:${f.glow};--cd:${7 - f.speed * 2}s;`; }
    }
    return `<span class="av ${size} ${safe ? 'img' : ''} ${fk ? 'framed nxp-f-' + fk + mineCls : ''}" data-uid="${esc(id)}" style="--c:${colorOf(id)};${mineVars}${safe ? `background-image:url('${safe}')` : ''}" title="${esc(nameOf(a))}${pres && a ? ' · ' + esc(presText(adminById(a.id || a.user_id) || a)) : ''}">${esc(nameOf(a)[0]?.toUpperCase() || '?')}${mineImg}${crown}${pres ? `<i class="pr ${presence(adminById(a?.id || a?.user_id) || a)}"></i>` : ''}</span>`;
  }
  const adminById = id => NX.A.admins.find(a => a.id === id);
  // 3.3.1: after we learn someone was just active in an app, repaint their dots that are already on screen
  const repaintPresence = uid => document.querySelectorAll(`.av[data-uid="${CSS.escape(uid)}"] > i.pr`).forEach(i => { i.className = 'pr ' + presence(adminById(uid) || { id: uid }); });

  // ---------- toasts + notifications
  function toast(text, opts = {}) {
    if (typeof opts === 'boolean') opts = { bad: opts };
    const el = document.createElement('div'); el.className = 'toast' + (opts.bad ? ' bad' : '') + (opts.onClick ? ' click' : '');
    el.innerHTML = `${opts.who ? av(opts.who) : ''}<div>${opts.title ? `<b>${esc(opts.title)}</b>` : ''}<span>${esc(text)}</span></div>`;
    if (opts.onClick) el.onclick = () => { el.remove(); opts.onClick(); };
    $('toasts').appendChild(el);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
    setTimeout(() => el.remove(), opts.ms || (opts.title ? 6000 : 3000));
  }
  let audio = null;
  function chime() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(1320, t + .09);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.12, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .35);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .36);
    } catch {}
  }
  // kind: chat | requests | feedback | reports | tasks | audit | schedules | hub.  force: a mention (gets through muted rooms, not Do not disturb)
  function notify({ kind, title, body, who, tab, onClick, force = false, urgent = false, room, to }) {   // 2.8 urgent: on-call pages get through Do not disturb
    emit('notify', { kind, title, body, tab, room, to, force });   // the Mac hub forwards these to phones
    const p = NX.A.prefs, n = p.notify || {};
    if (!force && n[kind] === false) return;
    const dnd = p.status === 'dnd' && !urgent;
    const open = () => { window.focus(); if (onClick) onClick(); else if (tab) NX.go(tab); };
    if (!dnd) toast(body, { title, who, onClick: open });
    if (dnd) return;
    if (n.sound !== false) chime();
    if ((document.hidden || !document.hasFocus()) && 'Notification' in window && Notification.permission === 'granted') {
      window.apojiDesktop?.attention();
      try { const note = new Notification(title, { body: String(body).slice(0, 180), icon: who?.avatar_url || 'icons/icon-192.png', tag: kind + ':' + (tab || ''), renotify: true }); note.onclick = () => { note.close(); open(); }; } catch {}
    }
  }
  function updateTitle() {
    const c = NX.A.counts, total = (c.chat || 0) + (c.requests || 0) + (c.feedback || 0) + (c.reports || 0) + (c.access || 0);
    document.title = (total ? `(${total}) ` : '') + 'Apoji Admin';
    try { navigator.setAppBadge?.(total || undefined); if (!total) navigator.clearAppBadge?.(); } catch {}
    window.apojiDesktop?.badge(total);   // the Mac app's Dock badge
    document.querySelectorAll('[data-badge]').forEach(el => { const v = c[el.dataset.badge] || 0; el.textContent = v > 99 ? '99+' : v; el.hidden = !v; });
  }

  // ---------- layout
  const HUB_LABEL = window.apojiDesktop ? (IS_WIN ? 'This PC' : 'This Mac') : 'Desktop hub';
  const TABS = [
    ['', [['dashboard', '◎', 'Dashboard'], ['chat', '💬', 'Team chat', 'chat'], ['tasks', '✅', 'Tasks', 'tasks'], ['notes', '📓', 'Team notes'], ['files', '📁', 'Team Files']]],
    ['INBOX', [['access', '🔑', 'Access requests', 'access'], ['requests', '🧪', 'Beta requests', 'requests'], ['feedback', '📮', 'Feedback & bugs', 'feedback'], ['reports', '🚩', 'Reports', 'reports']]],
    ['PEOPLE & CONTENT', [['users', '👤', 'Users'], ['moderation', '🛡', 'Moderation'], ['profiles', '🖼', 'Profiles & frames'], ['perms', '🔐', 'Admin access', 'perms']]],
    ['APP CONTROL', [['flags', '⚑', 'Feature flags'], ['home', '⌂', 'Nexus at Home'], ['beta', 'β', 'Beta'], ['testing', '🧪', 'Testing'], ['prompts', '✍', 'Agent Settings'], ['news', '📰', 'News'], ['newscomments', '💬', 'News comments'], ['siteai', '✦', 'AI assistants'], ['crashes', '⚠', 'Crash reports'], ['announce', '📣', 'Announcements'], ['broadcast', '📡', 'Broadcasts'], ['maint', '🛠', 'Maintenance'], ['status', '🟢', 'Status page'], ['schedules', '⏰', 'Schedules']]],
    ['INSIGHTS', [['health', '🩺', 'Health', 'health'], ['releases', '🚀', 'Releases'], ['axiom', '🔺', 'Axiom (Apex)', 'cage'], ['training', '🧠', 'Training'], ['knowledge', '📚', 'Knowledge', 'knowledge'], ['freeapi', '📊', 'API usage'], ['replays', '👁', 'Session replays'], ['activity', '🔥', 'Admin activity'], ['audit', '📜', 'Audit log']]],
    ['MONEY', [['mexel', '🧾', 'Mexel']]],
    ['STAFF', [['shifts', '🗓', 'Shifts'], ['employees', '👥', 'Employees']]],
    ['', [['hub', '🖥', HUB_LABEL, 'hub'], ['terms', '⚖', 'Terms'], ['me', '⚙︎', 'My settings']]]
  ];
  const ALL_TABS = [...TABS.flatMap(g => g[1].map(t => t[0])), 'uploads'];   // 3.2: uploads is a tab of Profiles & frames
  function shell() {
    $('app').innerHTML = `<div class="wrap"><nav id="nav">${TABS.map(([h, items]) => `${h ? `<h6>${h}</h6>` : '<h6></h6>'}${items.map(([k, ic, l, b]) =>
      `<button data-tab="${k}" class="${NX.A.tab === k ? 'on' : ''}"><span class="ic">${ic}</span>${l}${b ? `<span class="n" data-badge="${b}" hidden></span>` : ''}</button>`).join('')}`).join('')}</nav><main id="main"></main></div>`;
    $('nav').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) NX.go(b.dataset.tab); };
    paintHeader(); updateTitle(); render();
  }
  function paintHeader() {
    const me = NX.A.me || { id: NX.A.user.id, email: NX.A.user.email };
 const waiting = outbox.get().length;
    $('hdr').innerHTML = `${isOffline() || waiting ? `<span class="offline-chip" title="${isOffline() ? "You're offline. Changes you make are kept and sent when you reconnect." : 'Sending changes you made offline…'}">${isOffline() ? 'OFFLINE' : 'SYNCING'}${waiting ? ' · ' + waiting : ''}</span>` : ''}<span class="live ${NX.A.live ? '' : 'off'}" id="liveDot" title="${NX.A.live ? 'Updates arrive instantly' : 'Checking for updates every few seconds'}">${NX.A.live ? '● <b>LIVE</b>' : '○ <b>POLLING</b>'}</span>
      <button class="hbtn search" id="hFind" title="Search and jump (${IS_WIN ? 'Ctrl+K' : '⌘K'})">⌕<span class="kb">${IS_WIN ? 'Ctrl K' : '⌘K'}</span></button>
      <button class="hbtn" id="hBell" title="Notifications">🔔<span class="n" data-badge="inbox" hidden></span></button>
      <button class="me-chip" id="hMe" title="My settings">${av(me, 'sm', true)}<span>${esc(nameOf(me))}<small>${esc(NX.levelLabel(NX.A.level, NX.A.user.id))} · ${esc(presText(me))}</small></span></button>`;
    $('hMe').onclick = () => NX.go('me');
    $('hFind').onclick = () => NX.palette?.();
    $('hBell').onclick = () => NX.go(NX.A.counts.access ? 'access' : NX.A.counts.requests ? 'requests' : NX.A.counts.feedback ? 'feedback' : NX.A.counts.reports ? 'reports' : NX.A.counts.chat ? 'chat' : NX.A.counts.health ? 'health' : 'dashboard');
    NX.A.counts.inbox = (NX.A.counts.access || 0) + (NX.A.counts.requests || 0) + (NX.A.counts.feedback || 0) + (NX.A.counts.reports || 0);
    updateTitle();
  }
  let renderSeq = 0;
  async function render() {
    const seq = ++renderSeq, tab = NX.A.tab;
    document.querySelectorAll('#nav [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    if (innerWidth <= 760) document.querySelector('#nav .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    closeOverlays();
    $('main').className = tab === 'chat' ? 'wide' : '';
    $('main').onclick = null; $('main').onchange = null; $('main').oninput = null;
    try { await (NX.pages[tab] || NX.pages.dashboard)(); }
    catch (e) { if (seq === renderSeq) $('main').innerHTML = `<h1>Something went wrong</h1><div class="card err">${esc(e.message)}</div>`; }
  }
  function go(tab, opts = {}) {
    if (tab === 'nexus') { store.set('room', 'nexus'); tab = 'chat'; }
    if (tab === 'cage') tab = 'axiom';                                     // 2.0: the cage is part of the Axiom page (1.9: Nexus chat lives in Team chat)
    if (!ALL_TABS.includes(tab)) tab = 'dashboard';
    NX.A.tab = tab; NX.A.arg = opts.arg ?? null;
    history.replaceState(null, '', '#' + tab + (opts.arg ? '/' + encodeURIComponent(opts.arg) : ''));
    render();
  }
  const main = (html, opts = {}) => { $('main').innerHTML = html; if (opts.cards !== false) labelTables(); };
  // On phones tables become cards: each cell shows its column name.
  function labelTables() {
    $('main').querySelectorAll('table.cards').forEach(t => {
      const hs = [...t.querySelectorAll('tr:first-child th')].map(h => h.textContent.trim()); if (!hs.length) return;
      t.querySelectorAll('tr').forEach(r => [...r.children].forEach((c, i) => { if (c.tagName === 'TD' && hs[i] && !c.hasAttribute('colspan')) c.dataset.l = hs[i]; }));
    });
  }
  function closeOverlays() { document.querySelectorAll('.scrim,.drawer,.modal,.rpick,.mentions,.emojis,.lightbox,.drawer-done').forEach(e => e.remove()); }
  addEventListener('popstate', () => { if (document.querySelector('.drawer,.modal')) document.querySelectorAll('.scrim,.drawer,.modal,.drawer-done').forEach(e => e.remove()); });
  function overlay(kind, html) {
    closeOverlays();
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    const el = document.createElement('div'); el.className = kind; el.innerHTML = `<button class="btn sm x" data-x aria-label="Close">✕</button>${html}`;
    // 2.7: on phones a drawer covers the whole screen, so it also gets a Close bar at the bottom, a swipe to the right
    // closes it, and the phone's back gesture / browser Back closes it instead of leaving the page
    const done = kind === 'drawer' ? Object.assign(document.createElement('button'), { className: 'btn drawer-done', textContent: 'Close' }) : null;
    let closed = false;
    const close = () => { if (closed) return; closed = true; scrim.remove(); el.remove(); done?.remove(); if (history.state?.nxOverlay) history.back(); };
    scrim.onclick = close; el.addEventListener('click', e => { if (e.target.closest('[data-x],[data-close]')) close(); });
    if (done) { done.onclick = close; let x0 = null, y0 = 0; el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = Math.abs(e.changedTouches[0].clientY - y0); x0 = null; if (dx > 90 && dy < 60) close(); }, { passive: true }); }
    document.body.append(scrim, el, ...(done ? [done] : []));
    if (innerWidth <= 760) try { history.pushState({ nxOverlay: 1 }, '', location.href); } catch {}
    el._close = close;
    return { el, close };
  }
  const drawer = html => overlay('drawer', html), modal = html => overlay('modal', html);
  // 1.7: a text prompt that works in the Mac app too (Electron has no window.prompt). Resolves with the text or null.
  const ask = (title, { value = '', placeholder = '', ok = 'OK', danger = false, note = '' } = {}) => new Promise(res => {
    const { el, close } = modal(`<h3>${esc(title)}</h3>${note ? `<p class="muted" style="margin-top:0">${esc(note)}</p>` : ''}<input class="field" id="askIn" style="width:100%" value="${esc(value)}" placeholder="${esc(placeholder)}">
      <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button></div>`);
    let done = false; const fin = v => { if (done) return; done = true; close(); res(v); };
    const i = el.querySelector('#askIn'); setTimeout(() => i.focus(), 30);
    i.onkeydown = e => { if (e.key === 'Enter') fin(i.value); if (e.key === 'Escape') fin(null); };
    el.onclick = e => { if (e.target.closest('[data-ok]')) fin(i.value); else if (e.target.closest('[data-no]')) fin(null); };
    new MutationObserver((_, o) => { if (!el.isConnected) { o.disconnect(); fin(null); } }).observe(document.body, { childList: true });
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeOverlays(); });
  // Links like #feedback/12 (and the browser's back button) switch pages
  addEventListener('hashchange', () => { if (!NX.A.user) return; const [t, a] = location.hash.slice(1).split('/'); const arg = a ? decodeURIComponent(a) : null; if (t !== NX.A.tab || arg !== NX.A.arg) { NX.A.tab = ALL_TABS.includes(t) ? t : 'dashboard'; NX.A.arg = arg; render(); } });

  // ---------- live updates: one realtime channel for everything, polling fallback
  const listeners = {};
  const on = (table, fn) => { (listeners[table] = listeners[table] || []).push(fn); return () => { listeners[table] = listeners[table].filter(f => f !== fn); }; };
  const emit = (table, payload) => (listeners[table] || []).slice().forEach(fn => { try { fn(payload); } catch (e) { console.error(e); } });
  const LIVE_TABLES = ['admin_messages', 'admin_reads', 'admin_prefs', 'admin_groups', 'admin_group_members', 'beta_requests', 'feedback_reports', 'feedback_replies', 'content_reports', 'maintenance_config', 'admin_tasks',
    'broadcasts', 'admin_schedules', 'admin_hub', 'admin_team_notes', 'moderation_log', 'status_incidents', 'access_requests', 'admin_oncall', 'staff_shift_swaps'];
  function realtime() {
    let ch = sb.channel('admin-live');
    for (const t of LIVE_TABLES) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, p => emit(t, p));
    ch.subscribe(st => {
      const live = st === 'SUBSCRIBED';
      if (live !== NX.A.live) { NX.A.live = live; const d = $('liveDot'); if (d) { d.className = 'live' + (live ? '' : ' off'); d.innerHTML = live ? '● <b>LIVE</b>' : '○ <b>POLLING</b>'; } }
      if (live) refreshCounts();
    });
    setInterval(() => { if (!NX.A.live) { refreshCounts(); emit('poll', {}); } }, 8000);
  }
  async function count(table, filter) {
    let q = sb.from(table).select('*', { count: 'exact', head: true });
    for (const [k, v] of Object.entries(filter)) q = Array.isArray(v) ? q.in(k, v) : q.eq(k, v);
    const { count: n } = await q; return n || 0;
  }
  async function refreshCounts() {
    const [requests, feedback, reports, access] = await Promise.all([
      count('beta_requests', { status: 'pending' }).catch(() => 0), count('feedback_reports', { status: 'new' }).catch(() => 0), count('content_reports', { status: 'open' }).catch(() => 0),
      NX.A.manage ? count('access_requests', { status: 'pending' }).catch(() => 0) : 0]);
    const perms = NX.A.perms?.approve ? await count('admin_perm_requests', { status: 'pending' }).catch(() => 0) : 0;
    Object.assign(NX.A.counts, { requests, feedback, reports, access, perms }); paintHeader();
  }
  // New things arriving → notifications
  function watchInbox() {
    on('beta_requests', p => { if (p.eventType === 'INSERT') notify({ kind: 'requests', title: '🧪 New beta request', body: `${p.new.username || p.new.email || 'Someone'}: ${p.new.why || p.new.uses || 'wants to be a beta tester'}`, tab: 'requests' }); refreshCounts(); });
    on('feedback_reports', p => {
      if (p.eventType === 'INSERT') notify({ kind: 'feedback', title: p.new.kind === 'bug' ? '🐞 New bug report' : '📮 New feedback', body: `${p.new.title} · ${p.new.username || p.new.email || ''}`, onClick: () => go('feedback', { arg: p.new.id }) });
      refreshCounts();
    });
    on('feedback_replies', p => { if (p.eventType === 'INSERT' && !p.new.is_staff) notify({ kind: 'feedback', title: '📮 They replied', body: p.new.body, onClick: () => go('feedback', { arg: p.new.report_id }) }); });
    on('access_requests', p => { if (p.eventType === 'INSERT' && NX.A.manage) notify({ kind: 'requests', title: '🔑 New access request', body: `Someone asked for ${p.new.kind === 'feature' ? 'the ' + p.new.target + ' feature' : p.new.kind === 'axiom' ? 'Axiom' : p.new.kind === 'beta' ? 'beta' : p.new.target || 'access'}${p.new.note ? ': ' + p.new.note : ''}`, tab: 'access' }); refreshCounts(); });
    on('content_reports', p => { if (p.eventType === 'INSERT') notify({ kind: 'reports', title: '🚩 New content report', body: `${p.new.kind} · ${p.new.reason}${p.new.target_label ? ' · ' + p.new.target_label : ''}`, tab: 'reports' }); refreshCounts(); });
    // Audit alerts: another admin changed roles, banned someone, removed content…
    on('moderation_log', p => {
      const r = p.new; if (p.eventType !== 'INSERT' || !r || r.performed_by === NX.A.user.id) return;
      const by = adminById(r.performed_by);
      notify({ kind: 'audit', title: '📜 ' + String(r.action || 'Admin action').replace(/_/g, ' '), body: `${by ? nameOf(by) : 'An admin'}${r.target_email ? ' → ' + r.target_email : ''}`, who: by, tab: 'audit' });
    });
    on('admin_prefs', p => {
      const r = p.new; if (!r?.user_id) return;
      const a = adminById(r.user_id); if (a) Object.assign(a, { status: r.status, status_text: r.status_text, idle: r.idle, last_seen: r.last_seen, read_receipts: r.read_receipts, idle_since: r.idle_since, back_at: r.back_at });
      emit('presence', a);
    });
  }

  // ---------- presence: a heartbeat while the portal is open; idle after 5 min without input or with the tab hidden
  let lastInput = Date.now(), hiddenAt = 0;
  ['pointerdown', 'keydown', 'scroll', 'pointermove'].forEach(ev => addEventListener(ev, () => { const was = NX.A.idle; lastInput = Date.now(); if (was && !document.hidden) { NX.A.idle = false; beat(); } }, { passive: true }));
  document.addEventListener('visibilitychange', () => { hiddenAt = document.hidden ? Date.now() : 0; if (!document.hidden) { lastInput = Date.now(); if (NX.A.idle) { NX.A.idle = false; beat(); } emit('visible', {}); } });
  async function beat() {
    if (!NX.A.user) return;
    // 2.8: your own idle timer (My settings), 0 = never idle by itself
    const after = Number.isFinite(+NX.A.prefs.idle_after) ? +NX.A.prefs.idle_after : 5;
    const idle = after > 0 && (Date.now() - lastInput > after * 60e3 || (hiddenAt && Date.now() - hiddenAt > after * 60e3));
    const was = NX.A.idle; NX.A.idle = !!idle;
    if (NX.A.idle && !was) NX.A.idleSince = new Date(Math.min(Date.now(), lastInput + after * 60e3)).toISOString(); else if (!NX.A.idle) NX.A.idleSince = null;
    let expired = false; if (NX.A.prefs.status === 'idle' && NX.A.prefs.back_at && new Date(NX.A.prefs.back_at) < Date.now()) { NX.A.prefs.status = 'auto'; NX.A.prefs.back_at = null; expired = true; }
    const now = new Date().toISOString();
    const row = { user_id: NX.A.user.id, last_seen: now, idle: NX.A.idle, updated_at: now, ...(expired ? { status: 'auto', back_at: null } : {}) };
    if (was !== NX.A.idle) row.idle_since = NX.A.idleSince;
    let { error } = await sb.from('admin_prefs').upsert(row, { onConflict: 'user_id' });
    if (error && /idle_since/.test(error.message)) { delete row.idle_since; ({ error } = await sb.from('admin_prefs').upsert(row, { onConflict: 'user_id' })); }   // before apoji-admin-2.8.sql
    if (!error) { const me = adminById(NX.A.user.id); if (me) Object.assign(me, { last_seen: now, idle: NX.A.idle, idle_since: NX.A.idleSince }); }
    paintHeader(); emit('presence', null);
  }
  // Going offline when the page closes (keepalive so it still sends)
  addEventListener('pagehide', () => {
    const tok = NX.A.session?.access_token; if (!tok || !NX.A.user) return;
    fetch(`${SB_URL}/rest/v1/admin_prefs?user_id=eq.${NX.A.user.id}`, { method: 'PATCH', keepalive: true, headers: { apikey: SB_KEY, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ last_seen: new Date(Date.now() - 3600e3).toISOString() }) }).catch(() => {});
  });
  async function savePrefs(patch) {
    Object.assign(NX.A.prefs, patch);
    const { error } = await sb.from('admin_prefs').upsert({ user_id: NX.A.user.id, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) toast(/status_check|idle_after|back_at|idle_since/.test(error.message) ? 'Run supabase/apoji-admin-2.8.sql (this repo) to use Idle and the idle timer.' : needSql(error.message) ? 'Run supabase/nexus-v2.2.sql to save settings.' : error.message, true);
    const me = adminById(NX.A.user.id); if (me) Object.assign(me, patch);
    paintHeader(); emit('presence', null);
    return !error;
  }

  // ---------- sign in + gate
  function signIn(msg = '') {
    $('hdr').innerHTML = '';
    $('app').innerHTML = `<div class="login"><form class="card" id="f"><h3>Admin sign in</h3><p class="muted" style="margin:0">Use your Nexus account. This portal only works for admins.</p>
      <input class="field" id="em" type="email" placeholder="Email" autocomplete="username" required><input class="field" id="pw" type="password" placeholder="Password" autocomplete="current-password" required>
      <button class="btn primary">Sign in</button><div class="err" id="er">${esc(msg)}</div></form></div>`;
    $('f').onsubmit = async e => { e.preventDefault(); $('er').textContent = ''; const { error } = await sb.auth.signInWithPassword({ email: $('em').value.trim(), password: $('pw').value }); if (error) $('er').textContent = error.message; else start(); };
  }
  async function loadAdmins() {
    try { const r = await rpc('admin_list_admins'); NX.A.admins = r.admins || []; }
    catch { NX.A.admins = [{ id: NX.A.user.id, email: NX.A.user.email, level: NX.A.level }]; }
    NX.A.me = adminById(NX.A.user.id) || { id: NX.A.user.id, email: NX.A.user.email };
    // 1.7 high-admin tiers: Viewer · Editor · Owner
    try { const { data } = await sb.rpc('admin_tiers'); NX.A.tiers = data || {}; } catch { NX.A.tiers = {}; }
    NX.A.tier = NX.A.level === 'high-admin' ? NX.A.tiers[NX.A.user.id] || 'editor' : '';
    NX.A.owner = NX.A.tier === 'owner'; NX.A.viewer = NX.A.tier === 'viewer';
    // 1.8: Axiom managers (picked by the Owner) change Axiom and review access requests
    try { const { data } = await sb.rpc('apex_can_manage'); NX.A.manage = data === true; } catch { NX.A.manage = NX.A.owner; }
    await window.NX.loadPerms?.();      // 2.3: extra access given through Admin access requests
    setTimeout(() => window.NX.termsCheck?.(), 1500);   // 2.5: admins accept the Terms once per version
  }
  // The tag next to someone's name: 👑 OWNER, HIGH-ADMIN · VIEWER, ADMIN, MOD
  const levelLabel = (level, id) => { const t = level === 'high-admin' ? (window.NX?.A.tiers || {})[id] : ''; return t === 'owner' ? '👑 OWNER' : !level ? '' : level.toUpperCase() + (t === 'viewer' ? ' · VIEWER' : ''); };
  const levelPill = (level, id) => { const l = levelLabel(level, id); return !l ? '' : l.startsWith('👑') ? `<span class="pill owner-pill">${l}</span>` : `<span class="pill p-approved">${esc(l)}</span>`; };
  async function start() {
    const { data } = await sb.auth.getSession();
    NX.A.session = data.session; NX.A.user = data.session?.user || null;
    if (!NX.A.user) return signIn();
    const { data: level } = await sb.rpc('get_my_admin_level');
    if (!level) { await sb.auth.signOut(); return signIn("That account isn't an admin."); }
    NX.A.level = level;
    sb.auth.onAuthStateChange((_ev, s) => { NX.A.session = s; if (!s) location.reload(); });
    const [{ data: prof }, { data: prefs }] = await Promise.all([
      sb.from('profiles').select('username,nickname,avatar_url,theme').eq('id', NX.A.user.id).maybeSingle(),
      sb.from('admin_prefs').select('*').eq('user_id', NX.A.user.id).maybeSingle()]);
    NX.A.profile = prof || {}; if (prof?.theme) applyTheme(prof.theme);
    if (prefs) NX.A.prefs = { ...NX.A.prefs, ...prefs, notify: { ...NX.A.prefs.notify, ...(prefs.notify || {}) } };
    await loadAdmins();
    let [tab, arg] = location.hash.slice(1).split('/');
    if (tab === 'nexus') { store.set('room', 'nexus'); tab = 'chat'; }
    if (tab === 'cage') tab = 'axiom';                                     // 2.0: the cage is part of the Axiom page
    NX.A.tab = ALL_TABS.includes(tab) ? tab : 'dashboard'; NX.A.arg = arg ? decodeURIComponent(arg) : null;
    shell();
    watchInbox(); realtime(); refreshCounts();
    await NXCrypto.load().catch(() => false);
    NX.chat.init().catch(e => console.warn('chat', e));
    beat(); setInterval(beat, 45e3);
    setInterval(() => emit('presence', null), 30e3);
    sb.rpc('log_activity', { p_source: 'portal', p_version: 'portal' }).then(() => {}, () => {});
    // Mac app: a new version on GitHub Releases
    window.apojiDesktop?.onUpdate(u => u.ready ? toast(`Apoji Admin ${u.latest} is ready. Click to restart and update (or it updates next time you quit).`, { title: '⬆ Update ready', ms: 30000, onClick: () => window.apojiDesktop.installUpdate?.() })
      : u.downloading ? toast(`Downloading Apoji Admin ${u.latest}… You'll be asked to restart when it's ready.`, { title: '⬆ Updating' })
      : u.latest ? toast(`Apoji Admin ${u.latest} is out. Click to download.`, { title: '⬆ Update available', ms: 15000, onClick: () => window.open(u.url, '_blank') }) : toast(`You're on the latest version (${u.current}).`));
  }

  const NX = window.NX = { setThemeMode, themeMode, profiles: PROF, refreshProfile: id => { PROF.delete(id); wantProfile(id); },
    sb, $, esc, when, flushOutbox, ago, store, rpc, needSql, toast, notify, av, nameOf, colorOf, presence, presText, markSeen, appLive, repaintPresence, myStatus, PRES, adminById, applyTheme,
    main, labelTables, drawer, modal, ask, levelLabel, levelPill, closeOverlays, go, shell, paintHeader, updateTitle, on, emit, refreshCounts, savePrefs, loadAdmins, chime, start, SB_URL,
    pages: {}, WIN: IS_WIN, pc, VERSION: '3.9.0', lookNow, setLook, adminThemeName,
    A: { user: null, session: null, level: '', tab: 'dashboard', arg: null, admins: [], me: null, profile: {}, live: false, idle: false,
      counts: { chat: 0, requests: 0, feedback: 0, reports: 0, inbox: 0, tasks: 0, access: 0 },
      manage: false,
      prefs: { read_receipts: true, status: 'auto', status_text: '', muted_rooms: [], notify: { chat: true, requests: true, feedback: true, reports: true, tasks: true, audit: true, schedules: true, sound: true } } }
  };
})();
