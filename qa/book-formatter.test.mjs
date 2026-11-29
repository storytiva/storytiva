import assert from "node:assert/strict";
import test from "node:test";
import { epubEntries, formatOptions, renderManuscript } from "../src/lib/book-formatter.ts";
import { zipStore } from "../src/lib/manuscript-export.ts";

const book = {
  id: "00000000-0000-4000-8000-000000000001",
  title: "Café & gatos",
  language: "es",
  chapters: [
    { title: "Primero", content: { type: "doc", content: [{ type: "paragraph", content: [
      { type: "text", text: "<script>&", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
      { type: "text", text: "Ñandú", marks: [{ type: "bold" }] },
    ] }] } },
    { title: "Segundo", content: null },
  ],
};

test("formatter only accepts known print settings and escapes manuscript markup", () => {
  const values = { trim: '";', margin: "auto", textSize: "100", font: "url(x)" };
  assert.deepEqual(formatOptions((key) => values[key]), {
    trim: "6x9", margin: 0.75, textSize: 11, font: "serif", author: "", titlePage: true, contents: true,
  });
  const { chapters, unsupported } = renderManuscript(book);
  assert.equal(chapters[0].body, "<p>&lt;script&gt;&amp;<strong>Ñandú</strong></p>");
  assert.equal(chapters[1].empty, true);
  assert.deepEqual(unsupported, ["enlace no compatible"]);
});

test("EPUB starts with uncompressed mimetype and retains navigation and order", () => {
  const options = formatOptions((key) => ({ contents: "0", author: "María & Co." })[key]);
  const entries = epubEntries(book, options, "2026-11-29T00:00:00Z");
  const bytes = zipStore(entries);
  assert.equal(bytes.readUInt16LE(8), 0);
  assert.equal(bytes.readUInt16LE(28), 0);
  assert.equal(bytes.toString("ascii", 30, 38), "mimetype");
  assert.equal(bytes.toString("ascii", 38, 58), "application/epub+zip");
  const opf = entries.find((entry) => entry.name.endsWith(".opf")).data;
  assert.match(opf, /Café &amp; gatos/);
  assert.match(opf, /María &amp; Co\./);
  assert.match(opf, /properties="nav"/);
  assert.match(opf, /<spine><itemref idref="title"\/><itemref idref="chapter-1"\/><itemref idref="chapter-2"\/><\/spine>/);
});
