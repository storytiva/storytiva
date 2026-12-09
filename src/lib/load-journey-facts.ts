import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { JourneyFacts } from "./book-journey";

// Counts only, so every step page can show the journey without loading the manuscript.
// A failed count reads as null and the journey falls back to neutral summaries.
export async function loadJourneyFacts(bookId: string): Promise<JourneyFacts | null> {
  const supabase = await createClient();
  const [niche, chapters] = await Promise.all([
    supabase.from("book_niche_evidence").select("id", { count: "exact", head: true }).eq("book_id", bookId),
    supabase.from("book_nodes").select("id", { count: "exact", head: true })
      .eq("book_id", bookId).eq("kind", "chapter").is("archived_at", null),
  ]);
  if (niche.error || chapters.error || niche.count === null || chapters.count === null) return null;
  return { nicheFindings: niche.count, chapters: chapters.count };
}
