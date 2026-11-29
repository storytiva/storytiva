import Link from "next/link";
import { notFound, redirect } from "next/navigation";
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

  return <main className="content-column outline-page cover-page">
    <Link href={`/books/${book.id}`}>← Volver al libro</Link>
    <p className="eyebrow">{book.title}</p>
    <h1>Cover Generator</h1>
    <CoverDesigner bookTitle={book.title} />
  </main>;
}
