// Ren logik uden DOM: søgning og omregning af mængder. Testes i test/lib.test.js

/* ---------- Søgning ---------- */

// Tegn-for-tegn, så positioner passer med originalteksten ved fremhævning.
const FOLD = { é: 'e', è: 'e', ê: 'e', ë: 'e', à: 'a', á: 'a', â: 'a', ä: 'æ', ö: 'ø', ü: 'u', ú: 'u', û: 'u', ù: 'u', í: 'i', ì: 'i', î: 'i', ï: 'i', ó: 'o', ô: 'o', ò: 'o', ç: 'c', ñ: 'n' };
export const norm = (s) => String(s ?? '').toLowerCase().replace(/[^\x00-\x7fæøå]/g, (c) => FOLD[c] ?? c);

// Korte søgeord rammer let forkerte ord ("æg" i "læg dejen", "and" i "vand").
const NOT = { æg: /^ægte/, and: /vand$|^and(re|en|et)|[^e]and$/, mel: /karamel|^mel(on|lem)/, ris: /^rist/, is: /^især/ };
const ALSO = { æg: /(spejl|vagtel|rør|påske|høns|hønse|ande|gåse)æg/ };
const PLURALS = [['kartoffel', 'kartofler'], ['gulerod', 'gulerødder'], ['nød', 'nødder'], ['bønne', 'bønner'], ['and', 'ænder']];

function variants(token) {
  const out = new Set([token]);
  for (const g of PLURALS) if (g.includes(token)) g.forEach((x) => out.add(x));
  if (/er$/.test(token) && token.length >= 5) out.add(token.slice(0, -1));
  const stem = token.replace(/(erne|ene|er|en)$/, '');
  if (stem.length >= 4) out.add(stem);
  return [...out];
}

export const tokenize = (q) => (norm(q).match(/[\p{L}\p{N}]+/gu) ?? []).map(variants);

function wordHit(word, v, loose) {
  if (ALSO[v]?.test(word)) return true;
  if (NOT[v]?.test(word)) return false;
  if (word.startsWith(v)) return true;
  if (v.length >= 4) return word.includes(v);
  return loose && v.length === 3 && word.endsWith(v); // hvedemel, jasminris
}

/** Finder [start, slut] for hvert ord i teksten, som matcher søgeordet. */
export function hits(text, vs, loose = false) {
  const out = [];
  for (const m of norm(text).matchAll(/[\p{L}\p{N}]+/gu)) {
    const v = vs.find((x) => wordHit(m[0], x, loose));
    if (v) {
      const at = m.index + m[0].indexOf(v);
      out.push([at, at + v.length]);
    }
  }
  return out;
}

const FIELDS = [
  ['titel', 5, true], ['ingredienser', 3, true], ['tags', 3, true], ['kategori', 3, true],
  ['beskrivelse', 1, false], ['fremgangsmaade', 1, false], ['noter', 1, false], ['kilde', 1, false],
];

/** Alle søgeord skal findes et sted i opskriften. Returnerer score og de linjer, der gav et hit. */
export function matchRecipe(r, tokens) {
  let score = 0;
  const lines = new Set();
  for (const vs of tokens) {
    let found = false;
    for (const [field, weight, loose] of FIELDS) {
      for (const line of [r[field] ?? []].flat()) {
        if (!hits(line, vs, loose).length) continue;
        found = true;
        score += weight;
        if (field !== 'titel' && field !== 'kategori') lines.add(line);
        break;
      }
    }
    if (!found) return null;
  }
  return { score, lines: [...lines] };
}

export function search(recipes, query) {
  const tokens = tokenize(query);
  return recipes
    .map((r) => ({ r, m: matchRecipe(r, tokens) }))
    .filter((x) => x.m)
    .sort((a, b) => b.m.score - a.m.score || a.r.titel.localeCompare(b.r.titel, 'da'));
}

/* ---------- Mængder ---------- */

const FRAC = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8 };
const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+\s*[½¼¾⅓⅔⅛]|[½¼¾⅓⅔⅛]|\d+(?:[.,]\d+)*)`;
export const LINE = new RegExp(String.raw`^((?:ca\.?|cirka)\s+)?(${NUM})(?:(\s*[-–]\s*)(${NUM}))?(?=\s|\p{L}|$)(.*)$`, 'iu');
const DECIMAL_UNIT = /^\s*(g|gr|gram|kg|mg|ml|cl|l|liter|cm)(?!\p{L})\.?/iu;

export function parseNum(s) {
  s = s.trim();
  let m;
  if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1] + m[2] / m[3];
  if ((m = s.match(/^(\d+)\/(\d+)$/))) return m[1] / m[2];
  if ((m = s.match(/^(\d*)\s*([½¼¾⅓⅔⅛])$/))) return +(m[1] || 0) + FRAC[m[2]];
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) return +s.replaceAll('.', ''); // 1.000 g
  return parseFloat(s.replace(',', '.'));
}

const dec = (n, d) => n.toLocaleString('da-DK', { maximumFractionDigits: d, useGrouping: false });

export function formatNum(n, decimalUnit) {
  if (decimalUnit) return dec(n, n >= 20 ? 0 : n >= 5 ? 1 : 2);
  const whole = Math.floor(n + 0.04);
  const rest = n - whole;
  if (Math.abs(rest) <= 0.04 && whole > 0) return String(whole);
  for (const [sign, val] of Object.entries(FRAC)) {
    if (Math.abs(rest - val) < 0.02) return (whole || '') + sign;
  }
  return dec(n, n < 1 ? 2 : 1);
}

/** "Dej:" er en overskrift mellem ingredienserne. */
export const isHeading = (line) => /:\s*$/.test(line);

/** "Mousse (30 min):" bliver til navn og tid. */
export function parseHeading(line) {
  const m = line.replace(/:\s*$/, '').match(/^(.*?)\s*(?:\(([^()]*)\))?$/);
  return { title: m[1], time: m[2] ?? '' };
}

/** Deler en liste op i dele efter overskrifterne. Linjer før første overskrift får en del uden navn. */
export function sections(lines = []) {
  const out = [];
  for (const line of lines) {
    if (isHeading(line)) out.push({ ...parseHeading(line), lines: [] });
    else {
      if (!out.length) out.push({ title: '', time: '', lines: [] });
      out.at(-1).lines.push(line);
    }
  }
  return out;
}

/** Linjer som "Færdig når ..." og "Tip: ..." er ikke trin, men fremhævede beskeder. */
export const callout = (line) => (/^færdig,? når\b/i.test(line) ? 'done' : /^tip:/i.test(line) ? 'tip' : '');

/** Deler linjen i mængde og resten, og ganger mængden med faktoren. */
export function scaleLine(line, factor = 1) {
  const m = line.match(LINE);
  if (!m || isHeading(line)) return { amount: '', rest: line };
  const [, ca = '', a, dash, b, tail] = m;
  const unit = tail.match(DECIMAL_UNIT);
  const f = (s) => (factor === 1 ? s : formatNum(parseNum(s) * factor, !!unit));
  return { amount: ca + f(a) + (b ? dash + f(b) : ''), rest: tail.trimStart() };
}

/** Indkøbsliste som ren tekst: titel først og så én vare pr. linje, så Noter kan lave den til en tjekliste. */
export function shoppingList(r, count, factor, lines) {
  return [`${r.titel} (${dec(count, 1)} ${r.enhed})`, ...lines.map((l) => {
    const { amount, rest } = scaleLine(l, factor);
    return `${amount} ${rest}`.trim();
  })].join('\n');
}

/* ---------- Formular ---------- */

export const splitLines = (text, strip) =>
  text.split('\n').map((l) => l.trim().replace(strip, '').trim()).filter(Boolean);
export const BULLET = /^[-*•–]\s+/;
export const NUMBERING = /^(\d+[.)]|[-*•–])\s+/;

export const slug = (s) =>
  norm(s).replaceAll('æ', 'ae').replaceAll('ø', 'oe').replaceAll('å', 'aa')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'opskrift';
