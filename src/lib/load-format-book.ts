import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FormattedBook, FormatChapter } from "./book-formatter";

export async function loadFormatBook(bookId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "unauthorized" } as const;
  const { data: book, error: bookError } = await supabase.from("books").select("id,title,language")
    .eq("id", bookId).eq("owner_id", user.id).maybeSingle();
  if (bookError) return { error: "load_failed" } as const;
  if (!book) return { error: "not_found" } as const;

  const { data, count, error } = await supabase.from("book_nodes").select("title,content", { count: "exact" })
    .eq("book_id", bookId).eq("kind", "chapter").is("archived_at", null).order("position").limit(500);
  if (error || !data || count === null) return { error: "load_failed" } as const;
  if (count !== data.length) return { error: "too_large" } as const;

  const result: FormattedBook = {
    id: book.id, title: book.title, language: book.language === "es" ? "es" : "en",
    chapters: data as FormatChapter[],
  };
  return { book: result } as const;
}
