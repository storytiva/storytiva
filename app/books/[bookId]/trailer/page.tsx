import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TrailerStudio } from "@/components/trailer-studio";

export default async function BookTrailerPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: book } = await supabase.from("books").select("id,title").eq("id", bookId)
    .eq("owner_id", user.id).maybeSingle();
  if (!book) notFound();

  return <main className="content-column outline-page cover-page">
    <Link href={`/books/${book.id}`}>← Volver al libro</Link>
    <p className="eyebrow">{book.title}</p>
    <h1>Book Trailers</h1>
    <TrailerStudio bookTitle={book.title} />
  </main>;
}
