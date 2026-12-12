import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, DEFAULT_PRESET_ID, defaultPreset, ensureDefaultPreset } from './db';

beforeEach(() => db.presets.clear());

describe('ensureDefaultPreset', () => {
  it('cria o preset padrão mesmo que já existam outros', async () => {
    await db.presets.add({ ...defaultPreset, id: 'outro' });
    await ensureDefaultPreset();
    expect(await db.presets.get(DEFAULT_PRESET_ID)).toBeDefined();
  });

  it('preserva os limites definidos pelo usuário ao reabrir o app', async () => {
    await db.presets.add({ ...defaultPreset, newCardsPerDay: 15, maxReviewsPerDay: 80, lapseMultiplier: 0.5 });
    await ensureDefaultPreset();
    expect(await db.presets.get(DEFAULT_PRESET_ID)).toMatchObject({ newCardsPerDay: 15, maxReviewsPerDay: 80, lapseMultiplier: 0.5 });
  });
});
