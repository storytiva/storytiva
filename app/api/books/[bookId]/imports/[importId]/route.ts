import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ bookId: string; importId: string }> }) {
  const { bookId, importId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const { data, error } = await supabase.from("book_imports").select("name,format,source_base64")
    .eq("book_id", bookId).eq("id", importId).maybeSingle();
  if (error || !data) return new Response(null, { status: 404 });

  const extension = data.format === "docx" ? "docx" : "md";
  const filename = encodeURIComponent(data.name).replace(/['()*]/g, (character) => "%" + character.charCodeAt(0).toString(16));
  return new Response(new Uint8Array(Buffer.from(data.source_base64, "base64")), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="original.' + extension + '"; filename*=UTF-8\'\'' + filename,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
