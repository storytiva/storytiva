export const coverSizes = {
  kindle: { label: "Kindle eBook", width: 1600, height: 2560, mime: "image/jpeg", extension: "jpg" },
  digital: { label: "Portada digital PNG", width: 1800, height: 2700, mime: "image/png", extension: "png" },
} as const;

export const coverStyles = {
  illustrated: {
    label: "Ilustrado",
    palettes: [
      { name: "Durazno", background: "#f9e3c7", ink: "#24253d", accent: "#a8422a" },
      { name: "Menta", background: "#e4f1df", ink: "#193e36", accent: "#247365" },
      { name: "Lavanda", background: "#eee5ff", ink: "#302354", accent: "#734ca9" },
    ],
  },
  fiction: {
    label: "Narrativa",
    palettes: [
      { name: "Medianoche", background: "#162538", ink: "#fff4da", accent: "#e1aa67" },
      { name: "Granate", background: "#451f35", ink: "#fff2e8", accent: "#efaa91" },
      { name: "Bosque", background: "#23392e", ink: "#fff7e2", accent: "#e8bc76" },
    ],
  },
  nonfiction: {
    label: "No ficción",
    palettes: [
      { name: "Papel", background: "#f6f1e7", ink: "#1d252c", accent: "#1a5d77" },
      { name: "Azul", background: "#dcebfa", ink: "#132b53", accent: "#325e91" },
      { name: "Coral", background: "#fae2dc", ink: "#4b271f", accent: "#a83e2f" },
    ],
  },
} as const;

type CoverGenre = keyof typeof coverStyles;
export type CoverDesign = {
  title: string;
  subtitle: string;
  author: string;
  genre: CoverGenre;
  variant: number;
  artwork: HTMLImageElement | null;
};

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function wrapCoverText(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const candidate = line ? line + " " + word : word;
    if (measure(candidate) <= width) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const { segment } of segmenter.segment(word)) {
      if (line && measure(line + segment) > width) {
        lines.push(line);
        line = "";
      }
      line += segment;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawText(ctx: CanvasRenderingContext2D, content: string, x: number, y: number,
  width: number, height: number, initial: number, family: string, bold = false, min = 18) {
  if (!content.trim()) return true;
  for (let size = initial; size >= min; size -= 2) {
    ctx.font = (bold ? "bold " : "") + size + "px " + family;
    const lines = wrapCoverText(content, width, (line) => ctx.measureText(line).width);
    const spacing = size * 1.2;
    if (lines.length * spacing > height || lines.some((line) => ctx.measureText(line).width > width)) continue;
    const center = y + height / 2;
    lines.forEach((line, index) => ctx.fillText(line, x, center + (index - (lines.length - 1) / 2) * spacing));
    return true;
  }
  return false;
}

export function drawCover(canvas: HTMLCanvasElement, design: CoverDesign, width: number, height: number) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas unavailable");
  const scale = width / 1000;
  const h = height / scale;
  ctx.scale(scale, scale);
  const palette = coverStyles[design.genre].palettes[design.variant];
  const family = design.genre === "fiction" ? "Georgia, serif" : "Arial, sans-serif";
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, 1000, h);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = design.variant === 1 ? 5 : 2;
  if (design.variant !== 2) ctx.strokeRect(36, 36, 928, h - 72);

  const imageBounds = design.variant === 1 ? [85, 100, 830, h * 0.46] : [105, h * 0.42, 790, h * 0.38];
  const [artX, artY, artW, artH] = imageBounds;
  if (design.artwork) {
    const { artwork } = design;
    const ratio = Math.min(artW / artwork.naturalWidth, artH / artwork.naturalHeight);
    const w = artwork.naturalWidth * ratio;
    const objectHeight = artwork.naturalHeight * ratio;
    ctx.drawImage(artwork, artX + (artW - w) / 2, artY + (artH - objectHeight) / 2, w, objectHeight);
  } else {
    const centerX = artX + artW / 2;
    const centerY = artY + artH / 2;
    ctx.fillStyle = palette.accent;
    ctx.save();
    ctx.translate(centerX, centerY);
    if (design.genre === "illustrated") {
      ctx.beginPath();
      ctx.arc(0, 0, artH * 0.28, 0, 2 * Math.PI);
      ctx.fill();
      for (const [x, y] of [[-155, -105], [155, -70], [-170, 90], [180, 105]]) {
        ctx.fillRect(x - 5, y - 22, 10, 44);
        ctx.fillRect(x - 22, y - 5, 44, 10);
      }
    } else if (design.genre === "fiction") {
      ctx.rotate(Math.PI / 4);
      const side = artH * 0.28;
      ctx.fillRect(-side / 2, -side / 2, side, side);
      ctx.strokeRect(-side, -side, side * 2, side * 2);
    } else {
      for (let index = 0; index < 5; index++) ctx.fillRect(-165 + 68 * index, 145 - 60 * (index + 1), 52, 60 * (index + 1));
    }
    ctx.restore();
  }
  ctx.fillStyle = palette.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const titleY = design.variant === 1 ? h * 0.57 : 85;
  const titleHeight = h * 0.21;
  const titleOk = drawText(ctx, design.title, 500, titleY, 820, titleHeight, 118, family, true);
  const subtitleOk = drawText(ctx, design.subtitle, 500, titleY + titleHeight, 810, h * 0.075, 43, family);
  const authorOk = drawText(ctx, design.author, 500, h * 0.86, 810, h * 0.075, 39, family, true);
  return titleOk && subtitleOk && authorOk;
}
