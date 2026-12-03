import { describe, expect, it } from 'vitest';
import { SHEAR_MIN_DEPTH, arrivedDepth, bedShear } from '../src/core/derived';
import { SWESolver, defaultSolverParams } from '../src/core/solver';

describe('arrival-time map', () => {
  it('covers only the cells the flood arrived in', () => {
    // max depth:  dry | film below the arrival depth | arrived at t=0 | arrived later
    const maxH = new Float32Array([0, 0.03, 0.4, 1.2]);
    const arrival = new Float32Array([-1, -1, 0, 5400]);
    const d = arrivedDepth(maxH, arrival);
    expect(Array.from(d)).toEqual([0, 0, maxH[2], maxH[3]]);
    // t = 0 is an arrival (initially wet), not "no data"
    expect(d[2]).toBeGreaterThan(0);
  });

  it('reuses the buffer it is given', () => {
    const out = new Float32Array(2);
    expect(arrivedDepth([1, 1], [-1, 3], out)).toBe(out);
    expect(Array.from(out)).toEqual([0, 1]);
    expect(arrivedDepth([1, 1, 1], [0, 0, 0], out)).not.toBe(out); // wrong size: a fresh one
  });

  it('hides exactly the films the solver never stamps an arrival time on', () => {
    // A 3 cm film on a flat closed bed: above a 2 cm display threshold, below the 5 cm arrival depth.
    // One cell starts with 20 cm, so the film next to it deepens and the far end stays a film.
    const nx = 30;
    const ny = 3;
    const params = { ...defaultSolverParams(), manning: 0.03, arrivalDepth: 0.05 };
    const solver = new SWESolver({ nx, ny, dx: 1, dy: 1 }, new Float32Array(nx * ny), params);
    const h0 = new Float32Array(nx * ny).fill(0.03);
    for (let j = 0; j < ny; j++) h0[j * nx] = 0.2;
    solver.setState(h0);
    for (let k = 0; k < 20; k++) solver.step(Infinity);
    const showDepth = 0.02;
    const drawn = arrivedDepth(solver.maxH, solver.arrival);
    let films = 0;
    let arrived = 0;
    for (let c = 0; c < nx * ny; c++) {
      const stamped = solver.arrival[c] >= 0;
      // drawn as water in the arrival map <=> the solver has an arrival time for it
      expect(drawn[c] >= showDepth, `cell ${c}`).toBe(stamped);
      if (stamped) arrived++;
      else if (solver.maxH[c] >= showDepth) films++;
    }
    // the case has both kinds of cell, or it proves nothing
    expect(arrived).toBeGreaterThan(0);
    expect(films).toBeGreaterThan(0);
  });
});

describe('bed shear stress', () => {
  it('follows the Manning law and is not evaluated in thin films', () => {
    // tau = rho g n^2 V^2 / h^(1/3): 1000 * 9.81 * 0.03^2 * 2^2 / 1 = 35.3 Pa
    expect(bedShear(1000, 9.81, 0.03, 1, 2, 0)).toBeCloseTo(35.316, 3);
    expect(bedShear(1000, 9.81, 0.03, 1, 1.2, 1.6)).toBeCloseTo(35.316, 3); // direction does not matter
    expect(bedShear(1000, 9.81, 0.03, SHEAR_MIN_DEPTH, 2, 0)).toBe(0);
    expect(bedShear(1000, 9.81, 0, 1, 2, 0)).toBe(0);
  });
});
