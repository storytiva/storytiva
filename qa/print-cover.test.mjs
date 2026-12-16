import assert from "node:assert/strict";
import test from "node:test";
import { paperbackCoverLayout, safeArea, sheetPixels } from "../src/lib/print-cover.ts";

function layoutOf(trim, pages, paper) {
  const result = paperbackCoverLayout(trim, pages, paper);
  assert.ok(result.ok, JSON.stringify(result));
  return result.layout;
}

test("a 300-page 6 × 9 book on white paper matches KDP's published wrap", () => {
  const layout = layoutOf("6x9", 300, "white");
  assert.equal(layout.spine, 0.6756);
  assert.equal(layout.width, 12.9256);
  assert.equal(layout.height, 9.25);
  assert.deepEqual(layout.back, { x: 0.125, y: 0.125, width: 6, height: 9 });
  assert.deepEqual(layout.spineBox, { x: 6.125, y: 0.125, width: 0.6756, height: 9 });
  assert.deepEqual(layout.front, { x: 6.8006, y: 0.125, width: 6, height: 9 });
  assert.ok(layout.spineText);
});

test("cream paper makes a wider spine than white", () => {
  assert.equal(layoutOf("6x9", 300, "cream").spine, 0.75);
  assert.equal(layoutOf("6x9", 200, "premium-color").spine, 0.4694);
});

test("odd interiors use the next even count for geometry", () => {
  for (const [odd, even, expectedSpine, expectedWidth] of [
    [79, 80, 0.1802, 12.4302],
    [101, 102, 0.2297, 12.4797],
  ]) {
    const oddLayout = layoutOf("6x9", odd, "white");
    const evenLayout = layoutOf("6x9", even, "white");
    assert.equal(oddLayout.pages, odd);
    assert.equal(oddLayout.width, expectedWidth);
    assert.equal(oddLayout.spine, expectedSpine);
    assert.equal(oddLayout.width, evenLayout.width);
    assert.deepEqual(oddLayout.spineBox, evenLayout.spineBox);
    assert.deepEqual(oddLayout.front, evenLayout.front);
  }
});

test("spine text needs more than 79 pages", () => {
  assert.equal(layoutOf("5x8", 79, "white").spineText, false);
  assert.equal(layoutOf("5x8", 80, "white").spineText, true);
});

test("the barcode area sits at the bottom right of the back cover", () => {
  const { barcode, back } = layoutOf("6x9", 120, "white");
  assert.deepEqual(barcode, { x: 3.875, y: 7.675, width: 2, height: 1.2 });
  assert.ok(barcode.x + barcode.width <= back.x + back.width - 0.25);
  assert.ok(barcode.y + barcode.height <= back.y + back.height - 0.25);
});

test("page counts outside KDP's range for the paper are refused with the range", () => {
  assert.deepEqual(paperbackCoverLayout("6x9", 23, "white"), { ok: false, reason: "pages", range: { min: 24, max: 828 } });
  assert.deepEqual(paperbackCoverLayout("6x9", 60, "standard-color"), { ok: false, reason: "pages", range: { min: 72, max: 600 } });
  assert.deepEqual(paperbackCoverLayout("8.5x11", 600, "white"), { ok: false, reason: "pages", range: { min: 24, max: 590 } });
  assert.equal(paperbackCoverLayout("6x9", 120.5, "white").ok, false);
});

test("unknown trims and papers are refused", () => {
  assert.deepEqual(paperbackCoverLayout("6x10", 120, "white"), { ok: false, reason: "trim" });
  assert.deepEqual(paperbackCoverLayout("6x9", 120, "glossy"), { ok: false, reason: "paper" });
});

test("safe area and print pixels", () => {
  const layout = layoutOf("6x9", 300, "white");
  assert.deepEqual(safeArea(layout.front), { x: 6.9256, y: 0.25, width: 5.75, height: 8.75 });
  assert.deepEqual(sheetPixels(layout, 300), { width: 3878, height: 2775 });
});
