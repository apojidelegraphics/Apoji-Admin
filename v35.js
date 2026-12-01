// Apoji Admin 3.5.0 (needs supabase/apoji-admin-3.5.sql in the Nexus project):
//   • Agent Settings (was Agent prompts): every agent, including the classic models, gets a "Look & access" card above its
//     prompt: color or gradient, tagline, tier, free chats, who sees it and the BETA label.
//   • Axiom's page gets the same look settings for Axiom (BETA label, color or gradient, tagline). Who can use Axiom stays
//     in Axiom's own controls.
//   • API usage: Solis and Solis's picture model (v27.js). Release plans that are done or released are never "late" (v26.js).
(function () {
  const { sb, $, esc, ago, toast } = NX;
  const A = NX.A, P = NX.pages;
  const SQL = 'Run supabase/apoji-admin-3.5.sql (in the Nexus Supabase project) to turn on colors and taglines.';
  const SQL342 = 'Run supabase/apoji-admin-3.4.2.sql and then apoji-admin-3.5.sql (in the Nexus Supabase project) to turn this on.';
  const msg = m => /agent_settings|42P01|42883|PGRST20|does not exist|Could not find the function/i.test(m || '') ? (/color|gradient|tagline|prompt_name|42703/i.test(m || '') ? SQL : SQL342) : String(m || '').replace(/^.*?ERROR:\s*/, '');
  const HEX = /^#[0-9a-f]{6}$/i;

  // the built-in look of each agent (what Nexus uses when nothing is set here)
  const CORE = {
    flash: { name: "Nexus '28 Flash", color: '#ffd36b', tier: 'base', tag: 'Instant & clear' },
    lyte: { name: "Nexus '28 Lyte", color: '#7dffb2', tier: 'standard', tag: 'Edge-fast' },
    neodela: { name: "Nexus '28 Neodela", color: '#b18cff', tier: 'best', tag: 'Deep intelligence' },
    solis: { name: "Nexus '28 Solis", color: '#F59E0B', gradient: ['#F59E0B', '#FDE68A'], tier: 'ultra', tag: 'Creative & Worldbuilding Intelligence · Aether-Neodela Architecture' },
    paragon: { name: "Nexus '28 Paragon", color: '#5ce1ff', tier: 'ultra', tag: 'Agentic flagship' },
    axiom: { name: "Nexus '28 Axiom", color: '#ff3b4f', tier: 'apex', tag: 'Apex · BETA', beta: true }
  };
  const TIERS = { base: ['Base', 'unlimited on the free key'], standard: ['Standard', '95 free chats'], best: ['Best', '28 free chats'], ultra: ['Ultra', 'never on the free key (own key, or Pro/Max on the Nexus key)'] };
  const STAGES = [['all', 'Everyone'], ['beta', 'Beta testers'], ['admin', 'Admins'], ['owner', 'Only the Owner'], ['off', 'Nobody (hidden)']];
  // which agent a prompt row is: the five Nexus '28 agents by name, every other row is a classic model (matched by its name)
  const slug = name => 'classic:' + String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  function agentOf(promptName) {
    const m = /^Nexus 28 (\w+)$/.exec(promptName || ''); const id = m && m[1].toLowerCase();
    if (id && CORE[id]) return { key: id, ...CORE[id], classic: false };
    return { key: slug(promptName), name: promptName, color: '#8aa4c8', tier: 'best', tag: 'Classic model', classic: true, promptName };
  }
  const ST = { rows: null, can: false, axiom: false, err: '', at: 0 };
  async function load(force) {
    if (!force && ST.rows && Date.now() - ST.at < 15e3) return;
    const { data, error } = await sb.rpc('admin_agent_settings');
    if (error) { ST.err = msg(error.message); ST.rows = []; ST.can = false; return; }
    ST.err = ''; ST.rows = data?.rows || []; ST.can = !!data?.can; ST.axiom = data?.axiom ?? data?.can; ST.at = Date.now();
  }
  const rowFor = key => (ST.rows || []).find(r => r.agent === key) || null;
  // a saved color replaces the built-in color and gradient; with no saved color the built-in ones stay (same rule as Nexus)
  const lookOf = (ag, r) => r?.color ? { color: r.color, gradient: Array.isArray(r.gradient) && r.gradient.length === 2 ? r.gradient : null, tag: r?.tagline || ag.tag } : { color: ag.color, gradient: ag.gradient || null, tag: r?.tagline || ag.tag };
  const paint = (l) => l.gradient ? `linear-gradient(135deg, ${l.gradient[0]}, ${l.gradient[1]})` : l.color;
  const preview = (ag, l) => `<div class="as-prev"><span class="as-dot" style="background:${paint(l)}"></span><b class="as-nm" style="${l.gradient ? `background:${paint(l)};-webkit-background-clip:text;background-clip:text;color:transparent` : `color:${l.color}`}">${esc(ag.name)}</b><small class="muted">${esc(l.tag || '')}</small></div>`;

  // ---------- the card
  function card(ag, { axiomPage = false } = {}) {
    const r = rowFor(ag.key), l = lookOf(ag, r), can = ag.key === 'axiom' ? ST.axiom : ST.can, dis = can ? '' : 'disabled';
    const tier = r?.tier || '', lim = r?.free_limit, st = r?.stage || 'all', bl = r?.beta_label == null ? '' : r.beta_label ? 'on' : 'off', useG = !!l.gradient;
    const g = l.gradient || [l.color, l.color];
    const access = ag.key === 'axiom' ? `<p class="muted as-full">Who can use Axiom, its minutes and its providers are in Axiom's own controls${axiomPage ? ' on this page' : ' on the <a href="#axiom">Axiom page</a>'}.</p>` : `
      <label>Tier<select class="field" data-f="tier" ${dis}><option value="">Built-in (${esc(TIERS[ag.tier]?.[0] || 'Best')})</option>${Object.entries(TIERS).map(([k, [n, d]]) => `<option value="${k}" ${tier === k ? 'selected' : ''}>${esc(n)}: ${esc(d)}</option>`).join('')}</select></label>
      <label>Free-key chats<span class="row as-lim"><input class="field" type="number" min="0" max="100000" data-f="limit" value="${lim != null && lim >= 0 ? lim : ''}" placeholder="the tier's own" ${lim === -1 || !can ? 'disabled' : ''}>
        <label class="as-row"><input type="checkbox" data-f="unl" ${lim === -1 ? 'checked' : ''} ${dis}><span>Unlimited</span></label></span></label>
      <label>Who sees it<select class="field" data-f="stage" ${dis}>${STAGES.map(([k, n]) => `<option value="${k}" ${st === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
    return `<div class="card as-card" data-as="${esc(ag.key)}" ${ag.promptName ? `data-pn="${esc(ag.promptName)}"` : ''}>
      <div class="row"><h3 style="margin:0;flex:1">Look & access</h3>${r ? `<small class="muted">changed ${esc(ago(r.updated_at))}${r.updated_by ? ' by @' + esc(r.updated_by) : ''}</small>` : '<small class="muted">built-in settings</small>'}</div>
      ${ST.err ? `<div class="banner" style="margin-top:8px">${esc(ST.err)}</div>` : ''}
      ${preview(ag, l)}
      <div class="as-grid">
        <label>Color<span class="row as-col"><input type="color" data-f="c1" value="${esc(g[0])}" ${dis}><input class="field mono" data-f="c1t" value="${esc(g[0])}" maxlength="7" ${dis}></span></label>
        <label><span class="as-row"><input type="checkbox" data-f="useg" ${useG ? 'checked' : ''} ${dis}><span>Gradient to</span></span><span class="row as-col"><input type="color" data-f="c2" value="${esc(g[1])}" ${useG && can ? '' : 'disabled'}><input class="field mono" data-f="c2t" value="${esc(g[1])}" maxlength="7" ${useG && can ? '' : 'disabled'}></span></label>
        <label class="as-wide">Tagline<input class="field" data-f="tag" maxlength="120" value="${esc(r?.tagline || '')}" placeholder="${esc(ag.tag || '')}" ${dis}></label>
        ${access}
        <label>BETA label<select class="field" data-f="beta" ${dis}><option value="">${ag.key === 'axiom' ? 'Built-in (shows BETA)' : 'Automatic (on for beta testers only)'}</option><option value="on" ${bl === 'on' ? 'selected' : ''}>Show BETA</option><option value="off" ${bl === 'off' ? 'selected' : ''}>No label</option></select></label>
        <label class="as-full">Note for the team<input class="field" data-f="note" maxlength="300" value="${esc(r?.note || '')}" placeholder="Why (only admins see this)" ${dis}></label>
      </div>
      ${can ? `<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn ghost" data-asreset ${r ? '' : 'disabled'}>Back to built-in</button><button class="btn primary" data-assave>Save</button></div>`
        : ST.err ? '' : `<p class="muted" style="margin:8px 0 0">${ag.key === 'axiom' ? 'Changing these needs someone who manages Axiom, or the Model settings access.' : 'Changing these needs the Owner, a high-admin editor, or the “Model settings” access (Admin access page).'}</p>`}
      <p class="muted" style="margin:8px 0 0">Nexus on Mac, Windows and N28C picks changes up within a minute or two. Own keys and redeemed orders stay unlimited.</p></div>`;
  }
  function wire(host, ag, again) {
    const el = host.querySelector('.as-card'); if (!el) return;
    const f = k => el.querySelector(`[data-f="${k}"]`);
    const look = () => { const c1 = HEX.test(f('c1t').value) ? f('c1t').value : f('c1').value, c2 = HEX.test(f('c2t').value) ? f('c2t').value : f('c2').value; return { color: c1, gradient: f('useg').checked ? [c1, c2] : null, tag: f('tag').value.trim() || ag.tag }; };
    const repaint = () => { const p = el.querySelector('.as-prev'); if (p) p.outerHTML = preview(ag, look()); };
    el.addEventListener('input', e => {
      const k = e.target.dataset.f;
      if (k === 'c1' || k === 'c2') f(k + 't').value = e.target.value;
      if ((k === 'c1t' || k === 'c2t') && HEX.test(e.target.value)) f(k.slice(0, 2)).value = e.target.value;
      repaint();
    });
    el.addEventListener('change', e => {
      const k = e.target.dataset.f;
      if (k === 'useg') { f('c2').disabled = f('c2t').disabled = !e.target.checked; repaint(); }
      if (k === 'unl') f('limit').disabled = e.target.checked;
    });
    el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-assave')) {
        const l = look(); if (!HEX.test(l.color) || (l.gradient && !HEX.test(l.gradient[1]))) return toast('Colors are hex, like #F59E0B', true);
        const beta = f('beta').value, ax = ag.key === 'axiom';
        const args = { p_agent: ag.key, p_tier: ax ? null : f('tier').value || null, p_free_limit: ax ? null : f('unl').checked ? -1 : f('limit').value.trim() === '' ? null : Math.max(0, Math.floor(+f('limit').value) || 0),
          p_stage: ax ? 'all' : f('stage').value, p_beta_label: beta === '' ? null : beta === 'on', p_note: f('note').value.trim(),
          p_color: l.color.toLowerCase() === String(ag.color).toLowerCase() && !l.gradient && !ag.gradient ? null : l.color, p_gradient: l.gradient, p_tagline: f('tag').value.trim() || null, p_prompt_name: ag.promptName || null };
        if (args.p_stage === 'off' && !await NX.confirmBox?.(`Hide ${ag.name} from everyone? People using it switch to another agent.`, 'Hide it')) return;
        b.disabled = true; const { error } = await sb.rpc('admin_agent_setting_set', args); b.disabled = false;
        if (error) return toast(msg(error.message), true);
        toast('Saved. The apps pick it up within a minute or two.'); await load(true); again();
      }
      if (b.hasAttribute('data-asreset')) {
        const { error } = await sb.rpc('admin_agent_setting_reset', { p_agent: ag.key });
        if (error) return toast(msg(error.message), true);
        toast('Back to the built-in settings'); await load(true); again();
      }
    });
  }
  async function mount(host, ag, opts) {
    host.innerHTML = '<div class="card as-card"><span class="spinner"></span></div>';
    await load(); if (!host.isConnected) return;
    host.innerHTML = card(ag, opts); wire(host, ag, () => mount(host, ag, opts));
  }
  NX.agentSettings = { mount, agentOf, CORE };

  // Agent Settings page: the card sits above the selected agent's prompt; the list shows every agent's color
  const promptsBefore = P.prompts;
  if (promptsBefore) P.prompts = async (...a) => {
    await promptsBefore(...a);
    if (A.tab !== 'prompts') return;
    await load();
    if (A.tab !== 'prompts') return;
    // dots in the list follow the colors set here
    $('main').querySelectorAll('.nitem[data-pr]').forEach(b => { const ag = agentOf(b.dataset.pr), l = lookOf(ag, rowFor(ag.key)); const t = b.querySelector('b'); if (t && !t.querySelector('.as-dot')) t.insertAdjacentHTML('afterbegin', `<span class="as-dot" style="background:${paint(l)}"></span>`); });
    const ax = $('main').querySelector('.nitem[data-go="axiom"] b'); if (ax && !ax.querySelector('.as-dot')) { const l = lookOf(CORE.axiom, rowFor('axiom')); ax.innerHTML = `<span class="as-dot" style="background:${paint(l)}"></span>Nexus '28 Axiom`; }
    const sel = $('main').querySelector('.nitem.on[data-pr]')?.dataset.pr; const sec = $('main').querySelector('.notes > section');
    if (sel && sec) { const host = document.createElement('div'); host.id = 'asHost'; sec.prepend(host); mount(host, agentOf(sel)); }
    else if (sec && !sel) { const host = document.createElement('div'); sec.prepend(host); }
  };

  // 3.5.1 Menu order: where each agent sits in Nexus's agent menu (top to bottom). Needs nexus-v4.4.4.sql.
  // 3.6.0: every agent AND every classic model. A classic model moved above the last agent shows with the agents in
  // Nexus; the rest stay in the Classic models section, in this order. Saving needs nexus-v4.5.0.sql.
  const ORDER0 = ['axiom', 'solis', 'paragon', 'neodela', 'lyte', 'flash'];
  let orderDraft = null;
  const classicList = () => [...new Set([...$('main').querySelectorAll('.nitem[data-pr]')].map(n => n.dataset.pr))].map(agentOf).filter(a => a.classic);
  let CLASSICS = [];
  const agFor = key => CORE[key] ? { key, ...CORE[key] } : CLASSICS.find(c => c.key === key) || { key, name: key.replace(/^classic:/, ''), color: '#8aa4c8', classic: true };
  function orderNow() {
    const rows = ST.rows || [];
    const base = [...ORDER0.map((id, i) => [id, rows.find(r => r.agent === id)?.sort ?? 100 + i]), ...CLASSICS.map((c, i) => [c.key, (rows.find(r => r.agent === c.key) || rows.find(r => r.prompt_name === c.promptName))?.sort ?? 500 + i])];
    return base.sort((a, b) => a[1] - b[1]).map(x => x[0]);
  }
  function orderCard() {
    const list = orderDraft || orderNow(), changed = !!orderDraft && orderDraft.join() !== orderNow().join();
    const lastCore = Math.max(...list.map((k, i) => CORE[k] ? i : -1));
    return `<div class="card as-order" id="asOrder"><div class="row"><h3 style="margin:0;flex:1">Menu order</h3><small class="muted">how the agents and classic models are listed in Nexus, top to bottom</small></div>
      <div class="as-olist">${list.map((id, i) => { const ag = agFor(id), l = lookOf(ag, rowFor(id)); return `${i === lastCore + 1 && i < list.length ? '<div class="as-osep">CLASSIC MODELS SECTION</div>' : ''}<div class="as-orow ${ag.classic ? 'classic' : ''}"><span class="as-n">${i + 1}</span><span class="as-dot" style="background:${paint(l)}"></span><b>${esc(ag.name)}</b>${ag.classic ? '<span class="as-chip">CLASSIC</span>' : ''}<span class="sp"></span>
        <button class="btn sm ghost" data-ord="${esc(id)}" data-d="-1" ${i === 0 || !ST.can ? 'disabled' : ''} title="Move up">↑</button><button class="btn sm ghost" data-ord="${esc(id)}" data-d="1" ${i === list.length - 1 || !ST.can ? 'disabled' : ''} title="Move down">↓</button></div>`; }).join('')}</div>
      ${ST.can ? `<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn ghost" data-ordreset ${changed ? '' : 'disabled'}>Undo</button><button class="btn primary" data-ordsave ${changed ? '' : 'disabled'}>Save order</button></div>` : ''}
      <p class="muted" style="margin:6px 0 0">Move a classic model above the last agent and it shows with the agents; the rest stay in the Classic models section. Custom agents and New models stay under the agents.</p></div>`;
  }
  function mountOrder(host) {
    CLASSICS = classicList();
    host.innerHTML = orderCard();
    host.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ord) { const l = [...(orderDraft || orderNow())], i = l.indexOf(b.dataset.ord), j = i + +b.dataset.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; orderDraft = l; host.innerHTML = orderCard(); return; }
      if (b.hasAttribute('data-ordreset')) { orderDraft = null; host.innerHTML = orderCard(); return; }
      if (b.hasAttribute('data-ordsave')) {
        b.disabled = true;
        const p_order = orderDraft.map(k => { const ag = agFor(k); return ag.classic ? { agent: k, prompt_name: ag.promptName || ag.name } : { agent: k }; });
        const { error } = await sb.rpc('admin_agent_order_set_v2', { p_order }); b.disabled = false;
        if (error) return toast(/admin_agent_order_set|sort|42883|PGRST20/.test(error.message) ? 'Run nexus-v4.5.0.sql (Nexus repo) in the Nexus Supabase project first.' : msg(error.message), true);
        orderDraft = null; await load(true); host.innerHTML = orderCard(); toast('Saved. Nexus shows the new order within a minute or two.');
      }
    };
  }
  const promptsBefore2 = P.prompts;
  if (promptsBefore2) P.prompts = async (...a) => {
    await promptsBefore2(...a);
    if (A.tab !== 'prompts' || $('asOrder')) return;
    const notes = $('main').querySelector('.notes'); if (!notes) return;
    const host = document.createElement('div'); host.id = 'asOrderHost'; host.style.marginBottom = '14px'; notes.before(host);
    await load(); if (host.isConnected) mountOrder(host);
  };

  // Axiom page: Axiom's look (the access settings stay in Axiom's own controls)
  const axiomBefore = P.axiom;
  if (axiomBefore) P.axiom = async (...a) => {
    await axiomBefore(...a);
    if (A.tab !== 'axiom' || $('main').querySelector('.ax-lock') || $('asAxiom')) return;
    const host = document.createElement('div'); host.id = 'asAxiom'; host.style.margin = '0 0 14px';
    const first = $('main').querySelector('.card'); first ? first.insertAdjacentElement('afterend', host) : $('main').appendChild(host);
    ST.at = 0; mount(host, { key: 'axiom', ...CORE.axiom }, { axiomPage: true });
  };
})();
