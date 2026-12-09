import { coverStyles, drawCover, drawText, wrapCoverText, type CoverDesign } from "./cover-layout";
import { safeArea, sheetPixels, SPINE_CLEARANCE, type Box, type CoverLayout } from "./print-cover";

export type FullCoverDesign = CoverDesign & { blurb: string };
export type DrawResult = { ok: true } | { ok: false; part: "front" | "back" | "spine" };

/**
 * Draws the whole sheet (back, spine, front and bleed) at `ppi`. With `guides`, it also marks the
 * trim, the spine folds, the safe area and the barcode area; guides never go into the print file.
 */
export function drawFullCover(canvas: HTMLCanvasElement, layout: CoverLayout, design: FullCoverDesign,
  ppi: number, guides = false): DrawResult {
  const size = sheetPixels(layout, ppi);
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas unavailable");
  const px = (inches: number) => inches * ppi;
  const palette = coverStyles[design.genre].palettes[design.variant];
  const family = design.genre === "fiction" ? "Georgia, serif" : "Arial, sans-serif";

  // Background runs through the bleed on every side.
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, size.width, size.height);

  // Front: the same template as the Kindle cover, at the trim size.
  const front = document.createElement("canvas");
  const frontOk = drawCover(front, design, Math.round(px(layout.front.width)), Math.round(px(layout.front.height)));
  ctx.drawImage(front, px(layout.front.x), px(layout.front.y), px(layout.front.width), px(layout.front.height));

  // Back: the description in the safe area, above the barcode.
  const back = safeArea(layout.back, 0.5);
  const textHeight = layout.barcode.y - 0.2 - back.y;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const backOk = drawParagraphs(ctx, design.blurb, px(back.x), px(back.y), px(back.width), px(textHeight), px(0.17), family);

  // Spine: title and author, reading top to bottom, only when KDP allows spine text.
  let spineOk = true;
  if (layout.spineText) {
    const spineLine = [design.title.trim(), design.author.trim()].filter(Boolean).join("  ·  ");
    const across = px(layout.spine - 2 * SPINE_CLEARANCE);
    ctx.save();
    ctx.translate(px(layout.spineBox.x + layout.spineBox.width / 2), px(layout.spineBox.y + layout.spineBox.height / 2));
    ctx.rotate(Math.PI / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = palette.ink;
    spineOk = drawText(ctx, spineLine, 0, -across / 2, px(layout.spineBox.height - 1), across,
      Math.min(across * 0.8, px(0.3)), family, true, Math.min(px(0.07), across * 0.6));
    ctx.restore();
  }

  if (guides) drawGuides(ctx, layout, px);
  if (!frontOk) return { ok: false, part: "front" };
  if (!backOk) return { ok: false, part: "back" };
  if (!spineOk) return { ok: false, part: "spine" };
  return { ok: true };
}

function drawParagraphs(ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  width: number, height: number, initial: number, family: string) {
  const paragraphs = text.split(/\n+/).map((item) => item.trim()).filter(Boolean);
  if (!paragraphs.length) return true;
  for (let size = initial; size >= initial * 0.6; size -= 1) {
    ctx.font = size + "px " + family;
    const spacing = size * 1.45;
    const blocks = paragraphs.map((item) => wrapCoverText(item, width, (line) => ctx.measureText(line).width));
    const total = blocks.reduce((sum, lines) => sum + lines.length * spacing, 0) + (blocks.length - 1) * spacing * 0.6;
    if (total > height) continue;
    let cursor = y;
    for (const lines of blocks) {
      for (const line of lines) { ctx.fillText(line, x, cursor); cursor += spacing; }
      cursor += spacing * 0.6;
    }
    return true;
  }
  return false;
}

function drawGuides(ctx: CanvasRenderingContext2D, layout: CoverLayout, px: (inches: number) => number) {
  const rect = (box: Box) => ctx.strokeRect(px(box.x), px(box.y), px(box.width), px(box.height));
  ctx.save();
  ctx.lineWidth = Math.max(1, px(0.01));
  // Trim line around the whole wrap: everything outside is cut.
  ctx.strokeStyle = "#d1342f";
  rect({ x: layout.back.x, y: layout.back.y, width: layout.width - 2 * layout.back.x, height: layout.trim.height });
  // Spine folds.
  ctx.setLineDash([px(0.06), px(0.04)]);
  ctx.beginPath();
  for (const x of [layout.spineBox.x, layout.spineBox.x + layout.spineBox.width]) {
    ctx.moveTo(px(x), 0);
    ctx.lineTo(px(x), px(layout.height));
  }
  ctx.stroke();
  // Safe areas.
  ctx.strokeStyle = "#1a6fb0";
  rect(safeArea(layout.back));
  rect(safeArea(layout.front));
  if (layout.spineText) rect(safeArea(layout.spineBox, SPINE_CLEARANCE));
  // Barcode area.
  ctx.setLineDash([]);
  ctx.fillStyle = "rgb(255 255 255 / 85%)";
  ctx.fillRect(px(layout.barcode.x), px(layout.barcode.y), px(layout.barcode.width), px(layout.barcode.height));
  ctx.strokeStyle = "#555";
  rect(layout.barcode);
  ctx.restore();
}

/** One-page PDF at the exact sheet size, with the cover as a 300 ppi JPEG. */
export async function fullCoverPdf(canvas: HTMLCanvasElement, layout: CoverLayout): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
  if (!blob) throw new Error("Export failed");
  const doc = await PDFDocument.create();
  const image = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
  const page = doc.addPage([layout.width * 72, layout.height * 72]);
  page.drawImage(image, { x: 0, y: 0, width: layout.width * 72, height: layout.height * 72 });
  return doc.save();
}
