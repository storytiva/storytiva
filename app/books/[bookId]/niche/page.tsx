import { amazonPilotEnabled } from "@/lib/keepa-provider";
import { AmazonManualCapture } from "@/components/amazon-manual-capture";
import type { ManualObservation } from "@/lib/amazon-manual";
import { notFound, redirect } from "next/navigation";
import { BookJourney } from "@/components/book-journey";
import { createClient } from "@/lib/supabase/server";
import { NicheWorkspace } from "@/components/niche-workspace";
import type { Evidence } from "@/lib/niche-evidence";
import { saveEvidence, saveManualAmazon, searchAmazon, searchComparables } from "./actions";

export default async function NichePage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: book } = await supabase.from("books").select("id,title").eq("id", bookId).maybeSingle();
  if (!book) notFound();

  const [{ data, error }, { data: observations, error: historyError }] = await Promise.all([
    supabase.from("book_niche_evidence")
    .select("id,topic,market,category,source_name,source_url,observed_on,confidence,evidence_kind,finding")
    .eq("book_id", bookId).order("created_at", { ascending: false }),
    supabase.from("book_amazon_observations")
      .select("asin,title,topic,observed_on,category,category_key,rank,price_cents")
      .eq("book_id", bookId).order("observed_on", { ascending: false }).order("asin").order("category_key").limit(300),
  ]);

  return <>
    <BookJourney bookId={book.id} bookTitle={book.title} current="niche" />
    <main className="content-column outline-page">
      <p className="eyebrow">{book.title}</p>
      <h1>Nicho y mercado</h1>
      {error && <p className="ideas-error" role="alert">No se pudieron cargar los hallazgos guardados.</p>}
      <AmazonManualCapture observations={(observations ?? []) as ManualObservation[]}
        historyUnavailable={Boolean(historyError)} saveAction={saveManualAmazon.bind(null, book.id)} />
      <NicheWorkspace evidence={(data ?? []) as Evidence[]}
        catalogEnabled={Boolean(process.env.STORYTIVA_OPEN_LIBRARY_CONTACT?.trim())}
        amazonEnabled={amazonPilotEnabled(user.id)}
        amazonAction={searchAmazon.bind(null, book.id)}
        saveAction={saveEvidence.bind(null, book.id)}
        searchAction={searchComparables.bind(null, book.id)}
      />
    </main>
  </>;
}
