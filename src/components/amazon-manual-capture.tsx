"use client";

import { useRef, useState, useTransition } from "react";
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
  const [ranks, setRanks] = useState<RankRow[]>([]);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [pending, startSave] = useTransition();
  const nextId = useRef(0);

  function extractRanks(form: HTMLFormElement) {
    const data = new FormData(form);
    const parsed = parseAmazonRanks(String(data.get("bsr") ?? ""));
    if (!parsed.length) {
      setMessage({ text: "No se detectaron puestos. Usa líneas como #1,250 in Books o añade la categoría y el puesto a mano.", error: true });
      return;
    }
    setRanks(parsed.map(({ category, rank }) => ({ id: nextId.current++, category, rank: String(rank) })));
    setMessage({ text: "Puestos detectados. Revisa las categorías y los valores antes de guardar." });
  }

  const searchUrl = "https://www.amazon.com/s?" + new URLSearchParams({ i: "stripbooks", k: topic.trim() });
  const asin = amazonBookAsin(url);

  return <section className="outline-card amazon-manual" style={{ marginBottom: 16 }} aria-labelledby="amazon-manual">
    <h2 id="amazon-manual">Amazon.com · Captura asistida</h2>
    <p>Busca el tema en Amazon y abre una ficha en tapa blanda. Pega las líneas de Best Sellers Rank de los detalles del producto.</p>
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
          setMessage({ text: "Observación guardada. El historial compara el mismo ASIN y categoría." });
        } catch {
          setMessage({ text: "No se pudo confirmar el guardado. Puedes reintentar con los mismos datos.", error: true });
        }
      });
    }}>
      <fieldset disabled={pending}>
        <label>Tema o palabras clave
          <input name="topic" value={topic} onChange={(event) => setTopic(event.target.value)}
            required maxLength={120} placeholder="Ej. cat coloring book" />
        </label>
        <p><a href={searchUrl} target="_blank" rel="noreferrer">Abrir búsqueda en Amazon.com ↗</a></p>
        <label>Enlace de la ficha
          <input name="url" value={url} onChange={(event) => setUrl(event.target.value)}
            type="url" required maxLength={2000} placeholder="https://www.amazon.com/dp/…" />
        </label>
        {url && <small>{asin ? "ASIN: " + asin : "Usa el enlace directo de Amazon.com al producto."}</small>}
        <label>Título del libro<input name="title" required maxLength={300} /></label>
        <div className="niche-fields">
          <label>Fecha de observación<input name="date" type="date" required /></label>
          <label>Precio en USD (opcional)<input name="price" inputMode="decimal" maxLength={12} placeholder="8.99" /></label>
        </div>
        <label className="outline-selection" style={{ display: "flex", alignItems: "center" }}><input type="checkbox" name="paperback" required /> La ficha corresponde a tapa blanda</label>
        <label>Líneas de Best Sellers Rank
          <textarea name="bsr" rows={3} maxLength={4000} placeholder="#1,250 in Books" />
        </label>
        <div className="button-row">
          <button type="button" className="secondary-button" onClick={(event) => {
            if (event.currentTarget.form) extractRanks(event.currentTarget.form);
          }}>Extraer puestos</button>
          <button type="button" className="secondary-button" disabled={ranks.length >= 8}
            onClick={() => {
              const id = nextId.current++;
              setRanks((current) => [...current, { id, category: "", rank: "" }]);
            }}>Añadir categoría</button>
        </div>
        {ranks.map((row) => <div key={row.id} className="niche-fields">
          <label>Categoría<input name="category" defaultValue={row.category} required maxLength={160} /></label>
          <label>Puesto<input name="rank" type="number" min={1} max={2_147_483_647}
            step={1} defaultValue={row.rank} required /></label>
          <button type="button" className="secondary-button"
            onClick={() => setRanks((current) => current.filter((entry) => entry.id !== row.id))}>Quitar categoría</button>
        </div>)}
        <small>Si guardas el mismo ASIN, categoría y fecha, se actualiza la observación de ese día.</small>
        <button type="submit" disabled={!asin || !ranks.length}>{pending ? "Guardando…" : "Guardar observación"}</button>
      </fieldset>
    </form>
    {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
    <h3>Historial de capturas</h3>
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
          {previous && <small>Anterior: #{previous.rank} ({previous.observed_on}) · {change === 0 ? "Sin cambio"
            : change > 0 ? "Mejoró " + change + " puestos" : "Bajó " + -change + " puestos"}</small>}
        </li>;
      })}
    </ol> : <p>Las capturas aparecerán aquí. El historial empieza con tu primera observación.</p>}
  </section>;
}
