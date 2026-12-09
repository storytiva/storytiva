import { notFound, redirect } from "next/navigation";
import { BookJourney } from "@/components/book-journey";
import { createClient } from "@/lib/supabase/server";
import { ImportManuscript } from "@/components/import-manuscript";

export default async function WritingStudio({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: book } = await supabase.from("books").select("id,title")
    .eq("id", bookId).eq("owner_id", user.id).maybeSingle();
  if (!book) notFound();
  const { data: imports, error } = await supabase.from("book_imports").select("id,name")
    .eq("book_id", bookId).order("created_at", { ascending: false });

  return <>
    <BookJourney bookId={book.id} bookTitle={book.title} current="writing" />
    <main className="content-column outline-page">
      <p className="eyebrow">{book.title}</p>
      <h1>Importar un borrador</h1>
      <ImportManuscript bookId={book.id} />
      <section className="outline-card import-sources" aria-labelledby="import-sources">
        <h2 id="import-sources">Archivos originales</h2>
        {error ? <p>No se pudieron consultar los originales guardados.</p> : imports?.length ? <ul>
          {imports.map((item) => <li key={item.id}>
            <a href={`/api/books/${book.id}/imports/${item.id}`} download={item.name}>{item.name}</a>
          </li>)}
        </ul> : <p>Aquí aparecerán los archivos de las importaciones confirmadas.</p>}
      </section>
    </main>
  </>;
}
