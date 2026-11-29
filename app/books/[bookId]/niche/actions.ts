"use server";

import { amazonPilotEnabled, searchAmazonPaperbacks } from "@/lib/keepa-provider";
import type { AmazonSearch } from "@/lib/amazon-comparables";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { categories, confidenceLevels, evidenceKinds, sourceUrl, type Comparable } from "@/lib/niche-evidence";

async function ownedBook(bookId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("books").select("language").eq("id", bookId).eq("owner_id", user.id).maybeSingle();
  return data ? { supabase, userId: user.id, language: data.language === "es" ? "es" : "en" } : null;
}

export async function saveEvidence(bookId: string, form: FormData) {
  const get = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const id = get("id");
  const topic = get("topic");
  const market = get("market");
  const category = get("category");
  const source_name = get("source_name");
  const source_url = sourceUrl(get("source_url"));
  const observed_on = get("observed_on");
  const confidence = get("confidence");
  const evidence_kind = get("evidence_kind");
  const finding = get("finding");
  const date = new Date(observed_on + "T00:00:00Z");
  if (!topic || topic.length > 120 || !market || market.length > 100 || !source_name || source_name.length > 160
    || !source_url || source_url.length > 1500 || !finding || finding.length > 1200
    || !/^\d{4}-\d{2}-\d{2}$/.test(observed_on) || !Number.isFinite(date.getTime())
    || date.toISOString().slice(0, 10) !== observed_on
    || !Object.hasOwn(categories, category) || !Object.hasOwn(confidenceLevels, confidence)
    || !Object.hasOwn(evidenceKinds, evidence_kind)) return { message: "Revisa los campos y el enlace de la fuente." };

  const book = await ownedBook(bookId);
  if (!book) return { message: "Libro no disponible. Revisa tu sesión." };
  const row = { book_id: bookId, topic, market, category, source_name, source_url, observed_on, confidence, evidence_kind, finding };
  const { data, error } = id
    ? await book.supabase.from("book_niche_evidence").update(row).eq("id", id).eq("book_id", bookId).select("id").maybeSingle()
    : await book.supabase.from("book_niche_evidence").insert(row).select("id").single();
  if (error || !data) return { message: "No se pudo guardar el hallazgo." };
  revalidatePath("/books/" + bookId + "/niche");
  return { message: "Hallazgo guardado.", saved: true };
}

export async function searchComparables(bookId: string, _previous: { items?: Comparable[]; error?: string }, form: FormData) {
  const query = form.get("query");
  const contact = process.env.STORYTIVA_OPEN_LIBRARY_CONTACT?.trim();
  if (!contact) return { error: "La búsqueda integrada requiere configurar el contacto de Open Library." };
  if (typeof query !== "string" || query.trim().length < 2 || query.length > 120) return { error: "Escribe un tema de 2 a 120 caracteres." };
  const book = await ownedBook(bookId);
  if (!book) return { error: "Libro no disponible. Revisa tu sesión." };
  const url = new URL("https://openlibrary.org/search.json");
  url.search = new URLSearchParams({
    q: query.trim(), limit: "8", lang: book.language, fields: "key,title,author_name,first_publish_year",
  }).toString();
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Storytiva (" + contact + ")", "From": contact },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error("catalog unavailable");
    const data = await response.json() as {
      docs?: { key?: string; title?: string; author_name?: string[]; first_publish_year?: number }[];
    };
    const items: Comparable[] = [];
    for (const entry of data.docs ?? []) {
      if (!entry.title || !entry.key || !/^\/works\/OL\d+W$/.test(entry.key)) continue;
      items.push({ title: entry.title, author: entry.author_name?.slice(0, 3).join(", ") ?? "",
        year: entry.first_publish_year, url: "https://openlibrary.org" + entry.key });
    }
    return { items };
  } catch {
    return { error: "Open Library no respondió. Puedes abrir su catálogo y registrar la fuente manualmente." };
  }
}

export async function searchAmazon(bookId: string, _previous: AmazonSearch, form: FormData): Promise<AmazonSearch> {
  const value = form.get("query");
  if (typeof value !== "string" || value.trim().length < 2 || value.length > 120) {
    return { error: "Escribe un tema de 2 a 120 caracteres." };
  }
  const book = await ownedBook(bookId);
  if (!book || !amazonPilotEnabled(book.userId)) return { error: "El piloto de Amazon no está disponible para esta cuenta." };
  const query = value.trim();
  try {
    return { query, items: await searchAmazonPaperbacks(query) };
  } catch {
    return { query, error: "Keepa no respondió o la cuenta no tiene cuota. Puedes continuar con evidencia manual." };
  }
}
