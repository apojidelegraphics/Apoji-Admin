// Apoji Admin 3.6.0: Nexus at Home. How many people run a home server (or use one), their devices, always-on agents,
// family hubs, backups, Home Supabase and smart home: counts only, never names, chats or anything private. Plus the
// smart home beta switch (the same flag as the Feature flags page) and setup help for people bringing their own
// Supabase project. (Team Files uploads are in v351.js; Menu order for classic models is in v35.js.)
(function () {
  const { sb, esc, toast } = NX;
  const A = NX.A, P = NX.pages;
  const STAGES = [['off', 'Off'], ['admin', 'Admins'], ['beta', 'Beta testers (high beta)'], ['all', 'Everyone']];
  const tile = (n, label, sub = '') => `<div class="hm-tile"><b>${esc(String(n ?? 0))}</b><span>${esc(label)}</span>${sub ? `<small class="muted">${esc(sub)}</small>` : ''}</div>`;
  async function paint() {
    if (A.tab !== 'home') return;
    NX.main('<h1>⌂ Nexus at Home</h1><div style="padding:20px"><span class="spinner"></span></div>', { cards: false });
    const { data: o, error } = await sb.rpc('admin_home_overview');
    if (A.tab !== 'home') return;
    const err = error ? (/admin_home_overview|42883|PGRST20/.test(error.message) ? 'Run nexus-v4.5.0.sql (Nexus repo) in the Nexus Supabase project first.' : error.message) : '';
    const v = o || {}, stage = v.flag || 'beta';
    NX.main(`<h1>⌂ Nexus at Home</h1><p>Home servers, always-on agents, family hubs, backups, Home Supabase and smart home across Nexus 4.5.0 and newer. These are counts only: nothing private is ever sent.</p>
      ${err ? `<div class="banner">${esc(err)}</div>` : ''}
      <div class="hm-tiles">
        ${tile(v.servers, 'home servers', 'Macs, PCs and NASes')}${tile(v.clients, 'computers using one')}${tile(v.devices, 'paired devices')}${tile(v.agents, 'always-on agents')}
        ${tile(v.family, 'family members', (v.kids || 0) + ' with parent controls')}${tile(v.backups, 'backing up')}${tile(v.home_supabase, 'on their own Supabase')}${tile(v.smart_home, 'smart homes connected')}
      </div>
      <div class="card"><div class="row"><h3 style="margin:0;flex:1">Smart home <span class="pill p-pending">HIGH BETA</span></h3><small class="muted">who gets Home Assistant in Nexus</small></div>
        <p class="muted">Agents see and control Home Assistant devices; locks, garage doors and alarms always ask first. The same switch is on Feature flags as <code>smart_home</code>.</p>
        <div class="row" style="gap:6px;flex-wrap:wrap">${STAGES.map(([k, n]) => `<button class="btn ${stage === k ? 'primary' : 'ghost'}" data-hmstage="${k}">${esc(n)}</button>`).join('')}</div></div>
      <div class="card"><h3 style="margin-top:0">Helping someone with Home Supabase</h3>
        <ol class="muted" style="line-height:1.7;margin:0;padding-left:18px">
          <li>They make a free project at supabase.com (their own, not ours).</li>
          <li>They run <code>supabase/home-supabase.sql</code> from the Nexus download in that project's SQL Editor.</li>
          <li>In Nexus: Settings → Home → Home Supabase, paste the project URL and its anon key, then <b>Set up</b> on the first computer.</li>
          <li>On their other computers: paste the same <b>home key</b> (Show the home key on the first one) and press <b>Join</b>.</li>
          <li>"Check my database" tells them what's missing. Their Nexus account sign-in still uses our project.</li>
        </ol></div>
      ${v.versions && Object.keys(v.versions).length ? `<div class="card"><h3 style="margin-top:0">Versions</h3><p class="muted">${Object.entries(v.versions).map(([k, n]) => `${esc(k || '?')}: ${n}`).join(' · ')}</p></div>` : ''}`, { cards: false });
    document.querySelectorAll('[data-hmstage]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      const { error: er } = await sb.from('feature_flags').upsert({ key: 'smart_home', stage: b.dataset.hmstage, title: 'Smart home (Home Assistant)', min_version: '4.5.0', updated_at: new Date().toISOString() }, { onConflict: 'key' });
      if (er) { b.disabled = false; return toast(er.message, true); }
      toast('Smart home: ' + STAGES.find(x => x[0] === b.dataset.hmstage)[1]); paint();
    });
  }
  P.home = async () => paint();
})();
