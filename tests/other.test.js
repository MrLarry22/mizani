import test from 'node:test';
import assert from 'node:assert/strict';
import { planGoat, feedFor, bestGain, FEED } from '../src/weigh.js';
import { monthsToCover, planPods, readBulletin } from '../src/pods.js';
import { batchCode, checkCode, createStore, clean, toCSV, totals, empty } from '../src/records.js';

test('one pack covers one goat for 40 days', () => {
  assert.equal(feedFor(40), 9.375);
  const p = planGoat({ now: 27.8, target: 30 });
  assert.equal(p.days, 40); assert.equal(p.packs, 1); assert.equal(p.feedCost, 390);
});
test('goat plans handle odd input', () => {
  assert.equal(planGoat({ now: 31, target: 30 }).reason, 'alreadyThere');
  assert.equal(planGoat({ now: 5, target: 30 }).reason, 'tooSmall');
  assert.equal(planGoat({ now: NaN, target: 30 }).reason, 'missing');
  assert.equal(planGoat({ now: 18, target: 30 }).tooLong, true);
  assert.equal(planGoat({ now: 27.8, target: 30, offerNow: 4400, offerThen: 5200 }).net, 410);
});
test('our own goats replace the published figure after ten of them', () => {
  const rows = (n) => Array.from({ length: n }, (_, i) => [{ tag: `G${i}`, date: '2027-01-01', kg: 20 }, { tag: `g${i} `, date: '2027-02-10', kg: 22.8 }]).flat();
  assert.equal(bestGain(rows(9)).from, 'published');
  const own = bestGain(rows(10));
  assert.equal(own.from, 'records'); assert.ok(Math.abs(own.gain - 0.07) < 1e-9);
  assert.equal(bestGain([]).gain, FEED.publishedGain);
});
test('pod buying covers every month until the next harvest', () => {
  assert.deepEqual(monthsToCover(0), [0, 1, 2, 3]);
  assert.deepEqual(monthsToCover(9), [9, 10, 11, 0, 1, 2, 3]);
  assert.deepEqual(monthsToCover(4), [4, 5, 6, 7]);
  const p = planPods({ start: 0, stockKg: 1000, packsPerMonth: 240, podKgPerPack: 8.7, phase: 'Alert', safety: 0.1 });
  assert.ok(Math.abs(p.need - 240 * 1.15 * 8.7 * 4 * 1.1) < 1e-6);
  assert.ok(Math.abs(p.buy - (p.need - 1000)) < 1e-6);
  assert.equal(p.runsOut, 0);
});
test('reads the wordings seen in county drought bulletins', () => {
  const a = readBulletin('BARINGO COUNTY Drought Early Warning Bulletin for April 2025. County ALERT Stable. 4.1.2 Goat Prices The current average price stands at Ksh 4,489, down from Ksh 4,604 recorded last month.');
  assert.deepEqual(a, { phase: 'Alert', goatPrice: 4489, previousPrice: 4604, month: 'April', year: 2025, county: 'Baringo' });
  assert.equal(readBulletin('The average market price for goats is Ksh 4.400, comparable to Ksh 4,169 in June 2024').goatPrice, 4400);
  assert.equal(readBulletin('Cattle fetched Ksh 23,490. Goat prices: a goat was stable at Kshs 4,131').goatPrice, 4131);
  assert.equal(readBulletin('The county was classified in the Alarm drought phase').phase, 'Alarm');
  assert.deepEqual(readBulletin(''), { phase: null, goatPrice: null, previousPrice: null, month: null, year: null, county: null });
});
test('batch codes count up and catch typing mistakes', () => {
  const a = batchCode('2027-01-04');
  const b = batchCode('2027-01-04', [a]);
  assert.match(a, /^M270104-01[A-Z]$/); assert.match(b, /^M270104-02[A-Z]$/);
  assert.ok(checkCode(a.toLowerCase()).ok);
  const swapped = a.replace('0104', '1004');
  assert.equal(checkCode(swapped).ok, false);
  assert.equal(checkCode('hello').reason, 'shape');
});
test('every single-digit slip in a batch code is caught', () => {
  const code = batchCode('2027-03-19');
  for (let i = 1; i < code.length - 1; i++) {
    if (!/\d/.test(code[i])) continue;
    for (const d of '0123456789') if (d !== code[i]) assert.equal(checkCode(code.slice(0, i) + d + code.slice(i + 1)).ok, false, code + ' ' + i + d);
  }
});
test('the store survives blocked or broken storage', () => {
  const blocked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  const s = createStore(blocked);
  s.add('sales', { date: '2027-01-02', packs: 2, price: 390 });
  assert.equal(s.data.sales.length, 1); assert.equal(s.saved, false);
  assert.equal(createStore({ getItem: () => '{broken', setItem() {} }).data.sales.length, 0);
});
test('imports keep good rows and drop bad ones', () => {
  const r = clean({ sales: [{ date: '2027-01-02', packs: 2, price: 390 }, { date: 'soon', packs: 1, price: 1 }, null], weighIns: 'x' });
  assert.equal(r.data.sales.length, 1); assert.equal(r.dropped, 2); assert.ok(r.valid);
  assert.equal(clean([1, 2]).valid, false);
});
test('CSV quotes commas and disarms formulas', () => {
  const csv = toCSV([{ id: 'x', buyer: '=HYPERLINK("a")', packs: -1, note: 'a, "b"' }]);
  assert.equal(csv, 'buyer,packs,note\r\n"\'=HYPERLINK(""a"")",-1,"a, ""b"""');
});
test('totals count repeat buyers and hold wet batches', () => {
  const d = empty();
  d.sales.push({ date: '2027-01-01', packs: 2, price: 390, buyer: 'A' }, { date: '2027-01-02', packs: 1, price: 390, buyer: 'a ' }, { date: '2027-01-02', packs: 1, price: 390, buyer: 'B' });
  d.batches.push({ code: 'x', date: '2027-01-01', kg: 100, moisture: 11 }, { code: 'y', date: '2027-01-01', kg: 100, moisture: 13 });
  const t = totals(d);
  assert.equal(t.packsSold, 4); assert.equal(t.sales, 1560); assert.equal(t.buyers, 2); assert.equal(t.repeat, 1); assert.equal(t.batchKg, 100); assert.equal(t.held, 1);
});
