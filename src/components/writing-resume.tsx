"use client";

import { useActionState, useState } from "react";

export type ResumeContext = {
  nextStep: string;
  recentIdeas: { id: string; body: string }[];
  ideasUnavailable: boolean;
  lastPosition: { title: string; updatedAt: string } | null;
};

type Props = {
  context: ResumeContext;
  saveAction: (previous: string, data: FormData) => Promise<string>;
  onContinue: () => void;
  editorReady: boolean;
  isSavedChapter: boolean;
};

const dateFormat = new Intl.DateTimeFormat("es", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export function WritingResume({ context, saveAction, onContinue, editorReady, isSavedChapter }: Props) {
  const [message, submit, pending] = useActionState(saveAction, "");
  const [nextStep, setNextStep] = useState(context.nextStep);
  const { recentIdeas, lastPosition, ideasUnavailable } = context;

  return <details className="writing-resume">
    <summary>Retomar escritura</summary>
    <div className="writing-resume-body">
      {lastPosition && <p>
        Última posición guardada: <strong>{lastPosition.title}</strong>{" · "}
        <time dateTime={lastPosition.updatedAt}>{dateFormat.format(new Date(lastPosition.updatedAt))} UTC</time>
      </p>}
      <button type="button" className="secondary-button" onClick={onContinue} disabled={!editorReady}>
        {isSavedChapter ? "Continuar escribiendo" : "Escribir en este capítulo"}
      </button>
      <section aria-labelledby="resume-ideas">
        <h2 id="resume-ideas">Ideas recientes de la bandeja</h2>
        {ideasUnavailable ? <p>No se pudieron cargar las ideas.</p>
          : recentIdeas.length ? <ul>{recentIdeas.map((idea) => <li key={idea.id}>{idea.body}</li>)}</ul>
          : <p>Aún no hay ideas en la bandeja.</p>}
      </section>
      <form action={submit}>
        <label htmlFor="resume-next-step">Pendiente para la próxima sesión</label>
        <textarea
          id="resume-next-step"
          name="nextStep"
          rows={2}
          maxLength={1000}
          value={nextStep}
          disabled={pending}
          onChange={(event) => setNextStep(event.target.value)}
        />
        <button type="submit" className="secondary-button" disabled={pending}>
          {pending ? "Guardando…" : "Guardar pendiente"}
        </button>
        <span role="status">{message}</span>
      </form>
    </div>
  </details>;
}
