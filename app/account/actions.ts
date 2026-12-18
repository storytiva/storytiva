"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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

/** Deletes one of the author's books with everything in it. RLS limits it to their own books. */
export async function deleteBook(form: FormData) {
  const bookId = String(form.get("bookId") ?? "");
  if (form.get("confirm") !== "on" || !/^[0-9a-f-]{36}$/i.test(bookId)) redirect("/account?error=confirm_book");
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data, error } = await db.from("books").delete().eq("id", bookId).select("id");
  if (error || !data?.length) redirect("/account?error=delete_book");
  revalidatePath("/books");
  redirect("/account?deleted=book");
}

/** Deletes the account and, through the database's cascades, every book and note in it. */
export async function deleteAccount(form: FormData) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const typed = String(form.get("email") ?? "").trim().toLowerCase();
  if (!user.email || typed !== user.email.toLowerCase()) redirect("/account?error=confirm_account");
  // A Storytiva Cloud license stays with the buyer; only its link to this account goes away.
  await forgetLicense(user.id).catch(() => undefined);
  const { error } = await db.rpc("delete_my_account");
  if (error) redirect("/account?error=delete_account");
  await db.auth.signOut();
  redirect("/login?deleted=1");
}
