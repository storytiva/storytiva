import Link from "next/link";
import { redirect } from "next/navigation";
import { aiQuota, cloudPlans } from "@/lib/ai";
import { createClient } from "@/lib/supabase/server";
import { LicenseForm } from "@/components/license-form";
import { deleteAccount, deleteBook, removeLicense, saveLicense } from "./actions";

const planNames = { free: "Gratis", pro: "Storytiva Pro", pack: "Paquete de acciones", own: "Proveedor propio" } as const;

const notices: Record<string, { text: string; error?: boolean }> = {
  "deleted:book": { text: "Libro borrado, con sus capítulos, versiones e ideas." },
  "error:confirm_book": { text: "Marca la casilla para confirmar que quieres borrar ese libro.", error: true },
  "error:delete_book": { text: "No se pudo borrar el libro. Inténtalo de nuevo.", error: true },
  "error:confirm_account": { text: "Escribe tu correo exactamente como lo usas para entrar.", error: true },
  "error:delete_account": { text: "No se pudo borrar la cuenta. Inténtalo de nuevo.", error: true },
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ deleted?: string; error?: string }> }) {
  const params = await searchParams;
  const notice = notices[params.deleted ? "deleted:" + params.deleted : "error:" + params.error];
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const quota = await aiQuota(user.id);
  const { data: books } = await db.from("books").select("id,title").order("updated_at", { ascending: false });
  const plans = cloudPlans(user.id);
  // Checkout links live in configuration: prices are set in the store, never in this code.
  const buy = [
    { href: process.env.STORYTIVA_BUY_PRO_URL, label: "Comprar Storytiva Pro" },
    { href: process.env.STORYTIVA_BUY_PACK_URL, label: "Comprar un paquete de acciones" },
  ].filter((link): link is { href: string; label: string } => Boolean(link.href?.startsWith("https://")));

  return <main className="content-column outline-page">
    <Link href="/books">← Mis libros</Link>
    <p className="eyebrow">Tu cuenta</p>
    <h1>Plan, IA y datos</h1>
    <section className="outline-card account-plan" aria-labelledby="plan-heading">
      <h2 id="plan-heading">Tu plan</h2>
      {!quota ? <p>La IA no está disponible para esta cuenta. El editor, el formato y la exportación funcionan igual.</p> : <>
        <p><strong>{planNames[quota.plan]}</strong></p>
        {quota.plan === "own" && <p>Esta instalación usa su propio proveedor de IA; Storytiva no cuenta tus acciones.</p>}
        {quota.plan === "free" && <p>Te quedan {quota.remaining} de {quota.limit} acciones de IA gratis este mes.</p>}
        {quota.plan === "pro" && <p>Te quedan {quota.remaining} de {quota.limit} acciones este mes (uso justo).</p>}
        {quota.plan === "pack" && <p>Te quedan {quota.remaining} acciones en tu paquete. No vencen.</p>}
      </>}
      {buy.length > 0 && <div className="button-row">
        {buy.map((link) => <a key={link.href} className="secondary-button outline-link" href={link.href}>{link.label}</a>)}
      </div>}
    </section>
    {plans && <LicenseForm hasLicense={quota?.plan === "pro" || quota?.plan === "pack"}
      saveAction={saveLicense} removeAction={removeLicense} />}
    <section className="outline-card account-data" aria-labelledby="data-heading">
      <h2 id="data-heading">Tus datos</h2>
      {notice && <p className={notice.error ? "notice error" : "notice"} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      <p>Borrar no se puede deshacer. Si quieres conservar un libro, expórtalo antes en Word o Markdown desde el editor.</p>
      <h3>Borrar un libro</h3>
      {books?.length ? <ul>
        {books.map((book) => <li key={book.id}>
          <span>{book.title}</span>
          <form action={deleteBook} className="button-row">
            <input type="hidden" name="bookId" value={book.id} />
            <label><input type="checkbox" name="confirm" required /> Borrar «{book.title}» y todo su contenido</label>
            <button type="submit" className="danger-button">Borrar libro</button>
          </form>
        </li>)}
      </ul> : <p className="empty-state">No tienes libros.</p>}
      <h3>Borrar tu cuenta</h3>
      <form action={deleteAccount} className="danger-form">
        <label htmlFor="delete-email">Se borran tu cuenta y todos tus libros. Escribe tu correo para confirmar.</label>
        <input id="delete-email" name="email" type="email" autoComplete="off" required />
        <button type="submit" className="danger-button">Borrar mi cuenta</button>
      </form>
    </section>
  </main>;
}
