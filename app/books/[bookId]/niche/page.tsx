import { amazonPilotEnabled } from "@/lib/keepa-provider";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { NicheWorkspace } from "@/components/niche-workspace";
import type { Evidence } from "@/lib/niche-evidence";
import { saveEvidence, searchAmazon, searchComparables } from "./actions";

export default async function NichePage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: book } = await supabase.from("books").select("id,title").eq("id", bookId).maybeSingle();
  if (!book) notFound();

  const { data, error } = await supabase.from("book_niche_evidence")
    .select("id,topic,market,category,source_name,source_url,observed_on,confidence,evidence_kind,finding")
    .eq("book_id", bookId).order("created_at", { ascending: false });

  return <main className="content-column outline-page">
    <Link href={`/books/${book.id}`}>← Volver al libro</Link>
    <p className="eyebrow">{book.title}</p>
    <h1>Niche Hunter</h1>
    {error && <p className="ideas-error" role="alert">No se pudieron cargar los hallazgos guardados.</p>}
    <NicheWorkspace evidence={(data ?? []) as Evidence[]}
      catalogEnabled={Boolean(process.env.STORYTIVA_OPEN_LIBRARY_CONTACT?.trim())}
      amazonEnabled={amazonPilotEnabled(user.id)}
      amazonAction={searchAmazon.bind(null, book.id)}
      saveAction={saveEvidence.bind(null, book.id)}
      searchAction={searchComparables.bind(null, book.id)}
    />
  </main>;
}
