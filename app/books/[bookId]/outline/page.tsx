import { notFound, redirect } from "next/navigation";
import { BookJourney } from "@/components/book-journey";
import { createClient } from "@/lib/supabase/server";
import { outlineAiEnabled } from "@/lib/outline-provider";
import { OutlineEditor } from "@/components/outline-editor";
import { applyOutline, proposeOutline } from "./actions";

export default async function OutlinePage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: book } = await supabase.from("books").select("id,title")
    .eq("id", bookId).eq("owner_id", user.id).maybeSingle();
  if (!book) notFound();

  return <>
    <BookJourney bookId={book.id} bookTitle={book.title} current="outline" />
    <main className="content-column outline-page">
      <p className="eyebrow">{book.title}</p>
      <h1>Esquema del libro</h1>
      <OutlineEditor
        aiEnabled={outlineAiEnabled(user.id)}
        proposeAction={proposeOutline.bind(null, book.id)}
        applyAction={applyOutline.bind(null, book.id)}
      />
    </main>
  </>;
}
