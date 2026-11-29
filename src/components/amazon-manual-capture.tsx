"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { amazonBookAsin, parseAmazonRanks, previousObservation, type ManualObservation } from "@/lib/amazon-manual";
import { formatUsd } from "@/lib/amazon-comparables";

type Props = {
  observations: ManualObservation[];
  historyUnavailable: boolean;
  saveAction: (form: FormData) => Promise<{ saved?: boolean; error?: string }>;
};

type RankRow = { id: number; category: string; rank: string };

export function AmazonManualCapture({ observations, historyUnavailable, saveAction }: Props) {
  const [topic, setTopic] = useState("");
  const [url, setUrl] = useState("");
  const [review, setReview] = useState(false);
  const [identity, setIdentity] = useState({ title: "", date: "" });
  const [ranks, setRanks] = useState<RankRow[]>([]);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [pending, startSave] = useTransition();
  const nextId = useRef(0);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const historyPanel = useRef<HTMLDetailsElement>(null);
  const urlInput = useRef<HTMLInputElement>(null);
  const pasteInput = useRef<HTMLTextAreaElement>(null);
  const asin = amazonBookAsin(url);

  useEffect(() => {
    if (review) reviewHeading.current?.focus();
  }, [review]);

  function openReview() {
    setIdentity((current) => {
      if (current.date) return current;
      const now = new Date();
      const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
      return { ...current, date: localDate };
    });
    setReview(true);
  }

  function addRank() {
    const id = nextId.current++;
    setRanks((current) => current.length < 8 ? [...current, { id, category: "", rank: "" }] : current);
    setMessage(undefined);
    openReview();
  }

  function revisit(entry: ManualObservation) {
    if ((url || review || pasteInput.current?.value) && !window.confirm("¿Reemplazar la captura que estás preparando?")) return;
    const nextUrl = "https://www.amazon.com/dp/" + entry.asin;
    setTopic(entry.topic);
    setUrl(nextUrl);
    setRanks([]);
    setIdentity({ title: entry.title, date: "" });
    setReview(false);
    setMessage({ text: "Pega el BSR que ves hoy y revisa los datos antes de guardar." });
    if (pasteInput.current) {
      pasteInput.current.value = "";
      pasteInput.current.focus();
    }
  }

  function extractRanks(form: HTMLFormElement) {
    const data = new FormData(form);
    const parsed = parseAmazonRanks(String(data.get("bsr") ?? ""));
    if (!parsed.length) {
      setMessage({ text: "No se detectaron puestos. Usa líneas como #1,250 in Books o añade la categoría y el puesto a mano.", error: true });
      return;
    }
    openReview();
    setRanks(parsed.map(({ category, rank }) => ({ id: nextId.current++, category, rank: String(rank) })));
    setMessage({ text: "Puestos detectados. Revisa las categorías y los valores antes de guardar." });
  }

  const searchUrl = "https://www.amazon.com/s?" + new URLSearchParams({ i: "stripbooks", k: topic.trim() });

  return <section className="outline-card amazon-manual" aria-labelledby="amazon-manual">
    <div className="niche-card-heading">
      <h2 id="amazon-manual">Capturar un libro de Amazon</h2>
      <button type="button" className="secondary-button" onClick={() => {
        if (historyPanel.current) {
          historyPanel.current.open = true;
          historyPanel.current.querySelector("summary")?.focus();
        }
      }}>Ver historial</button>
    </div>
    <form onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      data.delete("bsr");
      setMessage(undefined);
      startSave(async () => {
        try {
          const result = await saveAction(data);
          if (!result.saved) {
            setMessage({ text: result.error ?? "No se pudo guardar la observación.", error: true });
            return;
          }
          form.reset();
          setUrl("");
          setRanks([]);
          setReview(false);
          setIdentity({ title: "", date: "" });
          urlInput.current?.focus();
          setMessage({ text: "Observación guardada. El historial compara el mismo ASIN y categoría." });
        } catch {
          setMessage({ text: "No se pudo confirmar el guardado. Puedes reintentar con los mismos datos.", error: true });
        }
      });
    }}>
      <fieldset disabled={pending}>
        <h3>1. Busca un libro en tapa blanda</h3>
        <div className="niche-search-row">
          <label>Palabras clave
            <input name="topic" value={topic} onChange={(event) => setTopic(event.target.value)}
              required maxLength={120} placeholder="Ej. cat coloring book" />
          </label>
          <a className="niche-search-link" href={searchUrl} target="_blank" rel="noreferrer">Buscar en Amazon.com ↗</a>
        </div>
        <h3>2. Pega los datos de la ficha</h3>
        <label>Enlace de la ficha
          <input name="url" value={url} onChange={(event) => setUrl(event.target.value)}
            type="url" ref={urlInput} required maxLength={2000} placeholder="https://www.amazon.com/dp/…" />
        </label>
        {url && !asin && <small>Usa el enlace directo de Amazon.com al producto.</small>}
        <label>Puestos del libro (Best Sellers Rank)
          <textarea ref={pasteInput} name="bsr" rows={3} maxLength={4000} placeholder="#1,250 in Books" />
        </label>
        <div className="button-row">
          <button type="button" className="secondary-button" onClick={(event) => {
            if (event.currentTarget.form) extractRanks(event.currentTarget.form);
          }}>Revisar puestos</button>
          {!review && <button type="button" className="secondary-button" onClick={addRank}>Ingresar a mano</button>}
        </div>
      </fieldset>
      {review && <fieldset className="niche-review" disabled={pending}>
          <h3 ref={reviewHeading} tabIndex={-1}>3. Confirma y guarda</h3>
          {asin && <small>ASIN: {asin}</small>}
          <label>Título del libro
            <input name="title" required maxLength={300} value={identity.title}
              onChange={(event) => setIdentity({ ...identity, title: event.target.value })} />
          </label>
          <label className="niche-checkbox"><input type="checkbox" name="paperback" required /> La ficha corresponde a tapa blanda</label>
          <div className="niche-fields">
            <label>Fecha de consulta
              <input name="date" type="date" required value={identity.date}
                onChange={(event) => setIdentity({ ...identity, date: event.target.value })} />
            </label>
            <label>Precio en USD (opcional)<input name="price" inputMode="decimal" maxLength={12} placeholder="8.99" /></label>
          </div>
          {ranks.map((row) => <div key={row.id} className="niche-fields">
            <label>Categoría<input name="category" defaultValue={row.category} required maxLength={160} /></label>
            <label>Puesto<input name="rank" type="number" min={1} max={2_147_483_647}
              step={1} defaultValue={row.rank} required /></label>
            <button type="button" className="secondary-button"
              onClick={() => setRanks((current) => current.filter((entry) => entry.id !== row.id))}>Quitar categoría</button>
          </div>)}
          <button type="button" className="secondary-button" disabled={ranks.length >= 8} onClick={addRank}>Añadir categoría</button>
          <small>Si guardas el mismo ASIN, categoría y fecha, se actualiza la observación de ese día.</small>
          <button type="submit" disabled={!asin || !ranks.length}>{pending ? "Guardando…" : "Guardar observación"}</button>
        </fieldset>}
    </form>
    {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
    <details ref={historyPanel} className="niche-fold">
      <summary>Historial de Amazon ({observations.length})</summary>
      {observations.length === 300 && <p>Se muestran las 300 observaciones más recientes.</p>}
      {historyUnavailable ? <p role="alert">No se pudo cargar el historial.</p> : observations.length ? <ol className="outline-chapters">
        {observations.map((entry) => {
          const previous = previousObservation(entry, observations);
          const change = previous ? previous.rank - entry.rank : 0;
          return <li key={entry.asin + ":" + entry.category_key + ":" + entry.observed_on}>
            <a href={"https://www.amazon.com/dp/" + entry.asin} target="_blank" rel="noreferrer">{entry.title}</a>
            <div>{entry.asin} · {entry.topic} · {entry.category}</div>
            <div><time dateTime={entry.observed_on}>{entry.observed_on}</time> · BSR #{entry.rank}
              {entry.price_cents !== null && " · " + formatUsd.format(entry.price_cents / 100) + " USD"}</div>
            <button type="button" className="secondary-button" disabled={pending} onClick={() => revisit(entry)}>Volver a capturar</button>
            {previous && <small className="niche-rank-change">Anterior: #{previous.rank} ({previous.observed_on}) · {change === 0 ? "Sin cambio"
              : change > 0 ? "Mejoró " + change + " puestos" : "Bajó " + -change + " puestos"}</small>}
          </li>;
        })}
      </ol> : <p>Las capturas aparecerán aquí. El historial empieza con tu primera observación.</p>}
    </details>
  </section>;
}
