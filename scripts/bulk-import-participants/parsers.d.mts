export function normalizeParticipantName(rawName: unknown): string;
export function normalizeIndianPhone(rawPhone: unknown): {
  raw: string;
  normalized: string;
  digitsOnly: string;
  valid: boolean;
  issue: string | null;
};
export function normalizeSportLabel(rawSport: unknown): {
  raw: string;
  sportId: string;
  sportName: string;
  metaTag: string;
  mapped: boolean;
  issue: string | null;
};
export function parsePdfPageItems(opts: {
  pageNumber: number;
  items: Array<{ x: number; y: number; str: string }>;
  inheritedSectionTitle?: string;
  fileName?: string;
}): { sectionTitle: string; rows: Array<Record<string, unknown>> };
export function parseOcrTextLines(opts: {
  pageNumber: number;
  text: string;
  sectionTitle?: string;
  fileName?: string;
}): Array<Record<string, unknown>>;
export function parseDelimitedText(text: string, fileName?: string): Array<Record<string, unknown>>;
export function synthesizeParticipantEmail(name: unknown, mobile: unknown, uid: unknown): string;
export function buildVerifiablePassPackage(
  participant: Record<string, unknown>,
  opts?: { forceMealVariant?: 'Veg' | 'Non-Veg' | null }
): {
  email: string;
  variant: 'Veg' | 'Non-Veg';
  goods: Array<{ id: string; name: string; quantity: number; variant: string }>;
  credId: string;
  token: string;
  purchaseRef: string;
  goodsHash: string;
};
export function validateExtractedRows(rawRows: Array<Record<string, unknown>>): {
  participants: Array<Record<string, unknown>>;
  teams: Array<Record<string, unknown>>;
  duplicates: Array<Record<string, unknown>>;
  manualReviews: Array<Record<string, unknown>>;
  sportMappingReport: Record<string, unknown>;
  stats: Record<string, number>;
};
