import assert from "node:assert/strict";
import test from "node:test";
import { readStoredParts } from "./read-stored-zip.mjs";
import { makeDocx, makeMarkdown } from "../src/lib/manuscript-export.ts";

const title = "Crónicas & tales";
const chapters = [{
  title: "Capítulo dos",
  content: { type: "doc", content: [{
    type: "paragraph",
    content: [
      { type: "text", text: "Hola " },
      { type: "text", text: "ñandú", marks: [{ type: "bold" }] },
      { type: "hardBreak" },
      { type: "text", text: "English & <text>", marks: [{ type: "italic" }] },
    ],
  }] },
}, { title: "Chapter one", content: null }];
const archived = [{ title: "Borrador anterior", content: null }];
const ideas = [{ body: "Nota\nsegunda línea", status: "inbox" }, { body: "Old idea", status: "archived" }];

function verifyOrder(value, fragments) {
  let end = 0;
  for (const fragment of fragments) {
    const index = value.indexOf(fragment, end);
    assert.ok(index >= end, "Missing or out of order: " + fragment);
    end = index + fragment.length;
  }
}

test("Markdown conserva contenido bilingüe, orden y estado de las ideas", () => {
  const markdown = makeMarkdown(title, chapters, archived, ideas);
  verifyOrder(markdown, [
    "# Crónicas & tales", "## Capítulo dos", "Hola **ñandú**  \n*English & <text>*",
    "## Chapter one", "# Capítulos archivados", "## Borrador anterior",
    "# Ideas sueltas", "- [Bandeja] Nota\n  segunda línea", "- [Archivada] Old idea",
  ]);
});

test("Markdown de un libro vacío omite anexos vacíos", () => {
  assert.equal(makeMarkdown("Untitled", [], [], []), "# Untitled\n");
});

test("DOCX contiene las partes de Word y conserva el formato dentro de un párrafo", () => {
  const parts = readStoredParts(makeDocx(title, chapters, archived, ideas));
  assert.deepEqual([...parts.keys()].sort(), [
    "[Content_Types].xml", "_rels/.rels", "word/_rels/document.xml.rels", "word/document.xml", "word/styles.xml",
  ]);
  const xml = parts.get("word/document.xml");
  verifyOrder(xml, [
    "Crónicas &amp; tales", "Capítulo dos", "Hola ", "ñandú", "English &amp; &lt;text&gt;",
    "Chapter one", "Capítulos archivados", "Borrador anterior", "Ideas sueltas",
    "[Bandeja] Nota", "segunda línea", "[Archivada] Old idea",
  ]);
  const bodyParagraph = [...xml.matchAll(/<w:p>.*?<\/w:p>/gs)].map(([p]) => p).find(p => p.includes("Hola "));
  assert.match(bodyParagraph, /<w:b\/>.*ñandú.*<w:br\/>.*<w:i\/>.*English/s);
});
