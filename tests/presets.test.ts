/** Every built-in case must load with its own description. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import ahr from '../public/data/ahr.json';
import ahrForcing from '../public/data/ahr2021_forcing.json';
import malpasset from '../public/data/malpasset.json';
import { PRESETS } from '../src/data/presets';

const bundled: Record<string, unknown> = {
  'ahr.json': ahr,
  'ahr2021_forcing.json': ahrForcing,
  'malpasset.json': malpasset,
};

describe('built-in cases', () => {
  afterEach(() => vi.unstubAllGlobals());

  for (const p of PRESETS) {
    it(`${p.id} loads with its own description`, async () => {
      vi.stubGlobal('fetch', async (url: string) => Response.json(bundled[String(url).split('/').pop()!]));
      const loaded = await p.load();
      expect(loaded.scenario.description).toBe(p.description);
    });
  }
});
