import test from 'node:test';
import assert from 'node:assert/strict';
import { solveLP } from '../src/lp.js';

const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) < t, `${a} is not close to ${b}`);

test('solves a textbook problem', () => {
  // max 3x + 5y, x <= 4, 2y <= 12, 3x + 2y <= 18. Answer 36 at (2, 6).
  const r = solveLP({ c: [-3, -5], rows: [{ a: [1, 0], op: '<=', b: 4 }, { a: [0, 2], op: '<=', b: 12 }, { a: [3, 2], op: '<=', b: 18 }] });
  near(r.value, -36); near(r.x[0], 2); near(r.x[1], 6);
});
test('handles equality, lower and upper bounds', () => {
  const r = solveLP({ c: [1, 2, 3], rows: [{ a: [1, 1, 1], op: '=', b: 1 }], lo: [0, 0.1, 0.2], hi: [0.5, 1, 1] });
  near(r.x[0], 0.5); near(r.x[1], 0.3); near(r.x[2], 0.2);
});
test('reports impossible and unbounded problems', () => {
  assert.equal(solveLP({ c: [1], rows: [{ a: [1], op: '>=', b: 2 }], hi: [1] }).status, 'infeasible');
  assert.equal(solveLP({ c: [1], rows: [], lo: [2], hi: [1] }).status, 'infeasible');
  assert.equal(solveLP({ c: [-1], rows: [{ a: [1], op: '>=', b: 1 }] }).status, 'unbounded');
});
test('does not cycle on a degenerate problem (Beale)', () => {
  const r = solveLP({ c: [-0.75, 150, -0.02, 6], rows: [{ a: [0.25, -60, -0.04, 9], op: '<=', b: 0 }, { a: [0.5, -90, -0.02, 3], op: '<=', b: 0 }, { a: [0, 0, 1, 0], op: '<=', b: 1 }] });
  near(r.value, -0.05);
});
test('copes with repeated equality rows', () => {
  const r = solveLP({ c: [1, 1], rows: [{ a: [1, 1], op: '=', b: 1 }, { a: [2, 2], op: '=', b: 2 }] });
  assert.equal(r.status, 'optimal'); near(r.value, 1);
});
