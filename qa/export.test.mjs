import assert from "node:assert/strict";
import test from "node:test";
import { crc32 } from "node:zlib";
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

function readStoredParts(zip) {
  const parts = new Map();
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  const directory = zip.readUInt32LE(end + 16);
  let cursor = directory;
  for (let entry = 0; entry < zip.readUInt16LE(end + 10); entry++) {
    assert.equal(zip.readUInt32LE(cursor), 0x02014b50);
    const nameLength = zip.readUInt16LE(cursor + 28);
    const name = zip.toString("utf8", cursor + 46, cursor + 46 + nameLength);
    const local = zip.readUInt32LE(cursor + 42);
    assert.equal(zip.readUInt32LE(local), 0x04034b50);
    assert.equal(zip.readUInt16LE(local + 8), 0);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + zip.readUInt32LE(cursor + 24));
    assert.equal(crc32(data), zip.readUInt32LE(cursor + 16), name);
    parts.set(name, data.toString("utf8"));
    cursor += 46 + nameLength + zip.readUInt16LE(cursor + 30) + zip.readUInt16LE(cursor + 32);
  }
  assert.equal(cursor, end);
  return parts;
}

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
