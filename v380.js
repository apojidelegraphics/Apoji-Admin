// Apoji Admin 3.8.0 (with Nexus '28 4.7.0; needs nexus-v4.7.0.sql):
//   • ⚠ Crash reports: what broke in Nexus and Apoji Admin, grouped (repeats bump a count), newest first. Mark them
//     seen, fixed (in which version) or ignored; fixed ones come back if they happen again.
//   • 💬 News comments: comments on Apoji News, reported ones first. Hide, bring back or delete; readers' reasons shown.
//   • ✉ Email followers (News → an article): sends it to the readers who follow its topic and asked for emails, with the
//     same EmailJS setup as the changelog email.
//   • Apoji Admin sends its own errors to Crash reports too (scrubbed; no messages, names or keys).
(function () {
  const { sb, $, esc, ago, toast } = NX;
  const A = NX.A, P = NX.pages;
  const SITE = 'https://apojidelegraphics.github.io/Nexus-28';
  const sqlHint = m => /admin_crash|admin_news_|crash_reports|news_comments|42883|42P01|PGRST20/.test(m || '') ? 'Run nexus-v4.7.0.sql (Nexus repo) in the Nexus Supabase project first.' : m;

  // =========================================================== ⚠ Crash reports
  const C = { f: 'open', list: null, open: null };
  const APPS = { nexus: "Nexus '28", admin: 'Apoji Admin', n28c: 'N28C', test_run: 'Test Run', news: 'Apoji News', aargon3: 'aARgon3' };
  const KIND = { crash: 'Crash', renderer: 'Window stopped', unhandled: 'Unhandled', error: 'Error', hang: 'Hang' };
  async function crashes() {
    const { data, error } = await sb.rpc('admin_crash_reports', { p_status: C.f });
    if (A.tab !== 'crashes') return;
    if (error) return NX.main(`<h1>⚠ Crash reports</h1><div class="banner">${esc(sqlHint(error.message))}</div>`, { cards: false });
    C.list = data || [];
    const total = C.list.reduce((n, c) => n + (+c.count || 0), 0), people = C.list.reduce((n, c) => n + (+c.people || 0), 0);
    NX.main(`<h1>⚠ Crash reports</h1><p>When something breaks in Nexus or Apoji Admin, the app sends what went wrong: the error, where, the version and the computer type. Never chats, keys or names. The same bug on the same version is one row with a count.</p>
      <div class="hm-tiles"><div class="hm-tile"><b>${C.list.length}</b><span>${C.f === 'open' ? 'open' : C.f} kinds of error</span></div><div class="hm-tile"><b>${total.toLocaleString()}</b><span>times in all</span></div><div class="hm-tile"><b>${people}</b><span>signed-in people hit them</span></div></div>
      <div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><span class="nw-chips">${[['open', 'Open'], ['fixed', 'Fixed'], ['ignored', 'Ignored'], ['all', 'All']].map(([k, l]) => `<button class="btn sm ${C.f === k ? 'primary' : 'ghost'}" data-cf="${k}">${l}</button>`).join('')}</span><span class="sp" style="flex:1"></span><button class="btn ghost sm" id="crClear" title="Remove fixed and ignored reports older than 30 days">Clean up old ones</button></div>
        <div class="cr-list">${C.list.map(c => `<div class="cr-row ${C.open === c.id ? 'open' : ''}" data-cr="${c.id}">
          <div class="cr-top" role="button" tabindex="0"><span class="pill ${c.status === 'new' ? 'p-declined' : c.status === 'fixed' ? 'p-approved' : 'p-pending'}">${esc(c.status.toUpperCase())}</span>
            <b class="cr-msg">${esc(c.message)}</b><span class="sp"></span><span class="cr-n" title="times">×${(+c.count).toLocaleString()}</span></div>
          <small class="muted">${esc(APPS[c.app] || c.app)} ${esc(c.version)} · ${esc(c.platform)} · ${esc(KIND[c.kind] || c.kind)}${c.where_ ? ' · in ' + esc(c.where_) : ''} · last ${esc(ago(c.last_at))}, first ${esc(ago(c.first_at))}${c.fixed_in ? ' · fixed in ' + esc(c.fixed_in) : ''}</small>
          ${C.open === c.id ? `<pre class="cr-stack">${esc(c.stack || '(no stack)')}</pre>
            <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn sm" data-cs="seen">Seen</button><button class="btn sm primary" data-cs="fixed">Fixed in…</button><button class="btn sm ghost" data-cs="ignored">Ignore</button>${c.status !== 'new' ? '<button class="btn sm ghost" data-cs="new">Reopen</button>' : ''}
              <input class="field" data-note placeholder="A note for the team" value="${esc(c.note || '')}" style="flex:1;min-width:160px"><button class="btn sm ghost" data-cnote>Save note</button></div>` : ''}
        </div>`).join('') || `<p class="muted" style="padding:14px 4px">${C.f === 'open' ? 'Nothing open. 🎉' : 'Nothing here.'}</p>`}</div></div>`, { cards: false });
    $('main').onclick = async e => {
      const f = e.target.closest('[data-cf]'); if (f) { C.f = f.dataset.cf; C.open = null; return crashes(); }
      if (e.target.id === 'crClear') { if (!confirm('Remove fixed and ignored reports older than 30 days?')) return; const { data: r, error: er } = await sb.rpc('admin_crash_clear', { p_days: 30 }); if (er) return toast(sqlHint(er.message), true); toast(`Removed ${r?.removed || 0}`); return crashes(); }
      const row = e.target.closest('[data-cr]'); if (!row) return; const id = +row.dataset.cr, c = C.list.find(x => x.id === id);
      const s = e.target.closest('[data-cs]');
      if (s) { let fixed = null; if (s.dataset.cs === 'fixed') { fixed = await NX.ask('Fixed in which version?', { value: c.fixed_in || '', placeholder: 'e.g. 4.7.1', ok: 'Mark fixed' }); if (fixed === null || fixed === undefined) return; }
        const { error: er } = await sb.rpc('admin_crash_set', { p_id: id, p_status: s.dataset.cs, p_fixed_in: fixed || null, p_note: null }); if (er) return toast(sqlHint(er.message), true); toast('Saved'); return crashes(); }
      if (e.target.closest('[data-cnote]')) { const { error: er } = await sb.rpc('admin_crash_set', { p_id: id, p_status: c.status, p_fixed_in: null, p_note: row.querySelector('[data-note]').value.slice(0, 500) }); return toast(er ? sqlHint(er.message) : 'Note saved', !!er); }
      if (e.target.closest('.cr-top')) { C.open = C.open === id ? null : id; return crashes(); }
    };
    $('main').onkeydown = e => { if (e.key === 'Enter' && e.target.closest('.cr-top')) e.target.click(); };
  }
  P.crashes = async () => { NX.main('<h1>⚠ Crash reports</h1><div style="padding:20px"><span class="spinner"></span></div>', { cards: false }); crashes(); };

  // =========================================================== 💬 News comments
  const M = { f: 'reported', list: null, stats: null };
  async function comments() {
    const [{ data, error }, { data: st }] = await Promise.all([sb.rpc('admin_news_comments', { p_filter: M.f }), sb.rpc('admin_news_stats')]);
    if (A.tab !== 'newscomments') return;
    if (error) return NX.main(`<h1>💬 News comments</h1><div class="banner">${esc(sqlHint(error.message))}</div>`, { cards: false });
    M.list = data || []; M.stats = st || {};
    const link = c => c.key.startsWith('a:') ? `${SITE}/news/#/a/${encodeURIComponent(c.key.slice(2))}` : `${SITE}/news/#/update/${encodeURIComponent(c.key.slice(2))}`;
    NX.main(`<h1>💬 News comments</h1><p>Comments on <a href="${SITE}/news/" target="_blank" rel="noopener">Apoji News</a>, written with people's Nexus accounts. Reported ones come first. Hiding takes a comment off the site right away; people who are suspended or banned can't comment or react.</p>
      <div class="hm-tiles"><div class="hm-tile"><b>${M.stats.readers || 0}</b><span>signed-in readers</span></div><div class="hm-tile"><b>${M.stats.comments || 0}</b><span>comments</span></div><div class="hm-tile"><b>${M.stats.reported || 0}</b><span>reported</span></div><div class="hm-tile"><b>${M.stats.reactions || 0}</b><span>reactions</span></div><div class="hm-tile"><b>${M.stats.emails || 0}</b><span>want emails</span></div></div>
      <div class="card"><span class="nw-chips">${[['reported', 'Reported'], ['visible', 'Visible'], ['hidden', 'Hidden'], ['all', 'All']].map(([k, l]) => `<button class="btn sm ${M.f === k ? 'primary' : 'ghost'}" data-mf="${k}">${l}</button>`).join('')}</span>
        <div class="cm-admin">${M.list.map(c => `<div class="cm-arow" data-cm="${c.id}"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:baseline"><b>@${esc(c.username || '?')}</b><small class="muted">on <a href="${link(c)}" target="_blank" rel="noopener">${esc(c.title)}</a> · ${esc(ago(c.at))}${c.edited ? ' · edited' : ''}${c.parent ? ' · a reply' : ''}</small><span class="sp" style="flex:1"></span>${c.reports ? `<span class="pill p-declined">⚑ ${c.reports} report${c.reports === 1 ? '' : 's'}</span>` : ''}<span class="pill ${c.status === 'visible' ? 'p-approved' : 'p-pending'}">${esc(c.status.toUpperCase())}</span></div>
          <p class="cm-abody">${esc(c.body)}</p>${(c.reasons || []).length ? `<small class="muted">Reasons: ${c.reasons.map(r => '“' + esc(r) + '”').join(', ')}</small>` : ''}
          <div class="row" style="gap:6px;margin-top:6px">${c.status !== 'visible' ? '<button class="btn sm" data-ms="visible">Show it</button>' : `<button class="btn sm" data-ms="visible">${c.reports ? 'It\'s fine (clear reports)' : 'Keep'}</button><button class="btn sm ghost" data-ms="hidden">Hide</button>`}${c.status !== 'deleted' ? '<button class="btn sm ghost danger" data-ms="deleted">Delete</button>' : ''}<button class="btn sm ghost" data-mu="${esc(c.user_id)}">Open @${esc(c.username || 'user')}</button></div></div>`).join('') || `<p class="muted" style="padding:14px 4px">${M.f === 'reported' ? 'No reported comments. 🎉' : 'Nothing here.'}</p>`}</div></div>`, { cards: false });
    $('main').onclick = async e => {
      const f = e.target.closest('[data-mf]'); if (f) { M.f = f.dataset.mf; return comments(); }
      const u = e.target.closest('[data-mu]'); if (u) return NX.go('users', { arg: u.dataset.mu });
      const s = e.target.closest('[data-ms]'); if (!s) return; const id = +e.target.closest('[data-cm]').dataset.cm;
      if (s.dataset.ms === 'deleted' && !confirm('Delete this comment? Readers see "This comment was removed."')) return;
      const { error: er } = await sb.rpc('admin_news_comment_set', { p_id: id, p_status: s.dataset.ms }); if (er) return toast(sqlHint(er.message), true);
      toast(s.dataset.ms === 'visible' ? 'Kept' : s.dataset.ms === 'hidden' ? 'Hidden' : 'Deleted'); comments();
    };
  }
  P.newscomments = async () => { NX.main('<h1>💬 News comments</h1><div style="padding:20px"><span class="spinner"></span></div>', { cards: false }); comments(); };

  // =========================================================== ✉ Email followers (from the News editor)
  const EJS = 'https://api.emailjs.com/api/v1.0/email/send';
  NX.newsEmail = async a => {
    if (!a?.id) return;
    const topic = a.category || 'News';
    const [{ data: cfg }, { data: rec, error }] = await Promise.all([sb.from('admin_settings').select('value').eq('key', 'emailjs').maybeSingle(), sb.rpc('admin_news_followers', { p_topic: topic })]);
    if (error) return toast(sqlHint(error.message), true);
    const c = cfg?.value || {}, list = rec || [];
    if (!c.service_id || !c.template_id || !c.public_key) return toast('Set up EmailJS first: Releases → ✉ Email the changelog → EmailJS settings.', true);
    if (!list.length) return toast(`Nobody who follows "${topic}" asked for emails yet.`);
    if (!confirm(`Email "${a.title}" to ${list.length} reader${list.length === 1 ? '' : 's'} who follow ${topic} and asked for emails?\n\nIt uses your changelog email template (EmailJS counts each one).`)) return;
    const url = `${SITE}/news/#/a/${encodeURIComponent(a.slug)}`;
    const rel = { version: 'Apoji News', title: a.title, date: String(a.publish_at || new Date().toISOString()).slice(0, 10), highlights: [a.summary || 'A new post on Apoji News.'] };
    let sent = 0, failed = 0, last = '';
    for (const who of list) {
      const p = { ...NX.mailParams(rel, { email: who.email, name: who.name, token: '' }), release_url: url, whats_new_url: url, unsubscribe_url: `${SITE}/news/#/account` };
      try {
        const r = await fetch(EJS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ service_id: c.service_id, template_id: c.template_id, user_id: c.public_key, ...(c.private_key ? { accessToken: c.private_key } : {}), template_params: p }) });
        if (!r.ok) throw new Error((await r.text()).slice(0, 120) || 'EmailJS ' + r.status); sent++;
      } catch (e) { failed++; last = e.message; if (/limit|quota|429/i.test(last)) break; }
      await new Promise(res => setTimeout(res, 1100));   // EmailJS allows about one a second
    }
    toast(failed ? `Sent ${sent}, ${failed} failed: ${last}` : `✓ Emailed ${sent} reader${sent === 1 ? '' : 's'}`, !!failed);
  };

  // =========================================================== Apoji Admin's own errors → Crash reports
  const scrub = (s, max) => String(s ?? '').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '<email>').replace(/\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g, '<token>')
    .replace(/\b(sk|sb|ghp|xox[abp])[-_][\w-]{8,}/g, '<key>').replace(/(\/Users\/|\/home\/|C:\\\\Users\\\\)[^/\\\s'"]+/gi, '$1~').replace(/\b[0-9a-f]{32,}\b/gi, '<hex>').slice(0, max);
  const sentFp = new Set(); let sentN = 0;
  async function report(kind, message, stack, where) {
    try {
      const msg = scrub(message, 500).trim(); if (!msg || sentN >= 20 || /ResizeObserver|AbortError|Failed to fetch|NetworkError|Load failed/i.test(msg)) return;
      const top = String(stack || '').split('\n').slice(0, 4).join('|').replace(/:\d+:\d+/g, '').replace(/\d+/g, '#');
      const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode([kind, where, msg.replace(/\d+/g, '#'), top].join('§')));
      const fp = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
      if (sentFp.has(fp)) return; sentFp.add(fp); sentN++;
      await sb.rpc('crash_report', { p_app: 'admin', p_version: NX.VERSION || '', p_platform: (window.apojiDesktop ? 'app-' : 'web-') + (NX.WIN ? 'windows' : /Mac/.test(navigator.platform) ? 'mac' : 'other'), p_kind: kind, p_message: msg, p_stack: scrub(stack, 4000), p_where: scrub(where || A.tab || '', 120), p_fingerprint: fp });
    } catch { /* never let reporting break the page */ }
  }
  if (!/localhost|127\.0\.0\.1|^file:/.test(location.href) || window.apojiDesktop) {
    window.addEventListener('error', e => { if (e.error || e.message) report('error', e.message || String(e.error), e.error?.stack || `at ${String(e.filename || '').split('/').pop()}:${e.lineno || 0}`, A.tab); });
    window.addEventListener('unhandledrejection', e => { const r = e.reason; report('unhandled', r?.message || String(r), r?.stack || '', A.tab); });
  }
  NX.reportError = (e, where) => report('error', e?.message || String(e), e?.stack || '', where);
})();
