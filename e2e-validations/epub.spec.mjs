import { readFile } from "node:fs/promises";
import { book, otherParagraph, passage } from "../qa/browser/fixtures.mjs";
import { readStoredParts } from "../qa/read-stored-zip.mjs";
import { append, cloudState, editorAt, expect, isolate, reset, test } from "./fixtures.mjs";

const marker = "Revisión EPUB 7249: café & gatos.";
const expectedParagraphs = [passage, otherParagraph, marker];
const heading = "Capítulo de prueba";

test("ST-R04 · el EPUB descargado coincide con el capítulo guardado y su vista previa", async ({ context, page, request }) => {
  await reset(request);
  await isolate(context, true);
  const editor = await editorAt(page);
  await append(editor, marker);

  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  const writes = (await cloudState(request)).manuscriptWrites;
  expect(writes).toHaveLength(1);
  expect(writes[0].content.map((paragraph) => paragraph.content.map((node) => node.text).join("")))
    .toEqual(expectedParagraphs);

  await page.getByRole("link", { name: /^Formato/ }).click();
  const preview = page.getByLabel("Vista previa del libro");
  const chapter = preview.locator("section").filter({ has: page.getByRole("heading", { name: heading, exact: true }) });
  await expect(chapter.getByRole("heading")).toHaveText(heading);
  await expect(chapter.locator("p")).toHaveText(expectedParagraphs);

  const pending = page.waitForEvent("download");
  await page.getByRole("link", { name: "Descargar EPUB", exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(book.title + ".epub");
  const zip = await readFile(await download.path());
  const parts = readStoredParts(zip);
  expect([...parts.keys()][0]).toBe("mimetype");
  // The EPUB mimetype must also be the first local file, with no ZIP extra field.
  expect(zip.readUInt32LE(0)).toBe(0x04034b50);
  expect(zip.readUInt16LE(8)).toBe(0);
  expect(zip.readUInt16LE(26)).toBe(8);
  expect(zip.readUInt16LE(28)).toBe(0);
  expect(zip.toString("ascii", 30, 38)).toBe("mimetype");
  expect(parts.get("mimetype")).toBe("application/epub+zip");

  const xhtml = parts.get("EPUB/chapter-1.xhtml");
  expect(xhtml).toBeDefined();
  const contents = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, "application/xhtml+xml");
    return {
      errors: doc.getElementsByTagName("parsererror").length,
      title: doc.querySelector("body > h1")?.textContent,
      paragraphs: Array.from(doc.querySelectorAll("body p"), (node) => node.textContent),
    };
  }, xhtml);
  expect(contents).toEqual({ errors: 0, title: heading, paragraphs: expectedParagraphs });
});
