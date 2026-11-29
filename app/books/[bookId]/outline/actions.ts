"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { generateOutline, outlineAiEnabled } from "@/lib/outline-provider";
import { templateVariants, validText } from "@/lib/outline";

export async function proposeOutline(bookId: string, form: FormData) {
  const topic = form.get("topic");
  const audience = form.get("audience");
  const goals = form.get("goals");
  const count = Number(form.get("count"));
  if (!validText(topic, 200) || !validText(audience, 150) || !validText(goals, 350)
    || !Number.isInteger(count) || count < 3 || count > 8) {
    return { error: "Completa el tema, el lector y el objetivo y elige de 3 a 8 capítulos." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Vuelve a iniciar sesión." };
  const { data: book } = await supabase.from("books").select("language")
    .eq("id", bookId).eq("owner_id", user.id).maybeSingle();
  if (!book) return { error: "No se pudo abrir el libro." };

  const brief = {
    topic: topic.trim(), audience: audience.trim(), goals: goals.trim(), count,
    language: book.language === "es" ? "es" as const : "en" as const,
  };
  if (form.get("mode") === "ai") {
    if (!outlineAiEnabled(user.id)) return { error: "La generación por IA no está habilitada para esta cuenta." };
    try {
      return { variants: await generateOutline(brief), source: "IA" };
    } catch {
      return { error: "La IA no pudo generar un esquema. Reintenta o usa las plantillas." };
    }
  }
  return { variants: templateVariants(brief), source: "Plantillas" };
}

export async function applyOutline(bookId: string, value: unknown) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) {
    return { error: "Selecciona entre uno y ocho capítulos." };
  }
  const chapters = [];
  for (const entry of value) {
    if (typeof entry?.id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(entry.id)
      || !validText(entry.title, 200) || !validText(entry.summary, 1000)) {
      return { error: "Revisa el título y la guía de cada capítulo seleccionado." };
    }
    chapters.push({ id: entry.id, title: entry.title.trim(), summary: entry.summary.trim() });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Vuelve a iniciar sesión." };
  const { data, error } = await supabase.rpc("append_outline_chapters", {
    target_book_id: bookId,
    chapters,
  });
  if (error) return { error: "No se pudieron incorporar los capítulos. Puedes reintentar." };
  revalidatePath(`/books/${bookId}`);
  return { count: Number(data) };
}
