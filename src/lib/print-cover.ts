import { KDP_TRIMS, kdpPageRange, type KdpInk } from "@hilvana/core";

// Geometry of a KDP paperback full cover (back, spine and front on one sheet), in inches.
// Rules from KDP's cover help: 0.125 in of bleed on every outside edge, a spine as wide as
// the page count times the paper's thickness, text kept 0.125 in inside the trim, spine
// text only on books with more than 79 pages (0.0625 in clear on each side of it), and a
// 2 × 1.2 in area on the back for the barcode KDP prints.

export const PAPERS = {
  white: { label: "Blanco · tinta negra", perPage: 0.002252, ink: "black-white" },
  cream: { label: "Crema · tinta negra", perPage: 0.0025, ink: "black-cream" },
  "standard-color": { label: "Blanco · color estándar", perPage: 0.002252, ink: "standard-color" },
  "premium-color": { label: "Blanco · color premium", perPage: 0.002347, ink: "premium-color" },
} as const satisfies Record<string, { label: string; perPage: number; ink: KdpInk }>;
export type Paper = keyof typeof PAPERS;

export const PAPERBACK_TRIMS = KDP_TRIMS.paperback;
export const BLEED = 0.125;
export const SAFE = 0.125;
export const SPINE_CLEARANCE = 0.0625;
export const SPINE_TEXT_MIN_PAGES = 80;
const BARCODE = { width: 2, height: 1.2, inset: 0.25 };

export type Box = { x: number; y: number; width: number; height: number };
export type CoverLayout = {
  trim: { width: number; height: number };
  pages: number;
  paper: Paper;
  width: number;
  height: number;
  spine: number;
  back: Box;
  spineBox: Box;
  front: Box;
  barcode: Box;
  spineText: boolean;
};
export type CoverLayoutResult =
  | { ok: true; layout: CoverLayout }
  | { ok: false; reason: "trim" | "paper" | "pages"; range?: { min: number; max: number } };

export function parseTrim(trim: string) {
  const match = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(trim);
  return match ? { width: Number(match[1]), height: Number(match[2]) } : null;
}

const round = (value: number) => Math.round(value * 10_000) / 10_000;

export function paperbackCoverLayout(trimKey: string, pages: number, paper: Paper): CoverLayoutResult {
  const trim = (PAPERBACK_TRIMS as readonly string[]).includes(trimKey) ? parseTrim(trimKey) : null;
  if (!trim) return { ok: false, reason: "trim" };
  if (!Object.hasOwn(PAPERS, paper)) return { ok: false, reason: "paper" };
  const range = kdpPageRange({ binding: "paperback", trim: trimKey, ink: PAPERS[paper].ink });
  if (!range) return { ok: false, reason: "paper" };
  if (!Number.isInteger(pages) || pages < range.min || pages > range.max) return { ok: false, reason: "pages", range };

  // KDP rounds an odd interior PDF page count up before sizing the printed spine.
  const printedPages = pages + pages % 2;
  const spine = round(printedPages * PAPERS[paper].perPage);
  const back = { x: BLEED, y: BLEED, width: trim.width, height: trim.height };
  const spineBox = { x: BLEED + trim.width, y: BLEED, width: spine, height: trim.height };
  const front = { x: BLEED + trim.width + spine, y: BLEED, width: trim.width, height: trim.height };
  return { ok: true, layout: {
    trim, pages, paper, spine, back, spineBox, front,
    width: round(2 * BLEED + 2 * trim.width + spine),
    height: round(2 * BLEED + trim.height),
    // Bottom right of the back cover, next to the spine, where KDP prints the barcode.
    barcode: {
      x: round(back.x + back.width - BARCODE.inset - BARCODE.width),
      y: round(back.y + back.height - BARCODE.inset - BARCODE.height),
      width: BARCODE.width, height: BARCODE.height,
    },
    spineText: pages >= SPINE_TEXT_MIN_PAGES,
  } };
}

/** Inside a trim box, the area where text is safe from the cut. */
export function safeArea(box: Box, margin = SAFE): Box {
  return { x: box.x + margin, y: box.y + margin, width: box.width - 2 * margin, height: box.height - 2 * margin };
}

/** Pixel size of the sheet at a resolution (300 ppi for print). */
export function sheetPixels(layout: CoverLayout, ppi: number) {
  return { width: Math.round(layout.width * ppi), height: Math.round(layout.height * ppi) };
}
