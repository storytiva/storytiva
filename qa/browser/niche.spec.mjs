import { expect, test } from "@playwright/test";
import { book } from "./fixtures.mjs";
import { backendState, startClean } from "./flow-setup.mjs";

test.beforeEach(async ({ context, request }) => startClean({ context, request }));

test("a niche finding with its source is saved and counted in the book's journey", async ({ page, request }) => {
  await page.goto(`/books/${book.id}/niche`);
  const journey = page.getByRole("navigation", { name: "Pasos de " + book.title });
  await expect(journey.getByRole("link", { name: /Nicho/ })).toHaveText(/Sin hallazgos/);

  await page.getByText("Registrar un hallazgo de otra fuente").click();
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Guardar hallazgo" }) });
  await form.getByLabel("Hallazgo").fill("Muchas reseñas piden guías para balcones pequeños.");
  await form.getByLabel("Tema", { exact: true }).fill("Huertos urbanos");
  await form.getByLabel("Mercado").fill("Colombia · español");
  await form.getByLabel("Nombre de la fuente").fill("Foro ficticio");
  await form.getByLabel("URL de la fuente").fill("https://example.test/foro");
  await form.getByLabel("Fecha observada").fill("2026-12-01");
  await form.getByRole("button", { name: "Guardar hallazgo" }).click();
  await expect(page.getByText("Hallazgo guardado.")).toBeVisible();

  const [saved] = (await backendState(request)).evidence;
  expect(saved).toMatchObject({ book_id: book.id, topic: "Huertos urbanos", market: "Colombia · español",
    source_name: "Foro ficticio", source_url: "https://example.test/foro", observed_on: "2026-12-01",
    finding: "Muchas reseñas piden guías para balcones pequeños." });

  await page.reload();
  await page.getByText("Hallazgos guardados (1)").click();
  await expect(page.getByText("Muchas reseñas piden guías para balcones pequeños.")).toBeVisible();
  await expect(journey.getByRole("link", { name: /Nicho/ })).toHaveText(/1 hallazgo/);
});

test("a finding without a valid source link is not saved", async ({ page, request }) => {
  await page.goto(`/books/${book.id}/niche`);
  await page.getByText("Registrar un hallazgo de otra fuente").click();
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Guardar hallazgo" }) });
  await form.getByLabel("Hallazgo").fill("Dato sin fuente.");
  await form.getByLabel("Tema", { exact: true }).fill("Huertos urbanos");
  await form.getByLabel("Mercado").fill("Colombia");
  await form.getByLabel("Nombre de la fuente").fill("Foro ficticio");
  await form.getByLabel("URL de la fuente").fill("javascript:alert(1)");
  await form.getByLabel("Fecha observada").fill("2026-12-01");
  await form.evaluate((element) => { element.noValidate = true; });
  await form.getByRole("button", { name: "Guardar hallazgo" }).click();
  await expect(page.getByText("Revisa los campos y el enlace de la fuente.")).toBeVisible();
  expect((await backendState(request)).evidence).toEqual([]);
});
