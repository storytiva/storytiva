import { expect, test } from "@playwright/test";
import { appUrl, book, fakeUrl, sessionCookie } from "./fixtures.mjs";

test.beforeEach(async ({ context, request }) => {
  expect((await request.post(fakeUrl + "/__reset")).ok()).toBe(true);
  await context.addCookies([sessionCookie()]);
  await context.route("**/*", (route) => new URL(route.request().url()).origin === appUrl
    ? route.continue()
    : route.abort());
});

test("the book editor shows the journey with the writing step current", async ({ page }) => {
  await page.goto("/books/" + book.id);
  const journey = page.getByRole("navigation", { name: "Pasos de " + book.title });
  const steps = journey.getByRole("listitem");
  await expect(steps).toHaveCount(5);
  await expect(steps).toHaveText([/Nicho.*Sin hallazgos/, /Esquema.*1 capítulo/, /Escritura/, /Formato/, /Portada/]);
  await expect(journey.locator('[aria-current="step"]')).toHaveText(/Escritura/);
  await expect(journey.getByText("Siguiente")).toHaveCount(0);
  if (process.env.STORYTIVA_SCREENSHOT) await page.screenshot({ path: process.env.STORYTIVA_SCREENSHOT });
});

test("each journey step links to its page inside the book", async ({ page }) => {
  await page.goto("/books/" + book.id);
  const journey = page.getByRole("navigation", { name: "Pasos de " + book.title });
  await expect(journey.getByRole("link", { name: /Nicho/ })).toHaveAttribute("href", `/books/${book.id}/niche`);
  await expect(journey.getByRole("link", { name: /Formato/ })).toHaveAttribute("href", `/books/${book.id}/formatter`);
  await expect(journey.getByRole("link", { name: "Mis libros" })).toHaveAttribute("href", "/books");
});
