"use server";

import { redirect } from "next/navigation";
import { SAMPLE_FIRST_CHAPTER, SAMPLE_TITLE, sampleOutline } from "@/lib/sample-book";
import { createClient } from "@/lib/supabase/server";

export async function createBook(formData: FormData) {
  const language = String(formData.get("language") ?? "en") === "es" ? "es" : "en";
  const title = String(formData.get("title") ?? "").trim().slice(0, 200)
    || (language === "es" ? "Libro sin título" : "Untitled book");
  const supabase = await createClient();
  const { data: bookId, error } = await supabase.rpc("create_book_with_first_chapter", { book_title: title, book_language: language });
  if (error || !bookId) throw new Error("Could not create book.");
  redirect(`/books/${bookId}`);
}

/** Creates the example book and opens it with the guided tour. */
export async function createSampleBook() {
  const supabase = await createClient();
  const { data: bookId, error } = await supabase.rpc("create_book_with_first_chapter", { book_title: SAMPLE_TITLE, book_language: "es" });
  if (error || !bookId) throw new Error("Could not create the example book.");
  const { data: first } = await supabase.from("book_nodes").select("id,revision")
    .eq("book_id", bookId).eq("kind", "chapter").order("position").limit(1).maybeSingle();
  // The book is usable even if filling it fails, so these writes do not stop the tour.
  if (first) {
    await supabase.rpc("save_book_node", { target_node_id: first.id, expected_revision: first.revision, new_content: SAMPLE_FIRST_CHAPTER });
  }
  await supabase.rpc("append_outline_chapters", { target_book_id: bookId, chapters: sampleOutline() });
  redirect(`/books/${bookId}?recorrido=1`);
}
