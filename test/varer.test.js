import test from 'node:test';
import assert from 'node:assert/strict';
import { toItems, parseNeed, packs, pick, isEco, compare } from '../varer.js';

const names = (...l) => toItems(l).map((i) => i.navn);
const prod = (name, quantity, unit, price, subcategory_slug = null, x = {}) => ({ id: 1, name, quantity, unit, subcategory_slug, chain_price: { price, unit_price: 1, multi_buy: null, ...x } });

test('linjer bliver til varer', () => {
  assert.deepEqual(names('250 g hvedemel', 'Fyld:', '1 dl lunkent vand', 'salt og peber', '½ rødløg, finthakket', '1 løg'), ['Hvedemel', 'Salt', 'Peber', 'Rødløg', 'Løg']);
  assert.deepEqual(names('2 spsk smør eller olie', '1 tsk stødt koriander', 'friskhakket persille eller koriander', '45 g sukker eller rørsukker'), ['Smør', 'Stødt koriander', 'Persille', 'Sukker']);
  assert.deepEqual(names('3 dl yoghurt med høj fedtprocent, f.eks. græsk', 'yoghurt naturel', '50 g hvid chokolade (eller mørk)', '2 spsk koncentreret tomatpuré', '400 g hakkede tomater'), ['Græsk yoghurt', 'Yoghurt naturel', 'Hvid chokolade', 'Tomatpuré', 'Hakkede tomater']);
  assert.deepEqual(names('1 drageblod'), ['drageblod']);
});
test('behov', () => {
  assert.deepEqual(parseNeed('1½ dl fløde', 2).need, { n: 300, unit: 'ml' });
  assert.deepEqual(parseNeed('1 lille dåse majs (cirka 150 g)', 2).need, { n: 300, unit: 'g' });
  assert.deepEqual(parseNeed('2-3 fed hvidløg').need, { n: 3, unit: 'fed' });
  assert.equal(parseNeed('smør til stegning').need, null);
});
test('samme vare samles, og blommer og hvider deler æg', () => {
  const [egg] = toItems(['4 æggeblommer', '3 æggehvider']);
  assert.deepEqual(egg.needs, [{ n: 4, unit: 'stk' }]);
  const [milk, ...rest] = toItems(['5 dl mælk', '8 dl mælk']);
  assert.equal(rest.length, 0);
  assert.equal(packs(milk, { quantity: 1000, unit: 'ml' }), 2);
});
test('pakker regnes ud på tværs af enheder', () => {
  const [onion] = toItems(['3 løg']);
  assert.equal(packs(onion, { quantity: 1000, unit: 'g' }), 1);
  const [butter] = toItems(['1 dl smør', '120 g smør']);
  assert.equal(packs(butter, { quantity: 200, unit: 'g' }), 2);
});
test('kun den rigtige vare vælges, billigste først', () => {
  const [chicken] = toItems(['600 g kyllingefilet']);
  assert.equal(pick(chicken, [prod('Kyllingefilet i skiver', 90, 'g', 1000, 'paalaeg')]), null);
  const p = pick(chicken, [prod('Kyllingebrystfilet', 300, 'g', 3000, 'kylling'), prod('Kyllingefilet', 1000, 'g', 7000, 'kylling')]);
  assert.deepEqual([p.n, p.total], [2, 6000]);
  const [lemon] = toItems(['1 citron']);
  assert.equal(pick(lemon, [prod('Energidrik citron', 1, 'stk', 100, 'sodavand'), prod('Yoghurt Citron', 1, 'stk', 100)]), null);
});
test('mængderabat', () => {
  const [cream] = toItems(['1 l piskefløde']);
  assert.equal(pick(cream, [prod('Piskefløde', 500, 'ml', 2000, 'floede', { multi_buy: { quantity: 2, price: 3000 } })]).total, 3000);
});
test('sammenligning', () => {
  const o = (total) => ({ total });
  const rows = [{ offers: { a: o(100), b: o(200) } }, { offers: { a: o(300), b: o(100) } }, { offers: { a: null, b: o(50) } }, { offers: {} }];
  const { single, pair, unknown } = compare(rows, ['a', 'b']);
  assert.deepEqual(single.map((p) => [p.chains[0], p.total, p.missing.length]), [['b', 350, 0], ['a', 450, 1]]);
  assert.equal(pair.total, 250);
  assert.equal(unknown.length, 1);
});
test('økologisk går forud for prisen', () => {
  const [milk] = toItems(['1 l mælk']);
  const list = [prod('Letmælk', 1000, 'ml', 1000, 'maelk'), prod('Letmælk øko', 1000, 'ml', 1400, 'maelk')];
  assert.equal(pick(milk, list).total, 1000);
  assert.equal(pick(milk, list, true).total, 1400);
  assert.equal(pick(milk, list.slice(0, 1), true).eco, false);
  assert.deepEqual(milk.qEco, ['øko letmælk']);
  assert.deepEqual(['ØGO Passata', 'Salling ØKO Løg', 'Økologisk løg', 'Letmælk'].map((name) => isEco({ name })), [true, true, true, false]);
  const rows = [{ offers: { a: { total: 100 }, b: { total: 200, eco: true } } }, { offers: { a: { total: 100, eco: true }, b: { total: 300, eco: true } } }];
  const r = compare(rows, ['a', 'b'], true);
  assert.deepEqual([r.single[0].total, r.single[0].eco, r.pair.total, r.pair.eco], [200, 1, 300, 2]);
});
