"use client";

import { useState } from "react";
import { changeMemory } from "../../app/books/[bookId]/memory-actions";
import { memoryKinds, type MemoryCard, type MemoryOrigin } from "@/lib/project-memory";

type Props = { bookId: string; nodeId: string; cards: MemoryCard[]; unavailable: boolean;
  chapters: { id: string; title: string }[]; origin: MemoryOrigin | null;
  visit: (card: MemoryCard) => void; close: () => void };

export function ProjectMemory({ bookId, nodeId, cards, unavailable, chapters, origin, visit, close }: Props) {
  const [editing, setEditing] = useState<MemoryCard | null>(null);
  const [kind, setKind] = useState<string>(memoryKinds[0]);
  const [body, setBody] = useState(origin?.excerpt ?? "");
  const [creating, setCreating] = useState(Boolean(origin));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(card: MemoryCard | null, remove = false) {
    setBusy(true);
    try {
      const error = await changeMemory(bookId, card?.node_id ?? nodeId, card && { id: card.id, revision: card.revision },
        card ? null : origin, remove ? null : { kind, body });
      if (!error) { setEditing(null); setCreating(false); }
      setMessage(error || (remove ? "Ficha eliminada." : "Ficha guardada."));
    } catch { setMessage("No se pudo conectar. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  }
  return <aside className="outline-card" aria-label="Memoria del proyecto">
    <div className="button-row"><h2>Memoria del proyecto</h2><button type="button" className="secondary-button" disabled={busy} onClick={close}>Cerrar memoria</button></div>
    {unavailable && <p role="alert">No se pudieron cargar las fichas.</p>}
    {(creating || editing) ? <form onSubmit={e => { e.preventDefault(); void submit(editing); }}>
      <fieldset disabled={busy}><legend>{editing ? "Editar ficha" : "Guardar selección como ficha"}</legend>
        <blockquote>{(editing ?? origin)?.excerpt}</blockquote>
        <label>Categoría<select value={kind} onChange={e => setKind(e.target.value)}>{memoryKinds.map(k => <option key={k}>{k}</option>)}</select></label>
        <label>Contenido<textarea required maxLength={2000} value={body} onChange={e => setBody(e.target.value)} /></label>
        <div className="button-row"><button disabled={!body.trim()}>Guardar ficha</button><button type="button" className="secondary-button" onClick={() => { setCreating(false); setEditing(null); }}>Cancelar</button></div>
      </fieldset></form> : <>
      {!cards.length && !unavailable && <p>Selecciona texto en el capítulo y pulsa «Guardar en memoria» para crear tu primera ficha.</p>}
      {cards.map(card => {
        const chapter = chapters.find(c => c.id === card.node_id);
        return <article key={card.id}><h3>{card.kind} · {chapter?.title ?? "Capítulo archivado"}</h3>
          <p style={{ whiteSpace: "pre-wrap" }}>{card.body}</p><blockquote>{card.excerpt}</blockquote>
          <div className="button-row"><button disabled={!chapter || busy} onClick={() => visit(card)}>Ir al fragmento</button>
            <button className="secondary-button" disabled={busy} onClick={() => { setEditing(card); setBody(card.body); setKind(card.kind); setMessage(""); }}>Editar</button>
            <button className="secondary-button" disabled={busy} onClick={() => { if (window.confirm("¿Eliminar esta ficha de memoria?")) void submit(card, true); }}>Eliminar</button></div>
        </article>;
      })}
    </>}
    <p role="status">{message}</p>
  </aside>;
}
