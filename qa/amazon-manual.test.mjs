import assert from "node:assert/strict";
import test from "node:test";
import { amazonBookAsin, categoryKey, parseAmazonRanks, previousObservation, priceInCents } from "../src/lib/amazon-manual.ts";

test("ASIN comes from direct Amazon.com product paths only", () => {
  assert.equal(amazonBookAsin("https://www.amazon.com/Book/dp/0123456789/ref=x?tag=test"), "0123456789");
  assert.equal(amazonBookAsin("https://amazon.com/gp/product/b012345678"), "B012345678");
  assert.equal(amazonBookAsin("https://amazon.com.evil.example/dp/0123456789"), null);
  assert.equal(amazonBookAsin("https://www.amazon.com/s?k=0123456789"), null);
});

test("copy and paste reads bilingual ranks and deduplicates categories", () => {
  const lines = "Best Sellers Rank: #1,250 in Books (See Top 100 in Books)\n#12 in Coloring Books\n#1.251 en Libros\n#13 in coloring   books";
  assert.deepEqual(parseAmazonRanks(lines), [
    { rank: 1250, category: "Books" },
    { rank: 12, category: "Coloring Books" },
    { rank: 1251, category: "Libros" },
  ]);
  assert.equal(priceInCents("$ 8.99"), 899);
  assert.equal(priceInCents("8,5"), 850);
  assert.equal(priceInCents("3.444"), null);
});

test("history uses the closest earlier date for the same ASIN and category", () => {
  const current = { asin: "0123456789", category_key: categoryKey("Coloring  Books"), rank: 15, observed_on: "2026-12-08" };
  const anEarlier = { ...current, rank: 30, observed_on: "2026-12-01" };
  const unrelated = { ...current, category_key: "books", observed_on: "2026-12-07" };
  const otherAsin = { ...current, asin: "B012345678", observed_on: "2026-12-07" };
  assert.deepEqual(previousObservation(current, [otherAsin, unrelated, anEarlier, current]), anEarlier);
});
