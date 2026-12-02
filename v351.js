// Apoji Admin 3.5.1: Team Files. Browse, search and download the team's Dropbox folder (Apoji Team Files) right here.
// The page talks to the team-files server function; the Dropbox keys stay on the server and downloads are short-lived
// links, so nothing private sits in the page. (Menu order for Nexus's agents is in v35.js.)
// 3.6.0: high-admins and the Owner can upload (button or drag-and-drop, with progress), make folders, rename, move and
// delete (to Dropbox's deleted files, so it can be restored there). Everyone else stays read-only.
(function () {
  const { sb, $, esc, ago, toast } = NX;
  const A = NX.A, P = NX.pages;
  const TF = { path: '', q: '', list: null, err: '', busy: false, canEdit: false, ups: [], replace: false };
  const MAX_UP = 150 * 1024 * 1024;
  // a one-line question (Electron has no built-in prompt box)
  const ask = (title, label, value = '') => new Promise(resolve => {
    const { el, close } = NX.modal(`<h3>${esc(title)}</h3><p class="muted" style="margin-top:0">${esc(label)}</p><input class="field" id="tfAsk" style="width:100%" value="${esc(value)}">
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-ok>OK</button></div>`);
    const inp = el.querySelector('#tfAsk'); setTimeout(() => { inp.focus(); inp.select(); }, 30);
    const done = v => { close(); resolve(v); };
    el.querySelector('[data-ok]').onclick = () => done(inp.value.trim());
    el.querySelector('[data-x]').onclick = () => done(null);
    inp.onkeydown = e => { if (e.key === 'Enter') done(inp.value.trim()); if (e.key === 'Escape') done(null); };
  });
  const size = n => !n ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
  const ICON = e => e.kind === 'folder' ? 'folders' : /\.(png|jpe?g|gif|webp|svg|heic)$/i.test(e.name) ? 'image' : /\.(zip|dmg|exe|pkg)$/i.test(e.name) ? 'archive' : /\.(sql|js|ts|json|html|css|md|py|swift)$/i.test(e.name) ? 'terminal' : /\.(mp4|mov|m4v)$/i.test(e.name) ? 'camera' : 'doc';
  async function call(body) {
    // 3.7.0: never spin forever (a slow or missing function used to leave only a spinner)
    const { data, error } = await Promise.race([sb.functions.invoke('team-files', { body }), new Promise(r => setTimeout(() => r({ error: { message: 'Dropbox took too long to answer. Press ↻ to try again.' } }), 25000))]);
    if (error) throw new Error(/Failed to send|non-2xx|404|not found/i.test(error.message) ? 'The team-files server function isn\'t deployed yet: supabase functions deploy team-files --no-verify-jwt' : error.message);
    if (!data?.ok) throw new Error(data?.message || data?.error || 'Dropbox didn\'t answer.');
    return data;
  }
  async function load() {
    TF.busy = true; TF.err = ''; paint();
    try { const r = TF.q ? await call({ action: 'search', q: TF.q }) : await call({ action: 'list', path: TF.path }); TF.list = r.entries; if (!TF.q) { TF.path = r.path; TF.canEdit = !!r.canEdit; } }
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
      <div class="card"><div class="row tf-bar"><input class="field" id="tfQ" placeholder="Search every file and folder" value="${esc(TF.q)}" style="flex:1;min-width:200px">${TF.q ? '<button class="btn ghost" id="tfClear">Clear</button>' : ''}<button class="btn" id="tfRefresh">↻</button>${TF.canEdit && !TF.q ? '<button class="btn" id="tfUp">⬆ Upload</button><button class="btn ghost" id="tfMk">New folder</button><input type="file" id="tfFile" multiple hidden>' : ''}</div>
        ${TF.q ? `<p class="muted" style="margin:8px 0 0">Results for “${esc(TF.q)}”</p>` : crumbs()}
        ${TF.canEdit && !TF.q ? `<div class="tf-drop" id="tfDrop">Drop files here to upload them to <b>${esc(TF.path || 'Apoji Team Files')}</b> (up to 150 MB each) <label class="tf-rep"><input type="checkbox" id="tfRep" ${TF.replace ? 'checked' : ''}> Replace files with the same name</label></div>` : ''}
        ${TF.ups.length ? `<div class="tf-ups">${TF.ups.map(u => `<div class="tf-up ${u.state}"><b>${esc(u.name)}</b><span class="tf-pbar"><i style="width:${u.pct}%"></i></span><small>${u.state === 'done' ? 'Uploaded' : u.state === 'err' ? esc(u.err) : u.pct + '%'}</small></div>`).join('')}</div>` : ''}
        ${TF.err ? `<div class="banner" style="margin-top:10px">${esc(TF.err)}</div>` : ''}
        ${TF.busy ? '<div style="padding:20px"><span class="spinner"></span></div>' : `<div class="tf-list">${TF.path && !TF.q ? '<button class="tf-row up" data-tfgo=".."><span class="tf-ic">↰</span><b>Up a folder</b></button>' : ''}
          ${list.map(e => `<div class="tf-row ${e.kind}" ${e.kind === 'folder' ? `data-tfgo="${esc(e.path)}" role="button" tabindex="0"` : ''}><span class="tf-ic">${NX.icon?.(ICON(e)) || ''}</span><b>${esc(e.name)}</b>
            <small class="muted">${TF.q ? esc(e.path.split('/').slice(0, -1).join(' / ') || 'Apoji Team Files') : ''}</small><span class="sp"></span>
            <small class="muted">${e.kind === 'file' ? esc(size(e.size)) + (e.modified ? ' · ' + esc(ago(e.modified)) : '') : ''}</small>
            ${e.kind === 'file' ? `<button class="btn sm" data-tfdl="${esc(e.path)}">Download</button>` : ''}${TF.canEdit ? `<span class="tf-acts"><button class="btn sm ghost" data-tfren="${esc(e.path)}" title="Rename">Rename</button><button class="btn sm ghost" data-tfmv="${esc(e.path)}" title="Move to another folder">Move</button><button class="btn sm ghost danger" data-tfdel="${esc(e.path)}" title="Delete (restorable in Dropbox)">Delete</button></span>` : ''}</div>`).join('') || (TF.err ? '' : '<p class="muted" style="padding:10px">Nothing here.</p>')}</div>`}</div>`, { cards: false });
    $('tfQ').onkeydown = e => { if (e.key === 'Enter') { TF.q = e.target.value.trim(); load(); } };
    $('tfClear')?.addEventListener('click', () => { TF.q = ''; load(); });
    $('tfRefresh').onclick = () => load();
    if (TF.canEdit && !TF.q) {
      $('tfUp').onclick = () => $('tfFile').click();
      $('tfFile').onchange = e => { upload([...e.target.files]); e.target.value = ''; };
      $('tfRep').onchange = e => { TF.replace = e.target.checked; };
      $('tfMk').onclick = async () => { const n = await ask('New folder', 'Folder name'); if (!n) return; try { await call({ action: 'mkdir', path: TF.path, name: n }); toast('Folder made'); load(); } catch (er) { toast(er.message, true); } };
      const drop = $('tfDrop'), main = $('main');
      main.ondragover = e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); drop?.classList.add('on'); };
      main.ondragleave = e => { if (e.target === main || e.target === drop) drop?.classList.remove('on'); };
      main.ondrop = e => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); drop?.classList.remove('on'); upload([...e.dataTransfer.files]); };
    }
    $('main').onclick = async e => {
      const rn = e.target.closest('[data-tfren]'), mv = e.target.closest('[data-tfmv]'), dl = e.target.closest('[data-tfdel]');
      if (rn || mv || dl) { e.stopPropagation(); const p = (rn || mv || dl).dataset[rn ? 'tfren' : mv ? 'tfmv' : 'tfdel'], base = p.split('/').pop(), dir = p.split('/').slice(0, -1).join('/');
        try {
          if (rn) { const n = await ask('Rename', 'New name', base); if (!n || n === base) return; await call({ action: 'move', from: p, to: (dir ? dir + '/' : '') + n }); toast('Renamed'); }
          if (mv) { const to = await ask('Move to', 'Folder inside Apoji Team Files, like Version Files/Nexus (empty = the top)', dir); if (to == null) return; await call({ action: 'move', from: p, to: (to.replace(/^\/+|\/+$/g, '') ? to.replace(/^\/+|\/+$/g, '') + '/' : '') + base }); toast('Moved'); }
          if (dl) { if (!confirm(`Delete ${base}? It goes to Dropbox's deleted files, where it can be restored.`)) return; await call({ action: 'delete', path: p }); toast('Deleted (restorable in Dropbox)'); }
          load();
        } catch (er) { toast(er.message, true); }
        return; }
      const g = e.target.closest('[data-tfgo]'); const d = e.target.closest('[data-tfdl]');
      if (d) { d.disabled = true; try { const r = await call({ action: 'link', path: d.dataset.tfdl }); const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.download = r.name || ''; a.click(); toast('Downloading ' + (r.name || 'the file')); } catch (er) { toast(er.message, true); } d.disabled = false; return; }
      if (g) { const v = g.dataset.tfgo; TF.q = ''; TF.path = v === '..' ? TF.path.split('/').slice(0, -1).join('/') : v; load(); }
    };
  }
  // uploads go straight from this browser to Dropbox through a one-time link from the server function
  async function upload(files) {
    const here = TF.path;
    for (const f of files) {
      const u = { name: f.name, pct: 0, state: 'go', err: '' }; TF.ups.unshift(u); TF.ups = TF.ups.slice(0, 8); paint();
      try {
        if (f.size > MAX_UP) throw new Error('Over 150 MB');
        const { url } = await call({ action: 'upload_link', path: here, name: f.name, replace: TF.replace });
        await new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('POST', url); x.setRequestHeader('Content-Type', 'application/octet-stream');
          x.upload.onprogress = ev => { if (ev.lengthComputable) { u.pct = Math.round(ev.loaded / ev.total * 100); const bar = document.querySelector('.tf-up.go i'); if (bar && u === TF.ups[0]) { bar.style.width = u.pct + '%'; bar.parentElement.nextElementSibling.textContent = u.pct + '%'; } } };
          x.onload = () => x.status < 300 ? res() : rej(new Error('Dropbox said ' + x.status)); x.onerror = () => rej(new Error('Upload failed')); x.send(f); });
        u.state = 'done'; u.pct = 100;
      } catch (er) { u.state = 'err'; u.err = er.message; }
      paint();
    }
    if (TF.path === here) load();
  }
  P.files = async () => { paint(); load(); };
})();
