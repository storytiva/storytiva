export type Observation = { value: number; at: string };
export type AmazonComparable = {
  asin: string;
  title: string;
  url: string;
  category: string | null;
  price: Observation | null;
  rank: Observation | null;
  previousRank: Observation | null;
};
export type AmazonSearch = { query?: string; items?: AmazonComparable[]; error?: string };

const EPOCH_OFFSET = 21_564_000;
const DAY = 86_400_000;

function stamp(minutes: unknown, now: number): string | null {
  if (typeof minutes !== "number" || !Number.isSafeInteger(minutes) || minutes < 0) return null;
  const time = (minutes + EPOCH_OFFSET) * 60_000;
  return time <= now ? new Date(time).toISOString() : null;
}

function point(series: unknown, now: number, cutoff = now): Observation | null {
  if (!Array.isArray(series) || series.length % 2) return null;
  for (let index = series.length - 2; index >= 0; index -= 2) {
    const at = stamp(series[index], now);
    if (!at || Date.parse(at) > cutoff) continue;
    const value = series[index + 1];
    return Number.isSafeInteger(value) && value > 0 ? { at, value } : null;
  }
  return null;
}

type KeepaProduct = {
  asin?: unknown;
  title?: unknown;
  binding?: unknown;
  domainId?: unknown;
  csv?: unknown;
  salesRankReference?: unknown;
  salesRanks?: Record<string, unknown> | null;
  categoryTree?: { catId?: number; name?: string }[];
};

export function normalizeComparables(payload: unknown, now = Date.now()): AmazonComparable[] {
  const products = (payload as { products?: unknown } | null)?.products;
  if (!Array.isArray(products)) throw new Error("Invalid provider response");
  const items: AmazonComparable[] = [];
  const seen = new Set<string>();
  for (const item of products.slice(0, 20) as (KeepaProduct | null)[]) {
    if (!item || item.domainId !== 1 || typeof item.binding !== "string" || item.binding.trim().toLowerCase() !== "paperback"
      || typeof item.asin !== "string" || !/^[A-Z0-9]{10}$/.test(item.asin) || seen.has(item.asin)
      || typeof item.title !== "string" || !item.title.trim()) continue;

    const series = Array.isArray(item.csv) ? item.csv : [];
    const categoryId = item.salesRankReference;
    const knownCategory = typeof categoryId === "number" && Number.isSafeInteger(categoryId) && categoryId > 0;
    const categorySeries = knownCategory ? item.salesRanks?.[String(categoryId)] : undefined;
    const categoryName = knownCategory && Array.isArray(item.categoryTree)
      ? item.categoryTree.find((node) => node?.catId === categoryId)?.name : null;
    const rank = point(categorySeries ?? series[3], now);
    const past = rank && categorySeries ? point(categorySeries, now, now - 30 * DAY) : null;
    const previousRank = past && rank && past.at !== rank.at ? past : null;

    items.push({
      asin: item.asin, title: item.title.trim().slice(0, 300),
      url: "https://www.amazon.com/dp/" + item.asin,
      category: knownCategory ? (typeof categoryName === "string" && categoryName.trim() ? categoryName : "ID " + categoryId) : null,
      price: point(series[1], now), rank, previousRank,
    });
    seen.add(item.asin);
  }
  return items;
}

export const formatUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
