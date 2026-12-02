import { describe, expect, it } from 'vitest';
import {
  OFFICIAL_GOODS_CATALOG,
  computeStudentGoodsHash,
  formatGoodsSummary,
  validatePurchasedGoodsSelection,
} from './officialGoods';

describe('Official Goods Catalogue & SHA-256 Integrity', () => {
  it('enforces Jersey maxQuantity === 1 and valid catalogue bounds', () => {
    const jersey = OFFICIAL_GOODS_CATALOG.find((g) => g.id === 'uba-jersey');
    expect(jersey?.maxQuantity).toBe(1);

    const valid = validatePurchasedGoodsSelection([
      { id: 'uba-jersey', name: 'Official RETRO 26 Jersey', quantity: 1, variant: 'L' },
      { id: 'athlete-meal-pass', name: 'Athlete Meal & Hydration Pack', quantity: 2, variant: 'Vegetarian' },
    ]);
    expect(valid).toHaveLength(2);
    expect(valid[0].id).toBe('athlete-meal-pass');
    expect(valid[1].quantity).toBe(1);
  });

  it('rejects unknown item IDs, invalid variants, duplicate entries, and excess quantities', () => {
    expect(() =>
      validatePurchasedGoodsSelection([
        { id: 'uba-jersey', name: 'Jersey', quantity: 2, variant: 'L' },
      ])
    ).toThrow(/Allowed range: 1 to 1/);

    expect(() =>
      validatePurchasedGoodsSelection([
        { id: 'fake-item', name: 'Fake', quantity: 1, variant: 'Standard' },
      ])
    ).toThrow(/Unsupported/);

    expect(() =>
      validatePurchasedGoodsSelection([
        { id: 'uba-jersey', name: 'Jersey', quantity: 1, variant: 'INVALID_SIZE' },
      ])
    ).toThrow(/Invalid option/);

    expect(() =>
      validatePurchasedGoodsSelection([
        { id: 'uba-jersey', name: 'Jersey', quantity: 1, variant: 'M' },
        { id: 'uba-jersey', name: 'Jersey', quantity: 1, variant: 'M' },
      ])
    ).toThrow(/Duplicate entry/);
  });

  it('produces deterministic SHA-256 hash independent of item array order', async () => {
    const hashA = await computeStudentGoodsHash({
      uid: 'u1',
      rollNumber: '2117240000123',
      email: 'Student@ritchennai.edu.in',
      selectedSport: 'cricket',
      goods: [
        { id: 'uba-jersey', name: 'Official RETRO 26 Jersey', quantity: 1, variant: 'L' },
        { id: 'lanyard-wristband', name: 'ID Lanyard & Wristband Set', quantity: 1, variant: 'Standard' },
      ],
      token: 'tok_1234567890abcdef1234567890abcdef',
    });
    const hashB = await computeStudentGoodsHash({
      uid: 'u1',
      rollNumber: '2117240000123',
      email: 'student@ritchennai.edu.in',
      selectedSport: 'cricket',
      goods: [
        { id: 'lanyard-wristband', name: 'ID Lanyard & Wristband Set', quantity: 1, variant: 'Standard' },
        { id: 'uba-jersey', name: 'Official RETRO 26 Jersey', quantity: 1, variant: 'L' },
      ],
      token: 'tok_1234567890abcdef1234567890abcdef',
    });
    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
    expect(formatGoodsSummary([{ id: 'uba-jersey', name: 'Official RETRO 26 Jersey', quantity: 1, variant: 'L' }])).toBe(
      'Official RETRO 26 Jersey (L) ×1'
    );
  });
});
