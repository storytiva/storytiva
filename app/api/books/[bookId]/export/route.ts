import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

import { makeDocx, makeMarkdown, type ExportChapter } from "@/lib/manuscript-export";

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
  if (activeError || archivedError || ideasError) return NextResponse.json({ error: "export_failed" }, { status: 500 });

  const chapters = active ?? [];
  const archivedChapters = archived ?? [];
  const savedIdeas = ideas ?? [];
  const filename = safeFilename(book.title);

  if (format === "md") {
    return new Response(makeMarkdown(book.title, chapters as ExportChapter[], archivedChapters as ExportChapter[], savedIdeas), {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.md"; filename*=UTF-8''${encodeURIComponent(book.title)}.md`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const docx = makeDocx(book.title, chapters as ExportChapter[], archivedChapters as ExportChapter[], savedIdeas);
  return new Response(new Uint8Array(docx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${filename}.docx"; filename*=UTF-8''${encodeURIComponent(book.title)}.docx`,
      "Cache-Control": "private, no-store",
    },
  });
}
