import type { RichNode } from "./manuscript-export";

export const trimSizes = {
  "6x9": { label: "6 × 9 pulgadas", width: 6, height: 9 },
  "5x8": { label: "5 × 8 pulgadas", width: 5, height: 8 },
  "8.5x11": { label: "8,5 × 11 pulgadas", width: 8.5, height: 11 },
} as const;
export const fonts = {
  serif: { label: "Serif clásica", family: 'Georgia, "Times New Roman", serif' },
  sans: { label: "Sans serif", family: "Arial, Helvetica, sans-serif" },
} as const;

export type FormatOptions = {
  trim: keyof typeof trimSizes;
  font: keyof typeof fonts;
  textSize: number;
  margin: number;
  author: string;
  titlePage: boolean;
  contents: boolean;
};
type Parameter = (key: string) => string | null | undefined;

export function formatOptions(get: Parameter): FormatOptions {
  const trim = get("trim");
  const font = get("font");
  const textSize = Number(get("textSize"));
  const margin = Number(get("margin"));
  return {
    trim: trim === "5x8" || trim === "8.5x11" ? trim : "6x9",
    font: font === "sans" ? font : "serif",
    textSize: [10, 11, 12, 14].includes(textSize) ? textSize : 11,
    margin: [0.5, 0.75, 1].includes(margin) ? margin : 0.75,
    author: (get("author") ?? "").trim().slice(0, 120),
    titlePage: get("titlePage") !== "0",
    contents: get("contents") !== "0",
  };
}

export function formatQuery(options: FormatOptions): string {
  return new URLSearchParams({
    trim: options.trim, font: options.font, textSize: String(options.textSize), margin: String(options.margin),
    author: options.author, titlePage: options.titlePage ? "1" : "0", contents: options.contents ? "1" : "0",
  }).toString();
}

export type FormatChapter = { title: string; content: RichNode | null };
export type FormattedBook = {
  id: string; title: string; language: "es" | "en"; chapters: FormatChapter[];
};

export function escapeXml(text: string): string {
  return text.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

const blockTags: Record<string, string> = {
  paragraph: "p", bulletList: "ul", orderedList: "ol", listItem: "li", blockquote: "blockquote",
};

const inlineTags: Record<string, string> = { bold: "strong", italic: "em", strike: "s", code: "code", underline: "u" };

function safeLink(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:", "mailto:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function renderNode(node: RichNode, unsupported: Set<string>, links: boolean): string {
  const type = node.type ?? "";
  if (type === "text") {
    let text = escapeXml(node.text ?? "").replace(/\r\n?|\n/g, "<br />");
    for (const mark of node.marks ?? []) {
      const kind = mark.type ?? "";
      if (kind === "link") {
        if (!links) continue;
        const href = safeLink(mark.attrs?.href);
        if (href) text = '<a href="' + escapeXml(href) + '">' + text + '</a>';
        else unsupported.add("enlace no compatible");
        continue;
      }
      if (Object.hasOwn(inlineTags, kind)) {
        const tag = inlineTags[kind];
        text = "<" + tag + ">" + text + "</" + tag + ">";
      } else unsupported.add(mark.type ?? "marca desconocida");
    }
    return text;
  }
  if (type === "hardBreak") return "<br />";
  if (type === "horizontalRule") return "<hr />";
  if (type === "codeBlock") {
    const raw = (node.content ?? []).map((child) => child.text ?? "").join("");
    return "<pre><code>" + escapeXml(raw) + "</code></pre>";
  }
  const inner = (node.content ?? []).map((child) => renderNode(child, unsupported, links)).join("");
  if (type === "doc") return inner;
  const level = Number(node.attrs?.level);
  if (type === "heading") {
    const tag = "h" + (Number.isInteger(level) && level >= 1 && level <= 6 ? Math.min(level + 1, 6) : 2);
    return "<" + tag + ">" + inner + "</" + tag + ">";
  }
  if (Object.hasOwn(blockTags, type)) {
    const tag = blockTags[type];
    const start = node.attrs?.start;
    const attr = type === "orderedList" && typeof start === "number" && Number.isSafeInteger(start) ? ' start="' + start + '"' : "";
    return "<" + tag + attr + ">" + (type === "paragraph" && !inner ? "<br />" : inner) + "</" + tag + ">";
  }
  unsupported.add(type || "bloque desconocido");
  return inner;
}

export function renderManuscript(book: FormattedBook, links = true) {
  const unsupported = new Set<string>();
  const chapters = book.chapters.map((chapter, index) => ({
    id: "chapter-" + (index + 1),
    title: chapter.title,
    body: chapter.content ? renderNode(chapter.content, unsupported, links) : "",
    empty: !chapter.content || !hasText(chapter.content),
  }));
  return { chapters, unsupported: [...unsupported] };
}

function hasText(node: RichNode): boolean {
  return Boolean(node.text?.trim() || node.content?.some(hasText));
}

export function epubEntries(book: FormattedBook, options: FormatOptions, modified: string) {
  const { chapters } = renderManuscript(book);
  const title = escapeXml(book.title);
  const author = escapeXml(options.author);
  const contentsLabel = book.language === "es" ? "Contenido" : "Contents";
  const titleBody = "<h1>" + title + "</h1>" + (author ? "<p>" + author + "</p>" : "");
  const manifest = chapters.map(({ id }) => '<item id="' + id + '" href="' + id + '.xhtml" media-type="application/xhtml+xml"/>').join("");
  const spine = chapters.map(({ id }) => '<itemref idref="' + id + '"/>').join("");
  const toc = chapters.map(({ id, title: name }) => '<li><a href="' + id + '.xhtml">' + escapeXml(name) + "</a></li>").join("");
  const xhtml = (name: string, body: string) =>
    '<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="' +
    book.language + '" xml:lang="' + book.language + '"><head><title>' + name +
    '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>' + body + "</body></html>";

  return [
    { name: "mimetype", data: "application/epub+zip" },
    { name: "META-INF/container.xml", data: '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
    { name: "EPUB/package.opf", data: '<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">urn:uuid:' +
      escapeXml(book.id) + '</dc:identifier><dc:title>' + title + '</dc:title><dc:language>' + book.language +
      '</dc:language>' + (author ? '<dc:creator>' + author + '</dc:creator>' : '') +
      '<meta property="dcterms:modified">' + escapeXml(modified) + '</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="style" href="style.css" media-type="text/css"/>' +
      (options.titlePage ? '<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>' : '') + manifest +
      '</manifest><spine>' + (options.titlePage ? '<itemref idref="title"/>' : '') +
      (options.contents ? '<itemref idref="nav"/>' : '') + spine + '</spine></package>' },
    { name: "EPUB/style.css", data: "body { font-family:" + fonts[options.font].family + "; line-height:1.55; } pre { white-space:pre-wrap; }" },
    { name: "EPUB/nav.xhtml", data: xhtml(contentsLabel, '<nav epub:type="toc" id="toc"><h1>' + contentsLabel + '</h1><ol>' + toc + '</ol></nav>') },
    ...(options.titlePage ? [{ name: "EPUB/title.xhtml", data: xhtml(title, titleBody) }] : []),
    ...chapters.map(({ id, title: name, body }) => ({ name: "EPUB/" + id + ".xhtml", data: xhtml(escapeXml(name), "<h1>" + escapeXml(name) + "</h1>" + body) })),
  ];
}
