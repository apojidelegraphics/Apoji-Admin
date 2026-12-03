// Apoji Admin 3.7.0:
//   • 📰 News: write Apoji News articles (the site is Nexus-28/news/, where What's New lives now). Drafts, publish now or
//     later, pin, tie an article to a Nexus version (its "full story"), pictures and videos (uploaded to the "news"
//     bucket), a live preview, and "Tell Nexus users" (a broadcast). Needs nexus-v4.6.0.sql.
//   • ✦ Gladius & Monra: the prompts and daily limits for Gladius o28 (Apoji News, free Nexus key, 55 a day) and Monra
//     (here), with history and restore. The Owner and the prompt editors change them.
//   • Monra '28: the operations AI (the old Mexel Assistant), the ◈ button at the bottom right of every page. It reads
//     Nexus's live state on the server and Mexel's (orders, sales, promotions, shifts) through your own aARgon3 sign-in.
(function () {
  const { sb, $, esc, ago, toast } = NX;
  const A = NX.A, P = NX.pages;
  const SITE = 'https://apojidelegraphics.github.io/Nexus-28/news/';
  const md = t => window.NexusMarkdown ? window.NexusMarkdown.render(t) : `<p>${esc(t)}</p>`;
  const sqlHint = m => /admin_article|articles|ai_prompts|admin_ai_prompt|42883|42P01|PGRST20/.test(m || '') ? 'Run nexus-v4.6.0.sql (Nexus repo) in the Nexus Supabase project first.' : m;
  const CATS = ['News', 'Launch', 'Story', 'Announcement', 'Update log', 'Behind the scenes'];
  const words = s => String(s || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  const localDT = d => { const x = new Date(d || Date.now()); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  const stateOf = a => a.status !== 'published' ? 'draft' : new Date(a.publish_at) > new Date() ? 'scheduled' : 'live';
  const PILL = { draft: ['p-pending', 'DRAFT'], scheduled: ['p-approved', 'SCHEDULED'], live: ['p-approved', 'LIVE'] };
  // keep scripts and inline handlers out of the preview (the site does the same)
  const safeHtml = html => { const t = document.createElement('template'); t.innerHTML = String(html || ''); t.content.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach(n => n.remove()); t.content.querySelectorAll('*').forEach(n => { for (const at of [...n.attributes]) if (/^on/i.test(at.name) || /^\s*javascript:/i.test(at.value)) n.removeAttribute(at.name); }); return t.innerHTML; };

  // =========================================================== 📰 News
  const N = { list: null, err: '', q: '', f: 'all', ed: null, dirty: false };
  async function loadNews() {
    const { data, error } = await sb.from('articles').select('id,num,slug,title,summary,body,images,category,tags,pinned,status,publish_at,reading_minutes,version,author,updated_at').order('publish_at', { ascending: false }).limit(500);
    N.err = error ? sqlHint(error.message) : ''; N.list = data || [];
  }
  function listView() {
    const all = N.list || [], q = N.q.toLowerCase();
    const shown = all.filter(a => (N.f === 'all' || stateOf(a) === N.f) && (!q || `${a.title} ${a.summary} ${a.category} ${a.version || ''} ${a.num}`.toLowerCase().includes(q)));
    const n = k => all.filter(a => stateOf(a) === k).length;
    NX.main(`<h1>📰 News</h1><p>Articles for <a href="${SITE}" target="_blank" rel="noopener">Apoji News</a>. Nexus updates show up there on their own (from each release); these are the stories, launches and announcements around them.</p>
      ${N.err ? `<div class="banner">${esc(N.err)}</div>` : ''}
      <div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><input class="field" id="nwQ" placeholder="Search articles" value="${esc(N.q)}" style="flex:1;min-width:180px">
        <span class="nw-chips">${[['all', 'All', all.length], ['live', 'Live', n('live')], ['scheduled', 'Scheduled', n('scheduled')], ['draft', 'Drafts', n('draft')]].map(([k, l, c]) => `<button class="btn sm ${N.f === k ? 'primary' : 'ghost'}" data-nwf="${k}">${l} · ${c}</button>`).join('')}</span>
        <button class="btn primary" id="nwNew">＋ New article</button></div>
        <div class="nw-list">${shown.map(a => { const s = stateOf(a); return `<div class="nw-row" data-nwed="${esc(a.id)}" role="button" tabindex="0">
          <span class="pill ${PILL[s][0]}">${PILL[s][1]}</span>${a.pinned ? '<span title="Pinned">📌</span>' : ''}<b>${esc(a.title)}</b><span class="sp"></span>
          <small class="muted">${a.num ? '#' + a.num + ' · ' : ''}${esc(a.category)}${a.version ? ' · v' + esc(a.version) : ''} · ${new Date(a.publish_at).toLocaleDateString()}</small></div>`; }).join('') || '<p class="muted" style="padding:10px">No articles here yet.</p>'}</div></div>`, { cards: false });
    $('nwQ').oninput = e => { N.q = e.target.value; clearTimeout(N.qt); N.qt = setTimeout(listView, 200); };
    $('nwNew').onclick = () => openEditor(null);
    $('main').onclick = e => { const f = e.target.closest('[data-nwf]'); if (f) { N.f = f.dataset.nwf; return listView(); } const r = e.target.closest('[data-nwed]'); if (r) openEditor(N.list.find(a => a.id === r.dataset.nwed)); };
    $('main').onkeydown = e => { if (e.key === 'Enter') { const r = e.target.closest('[data-nwed]'); if (r) openEditor(N.list.find(a => a.id === r.dataset.nwed)); } };
  }
  function openEditor(a) {
    N.ed = a ? JSON.parse(JSON.stringify(a)) : { title: '', slug: '', summary: '', body: '<p></p>', images: [], category: 'News', tags: [], pinned: false, status: 'draft', publish_at: new Date().toISOString(), version: '', author: A.profile?.username || '' };
    N.dirty = false; editorView();
  }
  function editorView() {
    const a = N.ed, s = a.id ? stateOf(a) : 'draft';
    NX.main(`<div class="row" style="align-items:center;gap:8px;flex-wrap:wrap"><button class="btn ghost" id="nwBack">← All articles</button><h1 style="margin:0;flex:1">${a.id ? 'Edit article' : 'New article'}</h1>
        ${a.id ? `<span class="pill ${PILL[s][0]}">${PILL[s][1]}</span>` : ''}${a.id && s !== 'draft' ? `<a class="btn ghost" href="${SITE}#/a/${encodeURIComponent(a.slug)}" target="_blank" rel="noopener">View on the site ↗</a>` : ''}</div>
      <div class="nw-ed">
        <div class="card nw-form">
          <label>Title<input class="field" id="nwTitle" maxlength="200" value="${esc(a.title)}" placeholder="Nexus '28 4.6.0: …"></label>
          <label>Short summary <small class="muted">(the list, RSS and Gladius's archive view)</small><textarea class="field" id="nwSum" rows="2" maxlength="600">${esc(a.summary)}</textarea></label>
          <div class="nw-grid">
            <label>Category<input class="field" id="nwCat" list="nwCats" value="${esc(a.category)}"><datalist id="nwCats">${CATS.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
            <label>Nexus version <small class="muted">(its full story)</small><input class="field" id="nwVer" placeholder="e.g. 4.6.0" value="${esc(a.version || '')}"></label>
            <label>Tags <small class="muted">(commas)</small><input class="field" id="nwTags" value="${esc((a.tags || []).join(', '))}"></label>
            <label>Author<input class="field" id="nwAuth" maxlength="60" value="${esc(a.author || '')}"></label>
            <label>Web address<input class="field" id="nwSlug" placeholder="made from the title" value="${esc(a.slug || '')}"></label>
            <label>Publish at <small class="muted">(later = scheduled)</small><input class="field" type="datetime-local" id="nwAt" value="${localDT(a.publish_at)}"></label>
          </div>
          <label class="as-row"><input type="checkbox" id="nwPin" ${a.pinned ? 'checked' : ''}><span>Pin it to the top of Apoji News</span></label>
          <h3 style="margin:14px 0 6px">Pictures & videos <small class="muted">(shown above the article)</small></h3>
          <div id="nwImgs">${(a.images || []).map((im, i) => `<div class="nw-img" data-i="${i}">${im.type === 'video' ? `<video src="${esc(im.url)}" muted preload="metadata"></video>` : `<img src="${esc(im.url)}" alt="">`}
            <div class="nw-img-f"><input class="field" data-k="caption" placeholder="Caption" value="${esc(im.caption || '')}"><input class="field" data-k="alt" placeholder="Description (for screen readers)" value="${esc(im.alt || '')}"></div><button class="btn sm ghost danger" data-rmimg="${i}">✕</button></div>`).join('')}</div>
          <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" id="nwUp">⬆ Upload a picture or video</button><input type="file" id="nwFile" accept="image/*,video/mp4,video/webm,video/quicktime" hidden><button class="btn ghost" id="nwLink">Add by link</button></div>
          <h3 style="margin:14px 0 6px">Article</h3>
          <div class="nw-tools">${[['h2', 'Heading'], ['h3', 'Subheading'], ['b', 'Bold'], ['i', 'Italic'], ['a', 'Link'], ['ul', 'List'], ['quote', 'Quote'], ['img', 'Picture in text']].map(([k, l]) => `<button class="btn sm ghost" data-tool="${k}">${l}</button>`).join('')}</div>
          <textarea class="field nw-body" id="nwBody" spellcheck="true">${esc(a.body)}</textarea>
          <small class="muted" id="nwCount"></small>
        </div>
        <div class="card nw-prev"><div class="row"><b style="flex:1">Preview</b><small class="muted">how it reads on Apoji News</small></div><div id="nwPrev" class="nw-prev-body"></div></div>
      </div>
      <div class="nw-bar">${a.id ? '<button class="btn ghost danger" id="nwDel">Delete</button>' : ''}<span class="sp"></span>
        ${a.id && s !== 'draft' ? '<button class="btn ghost" id="nwNotify">📡 Tell Nexus users</button><button class="btn ghost" id="nwEmailF">✉ Email followers</button>' : ''}
        <button class="btn" id="nwDraft">${s === 'draft' ? 'Save draft' : 'Move to drafts'}</button><button class="btn primary" id="nwPub">${s === 'draft' ? (new Date(a.publish_at) > new Date() ? 'Schedule' : 'Publish') : 'Save'}</button></div>`, { cards: false });
    const read = () => {
      a.title = $('nwTitle').value.trim(); a.summary = $('nwSum').value.trim(); a.category = $('nwCat').value.trim() || 'News'; a.version = $('nwVer').value.trim().replace(/^v/i, '');
      a.tags = $('nwTags').value.split(',').map(x => x.trim()).filter(Boolean).slice(0, 12); a.author = $('nwAuth').value.trim(); a.slug = slugify($('nwSlug').value || a.title);
      a.publish_at = new Date($('nwAt').value || Date.now()).toISOString(); a.pinned = $('nwPin').checked; a.body = $('nwBody').value;
      document.querySelectorAll('.nw-img').forEach(el => { const im = a.images[+el.dataset.i]; if (im) el.querySelectorAll('[data-k]').forEach(f => { im[f.dataset.k] = f.value; }); });
    };
    const preview = () => { read(); $('nwPrev').innerHTML = `<h2>${esc(a.title || 'Untitled')}</h2><p class="muted"><i>${esc(a.category)} · ${new Date(a.publish_at).toLocaleDateString()} · ${Math.max(1, Math.round(words(a.body) / 220))} min read</i></p>${(a.images || []).map(im => im.type === 'video' ? `<video src="${esc(im.url)}" controls></video>` : `<img src="${esc(im.url)}" alt="">`).join('')}${safeHtml(a.body)}`; $('nwCount').textContent = `${words(a.body)} words · about ${Math.max(1, Math.round(words(a.body) / 220))} min read`; };
    preview();
    $('main').oninput = () => { N.dirty = true; clearTimeout(N.pt); N.pt = setTimeout(preview, 250); };
    $('nwVer').value || !a.id || 0;
    $('nwBack').onclick = async () => { if (N.dirty && !confirm('Leave without saving?')) return; await loadNews(); listView(); };
    const wrap = (before, after = '', ph = '') => { const t = $('nwBody'), s0 = t.selectionStart, s1 = t.selectionEnd, sel = t.value.slice(s0, s1) || ph; t.setRangeText(before + sel + after, s0, s1, 'end'); t.focus(); N.dirty = true; preview(); };
    $('main').onclick = async e => {
      const tool = e.target.closest('[data-tool]');
      if (tool) {
        const k = tool.dataset.tool;
        if (k === 'h2') return wrap('<h2>', '</h2>\n', 'Heading'); if (k === 'h3') return wrap('<h3>', '</h3>\n', 'Subheading'); if (k === 'b') return wrap('<strong>', '</strong>', 'bold'); if (k === 'i') return wrap('<em>', '</em>', 'italic');
        if (k === 'ul') return wrap('<ul>\n  <li>', '</li>\n</ul>\n', 'First point'); if (k === 'quote') return wrap('<blockquote>', '</blockquote>\n', 'A quote');
        if (k === 'a') { const u = await ask('Link', 'Web address (https://…)', 'https://'); if (u && /^https?:\/\//.test(u)) wrap(`<a href="${esc(u)}" target="_blank" rel="noopener">`, '</a>', 'link text'); return; }
        if (k === 'img') { const f = await pick(); if (f) { const url = await upload(f); if (url) wrap(/^video/.test(f.type) ? `<video src="${esc(url)}" controls></video>\n` : `<img src="${esc(url)}" alt="">\n`); } return; }
      }
      const rm = e.target.closest('[data-rmimg]'); if (rm) { read(); a.images.splice(+rm.dataset.rmimg, 1); N.dirty = true; return editorView(); }
      if (e.target.id === 'nwUp') { const f = await pick(); if (f) { const url = await upload(f); if (url) { read(); a.images.push({ url, type: /^video/.test(f.type) ? 'video' : 'image', alt: '', caption: '' }); N.dirty = true; editorView(); } } return; }
      if (e.target.id === 'nwLink') { const u = await ask('Add by link', 'Picture or video address (https://…)', 'https://'); if (u && /^https:\/\//.test(u)) { read(); a.images.push({ url: u, type: /\.(mp4|webm|mov)(\?|$)/i.test(u) ? 'video' : 'image', alt: '', caption: '' }); N.dirty = true; editorView(); } return; }
      if (e.target.id === 'nwDraft' || e.target.id === 'nwPub') return save(e.target.id === 'nwPub' ? 'published' : 'draft', e.target);
      if (e.target.id === 'nwEmailF') return NX.newsEmail?.(a);   // 3.8.0 (v380.js)
      if (e.target.id === 'nwDel') { if (!confirm(`Delete "${a.title}"? It's gone from Apoji News at once. This can't be undone.`)) return; const { error } = await sb.rpc('admin_article_delete', { p_id: a.id }); if (error) return toast(sqlHint(error.message), true); toast('Deleted'); N.dirty = false; await loadNews(); return listView(); }
      if (e.target.id === 'nwNotify') {
        if (!confirm(`Send a notification to every Nexus user about "${a.title}"?`)) return;
        const at = new Date(Math.max(Date.now(), Date.parse(a.publish_at) || 0));
        const { error } = await sb.from('broadcasts').insert({ title: ('📰 ' + a.title).slice(0, 80), body: (a.summary || 'New on Apoji News').slice(0, 300), url: SITE + '#/a/' + encodeURIComponent(a.slug), audience: 'all', max_version: '', desktop: true, phone: true, send_at: at.toISOString(), expires_at: new Date(at.getTime() + 3 * 864e5).toISOString(), created_by: A.user.id });
        return error ? toast(error.message, true) : toast('Sent. Nexus users see it within a few minutes.');
      }
    };
    async function save(status, btn) {
      read(); if (!a.title) return toast('Give it a title first.', true);
      if (a.version && !/^\d+\.\d+\.\d+$/.test(a.version)) return toast('The version looks like 4.6.0.', true);
      btn.disabled = true;
      const { data, error } = await sb.rpc('admin_article_save', { p: { ...a, status, reading_minutes: Math.max(1, Math.round(words(a.body) / 220)) } });
      btn.disabled = false; if (error) return toast(sqlHint(error.message), true);
      N.ed = data; N.dirty = false; await loadNews();
      toast(status === 'draft' ? 'Saved as a draft' : stateOf(data) === 'scheduled' ? `Scheduled for ${new Date(data.publish_at).toLocaleString()}` : 'Published on Apoji News'); editorView();
    }
  }
  const pick = () => new Promise(res => { const f = $('nwFile'); f.value = ''; f.onchange = () => res(f.files[0] || null); f.click(); });
  async function upload(f) {
    if (f.size > 50 * 1024 * 1024) { toast('Pictures and videos up to 50 MB.', true); return null; }
    const path = `${new Date().toISOString().slice(0, 7)}/${Date.now().toString(36)}-${slugify(f.name.replace(/\.[^.]+$/, '')) || 'file'}.${(f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    toast('Uploading…');
    const { error } = await sb.storage.from('news').upload(path, f, { contentType: f.type, upsert: false });
    if (error) { toast(/bucket|not found/i.test(error.message) ? 'Run nexus-v4.6.0.sql first (it makes the news bucket).' : error.message, true); return null; }
    return sb.storage.from('news').getPublicUrl(path).data.publicUrl;
  }
  const ask = (title, label, value = '') => new Promise(resolve => {
    const { el, close } = NX.modal(`<h3>${esc(title)}</h3><p class="muted" style="margin-top:0">${esc(label)}</p><input class="field" id="nwAsk" style="width:100%" value="${esc(value)}"><div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-ok>OK</button></div>`);
    const i = el.querySelector('#nwAsk'); setTimeout(() => i.focus(), 30); const done = v => { close(); resolve(v); };
    el.querySelector('[data-ok]').onclick = () => done(i.value.trim()); el.querySelector('[data-x]').onclick = () => done(null); i.onkeydown = e => { if (e.key === 'Enter') done(i.value.trim()); };
  });
  P.news = async () => { NX.main('<h1>📰 News</h1><div style="padding:20px"><span class="spinner"></span></div>', { cards: false }); await loadNews(); if (A.tab === 'news') listView(); };

  // =========================================================== ✦ AI assistants (Gladius, Monra, Synthara)
  const G = { data: null, sel: 'gladius_single', draft: {} };
  const ABOUT = { gladius_single: 'Apoji News · reading one post. Its daily limit counts every Gladius question (per person).', gladius_all: 'Apoji News · Archive Intelligence (all posts). Its daily limit is for signed-in readers (110 by default; everyone else gets the one-article limit).', gladius_chronos: 'Apoji News · the Chronos Tacticus button (added to the mode prompt).', gladius_legio: 'Apoji News · the Legio Archivum button.', gladius_senatus: 'Apoji News · the Senatus Sapiens button.', monra: 'Apoji Admin · Monra, the ◈ button. No daily limit: it\'s for staff.' };
  const NOLIMIT = { monra: 'No daily limit (staff)' };
  async function siteAi() {
    const { data, error } = await sb.rpc('admin_ai_prompts');
    if (A.tab !== 'siteai') return;
    if (error) return NX.main(`<h1>✦ AI assistants</h1><div class="banner">${esc(sqlHint(error.message))}</div>`, { cards: false });
    G.data = data; const list = data.prompts || [], cur = list.find(p => p.name === G.sel) || list[0]; if (!cur) return NX.main('<h1>✦ AI assistants</h1><p class="muted">No prompts yet. Run nexus-v4.6.0.sql.</p>', { cards: false });
    if (G.sel !== '__synthara') G.sel = cur.name; const draft = G.draft[cur.name] ?? cur.prompt, use = data.usage_today || {};
    NX.main(`<h1>✦ AI assistants</h1><p>The AIs that aren't Nexus agents: Gladius o28 on Apoji News, Monra here in Apoji Admin and Synthara in aARgon3 (its settings live in aARgon3; you change them here through your aARgon3 sign-in). They answer on the free Nexus key with free models. Changes reach them right away.</p>
      <div class="hm-tiles"><div class="hm-tile"><b>${use.gladius || 0}</b><span>Gladius questions today</span></div><div class="hm-tile"><b>${use.monra || 0}</b><span>Monra questions today</span></div></div>
      <div class="notes"><nav>${list.filter(p => !/^synthara/.test(p.name)).map(p => `<button class="nitem ${p.name === cur.name && G.sel !== '__synthara' ? 'on' : ''}" data-ai="${esc(p.name)}"><b>${esc(p.title || p.name)}</b><small class="muted">${p.daily_limit != null ? p.daily_limit + ' a day · ' : NOLIMIT[p.name] ? 'no limit · ' : ''}${p.versions} earlier version${p.versions === 1 ? '' : 's'}</small></button>`).join('')}<button class="nitem ${G.sel === '__synthara' ? 'on' : ''}" data-ai="__synthara"><b>Synthara v28 Jubilance</b><small class="muted">aARgon3 · staff &amp; customers</small></button></nav>
        <section class="card"><h3 style="margin-top:0">${esc(cur.title || cur.name)}</h3><p class="muted">${esc(ABOUT[cur.name] || '')} Last changed ${esc(ago(cur.updated_at))}${cur.updated_by ? ' by @' + esc(cur.updated_by) : ''}.</p>
          ${cur.daily_limit != null ? `<label class="as-row" style="gap:8px">Daily limit <input class="field" type="number" min="0" max="10000" id="aiLimit" value="${cur.daily_limit}" style="width:110px" ${data.can ? '' : 'disabled'}> <small class="muted">questions a day ${cur.name === 'synthara_customer' ? 'per customer' : 'per person'}</small></label>` : NOLIMIT[cur.name] ? `<p class="as-row"><span class="pill p-approved">∞</span> ${esc(NOLIMIT[cur.name])}</p>` : ''}
          <textarea class="field" id="aiText" rows="18" style="width:100%;margin-top:10px;font-family:var(--mono, monospace);font-size:12.5px" ${data.can ? '' : 'readonly'}>${esc(draft)}</textarea>
          <div class="row" style="justify-content:space-between;margin-top:8px"><small class="muted" id="aiLen">${draft.length.toLocaleString()} characters</small>${data.can ? '<span><button class="btn ghost" id="aiReset">Undo changes</button> <button class="btn primary" id="aiSave">Save</button></span>' : '<small class="muted">Only the Owner and the prompt editors can change prompts.</small>'}</div>
          <h4 style="margin:16px 0 6px">Earlier versions</h4><div id="aiHist" class="muted">Loading…</div></section></div>`, { cards: false });
    if (G.sel === '__synthara') syntharaView();
    sb.rpc('admin_ai_prompt_history', { p_name: cur.name }).then(({ data: h }) => { const box = $('aiHist'); if (!box) return; box.innerHTML = (h || []).map(v => `<div class="row" style="gap:8px;padding:6px 0;border-bottom:1px solid var(--line)"><small style="flex:1">${esc(new Date(v.saved_at).toLocaleString())} · ${v.length.toLocaleString()} chars${v.limit != null ? ' · ' + v.limit + '/day' : ''}${v.by ? ' · ' + esc(v.by) : ''}<br><span class="muted">${esc(v.preview)}…</span></small>${data.can ? `<button class="btn sm ghost" data-airestore="${v.id}">Restore</button>` : ''}</div>`).join('') || 'None yet.'; });
    $('main').oninput = e => { if (e.target.id === 'aiText') { G.draft[cur.name] = e.target.value; $('aiLen').textContent = e.target.value.length.toLocaleString() + ' characters'; } };
    $('main').onclick = async e => {
      const s = e.target.closest('[data-ai]'); if (s) { G.sel = s.dataset.ai; G.syMsgs = []; return siteAi(); }
      if (G.sel === '__synthara') return;   // Synthara's own section handles its clicks
      if (e.target.id === 'aiReset') { delete G.draft[cur.name]; return siteAi(); }
      if (e.target.id === 'aiSave') { e.target.disabled = true; const { error: er } = await sb.rpc('admin_ai_prompt_save', { p_name: cur.name, p_prompt: $('aiText').value, p_limit: $('aiLimit') ? +$('aiLimit').value : null }); e.target.disabled = false; if (er) return toast(sqlHint(er.message), true); delete G.draft[cur.name]; toast('Saved. It\'s live now.'); return siteAi(); }
      const r = e.target.closest('[data-airestore]'); if (r) { if (!confirm('Restore this version? The current one is kept in the history.')) return; const { error: er } = await sb.rpc('admin_ai_prompt_restore', { p_id: +r.dataset.airestore }); if (er) return toast(sqlHint(er.message), true); delete G.draft[cur.name]; toast('Restored'); siteAi(); }
    };
  }
  P.siteai = async () => { NX.main('<h1>✦ AI assistants</h1><div style="padding:20px"><span class="spinner"></span></div>', { cards: false }); siteAi(); };
  // =========================================================== Synthara (3.7.1, for aARgon3 2.7)
  // Synthara lives in aARgon3: its settings are aARgon3's (Settings → Synthara in the terminal) and it answers through
  // aARgon3's own functions on the free Nexus key. Here: the same settings through your aARgon3 sign-in (the aARgon3
  // owner can change them), today's use, and Try Synthara as staff (staff function) or as a customer (checkout function).
  const STORE_FN = 'https://yuergfrpfhtcxjkcgjrx.supabase.co/functions/v1', STORE_KEY = 'sb_publishable_tX9wZpRsI3fAlthnz4lQKA_yVdY7768';
  G.syMsgs = []; G.syMode = 'staff';
  async function syntharaView() {
    const sec = $('main').querySelector('.notes > section'); if (!sec) return;
    sec.innerHTML = '<h3 style="margin-top:0">Synthara v28 Jubilance</h3><div style="padding:14px"><span class="spinner"></span></div>';
    let cfg = null, err = '';
    try { cfg = typeof NX.mexel === 'function' ? await NX.mexel('synthara_setup') : null; if (!cfg) err = 'Open the Mexel page once so Apoji Admin can reach aARgon3.'; }
    catch (e) { err = /owner|Owner|only/i.test(e.message) ? 'Only the aARgon3 owner can change Synthara. You can still try it below.' : /Unknown action|older than the app|deploy/i.test(e.message) ? 'aARgon3 hasn\'t got Synthara yet: deploy aARgon3 2.7 (its staff and checkout functions) and run aargon3-2.7.sql.' : e.message; }
    if (G.sel !== '__synthara' || !$('main').contains(sec)) return;
    const c = cfg || {}, today = c.today || {}, can = !!cfg;
    const n = v => typeof v === 'object' && v ? Object.values(v).reduce((a, x) => a + (+x || 0), 0) : (+v || 0);
    sec.innerHTML = `<h3 style="margin-top:0">Synthara v28 Jubilance <small class="muted">· aARgon3</small></h3>
      <p class="muted">The ◈ button in the aARgon3 terminal (staff) and “Ask Synthara” on the store (customers, no sign-in). Free Nexus key, free models. It only ever gets counts and totals (revenue only for managers): no names, emails, order numbers, shifts or redemption details. These are aARgon3's settings, the same as Settings → Synthara in the terminal.</p>
      ${err ? `<div class="banner">${esc(err)}</div>` : ''}
      ${can ? `<div class="hm-tiles" style="margin:8px 0"><div class="hm-tile"><b>${n(today.staff ?? today.synthara ?? 0)}</b><span>staff questions today</span></div><div class="hm-tile"><b>${n(today.customers ?? today.visitors ?? 0)}</b><span>customer questions today</span></div></div>
      <div class="sy-grid">
        <label class="as-row"><input type="checkbox" id="syStaff" ${c.staff !== false ? 'checked' : ''}> On for staff</label>
        <label class="as-row"><input type="checkbox" id="syCust" ${c.customers !== false ? 'checked' : ''}> On for customers</label>
        <label class="as-row" style="gap:8px">Staff: <input class="field" type="number" min="1" max="1000" id="syStaffLim" value="${+c.staff_limit || 100}" style="width:90px"> <small class="muted">a day each</small></label>
        <label class="as-row" style="gap:8px">Customers: <input class="field" type="number" min="1" max="500" id="syCustLim" value="${+c.customer_limit || 20}" style="width:90px"> <small class="muted">a day each</small></label>
      </div>
      <label style="display:block;margin-top:10px"><b>Prompt</b> <small class="muted">(staff and customers)</small><textarea class="field" id="syPrompt" rows="14" style="width:100%;margin-top:6px;font-family:var(--mono, monospace);font-size:12.5px">${esc(c.prompt || c.default_prompt || '')}</textarea></label>
      <label style="display:block;margin-top:10px"><b>Customer note</b> <small class="muted">(added when a customer asks on the store)</small><textarea class="field" id="syCustPrompt" rows="5" style="width:100%;margin-top:6px;font-family:var(--mono, monospace);font-size:12.5px">${esc(c.customer_prompt || c.default_customer_prompt || '')}</textarea></label>
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:8px"><button class="btn ghost" id="syDefault">Use the default prompts</button><button class="btn primary" id="sySave">Save to aARgon3</button></div>` : ''}
      <h4 style="margin:18px 0 6px">Try Synthara</h4><p class="muted" style="margin:0 0 8px">The real thing, with the saved settings. Staff questions count toward your daily limit there.</p>
      <div class="sy-try"><div class="seg sm"><button class="${G.syMode !== 'customer' ? 'on' : ''}" data-symode="staff">As staff</button><button class="${G.syMode === 'customer' ? 'on' : ''}" data-symode="customer">As a customer</button></div>
        <div class="sy-out" id="syOut"><p class="muted">${G.syMode === 'customer' ? 'Try: “Which plan is right for a family of two?”' : 'Try: “How are sales this month, and which plan is most popular?”'}</p></div>
        <form id="syForm" class="row" style="gap:8px"><input class="field" id="syQ" placeholder="Ask Synthara…" style="flex:1" autocomplete="off"><button class="btn primary">Ask</button></form><small class="muted" id="syLeft"></small></div>`;
    sec.onclick = async e => {
      const m = e.target.closest('[data-symode]'); if (m) { G.syMode = m.dataset.symode; G.syMsgs = []; return syntharaView(); }
      if (e.target.id === 'syDefault') { $('syPrompt').value = c.default_prompt || ''; $('syCustPrompt').value = c.default_customer_prompt || ''; return toast('The defaults are in. Save to use them.'); }
      if (e.target.id === 'sySave') {
        e.target.disabled = true;
        try { await NX.mexel('settings_save', { key: 'synthara', value: { staff: $('syStaff').checked, customers: $('syCust').checked, staff_limit: +$('syStaffLim').value, customer_limit: +$('syCustLim').value, prompt: $('syPrompt').value, customer_prompt: $('syCustPrompt').value } }); toast('Saved in aARgon3. Synthara uses it right away.'); }
        catch (er) { toast(er.message, true); }
        e.target.disabled = false;
      }
    };
    $('syForm').onsubmit = e => { e.preventDefault(); const q = $('syQ').value.trim(); if (!q) return; $('syQ').value = ''; trySynthara(q); };
  }
  async function trySynthara(q) {
    const out = $('syOut'); if (!out || G.syBusy) return; G.syBusy = true;
    if (!G.syMsgs.length) out.innerHTML = '';
    G.syMsgs.push({ role: 'user', content: q });
    out.insertAdjacentHTML('beforeend', `<div class="mo-q">${esc(q)}</div><div class="mo-a"><span class="mo-think">Synthara is reading…</span></div>`); const box = out.lastElementChild; out.scrollTop = out.scrollHeight;
    try {
      const staff = G.syMode !== 'customer', { data: s } = await sb.auth.getSession();
      const res = await fetch(`${STORE_FN}/${staff ? 'staff' : 'checkout'}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: STORE_KEY, ...(staff ? { Authorization: 'Bearer ' + s.session?.access_token } : {}) }, body: JSON.stringify({ action: 'synthara', messages: G.syMsgs.slice(-10) }) });
      if (!/event-stream/.test(res.headers.get('content-type') || '')) { const j = await res.json().catch(() => ({})); throw new Error(j.error || j.message || (res.status === 404 ? 'aARgon3\'s functions aren\'t deployed.' : 'Synthara couldn\'t answer (' + res.status + ').')); }
      const left = res.headers.get('X-Synthara-Left'); if (left && $('syLeft')) $('syLeft').textContent = left + ' left today';
      const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '', text = '';
      for (;;) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
        while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith('data:') || line.includes('[DONE]')) continue; try { const t = JSON.parse(line.slice(5)).choices?.[0]?.delta?.content || ''; if (t) { text += t; box.innerHTML = md(text); out.scrollTop = out.scrollHeight; } } catch { /* keep-alive */ } } }
      G.syMsgs.push({ role: 'assistant', content: text }); box.innerHTML = md(text || '_(no answer)_');
    } catch (e) { G.syMsgs.pop(); box.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
    G.syBusy = false;
  }

  // =========================================================== Monra '28
  const MO = { msgs: [], busy: false, el: null, mexel: null, mexelAt: 0 };
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  // Mexel's live state, through the aARgon3 staff function with your own sign-in (cached for 2 minutes)
  async function mexelState() {
    if (MO.mexel && Date.now() - MO.mexelAt < 120e3) return MO.mexel;
    if (typeof NX.mexel !== 'function') return null;
    const get = (a, b) => withTimeout(NX.mexel(a, b), 9000).catch(e => ({ unavailable: String(e.message || e).slice(0, 120) }));
    const from = new Date(Date.now() - 864e5).toISOString(), to = new Date(Date.now() + 7 * 864e5).toISOString();
    const [me, orders, sales, promos, shifts, stats] = await Promise.all([get('me'), get('orders', { q: '' }), get('sales', {}), get('promos', {}), get('shifts', { from, to, everyone: true }), get('stats')]);
    MO.mexel = { today: me?.overview || me?.unavailable || null, orders: Array.isArray(orders) ? orders.slice(0, 40) : orders, sales, promotions: promos, shifts: Array.isArray(shifts) ? shifts.slice(0, 40) : shifts, stats: stats && !stats.unavailable ? stats : undefined }; MO.mexelAt = Date.now();
    return MO.mexel;
  }
  function paintMonra() {
    const box = MO.el.querySelector('.mo-out');
    box.innerHTML = MO.msgs.map(m => m.role === 'user' ? `<div class="mo-q">${esc(m.content)}</div>` : `<div class="mo-a">${m.content ? md(m.content) : '<span class="mo-think">Monra is reading the live state…</span>'}</div>`).join('') ||
      `<div class="mo-hello"><b>Monra '28</b><p class="muted">Operations intelligence for Mexel and Nexus. I read the live state: orders, sales, promotions, shifts, Nexus accounts, chats, feedback, tasks and releases.</p></div>`;
    box.scrollTop = box.scrollHeight;
  }
  async function askMonra(text) {
    if (MO.busy || !text.trim()) return; MO.busy = true;
    MO.msgs.push({ role: 'user', content: text.trim() }, { role: 'assistant', content: '' }); paintMonra();
    const ans = MO.msgs[MO.msgs.length - 1];
    try {
      const [{ data: s }, mexel] = await Promise.all([sb.auth.getSession(), mexelState().catch(() => null)]);
      const res = await fetch(`${NX.SB_URL || 'https://yzbnxpkuhlxsuwzbjifx.supabase.co'}/functions/v1/monra`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.session?.access_token, apikey: NX.SB_KEY || 'sb_publishable_LY-EZORCvEQqW6AeQC5a8w_Z7wmeyjn' }, body: JSON.stringify({ messages: MO.msgs.slice(0, -1).slice(-10), mexel }) });
      const left = res.headers.get('X-Monra-Left'); if (left) MO.el.querySelector('.mo-left').textContent = left === 'unlimited' ? 'No limit · staff' : left + ' left today';
      if (!/event-stream/.test(res.headers.get('content-type') || '')) { const j = await res.json().catch(() => ({})); throw new Error(j.error || (res.status === 404 ? 'The monra server function isn\'t deployed yet.' : 'Monra couldn\'t answer (' + res.status + ').')); }
      const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
        while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue; try { const t = JSON.parse(d).choices?.[0]?.delta?.content; if (t) { ans.content += t; paintMonra(); } } catch { /* keep-alive */ } } }
      if (!ans.content) ans.content = '_(no answer, try again)_';
    } catch (e) { ans.content = '⚠ ' + e.message; }
    MO.busy = false; paintMonra();
  }
  function openMonra() {
    if (MO.el) { MO.el.hidden = !MO.el.hidden; if (!MO.el.hidden) MO.el.querySelector('textarea').focus(); return; }
    const el = document.createElement('div'); el.className = 'mo-panel'; MO.el = el;
    el.innerHTML = `<div class="mo-head"><b>◈ Monra '28</b><small class="muted">construct 1.1b</small><span class="sp"></span><small class="muted mo-left"></small><button class="btn sm ghost" data-mo="new" title="New conversation">New</button><button class="btn sm ghost" data-mo="x" aria-label="Close">✕</button></div>
      <div class="mo-out"></div>
      <div class="mo-chips">${['Today\'s operations status', 'Orders and sales this week', 'Who\'s on shift next?', 'Nexus accounts and chats', 'Open feedback and bugs', 'What should I do first?'].map(q => `<button class="btn sm ghost" data-moq="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <form class="mo-form"><textarea rows="2" placeholder="Ask Monra about orders, shifts, promotions, Nexus…"></textarea><button class="btn primary">Ask</button></form>`;
    document.body.appendChild(el); paintMonra();
    el.addEventListener('click', e => { const b = e.target.closest('[data-mo]'); if (b?.dataset.mo === 'x') el.hidden = true; if (b?.dataset.mo === 'new') { MO.msgs = []; paintMonra(); } const q = e.target.closest('[data-moq]'); if (q) askMonra(q.dataset.moq); });
    const ta = el.querySelector('textarea'), f = el.querySelector('form');
    f.onsubmit = e => { e.preventDefault(); const v = ta.value; ta.value = ''; askMonra(v); };
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } };
    ta.focus();
  }
  NX.monra = { open: openMonra, ask: askMonra, state: MO };
  function fab() {
    if (document.getElementById('moFab') || !A.user) return;
    const b = document.createElement('button'); b.id = 'moFab'; b.className = 'mo-fab'; b.title = "Monra '28, operations AI"; b.setAttribute('aria-label', "Ask Monra"); b.textContent = '◈';
    b.onclick = openMonra; document.body.appendChild(b);
  }
  const iv = setInterval(() => { if (A.user) { fab(); clearInterval(iv); } }, 800);
})();
