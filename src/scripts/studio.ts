import { marked } from 'marked';
import { zipSync, strToU8 } from 'fflate';

/* ================= types + data ================= */
type Story = { heading: string; items?: string[]; content?: string };
type Project = {
  id: string; title: string; kicker: string; summary: string; featured?: boolean;
  githubRepo?: string; githubUrl?: string; liveUrl?: string;
  technologies: string[]; tags: string[]; image?: string; story: Story[];
  [k: string]: unknown;
};
type Post = { file: string; title: string; description: string; date: string; tags: string[]; draft: boolean; body: string; extra: string };
type Img = { path: string; bytes: Uint8Array; url: string };
type Cert = { id: string; kicker: string; title: string; issuer: string; date: string; description: string; tags: string[]; pdf?: string; image?: string; [k: string]: unknown };
type State = { projects: Project[]; posts: Post[]; certs: Cert[]; removed: string[] };

const seed = JSON.parse(document.getElementById('studio-data')!.textContent!) as {
  projects: Project[]; posts: { file: string; text: string }[]; certs: Cert[]; salt: string; hash: string;
};
const DRAFT = 'hz:studio:v1';
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ---------- markdown frontmatter (small subset of YAML, enough for posts) ---------- */
function unq(v: string) {
  v = v.trim();
  if ((v.startsWith('"') && v.endsWith('"'))) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}
function parsePost(file: string, text: string): Post {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const p: Post = { file, title: '', description: '', date: today(), tags: [], draft: false, body: m ? m[2].replace(/^\r?\n/, '') : text, extra: '' };
  if (!m) return p;
  const lines = m[1].split(/\r?\n/);
  const extra: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^(\w+):\s*(.*)$/);
    if (!kv) { extra.push(lines[i]); continue; }
    const [, k, v] = kv;
    if (k === 'tags') {
      if (v.trim().startsWith('[')) p.tags = v.trim().slice(1, -1).split(',').map(unq).filter(Boolean);
      else { while (lines[i + 1]?.match(/^\s*-\s+/)) p.tags.push(unq(lines[++i].replace(/^\s*-\s+/, ''))); }
    } else if (k === 'title') p.title = unq(v);
    else if (k === 'description') p.description = unq(v);
    else if (k === 'date') p.date = unq(v).slice(0, 10);
    else if (k === 'draft') p.draft = v.trim() === 'true';
    else extra.push(lines[i]);
  }
  p.extra = extra.join('\n').trim();
  return p;
}
function serializePost(p: Post) {
  const fm = [
    `title: ${JSON.stringify(p.title)}`,
    `description: ${JSON.stringify(p.description)}`,
    `date: ${p.date || today()}`,
    `tags: [${p.tags.map((t) => JSON.stringify(t)).join(', ')}]`,
    ...(p.draft ? ['draft: true'] : []),
    ...(p.extra ? [p.extra] : []),
  ];
  return `---\n${fm.join('\n')}\n---\n\n${p.body.replace(/^\n+/, '')}${p.body.endsWith('\n') ? '' : '\n'}`;
}

const original: State = {
  projects: structuredClone(seed.projects),
  certs: structuredClone(seed.certs),
  posts: seed.posts.map((p) => parsePost(p.file, p.text)).sort((a, b) => b.date.localeCompare(a.date)),
  removed: [],
};
const snapshot = (s: State) => JSON.stringify({ p: s.projects, c: s.certs, b: s.posts.map(serializePost), f: s.posts.map((p) => p.file) });
const originalSnap = snapshot(original);
let state: State = structuredClone(original);
const images = new Map<string, Img>();
let restored = false;
try {
  const d = localStorage.getItem(DRAFT);
  if (d) { state = JSON.parse(d); state.certs ??= structuredClone(original.certs); restored = snapshot(state) !== originalSnap; }
} catch {}

let tab: 'projects' | 'posts' | 'certs' = 'projects';
let sel = 0;
let confirmDelete = false;
const originalFiles = new Set(original.posts.map((p) => p.file));

/* ================= lock ================= */
async function sha(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const lockform = document.getElementById('lockform') as HTMLFormElement;
const unlock = () => { $('#lock').hidden = true; $('#app').hidden = false; boot(); };
try { if (seed.hash && sessionStorage.getItem('hz:studio-pw')) { sha(seed.salt + sessionStorage.getItem('hz:studio-pw')).then((h) => { if (h === seed.hash) unlock(); }); } } catch {}
lockform.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!seed.hash) return;
  const pw = ($('#pw') as HTMLInputElement).value;
  if ((await sha(seed.salt + pw)) === seed.hash) {
    try { sessionStorage.setItem('hz:studio-pw', pw); } catch {}
    unlock();
  } else {
    $('#pwerr').textContent = 'Wrong password.';
    ($('#pw') as HTMLInputElement).select();
  }
});

/* ================= app ================= */
let saveTimer = 0, prevTimer = 0;
function changed() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try { localStorage.setItem(DRAFT, JSON.stringify(state)); } catch {}
  }, 250);
  clearTimeout(prevTimer);
  prevTimer = window.setTimeout(renderPreview, 120);
  renderStatus();
}
let exported = '';
function renderStatus() {
  const snap = snapshot(state);
  const dirty = snap !== originalSnap || images.size > 0;
  $('#status').textContent = dirty && snap === exported
    ? 'Zip downloaded · apply it to your repo and push'
    : dirty
    ? `Unsaved changes${images.size ? ` · ${images.size} new file${images.size > 1 ? 's' : ''} (kept until you close this tab)` : ''} · download the zip to keep them`
    : 'No changes';
  $('#status').classList.toggle('dirty', dirty);
  $('[data-count="projects"]').textContent = String(state.projects.length);
  $('[data-count="posts"]').textContent = String(state.posts.length);
  $('[data-count="certs"]').textContent = String(state.certs.length);
}
function toast(msg: string) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2600);
}

function boot() {
  renderAll();
  if (restored) toast('Restored your unsaved draft from last time.');
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab as typeof tab; sel = 0; confirmDelete = false; renderAll();
  }));
  document.querySelectorAll<HTMLButtonElement>('[data-w]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-w]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $('#frame').classList.toggle('phone', b.dataset.w === 'phone');
  }));
  $('#download').addEventListener('click', download);
  $('#discard').addEventListener('click', () => {
    const btn = $('#discard');
    if (btn.dataset.sure !== '1') {
      btn.dataset.sure = '1'; btn.textContent = 'Click again to discard';
      setTimeout(() => { btn.dataset.sure = ''; btn.textContent = 'Discard changes'; }, 3000);
      return;
    }
    state = structuredClone(original);
    images.clear();
    try { localStorage.removeItem(DRAFT); } catch {}
    btn.dataset.sure = ''; btn.textContent = 'Discard changes';
    sel = 0; renderAll(); toast('Back to what is on the site.');
  });
  $('#list').addEventListener('click', onListClick);
  $('#editor').addEventListener('input', onEdit);
  $('#editor').addEventListener('change', onEdit);
  $('#editor').addEventListener('click', onEditorClick);
  addEventListener('beforeunload', (e) => { if (images.size) { e.preventDefault(); } });
}

function renderAll() {
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String((b as HTMLElement).dataset.tab === tab)));
  renderList(); renderEditor(); renderPreview(); renderStatus();
}

/* ---------- list ---------- */
function renderList() {
  const items: unknown[] = tab === 'projects' ? state.projects : tab === 'certs' ? state.certs : state.posts;
  sel = Math.min(sel, Math.max(0, items.length - 1));
  $('#list').innerHTML = `
    <button class="st-new" data-act="new">+ New ${tab === 'projects' ? 'project' : tab === 'certs' ? 'credential' : 'post'}</button>
    <ol>${items.map((it, i) => {
      const title = (it as Project | Post | Cert).title;
      const sub = tab === 'projects' ? (it as Project).kicker : tab === 'certs' ? `${(it as Cert).issuer} · ${(it as Cert).date}` : `${(it as Post).date}${(it as Post).draft ? ' · draft' : ''}`;
      return `<li class="${i === sel ? 'cur' : ''}">
        <button class="st-item" data-act="pick" data-i="${i}"><b>${esc(title || 'Untitled')}</b><small>${esc(sub)}</small></button>
        ${tab === 'projects' ? `<span class="st-move"><button data-act="up" data-i="${i}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button><button data-act="down" data-i="${i}" aria-label="Move down" ${i === items.length - 1 ? 'disabled' : ''}>↓</button></span>` : ''}
      </li>`;
    }).join('')}</ol>
    ${items.length === 0 ? '<p class="muted">Nothing here yet.</p>' : ''}`;
}
function onListClick(e: Event) {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-act]');
  if (!b) return;
  const i = Number(b.dataset.i);
  const act = b.dataset.act;
  if (act === 'pick') { sel = i; confirmDelete = false; renderAll(); return; }
  if (act === 'new') {
    if (tab === 'certs') {
      state.certs.unshift({ id: '', kicker: '', title: '', issuer: '', date: today(), description: '', tags: [] });
    } else if (tab === 'projects') {
      state.projects.unshift({ id: '', title: '', kicker: '', summary: '', featured: false, technologies: [], tags: [], story: [{ heading: 'Overview', items: [] }] });
    } else {
      state.posts.unshift({ file: '', title: '', description: '', date: today(), tags: [], draft: true, body: 'Start writing here.\n', extra: '' });
    }
    sel = 0; renderAll(); changed();
    ($('#editor input') as HTMLInputElement | null)?.focus();
    return;
  }
  if (act === 'up' || act === 'down') {
    const j = act === 'up' ? i - 1 : i + 1;
    const a = state.projects;
    [a[i], a[j]] = [a[j], a[i]];
    sel = j; renderAll(); changed();
  }
}

/* ---------- editor ---------- */
const field = (label: string, k: string, v: unknown, opts: { type?: string; area?: number; hint?: string; ph?: string } = {}) => `
  <label class="st-field"><span>${label}${opts.hint ? ` <em>${esc(opts.hint)}</em>` : ''}</span>
  ${opts.area
    ? `<textarea data-k="${k}" rows="${opts.area}" placeholder="${esc(opts.ph ?? '')}">${esc(v)}</textarea>`
    : `<input data-k="${k}" type="${opts.type ?? 'text'}" value="${esc(v)}" placeholder="${esc(opts.ph ?? '')}" />`}
  </label>`;

function renderEditor() {
  const ed = $('#editor');
  if (tab === 'certs') {
    const c = state.certs[sel];
    if (!c) { ed.innerHTML = '<p class="muted st-empty">Add your first credential.</p>'; return; }
    const dupe = c.id && state.certs.some((x, i) => i !== sel && x.id === c.id);
    ed.innerHTML = `
      <h2 class="h3">${esc(c.title || 'New credential')}</h2>
      ${field('Title', 'title', c.title, { ph: 'IT Specialist: Databases' })}
      ${field('Id', 'id', c.id, { ph: 'filled in from the title' })}
      ${dupe ? '<p class="st-err">Another credential already uses this id.</p>' : ''}
      <div class="st-row">
        ${field('Issuer', 'issuer', c.issuer, { ph: 'Certiport' })}
        ${field('Date', 'date', c.date, { type: 'date' })}
      </div>
      ${field('Kicker', 'kicker', c.kicker, { ph: 'Database Systems', hint: 'small label above the title' })}
      ${field('Description', 'description', c.description, { area: 3 })}
      ${field('Tags', 'tags', c.tags.join(', '), { hint: 'comma separated' })}
      <div class="st-field"><span>Certificate image <em>shown on the page</em></span>
        <div class="st-img">
          ${c.image ? `<img src="${esc(images.get(c.image)?.url ?? c.image)}" alt="" />` : '<div class="st-noimg">No image</div>'}
          <div>
            <input data-k="image" type="text" value="${esc(c.image ?? '')}" placeholder="/certifications/my-cert.png" />
            <label class="btn st-upload">Upload image<input type="file" accept="image/*" data-upload="cert-image" hidden /></label>
          </div>
        </div>
      </div>
      <div class="st-field"><span>Certificate PDF <em>opened by "Open certificate"</em></span>
        <div class="st-img st-pdf">
          <div class="st-noimg">${c.pdf ? 'PDF' : 'No PDF'}</div>
          <div>
            <input data-k="pdf" type="text" value="${esc(c.pdf ?? '')}" placeholder="/certifications/my-cert.pdf" />
            <label class="btn st-upload">Upload PDF<input type="file" accept="application/pdf" data-upload="cert-pdf" hidden /></label>
          </div>
        </div>
      </div>
      <div class="st-danger"><button class="btn" data-act="delete">${confirmDelete ? 'Click again to delete this credential' : 'Delete credential'}</button></div>`;
    return;
  }
  if (tab === 'projects') {
    const p = state.projects[sel];
    if (!p) { ed.innerHTML = '<p class="muted st-empty">Add a project to get started.</p>'; return; }
    const ids = state.projects.filter((x, i) => i !== sel).map((x) => x.id);
    const dupe = p.id && ids.includes(p.id);
    ed.innerHTML = `
      <h2 class="h3">${esc(p.title || 'New project')}</h2>
      ${field('Title', 'title', p.title, { ph: 'Chromatic-Menu' })}
      ${field('URL id', 'id', p.id, { hint: `/projects/${p.id || '…'}/`, ph: 'filled in from the title' })}
      ${dupe ? '<p class="st-err">Another project already uses this id.</p>' : ''}
      ${field('Kicker', 'kicker', p.kicker, { ph: 'Flagship Project' })}
      ${field('Summary', 'summary', p.summary, { area: 3 })}
      <label class="st-check"><input type="checkbox" data-k="featured" ${p.featured ? 'checked' : ''}/> Featured (listed first)</label>
      <div class="st-row">
        ${field('GitHub repo', 'githubRepo', p.githubRepo ?? '', { ph: 'HanazonoArchive/Lumen', hint: 'for stars, release, languages' })}
        ${field('Live URL', 'liveUrl', p.liveUrl ?? '', { ph: 'https://…' })}
      </div>
      ${field('GitHub URL', 'githubUrl', p.githubUrl ?? '', { ph: 'https://github.com/…' })}
      ${field('Technologies', 'technologies', p.technologies.join(', '), { hint: 'comma separated' })}
      ${field('Tags', 'tags', p.tags.join(', '), { hint: 'comma separated' })}
      <div class="st-field"><span>Screenshot</span>
        <div class="st-img">
          ${p.image ? `<img src="${esc(images.get(p.image)?.url ?? p.image)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'st-noimg',textContent:'Re-upload'}))" />` : '<div class="st-noimg">No image</div>'}
          <div>
            <input data-k="image" type="text" value="${esc(p.image ?? '')}" placeholder="/projects/my-project.png" />
            <label class="btn st-upload">Upload image<input type="file" accept="image/*" data-upload="project" hidden /></label>
          </div>
        </div>
      </div>
      <div class="st-sec-head"><span class="label">Story sections</span><button class="btn" data-act="add-sec">+ Section</button></div>
      ${p.story.map((s, k) => `
        <fieldset class="st-sec">
          <legend class="mono">${String(k + 1).padStart(2, '0')}</legend>
          ${field('Heading', `story.${k}.heading`, s.heading)}
          ${field('Points', `story.${k}.items`, (s.items ?? []).join('\n'), { area: 5, hint: 'one per line · "Label: text" makes the label bold' })}
          ${s.content !== undefined ? field('Paragraph', `story.${k}.content`, s.content, { area: 3 }) : ''}
          <div class="st-sec-tools">
            <button data-act="sec-up" data-k="${k}" ${k === 0 ? 'disabled' : ''}>↑</button>
            <button data-act="sec-down" data-k="${k}" ${k === p.story.length - 1 ? 'disabled' : ''}>↓</button>
            <button data-act="sec-del" data-k="${k}">Remove section</button>
          </div>
        </fieldset>`).join('')}
      <div class="st-danger"><button class="btn" data-act="delete">${confirmDelete ? 'Click again to delete this project' : 'Delete project'}</button></div>`;
  } else {
    const p = state.posts[sel];
    if (!p) { ed.innerHTML = '<p class="muted st-empty">Write your first post.</p>'; return; }
    const files = state.posts.filter((x, i) => i !== sel).map((x) => x.file);
    const dupe = p.file && files.includes(p.file);
    ed.innerHTML = `
      <h2 class="h3">${esc(p.title || 'New post')}</h2>
      ${field('Title', 'title', p.title)}
      ${field('File name', 'file', p.file, { hint: `/blog/${p.file.replace(/\.mdx?$/, '') || '…'}/`, ph: 'filled in from the title' })}
      ${dupe ? '<p class="st-err">Another post already uses this file name.</p>' : ''}
      ${field('Description', 'description', p.description, { area: 2, hint: 'shows in the list' })}
      <div class="st-row">
        ${field('Date', 'date', p.date, { type: 'date' })}
        ${field('Tags', 'tags', p.tags.join(', '), { hint: 'comma separated' })}
      </div>
      <label class="st-check"><input type="checkbox" data-k="draft" ${p.draft ? 'checked' : ''}/> Draft (hidden on the live site)</label>
      <div class="st-field"><span>Body <em>Markdown</em></span>
        <div class="st-tools">
          <button data-md="## " title="Heading">H2</button><button data-md="**" title="Bold">B</button><button data-md="_" title="Italic"><i>I</i></button>
          <button data-md="[]()" title="Link">Link</button><button data-md="\`\`\`\n\n\`\`\`" title="Code block">Code</button><button data-md="> " title="Quote">Quote</button>
          <label class="st-upload">Image<input type="file" accept="image/*" data-upload="post" hidden /></label>
        </div>
        <textarea data-k="body" class="st-body" rows="22" spellcheck="true">${esc(p.body)}</textarea>
      </div>
      <div class="st-danger"><button class="btn" data-act="delete">${confirmDelete ? 'Click again to delete this post' : 'Delete post'}</button></div>`;
  }
}

function onEdit(e: Event) {
  const el = e.target as HTMLInputElement;
  if (el.dataset.upload) { if (e.type === 'change') upload(el); return; }
  const k = el.dataset.k;
  if (!k) return;
  const v = el.type === 'checkbox' ? el.checked : el.value;
  if (tab === 'certs') {
    const c = state.certs[sel];
    if (k === 'tags') c.tags = list(String(v));
    else if (k === 'title') {
      const auto = !c.id || c.id === slug(c.title);
      c.title = String(v);
      if (auto) { c.id = slug(c.title); ($('[data-k="id"]', $('#editor')) as HTMLInputElement).value = c.id; }
    } else if (k === 'id') c.id = slug(String(v));
    else if (!v && (k === 'pdf' || k === 'image')) delete c[k];
    else (c as any)[k] = v;
    if (k === 'title' || k === 'issuer' || k === 'date') renderList();
    if (e.type === 'change' && k === 'id') renderEditor();
    changed();
    return;
  }
  if (tab === 'projects') {
    const p = state.projects[sel];
    if (k.startsWith('story.')) {
      const [, idx, key] = k.split('.');
      const s = p.story[Number(idx)];
      if (key === 'items') s.items = String(v).split('\n').map((x) => x.trim()).filter(Boolean);
      else (s as any)[key] = v;
    } else if (k === 'technologies' || k === 'tags') p[k] = list(String(v));
    else if (k === 'title') {
      const auto = !p.id || p.id === slug(p.title);
      p.title = String(v);
      if (auto) { p.id = slug(p.title); const idEl = $('[data-k="id"]', $('#editor')) as HTMLInputElement; idEl.value = p.id; }
    } else if (k === 'id') p.id = slug(String(v));
    else if (typeof v === 'string' && !v && ['githubRepo', 'githubUrl', 'liveUrl', 'image'].includes(k)) delete p[k];
    else (p as any)[k] = v;
    if (k === 'githubRepo' && v && !p.githubUrl) p.githubUrl = `https://github.com/${v}`;
  } else {
    const p = state.posts[sel];
    if (k === 'tags') p.tags = list(String(v));
    else if (k === 'title') {
      const auto = !p.file || p.file === `${slug(p.title)}.md`;
      p.title = String(v);
      if (auto) { p.file = `${slug(p.title)}.md`; ($('[data-k="file"]', $('#editor')) as HTMLInputElement).value = p.file; }
    } else if (k === 'file') {
      const f = slug(String(v).replace(/\.mdx?$/, ''));
      p.file = f ? `${f}.md` : '';
    } else (p as any)[k] = v;
  }
  // keep the list label in sync without re-rendering the form (keeps focus + cursor)
  if (k === 'title' || k === 'kicker' || k === 'date' || k === 'draft') renderList();
  if (e.type === 'change' && (k === 'id' || k === 'file')) renderEditor();
  changed();
}

function onEditorClick(e: Event) {
  const b = (e.target as Element).closest<HTMLButtonElement>('button');
  if (!b) return;
  e.preventDefault();
  if (b.dataset.md !== undefined) return insertMd(b.dataset.md);
  const act = b.dataset.act;
  if (act === 'delete') {
    if (!confirmDelete) { confirmDelete = true; renderEditor(); setTimeout(() => { if (confirmDelete) { confirmDelete = false; renderEditor(); } }, 3500); return; }
    confirmDelete = false;
    if (tab === 'projects') state.projects.splice(sel, 1);
    else if (tab === 'certs') state.certs.splice(sel, 1);
    else {
      const [gone] = state.posts.splice(sel, 1);
      if (gone && originalFiles.has(gone.file)) state.removed.push(gone.file);
    }
    sel = Math.max(0, sel - 1); renderAll(); changed(); toast('Deleted. It disappears from the site once you apply the zip.');
    return;
  }
  const p = state.projects[sel];
  if (!p) return;
  const k = Number(b.dataset.k);
  if (act === 'add-sec') p.story.push({ heading: '', items: [] });
  if (act === 'sec-del') p.story.splice(k, 1);
  if (act === 'sec-up' && k > 0) [p.story[k - 1], p.story[k]] = [p.story[k], p.story[k - 1]];
  if (act === 'sec-down' && k < p.story.length - 1) [p.story[k + 1], p.story[k]] = [p.story[k], p.story[k + 1]];
  renderEditor(); changed();
}

function insertMd(md: string) {
  const ta = $('textarea[data-k="body"]', $('#editor')) as HTMLTextAreaElement;
  const { selectionStart: a, selectionEnd: b, value } = ta;
  const picked = value.slice(a, b);
  let out = md, caret = a + md.length;
  if (md === '**' || md === '_') { out = md + (picked || 'text') + md; caret = a + out.length; }
  else if (md === '[]()') { out = `[${picked || 'link text'}](https://)`; caret = a + out.length - 1; }
  else if (md.startsWith('```')) { out = '```\n' + (picked || '') + '\n```'; caret = a + 4 + picked.length; }
  else { const ls = value.lastIndexOf('\n', a - 1) + 1; ta.setRangeText(md, ls, ls, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); return; }
  ta.setRangeText(out, a, b, 'end');
  ta.setSelectionRange(caret, caret);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  ta.focus();
}

async function upload(input: HTMLInputElement) {
  const f = input.files?.[0];
  if (!f) return;
  const ext = (f.name.split('.').pop() || 'png').toLowerCase();
  const base = slug(f.name.replace(/\.[^.]+$/, '')) || 'image';
  const bytes = new Uint8Array(await f.arrayBuffer());
  const url = URL.createObjectURL(f);
  if (input.dataset.upload?.startsWith('cert')) {
    const c = state.certs[sel];
    const isPdf = input.dataset.upload === 'cert-pdf';
    const path = `/certifications/${c.id || base}.${isPdf ? 'pdf' : ext}`;
    images.set(path, { path, bytes, url });
    if (isPdf) c.pdf = path; else c.image = path;
    renderEditor();
    changed();
    toast(`${isPdf ? 'PDF' : 'Image'} added. It goes into the zip.`);
    return;
  }
  if (input.dataset.upload === 'project') {
    const p = state.projects[sel];
    const path = `/projects/${p.id || base}.${ext}`;
    images.set(path, { path, bytes, url });
    p.image = path;
    renderEditor();
  } else {
    const path = `/blog/${base}.${ext}`;
    images.set(path, { path, bytes, url });
    insertMd(`![${base.replace(/-/g, ' ')}](${path})\n`);
  }
  changed();
  toast('Image added. It goes into the zip.');
}

/* ---------- live preview (same classes as the real pages) ---------- */
const imgSrc = (p?: string) => (p ? images.get(p)?.url ?? p : '');
const pad = (n: number) => String(n).padStart(2, '0');
function renderPreview() {
  const pv = $('#preview');
  if (tab === 'certs') {
    const fmt = (d: string) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '');
    pv.innerHTML = `
      <header class="phead">
        <span class="label acc"><span class="mono">04</span>Verified</span>
        <h1 class="display">Credentials</h1>
      </header>
      <div class="pv-certs">${state.certs.map((c, i) => `
        <article class="pv-cert ${i === sel ? 'pv-sel' : ''}">
          ${c.image ? `<div class="pv-certimg"><img src="${esc(imgSrc(c.image))}" alt="" /></div>` : ''}
          <span class="label acc"><span class="mono">${pad(i + 1)}</span>${esc(c.issuer)} · ${esc(fmt(c.date))}</span>
          <h2 class="h3">${esc(c.title || 'Untitled')}</h2>
          <p class="muted">${esc(c.description)}</p>
          ${c.pdf ? '<span class="textlink">Open certificate ↗</span>' : ''}
        </article>`).join('')}
      </div>`;
    pv.querySelector('.pv-sel')?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (tab === 'projects') {
    const p = state.projects[sel];
    if (!p) { pv.innerHTML = ''; return; }
    pv.innerHTML = `
      <header class="phead">
        <span class="label acc"><span class="mono">TRACK ${pad(sel + 1)} / ${pad(state.projects.length)}</span>${esc(p.kicker)}</span>
        <h1 class="display">${esc(p.title || 'Untitled')}</h1>
        <p class="lead">${esc(p.summary)}</p>
        <div class="row">${p.githubUrl ? '<span class="btn solid">Source ↗</span>' : ''}${p.liveUrl ? '<span class="btn">Live ↗</span>' : ''}<span class="btn">← All tracks</span></div>
      </header>
      ${p.image ? `<figure class="pv-shot"><img src="${esc(imgSrc(p.image))}" alt="" /></figure>` : ''}
      <div class="pv-body">
        <div>${p.story.map((s, k) => `
          <section class="pv-part"><span class="mono pv-n">${pad(k + 1)}</span><div>
            <h2 class="h2">${esc(s.heading)}</h2>
            ${s.content ? `<p class="pv-txt">${esc(s.content)}</p>` : ''}
            ${s.items?.length ? `<ul class="pv-items">${s.items.map((it) => {
              const c = it.indexOf(': ');
              return c > 0 && c < 70 ? `<li><b>${esc(it.slice(0, c))}.</b> ${esc(it.slice(c + 2))}</li>` : `<li>${esc(it)}</li>`;
            }).join('')}</ul>` : ''}
          </div></section>`).join('')}
        </div>
        <aside class="pv-side">
          <span class="label">Built with</span>
          <ul class="tags">${p.technologies.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <ul class="tags">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          ${p.githubRepo ? `<p class="muted pv-note">GitHub stats for ${esc(p.githubRepo)} appear after the next cache refresh.</p>` : ''}
        </aside>
      </div>`;
  } else {
    const p = state.posts[sel];
    if (!p) { pv.innerHTML = ''; return; }
    const html = marked.parse(p.body, { async: false }) as string;
    const mins = Math.max(1, Math.round(p.body.split(/\s+/).length / 220));
    const date = p.date ? new Date(p.date + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
    pv.innerHTML = `
      <article class="pv-post">
        <header class="phead">
          <span class="label acc">${esc(date)} · ${mins} min${p.draft ? ' · draft' : ''}</span>
          <h1 class="display">${esc(p.title || 'Untitled')}</h1>
          <p class="lead">${esc(p.description)}</p>
          <ul class="tags">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        </header>
        <div class="prose">${html}</div>
      </article>`;
    // images uploaded in this session aren't on the server yet: show the local copy
    pv.querySelectorAll<HTMLImageElement>('.prose img').forEach((img) => {
      const hit = images.get(img.getAttribute('src') ?? '');
      if (hit) img.src = hit.url;
    });
  }
}

/* ================= export ================= */
function validate() {
  const ids = new Set<string>(), files = new Set<string>();
  for (const p of state.projects) {
    if (!p.title.trim() || !p.id) return `A project is missing a title.`;
    if (ids.has(p.id)) return `Two projects use the id "${p.id}".`;
    ids.add(p.id);
  }
  const cids = new Set<string>();
  for (const c of state.certs) {
    if (!c.title.trim() || !c.id) return 'A credential is missing a title.';
    if (cids.has(c.id)) return `Two credentials use the id "${c.id}".`;
    cids.add(c.id);
  }
  for (const p of state.posts) {
    if (!p.title.trim() || !p.file) return `A post is missing a title.`;
    if (files.has(p.file)) return `Two posts use the file name "${p.file}".`;
    files.add(p.file);
  }
  return '';
}

function download() {
  const problem = validate();
  if (problem) { toast(problem); return; }
  const out: Record<string, Uint8Array> = {};
  const clean = state.projects.map((p) => {
    const o: Record<string, unknown> = { ...p };
    for (const k of ['githubRepo', 'githubUrl', 'liveUrl', 'image']) if (!o[k]) delete o[k];
    o.story = p.story.filter((s) => s.heading.trim() || s.items?.length || s.content);
    return o;
  });
  out['src/data/projects.json'] = strToU8(JSON.stringify(clean, null, 2) + '\n');
  const certs = state.certs.map((c) => { const o: Record<string, unknown> = { ...c }; for (const k of ['pdf', 'image']) if (!o[k]) delete o[k]; return o; });
  out['src/data/certifications.json'] = strToU8(JSON.stringify(certs, null, 2) + '\n');
  for (const p of state.posts) out[`src/content/blog/${p.file}`] = strToU8(serializePost(p));
  for (const img of images.values()) out[`public${img.path}`] = img.bytes;
  const currentFiles = new Set(state.posts.map((p) => p.file));
  const remove = [...new Set([...state.removed, ...[...originalFiles].filter((f) => !currentFiles.has(f))])]
    .filter((f) => !currentFiles.has(f)).map((f) => `src/content/blog/${f}`);
  out['HOW-TO-APPLY.txt'] = strToU8([
    'Hanazono studio export',
    `Made ${new Date().toLocaleString()}`,
    '',
    '1. Copy the "src" and "public" folders from this zip into the root of your repo.',
    '   Say yes when asked to replace files.',
    remove.length ? '2. Delete these files (they were removed or renamed in the studio):' : '2. Nothing to delete.',
    ...remove.map((r) => `     ${r}`),
    '3. git add -A && git commit -m "content: update projects/blog" && git push',
    '',
    'Do not copy this text file into the repo.',
  ].join('\n') + '\n');
  const zip = zipSync(out, { level: 6 });
  const blob = new Blob([zip], { type: 'application/zip' });
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  a.href = URL.createObjectURL(blob);
  a.download = `hanazono-content-${stamp}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  exported = snapshot(state);
  renderStatus();
  toast(remove.length ? `Zip downloaded. Also delete ${remove.length} file${remove.length > 1 ? 's' : ''} (listed in HOW-TO-APPLY.txt).` : 'Zip downloaded. Drop src/ and public/ into your repo and push.');
}
