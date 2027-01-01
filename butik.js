// "Find billigste butik": henter dagens priser hos Prej og sammenligner butikkerne.
import { toItems, pick, compare } from './varer.js';

const API = 'https://api.prej.app/v1/products/search-batch';
const KEY = 'opskrifter:prej';
const CACHE = 'opskrifter:priser2';
const ECO = 'opskrifter:oko';
const SHOPS = ['netto', 'rema1000', 'fotex'];
const FLYER = '365discount'; // Prej kender kun 365discounts tilbudsavis, ikke normalpriserne
const NAMES = { netto: 'Netto', rema1000: 'Rema 1000', fotex: 'Føtex', [FLYER]: '365discount' };

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const kr = (ore) => (ore / 100).toLocaleString('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kr.';
const about = (ore) => `ca. ${Math.round(ore / 100).toLocaleString('da-DK')} kr.`;
const shopNames = (chains) => chains.map((c) => NAMES[c]).join(' + ');
const wantEco = () => localStorage.getItem(ECO) !== '0'; // økologisk er standard
const today = () => new Date().toLocaleDateString('sv-SE');

/* ---------- Priser ---------- */

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE));
    if (c?.day === today()) return c;
  } catch { /* begynd forfra */ }
  return { day: today(), asOf: null, data: {} };
}

class PriceError extends Error { constructor(msg, badKey) { super(msg); this.badKey = badKey; } }

async function search(chain, terms, key) {
  const url = `${API}?${terms.map((t) => `q=${encodeURIComponent(t)}`).join('&')}&chain=${chain}&grocery=1&limit=10`;
  let res;
  try { res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } }); }
  catch { throw new PriceError('Kunne ikke få forbindelse til Prej. Tjek din internetforbindelse, og prøv igen.'); }
  if (res.ok) return res.json();
  if (res.status === 401) throw new PriceError('Nøglen virker ikke. Kopiér den igen fra Min konto hos Prej.', true);
  if (res.status === 429) {
    const scope = (await res.json().catch(() => ({}))).scope;
    throw new PriceError(scope === 'burst' ? 'For mange opslag på én gang. Vent et minut, og prøv igen.' : 'Ugens gratis prisopslag er brugt. De fornyes natten til mandag.');
  }
  throw new PriceError(`Prej svarede med fejl ${res.status}. Prøv igen om lidt.`);
}

/** Henter kun det, der ikke allerede er slået op i dag, for de gratis opslag er begrænset. */
async function loadPrices(items, key, eco) {
  localStorage.removeItem('opskrifter:priser'); // tidligere format
  const cache = readCache();
  const jobs = [...SHOPS, FLYER].flatMap((chain) => {
    const have = (cache.data[chain] ??= {});
    // Tilbudsavisen er så lille, at den almindelige søgning også finder det økologiske.
    const terms = new Set(items.flatMap((i) => (eco && chain !== FLYER ? [...i.q, ...i.qEco] : i.q)));
    const need = [...terms].filter((t) => !have[t]);
    const out = [];
    for (let i = 0; i < need.length; i += 20) out.push({ chain, part: need.slice(i, i + 20) });
    return out;
  });
  const done = await Promise.allSettled(jobs.map(async ({ chain, part }) => {
    const d = await search(chain, part, key);
    cache.asOf = d.as_of ?? cache.asOf;
    d.results.forEach((x, i) => {
      cache.data[chain][part[i]] = x.products.map(({ id, name, brand, quantity, unit, subcategory_slug, chain_price }) => ({ id, name, brand, quantity, unit, subcategory_slug, chain_price }));
    });
  }));
  try { localStorage.setItem(CACHE, JSON.stringify(cache)); } catch { /* fuldt lager: priserne vises alligevel */ }
  const failed = done.find((x) => x.status === 'rejected');
  if (failed) throw failed.reason;
  return cache;
}

/* ---------- Visning ---------- */

let run = 0; // et nyt opslag gør et gammelt svar ugyldigt

export async function openShops(list) {
  const dialog = $('#prices');
  $('#prices-close').onclick = () => dialog.close();
  dialog.onclose = () => { run++; };
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  const key = localStorage.getItem(KEY);
  if (!key) return askForKey(list);
  const mine = ++run;
  const body = $('#prices-body');
  body.innerHTML = '<p class="hint" role="status">Henter dagens priser …</p>';
  const items = toItems(list.lines, list.factor);
  const eco = wantEco();
  try {
    const cache = await loadPrices(items, key, eco);
    if (mine === run) showResult(list, items, cache, eco);
  } catch (e) {
    if (mine !== run) return;
    if (e.badKey) return askForKey(list, e.message);
    body.innerHTML = `<p class="error" role="alert">${esc(e instanceof PriceError ? e.message : 'Priserne kunne ikke vises. Prøv igen.')}</p><button class="btn primary" type="button">Prøv igen</button>`;
    $('.btn', body).onclick = () => openShops(list);
  }
}

function askForKey(list, error = '') {
  const body = $('#prices-body');
  body.innerHTML = `<form>
    <p>Priserne kommer fra Prej. Du skal bruge en gratis nøgle, og den indsættes én gang på hver enhed.</p>
    <ol><li>Hent nøglen på <a href="https://prej.dk/api" target="_blank" rel="noopener">prej.dk/api</a> med din e-mail.</li><li>Kopiér den, og indsæt den her.</li></ol>
    <label>Nøgle<input name="key" type="password" placeholder="prej_…" autocomplete="off" required></label>
    <p class="hint">Nøglen gemmes kun i denne browser og sendes kun til Prej. Gratis nøgler har 200 opslag om ugen. En opskrift bruger typisk 4-11, og samme vare slås kun op én gang om dagen.</p>
    <p class="error" role="alert">${esc(error)}</p>
    <button class="btn primary" type="submit">Hent priser</button></form>`;
  $('form', body).onsubmit = (e) => {
    e.preventDefault();
    localStorage.setItem(KEY, e.target.elements.key.value.trim());
    openShops(list);
  };
}

function showResult(list, items, cache, eco) {
  const body = $('#prices-body');
  const offers = (item, organic) => Object.fromEntries([...SHOPS, FLYER].map((c) =>
    [c, pick(item, [...item.q, ...(organic ? item.qEco : [])].flatMap((q) => cache.data[c][q] ?? []), organic)]));
  const rows = items.map((item, i) => {
    const plain = offers(item, false);
    const best = eco ? offers(item, true) : plain;
    return { i, item, on: !item.base, plain, best, offers: best };
  });
  let chosen = null; // null: den billigste enkelte butik

  // Er økologisk meget dyrere, kan den enkelte vare skiftes til almindelig og tilbage igen.
  const swap = (row, l) => {
    if (!eco || !l?.chain) return '';
    if (row.offers === row.plain) return `<button type="button" class="swap" data-swap="${row.i}">Vælg økologisk igen</button>`;
    const saves = l.eco && row.plain[l.chain] ? l.total - row.plain[l.chain].total : 0;
    return saves >= 1000 ? `<button type="button" class="swap" data-swap="${row.i}">Vælg almindelig, spar ${kr(saves)}</button>` : '';
  };
  const line = (row, l, off) => `<li><label class="${off ? 'off' : ''}"><input type="checkbox" data-row="${row.i}" ${row.on ? 'checked' : ''}>
    <span>${esc(row.item.navn)}<small>${l?.chain
      ? `${l.n} × ${esc(l.name)}${l.size ? `, ${esc(l.size)}` : ''}${l.eco ? ' <span class="eco">Øko</span>' : ''}${l.offer ? ' <span class="tag">Tilbud</span>' : ''}${l.sure ? '' : ' <span class="tag">Tjek varen</span>'}`
      : 'Prisen er et skøn ud fra de andre butikker'}</small></span>
    <span class="price">${l?.chain ? kr(l.total) : l ? about(l.total) : ''}</span></label>${off ? '' : swap(row, l)}</li>`;

  function render() {
    const { single, pair, unknown } = compare(rows.filter((r) => r.on), SHOPS, eco);
    const plans = [...single, ...(pair ? [pair] : [])];
    const id = (p) => p.chains.join('+');
    const plan = plans.find((p) => id(p) === chosen) ?? single[0];
    const spare = rows.filter((r) => !r.on);
    const flyer = plan ? rows.filter((r) => r.on && r.offers[FLYER] && SHOPS.every((c) => !r.offers[c] || (r.offers[c].total > r.offers[FLYER].total && (r.offers[FLYER].eco || !r.offers[c].eco)))) : [];
    const mostEco = Math.max(...plans.map((p) => p.eco));
    const note = (p) => [
      p === single[0] && single.length > 1 && 'Billigst, hvis du kun vil ét sted hen',
      eco && `${p.eco} af ${p.lines.length} varer er økologiske${p.eco === mostEco && p.eco > (single[0]?.eco ?? 0) ? ', flest af alle' : ''}`,
      p === pair && pair.total < single[0].total && `Spar ${kr(single[0].total - pair.total)} ved at handle to steder`,
      p.missing.length && `Pris på ${p.missing.map((l) => l.row.item.navn.toLowerCase()).join(', ')} er skønnet`,
    ].filter(Boolean).map(esc).join('. ');

    body.innerHTML = `<p class="hint">${esc(list.title)}</p>
      <label class="eco-switch"><input type="checkbox" name="eco" ${eco ? 'checked' : ''}>Gå efter økologisk</label>
      ${plan ? `<fieldset class="plans"><legend>Hvor vil du handle?</legend>${plans.map((p) => `<label><input type="radio" name="plan" value="${id(p)}" ${p === plan ? 'checked' : ''}><b>${esc(shopNames(p.chains))}</b><b class="price">${about(p.total)}</b>${note(p) ? `<small>${note(p)}</small>` : ''}</label>`).join('')}</fieldset>
      ${[...plan.chains, null].map((c) => {
        const ls = plan.lines.filter((l) => l.chain === c);
        return ls.length ? `<h3>${c ? esc(NAMES[c]) : 'Ikke fundet her'}</h3><ul class="buy">${ls.map((l) => line(l.row, l)).join('')}</ul>` : '';
      }).join('')}` : '<p>Der er ingen varer med pris på listen. Sæt kryds ved det, du mangler.</p>'}
      ${unknown.length ? `<h3>Ingen pris fundet</h3><ul class="buy">${unknown.map((r) => line(r)).join('')}</ul>` : ''}
      ${plan || unknown.length ? '<button class="btn primary" type="button" id="prices-copy">Kopiér listen</button>' : ''}
      ${flyer.length ? `<h3>Billigere i 365discounts tilbudsavis</h3><p class="hint">365discount offentliggør ikke normalpriser, så butikken kan ikke sammenlignes på hele listen. Tjek størrelsen på varen.</p><ul class="buy">${flyer.map((r) => { const o = r.offers[FLYER]; return `<li><label><span></span><span>${esc(r.item.navn)}<small>${o.n} × ${esc(o.name)}${o.size ? `, ${esc(o.size)}` : ''}</small></span><span class="price">${kr(o.total)}</span></label></li>`; }).join('')}</ul>` : ''}
      ${spare.length ? `<h3>Har du det hjemme?</h3><p class="hint">Basisvarer er ikke regnet med. Sæt kryds ved det, du mangler.</p><ul class="buy">${spare.map((r) => {
        const c = plan?.chains.filter((x) => r.offers[x]).sort((a, b) => r.offers[a].total - r.offers[b].total)[0];
        return line(r, c && { chain: c, ...r.offers[c] }, true);
      }).join('')}</ul>` : ''}
      <p class="hint">Vejledende priser${cache.asOf ? ` fra ${new Date(`${cache.asOf}T12:00`).toLocaleDateString('da-DK', { day: 'numeric', month: 'long' })}` : ''} for hele pakker. De kan afvige i din butik. <a href="https://prej.dk" target="_blank" rel="noopener">Data fra Prej</a></p>`;

    $('#prices-copy')?.addEventListener('click', async () => {
      const text = [`${list.title}${plan ? `, ${about(plan.total)}` : ''}`,
        ...(plan ? [...plan.chains, null].flatMap((c) => {
          const ls = plan.lines.filter((l) => l.chain === c);
          return ls.length ? ['', c ? NAMES[c] : 'Køb et andet sted', ...ls.map((l) => (c ? `${l.n} × ${l.name}${l.size ? `, ${l.size}` : ''} (${kr(l.total)})` : l.row.item.navn))] : [];
        }) : []),
        ...(unknown.length ? ['', 'Uden pris', ...unknown.map((r) => r.item.navn)] : [])].join('\n');
      try { await navigator.clipboard.writeText(text); flash('Listen er kopieret'); }
      catch { flash('Kunne ikke kopiere. Prøv igen'); }
    });
  }
  // Beskeden vises i knappen, for toasten ligger bag dialogen.
  const flash = (text) => {
    const b = $('#prices-copy');
    b.textContent = text;
    setTimeout(() => { if (b.isConnected) b.textContent = 'Kopiér listen'; }, 2500);
  };

  body.onchange = (e) => {
    const t = e.target;
    if (t.name === 'eco') {
      localStorage.setItem(ECO, t.checked ? '1' : '0');
      return openShops(list);
    }
    if (t.name === 'plan') chosen = t.value;
    else if (t.dataset.row) rows[t.dataset.row].on = t.checked;
    else return;
    render();
    $(t.name === 'plan' ? `[value="${t.value}"]` : `[data-row="${t.dataset.row}"]`, body)?.focus({ preventScroll: true });
  };
  body.onclick = (e) => {
    const b = e.target.closest('[data-swap]');
    if (!b) return;
    const row = rows[b.dataset.swap];
    row.offers = row.offers === row.plain ? row.best : row.plain;
    render();
    $(`[data-swap="${row.i}"]`, body)?.focus({ preventScroll: true });
  };
  render();
}
