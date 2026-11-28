import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(_request: Request, { params }: { params: Promise<{ chapterId: string }> }) {
  const { chapterId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data, error } = await supabase.rpc("archive_book_chapter", { target_chapter_id: chapterId });
  if (error) {
    if (error.message.includes("LAST_ACTIVE_CHAPTER")) {
      return NextResponse.json({ error: "last_active_chapter" }, { status: 409 });
    }
    if (error.message.includes("Chapter not found")) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ error: "archive_failed" }, { status: 400 });
  }
  return NextResponse.json({ archived: data });
}
