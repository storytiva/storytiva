import { notFound, redirect } from "next/navigation";
import { BookJourney } from "@/components/book-journey";
import { createClient } from "@/lib/supabase/server";
import { CoverDesigner } from "@/components/cover-designer";

export default async function BookCoverPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: book } = await supabase.from("books").select("id,title").eq("id", bookId)
    .eq("owner_id", user.id).maybeSingle();
  if (!book) notFound();

  return <>
    <BookJourney bookId={book.id} bookTitle={book.title} current="cover" />
    <main className="content-column outline-page cover-page">
      <p className="eyebrow">{book.title}</p>
      <h1>Portada</h1>
      <CoverDesigner bookTitle={book.title} />
    </main>
  </>;
}
