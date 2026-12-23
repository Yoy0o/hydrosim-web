/**
 * Test 4 of the UK Environment Agency 2D benchmarks (Néelz & Pender 2013, report SC120002): a flood wave spreading over
 * a flat, dry 1000 m × 2000 m floodplain from a 20 m breach in the middle of the west side.
 *
 * `npm test` uses a 20 m grid so that CI stays fast; `npm run bench:ea4` uses the standard 5 m grid (several minutes).
 *
 * The set-up follows the published description, not the official data files. Reference values are derived from the
 * LISFLOOD-FP 8.0 DG2 results at 5 m of Shaw et al. (2021), https://doi.org/10.5281/zenodo.4661888, CC BY 4.0.
 */
import { expect, it } from 'vitest';
import { SWESolver, defaultSolverParams } from '../src/core/solver';

const FULL = import.meta.env.MODE === 'ea4-full';
const DX = FULL ? 5 : 20;
/** Tolerances: arrival time (min) and peak depth (m). */
const TOL = FULL ? { arrival: 1.5, depth: 0.004 } : { arrival: 6, depth: 0.012 };

/** Depth (m) that counts as arrival. */
const WET = 0.01;
/** Output points (m), arrival time (min) and peak depth (m) of LISFLOOD-FP DG2. */
const POINTS = [
  { x: 50, y: 1000, arrival: 10.22, peak: 0.3251 },
  { x: 100, y: 1000, arrival: 16.36, peak: 0.2745 },
  { x: 200, y: 1000, arrival: 30.39, peak: 0.2275 },
  { x: 300, y: 1000, arrival: 45.50, peak: 0.2002 },
  { x: 400, y: 1000, arrival: 61.49, peak: 0.1800 },
  { x: 300, y: 1300, arrival: 66.22, peak: 0.1755 },
];
const INFLOW: [number, number][] = [[0, 0], [300, 0], [3600, 20], [14400, 20], [18000, 0]];

it(`EA Test 4 on a ${DX} m grid agrees with LISFLOOD-FP 8.0`, () => {
  const nx = 1000 / DX;
  const ny = 2000 / DX;
  const breachCells = 20 / DX;
  const params = defaultSolverParams();
  params.order = 2;
  params.cfl = 0.45;
  params.manning = 0.05;
  params.boundaries = { west: { type: 'wall' }, east: { type: 'open' }, south: { type: 'open' }, north: { type: 'open' } };
  params.sources = Array.from({ length: breachCells }, (_, k) => ({
    x: DX / 2,
    y: 990 + (k + 0.5) * DX,
    radius: 0.1,
    series: INFLOW.map(([t, q]): [number, number] => [t, q / breachCells]),
  }));
  const s = new SWESolver({ nx, ny, dx: DX, dy: DX }, new Float64Array(nx * ny), params);

  // The points lie on cell corners; read the cell north-east of the corner in x and south of it in y, as LISFLOOD-FP does.
  const cells = POINTS.map((p) => s.idx(Math.floor(p.x / DX), Math.ceil(p.y / DX) - 1));
  const arrival = POINTS.map(() => NaN);
  const peak = POINTS.map(() => 0);
  const last = POINTS.map(() => 0);
  let tLast = 0;
  while (s.t < 18000 - 1e-9) {
    s.step(18000 - s.t);
    cells.forEach((c, k) => {
      const h = s.h[c];
      if (Number.isNaN(arrival[k]) && h >= WET) {
        arrival[k] = (tLast + ((s.t - tLast) * (WET - last[k])) / (h - last[k])) / 60;
      }
      peak[k] = Math.max(peak[k], h);
      last[k] = h;
    });
    tLast = s.t;
  }

  const rows = POINTS.map(
    (p, k) =>
      `(${p.x}, ${p.y})  arrival ${arrival[k].toFixed(1)} / ${p.arrival.toFixed(1)} min  ` +
      `peak depth ${peak[k].toFixed(3)} / ${p.peak.toFixed(3)} m`,
  );
  // eslint-disable-next-line no-console
  console.log(`[EA Test 4, ${DX} m] HydroSim / LISFLOOD-FP DG2\n  ${rows.join('\n  ')}`);

  const mb = s.massBalance();
  expect(mb.inflow).toBeCloseTo(285000, 0);
  expect(Math.abs(mb.error) / mb.inflow).toBeLessThan(1e-9);
  POINTS.forEach((p, k) => {
    expect(Math.abs(arrival[k] - p.arrival), `arrival at point ${k + 1}`).toBeLessThan(TOL.arrival);
    expect(Math.abs(peak[k] - p.peak), `peak depth at point ${k + 1}`).toBeLessThan(TOL.depth);
  });
}, 1_800_000);
