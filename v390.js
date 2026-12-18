// Apoji Admin 3.9.0 (with Nexus '28 4.9.x):
//   • The Observatory look (admin-observatory.css), on by default: My settings → Look switches to Classic HUD. Admin's own
//     theme is "Admin Observatory" (purple with gold) or "Admin Purple" (Classic HUD).
//   • 📚 Knowledge (INSIGHTS): the Teach Nexus queue (approve, edit and approve, reject with a reason, merge into a lesson),
//     the lessons (search, edit, which agents use it, retire, times used), "Import Nexus docs" (the guide becomes lessons)
//     and counts. It talks to the Nexus Convex deployment with your sign-in (Convex checks is_admin()). Personal knowledge
//     items are never shown: Convex has no admin function that returns them.
//   • Mission control: the top of the Dashboard is a sky with your queues as planets around the people using Nexus now.
//   • Apoji Group names (Apoji Admin by Apoji Delegraphics, models by Apoji Minds, accounts on Apoji Cloud).
(function () {
  const { sb, $, esc, ago, toast } = NX;
  const A = NX.A, P = NX.pages;
  const SITE = 'https://apojidelegraphics.github.io/Nexus-28';
  const CONVEX_DEFAULT = 'https://prestigious-avocet-75.convex.cloud';   // the Nexus production deployment (same as src/kbclient.js)

  // =========================================================== Look (My settings)
  const _me = P.me;
  P.me = async (...a) => {
    await _me(...a);
    if (A.tab !== 'me') return;
    const col = document.querySelector('.me-cols > div:last-child'); if (!col || $('lookCard')) return;
    const obs = NX.lookNow() === 'observatory';
    col.insertAdjacentHTML('afterbegin', `<div class="card" id="lookCard"><h3>Look</h3>
      <div class="tabsub" style="margin:0 0 8px"><button data-look="observatory" class="${obs ? 'on' : ''}">Observatory</button><button data-look="classic" class="${obs ? '' : 'on'}">Classic HUD</button></div>
      <p class="muted" style="margin:0">Observatory is the starry look with gold and serif headings, like Nexus '28 and Orrery. Classic HUD is the look from before. Admin's own theme is <b style="color:var(--text)">${esc(NX.adminThemeName())}</b> with this look.</p></div>`);
    $('lookCard').onclick = e => {
      const b = e.target.closest('[data-look]'); if (!b) return;
      e.stopPropagation(); NX.setLook(b.dataset.look); toast(b.dataset.look === 'classic' ? 'Classic HUD · Admin Purple' : 'Observatory · Admin Observatory'); P.me();
    };
  };

  // =========================================================== Convex (Knowledge)
  const convexUrl = () => String(NX.store.get('convexUrl', '') || CONVEX_DEFAULT).replace(/\/+$/, '');
  let claimed = 0;
  async function cx(kind, path, args = {}) {
    const { data } = await sb.auth.getSession(); const token = data?.session?.access_token;
    if (!token) throw new Error('Sign in again.');
    const go = async (k, p, a) => {
      let r; try { r = await fetch(`${convexUrl()}/api/${k}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ path: p, args: a, format: 'json' }) }); }
      catch { throw new Error("Can't reach the knowledge base (Convex)."); }
      const j = await r.json().catch(() => null);
      if (!j) throw new Error('Knowledge base ' + r.status);
      if (j.status === 'error') throw new Error(String(typeof j.errorData === 'string' ? j.errorData : j.errorMessage || 'Knowledge base error').replace(/^\[.*?\]\s*/, '').replace(/^Uncaught (Convex)?Error:\s*/, '').split('\n')[0]);
      return j.value;
    };
    // Convex learns you're an admin by asking Supabase is_admin() with your sign-in (kept 12 h there; we re-ask every 6 h)
    if (Date.now() - claimed > 6 * 3600e3) { const ok = await go('action', 'admin:claim', { token }); if (!ok) throw new Error("Convex says you're not an admin."); claimed = Date.now(); }
    return go(kind, path, args);
  }
  const page = (n = 60) => ({ paginationOpts: { numItems: n, cursor: null } });
  NX.knowledge = { cx };

  // =========================================================== 📚 Knowledge page
  const K = { tab: 'queue', q: '', stats: null, open: null };
  const SCOPES = [['all', 'All agents'], ['flash', 'Flash'], ['lyte', 'Lyte'], ['neodela', 'Neodela']];
  const KIND = { fact: 'Fact', correction: 'Correction', feedback: 'Better answer', shared_item: 'Shared item' };
  const scopeSel = (id, v) => `<select class="field sm" id="${id}" style="width:auto">${SCOPES.map(([k, l]) => `<option value="${k}" ${k === (v || 'all') ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  async function stats() { try { K.stats = await cx('query', 'admin:stats'); A.counts.knowledge = K.stats?.pending || 0; NX.updateTitle?.(); } catch (e) { K.stats = { error: e.message }; } return K.stats; }
  P.knowledge = async () => {
    NX.main(`<h1>📚 Knowledge</h1><p>What people teach Nexus, and the lessons every agent reads. You never see anyone's personal knowledge base: only what they sent to Teach Nexus.</p>
      <div id="knBody"><div class="empty"><span class="spinner"></span></div></div>`, { cards: false });
    const s = await stats(); if (A.tab !== 'knowledge') return;
    if (s?.error) return ($('knBody').innerHTML = `<div class="banner warn">${esc(s.error)}</div><div class="card"><h3>Knowledge base address</h3><div class="row"><input class="field" id="knUrl" style="flex:1" value="${esc(convexUrl())}"><button class="btn primary" id="knUrlSave">Save</button></div><p class="muted" style="margin:8px 0 0">The Convex deployment Nexus uses (src/kbclient.js). Only change it if Nexus moved.</p></div>`, wire());
    const mb = (s.bytes || 0) / 1048576;
    $('knBody').innerHTML = `<div class="kn-tiles">
        <button class="stat ${s.pending ? 'hot' : ''}" data-kt="queue"><b>${(+s.pending || 0).toLocaleString()}</b><span>waiting for review</span></button>
        <button class="stat" data-kt="lessons"><b>${(+s.lessons || 0).toLocaleString()}</b><span>active lessons</span></button>
        <div class="stat"><b>${(+s.lessonUses || 0).toLocaleString()}</b><span>times lessons were used</span></div>
        <div class="stat"><b>${(+s.people || 0).toLocaleString()}</b><span>people with a knowledge base</span></div>
        <div class="stat"><b>${(+s.items || 0).toLocaleString()}</b><span>items (${(+s.files || 0).toLocaleString()} files)</span></div>
        <div class="stat"><b>${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB</b><span>of Convex's free 1 GB</span></div></div>
      <div class="kn-priv">🔒 Counts only. Convex has no admin function that returns someone's knowledge items, so they can't show up here.</div>
      <div class="row" style="margin-bottom:10px"><div class="tabsub" id="knTabs" style="margin:0">${[['queue', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['lessons', 'Lessons'], ['retired', 'Retired lessons']].map(([k, l]) => `<button data-kt="${k}" class="${K.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <span class="sp"></span><button class="btn" id="knNew">＋ New lesson</button><button class="btn" id="knImport" title="Loads the Nexus guide as lessons (replaces the last import)">⇣ Import Nexus docs</button></div>
      <div id="knList"><div class="empty"><span class="spinner"></span></div></div>`;
    wire(); list();
  };
  async function list() {
    const el = $('knList'); if (!el) return;
    try {
      if (['queue', 'approved', 'rejected'].includes(K.tab)) {
        const r = await cx('query', 'admin:queue', { status: K.tab === 'queue' ? 'pending' : K.tab, ...page() });
        const rows = r?.page || [];
        K.rows = rows;
        el.innerHTML = rows.length ? rows.map(teachRow).join('') : `<div class="empty">${K.tab === 'queue' ? 'Nothing waiting. 🎉' : 'Nothing here yet.'}</div>`;
      } else {
        const r = await cx('query', 'admin:lessons', { active: K.tab === 'lessons', ...page(200) });
        let rows = r?.page || []; K.lessons = rows;
        const q = K.q.trim().toLowerCase(); if (q) rows = rows.filter(l => (l.title + ' ' + l.text + ' ' + (l.tags || []).join(' ')).toLowerCase().includes(q));
        el.innerHTML = `<div class="row" style="margin-bottom:8px"><input class="field" id="knQ" placeholder="Search lessons" value="${esc(K.q)}" style="flex:1"></div>` + (rows.length ? rows.map(lessonRow).join('') : '<div class="empty">No lessons here.</div>');
      }
    } catch (e) { el.innerHTML = `<div class="banner warn">${esc(e.message)}</div>`; }
  }
  function teachRow(t) {
    const pending = t.status === 'pending', open = K.open === t._id;
    const body = t.kind === 'correction' && (t.wrong || t.right) ? `${t.wrong ? `<div class="kn-was">${esc(t.wrong)}</div>` : ''}${t.right ? `<div class="kn-is">${esc(t.right)}</div>` : ''}${t.text ? `<div>${esc(t.text)}</div>` : ''}` : esc(t.text);
    return `<div class="kn-row" data-tid="${esc(t._id)}"><div class="kn-top"><span class="pill ${pending ? 'p-pending' : t.status === 'approved' ? 'p-approved' : 'p-declined'}">${esc((KIND[t.kind] || t.kind).toUpperCase())}</span>${t.agent ? `<span class="kn-scope">@${esc(t.agent)}</span>` : ''}<span class="muted">${esc(ago(new Date(t.createdAt).toISOString()))}</span>
        <span class="sp"></span>${pending ? '<button class="btn sm primary" data-ta="approve">Approve</button><button class="btn sm" data-ta="edit">Edit…</button><button class="btn sm" data-ta="merge">Merge…</button><button class="btn sm danger" data-ta="reject">Reject…</button>' : t.reason ? `<span class="muted">Reason: ${esc(t.reason)}</span>` : ''}</div>
      <div class="kn-text">${body}</div>${t.sourceUrl ? `<a href="${esc(t.sourceUrl)}" target="_blank" rel="noopener">${esc(t.sourceUrl)}</a>` : ''}
      ${open ? `<div class="kn-edit"><input class="field" id="teT" placeholder="Lesson title" value="${esc((t.kind === 'correction' && t.right ? t.right : t.text).split('\n')[0].slice(0, 140))}"><textarea class="field" id="teX">${esc(t.kind === 'correction' && t.right ? t.right : t.text)}</textarea>
        <div class="row">${scopeSel('teS', ['flash', 'lyte', 'neodela'].includes(t.agent) ? t.agent : 'all')}<input class="field" id="teG" placeholder="Tags, comma separated" style="flex:1"><button class="btn primary" data-ta="approveEdit">Approve as lesson</button><button class="btn ghost" data-ta="close">Cancel</button></div></div>` : ''}</div>`;
  }
  function lessonRow(l) {
    const open = K.open === l._id;
    return `<div class="kn-row" data-lid="${esc(l._id)}"><div class="kn-top"><b>${esc(l.title)}</b><span class="kn-scope">${esc((SCOPES.find(s => s[0] === l.scope) || ['', l.scope])[1])}</span><span class="muted">${esc(l.source === 'docs' ? 'from the guide' : l.source === 'teach' ? 'from Teach Nexus' : 'written here')} · used ${(+l.uses || 0).toLocaleString()}×</span>
        <span class="sp"></span><button class="btn sm" data-la="edit">Edit</button><button class="btn sm ${l.active ? 'danger' : ''}" data-la="${l.active ? 'retire' : 'restore'}">${l.active ? 'Retire' : 'Bring back'}</button></div>
      ${open ? lessonEditor(l) : `<div class="kn-text">${esc(String(l.text).slice(0, 600))}${String(l.text).length > 600 ? '…' : ''}</div>${(l.tags || []).length ? `<small class="muted">#${(l.tags || []).map(esc).join(' #')}</small>` : ''}`}</div>`;
  }
  const lessonEditor = (l = {}) => `<div class="kn-edit"><input class="field" id="leT" placeholder="Title" maxlength="140" value="${esc(l.title || '')}"><textarea class="field" id="leX" placeholder="What every agent should know">${esc(l.text || '')}</textarea>
    <div class="row">${scopeSel('leS', l.scope)}<input class="field" id="leG" placeholder="Tags, comma separated" style="flex:1" value="${esc((l.tags || []).join(', '))}"><button class="btn primary" data-la="save">Save lesson</button><button class="btn ghost" data-la="close">Cancel</button></div></div>`;
  const tags = id => ($(id)?.value || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean).slice(0, 8);
  function wire() {
    const m = $('main');
    m.oninput = e => { if (e.target.id === 'knQ') { K.q = e.target.value; clearTimeout(K.qt); K.qt = setTimeout(() => { const pos = e.target.selectionStart; list().then(() => { const q = $('knQ'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }); }, 250); } };
    m.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'knUrlSave') { NX.store.set('convexUrl', $('knUrl').value.trim()); claimed = 0; return P.knowledge(); }
      if (b.dataset.kt) { K.tab = b.dataset.kt; K.open = null; document.querySelectorAll('#knTabs [data-kt]').forEach(x => x.classList.toggle('on', x.dataset.kt === K.tab)); return list(); }
      if (b.id === 'knNew') { K.tab = 'lessons'; K.open = '__new'; await list(); $('knList').insertAdjacentHTML('afterbegin', `<div class="kn-row" data-lid="__new"><div class="kn-top"><b>New lesson</b></div>${lessonEditor()}</div>`); return $('leT')?.focus(); }
      if (b.id === 'knImport') return importDocs(b);
      const tr = b.closest('[data-tid]'), lr = b.closest('[data-lid]');
      try {
        if (tr) {
          const id = tr.dataset.tid, a = b.dataset.ta, t = (K.rows || []).find(x => x._id === id);
          if (a === 'approve') { await cx('mutation', 'admin:review', { id, action: 'approve' }); toast('✓ Approved: it\'s a lesson now'); }
          else if (a === 'edit') { K.open = id; return list(); }
          else if (a === 'close') { K.open = null; return list(); }
          else if (a === 'approveEdit') { await cx('mutation', 'admin:review', { id, action: 'approve', title: $('teT').value.trim(), text: $('teX').value.trim(), scope: $('teS').value, tags: tags('teG') }); toast('✓ Approved with your edits'); K.open = null; }
          else if (a === 'reject') { const reason = await NX.ask?.('Why? (they see this)', { placeholder: 'e.g. That isn\'t right: …', ok: 'Reject' }); if (reason === null || reason === undefined) return; await cx('mutation', 'admin:review', { id, action: 'reject', ...(reason ? { reason } : {}) }); toast('Rejected'); }
          else if (a === 'merge') {
            const ls = (await cx('query', 'admin:lessons', { active: true, ...page(200) }))?.page || [];
            const pick = await NX.ask?.(`Merge into which lesson? Type part of its title.\n${ls.slice(0, 12).map(l => '• ' + l.title).join('\n')}`, { placeholder: 'Lesson title', ok: 'Merge' });
            if (!pick) return;
            const l = ls.find(x => x.title.toLowerCase().includes(pick.toLowerCase())); if (!l) return toast('No lesson matches that.', true);
            const add = t?.kind === 'correction' && t.right ? t.right : t?.text || '';
            await cx('mutation', 'admin:review', { id, action: 'merge', lessonId: l._id, text: `${l.text}\n\n${add}`.slice(0, 6000) }); toast(`✓ Merged into "${l.title}"`);
          }
          await stats(); return P.knowledge();
        }
        if (lr) {
          const id = lr.dataset.lid, a = b.dataset.la, l = (K.lessons || []).find(x => x._id === id) || {};
          if (a === 'edit') { K.open = id; return list(); }
          if (a === 'close') { K.open = null; return list(); }
          if (a === 'save') {
            const title = $('leT').value.trim(), text = $('leX').value.trim(); if (!title || !text) return toast('Give it a title and some text.', true);
            await cx('mutation', 'admin:saveLesson', { ...(id !== '__new' ? { id } : {}), title, text, scope: $('leS').value, tags: tags('leG') }); toast('✓ Saved'); K.open = null; return list();
          }
          if (a === 'retire' || a === 'restore') { await cx('mutation', 'admin:saveLesson', { id, title: l.title, text: l.text, scope: l.scope, tags: l.tags || [], active: a === 'restore' }); toast(a === 'retire' ? 'Retired: agents stop reading it' : '✓ Back in use'); await stats(); return P.knowledge(); }
        }
      } catch (err) { toast(err.message, true); }
    };
  }
  // The guide (docs/guide) as lessons: one per section. Replaces the last import (source "docs").
  async function importDocs(btn) {
    btn.disabled = true; btn.textContent = 'Reading the guide…';
    try {
      const html = await fetch(`${SITE}/guide/`, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('Guide ' + r.status); return r.text(); });
      const doc = new DOMParser().parseFromString(html, 'text/html'), docs = [];
      doc.querySelectorAll('main section').forEach(s => {
        const h = s.querySelector('h2'); if (!h) return;
        s.querySelectorAll('figure, script, style').forEach(x => x.remove());
        const text = s.textContent.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim().slice(0, 6000);
        if (text.length > 40) docs.push({ title: h.textContent.trim().slice(0, 140), text, tags: ['guide'] });
      });
      if (!docs.length) throw new Error('No sections found in the guide.');
      await cx('mutation', 'admin:importDocs', { docs: docs.slice(0, 120) });
      toast(`✓ Imported ${docs.length} guide sections as lessons`); await stats(); P.knowledge();
    } catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = '⇣ Import Nexus docs'; }
  }
  // the badge on the nav (checked with the other counts, every few minutes)
  setTimeout(() => { if (NX.A?.user) stats(); }, 4000); setInterval(() => { if (NX.A?.user && !document.hidden) stats(); }, 5 * 60e3);

  // =========================================================== Mission control (top of the Dashboard)
  let mcCache = { at: 0, d: null };
  const _dash = P.dashboard;
  P.dashboard = async (...a) => {
    await _dash(...a);
    if (A.tab !== 'dashboard' || !$('dash')) return;
    if (Date.now() - mcCache.at > 60e3) { try { mcCache = { at: Date.now(), d: await NX.rpc('admin_dashboard', { p_days: 1 }) }; } catch { mcCache = { at: Date.now(), d: null }; } }
    if (A.tab !== 'dashboard' || !$('dash')) return;
    const t = mcCache.d?.totals || {}, c = A.counts || {};
    const queues = [
      ['feedback', 'Feedback & bugs', c.feedback || 0, '#f0cf8a'], ['knowledge', 'Teach Nexus', c.knowledge || 0, '#5fe0a6'], ['access', 'Access requests', c.access || 0, '#8fb8ff'],
      ['requests', 'Beta requests', c.requests || 0, '#b9a3ff'], ['reports', 'Reports', c.reports || 0, '#ef7d6b'], ['chat', 'Team chat', c.chat || 0, '#e8e2d2']];
    const waiting = queues.reduce((n, q) => n + q[2], 0), maint = +t.maintenance_on || 0, health = c.health || 0;
    const state = maint ? ['warn', `${maint} maintenance switch${maint === 1 ? '' : 'es'} on`] : health ? ['bad', `${health} health problem${health === 1 ? '' : 's'}`] : ['', 'All systems normal'];
    // the sky: rings, the people using Nexus now in the middle, each queue a planet (bigger with more waiting)
    const R = [118, 150, 182], cx0 = 200, cy0 = 200;
    const planets = queues.map(([k, l, n, col], i) => {
      const ring = R[i % 3], ang = (-90 + i * 60 + (i % 2 ? 12 : 0)) * Math.PI / 180, x = cx0 + ring * Math.cos(ang), y = cy0 + ring * Math.sin(ang), r = n ? Math.min(22, 10 + Math.sqrt(n) * 3) : 6;
      return `<g class="mc-planet" data-go="${k}"><title>${esc(l)}: ${n}</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" opacity="${n ? 1 : .35}">${n ? `<animate attributeName="opacity" values="1;.75;1" dur="${3 + i * .4}s" repeatCount="indefinite"/>` : ''}</circle>${n ? `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle">${n > 99 ? '99+' : n}</text>` : ''}</g>`;
    }).join('');
    const online = A.admins.filter(x => NX.presence(x) !== 'offline').length;
    const html = `<section class="mc" id="mc"><div class="mc-sky"><svg viewBox="0 0 400 400" aria-hidden="true">${R.map(r => `<circle cx="200" cy="200" r="${r}" fill="none" stroke="rgba(var(--rgb),.22)" stroke-dasharray="2 5"/>`).join('')}
        <circle cx="200" cy="200" r="62" fill="rgba(var(--rgb),.12)"/><circle cx="200" cy="200" r="62" fill="none" stroke="rgba(240,207,138,.35)"/>${planets}</svg>
        <div class="mc-core"><b>${(+t.online_now || 0).toLocaleString()}</b><span>using Nexus now</span><em class="${state[0]}">${esc(state[1])}</em></div></div>
      <div class="mc-side"><div class="mc-head"><h2>Mission control</h2><small>${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</small></div>
        <div class="mc-q">${queues.map(([k, l, n, col]) => `<button data-go="${k}" class="${n ? 'hot' : ''}" style="--c:${col}"><b>${n.toLocaleString()}</b><span><i></i>${esc(l)}</span></button>`).join('')}</div>
        <div class="mc-digest"><h3>Today</h3><ul>
          <li><b>${(+t.active_today || 0).toLocaleString()}</b> people used Nexus today, <b>${(+t.new_7d || 0).toLocaleString()}</b> new accounts this week</li>
          <li><b>${waiting.toLocaleString()}</b> thing${waiting === 1 ? '' : 's'} waiting for the team${waiting ? '' : ': nothing to do 🎉'}</li>
          <li><b>${online}</b> of ${A.admins.length} admins online</li></ul></div></div></section>`;
    $('mc')?.remove();
    $('dash').insertAdjacentHTML('beforebegin', html);
    $('mc').addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) NX.go(g.dataset.go); });
    // right under the title: other Dashboard cards (Yesterday, your day, on call) are added around the same time, so it
    // moves back to the top once they're in
    const top = () => { const mc = $('mc'), sub = document.querySelector('#main > h1 + p'); if (mc && sub && sub.nextElementSibling !== mc) sub.after(mc); };
    top(); setTimeout(top, 0); setTimeout(top, 400); setTimeout(top, 1500);
  };
})();
