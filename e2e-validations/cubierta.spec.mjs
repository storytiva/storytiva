import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { book } from "../qa/browser/fixtures.mjs";
import { expect, isolate, reset, test } from "./fixtures.mjs";

const { PDFDocument } = createRequire(import.meta.url)("pdf-lib");

test("ST-X02 · la cubierta de 101 páginas usa el mismo ancho que 102", async ({ context, page, request }, info) => {
  await reset(request);
  await isolate(context, true);
  await page.goto("/books/" + book.id + "/cover");
  await page.getByLabel("Destino").selectOption("paperback");
  const count = page.getByLabel("Páginas del interior");
  const pdfButton = page.getByRole("button", { name: "Descargar PDF" });
  async function dimensions(pages) {
    await count.fill(String(pages));
    await expect(pdfButton).toBeEnabled();
    const pending = page.waitForEvent("download");
    await pdfButton.click();
    const pdf = await PDFDocument.load(await readFile(await (await pending).path()));
    expect(pdf.getPageCount()).toBe(1);
    return pdf.getPage(0).getSize();
  }
  const even = await dimensions(102);
  const odd = await dimensions(101);
  expect(even.width).toBeCloseTo((12.25 + 102 * 0.002252) * 72, 2);
  expect(odd.height).toBeCloseTo(even.height, 2);
  await info.attach("Dimensiones PDF en puntos", { body: JSON.stringify({ pages101: odd, pages102: even }), contentType: "application/json" });
  expect(odd.width).toBeCloseTo(even.width, 2);

  const evenThreshold = await dimensions(80);
  const oddThreshold = await dimensions(79);
  expect(evenThreshold.width).toBeCloseTo(12.4302 * 72, 2);
  expect(oddThreshold.width).toBeCloseTo(evenThreshold.width, 2);
  expect(oddThreshold.height).toBeCloseTo(evenThreshold.height, 2);
});
