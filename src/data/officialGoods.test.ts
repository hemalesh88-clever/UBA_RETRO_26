import { describe, expect, it } from 'vitest';
import {
  OFFICIAL_GOODS_CATALOG,
  computeStudentGoodsHash,
  formatGoodsSummary,
  validatePurchasedGoodsSelection,
} from './officialGoods';

describe('Official Goods Catalogue & SHA-256 Integrity', () => {
  it('exposes only Meal (Veg / Non-Veg) with maxQuantity === 1', () => {
    expect(OFFICIAL_GOODS_CATALOG).toHaveLength(1);
    const meal = OFFICIAL_GOODS_CATALOG[0];
    expect(meal.id).toBe('athlete-meal-pass');
    expect(meal.variants).toEqual(['Veg', 'Non-Veg']);
    expect(meal.maxQuantity).toBe(1);

    const valid = validatePurchasedGoodsSelection([
      { id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Veg' },
    ]);
    expect(valid).toHaveLength(1);
    expect(valid[0]).toEqual({
      id: 'athlete-meal-pass',
      name: 'Meal',
      quantity: 1,
      variant: 'Veg',
    });
  });

  it('rejects unknown item IDs, invalid variants, duplicate entries, and excess quantities', () => {
    expect(() =>
      validatePurchasedGoodsSelection([
        { id: 'athlete-meal-pass', name: 'Meal', quantity: 2, variant: 'Veg' },
      ])
    ).toThrow(/Allowed range: 1 to 1/);

    expect(() =>
      validatePurchasedGoodsSelection([
        { id: 'fake-item', name: 'Fake', quantity: 1, variant: 'Standard' },
      ])
    ).toThrow(/Unsupported/);

    expect(() =>
      validatePurchasedGoodsSelection([
        { id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'INVALID_MEAL' },
      ])
    ).toThrow(/Invalid option/);

    expect(() =>
      validatePurchasedGoodsSelection([
        { id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Non-Veg' },
        { id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Non-Veg' },
      ])
    ).toThrow(/Duplicate entry/);
  });

  it('produces deterministic SHA-256 hash independent of email casing and optional rollNumber', async () => {
    const hashA = await computeStudentGoodsHash({
      uid: 'u1',
      rollNumber: '2117240000123',
      email: 'Participant@Example.com',
      selectedSport: 'cricket',
      goods: [{ id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Veg' }],
      token: 'tok_1234567890abcdef1234567890abcdef',
    });
    const hashB = await computeStudentGoodsHash({
      uid: 'u1',
      rollNumber: '2117240000123',
      email: 'participant@example.com',
      selectedSport: 'cricket',
      goods: [{ id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Veg' }],
      token: 'tok_1234567890abcdef1234567890abcdef',
    });
    const generalParticipantHash = await computeStudentGoodsHash({
      uid: 'u2',
      email: 'open@example.com',
      selectedSport: 'badminton',
      goods: [{ id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Non-Veg' }],
      token: 'tok_1234567890abcdef1234567890abcdef',
    });
    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
    expect(generalParticipantHash).toMatch(/^[a-f0-9]{64}$/);
    expect(formatGoodsSummary([{ id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Non-Veg' }])).toBe(
      'Meal (Non-Veg) ×1'
    );
  });
});
