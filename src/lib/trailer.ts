export function drawScene(canvas: HTMLCanvasElement, text: string, warm: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("El navegador no pudo dibujar la escena.");
  const { width, height } = canvas;
  ctx.fillStyle = warm ? "#fff0db" : "#18233d";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = warm ? "#4a271c" : "#fff8e8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const maxWidth = width * 0.8;
  for (let size = 84; size >= 16; size -= 2) {
    ctx.font = size + (warm ? "px Georgia" : "px sans-serif");
    const lines: string[] = [];
    let line = "";
    for (const word of text.trim().split(/\s+/u)) {
      const candidate = line ? line + " " + word : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = candidate;
    }
    lines.push(line);
    const spacing = size * 1.25;
    if (lines.length * spacing > height * 0.8) continue;
    lines.forEach((value, i) => ctx.fillText(value, width / 2, height / 2 + (i - (lines.length - 1) / 2) * spacing, maxWidth));
    break;
  }
}
