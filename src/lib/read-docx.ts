import type { ImportBlock } from "./manuscript-import";

const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const MAX_XML = 2 * 1024 * 1024;

async function documentXml(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const invalid = () => new Error("No se pudo leer el documento de Word.");
  let end = buffer.byteLength - 22;
  const minimum = Math.max(0, end - 65535);
  while (end >= minimum && (view.getUint32(end, true) !== 0x06054b50
    || end + 22 + view.getUint16(end + 20, true) !== buffer.byteLength)) end--;
  if (end < minimum || view.getUint32(end + 4, true) !== 0) throw invalid();

  let offset = view.getUint32(end + 16, true);
  const count = view.getUint16(end + 10, true);
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) throw invalid();
    const nameLength = view.getUint16(offset + 28, true);
    const next = offset + 46 + nameLength + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
    if (next > end) throw invalid();
    const name = decoder.decode(buffer.slice(offset + 46, offset + 46 + nameLength));
    if (name !== "word/document.xml") {
      offset = next;
      continue;
    }
    const method = view.getUint16(offset + 10, true);
    const size = view.getUint32(offset + 20, true);
    const expected = view.getUint32(offset + 24, true);
    const local = view.getUint32(offset + 42, true);
    if ((view.getUint16(offset + 8, true) & 1) || expected > MAX_XML
      || local + 30 > offset || view.getUint32(local, true) !== 0x04034b50) throw invalid();
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + size > offset) throw invalid();
    const data = buffer.slice(start, start + size);
    if (method === 0 && expected === size) return decoder.decode(data);
    if (method !== 8) throw invalid();

    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const parts: string[] = [];
    let total = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      total += chunk.value.length;
      if (total > expected) {
        await reader.cancel();
        throw invalid();
      }
      parts.push(decoder.decode(chunk.value, { stream: true }));
    }
    if (total !== expected) throw invalid();
    return parts.join("") + decoder.decode();
  }
  throw invalid();
}

export async function readDocx(file: File): Promise<ImportBlock[]> {
  const xml = await documentXml(file);
  if (/<!DOCTYPE/i.test(xml)) throw new Error("Documento XML no admitido.");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const body = doc.getElementsByTagNameNS(WORD, "body")[0];
  if (!body || doc.querySelector("parsererror")) throw new Error("Documento de Word no válido.");

  return Array.from(body.getElementsByTagNameNS(WORD, "p")).map((paragraph) => {
    const properties = paragraph.getElementsByTagNameNS(WORD, "pPr")[0];
    const style = properties?.getElementsByTagNameNS(WORD, "pStyle")[0]?.getAttributeNS(WORD, "val") ?? "";
    const outline = properties?.getElementsByTagNameNS(WORD, "outlineLvl")[0]?.getAttributeNS(WORD, "val");
    const heading = /^(?:heading|titulo|título)[ _-]?([1-6])$/i.exec(style);
    const level = heading ? Number(heading[1]) : outline && /^[0-5]$/.test(outline) ? Number(outline) + 1 : undefined;
    const text = Array.from(paragraph.getElementsByTagNameNS(WORD, "*")).map((node) => {
      let parent = node.parentElement;
      while (parent && parent !== paragraph) {
        if (parent.namespaceURI === WORD && parent.localName === "p") return "";
        parent = parent.parentElement;
      }
      if (node.localName === "t") return node.textContent ?? "";
      if (node.localName === "tab") return "\t";
      if (node.localName === "br" || node.localName === "cr") return "\n";
      return "";
    }).join("");
    return { text, level };
  });
}
