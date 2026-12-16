import { readFile } from "node:fs/promises";
import { readStoredParts } from "../qa/read-stored-zip.mjs";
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
    const conflictingExport = secondPage.locator(".export-menu");
    await conflictingExport.getByText("Exportar", { exact: true }).click();
    await expect(conflictingExport.getByText(/la descarga no los incluye/i)).toBeVisible();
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


const exportOptions = [
  { label: "Markdown (.md)", ext: "md", read: (bytes) => bytes.toString("utf8") },
  { label: "Word (.docx)", ext: "docx", read: (bytes) => {
    const document = readStoredParts(bytes).get("word/document.xml");
    expect(document).toBeDefined();
    return document;
  } },
];

async function exportThroughMenu(menu, format, pendingDraft = false) {
  const name = pendingDraft ? format.label + " · versión guardada" : format.label;
  const pending = menu.page().waitForEvent("download");
  await menu.getByRole("link", { name, exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(book.title + "." + format.ext);
  return format.read(await readFile(await download.path()));
}

function expectInOrder(document, paragraphs) {
  let next = 0;
  for (const text of paragraphs) {
    const position = document.indexOf(text, next);
    expect(position, "Párrafo ausente o fuera de orden: " + text).toBeGreaterThanOrEqual(next);
    next = position + text.length;
  }
}

for (const format of exportOptions) {
  test(`ST-X01 · ${format.label} avisa del borrador pendiente y lo incluye después del guardado`, async ({ page, request }) => {
    if (format.ext === "docx") await page.setViewportSize({ width: 320, height: 800 });
    const editor = await editorAt(page);
    const reconnect = await blockSaves(page);
    await append(editor, localText);
    await expect(page.getByText(offlineMessage, { exact: true })).toBeVisible();
    expect((await cloudState(request)).manuscriptWrites).toEqual([]);
    const menu = page.locator(".export-menu");
    const openExport = () => menu.getByText("Exportar", { exact: true }).click();
    const warning = menu.getByText(/hay cambios sin guardar.+no los incluye/i);
    await openExport();
    await expect(warning).toBeVisible({ timeout: 3_000 });
    const savedLink = menu.getByRole("link", { name: format.label + " · versión guardada", exact: true });
    await expect(savedLink).toHaveAccessibleDescription(/hay cambios sin guardar/i);
    if (format.ext === "docx") {
      const bounds = await menu.locator(":scope > div").boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    }
    const previous = await exportThroughMenu(menu, format, true);
    expectInOrder(previous, [passage, otherParagraph]);
    expect(previous).not.toContain(localText);
    await expect(editor.locator("p").last()).toHaveText(localText);

    await reconnect();
    await page.reload();
    await expect(page.getByText("Se encontró un borrador en este dispositivo.")).toBeVisible();
    await openExport();
    await expect(warning).toBeVisible();
    await Promise.all([
      page.waitForEvent("load"),
      page.getByRole("button", { name: "Recuperar mi borrador" }).click(),
    ]);
    await expect(editor.locator("p")).toHaveText([passage, otherParagraph, localText]);
    await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
    await expect(page.getByText("Se encontró un borrador en este dispositivo.")).toHaveCount(0);
    await openExport();
    await expect(warning).toHaveCount(0);
    expectInOrder(await exportThroughMenu(menu, format), [passage, otherParagraph, localText]);
    expect((await cloudState(request)).manuscriptWrites).toHaveLength(1);
  });
}

test("ST-X01 · un guardado anterior no oculta el aviso de una edición más reciente", async ({ page, request }) => {
  const editor = await editorAt(page);
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const firstArrived = Promise.withResolvers();
  const secondArrived = Promise.withResolvers();
  let saves = 0;
  await page.route(saveRoute, async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    saves += 1;
    if (saves === 1) {
      firstArrived.resolve();
      await first.promise;
    } else if (saves === 2) {
      secondArrived.resolve();
      await second.promise;
    }
    await route.continue();
  });
  try {
    await append(editor, savedText);
    await firstArrived.promise;
    await append(editor, localText);
    const menu = page.locator(".export-menu");
    await menu.getByText("Exportar", { exact: true }).click();
    const warning = menu.getByText(/la descarga no los incluye/i);
    await expect(warning).toBeVisible();
    first.resolve();
    await secondArrived.promise;
    expect((await cloudState(request)).manuscriptWrites).toHaveLength(1);
    await expect(warning).toBeVisible();
    const partial = await exportThroughMenu(menu, exportOptions[0], true);
    expectInOrder(partial, [passage, otherParagraph, savedText]);
    expect(partial).not.toContain(localText);
    second.resolve();
    await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
    await expect(warning).toHaveCount(0);
    expectInOrder(await exportThroughMenu(menu, exportOptions[0]), [passage, otherParagraph, savedText, localText]);
  } finally {
    first.resolve();
    second.resolve();
  }
});
