import { expect, test } from "@playwright/test";
import { book } from "./fixtures.mjs";
import { startClean } from "./flow-setup.mjs";

test.beforeEach(async ({ context, request }) => startClean({ context, request }));

test("an approved script becomes a downloadable video", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(`/books/${book.id}/trailer`);
  await page.getByLabel("Sinopsis").fill("Una autora vuelve al pueblo. Allí encuentra su primer manuscrito.");
  await page.getByRole("button", { name: "Aprobar sinopsis y crear guion" }).click();
  // The title opens the video and each sentence of the synopsis is one scene.
  await expect(page.getByLabel(/^Escena 1/)).toHaveValue(book.title);
  await expect(page.getByLabel(/^Escena 2/)).toHaveValue("Una autora vuelve al pueblo.");
  await expect(page.getByLabel(/^Escena 3/)).toHaveValue("Allí encuentra su primer manuscrito.");

  const generate = page.getByRole("button", { name: "Generar video" });
  await expect(generate).toBeDisabled();
  await page.getByLabel("Apruebo el guion y el formato").check();
  await generate.click();
  await expect(page.getByText("Video listo para revisar y descargar.")).toBeVisible({ timeout: 30_000 });

  const link = page.getByRole("link", { name: /^Descargar (MP4|WEBM)$/ });
  await expect(link).toHaveAttribute("download", new RegExp(`^${book.title}-trailer\\.(mp4|webm)$`));
  const size = await link.evaluate(async (anchor) => (await (await fetch(anchor.href)).blob()).size);
  expect(size).toBeGreaterThan(1000);
});
