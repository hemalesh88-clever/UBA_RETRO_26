export interface OfficialGoodCatalogItem {
  id: string;
  name: string;
  category: string;
  description: string;
  variants: string[];
  maxQuantity: number;
}

export interface PurchasedGoodItem {
  id: string;
  name: string;
  quantity: number;
  variant?: string;
}

export const OFFICIAL_GOODS_CATALOG: OfficialGoodCatalogItem[] = [
  {
    id: 'uba-jersey',
    name: 'Official RETRO 26 Jersey',
    category: 'Apparel',
    description: 'Official Forest & Gold athletic jersey worn during check-in and matches.',
    variants: ['S', 'M', 'L', 'XL', 'XXL'],
    maxQuantity: 1,
  },
  {
    id: 'sport-kit-pack',
    name: 'Sport Discipline Equipment Kit',
    category: 'Equipment',
    description: 'Dedicated personal gear pack allocated for your registered sport.',
    variants: ['Standard', 'Pro Kit'],
    maxQuantity: 2,
  },
  {
    id: 'athlete-meal-pass',
    name: 'Athlete Meal & Hydration Pack',
    category: 'Hospitality',
    description: 'Event-day meal & hydration token redeemable at the campus counter.',
    variants: ['Vegetarian', 'Non-Vegetarian'],
    maxQuantity: 2,
  },
  {
    id: 'lanyard-wristband',
    name: 'ID Lanyard & Wristband Set',
    category: 'Credentials',
    description: 'Official woven UBA badge lanyard and arena entry wristband.',
    variants: ['Standard'],
    maxQuantity: 3,
  },
  {
    id: 'track-shorts',
    name: 'Athletic Track Shorts',
    category: 'Apparel',
    description: 'Breathable match-day athletic shorts tailored to team colors.',
    variants: ['S', 'M', 'L', 'XL', 'XXL'],
    maxQuantity: 3,
  },
];

export const OFFICIAL_GOODS_BY_ID = new Map(OFFICIAL_GOODS_CATALOG.map((item) => [item.id, item]));

export function normalizePurchasedGoods(items: PurchasedGoodItem[]): PurchasedGoodItem[] {
  return [...items]
    .filter((item) => item.id && item.name && Number(item.quantity) > 0)
    .map((item) => ({
      id: String(item.id).trim().slice(0, 64),
      name: String(item.name).trim().slice(0, 80),
      quantity: Math.min(10, Math.max(1, Math.floor(Number(item.quantity) || 1))),
      variant: String(item.variant || 'Standard').trim().slice(0, 40),
    }))
    .sort((a, b) => `${a.id}:${a.variant}`.localeCompare(`${b.id}:${b.variant}`));
}

/**
 * Strictly validates purchased goods against OFFICIAL_GOODS_CATALOG:
 * - Rejects unknown item IDs, disallowed variants, duplicate item+variant pairs,
 *   or quantities outside each item's configured maxQuantity (e.g. Jersey strictly 1).
 */
export function validatePurchasedGoodsSelection(items: PurchasedGoodItem[]): PurchasedGoodItem[] {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Select at least one official good or kit item.');
  }
  const seen = new Set<string>();
  const validated: PurchasedGoodItem[] = [];

  for (const raw of items) {
    const id = String(raw?.id || '').trim();
    const catalogItem = OFFICIAL_GOODS_BY_ID.get(id);
    if (!catalogItem) {
      throw new Error(`Unsupported or unrecognized official item "${id || 'unknown'}".`);
    }

    const qtyNum = Number(raw?.quantity);
    if (!Number.isInteger(qtyNum) || qtyNum < 1 || qtyNum > catalogItem.maxQuantity) {
      throw new Error(
        `Invalid quantity for "${catalogItem.name}". Allowed range: 1 to ${catalogItem.maxQuantity}.`
      );
    }

    const requestedVariant = String(raw?.variant || catalogItem.variants[0] || 'Standard').trim();
    if (!catalogItem.variants.includes(requestedVariant)) {
      throw new Error(
        `Invalid option "${requestedVariant}" for "${catalogItem.name}". Allowed: ${catalogItem.variants.join(', ')}.`
      );
    }

    const dedupeKey = `${catalogItem.id}::${requestedVariant}`;
    if (seen.has(dedupeKey)) {
      throw new Error(`Duplicate entry detected for "${catalogItem.name} (${requestedVariant})".`);
    }
    seen.add(dedupeKey);

    validated.push({
      id: catalogItem.id,
      name: catalogItem.name,
      quantity: qtyNum,
      variant: requestedVariant,
    });
  }

  return validated.sort((a, b) => `${a.id}:${a.variant}`.localeCompare(`${b.id}:${b.variant}`));
}

export function formatGoodsSummary(items?: PurchasedGoodItem[] | null): string {
  if (!items || items.length === 0) return 'No Goods Recorded';
  return items
    .map((g) => `${g.name}${g.variant && g.variant !== 'Standard' ? ` (${g.variant})` : ''} ×${g.quantity}`)
    .join(', ');
}

export async function computeStudentGoodsHash(params: {
  uid: string;
  rollNumber: string;
  email: string;
  selectedSport: string;
  goods: PurchasedGoodItem[];
  token: string;
}): Promise<string> {
  const canonical = JSON.stringify({
    uid: params.uid,
    rollNumber: params.rollNumber.trim(),
    email: params.email.trim().toLowerCase(),
    selectedSport: params.selectedSport.trim(),
    goods: normalizePurchasedGoods(params.goods),
    token: params.token,
  });
  const encoded = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
