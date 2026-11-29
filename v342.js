// Apoji Admin 3.4.2 (needs supabase/apoji-admin-3.4.2.sql in the Nexus project):
//   • Model settings (Agent prompts page): each agent's tier, free-key chat limit, who sees it and its BETA label, like the
//     Axiom page does for Axiom. Nexus (Mac, Windows, N28C) and Test Run pick changes up within a minute or two.
//   • A separate password for the Axiom page. The Owner sets it in My settings; it isn't the team chat passphrase.
//   • Terms history: every version of the Terms, what changed, when it took effect and how many people accepted it.
(function () {
  const { sb, $, esc, ago, toast } = NX;
  const A = NX.A, P = NX.pages;
  const SQL = 'Run supabase/apoji-admin-3.4.2.sql (in the Nexus Supabase project) to turn this on.';
  const missing = m => /agent_settings|admin_axiom_lock|terms_versions|admin_terms_history|42P01|42883|PGRST20|does not exist|Could not find the function/i.test(m || '');
  const msg = m => missing(m) ? SQL : String(m || '').replace(/^.*?ERROR:\s*/, '');
  // a yes/no box that works in the desktop app too (it has no window.confirm)
  const confirmBox = (text, ok = 'OK') => new Promise(res => {
    const { el, close } = NX.modal(`<h3>${esc(text)}</h3><div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" data-no>Cancel</button><button class="btn danger" data-ok>${esc(ok)}</button></div>`);
    let done = false; const fin = v => { if (done) return; done = true; close(); res(v); };
    el.addEventListener('click', e => { if (e.target.closest('[data-ok]')) fin(true); else if (e.target.closest('[data-no]')) fin(false); });
    new MutationObserver((_, o) => { if (!el.isConnected) { o.disconnect(); fin(false); } }).observe(document.body, { childList: true });
  });
  const isOwner = () => !!(A.realOwner || A.owner);

  // =========================================================== Model settings
  const AGENTS = [
    ['flash', "Nexus '28 Flash", 'base', '#ffd36b'], ['lyte', "Nexus '28 Lyte", 'standard', '#7dffb2'], ['neodela', "Nexus '28 Neodela", 'best', '#b18cff'],
    ['solis', "Nexus '28 Solis", 'ultra', '#F59E0B'], ['paragon', "Nexus '28 Paragon", 'ultra', '#5ce1ff']
  ];
  const TIERS = { base: ['Base', 'Unlimited on the free key'], standard: ['Standard', '95 free chats'], best: ['Best', '28 free chats'], ultra: ['Ultra', 'Never on the free key (own key, or Pro/Max on the Nexus key)'] };
  const TIER_LIMIT = { base: -1, standard: 95, best: 28, ultra: 0 };
  const STAGES = [['all', 'Everyone'], ['beta', 'Beta testers'], ['admin', 'Admins'], ['owner', 'Only the Owner'], ['off', 'Nobody (hidden)']];
  const MS = { rows: null, can: false, err: '', open: null };
  const limitText = (tier, lim) => { const t = tier || 'best'; if (t === 'ultra') return 'none on the free key'; const v = lim == null ? TIER_LIMIT[t] : lim; return v === -1 ? 'unlimited' : `${v} free chats`; };

  async function loadModels() {
    const { data, error } = await sb.rpc('admin_agent_settings');
    if (error) { MS.err = msg(error.message); MS.rows = []; return; }
    MS.err = ''; MS.can = !!data?.can; MS.rows = data?.rows || [];
  }
  function modelsCard() {
    if (!MS.rows) return '<div class="card" id="msCard"><h3>Model settings</h3><span class="spinner"></span></div>';
    const by = Object.fromEntries(MS.rows.map(r => [r.agent, r]));
    const row = ([id, name, def, color]) => {
      const r = by[id], tier = r?.tier || def, st = r?.stage || 'all', changed = !!r;
      const beta = r?.beta_label == null ? (st === 'beta') : r.beta_label;
      return `<div class="ms-row ${changed ? 'changed' : ''}" data-ms="${id}">
        <div class="ms-name"><i style="background:${color}"></i><b>${esc(name)}</b>${beta ? '<span class="pill p-pending">BETA</span>' : ''}${changed ? '<small class="muted">changed ' + esc(ago(r.updated_at)) + (r.updated_by ? ' by @' + esc(r.updated_by) : '') + '</small>' : '<small class="muted">built-in settings</small>'}</div>
        <div class="ms-sum"><span>${esc(TIERS[tier]?.[0] || tier)}</span><span>${esc(limitText(tier, r?.free_limit))}</span><span>${esc(STAGES.find(s => s[0] === st)?.[1] || st)}</span></div>
        ${MS.can ? `<button class="btn sm" data-msedit="${id}">${MS.open === id ? 'Close' : 'Change'}</button>` : ''}
        ${MS.open === id ? editor(id, def, r) : ''}</div>`;
    };
    return `<div class="card" id="msCard"><div class="row"><h3 style="margin:0;flex:1">Model settings</h3><span class="muted">tier, free chats, who sees it</span></div>
      <p class="muted" style="margin:4px 0 10px">Like the Axiom page, for the other agents. Nexus on Mac, Windows and N28C, and Test Run, follow these within a minute or two. Custom agents and New models follow the agent they're built on. Own keys and redeemed orders stay unlimited.</p>
      ${MS.err ? `<div class="banner">${esc(MS.err)}</div>` : ''}
      <div class="ms-list">${AGENTS.map(row).join('')}
        <div class="ms-row"><div class="ms-name"><i style="background:#ff5e5e"></i><b>Nexus '28 Axiom</b><span class="pill p-pending">BETA</span><small class="muted">Apex tier</small></div><div class="ms-sum"><span>Set on the Axiom page</span></div><a class="btn sm" href="#axiom">Open</a></div></div>
      ${!MS.can && !MS.err ? '<p class="muted" style="margin:10px 0 0">Changing these needs the Owner, a high-admin editor, or the “Model settings” access (Admin access page).</p>' : ''}</div>`;
  }
  function editor(id, def, r) {
    const tier = r?.tier || '', lim = r?.free_limit, st = r?.stage || 'all', bl = r?.beta_label == null ? '' : r.beta_label ? 'on' : 'off';
    return `<div class="ms-edit">
      <label>Tier<select class="field" data-f="tier"><option value="">Built-in (${esc(TIERS[def][0])})</option>${Object.entries(TIERS).map(([k, [l, d]]) => `<option value="${k}" ${tier === k ? 'selected' : ''}>${esc(l)}: ${esc(d)}</option>`).join('')}</select></label>
      <label>Free-key chats<span class="row" style="gap:6px;flex-wrap:nowrap"><input class="field" type="number" min="0" max="100000" data-f="limit" value="${lim != null && lim >= 0 ? lim : ''}" placeholder="the tier's own" style="width:130px" ${lim === -1 ? 'disabled' : ''}>
        <label class="as-row"><input type="checkbox" data-f="unl" ${lim === -1 ? 'checked' : ''}><span>Unlimited</span></label></span><small class="muted">Per person, on the free Nexus key. Ultra never uses the free key.</small></label>
      <label>Who sees it<select class="field" data-f="stage">${STAGES.map(([k, l]) => `<option value="${k}" ${st === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label>BETA label<select class="field" data-f="beta"><option value="">Automatic (on for beta testers only)</option><option value="on" ${bl === 'on' ? 'selected' : ''}>Show BETA</option><option value="off" ${bl === 'off' ? 'selected' : ''}>No label</option></select></label>
      <label style="grid-column:1/-1">Note for the team<input class="field" data-f="note" maxlength="300" value="${esc(r?.note || '')}" placeholder="Why (only admins see this)"></label>
      <div class="row" style="grid-column:1/-1;justify-content:flex-end"><button class="btn ghost" data-msreset="${id}" ${r ? '' : 'disabled'}>Back to built-in</button><button class="btn primary" data-mssave="${id}">Save</button></div></div>`;
  }
  async function mountModels(host) {
    host.innerHTML = modelsCard();
    if (!MS.rows) { await loadModels(); if (!host.isConnected) return; host.innerHTML = modelsCard(); }
    host.onchange = e => { if (e.target.matches('[data-f="unl"]')) { const i = e.target.closest('.ms-edit').querySelector('[data-f="limit"]'); i.disabled = e.target.checked; } };
    host.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.msedit) { MS.open = MS.open === b.dataset.msedit ? null : b.dataset.msedit; host.innerHTML = modelsCard(); return; }
      if (b.dataset.mssave) {
        const ed = b.closest('.ms-edit'), v = f => ed.querySelector(`[data-f="${f}"]`);
        const unl = v('unl').checked, raw = v('limit').value.trim(), beta = v('beta').value;
        const args = { p_agent: b.dataset.mssave, p_tier: v('tier').value || null, p_free_limit: unl ? -1 : raw === '' ? null : Math.max(0, Math.floor(+raw) || 0), p_stage: v('stage').value, p_beta_label: beta === '' ? null : beta === 'on', p_note: v('note').value.trim() };
        if (args.p_stage === 'off' && !await confirmBox(`Hide ${AGENTS.find(a => a[0] === args.p_agent)[1]} from everyone? People using it switch to another agent.`, 'Hide it')) return;
        b.disabled = true;
        const { error } = await sb.rpc('admin_agent_setting_set', args); b.disabled = false;
        if (error) return toast(msg(error.message), true);
        toast('Saved. The apps pick it up within a minute or two.'); MS.open = null; await loadModels(); host.innerHTML = modelsCard(); return;
      }
      if (b.dataset.msreset) {
        const { error } = await sb.rpc('admin_agent_setting_reset', { p_agent: b.dataset.msreset });
        if (error) return toast(msg(error.message), true);
        toast('Back to the built-in settings'); MS.open = null; await loadModels(); host.innerHTML = modelsCard();
      }
    };
  }
  NX.modelSettings = mountModels;
  const promptsBefore = P.prompts;
  if (promptsBefore) P.prompts = async (...a) => {
    await promptsBefore(...a);
    if (A.tab !== 'prompts') return;
    const host = document.createElement('div'); host.id = 'msHost'; host.style.marginBottom = '14px';
    const after = $('main').querySelector('.banner') || $('main').querySelector('h1 + p') || $('main').querySelector('h1');
    after ? after.insertAdjacentElement('afterend', host) : $('main').prepend(host);
    MS.rows = null; mountModels(host);
  };

  // =========================================================== Axiom page password
  const UNLOCK_MS = 30 * 60e3;
  const unlocked = () => { try { return Date.now() - (+sessionStorage.getItem('axUnlock') || 0) < UNLOCK_MS; } catch { return false; } };
  const axiomBefore = P.axiom;
  if (axiomBefore) P.axiom = async (...a) => {
    if (!unlocked()) {
      const { data: st, error } = await sb.rpc('admin_axiom_lock_state');
      if (A.tab !== 'axiom') return;
      if (!error && st?.set) return lockScreen(() => axiomBefore(...a));
    }
    return axiomBefore(...a);
  };
  function lockScreen(open) {
    NX.main(`<h1>Axiom</h1><div class="card ax-lock"><div class="ax-lock-ic">${NX.icon?.('lockkey') || ''}</div><h3>This page has its own password</h3>
      <p class="muted">The Owner set a password for the Axiom page. It isn't the team chat passphrase. You stay in for 30 minutes on this device.</p>
      <form id="axLockF" class="row" style="justify-content:center"><input class="field" type="password" id="axLockP" placeholder="Axiom page password" autocomplete="off" style="width:260px"><button class="btn primary">Open</button></form>
      <p class="muted" id="axLockMsg" style="min-height:1.4em"></p></div>`, { cards: false });
    const f = $('axLockF'); setTimeout(() => $('axLockP')?.focus(), 50);
    f.onsubmit = async e => {
      e.preventDefault(); const p = $('axLockP').value; if (!p) return;
      const { data, error } = await sb.rpc('admin_axiom_lock_check', { p_pass: p });
      if (error) { $('axLockMsg').textContent = msg(error.message); return; }
      if (!data?.ok) { $('axLockMsg').textContent = data?.message || 'Wrong password.'; $('axLockP').select(); return; }
      try { sessionStorage.setItem('axUnlock', String(Date.now())); } catch { /* private mode: asks again next time */ }
      open();
    };
  }
  NX.axiomLock = { unlocked, lock: () => { try { sessionStorage.removeItem('axUnlock'); } catch { /* fine */ } } };

  // the Owner sets it in My settings
  const meBefore = P.me;
  if (meBefore) P.me = async (...a) => {
    await meBefore(...a);
    if (!isOwner() || A.tab !== 'me') return;
    const { data: st, error } = await sb.rpc('admin_axiom_lock_state');
    if (A.tab !== 'me') return;
    const col = $('main').querySelector('.me-cols > div:last-child') || $('main');
    col.insertAdjacentHTML('beforeend', `<div class="card" id="axLockCard"><h3>Axiom page password</h3>
      <p class="muted" style="margin-top:-4px">Everyone (you too) types this to open the Axiom page. It's separate from the team chat passphrase. ${error ? esc(msg(error.message)) : st?.set ? `Set ${esc(ago(st.set_at))}.` : 'Not set: the Axiom page opens without one.'}</p>
      ${error ? '' : `<form class="row" id="axSetF"><input class="field" type="password" id="axSetP" placeholder="${st?.set ? 'New password' : 'Password'}" minlength="6" title="At least 6 characters" autocomplete="new-password" style="flex:1;min-width:160px">
        <input class="field" type="password" id="axSetP2" placeholder="Type it again" autocomplete="new-password" style="flex:1;min-width:160px"><button class="btn primary">${st?.set ? 'Change' : 'Set'}</button>
        ${st?.set ? '<button type="button" class="btn ghost" id="axClear">Remove</button>' : ''}</form>`}</div>`);
    const f = $('axSetF'); if (!f) return;
    f.onsubmit = async e => {
      e.preventDefault(); const p = $('axSetP').value, p2 = $('axSetP2').value;
      if (p.length < 6) return toast('Use at least 6 characters', true);
      if (p !== p2) return toast("The two passwords don't match", true);
      const { error: er } = await sb.rpc('admin_axiom_lock_set', { p_pass: p }); if (er) return toast(msg(er.message), true);
      NX.axiomLock.lock(); toast('Axiom page password saved'); P.me();
    };
    $('axClear')?.addEventListener('click', async () => {
      if (!await confirmBox('Remove the Axiom page password? The page opens without one.', 'Remove')) return;
      const { error: er } = await sb.rpc('admin_axiom_lock_set', { p_pass: '' }); if (er) return toast(msg(er.message), true);
      toast('Removed'); P.me();
    });
  };

  // =========================================================== Terms history
  const termsBefore = P.terms;
  if (termsBefore) P.terms = async (...a) => {
    await termsBefore(...a);
    if (A.tab !== 'terms') return;
    const T = window.NexusTerms?.TERMS; if (!T) return;
    // the version this app ships with goes into the history (first time any admin opens Terms after it changes)
    const mine = (T.history || []).find(h => h.version === T.version);
    sb.rpc('terms_version_record', { p_version: T.version, p_effective: T.effective, p_title: T.title, p_changes: mine?.changes || [], p_body: { sections: T.sections } }).then(() => {}, () => {});
    for (const h of T.history || []) if (h.version !== T.version) sb.rpc('terms_version_record', { p_version: h.version, p_effective: h.effective, p_title: T.title, p_changes: h.changes || [], p_body: null }).then(() => {}, () => {});
    const host = document.createElement('div'); host.className = 'card'; host.id = 'termsHist';
    host.innerHTML = '<h3>Terms history</h3><span class="spinner"></span>';
    const first = $('main').querySelector('.card'); first ? first.insertAdjacentElement('afterend', host) : $('main').appendChild(host);
    await new Promise(r => setTimeout(r, 400));
    const { data, error } = await sb.rpc('admin_terms_history');
    if (!host.isConnected) return;
    if (error) { host.innerHTML = `<h3>Terms history</h3><p class="muted">${esc(msg(error.message))}</p>`; return; }
    const list = (data || []).length ? data : (T.history || []).map(h => ({ ...h, people: 0 }));
    const SURF = { admin: 'Apoji Admin', desktop: 'Nexus app', mac: 'Mac', windows: 'Windows', test_run: 'Test Run', phone: 'N28C', app: 'apps' };
    host.innerHTML = `<div class="row"><h3 style="margin:0;flex:1">Terms history</h3><span class="muted">${list.length} version${list.length === 1 ? '' : 's'}</span></div>
      <div class="th-list">${list.map(v => `<div class="th-row ${v.version === T.version ? 'cur' : ''}">
        <div class="th-v"><b>${esc(v.version)}</b>${v.version === T.version ? '<span class="pill p-approved">CURRENT</span>' : ''}<small class="muted">${v.effective ? 'effective ' + esc(new Date(v.effective + 'T12:00:00').toLocaleDateString()) : 'date not recorded'}</small></div>
        <div class="th-c">${(v.changes || []).length ? `<ul>${v.changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : '<span class="muted">No notes on what changed.</span>'}
          <small class="muted">${v.people ? `${v.people} ${v.people === 1 ? 'person' : 'people'} accepted it${v.last ? ', last ' + esc(ago(v.last)) : ''}${v.surfaces && Object.keys(v.surfaces).length ? ' · ' + Object.entries(v.surfaces).map(([k, n]) => `${esc(SURF[k] || k)} ${n}`).join(', ') : ''}` : 'Nobody accepted it yet'}</small></div>
        ${v.has_text && v.version !== T.version ? `<button class="btn sm" data-thv="${esc(v.version)}">Read it</button>` : ''}</div>`).join('')}</div>
      <p class="muted" style="margin:8px 0 0">When you change the terms, bump the version in terms-data.js and add a line to its history (what changed). Apoji Admin saves each version's text here the first time someone opens this page.</p>`;
    host.onclick = async e => {
      const b = e.target.closest('[data-thv]'); if (!b) return;
      const { data: row, error: er } = await sb.from('terms_versions').select('version,effective,title,body').eq('version', b.dataset.thv).maybeSingle();
      if (er || !row?.body) return toast(er ? msg(er.message) : 'That version’s text wasn’t saved.', true);
      NX.modal(`<h3>Terms ${esc(row.version)}</h3><p class="muted">${row.effective ? 'Effective ' + esc(row.effective) : ''}</p><div class="terms-card" style="max-height:60vh;overflow:auto">${window.NexusTerms.toHTML({ ...T, ...row.body, version: row.version, effective: row.effective, title: row.title || T.title })}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-close>Close</button></div>`);
    };
  };
})();
