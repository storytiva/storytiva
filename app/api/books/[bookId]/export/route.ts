import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

type RichNode = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: Array<{ type?: string }>; content?: RichNode[] };

function inlineMarkdown(nodes: RichNode[] = []): string {
  return nodes.map((node) => {
    if (node.type === "hardBreak") return "  \n";
    const raw = node.text ?? inlineMarkdown(node.content);
    const marks = new Set((node.marks ?? []).map((mark) => mark.type));
    let value = raw;
    if (marks.has("code")) value = "`" + value.replaceAll("`", "\\`") + "`";
    if (marks.has("bold")) value = `**${value}**`;
    if (marks.has("italic")) value = `*${value}*`;
    if (marks.has("strike")) value = `~~${value}~~`;
    return value;
  }).join("");
}

function markdownBlocks(nodes: RichNode[] = [], depth = 0): string {
  const parts: string[] = [];
  for (const node of nodes) {
    const children = node.content ?? [];
    switch (node.type) {
      case "paragraph": {
        const value = inlineMarkdown(children);
        if (value) parts.push(value);
        break;
      }
      case "heading": {
        const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 1));
        parts.push(`${"#".repeat(level)} ${inlineMarkdown(children)}`);
        break;
      }
      case "bulletList":
      case "orderedList": {
        const ordered = node.type === "orderedList";
        const start = Number(node.attrs?.start) || 1;
        children.forEach((item, index) => {
          const itemBlocks = item.content ?? [];
          const first = itemBlocks[0];
          const firstText = first?.type === "paragraph" ? inlineMarkdown(first.content) : "";
          const prefix = ordered ? `${start + index}.` : "-";
          const continuation = itemBlocks.slice(first?.type === "paragraph" ? 1 : 0);
          const nested = markdownBlocks(continuation, depth + 1);
          parts.push(`${"  ".repeat(depth)}${prefix} ${firstText}${nested ? `\n${nested}` : ""}`);
        });
        break;
      }
      case "blockquote":
        parts.push(markdownBlocks(children, depth).split("\n").map((line) => `> ${line}`).join("\n"));
        break;
      case "codeBlock": {
        const fence = "```";
        parts.push(`${fence}${String(node.attrs?.language ?? "")}\n${inlineMarkdown(children)}\n${fence}`);
        break;
      }
      case "horizontalRule":
        parts.push("---");
        break;
      default:
        if (children.length) parts.push(markdownBlocks(children, depth));
    }
  }
  return parts.join("\n\n");
}

function xmlEscape(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

type DocParagraph = { text: string; style?: string; bold?: boolean; italic?: boolean; code?: boolean; indent?: number };

function textRuns(nodes: RichNode[] = []): DocParagraph[] {
  return nodes.map((node) => ({
    text: node.text ?? (node.type === "hardBreak" ? "\n" : ""),
    bold: node.marks?.some((mark) => mark.type === "bold"),
    italic: node.marks?.some((mark) => mark.type === "italic"),
    code: node.marks?.some((mark) => mark.type === "code"),
  }));
}

function docxBlocks(nodes: RichNode[] = [], indent = 0): DocParagraph[] {
  const result: DocParagraph[] = [];
  for (const node of nodes) {
    const children = node.content ?? [];
    if (node.type === "paragraph") result.push(...textRuns(children).map((run) => ({ ...run, indent })));
    else if (node.type === "heading") {
      const level = Math.min(3, Math.max(1, Number(node.attrs?.level) || 1));
      result.push({ text: children.map((child) => child.text ?? "").join(""), style: `Heading${level}` });
    } else if (node.type === "blockquote") {
      result.push(...docxBlocks(children, indent + 360).map((paragraph) => ({ ...paragraph, style: paragraph.style ?? "Quote" })));
    } else if (node.type === "bulletList" || node.type === "orderedList") {
      const ordered = node.type === "orderedList";
      const start = Number(node.attrs?.start) || 1;
      children.forEach((item, index) => {
        const blocks = item.content ?? [];
        const first = blocks[0];
        const prefix = ordered ? `${start + index}.` : "•";
        result.push({ text: `${prefix} ${(first?.content ?? []).map((child) => child.text ?? "").join("")}`, indent: indent + 360 });
        result.push(...docxBlocks(blocks.slice(first?.type === "paragraph" ? 1 : 0), indent + 720));
      });
    } else if (node.type === "codeBlock") {
      result.push({ text: children.map((child) => child.text ?? "").join(""), code: true });
    } else if (node.type === "horizontalRule") result.push({ text: "—" });
    else if (children.length) result.push(...docxBlocks(children, indent));
  }
  return result;
}

function paragraphXml(paragraph: DocParagraph): string {
  const pPr = `${paragraph.style ? `<w:pStyle w:val="${paragraph.style}"/>` : ""}${paragraph.indent ? `<w:ind w:left="${paragraph.indent}"/>` : ""}`;
  const runPr = `${paragraph.bold ? "<w:b/>" : ""}${paragraph.italic ? "<w:i/>" : ""}${paragraph.code ? '<w:rStyle w:val="CodeChar"/>' : ""}`;
  const text = paragraph.text.split("\n").map((part, index) => `${index ? "<w:br/>" : ""}<w:t xml:space="preserve">${xmlEscape(part)}</w:t>`).join("");
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}<w:r>${runPr ? `<w:rPr>${runPr}</w:rPr>` : ""}${text}</w:r></w:p>`;
}

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStore(files: Array<{ name: string; data: string }>): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const data = Buffer.from(file.data, "utf8");
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(0, 8);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(name.length, 26);
    const entry = Buffer.concat([header, name, data]);
    local.push(entry);

    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50, 0);
    directory.writeUInt16LE(20, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x0800, 8);
    directory.writeUInt16LE(0, 10);
    directory.writeUInt32LE(crc, 16);
    directory.writeUInt32LE(data.length, 20);
    directory.writeUInt32LE(data.length, 24);
    directory.writeUInt16LE(name.length, 28);
    directory.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([directory, name]));
    offset += entry.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

function makeDocx(title: string, chapters: Array<{ title: string; content: RichNode }>, archivedChapters: Array<{ title: string; content: RichNode }>, ideas: Array<{ body: string; status: string }>): Buffer {
  const paragraphs: DocParagraph[] = [{ text: title, style: "Title" }];
  const addChapters = (items: typeof chapters, heading: string) => {
    if (!items.length) return;
    if (heading) paragraphs.push({ text: heading, style: "Heading1" });
    for (const chapter of items) {
      paragraphs.push({ text: chapter.title, style: "Heading2" });
      paragraphs.push(...docxBlocks(chapter.content?.content ?? []));
    }
  };
  addChapters(chapters, "");
  addChapters(archivedChapters, "Capítulos archivados");
  if (ideas.length) {
    paragraphs.push({ text: "Ideas sueltas", style: "Heading1" });
    for (const idea of ideas) paragraphs.push({ text: `[${idea.status === "archived" ? "Archivada" : "Bandeja"}] ${idea.body}` });
  }
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map(paragraphXml).join("")}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="24"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:pPr><w:spacing w:after="360"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:rPr><w:i/></w:rPr></w:style><w:style w:type="character" w:styleId="CodeChar"><w:name w:val="Code Char"/><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/></w:rPr></w:style></w:styles>`;
  const files = [
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: "word/document.xml", data: documentXml },
    { name: "word/styles.xml", data: stylesXml },
    { name: "word/_rels/document.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
  ];
  return zipStore(files);
}

function safeFilename(value: string): string {
  const normalized = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return normalized || "storytiva-book";
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const format = request.nextUrl.searchParams.get("format");
  if (format !== "md" && format !== "docx") return NextResponse.json({ error: "unsupported_format" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data: book } = await supabase.from("books").select("id,title").eq("id", bookId).single();
  if (!book) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const [{ data: active, error: activeError }, { data: archived, error: archivedError }, { data: ideas, error: ideasError }] = await Promise.all([
    supabase.from("book_nodes").select("title,position,content").eq("book_id", bookId).eq("kind", "chapter").is("archived_at", null).order("position"),
    supabase.from("book_nodes").select("title,position,content").eq("book_id", bookId).eq("kind", "chapter").not("archived_at", "is", null).order("position"),
    supabase.from("book_ideas").select("body,status,created_at").eq("book_id", bookId).order("created_at", { ascending: true }).limit(5000),
  ]);
  if (activeError || archivedError || ideasError) return NextResponse.json({ error: "export_failed" }, { status: 500 });\n\n  const chapters = active ?? [];
  const archivedChapters = archived ?? [];
  const savedIdeas = ideas ?? [];
  const filename = safeFilename(book.title);

  if (format === "md") {
    const sections = [`# ${book.title}`];
    for (const chapter of chapters) sections.push(`## ${chapter.title}\n\n${markdownBlocks((chapter.content as RichNode | null)?.content)}`);
    if (archivedChapters.length) {
      sections.push("# Capítulos archivados");
      for (const chapter of archivedChapters) sections.push(`## ${chapter.title}\n\n${markdownBlocks((chapter.content as RichNode | null)?.content)}`);
    }
    if (savedIdeas.length) {
      sections.push("# Ideas sueltas");
      for (const idea of savedIdeas) sections.push(`- [${idea.status === "archived" ? "Archivada" : "Bandeja"}] ${idea.body.replaceAll("\n", "\n  ")}`);
    }
    return new Response(`${sections.join("\n\n")}\n`, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.md"; filename*=UTF-8''${encodeURIComponent(book.title)}.md`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const docx = makeDocx(book.title, chapters as Array<{ title: string; content: RichNode }>, archivedChapters as Array<{ title: string; content: RichNode }>, savedIdeas);
  return new Response(new Uint8Array(docx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${filename}.docx"; filename*=UTF-8''${encodeURIComponent(book.title)}.docx`,
      "Cache-Control": "private, no-store",
    },
  });
}
