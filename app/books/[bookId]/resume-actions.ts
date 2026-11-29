"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function saveNextStep(bookId: string, _previous: string, formData: FormData): Promise<string> {
  const value = formData.get("nextStep");
  if (typeof value !== "string") return "Escribe un pendiente válido.";
  const nextStep = value.trim();
  if (nextStep.length > 1000) return "El pendiente puede tener hasta 1000 caracteres.";

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "Tu sesión expiró. Vuelve a iniciar sesión para guardar el pendiente.";

  const { data, error } = await supabase.from("books")
    .update({ next_step: nextStep })
    .eq("id", bookId)
    .eq("owner_id", user.id)
    .select("id")
    .maybeSingle();
  if (error || !data) return "No se pudo guardar el pendiente. Inténtalo de nuevo.";

  revalidatePath(`/books/${bookId}`);
  return nextStep ? "Pendiente guardado." : "Pendiente eliminado.";
}
