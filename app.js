import { norm, sections, callout, search, tokenize, hits, scaleLine, shoppingList, isHeading, splitLines, BULLET, NUMBERING, slug } from './lib.js';
import * as gh from './github.js';
import { setWakeButton } from './wakelock.js';
import { openShops } from './butik.js';
import { watchForUpdates } from './update.js';

const $ = (s, root = document) => root.querySelector(s);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const CATEGORIES = ['Dessert', 'Aftensmad', 'Bagværk', 'Morgenmad', 'Frokost', 'Tilbehør', 'Drikke', 'Snacks'];

let recipes = [];
let query = '';
let category = '';
let dirty = false;
let route = location.hash;
let listScroll = 0;

/* ---------- Hjælpere ---------- */

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 5000);
}

function highlight(text, tokens, loose) {
  const ranges = tokens.flatMap((v) => hits(text, v, loose)).sort((a, b) => a[0] - b[0]);
  let out = '', at = 0;
  for (const [a, b] of ranges) {
    if (a < at) continue;
    out += esc(text.slice(at, a)) + `<mark>${esc(text.slice(a, b))}</mark>`;
    at = b;
  }
  return out + esc(text.slice(at));
}

const colour = (r) => {
  const i = CATEGORIES.indexOf(r.kategori);
  return (i >= 0 ? i : [...(r.kategori || r.titel)].reduce((n, c) => n + c.charCodeAt(0), 0)) % 5;
};
const meta = (r) => [r.kategori, r.tid, r.antal && `${r.antal} ${r.enhed}`].filter(Boolean).map(esc).join(', ');

const imageCache = new Map();
const photo = (r) => `<img class="photo" src="${esc(imageCache.get(r.billede) ?? r.billede)}" data-path="${esc(r.billede)}" alt="" loading="lazy">`;
document.addEventListener('error', async (e) => {
  const img = e.target;
  const path = img.dataset?.path;
  if (!path) return;
  delete img.dataset.path;
  try {
    if (!gh.getConfig()) throw 0;
    imageCache.set(path, await gh.fetchImage(path));
    img.src = imageCache.get(path);
  } catch { img.remove(); }
}, true);

/* ---------- Oversigt ---------- */

function showList() {
  document.title = 'Mine opskrifter';
  app.innerHTML = `
    <div class="search"><input type="search" aria-label="Søg i opskrifter" placeholder="Søg på ret, ingrediens, alt …" autocomplete="off" enterkeyhint="search"></div>
    <div class="chips" role="group" aria-label="Kategorier"></div>
    <p class="count" role="status"></p>
    <div class="grid"></div>`;
  const input = $('.search input');
  input.value = query;
  input.oninput = () => { query = input.value; renderResults(); };
  input.onkeydown = (e) => { if (e.key === 'Enter') input.blur(); };
  $('.chips').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    category = b.dataset.c;
    renderResults();
  };
  renderResults();
  scrollTo(0, listScroll);
}

function renderResults() {
  const tokens = tokenize(query);
  const found = search(recipes, query);
  const cats = [...new Set(recipes.map((r) => r.kategori).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'da'));
  if (!cats.includes(category)) category = '';
  const n = (c) => found.filter((x) => !c || x.r.kategori === c).length;
  const focused = document.activeElement?.dataset?.c;
  $('.chips').innerHTML = ['', ...cats].map((c) =>
    `<button class="chip" type="button" data-c="${esc(c)}" aria-pressed="${c === category}">${esc(c || 'Alle')} ${n(c)}</button>`).join('');
  if (focused !== undefined) [...document.querySelectorAll('.chip')].find((b) => b.dataset.c === focused)?.focus();

  const shown = found.filter((x) => !category || x.r.kategori === category);
  $('.count').textContent = tokens.length ? `${shown.length} ${shown.length === 1 ? 'opskrift' : 'opskrifter'} med "${query.trim()}"` : '';
  $('.grid').innerHTML = shown.map(({ r, m }) => {
    const title = `<h2>${highlight(r.titel, tokens, true)}</h2>`;
    const lines = m.lines.slice(0, 3).map((l) => `<li>${highlight(snippet(l, tokens), tokens, true)}</li>`).join('');
    return `<a class="card" href="#/o/${encodeURIComponent(r.id)}">
      ${r.billede ? photo(r) : `<div class="tile" style="background:var(--t${colour(r)})">${title}</div>`}
      <div class="txt">${r.billede ? title : ''}<p class="meta">${meta(r)}</p>${lines ? `<ul class="found">${lines}</ul>` : ''}</div>
    </a>`;
  }).join('');
  if (!shown.length) {
    $('.grid').outerHTML = `<div class="grid"><div class="empty">${recipes.length
      ? `<h2>Ingen opskrifter fundet</h2>Prøv et andet ord${category ? ', eller vælg "Alle"' : ''}.`
      : '<h2>Her er plads til din første opskrift</h2><a href="#/ny">Tilføj en opskrift</a>'}</div></div>`;
  }
}

// Lange trin forkortes, så det fundne ord er synligt på kortet.
function snippet(line, tokens) {
  const first = Math.min(...tokens.flatMap((v) => hits(line, v, true).map((h) => h[0])));
  if (!(first > 24)) return line;
  return '… ' + line.slice(line.lastIndexOf(' ', first - 10) + 1);
}

/* ---------- Opskrift ---------- */

// Hver del får sine egne ingredienser, trin, der kan krydses af, og numre, der starter forfra.
function stepsHtml(parts, ingredients) {
  let step = 0;
  return parts.map((p, i) => {
    let n = 0;
    const need = p.title && ingredients.find((x) => norm(x.title) === norm(p.title));
    const items = p.lines.map((l) => {
      const kind = callout(l);
      if (kind === 'done') return `<li class="note done"><b>Færdig når</b> ${esc(l.replace(/^færdig,? når\s*/i, ''))}</li>`;
      if (kind) return `<li class="note"><b>Tip</b> ${esc(l.replace(/^tip:\s*/i, ''))}</li>`;
      return `<li><label><input type="checkbox" data-step="${step++}"><i>${++n}</i><span>${esc(l)}</span></label></li>`;
    }).join('');
    return `<section class="part" id="del-${i}">
      ${p.title ? `<h3 tabindex="-1">${esc(p.title)}</h3>` : ''}${p.time ? `<p class="meta">${esc(p.time)}</p>` : ''}
      ${need ? `<ul class="need" aria-label="Ingredienser til ${esc(p.title)}">${need.lines.map((l) => `<li data-line="${esc(l)}"></li>`).join('')}</ul>` : ''}
      <ol class="steps">${items}</ol></section>`;
  }).join('');
}

function trackSteps(r, parts) {
  const key = `opskrifter:trin:${r.id}`;
  const boxes = [...document.querySelectorAll('[data-step]')];
  let saved = [];
  try { saved = JSON.parse(sessionStorage.getItem(key)) ?? []; } catch { /* begynd forfra */ }
  if (saved.length < boxes.length) saved.forEach((i) => { if (boxes[i]) boxes[i].checked = true; });
  const update = () => parts.forEach((_, i) => {
    const own = [...document.querySelectorAll(`#del-${i} [data-step]`)];
    const done = own.filter((b) => b.checked).length;
    const all = own.length > 0 && done === own.length;
    const row = $(`[data-part="${i}"]`);
    if (!row) return;
    row.classList.toggle('all', all);
    $('.state', row).textContent = all ? 'Færdig' : done ? `${done} af ${own.length}` : '';
  });
  $('#steps').onchange = () => {
    sessionStorage.setItem(key, JSON.stringify(boxes.flatMap((b, i) => (b.checked ? [i] : []))));
    update();
  };
  document.querySelectorAll('[data-part]').forEach((b) => {
    b.onclick = () => { const h = $(`#del-${b.dataset.part} h3`); h?.focus({ preventScroll: true }); h?.scrollIntoView({ block: 'start' }); };
  });
  update();
}

function showRecipe(r) {
  document.title = r.titel;
  const parts = sections(r.fremgangsmaade);
  const base = Number(r.antal) > 0 ? Number(r.antal) : 1;
  const link = /^https?:\/\//i.test(r.kilde) ? `<a href="${esc(r.kilde)}" target="_blank" rel="noopener">${esc(r.kilde.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0])}</a>` : esc(r.kilde);
  app.innerHTML = `
    <a class="back" href="#/">← Alle opskrifter</a>
    <article>
      <div class="hero ${r.billede ? 'with-photo' : ''}">
        <div><h1>${esc(r.titel)}</h1><p class="meta">${[r.kategori, r.tid].filter(Boolean).map(esc).join(', ')}</p>
        ${r.beskrivelse ? `<p>${esc(r.beskrivelse)}</p>` : ''}
        <div class="awake"><button type="button" role="switch" id="awake"><i></i>Hold skærmen tændt</button><span class="hint" role="status"></span></div></div>
        ${r.billede ? photo(r) : ''}
      </div>
      <div class="recipe">
        <section class="panel">
          <h2>Ingredienser</h2>
          <div class="portions">
            <div class="stepper"><button type="button" data-d="-1" aria-label="Færre">−</button><input type="number" min="1" max="999" inputmode="numeric" aria-label="Antal ${esc(r.enhed)}"><button type="button" data-d="1" aria-label="Flere">+</button></div>
            <span>${esc(r.enhed)}</span>
          </div>
          <div class="row shop">
            <button class="btn primary" id="copy" type="button">Kopiér indkøbsliste</button>
            ${navigator.share ? '<button class="btn quiet" id="share" type="button">Del</button>' : ''}
          </div>
          <button class="btn wide" id="shops" type="button">Find billigste butik</button>
          <p class="hint">Sæt kryds ved det, du har i forvejen, så kommer det ikke med på listen.</p>
          <ul class="ings"></ul>
          <p class="hint" id="scaled" role="status"></p>
        </section>
        <section>
          <h2>Sådan gør du</h2>
          ${parts.length > 1 ? `<ol class="plan">${parts.map((p, i) => `<li><button type="button" data-part="${i}"><b>${esc(p.title || 'Start')}</b><span class="state"></span><small>${esc(p.time)}</small></button></li>`).join('')}</ol>` : ''}
          <div id="steps">${stepsHtml(parts, sections(r.ingredienser))}</div>
          ${r.noter ? `<h2>Noter</h2><p class="notes">${esc(r.noter)}</p>` : ''}
          ${r.kilde ? `<p class="meta">Kilde: ${link}</p>` : ''}
          ${r.tags?.length ? `<p class="meta">Tags: ${r.tags.map(esc).join(', ')}</p>` : ''}
          <div class="row actions"><a class="btn" href="#/ret/${encodeURIComponent(r.id)}">Rediger</a><button class="btn quiet" id="print" type="button">Udskriv</button></div>
        </section>
      </div>
    </article>`;

  $('.ings').innerHTML = (r.ingredienser ?? []).map((l) => isHeading(l)
    ? `<li class="head">${esc(l.replace(/:\s*$/, ''))}</li>`
    : '<li><label><input type="checkbox"><span></span></label></li>').join('');
  const lines = (r.ingredienser ?? []).filter((l) => !isHeading(l));
  const input = $('.stepper input');
  let count = base;
  const update = () => {
    document.querySelectorAll('.ings label span').forEach((el, i) => {
      const { amount, rest } = scaleLine(lines[i], count / base);
      el.innerHTML = `${amount ? `<b>${esc(amount)}</b> ` : ''}${esc(rest)}`;
    });
    document.querySelectorAll('.need li').forEach((el) => {
      const { amount, rest } = scaleLine(el.dataset.line, count / base);
      el.innerHTML = `${amount ? `<b>${esc(amount)}</b> ` : ''}${esc(rest)}`;
    });
    $('#scaled').textContent = count === base ? '' : `Omregnet fra ${base} ${r.enhed}. Mængder og tider i selve teksten er uændrede.`;
  };
  input.value = count;
  input.oninput = () => { if (input.valueAsNumber > 0) { count = input.valueAsNumber; update(); } };
  input.onblur = () => { input.value = count; };
  input.onfocus = () => input.select();
  $('.stepper').onclick = (e) => {
    const d = +e.target.dataset.d;
    if (!d) return;
    count = Math.min(999, Math.max(1, Math.round(count) + d));
    input.value = count;
    update();
  };
  const listText = () => {
    const boxes = [...document.querySelectorAll('.ings input')];
    const missing = lines.filter((_, i) => !boxes[i].checked);
    if (!missing.length) toast('Alt er krydset af, så listen er tom.');
    return missing.length ? shoppingList(r, count, count / base, missing) : '';
  };
  $('#copy').onclick = async () => {
    const text = listText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast('Listen er kopieret. Åbn Noter, og sæt ind.');
    } catch { toast('Listen kunne ikke kopieres. Prøv igen.'); }
  };
  if (navigator.share) $('#share').onclick = async () => {
    const text = listText();
    if (!text) return;
    try { await navigator.share({ text }); }
    catch (e) { if (e.name !== 'AbortError') toast('Listen kunne ikke deles. Kopiér den i stedet.'); }
  };
  $('#shops').onclick = () => {
    const boxes = [...document.querySelectorAll('.ings input')];
    const missing = lines.filter((_, i) => !boxes[i].checked);
    if (!missing.length) return toast('Alt er krydset af, så listen er tom.');
    openShops({ title: `${r.titel} (${count.toLocaleString('da-DK')} ${r.enhed})`, lines: missing, factor: count / base, toast });
  };
  $('#print').onclick = () => print();
  update();
  trackSteps(r, parts);
  scrollTo(0, 0);
}

/* ---------- Ny / rediger ---------- */

function showForm(r) {
  const isNew = !r;
  r ??= { titel: '', kategori: '', antal: 4, enhed: 'personer', ingredienser: [], fremgangsmaade: [], tags: [] };
  document.title = isNew ? 'Ny opskrift' : `Rediger ${r.titel}`;
  const cats = [...new Set([...CATEGORIES, ...recipes.map((x) => x.kategori).filter(Boolean)])];
  app.innerHTML = `
    <a class="back" href="${isNew ? '#/' : `#/o/${encodeURIComponent(r.id)}`}">← Tilbage</a>
    <form class="form">
      <h1>${isNew ? 'Ny opskrift' : 'Rediger opskrift'}</h1>
      <label>Navn<input name="titel" required maxlength="120" value="${esc(r.titel)}"></label>
      <div class="cols">
        <label>Kategori<input name="kategori" list="cats" value="${esc(r.kategori)}"></label>
        <label>Antal<input name="antal" type="number" min="1" max="999" required value="${esc(r.antal)}"></label>
        <label>Enhed<input name="enhed" list="units" value="${esc(r.enhed)}"></label>
        <label>Tid<input name="tid" placeholder="45 min" value="${esc(r.tid)}"></label>
      </div>
      <datalist id="cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <datalist id="units"><option value="personer"><option value="stk."><option value="portioner"></datalist>
      <label>Kort beskrivelse<input name="beskrivelse" value="${esc(r.beskrivelse)}"></label>
      <label>Ingredienser<span class="hint">Én pr. linje med mængden først. Slut en linje med kolon for at lave en overskrift.</span>
        <textarea name="ingredienser" rows="10" required placeholder="250 g hvedemel&#10;3 æg&#10;Fyld:&#10;2 dl fløde">${esc((r.ingredienser ?? []).join('\n'))}</textarea></label>
      <label>Fremgangsmåde<span class="hint">Ét trin pr. linje. Numrene kommer af sig selv. Slut en linje med kolon for at lave en overskrift, f.eks. "Mousse (30 min):". Linjer, der starter med "Færdig når" eller "Tip:", bliver fremhævet.</span>
        <textarea name="fremgangsmaade" rows="10">${esc((r.fremgangsmaade ?? []).join('\n'))}</textarea></label>
      <label>Noter<textarea name="noter" rows="3">${esc(r.noter)}</textarea></label>
      <div class="cols">
        <label>Tags<input name="tags" placeholder="jul, hurtigt" value="${esc((r.tags ?? []).join(', '))}"></label>
        <label>Kilde<input name="kilde" placeholder="Mormor, bog eller link" value="${esc(r.kilde)}"></label>
      </div>
      <label>Billede<input name="fil" type="file" accept="image/*"><img class="thumb" alt="" ${r.billede ? `src="${esc(imageCache.get(r.billede) ?? r.billede)}" data-path="${esc(r.billede)}"` : ''}></label>
      <p class="error" role="alert"></p>
      <div class="row">
        <button class="btn primary" type="submit">Gem opskrift</button>
        ${isNew ? '' : '<button class="btn quiet danger" type="button" id="delete">Slet opskrift</button>'}
      </div>
    </form>`;
  scrollTo(0, 0);
  const form = $('.form');
  const buttons = [...form.querySelectorAll('button')];
  const run = async (btn, text, work) => {
    if (!gh.getConfig() && !(await connect())) return;
    const label = btn.textContent;
    $('.error', form).textContent = '';
    buttons.forEach((b) => (b.disabled = true));
    btn.textContent = text;
    try { await work(); }
    catch (e) { $('.error', form).textContent = e.message; }
    finally { buttons.forEach((b) => (b.disabled = false)); btn.textContent = label; }
  };

  form.oninput = () => { dirty = true; };
  form.fil.onchange = () => {
    const f = form.fil.files[0];
    if (f) { delete $('.thumb').dataset.path; $('.thumb').src = URL.createObjectURL(f); }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    run(form.querySelector('[type=submit]'), 'Gemmer …', async () => {
      const v = (k) => form.elements[k].value.trim();
      const next = {
        ...r, id: r.id ?? `${slug(v('titel'))}-${Date.now().toString(36).slice(-4)}`,
        titel: v('titel'), kategori: v('kategori'), antal: Number(v('antal')), enhed: v('enhed') || 'personer', tid: v('tid'),
        beskrivelse: v('beskrivelse'), ingredienser: splitLines(v('ingredienser'), BULLET),
        fremgangsmaade: splitLines(v('fremgangsmaade'), NUMBERING), noter: v('noter'),
        tags: v('tags').split(',').map((t) => t.trim()).filter(Boolean), kilde: v('kilde'), billede: r.billede ?? '',
      };
      const file = form.fil.files[0];
      if (file) {
        const blob = await shrink(file);
        next.billede = `billeder/${next.id}-${Date.now().toString(36)}.jpg`;
        await gh.uploadImage(next.billede, blob);
        imageCache.set(next.billede, URL.createObjectURL(blob));
      }
      recipes = await gh.commit(`${isNew ? 'Tilføj' : 'Ret'} ${next.titel}`, (all) =>
        all.some((x) => x.id === next.id) ? all.map((x) => (x.id === next.id ? next : x)) : [...all, next]);
      dirty = false;
      location.replace(`#/o/${encodeURIComponent(next.id)}`);
      toast('Opskriften er gemt.');
    });
  };
  if (!isNew) $('#delete').onclick = (e) => {
    if (!confirm(`Vil du slette "${r.titel}"?`)) return;
    run(e.target, 'Sletter …', async () => {
      recipes = await gh.commit(`Slet ${r.titel}`, (all) => all.filter((x) => x.id !== r.id));
      dirty = false;
      location.replace('#/');
      toast('Opskriften er slettet.');
    });
  };
}

async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); }
  catch { throw new Error('Billedet kunne ikke læses. Prøv med et JPG- eller PNG-billede.'); }
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
}

/* ---------- GitHub-forbindelse ---------- */

function connect() {
  const d = $('#connect'), f = $('#connect-form'), cfg = gh.getConfig();
  const repo = f.elements.repo, token = f.elements.token;
  repo.value = cfg?.repo ?? gh.guessRepo();
  token.value = cfg?.token ?? '';
  $('#connect-error').textContent = '';
  $('#connect-forget').hidden = !cfg;
  $('#connect-forget').style.display = cfg ? '' : 'none';
  d.showModal();
  return new Promise((resolve) => {
    let ok = false;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const next = { repo: repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), token: token.value.trim() };
      $('#connect-save').disabled = true;
      try {
        recipes = (await gh.load(next)).recipes;
        gh.setConfig(next);
        ok = true;
        d.close();
        toast('Forbundet til GitHub.');
      } catch (err) { $('#connect-error').textContent = err.message; }
      finally { $('#connect-save').disabled = false; }
    };
    $('#connect-cancel').onclick = () => d.close();
    $('#connect-forget').onclick = () => { gh.setConfig(null); d.close(); toast('Nøglen er glemt på denne enhed.'); };
    d.onclose = () => resolve(ok);
  });
}
$('#settings').onclick = async () => { if ((await connect()) && !dirty) render(); };

/* ---------- Navigation ---------- */

function render() {
  const [, page, id] = location.hash.split('/');
  const r = id && recipes.find((x) => x.id === decodeURIComponent(id));
  if (page === 'ny') showForm();
  else if (page === 'o' && r) showRecipe(r);
  else if (page === 'ret' && r) showForm(r);
  else if (page) { app.innerHTML = '<div class="empty"><h2>Opskriften findes ikke</h2><a href="#/">Se alle opskrifter</a></div>'; }
  else showList();
  setWakeButton($('#awake'));
}
addEventListener('hashchange', () => {
  if (location.hash === route) return;
  if (dirty && !confirm('Du har ændringer, der ikke er gemt. Vil du forlade siden?')) { history.pushState(null, '', route || '#/'); return; }
  dirty = false;
  route = location.hash;
  render();
});
addEventListener('scroll', () => { if ($('.grid')) listScroll = scrollY; }, { passive: true });
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

async function start() {
  if (gh.getConfig()) {
    try { recipes = (await gh.load()).recipes; return render(); }
    catch (e) { toast(e.message); }
  }
  try {
    const res = await fetch('opskrifter.json', { cache: 'no-cache' });
    if (!res.ok) throw 0;
    recipes = await res.json();
    render();
  } catch {
    app.innerHTML = '<div class="empty"><h2>Opskrifterne kunne ikke hentes</h2>Tjek din internetforbindelse, og genindlæs siden.</div>';
  }
}
start();
// Kun på oversigten uden søgning, så man ikke mister portioner, krydser eller tekst midt i det hele.
watchForUpdates(() => /^(#\/?)?$/.test(location.hash) && !query && !dirty && !document.querySelector('dialog[open]'));
