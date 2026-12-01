// Apoji Admin 3.5.1: Team Files. Browse, search and download the team's Dropbox folder (Apoji Team Files) right here.
// The page talks to the team-files server function; the Dropbox keys stay on the server and downloads are short-lived
// links, so nothing private sits in the page. (Menu order for Nexus's agents is in v35.js.)
(function () {
  const { sb, $, esc, ago, toast } = NX;
  const A = NX.A, P = NX.pages;
  const TF = { path: '', q: '', list: null, err: '', busy: false };
  const size = n => !n ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
  const ICON = e => e.kind === 'folder' ? 'folders' : /\.(png|jpe?g|gif|webp|svg|heic)$/i.test(e.name) ? 'image' : /\.(zip|dmg|exe|pkg)$/i.test(e.name) ? 'archive' : /\.(sql|js|ts|json|html|css|md|py|swift)$/i.test(e.name) ? 'terminal' : /\.(mp4|mov|m4v)$/i.test(e.name) ? 'camera' : 'doc';
  async function call(body) {
    const { data, error } = await sb.functions.invoke('team-files', { body });
    if (error) throw new Error(/Failed to send|non-2xx|404|not found/i.test(error.message) ? 'The team-files server function isn\'t deployed yet: supabase functions deploy team-files --no-verify-jwt' : error.message);
    if (!data?.ok) throw new Error(data?.message || data?.error || 'Dropbox didn\'t answer.');
    return data;
  }
  async function load() {
    TF.busy = true; TF.err = ''; paint();
    try { const r = TF.q ? await call({ action: 'search', q: TF.q }) : await call({ action: 'list', path: TF.path }); TF.list = r.entries; if (!TF.q) TF.path = r.path; }
    catch (e) { TF.err = e.message; TF.list = []; }
    TF.busy = false; paint();
  }
  function crumbs() {
    const parts = TF.path ? TF.path.split('/') : [];
    return `<div class="tf-crumbs"><button data-tfgo="">Apoji Team Files</button>${parts.map((p, i) => `<span>/</span><button data-tfgo="${esc(parts.slice(0, i + 1).join('/'))}">${esc(p)}</button>`).join('')}</div>`;
  }
  function paint() {
    if (A.tab !== 'files') return;
    const list = TF.list || [];
    NX.main(`<h1>📁 Team Files</h1><p>The team's Dropbox folder. Open folders, search everything, and download any file (download links last a few hours).</p>
      <div class="card"><div class="row tf-bar"><input class="field" id="tfQ" placeholder="Search every file and folder" value="${esc(TF.q)}" style="flex:1;min-width:200px">${TF.q ? '<button class="btn ghost" id="tfClear">Clear</button>' : ''}<button class="btn" id="tfRefresh">↻</button></div>
        ${TF.q ? `<p class="muted" style="margin:8px 0 0">Results for “${esc(TF.q)}”</p>` : crumbs()}
        ${TF.err ? `<div class="banner" style="margin-top:10px">${esc(TF.err)}</div>` : ''}
        ${TF.busy ? '<div style="padding:20px"><span class="spinner"></span></div>' : `<div class="tf-list">${TF.path && !TF.q ? '<button class="tf-row up" data-tfgo=".."><span class="tf-ic">↰</span><b>Up a folder</b></button>' : ''}
          ${list.map(e => `<div class="tf-row ${e.kind}" ${e.kind === 'folder' ? `data-tfgo="${esc(e.path)}" role="button" tabindex="0"` : ''}><span class="tf-ic">${NX.icon?.(ICON(e)) || ''}</span><b>${esc(e.name)}</b>
            <small class="muted">${TF.q ? esc(e.path.split('/').slice(0, -1).join(' / ') || 'Apoji Team Files') : ''}</small><span class="sp"></span>
            <small class="muted">${e.kind === 'file' ? esc(size(e.size)) + (e.modified ? ' · ' + esc(ago(e.modified)) : '') : ''}</small>
            ${e.kind === 'file' ? `<button class="btn sm" data-tfdl="${esc(e.path)}">Download</button>` : ''}</div>`).join('') || (TF.err ? '' : '<p class="muted" style="padding:10px">Nothing here.</p>')}</div>`}</div>`, { cards: false });
    $('tfQ').onkeydown = e => { if (e.key === 'Enter') { TF.q = e.target.value.trim(); load(); } };
    $('tfClear')?.addEventListener('click', () => { TF.q = ''; load(); });
    $('tfRefresh').onclick = () => load();
    $('main').onclick = async e => {
      const g = e.target.closest('[data-tfgo]'); const d = e.target.closest('[data-tfdl]');
      if (d) { d.disabled = true; try { const r = await call({ action: 'link', path: d.dataset.tfdl }); const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.download = r.name || ''; a.click(); toast('Downloading ' + (r.name || 'the file')); } catch (er) { toast(er.message, true); } d.disabled = false; return; }
      if (g) { const v = g.dataset.tfgo; TF.q = ''; TF.path = v === '..' ? TF.path.split('/').slice(0, -1).join('/') : v; load(); }
    };
  }
  P.files = async () => { paint(); load(); };
})();
