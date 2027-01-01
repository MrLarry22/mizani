import { solveLP } from './lp.js';

export const LIMIT_INFO = {
  cpMin: { name: 'Protein', unit: '%', kind: 'min', step: 0.5, safety: false },
  meMin: { name: 'Energy', unit: 'MJ/kg', kind: 'min', step: 0.5, safety: false },
  cfMax: { name: 'Fibre', unit: '%', kind: 'max', step: 2, safety: false },
  caPMin: { name: 'Calcium to phosphorus', unit: ': 1', kind: 'min', step: 0.25, safety: true },
};
export const NUTRIENT_OF = { cpMin: 'cp', meMin: 'me', cfMax: 'cf', caPMin: 'caP' };

// Energy estimated from the lab analysis (MAFF 1975 form). An estimate, not a measurement.
export function energy(i) {
  const nfe = Math.max(0, 100 - i.cp - i.cf - i.ee - i.ash);
  return 0.12 * i.cp + 0.31 * i.ee + 0.05 * i.cf + 0.14 * nfe;
}

export const costPerKg = (i) => i.price / (i.yield || 1);

function rowsFor(ings, limits) {
  const dm = ings.map((i) => i.dm / 100);
  const rows = [{ a: ings.map(() => 1), op: '=', b: 1 }];
  const add = (key, values, op) => {
    if (limits[key] == null || Number.isNaN(limits[key])) return;
    rows.push({ key, a: values.map((v, j) => dm[j] * (v - limits[key])), op, b: 0 });
  };
  add('cpMin', ings.map((i) => i.cp), '>=');
  add('meMin', ings.map(energy), '>=');
  add('cfMax', ings.map((i) => i.cf), '<=');
  if (limits.caPMin != null && !Number.isNaN(limits.caPMin)) {
    rows.push({ key: 'caPMin', a: ings.map((i, j) => dm[j] * (i.ca - limits.caPMin * i.p)), op: '>=', b: 0 });
  }
  return rows;
}

// What is in a mix. shares: {id: fraction of the mix as fed}
export function analyse(ings, shares) {
  let dm = 0, cp = 0, cf = 0, me = 0, ca = 0, p = 0, cost = 0, total = 0;
  for (const i of ings) {
    const x = shares[i.id] || 0;
    const d = (x * i.dm) / 100;
    total += x;
    dm += d;
    cp += d * i.cp;
    cf += d * i.cf;
    me += d * energy(i);
    ca += d * i.ca;
    p += d * i.p;
    cost += x * costPerKg(i);
  }
  const k = dm || 1;
  return { total, dm: dm * 100, cp: cp / k, cf: cf / k, me: me / k, ca: ca / k, p: p / k, caP: p > 0 ? ca / p : Infinity, costPerKg: cost };
}

export function meets(ings, shares, limits, tol = 1e-6) {
  const n = analyse(ings, shares);
  if (Math.abs(n.total - 1) > 1e-6) return false;
  for (const i of ings) {
    const x = (shares[i.id] || 0) * 100;
    if (x < i.min - 1e-6 || x > i.max + 1e-6) return false;
  }
  return Object.entries(LIMIT_INFO).every(([key, info]) => {
    if (limits[key] == null || Number.isNaN(limits[key])) return true;
    const v = n[NUTRIENT_OF[key]];
    return info.kind === 'min' ? v >= limits[key] - tol : v <= limits[key] + tol;
  });
}

function raw(ings, limits) {
  return solveLP({
    c: ings.map(costPerKg),
    rows: rowsFor(ings, limits),
    lo: ings.map((i) => i.min / 100),
    hi: ings.map((i) => i.max / 100),
  });
}

const toShares = (ings, x) => Object.fromEntries(ings.map((i, j) => [i.id, Math.abs(x[j]) < 1e-9 ? 0 : x[j]]));

// Cheapest mix on a 1% grid, so every batch can be weighed on an ordinary scale.
function onGrid(ings, exact, limits) {
  const used = ings.length <= 5 ? ings : ings.filter((i) => exact[i.id] > 1e-6 || i.min > 0);
  if (used.length > 6) return null;
  const reach = used.length > 4 ? 2 : 4;
  const centre = used.map((i) => Math.round(exact[i.id] * 100));
  let best = null;
  const walk = (k, left, pick) => {
    if (k === used.length - 1) {
      if (left < 0) return;
      const s = Object.fromEntries(ings.map((i) => [i.id, 0]));
      [...pick, left].forEach((v, j) => (s[used[j].id] = v / 100));
      if (!meets(ings, s, limits)) return;
      const cost = analyse(ings, s).costPerKg;
      if (!best || cost < best.cost - 1e-9) best = { shares: s, cost };
      return;
    }
    for (let d = -reach; d <= reach; d++) {
      const v = centre[k] + d;
      if (v >= 0 && v <= left) walk(k + 1, left - v, [...pick, v]);
    }
  };
  walk(0, 100, []);
  return best && best.shares;
}

export function solveRecipe(all, limits) {
  const ings = all.filter((i) => i.on);
  if (!ings.length) return { ok: false, reason: 'empty' };
  const r = raw(ings, limits);
  if (r.status !== 'optimal') return { ok: false, ...diagnose(ings, limits) };
  const exact = toShares(ings, r.x);
  const grid = onGrid(ings, exact, limits);
  const shares = grid || exact;
  return { ok: true, rounded: Boolean(grid), shares, exact, exactCostPerKg: r.value, ...analyse(ings, shares) };
}

// Explain why nothing works, and how far the ingredients can go.
export function diagnose(ings, limits) {
  const maxTotal = ings.reduce((s, i) => s + i.max, 0);
  const minTotal = ings.reduce((s, i) => s + i.min, 0);
  if (maxTotal < 100 - 1e-9) return { reason: 'maxTooLow', total: maxTotal };
  if (minTotal > 100 + 1e-9) return { reason: 'minTooHigh', total: minTotal };
  const blockers = [];
  for (const [key, info] of Object.entries(LIMIT_INFO)) {
    if (limits[key] == null) continue;
    const without = { ...limits, [key]: null };
    if (raw(ings, without).status !== 'optimal') continue;
    let bad = limits[key];
    let good = info.kind === 'min' ? 0 : 100;
    for (let k = 0; k < 40; k++) {
      const mid = (bad + good) / 2;
      if (raw(ings, { ...limits, [key]: mid }).status === 'optimal') good = mid;
      else bad = mid;
    }
    blockers.push({ key, name: info.name, unit: info.unit, want: limits[key], reachable: good });
  }
  return { reason: blockers.length ? 'limit' : 'several', blockers };
}

const PACK = 10;

// What the limits cost, what each price rise would do, and when an idle ingredient would earn a place.
export function insights(all, limits) {
  const ings = all.filter((i) => i.on);
  const base = raw(ings, limits);
  if (base.status !== 'optimal') return null;
  const packCost = base.value * PACK;
  const delta = (r) => (r.status === 'optimal' ? r.value * PACK - packCost : null);

  const limitCosts = [];
  for (const [key, info] of Object.entries(LIMIT_INFO)) {
    if (limits[key] == null) continue;
    const eased = info.kind === 'min' ? limits[key] - info.step : limits[key] + info.step;
    const d = delta(raw(ings, { ...limits, [key]: eased }));
    if (d != null && d < -0.5) limitCosts.push({ key, name: info.name, unit: info.unit, from: limits[key], to: eased, saving: -d, safety: info.safety });
  }

  const shocks = ings
    .map((i, j) => {
      const r = raw(ings.map((k) => (k.id === i.id ? { ...k, price: k.price * 1.2 } : k)), limits);
      return { id: i.id, name: i.name, rise: delta(r), share: base.x[j], newShare: r.x ? r.x[j] : null };
    })
    .filter((s) => s.rise > 0.05)
    .sort((a, b) => b.rise - a.rise);

  const idle = ings
    .filter((i, j) => base.x[j] < 1e-6)
    .map((i) => {
      const j = ings.indexOf(i);
      const enters = (price) => {
        const r = raw(ings.map((k) => (k.id === i.id ? { ...k, price } : k)), limits);
        return r.status === 'optimal' && r.x[j] > 1e-4;
      };
      if (!enters(0)) return { id: i.id, name: i.name, entry: null };
      let yes = 0, no = i.price;
      for (let k = 0; k < 40; k++) {
        const mid = (yes + no) / 2;
        if (enters(mid)) yes = mid;
        else no = mid;
      }
      return { id: i.id, name: i.name, price: i.price, entry: yes };
    });

  return { packCost, limitCosts, shocks, idle };
}

// Cumulative scale readings for weighing everything into one tub.
export function weighingSteps(all, shares, batchKg) {
  let sum = 0;
  return all
    .filter((i) => shares[i.id] > 1e-9)
    .sort((a, b) => shares[b.id] - shares[a.id])
    .map((i) => {
      const kg = shares[i.id] * batchKg;
      const from = sum;
      sum += kg;
      return { id: i.id, name: i.name, colour: i.colour, kg, from, to: sum };
    });
}
