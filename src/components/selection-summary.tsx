"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { requestSummary } from "../../app/books/[bookId]/summary-action";
import type { MemoryCard } from "@/lib/project-memory";
import type { AiQuota } from "@/lib/ai/types";
import { AiCostNote } from "@/components/ai-cost-note";

type Props = { bookId: string; aiQuota: AiQuota; passage: string; cards: MemoryCard[]; close: () => void; insert: (text: string) => boolean };

export function SelectionSummary({ bookId, aiQuota, passage, cards, close, insert }: Props) {
  const [ids, setIds] = useState<string[]>([]);
  const [proposal, setProposal] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function generate() {
    setBusy(true); setMessage("");
    try {
      const result = await requestSummary(bookId, passage, cards.filter(card => ids.includes(card.id)).map(card => card.body));
      if (result.summary) { setProposal(result.summary); router.refresh(); }
      else setMessage(result.error ?? "No se pudo generar el resumen.");
    } catch { setMessage("No se pudo conectar. Revisa la conexión y vuelve a intentarlo."); }
    finally { setBusy(false); }
  }
  return <section className="outline-card" aria-label="Resumir selección">
    <h2>{proposal ? "Resumen propuesto" : "Revisar contexto"}</h2>
    {proposal ? <>
      <p style={{whiteSpace:"pre-wrap"}}>{proposal}</p>
      <div className="button-row"><button onClick={() => {
        if (insert(proposal)) close(); else setMessage("El pasaje cambió. Puedes copiar el resumen o volver a seleccionar el texto.");
      }}>Insertar después del pasaje</button>
      <button className="secondary-button" onClick={async () => {
        try { await navigator.clipboard.writeText(proposal); setMessage("Resumen copiado."); }
        catch { setMessage("Selecciona el resumen y cópialo manualmente."); }
      }}>Copiar</button><button className="secondary-button" onClick={close}>Descartar</button></div>
    </> : <fieldset disabled={busy}><legend>Pasaje seleccionado</legend>
      <blockquote style={{whiteSpace:"pre-wrap"}}>{passage}</blockquote>
      {cards.length > 0 && <details><summary>Fichas opcionales ({ids.length}/5)</summary>{cards.map(card =>
        <label key={card.id} className="niche-checkbox"><input type="checkbox" checked={ids.includes(card.id)}
          disabled={!ids.includes(card.id) && ids.length >= 5} onChange={e => setIds(e.target.checked ? [...ids, card.id] : ids.filter(id => id !== card.id))} />
          <span style={{whiteSpace:"pre-wrap"}}>{card.body}</span></label>)}</details>}
      <AiCostNote quota={aiQuota} sends="este pasaje y las fichas marcadas" />
      <div className="button-row"><button onClick={generate} disabled={aiQuota.remaining === 0}>{busy ? "Generando…" : "Generar resumen"}</button>
      <button className="secondary-button" onClick={close}>Cancelar</button></div>
    </fieldset>}
    <p role="status">{message}</p>
  </section>;
}
