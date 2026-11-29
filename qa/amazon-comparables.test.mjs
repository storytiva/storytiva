import assert from "node:assert/strict";
import test from "node:test";
import { normalizeComparables } from "../src/lib/amazon-comparables.ts";

const now = Date.UTC(2026, 10, 28, 12);
const minutesAgo = (days) => now / 60_000 - 21_564_000 - days * 1440;
const book = {
  domainId: 1, asin: "0123456789", binding: "Paperback", title: "Cat Coloring Book",
  csv: [null, [minutesAgo(2), 899], null, [minutesAgo(2), 4000]],
  categoryTree: [{ catId: 283155, name: "Books" }],
  salesRankReference: 283155,
  salesRanks: { "283155": [minutesAgo(31), 9000, minutesAgo(2), 4000] },
};

test("paperback pilot filters formats, deduplicates and compares ranks within one category", () => {
  const results = normalizeComparables({ products: [book, book, { ...book, asin: "B012345678", binding: "Kindle Edition" },
    { ...book, asin: "B112345678", domainId: 3 }] }, now);
  assert.equal(results.length, 1);
  assert.equal(results[0].category, "Books");
  assert.deepEqual(results[0].price, { at: "2026-11-26T12:00:00.000Z", value: 899 });
  assert.equal(results[0].rank.value, 4000);
  assert.equal(results[0].previousRank.value, 9000);
});

test("missing price and rank values never revive a stale positive point", () => {
  const [result] = normalizeComparables({ products: [{
    ...book, csv: [null, [minutesAgo(4), 899, minutesAgo(1), -1], null,
      [minutesAgo(4), 4000, minutesAgo(1), -1]], salesRanks: null,
  }] }, now);
  assert.equal(result.price, null);
  assert.equal(result.rank, null);
  assert.equal(result.previousRank, null);
});

test("fallback rank is allowed without creating a cross-category historical comparison", () => {
  const [result] = normalizeComparables({ products: [{ ...book, salesRanks: null }] }, now);
  assert.equal(result.rank.value, 4000);
  assert.equal(result.previousRank, null);
});
