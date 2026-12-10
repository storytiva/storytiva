import { expect, test } from "@playwright/test";
import { appUrl, fakeUrl, sessionCookie } from "./fixtures.mjs";

test.beforeEach(async ({ context, request }) => {
  expect((await request.post(fakeUrl + "/__reset")).ok()).toBe(true);
  // The home page must load everything, fonts included, from this site.
  await context.route("**/*", (route) => new URL(route.request().url()).origin === appUrl
    ? route.continue()
    : route.abort());
});

test("visitors see the home page with a way in and the five steps", async ({ page }) => {
  const outside = [];
  page.on("requestfailed", (request) => outside.push(request.url()));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu libro, de la idea al PDF listo para KDP.");
  await expect(page.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
  await expect(page.locator("#pasos li h3")).toHaveText(["Nicho y mercado", "Esquema", "Escritura", "Formato e impresión", "Portada"]);
  await expect(page.getByRole("contentinfo")).toHaveCount(1);
  await expect(page.getByRole("contentinfo")).toContainText("Hecho por Jorge Grajales");
  await expect(page.getByRole("link", { name: "Código fuente · AGPL-3.0" })).toHaveAttribute("href", "https://github.com/storytiva/storytiva");
  if (process.env.STORYTIVA_SCREENSHOT) await page.screenshot({ path: process.env.STORYTIVA_SCREENSHOT, fullPage: true });
  expect(outside).toEqual([]);
});

test("the page names its public address and the Storytiva icon", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Storytiva · tu libro, de la idea al PDF para KDP");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://storytiva.jorgegrajales.dev");
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveCount(1);
});

test("signed-in writers go straight to their books", async ({ context, page }) => {
  await context.addCookies([sessionCookie()]);
  await page.goto("/");
  await expect(page).toHaveURL(/\/books$/);
});
