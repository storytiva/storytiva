export const MAX_SOURCE_BYTES = 256 * 1024;
export const MAX_IMPORT_TEXT = 100_000;
export const MAX_IMPORT_CHAPTERS = 40;

export type ImportBlock = { text: string; level?: number };
export type ImportChapter = { title: string; blocks: ImportBlock[] };

export function markdownBlocks(text: string): ImportBlock[] {
  const blocks: ImportBlock[] = [];
  let fence: { marker: string; size: number } | undefined;
  for (const line of text.split(/\r\n?|\n/)) {
    const delimiter = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      blocks.push({ text: line });
      if (delimiter && delimiter[1][0] === fence.marker && delimiter[1].length >= fence.size && !delimiter[2].trim()) fence = undefined;
      continue;
    }
    if (delimiter) {
      fence = { marker: delimiter[1][0], size: delimiter[1].length };
      blocks.push({ text: line });
      continue;
    }
    const heading = /^ {0,3}(#{1,6})[ \t]+(.+)$/.exec(line);
    if (heading) {
      blocks.push({ level: heading[1].length, text: heading[2].replace(/[ \t]+#+[ \t]*$/, "").trim() });
    } else if (line.trim() || blocks.length) {
      blocks.push({ text: line });
    }
  }
  return blocks;
}

export function mapChapters(blocks: ImportBlock[], splitLevel: number): ImportChapter[] {
  const chapters: ImportChapter[] = [];
  let current: ImportChapter = { title: "Borrador importado", blocks: [] };
  let started = false;
  for (const block of blocks) {
    if (splitLevel && block.level === splitLevel && block.text.trim()) {
      if (current.blocks.some((item) => item.text.trim()) || started) {
        chapters.push(current);
      }
      started = true;
      current = { title: block.text.slice(0, 200), blocks: [] };
      if (block.text.length > 200) current.blocks.push(block);
    } else {
      current.blocks.push(block);
    }
  }
  if (current.blocks.some((item) => item.text.trim()) || started) chapters.push(current);
  return chapters;
}

export function chapterDocument(blocks: ImportBlock[]) {
  return {
    type: "doc",
    content: (blocks.length ? blocks : [{ text: "" }]).map(({ text, level }) => ({
      type: level ? "heading" : "paragraph",
      ...(level ? { attrs: { level } } : {}),
      ...(text ? { content: [{ type: "text", text }] } : {}),
    })),
  };
}
