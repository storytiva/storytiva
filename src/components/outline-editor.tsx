"use client";

import { useState, useTransition } from "react";
import type { OutlineChapter, OutlineVariant } from "@/lib/outline";
import type { AiQuota } from "@/lib/ai/types";
import { AiCostNote } from "@/components/ai-cost-note";

type Entry = OutlineChapter & { id: string; selected: boolean };
type Draft = { name: string; chapters: Entry[] };
type Props = {
  aiQuota: AiQuota | null;
  proposeAction: (form: FormData) => Promise<{ variants?: OutlineVariant[]; source?: string; error?: string }>;
  applyAction: (chapters: Pick<Entry, "id" | "title" | "summary">[]) => Promise<{ error?: string; count?: number }>;
};

export function OutlineEditor({ aiQuota, proposeAction, applyAction }: Props) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [active, setActive] = useState(0);
  const [source, setSource] = useState("");
  const [applied, setApplied] = useState(false);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const chosen = drafts[active];
  const selected = chosen?.chapters.filter((chapter) => chapter.selected) ?? [];

  function clearFeedback() {
    setStatus("");
    setError("");
  }

  function editChapters(update: (chapters: Entry[]) => Entry[]) {
    setDrafts((current) => current.map((draft, index) =>
      index === active ? { ...draft, chapters: update(draft.chapters) } : draft
    ));
  }

  function changeChapter(id: string, fields: Partial<Entry>) {
    editChapters((chapters) => chapters.map((chapter) =>
      chapter.id === id ? { ...chapter, ...fields } : chapter
    ));
  }

  function move(index: number, direction: -1 | 1) {
    editChapters((chapters) => {
      const target = index + direction;
      if (target < 0 || target >= chapters.length) return chapters;
      const ordered = chapters.slice();
      [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
      return ordered;
    });
  }

  function propose(form: FormData) {
    clearFeedback();
    startTransition(async () => {
      try {
        const result = await proposeAction(form);
        if (!result.variants) {
          setError(result.error ?? "No se pudo generar el esquema.");
          return;
        }
        setDrafts(result.variants.map((variant) => ({
          name: variant.name,
          chapters: variant.chapters.map((entry) => ({ ...entry, id: crypto.randomUUID(), selected: true })),
        })));
        setActive(0);
        setApplied(false);
        setSource(result.source ?? "");
        setStatus("Hay dos variantes listas para revisar.");
      } catch {
        setError("No se pudo generar el esquema. Inténtalo de nuevo.");
      }
    });
  }

  function apply() {
    const chapterCount = selected.length;
    if (!chapterCount || !window.confirm(`¿Añadir ${chapterCount} capítulo(s) al final del manuscrito?`)) return;
    clearFeedback();
    startTransition(async () => {
      try {
        const result = await applyAction(selected.map(({ id, title, summary }) => ({ id, title, summary })));
        if (result.error) {
          setError(result.error);
          return;
        }
        setApplied(true);
        setStatus(result.count ? `Se añadieron ${result.count} capítulo(s) al libro.` : "Estos capítulos ya se habían incorporado.");
      } catch {
        setError("No se pudo confirmar la incorporación. Reintenta con la misma selección.");
      }
    });
  }

  return <>
    <form className="outline-card" onSubmit={(event) => {
      event.preventDefault();
      if (drafts.length && !applied && !window.confirm("Esto reemplazará las propuestas y sus ediciones. ¿Continuar?")) return;
      propose(new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter));
    }}>
      <fieldset disabled={pending}>
        <label>Tema<input name="topic" required maxLength={200} /></label>
        <label>Lector objetivo<input name="audience" required maxLength={150} /></label>
        <label>Objetivo del libro<textarea name="goals" required maxLength={350} rows={2} /></label>
        <label>Capítulos<input name="count" type="number" min={3} max={8} defaultValue={5} required /></label>
        <div className="button-row">
          <button name="mode" value="template" type="submit">Generar con plantillas</button>
          {aiQuota && <button name="mode" value="ai" type="submit" className="secondary-button" disabled={aiQuota.remaining === 0}>Generar con IA</button>}
        </div>
        {aiQuota && <AiCostNote quota={aiQuota} sends="este formulario" />}
      </fieldset>
    </form>
    <div className="outline-feedback" aria-live="polite">
      {pending ? "Procesando…" : status}
      {error && <p className="ideas-error" role="alert">{error}</p>}
    </div>
    {chosen && <section className="outline-card" aria-labelledby="outline-proposals">
      <h2 id="outline-proposals">Propuestas {source && `· ${source}`}</h2>
      <div className="button-row" role="group" aria-label="Variantes del esquema">
        {drafts.map((draft, index) => <button key={index} type="button" className="secondary-button"
          aria-pressed={active === index} disabled={pending} onClick={() => setActive(index)}>
          {index + 1}. {draft.name}
        </button>)}
      </div>
      <fieldset disabled={pending || applied}>
        <legend>Edita, reordena y marca los capítulos que quieres añadir</legend>
        <ol className="outline-chapters">
          {chosen.chapters.map((chapter, index) => <li key={chapter.id}>
            <label className="outline-selection">
              <input type="checkbox" checked={chapter.selected}
                onChange={(event) => changeChapter(chapter.id, { selected: event.target.checked })} />
              Incorporar capítulo {index + 1}
            </label>
            <label>Título<input value={chapter.title} maxLength={200}
              onChange={(event) => changeChapter(chapter.id, { title: event.target.value })} /></label>
            <label>Guía de escritura<textarea rows={3} value={chapter.summary} maxLength={1000}
              onChange={(event) => changeChapter(chapter.id, { summary: event.target.value })} /></label>
            <div className="button-row">
              <button type="button" className="secondary-button" disabled={index === 0}
                aria-label={`Subir capítulo ${index + 1}`} onClick={() => move(index, -1)}>↑ Subir</button>
              <button type="button" className="secondary-button" disabled={index === chosen.chapters.length - 1}
                aria-label={`Bajar capítulo ${index + 1}`} onClick={() => move(index, 1)}>↓ Bajar</button>
            </div>
          </li>)}
        </ol>
        <p>La guía quedará como texto editable dentro de cada capítulo nuevo.</p>
        <button type="button" onClick={apply} disabled={!selected.length || selected.some((chapter) =>
          !chapter.title.trim() || !chapter.summary.trim()
        )}>Añadir al manuscrito ({selected.length})</button>
      </fieldset>
    </section>}
  </>;
}
