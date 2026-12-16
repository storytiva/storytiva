import { expect, test } from "@playwright/test";
import { book } from "./fixtures.mjs";
import { backendState, startClean } from "./flow-setup.mjs";

test.beforeEach(async ({ context, request }) => startClean({ context, request }));

test("creating a book stores its title and language and opens it", async ({ page, request }) => {
  await page.goto("/books");
  await page.getByLabel("Nuevo libro").fill("  Mi libro nuevo  ");
  await page.getByLabel("Idioma").selectOption("en");
  await page.getByRole("button", { name: "Crear libro" }).click();
  // The local backend answers with the fixture book, so the editor that opens is that one.
  await expect(page).toHaveURL(new RegExp(`/books/${book.id}$`));
  await expect(page.getByRole("navigation", { name: "Pasos de " + book.title })).toBeVisible();
  expect((await backendState(request)).createdBooks).toEqual([{ book_title: "Mi libro nuevo", book_language: "en" }]);
});

for (const [language, title] of [["es", "Libro sin título"], ["en", "Untitled book"]]) {
  test(`a book without a title gets a placeholder title in its language (${language})`, async ({ page, request }) => {
    await page.goto("/books");
    await page.getByLabel("Idioma").selectOption(language);
    await page.getByRole("button", { name: "Crear libro" }).click();
    await expect(page).toHaveURL(new RegExp(`/books/${book.id}$`));
    expect((await backendState(request)).createdBooks).toEqual([{ book_title: title, book_language: language }]);
  });
}
