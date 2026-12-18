import Link from "next/link";
import { redirect } from "next/navigation";
import { createBook, createSampleBook } from "./actions";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../logout/actions";

export default async function BooksPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: books } = await supabase.from("books").select("id,title,language,updated_at").order("updated_at", { ascending: false });
  return <main className="workspace-shell"><header className="topbar"><Link className="wordmark" href="/">Storytiva</Link><div className="button-row"><Link className="secondary-button outline-link" href="/account">Tu cuenta</Link><form action={signOut}><button className="secondary-button">Cerrar sesión</button></form></div></header><section className="content-column"><p className="eyebrow">Tu biblioteca · Your library</p><h1>Tus libros</h1><form action={createBook} className="create-form"><label htmlFor="title">Nuevo libro</label><div className="form-row"><input id="title" name="title" placeholder="Título del libro" maxLength={200}/><select name="language" aria-label="Idioma"><option value="es">Español</option><option value="en">English</option></select><button type="submit">Crear libro</button></div></form><div className="book-list">{(books ?? []).map((book) => <Link className="book-card" key={book.id} href={`/books/${book.id}`}><strong>{book.title}</strong><span>{book.language === "es" ? "Español" : "English"} · {new Date(book.updated_at).toLocaleDateString()}</span></Link>)}{!books?.length && <p className="empty-state">Tu próximo libro puede empezar con una sola página.</p>}</div>{!books?.length
  ? <section className="sample-card" aria-labelledby="sample-heading"><h2 id="sample-heading">¿Primera vez en Storytiva?</h2><p>Abre un libro de ejemplo con un capítulo y un esquema, y recorre los cinco pasos antes de empezar el tuyo.</p><form action={createSampleBook}><button type="submit">Probar con un libro de ejemplo</button></form></section>
  : <form action={createSampleBook} className="sample-link"><button type="submit" className="link-button">Ver el recorrido con un libro de ejemplo</button></form>}</section></main>;
}
