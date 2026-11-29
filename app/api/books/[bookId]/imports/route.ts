import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { chapterDocument, MAX_IMPORT_CHAPTERS, MAX_IMPORT_TEXT, MAX_SOURCE_BYTES, type ImportBlock } from "@/lib/manuscript-import";

const MAX_REQUEST = 1_000_000;

export async function POST(request: NextRequest, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Vuelve a iniciar sesión." }, { status: 401 });
  const { data: book } = await supabase.from("books").select("id")
    .eq("id", bookId).eq("owner_id", user.id).maybeSingle();
  if (!book) return NextResponse.json({ error: "Libro no disponible." }, { status: 404 });

  const invalid = (message = "Revisa los datos de la importación.") =>
    NextResponse.json({ error: message }, { status: 400 });
  if (!request.body) return invalid();
  let value;
  try {
    const reader = request.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let body = "";
    let size = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_REQUEST) {
        await reader.cancel();
        return invalid("La importación supera el tamaño permitido.");
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    value = JSON.parse(body + decoder.decode());
  } catch {
    return invalid();
  }

  if (!value || typeof value.id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.id)
    || typeof value.name !== "string" || !value.name.trim() || value.name.length > 200
    || (value.format !== "md" && value.format !== "docx")
    || typeof value.source !== "string" || value.source.length > 4 * Math.ceil(MAX_SOURCE_BYTES / 3)
    || !Array.isArray(value.chapters) || value.chapters.length < 1 || value.chapters.length > MAX_IMPORT_CHAPTERS) return invalid();

  const source = Buffer.from(value.source, "base64");
  if (!source.length || source.length > MAX_SOURCE_BYTES || source.toString("base64") !== value.source) return invalid();

  let total = 0;
  let blockCount = 0;
  const chapters = [];
  for (const chapter of value.chapters) {
    if (typeof chapter?.title !== "string" || !chapter.title.trim() || chapter.title.length > 200
      || !Array.isArray(chapter.blocks)) return invalid();
    const blocks: ImportBlock[] = [];
    for (const block of chapter.blocks) {
      if (typeof block?.text !== "string" || (block.level !== undefined
        && (!Number.isInteger(block.level) || block.level < 1 || block.level > 6))) return invalid();
      total += block.text.length;
      blockCount++;
      if (total > MAX_IMPORT_TEXT || blockCount > 3000) return invalid("El borrador supera el tamaño permitido.");
      blocks.push({ text: block.text, level: block.level });
    }
    chapters.push({ title: chapter.title.trim(), content: chapterDocument(blocks) });
  }

  const { data, error } = await supabase.rpc("import_book_draft", {
    target_book_id: bookId,
    import_id: value.id,
    source_name: value.name,
    source_format: value.format,
    source_data: value.source,
    chapters,
  });
  if (error) return NextResponse.json({ error: "No se pudo importar. Puedes reintentar con la misma vista previa." }, { status: 500 });
  return NextResponse.json({ count: Number(data) });
}
