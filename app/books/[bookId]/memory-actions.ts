"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { memoryKinds, type MemoryOrigin } from "@/lib/project-memory";

export async function changeMemory(bookId: string, nodeId: string, target: { id: string; revision: number } | null,
  origin: MemoryOrigin | null, values: { kind: string; body: string } | null) {
  const db = await createClient();
  const { data: node } = await db.from("book_nodes").select("id").eq("book_id", bookId).eq("id", nodeId).maybeSingle();
  if (!node) return "El capítulo ya no está disponible.";
  if (values && (!memoryKinds.some(kind => kind === values.kind) || !values.body.trim() || values.body.length > 2000))
    return "Elige una categoría y escribe una ficha de hasta 2000 caracteres.";
  const table = db.from("book_memory");
  let mutation;
  if (target) {
    mutation = (values ? table.update({ kind: values.kind, body: values.body.trim(), revision: target.revision + 1 }) : table.delete())
      .eq("node_id", nodeId).eq("id", target.id).eq("revision", target.revision);
  } else {
    if (!values || !origin || !origin.excerpt.trim() || origin.excerpt.length > 2000) return "Selecciona un fragmento de hasta 2000 caracteres.";
    mutation = table.insert({ node_id: nodeId, kind: values.kind, body: values.body.trim(), excerpt: origin.excerpt,
      start_pos: origin.start_pos, end_pos: origin.end_pos });
  }
  const { data, error } = await mutation.select("id").maybeSingle();
  if (error || !data) return "No se pudo guardar el cambio. Revisa la conexión o actualiza las fichas.";
  revalidatePath(`/books/${bookId}`);
  return "";
}
