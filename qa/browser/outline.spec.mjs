import { expect, test } from "@playwright/test";
import { book } from "./fixtures.mjs";
import { backendState, startClean } from "./flow-setup.mjs";

test.beforeEach(async ({ context, request }) => startClean({ context, request }));

async function fillBrief(page, count) {
  await page.goto(`/books/${book.id}/outline`);
  await page.getByLabel("Tema").fill("Huertos en balcones");
  await page.getByLabel("Lector objetivo").fill("Personas que viven en apartamentos");
  await page.getByLabel("Objetivo del libro").fill("Cosechar algo propio en un año");
  await page.getByLabel("Capítulos").fill(String(count));
}

test("an AI outline is reviewed, edited and only the chosen chapters are added", async ({ page, request }) => {
  await fillBrief(page, 4);
  await page.getByRole("button", { name: "Generar con IA" }).click();
  await expect(page.getByText("Hay dos variantes listas para revisar.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Propuestas · IA" })).toBeVisible();

  const state = await backendState(request);
  expect(state.aiActions).toBe(1);
  expect(state.providerRequests[0].json).toBe(true);
  expect(JSON.parse(state.providerRequests[0].input)).toEqual({ topic: "Huertos en balcones",
    audience: "Personas que viven en apartamentos", goals: "Cosechar algo propio en un año", count: 4, language: "es" });

  await page.getByRole("group", { name: "Variantes del esquema" }).getByRole("button", { name: "2. Variante IA dos" }).click();
  const chapters = page.getByRole("listitem").filter({ has: page.getByLabel("Guía de escritura") });
  await expect(chapters).toHaveCount(4);
  await chapters.nth(0).getByLabel("Título").fill("Empezar con poco");
  await page.getByRole("button", { name: "Bajar capítulo 2" }).click();
  await page.getByLabel("Incorporar capítulo 4").uncheck();

  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("¿Añadir 3 capítulo(s) al final del manuscrito?");
    void dialog.accept();
  });
  await page.getByRole("button", { name: "Añadir al manuscrito (3)" }).click();
  await expect(page.getByText("Se añadieron 3 capítulo(s) al libro.")).toBeVisible();

  const [write] = (await backendState(request)).outlineWrites;
  expect(write.target_book_id).toBe(book.id);
  expect(write.chapters.map((chapter) => chapter.title))
    .toEqual(["Empezar con poco", "Variante IA dos · capítulo 3", "Variante IA dos · capítulo 2"]);
  expect(write.chapters[1].summary).toBe("Guía simulada 3 sobre Huertos en balcones.");
});

test("template outlines need no AI", async ({ page, request }) => {
  await fillBrief(page, 3);
  await page.getByRole("button", { name: "Generar con plantillas" }).click();
  await expect(page.getByRole("heading", { name: "Propuestas · Plantillas" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ has: page.getByLabel("Guía de escritura") })).toHaveCount(3);
  const state = await backendState(request);
  expect(state.providerRequests).toEqual([]);
  expect(state.aiActions).toBe(0);
});
