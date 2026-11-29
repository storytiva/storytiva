import "server-only";

import { normalizeComparables } from "./amazon-comparables";

export function amazonPilotEnabled(userId: string) {
  return Boolean(process.env.STORYTIVA_KEEPA_API_KEY?.trim() && process.env.STORYTIVA_KEEPA_PILOT_USER_ID?.trim() === userId);
}

export async function searchAmazonPaperbacks(query: string) {
  const key = process.env.STORYTIVA_KEEPA_API_KEY?.trim();
  if (!key) throw new Error("Keepa is not configured");
  const url = new URL("https://api.keepa.com/search");
  url.search = new URLSearchParams({ key, domain: "1", type: "product", term: query, history: "1" }).toString();
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error("Keepa is unavailable");
  return normalizeComparables(await response.json());
}
