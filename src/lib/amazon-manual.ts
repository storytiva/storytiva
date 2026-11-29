export type ManualRank = { category: string; rank: number };
export type ManualObservation = {
  asin: string;
  title: string;
  topic: string;
  observed_on: string;
  category: string;
  category_key: string;
  rank: number;
  price_cents: number | null;
};

export function amazonBookAsin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || !["amazon.com", "www.amazon.com", "smile.amazon.com"].includes(url.hostname)
      || url.port || url.username || url.password) return null;
    return /\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i.exec(url.pathname)?.[1].toUpperCase() ?? null;
  } catch {
    return null;
  }
}

export function categoryKey(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function parseAmazonRanks(text: string): ManualRank[] {
  const results = new Map<string, ManualRank>();
  const matches = text.matchAll(/#\s*([0-9]+(?:[.,\u00a0\u202f ][0-9]{3})*)[^\S\r\n]+(?:in|en)[^\S\r\n]+([^\r\n#]+)/gi);
  for (const [, digits, rawCategory] of matches) {
    const rank = Number(digits.replace(/[.,\s]/g, ""));
    const category = rawCategory.replace(/\s*\((?:see|ver|consulta)\b.*$/i, "").trim();
    if (!Number.isSafeInteger(rank) || rank < 1 || rank > 2_147_483_647 || !category || category.length > 160) continue;
    const key = categoryKey(category);
    if (!results.has(key)) results.set(key, { category, rank });
    if (results.size === 8) break;
  }
  return [...results.values()];
}

export function priceInCents(value: string): number | null {
  const normalized = value.trim().replace(/^\$\s*/, "");
  if (!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(/[.,]/);
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function previousObservation(current: ManualObservation, observations: ManualObservation[]) {
  return observations.reduce<ManualObservation | undefined>((previous, entry) => {
    if (entry.asin !== current.asin || entry.category_key !== current.category_key
      || entry.observed_on >= current.observed_on || (previous && previous.observed_on >= entry.observed_on)) return previous;
    return entry;
  }, undefined);
}
