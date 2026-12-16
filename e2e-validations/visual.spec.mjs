import { expect, isolate, reset, test } from "./fixtures.mjs";

for (const width of [320, 1280]) {
  test("ST-V01 · portada pública y entrada alcanzables a " + width + " px", async ({ context, page, request }, info) => {
    await reset(request);
    await isolate(context);
    await page.setViewportSize({ width, height: width === 320 ? 640 : 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const cta = page.getByRole("main").getByRole("link", { name: "Empezar a escribir", exact: true }).first();
    await cta.scrollIntoViewIfNeeded();
    const box = await cta.boundingBox();
    expect(box).not.toBeNull();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    await info.attach("home-" + width, { body: await page.screenshot({ animations: "disabled", fullPage: true }), contentType: "image/png" });
    await cta.click({ trial: true });
    await cta.press("Enter");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
  });
}
