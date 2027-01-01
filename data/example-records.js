// Invented records for the fictional Maganda Feeds case study. They show how the
// pages look when they are full. No real person, goat or sale is described here.
import { batchCode } from '../src/records.js';

export function exampleRecords() {
  const ex = { example: true };
  const mix = { pods: 0.8, germ: 0.1, cotton: 0.07, mineral: 0.03 };
  const recipes = [
    ['2026-11-02', 168.4, 203.1], ['2026-11-09', 166.9, 201.0], ['2026-11-16', 167.5, 203.8], ['2026-11-23', 161.2, 194.6],
    ['2026-11-30', 161.2, 194.6], ['2026-12-07', 163.8, 198.2], ['2026-12-14', 165.1, 200.9], ['2026-12-21', 161.2, 194.6],
  ].map(([date, packCost, usualCost], i) => ({ id: `r${i}`, date, packCost, usualCost, shares: mix, ...ex }));

  const batches = [];
  [['2026-12-01', 300, 10.8], ['2026-12-04', 300, 11.2], ['2026-12-08', 300, 13.4], ['2026-12-11', 300, 10.9], ['2026-12-15', 300, 11.6], ['2026-12-18', 300, 11.1], ['2026-12-22', 300, 10.6]].forEach(([date, kg, moisture], i) => {
    batches.push({ id: `b${i}`, code: batchCode(date, batches.map((b) => b.code)), date, kg, moisture, shares: mix, sample: true, ...ex });
  });

  const goats = [['K01', 24.6, 27.0], ['K02', 26.1, 28.3], ['K03', 27.9, 30.2], ['L04', 22.4, 24.3], ['L05', 25.0, 27.1], ['L06', 28.2, 30.9], ['M07', 23.8, 26.2], ['M08', 27.1, 29.0], ['N09', 26.6, 29.1], ['N10', 24.9, 27.2], ['P11', 28.0, 30.4], ['P12', 23.2, 25.0]];
  const weighIns = goats.flatMap(([tag, a, b], i) => [
    { id: `w${i}a`, date: '2026-11-07', tag, kg: a, ...ex },
    { id: `w${i}b`, date: '2026-12-17', tag, kg: b, ...ex },
  ]);

  const sales = [['2026-12-03', 'Customer 014', 2], ['2026-12-03', 'Customer 022', 3], ['2026-12-05', 'Trader 03', 15], ['2026-12-10', 'Customer 014', 2], ['2026-12-10', 'Customer 031', 1], ['2026-12-12', 'Trader 01', 20], ['2026-12-17', 'Customer 022', 4], ['2026-12-17', 'Customer 045', 2], ['2026-12-19', 'Trader 03', 12], ['2026-12-24', 'Customer 052', 3]]
    .map(([date, buyer, packs], i) => ({ id: `s${i}`, date, buyer, packs, price: 390, ...ex }));
  const collectors = [['2026-12-02', 'Collector 05', 84], ['2026-12-02', 'Collector 11', 62], ['2026-12-09', 'Collector 02', 110], ['2026-12-09', 'Collector 05', 75], ['2026-12-16', 'Collector 19', 58], ['2026-12-16', 'Collector 11', 91]]
    .map(([date, name, kg], i) => ({ id: `c${i}`, date, name, kg, rate: 6, ...ex }));
  return { recipes, batches, weighIns, sales, collectors, bulletins: [] };
}
