import test from 'node:test';
import assert from 'node:assert/strict';
import { INGREDIENTS, LIMITS, USUAL } from '../data/ingredients.js';
import { solveRecipe, analyse, meets, insights, weighingSteps, diagnose } from '../src/feed.js';

const copy = () => INGREDIENTS.map((i) => ({ ...i }));
const pct = (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round(v * 100)]));

test('starting prices give the case-study recipe: 8.0, 1.0, 0.7 and 0.3 kg', () => {
  const r = solveRecipe(copy(), LIMITS);
  assert.deepEqual(pct(r.shares), { pods: 80, germ: 10, cotton: 7, mineral: 3 });
  assert.equal((r.costPerKg * 10).toFixed(2), '161.17');
});
test('the weighable recipe meets every limit and is never cheaper than the exact answer', () => {
  const r = solveRecipe(copy(), LIMITS);
  assert.ok(meets(INGREDIENTS.filter((i) => i.on), r.shares, LIMITS));
  assert.ok(r.costPerKg >= r.exactCostPerKg - 1e-9);
  assert.ok((r.costPerKg - r.exactCostPerKg) * 10 < 3);
});
test('no mix on a 1% grid beats the chosen one', () => {
  const ings = copy().filter((i) => i.on);
  const chosen = solveRecipe(ings, LIMITS).costPerKg;
  for (let p = 0; p <= 80; p++) for (let g = 0; g <= 30; g++) {
    const s = { pods: p / 100, germ: g / 100, cotton: (97 - p - g) / 100, mineral: 0.03 };
    if (s.cotton >= 0 && meets(ings, s, LIMITS)) assert.ok(analyse(ings, s).costPerKg >= chosen - 1e-9);
  }
});
test('a dear ingredient loses its place to a cheaper one', () => {
  const ings = copy();
  ings.find((i) => i.id === 'sunflower').on = true;
  ings.find((i) => i.id === 'cotton').price = 95;
  const r = solveRecipe(ings, LIMITS);
  assert.ok(r.shares.sunflower > 0);
  assert.equal(r.shares.cotton, 0);
});
test('explains an impossible request and how far it can go', () => {
  const r = solveRecipe(copy(), { ...LIMITS, cpMin: 20 });
  assert.equal(r.ok, false);
  const b = r.blockers.find((x) => x.key === 'cpMin');
  assert.ok(b.reachable > 11 && b.reachable < 14);
  assert.ok(solveRecipe(copy(), { ...LIMITS, cpMin: b.reachable - 0.01 }).ok);
});
test('spots share limits that cannot add up to 100%', () => {
  const ings = copy().filter((i) => i.on).map((i) => ({ ...i, max: 20, min: 0 }));
  assert.equal(diagnose(ings, LIMITS).reason, 'maxTooLow');
  assert.equal(solveRecipe([], LIMITS).reason, 'empty');
});
test('insights: limits cost money, price rises hurt, idle ingredients have an entry price', () => {
  const ings = copy();
  ings.find((i) => i.id === 'bran').on = true;
  const r = insights(ings, LIMITS);
  assert.ok(r.limitCosts.every((l) => l.saving > 0));
  assert.ok(r.shocks.length && r.shocks[0].rise >= r.shocks.at(-1).rise);
  for (const i of r.idle) if (i.entry != null) assert.ok(i.entry <= i.price);
});
test('weighing steps add up to the batch', () => {
  const r = solveRecipe(copy(), LIMITS);
  const s = weighingSteps(INGREDIENTS, r.shares, 100);
  assert.deepEqual(s.map((x) => Math.round(x.to * 10) / 10), [80, 90, 97, 100]);
});
test('the comparison mix is complete', () => {
  assert.equal(Object.values(USUAL).reduce((a, b) => a + b, 0), 100);
});
