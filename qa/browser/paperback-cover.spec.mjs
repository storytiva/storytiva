import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";
import { appUrl, book, fakeUrl, sessionCookie } from "./fixtures.mjs";

// Playwright's ESM loader trips over pdf-lib's circular CommonJS modules on
// Node 22.17 ("Unexpected module status 3"), so load it with plain require.
const { PDFDocument } = createRequire(import.meta.url)("pdf-lib");

test.beforeEach(async ({ context, page, request }) => {
  expect((await request.post(fakeUrl + "/__reset")).ok()).toBe(true);
  await context.addCookies([sessionCookie()]);
  await context.route("**/*", (route) => new URL(route.request().url()).origin === appUrl
    ? route.continue()
    : route.abort());
  await page.goto(`/books/${book.id}/cover`);
  await page.getByLabel("Destino").selectOption("paperback");
});

test("a 300-page 6 × 9 paperback downloads as one PDF page of the full wrap", async ({ page }) => {
  await page.getByLabel("Autor (opcional)").fill("Ana Pérez");
  await page.getByLabel("Páginas del interior").fill("300");
  await page.getByLabel("Texto de contraportada (opcional)").fill("Una historia breve.\nSegundo párrafo.");
  await expect(page.getByText(/12\.926 × 9\.250 pulg\. con sangrado · lomo de 0\.676 pulg\./)).toBeVisible();
  if (process.env.STORYTIVA_SCREENSHOT) await page.screenshot({ path: process.env.STORYTIVA_SCREENSHOT, fullPage: true });

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Libro-ficticio-cubierta.pdf");
  const pdf = await PDFDocument.load(await readFile(await file.path()));
  expect(pdf.getPageCount()).toBe(1);
  const { width, height } = pdf.getPage(0).getSize();
  expect(width).toBeCloseTo(12.9256 * 72, 2);
  expect(height).toBeCloseTo(9.25 * 72, 2);
  await expect(page.getByText(/Cubierta descargada/)).toBeVisible();
});

test("short books get no spine text and out-of-range counts show KDP's range", async ({ page }) => {
  await page.getByLabel("Páginas del interior").fill("79");
  await expect(page.getByText(/sin texto en el lomo/)).toBeVisible();
  await page.getByLabel("Páginas del interior").fill("12");
  await expect(page.getByText("Con este tamaño y papel, KDP acepta de 24 a 828 páginas.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Descargar PDF" })).toBeDisabled();
});

test("a back cover text that reaches the barcode area is refused", async ({ page }) => {
  await page.getByLabel("Páginas del interior").fill("120");
  await page.getByLabel("Tamaño del libro").selectOption("5x8");
  await page.getByLabel("Texto de contraportada (opcional)").fill(Array(30).fill("Una frase larga para la contraportada del libro.").join("\n"));
  await page.getByRole("button", { name: "Descargar PDF" }).click();
  await expect(page.getByText(/no cabe sobre el área del código de barras/)).toBeVisible();
});
