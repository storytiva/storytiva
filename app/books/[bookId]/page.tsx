import { summaryEnabled } from "@/lib/summary-config";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BookEditor } from "@/components/book-editor";
import { saveNextStep } from "./resume-actions";
import { signOut } from "../../logout/actions";

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ node?: string; memory?: string }>;
}) {
  const [{ bookId }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: book } = await supabase.from("books")
    .select("id,title,language,next_step")
    .eq("id", bookId)
    .single();
  if (!book) notFound();

  const [{ data: nodes }, { data: archivedNodes }, { data: savedPosition }, { data: chapterPositions }, { data: cards, error: memoryError }, { data: recentIdeas, error: ideasError }] = await Promise.all([
    supabase.from("book_nodes").select("id,title,kind,position,content,revision").eq("book_id", bookId).eq("kind", "chapter").is("archived_at", null).order("position"),
    supabase.from("book_nodes").select("id,title,kind,position").eq("book_id", bookId).eq("kind", "chapter").not("archived_at", "is", null).order("position"),
    supabase.from("book_positions").select("node_id,cursor_position,updated_at").eq("book_id", bookId).maybeSingle(),
    supabase.from("book_node_positions").select("node_id,cursor_position").eq("book_id", bookId),
    supabase.from("book_memory").select("id,node_id,kind,body,excerpt,start_pos,end_pos,revision,book_nodes!inner(book_id)").eq("book_nodes.book_id", bookId).order("created_at", { ascending: false }),
    supabase.from("book_ideas").select("id,body").eq("book_id", bookId).eq("status", "inbox").order("created_at", { ascending: false }).order("id").limit(3),
  ]);
  const chapters = nodes ?? [];
  const archivedChapters = archivedNodes ?? [];

  const savedChapter = chapters.find((chapter) => chapter.id === savedPosition?.node_id);
  const node = chapters.find((chapter) => chapter.id === query.node)
    ?? savedChapter
    ?? chapters[0];
  const positionMap = Object.fromEntries((chapterPositions ?? []).map((item) => [item.node_id, item.cursor_position]));
  const initialCursor = node
    ? positionMap[node.id] ?? (savedPosition && savedPosition.node_id === node.id ? savedPosition.cursor_position : 0)
    : 0;

  return <main className="workspace-shell">
    <header className="topbar">
      <div><Link className="wordmark" href="/books">Storytiva</Link><span className="breadcrumb"> / {book.title}</span></div>
      <div className="button-row">
        <Link className="secondary-button outline-link" href={`/books/${book.id}/outline`}>Esquema</Link>
        <Link className="secondary-button outline-link" href={`/books/${book.id}/writing-studio`}>Writing Studio</Link>
        <Link className="secondary-button outline-link" href={`/books/${book.id}/niche`}>Niche Hunter</Link>
        <Link className="secondary-button outline-link" href={`/books/${book.id}/formatter`}>Book Formatter</Link>
        <Link className="secondary-button outline-link" href={`/books/${book.id}/cover`}>Portada</Link>
        <Link className="secondary-button outline-link" href={`/books/${book.id}/trailer`}>Book Trailers</Link>
        <form action={signOut}><button className="secondary-button">Cerrar sesión</button></form>
      </div>
    </header>
    {node
      ? <BookEditor
          key={node.id}
          bookId={book.id}
          summaryAvailable={summaryEnabled(user.id)}
          cards={cards ?? []}
          memoryUnavailable={Boolean(memoryError)}
          initialMemory={query.memory}
          bookTitle={book.title}
          language={book.language}
          node={node}
          chapters={chapters.map(({ id, title, position }) => ({ id, title, position }))}
          archivedChapters={archivedChapters.map(({ id, title, position }) => ({ id, title, position }))}
          chapterPositions={positionMap}
          initialCursor={initialCursor}
          resumeContext={{
            nextStep: book.next_step,
            recentIdeas: recentIdeas ?? [],
            ideasUnavailable: Boolean(ideasError),
            lastPosition: savedChapter && savedPosition
              ? { title: savedChapter.title, updatedAt: savedPosition.updated_at }
              : null,
          }}
          saveNextStepAction={saveNextStep.bind(null, book.id)}
          isSavedChapter={node.id === savedChapter?.id}
        />
      : <p className="chapter-empty">Este libro aún no tiene capítulos.</p>}
  </main>;
}
