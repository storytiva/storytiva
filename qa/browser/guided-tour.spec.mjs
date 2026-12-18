import { expect, test } from "@playwright/test";
import { book, fakeUrl } from "./fixtures.mjs";
import { backendState, startClean } from "./flow-setup.mjs";

test.beforeEach(async ({ context, request }) => startClean({ context, request }));

test("a first-time author opens the example book and walks the five steps", async ({ page, request }) => {
  expect((await request.post(fakeUrl + "/__empty-library")).ok()).toBe(true);
  await page.goto("/books");
  await expect(page.getByRole("heading", { name: "¿Primera vez en Storytiva?" })).toBeVisible();
  await page.getByRole("button", { name: "Probar con un libro de ejemplo" }).click();

  await expect(page).toHaveURL(new RegExp(`/books/${book.id}\\?recorrido=1$`));
  const state = await backendState(request);
  expect(state.createdBooks).toEqual([{ book_title: "Ejemplo · Un huerto en el balcón", book_language: "es" }]);
  expect(state.manuscriptWrites).toHaveLength(1);
  expect(JSON.stringify(state.manuscriptWrites[0])).toContain("Este es un libro de ejemplo.");
  expect(state.outlineWrites[0].chapters.map((chapter) => chapter.title))
    .toEqual(["Sol, viento y macetas", "Tierra y riego sin complicarse", "Tu primera cosecha"]);

  const tour = page.getByRole("dialog", { name: "Así se hace un libro en Storytiva" });
  await expect(tour).toBeVisible();
  await expect(tour.getByText("Recorrido · 1 de 6")).toBeVisible();
  await expect(tour.getByRole("heading")).toBeFocused();
  const titles = ["1. Nicho y mercado", "2. Esquema", "3. Escritura", "4. Formato e impresión", "5. Portada"];
  for (const title of titles) {
    await page.getByRole("button", { name: "Siguiente" }).click();
    await expect(page.getByRole("dialog", { name: title })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Abrir este paso" })).toHaveAttribute("href", `/books/${book.id}/cover`);
  await page.getByRole("button", { name: "Anterior" }).click();
  await expect(page.getByRole("link", { name: "Abrir este paso" })).toHaveAttribute("href", `/books/${book.id}/formatter`);
  if (process.env.STORYTIVA_SCREENSHOT) await page.screenshot({ path: process.env.STORYTIVA_SCREENSHOT });
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByRole("button", { name: "Empezar a escribir" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/books/${book.id}$`));
});

test("the tour can be skipped, and authors with books can still open it", async ({ page }) => {
  await page.goto("/books");
  await expect(page.getByRole("heading", { name: "¿Primera vez en Storytiva?" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ver el recorrido con un libro de ejemplo" }).click();
  // The tour moves focus to its title once it is interactive.
  await expect(page.getByRole("heading", { name: "Así se hace un libro en Storytiva" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto(`/books/${book.id}?recorrido=1`);
  await expect(page.getByRole("dialog").getByRole("heading")).toBeFocused();
  await page.getByRole("button", { name: "Saltar recorrido" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
