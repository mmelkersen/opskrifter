import test from 'node:test';
import assert from 'node:assert/strict';
import { sections, callout, search, scaleLine, parseNum, shoppingList, slug, splitLines, NUMBERING } from '../lib.js';

const s = (line, f) => { const { amount, rest } = scaleLine(line, f); return `${amount} ${rest}`.trim(); };
const R = (titel, ingredienser, fremgangsmaade = [], x = {}) => ({ titel, ingredienser, fremgangsmaade, ...x });
const find = (rs, q) => search(rs, q).map((x) => x.r.titel).sort();

test('mængder skaleres', () => {
  assert.equal(s('250 g mel', 2), '500 g mel');
  assert.equal(s('250g mel', 1.5), '375 g mel');
  assert.equal(s('½ tsk salt', 2), '1 tsk salt');
  assert.equal(s('1 1/2 dl mælk', 2), '3 dl mælk');
  assert.equal(s('3 æg', 0.5), '1½ æg');
  assert.equal(s('1 løg', 1 / 3), '⅓ løg');
  assert.equal(s('2-3 fed hvidløg', 2), '4-6 fed hvidløg');
  assert.equal(s('ca. 1,5 kg kartofler', 2), 'ca. 3 kg kartofler');
  assert.equal(s('1.000 g mel', 2), '2000 g mel');
  assert.equal(s('1 dåse tomater (400 g)', 3), '3 dåse tomater (400 g)');
  assert.equal(s('2 gulerødder', 2), '4 gulerødder');
});
test('linjer uden mængde røres ikke', () => {
  for (const l of ['salt og peber', '00-mel til udrulning', 'Dej:', '2 lag:']) assert.equal(s(l, 4), l);
});
test('faktor 1 bevarer teksten', () => assert.equal(s('1 1/2 dl mælk', 1), '1 1/2 dl mælk'));
test('parseNum', () => { assert.equal(parseNum('0.125'), 0.125); assert.equal(parseNum('1¾'), 1.75); });

test('æg findes, men ikke læg/pålæg/ægte', () => {
  const rs = [R('A', ['3 æg']), R('B', ['2 æggeblommer']), R('C', ['pålæg'], ['Læg dejen til side']), R('D', ['ægte vanilje']), R('E', [], ['Pisk æg og sukker'])];
  assert.deepEqual(find(rs, 'æg'), ['A', 'B', 'E']);
  assert.deepEqual(find(rs, 'ÆG'), ['A', 'B', 'E']);
});
test('sammensatte ord, bøjning og flere ord', () => {
  const rs = [R('Brød', ['500 g hvedemel', '1 dl vand']), R('Suppe', ['4 kartofler', '1 tomat']), R('And', ['1 and', '2 dl vand'])];
  assert.deepEqual(find(rs, 'mel'), ['Brød']);
  assert.deepEqual(find(rs, 'and'), ['And']);
  assert.deepEqual(find(rs, 'kartoffel'), ['Suppe']);
  assert.deepEqual(find(rs, 'tomater'), ['Suppe']);
  assert.deepEqual(find(rs, 'vand mel'), ['Brød']);
  assert.equal(find(rs, '').length, 3);
});
test('alle felter søges', () => {
  const r = R('X', [], [], { noter: 'fra mormor', tags: ['jul'], kategori: 'Dessert', beskrivelse: 'sprød', kilde: 'Politiken' });
  for (const q of ['mormor', 'jul', 'dessert', 'sprød', 'politiken']) assert.deepEqual(find([r], q), ['X'], q);
});
test('slug og linjer', () => {
  assert.equal(slug('Rødgrød på Æble!'), 'roedgroed-paa-aeble');
  assert.deepEqual(splitLines('1. Pisk\n\n2) Bag\n', NUMBERING), ['Pisk', 'Bag']);
});
test('indkøbsliste', () => {
  assert.equal(shoppingList({ titel: 'Pandekager', enhed: 'personer' }, 6, 1.5, ['250 g mel', '3 æg', 'citron']), 'Pandekager (6 personer)\n375 g mel\n4½ æg\ncitron');
});
test('opdeling i dele', () => {
  assert.deepEqual(sections(['Mousse (30 min):', 'Pisk', 'Saml:']), [{ title: 'Mousse', time: '30 min', lines: ['Pisk'] }, { title: 'Saml', time: '', lines: [] }]);
  assert.deepEqual(sections(['Pisk']), [{ title: '', time: '', lines: ['Pisk'] }]);
  assert.deepEqual(sections(), []);
  assert.deepEqual(['Færdig når den er fast', 'Tip: Brug fryseren', 'Gør det færdigt'].map(callout), ['done', 'tip', '']);
});
