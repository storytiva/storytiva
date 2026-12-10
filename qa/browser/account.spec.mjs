import { expect, test } from "@playwright/test";
import { appUrl, fakeUrl, sessionCookie } from "./fixtures.mjs";

test.beforeEach(async ({ context, page, request }) => {
  expect((await request.post(fakeUrl + "/__reset")).ok()).toBe(true);
  await context.addCookies([sessionCookie()]);
  await context.route("**/*", (route) => new URL(route.request().url()).origin === appUrl
    ? route.continue()
    : route.abort());
  await page.goto("/account");
});

test("the plan page shows the free allowance and the configured checkout link", async ({ page }) => {
  await expect(page.getByText("Gratis", { exact: true })).toBeVisible();
  await expect(page.getByText("Te quedan 20 de 20 acciones de IA gratis este mes.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Comprar Storytiva Pro" })).toHaveAttribute("href", "https://example.test/buy-pro");
  await expect(page.getByRole("link", { name: "Comprar un paquete de acciones" })).toHaveCount(0);
});

test("a valid license switches the plan to Pro and can be removed", async ({ page, request }) => {
  await page.getByLabel("Clave de licencia").fill("STORY-WRONG-KEY-01");
  await page.getByRole("button", { name: "Activar licencia" }).click();
  await expect(page.getByText(/No reconocemos esta licencia/)).toBeVisible();

  await page.getByLabel("Clave de licencia").fill("STORY-PRO-KEY-0001");
  await page.getByRole("button", { name: "Activar licencia" }).click();
  await expect(page.getByText("Licencia Pro activada.")).toBeVisible();
  await expect(page.getByText("Storytiva Pro", { exact: true })).toBeVisible();
  expect((await (await request.get(fakeUrl + "/__state")).json()).license).toBe("pro");

  await page.getByRole("button", { name: "Quitar la licencia de esta cuenta" }).click();
  await expect(page.getByText("Gratis", { exact: true })).toBeVisible();
});
