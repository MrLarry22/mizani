// Small linear-programme solver: two-phase simplex with Bland's rule.
// Minimise c·x subject to rows [{a, op, b}] and bounds lo <= x <= hi.
// op is '<=', '>=' or '='. Built for a dozen ingredients, not for big models.

const EPS = 1e-9;

export function solveLP({ c, rows, lo = [], hi = [] }) {
  const n = c.length;
  const low = c.map((_, j) => lo[j] ?? 0);
  const all = rows.map((r) => ({ a: r.a.slice(), op: r.op, b: r.b }));

  for (let j = 0; j < n; j++) {
    const top = hi[j] ?? Infinity;
    if (top < low[j] - EPS) return { status: 'infeasible' };
    if (top < Infinity) {
      const a = new Array(n).fill(0);
      a[j] = 1;
      all.push({ a, op: '<=', b: top });
    }
  }

  // Shift every variable so its lower bound is zero, then make b >= 0.
  const flip = { '<=': '>=', '>=': '<=', '=': '=' };
  for (const r of all) {
    r.b -= r.a.reduce((s, v, j) => s + v * low[j], 0);
    if (r.b < 0) {
      r.a = r.a.map((v) => -v);
      r.b = -r.b;
      r.op = flip[r.op];
    }
  }

  const m = all.length;
  const slacks = all.filter((r) => r.op !== '=').length;
  const artificials = all.filter((r) => r.op !== '<=').length;
  const width = n + slacks + artificials;
  const firstArtificial = n + slacks;
  const T = [];
  const basis = [];
  let s = n;
  let art = firstArtificial;

  for (const r of all) {
    const row = new Array(width + 1).fill(0);
    r.a.forEach((v, j) => (row[j] = v));
    row[width] = r.b;
    if (r.op === '<=') {
      row[s] = 1;
      basis.push(s++);
    } else {
      if (r.op === '>=') row[s++] = -1;
      row[art] = 1;
      basis.push(art++);
    }
    T.push(row);
  }

  const pivot = (pr, pc) => {
    const p = T[pr][pc];
    for (let j = 0; j <= width; j++) T[pr][j] /= p;
    for (let i = 0; i < m; i++) {
      const f = T[i][pc];
      if (i === pr || f === 0) continue;
      for (let j = 0; j <= width; j++) T[i][j] -= f * T[pr][j];
    }
    basis[pr] = pc;
  };

  const run = (cost, columns) => {
    for (let guard = 0; guard < 5000; guard++) {
      let enter = -1;
      for (let j = 0; j < columns; j++) {
        if (basis.includes(j)) continue;
        let reduced = cost[j];
        for (let i = 0; i < m; i++) reduced -= cost[basis[i]] * T[i][j];
        if (reduced < -EPS) {
          enter = j;
          break;
        }
      }
      if (enter < 0) return 'optimal';
      let leave = -1;
      let best = Infinity;
      for (let i = 0; i < m; i++) {
        if (T[i][enter] <= EPS) continue;
        const ratio = T[i][width] / T[i][enter];
        if (ratio < best - EPS || (Math.abs(ratio - best) <= EPS && basis[i] < basis[leave])) {
          best = ratio;
          leave = i;
        }
      }
      if (leave < 0) return 'unbounded';
      pivot(leave, enter);
    }
    return 'stalled';
  };

  if (artificials) {
    const phase1 = new Array(width).fill(0).map((_, j) => (j >= firstArtificial ? 1 : 0));
    run(phase1, width);
    const left = basis.reduce((t, b, i) => t + (b >= firstArtificial ? T[i][width] : 0), 0);
    if (left > 1e-7) return { status: 'infeasible' };
    // Swap any artificial still in the basis at zero for a real column.
    for (let i = 0; i < m; i++) {
      if (basis[i] < firstArtificial) continue;
      const j = T[i].findIndex((v, k) => k < firstArtificial && Math.abs(v) > 1e-7);
      if (j >= 0) pivot(i, j);
    }
  }

  const phase2 = new Array(width).fill(0);
  c.forEach((v, j) => (phase2[j] = v));
  const status = run(phase2, firstArtificial);
  if (status !== 'optimal') return { status };

  const x = low.slice();
  basis.forEach((b, i) => {
    if (b < n) x[b] += T[i][width];
  });
  return { status, x, value: x.reduce((t, v, j) => t + v * c[j], 0) };
}
