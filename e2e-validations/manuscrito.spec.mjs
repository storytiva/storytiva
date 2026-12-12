import { readFile } from "node:fs/promises";
import { book, otherParagraph, passage } from "../qa/browser/fixtures.mjs";
import { append, cloudState, editorAt, expect, isolate, reset, test } from "./fixtures.mjs";

const offlineMessage = "Sin conexión. El borrador sigue en este dispositivo.";
const localText = "Borrador local 4927.";
const savedText = "Revision guardada 2683.";
const saveRoute = "**/api/nodes/*";

test.beforeEach(async ({ context, request }) => {
  await reset(request);
  await isolate(context, true);
});

async function blockSaves(page) {
  const block = (route) => route.request().method() === "PATCH" ? route.abort("internetdisconnected") : route.fallback();
  await page.route(saveRoute, block);
  return () => page.unroute(saveRoute, block);
}

async function downloadMarkdown(page) {
  await page.getByText("Exportar", { exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("link", { name: "Markdown (.md)" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(book.title + ".md");
  return readFile(await download.path(), "utf8");
}

test("ST-R01 · recupera un borrador tras fallar el autoguardado y recargar", async ({ page, request }) => {
  const editor = await editorAt(page);
  const reconnect = await blockSaves(page);
  await append(editor, localText);
  await expect(page.getByText(offlineMessage, { exact: true })).toBeVisible();
  expect((await cloudState(request)).manuscriptWrites).toEqual([]);
  await reconnect();

  await page.reload();
  await expect(page.getByText("Se encontró un borrador en este dispositivo.")).toBeVisible();
  await expect(editor.locator("p")).toHaveText([passage, otherParagraph]);
  await page.getByRole("button", { name: "Recuperar mi borrador" }).click();
  await expect(editor.locator("p")).toHaveText([passage, otherParagraph, localText]);
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  await page.reload();
  await expect(editor.locator("p")).toHaveText([passage, otherParagraph, localText]);
  await expect(page.getByText("Se encontró un borrador en este dispositivo.")).toHaveCount(0);
  expect((await cloudState(request)).manuscriptWrites).toHaveLength(1);
});

test("ST-R02 · una segunda sesión no sobrescribe silenciosamente la primera", async ({ page, browser, request }) => {
  const first = await editorAt(page);
  const secondContext = await browser.newContext();
  try {
    await isolate(secondContext, true);
    const secondPage = await secondContext.newPage();
    const second = await editorAt(secondPage);
    await append(first, savedText);
    await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
    await append(second, localText);
    await expect(secondPage.getByText("Este capítulo cambió en otra sesión.")).toBeVisible();
    await expect(second.locator("p").last()).toHaveText(localText);
    expect((await cloudState(request)).manuscriptWrites).toHaveLength(1);
    await page.reload();
    await expect(first.locator("p")).toHaveText([passage, otherParagraph, savedText]);
  } finally { await secondContext.close(); }
});

test("ST-R03 · Markdown descargado contiene exactamente la revisión guardada", async ({ page }) => {
  const editor = await editorAt(page);
  await append(editor, savedText);
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  const markdown = await downloadMarkdown(page);
  expect(markdown.trim()).toBe([
    "# " + book.title, "## Capítulo de prueba", passage, otherParagraph, savedText,
  ].join("\n\n"));
});

test("ST-X01 · Markdown no debe quedar desactualizado sin advertencia", async ({ page, request }, info) => {
  const editor = await editorAt(page);
  await blockSaves(page);
  await append(editor, localText);
  await expect(page.getByText(offlineMessage, { exact: true })).toBeVisible();
  expect((await cloudState(request)).manuscriptWrites).toEqual([]);
  await page.getByText("Exportar", { exact: true }).click();
  const link = page.getByRole("link", { name: "Markdown (.md)" });
  // Either block/warn at the point of export, or actually include the visible draft.
  if (!(await link.isVisible()) || (await link.getAttribute("aria-disabled")) === "true") return;
  const warning = page.locator(".export-menu").getByText(/última revisión guardada|no incluye (el )?borrador/i);
  if (await warning.isVisible()) return;
  const pending = page.waitForEvent("download");
  await link.click();
  const exported = await readFile(await (await pending).path(), "utf8");
  expect(exported).toContain(passage);
  await info.attach("Markdown sintético descargado", { body: exported, contentType: "text/markdown" });
  test.fail(true, "Known issue ST-X01: export silently omits pending device draft (see report).");
  expect(exported).toContain(localText);
});
