"use server";

import { revalidatePath } from "next/cache";
import { activateLicense, forgetLicense } from "@/lib/ai";
import { createClient } from "@/lib/supabase/server";

const problems: Record<string, string> = {
  LICENSE_INVALID: "No reconocemos esta licencia, o venció o fue revocada. Revisa que la copiaste completa.",
  LICENSE_EMPTY: "Esta licencia ya no tiene acciones disponibles.",
  LICENSE_CHECK: "No se pudo comprobar la licencia. Inténtalo en unos minutos.",
};

export async function saveLicense(_previous: string, form: FormData): Promise<string> {
  const key = String(form.get("key") ?? "").trim();
  if (!key || key.length > 100) return "Pega la clave de licencia que recibiste por correo.";
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return "Vuelve a iniciar sesión.";
  const result = await activateLicense(user.id, key);
  if (!result.ok) return problems[result.error] ?? problems.LICENSE_CHECK;
  revalidatePath("/account");
  return result.kind === "pro" ? "Licencia Pro activada." : `Paquete activado: te quedan ${result.left ?? 0} acciones.`;
}

export async function removeLicense() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return;
  await forgetLicense(user.id);
  revalidatePath("/account");
}
