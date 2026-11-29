// Apoji Admin 3.4.2 (needs supabase/apoji-admin-3.4.2.sql in the Nexus project):
//   • Model settings (3.5.0: now inside each agent on the Agent Settings page, v35.js).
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
  NX.confirmBox = confirmBox;

  // Model settings moved into each agent's page in 3.5.0 (v35.js: Agent Settings)

  // =========================================================== Axiom page password
  const UNLOCK_MS = 30 * 60e3;
  const unlocked = () => { try { return Date.now() - (+sessionStorage.getItem('axUnlock') || 0) < UNLOCK_MS; } catch { return false; } };
  const axiomBefore = P.axiom;
  if (axiomBefore) P.axiom = async (...a) => {
    if (!unlocked()) {
      const { data: st, error } = await sb.rpc('admin_axiom_lock_state');
      if (A.tab !== 'axiom') return;
      if (!error && st?.set) return lockScreen(() => P.axiom(...a));   // 3.5.0: through every page add-on (Axiom's look card)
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
