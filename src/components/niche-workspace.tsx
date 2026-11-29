"use client";

import { formatUsd, type AmazonSearch } from "@/lib/amazon-comparables";
import { useActionState, useRef, useState, useTransition } from "react";
import { categories, confidenceLevels, evidenceKinds, sourceUrl, type Comparable, type Evidence } from "@/lib/niche-evidence";

type Search = { items?: Comparable[]; error?: string };
type Props = {
  evidence: Evidence[];
  catalogEnabled: boolean;
  amazonEnabled: boolean;
  amazonAction: (previous: AmazonSearch, form: FormData) => Promise<AmazonSearch>;
  saveAction: (form: FormData) => Promise<{ message: string; saved?: boolean }>;
  searchAction: (previous: Search, form: FormData) => Promise<Search>;
};

const initialDraft: Partial<Evidence> = {};

export function NicheWorkspace({ evidence, catalogEnabled, amazonEnabled, amazonAction, saveAction, searchAction }: Props) {
  const [amazon, dispatchAmazon, searchingAmazon] = useActionState(amazonAction, {});
  const [search, dispatchSearch, searching] = useActionState(searchAction, {});
  const [message, setMessage] = useState("");
  const [saving, startSave] = useTransition();
  const [draft, setDraft] = useState(initialDraft);
  const [formVersion, setFormVersion] = useState(0);
  const [filter, setFilter] = useState("");
  const evidencePanel = useRef<HTMLDetailsElement>(null);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const options = [...new Map(evidence.map((row) => [
    JSON.stringify([row.topic, row.market]), row.topic + " · " + row.market,
  ]))];
  const entries = filter ? evidence.filter((row) => JSON.stringify([row.topic, row.market]) === filter) : evidence;

  function openDraft(value: Partial<Evidence>) {
    setMessage("");
    setDraft(value);
    setFormVersion((version) => version + 1);
    if (evidencePanel.current) evidencePanel.current.open = true;
    formHeading.current?.focus();
  }

  return <div className="niche-workspace">
    <details ref={evidencePanel} className="outline-card niche-fold">
      <summary>Registrar un hallazgo de otra fuente</summary>
      <div className="niche-fold-body">
        <h2 ref={formHeading} tabIndex={-1}>{draft.id ? "Editar hallazgo" : "Registrar hallazgo"}</h2>
        <form key={formVersion} onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setMessage("");
          startSave(async () => {
            try {
              const result = await saveAction(form);
              if (result.saved && !draft.id) {
                setDraft(initialDraft);
                setFormVersion((version) => version + 1);
              }
              setMessage(result.message);
            } catch {
              setMessage("No se pudo confirmar el guardado.");
            }
          });
        }}>
          <fieldset disabled={saving}>
            <input type="hidden" name="id" value={draft.id ?? ""} />
            <h3>Qué encontraste</h3>
            <label>Hallazgo<textarea name="finding" defaultValue={draft.finding} required rows={3} maxLength={1200} /></label>
            <div className="niche-fields">
              <label>Tema<input name="topic" defaultValue={draft.topic} required maxLength={120} /></label>
              <label>Mercado<input name="market" defaultValue={draft.market} required maxLength={100} placeholder="Ej. Colombia · español" /></label>
              <label>Qué estás investigando<select name="category" defaultValue={draft.category ?? "demand"}>
                {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              <label>Tipo de evidencia<select name="evidence_kind" defaultValue={draft.evidence_kind ?? "observation"}>
                {Object.entries(evidenceKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
            </div>
            <h3>De dónde sale el dato</h3>
            <div className="niche-fields">
              <label>Nombre de la fuente<input name="source_name" defaultValue={draft.source_name} required maxLength={160} /></label>
              <label>URL de la fuente<input name="source_url" type="url" defaultValue={draft.source_url} required maxLength={1500} /></label>
              <label>Fecha observada<input name="observed_on" type="date" defaultValue={draft.observed_on} required /></label>
              <label>Confianza del autor<select name="confidence" defaultValue={draft.confidence ?? "low"}>
                {Object.entries(confidenceLevels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
            </div>
            <div className="button-row">
              <button>{saving ? "Guardando…" : "Guardar hallazgo"}</button>
              <button type="button" className="secondary-button" onClick={() => openDraft(initialDraft)}>Nuevo hallazgo</button>
            </div>
          </fieldset>
        </form>
        <p role="status">{message}</p>
      </div>
    </details>

    <details className="outline-card niche-fold">
      <summary>Hallazgos guardados ({evidence.length})</summary>
      <div className="niche-fold-body">
        {options.length ? <label>Tema y mercado<select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">Todos</option>
          {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label> : <p>Los hallazgos guardados aparecerán aquí.</p>}
        {Object.entries(categories).map(([key, label]) => {
          const group = entries.filter((item) => item.category === key);
          return group.length > 0 && <section key={key}>
            <h3>{label} ({group.length})</h3>
            <ul>{group.map((item) => {
              const url = sourceUrl(item.source_url);
              return <li key={item.id}>
                <strong>{item.topic} · {item.market}</strong>
                <p className="niche-finding">{item.finding}</p>
                <small>{evidenceKinds[item.evidence_kind]} · confianza {confidenceLevels[item.confidence].toLowerCase()} · {item.observed_on}
                  {" · "}{url ? <a href={url} target="_blank" rel="noreferrer">{item.source_name}</a> : item.source_name}</small>
                <button className="secondary-button" type="button" disabled={saving} onClick={() => openDraft(item)}>Editar</button>
              </li>;
            })}</ul>
          </section>;
        })}
      </div>
    </details>
    <details className="outline-card niche-fold">
      <summary>Consultar otras fuentes</summary>
      <div className="niche-workspace niche-fold-body">
        {amazonEnabled && <section className="outline-card" aria-labelledby="amazon-pilot">
          <h2 id="amazon-pilot">Amazon.com · Búsqueda con Keepa</h2>
          <p>Compara precios y posiciones BSR registradas por Keepa. Las posiciones pertenecen a la categoría indicada.</p>
          <form action={dispatchAmazon}>
            <fieldset disabled={searchingAmazon}>
              <label>Palabras clave de Amazon
                <input name="query" required minLength={2} maxLength={120} placeholder="Ej. cat coloring book" />
              </label>
              <button>{searchingAmazon ? "Buscando…" : "Buscar en Amazon.com"}</button>
            </fieldset>
          </form>
          <p><a href="https://www.amazon.com/s?i=stripbooks" target="_blank" rel="noreferrer">Consultar libros en Amazon.com ↗</a></p>
          {amazon.error && <p className="ideas-error" role="alert">{amazon.error}</p>}
          {amazon.items && (amazon.items.length ? <>
            <p role="status">{amazon.items.length} resultados en tapa blanda · {amazon.items.filter((book) => book.price).length} con precio · {amazon.items.filter((book) => book.rank).length} con BSR · {amazon.items.filter((book) => book.previousRank).length} con comparación histórica</p>
            <ul>
            {amazon.items.map((book) => {
              const lastDate = [book.rank?.at, book.price?.at].filter((date): date is string => Boolean(date)).sort().at(-1);
              const price = book.price ? formatUsd.format(book.price.value / 100) + " USD (" + book.price.at.slice(0, 10) + ")" : "Sin dato";
              const rank = book.rank ? "#" + String(book.rank.value) + " (" + book.rank.at.slice(0, 10) + ")" : "Sin dato";
              const past = book.previousRank ? "#" + String(book.previousRank.value) + " (" + book.previousRank.at.slice(0, 10) + ")" : "";
              const category = book.category ?? "Sin categoría informada";
              return <li key={book.asin}>
                <a href={book.url} target="_blank" rel="noreferrer">{book.title}</a>
                <div>ASIN {book.asin} · {category}</div>
                <div>Precio de oferta nueva: {price} · BSR: {rank}</div>
                {past && <div>BSR histórico de la misma categoría: {past}</div>}
                <button className="secondary-button" type="button" disabled={saving} onClick={() => openDraft({
                  topic: amazon.query,
                  market: "Amazon.com · EE. UU. · tapa blanda",
                  category: "competition",
                  source_name: "Keepa · Amazon.com",
                  source_url: "https://keepa.com/#!product/1-" + book.asin,
                  observed_on: lastDate?.slice(0, 10),
                  finding: book.title + " · ASIN " + book.asin + "\nAmazon: " + book.url + "\nCategoría: " + category
                    + "\nPrecio de oferta nueva: " + price + "\nBSR: " + rank + (past ? "\nBSR histórico: " + past : ""),
                  evidence_kind: "observation",
                })}>Registrar comparable de Amazon</button>
              </li>;
            })}
            </ul>
          </> : <p role="status">Keepa no identificó libros en tapa blanda entre los primeros resultados.</p>)}
        </section>}

        <section className="outline-card" aria-labelledby="niche-search">
          <h2 id="niche-search">Libros comparables</h2>
          <p>El catálogo ayuda a identificar títulos. La demanda se documenta con evidencia de mercado.</p>
          <p><a href="https://openlibrary.org/search" target="_blank" rel="noreferrer">Consultar el catálogo de Open Library ↗</a></p>
          {catalogEnabled && <form action={dispatchSearch}>
            <fieldset disabled={searching}>
              <label>Tema o palabras clave<input name="query" required minLength={2} maxLength={120} /></label>
              <button>{searching ? "Buscando…" : "Buscar comparables"}</button>
            </fieldset>
          </form>}
          {search.error && <p role="alert">{search.error}</p>}
          {search.items && (search.items.length ? <ul>
            {search.items.map((item) => <li key={item.url}>
              <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
              {item.author && " · " + item.author}{item.year && " · " + item.year}
              <button className="secondary-button" type="button" disabled={saving} onClick={() => openDraft({
                category: "competition", source_name: "Open Library", source_url: item.url,
                finding: item.title + (item.author ? " · " + item.author : "") + (item.year ? " · " + item.year : ""),
                evidence_kind: "observation",
              })}>Registrar comparable</button>
            </li>)}
          </ul> : <p role="status">No se encontraron títulos para la consulta.</p>)}
        </section>

      </div>
    </details>
  </div>;
}
