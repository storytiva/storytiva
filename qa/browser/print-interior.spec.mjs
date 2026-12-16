import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { book } from "./fixtures.mjs";
import { startClean } from "./flow-setup.mjs";

test.beforeEach(async ({ context, request }) => startClean({ context, request }));

test("the KDP interior prints at the trim size and passes the in-app size and margin check", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(`/books/${book.id}/formatter?output=kdp&trim=6x9&margin=0.75`);
  await expect(page.getByRole("button", { name: "Imprimir o guardar PDF" })).toBeVisible();

  // What "Guardar como PDF" produces in Chromium, at 100 % with no headers or footers.
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const document = await PDFDocument.load(pdf);
  const pages = document.getPages();
  expect(pages.length).toBeGreaterThanOrEqual(2);
  for (const sheet of pages) {
    const { width, height } = sheet.getSize();
    expect(Math.round(width)).toBe(432); // 6 in
    expect(Math.round(height)).toBe(648); // 9 in
  }

  const check = page.getByRole("region", { name: "Preparar o validar PDF para KDP" });
  await check.getByLabel("PDF del interior").setInputFiles({ name: "interior.pdf", mimeType: "application/pdf", buffer: pdf });
  await check.getByRole("button", { name: "Revisar PDF" }).click();
  const report = check.getByRole("status").filter({ hasText: "Tamaño esperado" });
  await expect(report).toContainText(`interior.pdf · ${pages.length} páginas · Tamaño esperado: 6 × 9 pulgadas.`, { timeout: 30_000 });
  // A one-chapter fixture is shorter than KDP's minimum; size and margins must still be right.
  await expect(report).toContainText("El PDF tiene menos páginas de las requeridas.");
  await expect(report).not.toContainText("Las dimensiones no coinciden con el perfil de impresión.");
  await expect(report).not.toContainText("Parte del contenido invade los márgenes.");
});
