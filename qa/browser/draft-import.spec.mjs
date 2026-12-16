import { expect, test } from "@playwright/test";
import { makeDocx } from "../../src/lib/manuscript-export.ts";
import { book } from "./fixtures.mjs";
import { backendState, startClean } from "./flow-setup.mjs";

test.beforeEach(async ({ context, request }) => startClean({ context, request }));

const textOf = (chapter) => chapter.content.content.flatMap((node) => node.content ?? []).map((node) => node.text).join(" ");

async function confirmImport(page, count) {
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("¿Añadir estos capítulos al final del libro?");
    void dialog.accept();
  });
  await page.getByRole("button", { name: `Incorporar ${count} capítulo` }).click();
  await expect(page.getByRole("status").filter({ hasText: "Capítulos incorporados" }))
    .toHaveText("Capítulos incorporados al final del libro.");
}

test("a Markdown draft splits into chapters, is added to the book and keeps its original", async ({ page, request }) => {
  const markdown = "## Uno\n\nTexto del primer capítulo.\n\n## Dos\n\nTexto del segundo capítulo.\n";
  await page.goto(`/books/${book.id}/writing-studio`);
  await expect(page.getByRole("heading", { name: "Importar un borrador" })).toBeVisible();
  await page.getByLabel("Archivo Markdown o Word").setInputFiles({
    name: "borrador.md", mimeType: "text/markdown", buffer: Buffer.from(markdown),
  });
  await expect(page.getByLabel("Separar capítulos por")).toHaveValue("2");
  await expect(page.getByLabel("Título del capítulo 1")).toHaveValue("Uno");
  await expect(page.getByLabel("Título del capítulo 2")).toHaveValue("Dos");
  await confirmImport(page, 2);

  const [saved] = (await backendState(request)).imports;
  expect(saved).toMatchObject({ target_book_id: book.id, source_name: "borrador.md", source_format: "md",
    source_data: Buffer.from(markdown).toString("base64") });
  expect(saved.chapters.map((chapter) => chapter.title)).toEqual(["Uno", "Dos"]);
  expect(saved.chapters.map(textOf)).toEqual(["Texto del primer capítulo.", "Texto del segundo capítulo."]);

  const original = page.getByRole("region", { name: "Archivos originales" }).getByRole("link", { name: "borrador.md" });
  await expect(original).toBeVisible();
  const download = await page.request.get(await original.getAttribute("href"));
  expect(download.ok()).toBe(true);
  expect((await download.body()).toString()).toBe(markdown);
});

test("a Word draft can be retitled before it is added to the book", async ({ page, request }) => {
  const paragraph = (text) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  const docx = makeDocx("Nota inicial", [
    { title: "Capítulo A", content: paragraph("Texto A.") },
    { title: "Capítulo B", content: paragraph("Texto B.") },
  ], [], []);
  await page.goto(`/books/${book.id}/writing-studio`);
  await page.getByLabel("Archivo Markdown o Word").setInputFiles({
    name: "borrador.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: docx,
  });
  // The text before the first heading becomes its own chapter, which the author can rename.
  await expect(page.getByLabel("Título del capítulo 1")).toHaveValue("Borrador importado");
  await expect(page.getByLabel("Título del capítulo 2")).toHaveValue("Capítulo A");
  await expect(page.getByLabel("Título del capítulo 3")).toHaveValue("Capítulo B");
  await page.getByLabel("Título del capítulo 1").fill("Prólogo");
  await confirmImport(page, 3);

  const [saved] = (await backendState(request)).imports;
  expect(saved).toMatchObject({ source_name: "borrador.docx", source_format: "docx", source_data: docx.toString("base64") });
  expect(saved.chapters.map((chapter) => chapter.title)).toEqual(["Prólogo", "Capítulo A", "Capítulo B"]);
  expect(saved.chapters.map(textOf)).toEqual(["Nota inicial", "Texto A.", "Texto B."]);
});

test("a file that is not Markdown or Word is refused before anything is sent", async ({ page, request }) => {
  await page.goto(`/books/${book.id}/writing-studio`);
  await page.getByLabel("Archivo Markdown o Word").setInputFiles({
    name: "borrador.txt", mimeType: "text/plain", buffer: Buffer.from("Texto"),
  });
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("Elige un archivo Markdown o DOCX.");
  expect((await backendState(request)).imports).toEqual([]);
});
