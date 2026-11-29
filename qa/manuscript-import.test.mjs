import assert from "node:assert/strict";
import test from "node:test";
import { chapterDocument, mapChapters, markdownBlocks } from "../src/lib/manuscript-import.ts";

test("Markdown keeps preface, Unicode and section headings when splitting chapters", () => {
  const blocks = markdownBlocks("# El libro\r\nPrefacio\r\n## Capítulo uno ##\r\n¡Hola!\r\n### Scene\r\n## Chapter two");
  const chapters = mapChapters(blocks, 2);
  assert.deepEqual(chapters.map(({ title }) => title), ["Borrador importado", "Capítulo uno", "Chapter two"]);
  assert.deepEqual(chapterDocument(chapters[1].blocks).content, [
    { type: "paragraph", content: [{ type: "text", text: "¡Hola!" }] },
    { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Scene" }] },
  ]);
  assert.deepEqual(chapterDocument(chapters[2].blocks).content, [{ type: "paragraph" }]);
});

test("Fenced Markdown and duplicate headings do not drop text or split at code lines", () => {
  const blocks = markdownBlocks(["## Borrador importado", "~~~", "## Example", "~~~", "## Borrador importado"].join("\n"));
  const chapters = mapChapters(blocks, 2);
  assert.equal(chapters.length, 2);
  assert.deepEqual(chapters[0].blocks.map(({ text }) => text), ["~~~", "## Example", "~~~"]);
  assert.equal(mapChapters(blocks, 0).length, 1);
});
