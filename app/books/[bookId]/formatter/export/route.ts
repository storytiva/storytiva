import { type NextRequest } from "next/server";
import { epubEntries, formatOptions } from "@/lib/book-formatter";
import { loadFormatBook } from "@/lib/load-format-book";
import { zipStore } from "@/lib/manuscript-export";

export async function GET(request: NextRequest, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const result = await loadFormatBook(bookId);
  if ("error" in result) {
    const status = result.error === "unauthorized" ? 401 : result.error === "not_found" ? 404
      : result.error === "too_large" ? 413 : 500;
    return new Response(null, { status });
  }
  const { book } = result;
  if (!book.chapters.length) return new Response(null, { status: 422 });
  const options = formatOptions((key) => request.nextUrl.searchParams.get(key));
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const bytes = zipStore(epubEntries(book, options, modified));
  const filename = encodeURIComponent(Buffer.from(book.title, "utf8").toString("utf8"))
    .replace(/[\'()*]/g, (char) => "%" + char.charCodeAt(0).toString(16));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/epub+zip",
      "Content-Disposition": "attachment; filename=book.epub; filename*=UTF-8''" + filename + ".epub",
      "Cache-Control": "private, no-store",
    },
  });
}
