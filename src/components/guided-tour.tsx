"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TOUR_STEPS } from "@/lib/sample-book";

/** A short walk through the five journey steps, shown over the editor of the example book. */
export function GuidedTour({ bookId }: { bookId: string }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = TOUR_STEPS[index];
  const last = index === TOUR_STEPS.length - 1;

  useEffect(() => { heading.current?.focus(); }, [index]);

  const close = () => {
    setOpen(false);
    router.replace(`/books/${bookId}`, { scroll: false });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!open) return null;
  return <aside className="guided-tour" role="dialog" aria-modal="false" aria-labelledby="tour-title">
    <p className="guided-tour-count">Recorrido · {index + 1} de {TOUR_STEPS.length}</p>
    <h2 id="tour-title" ref={heading} tabIndex={-1}>{step.title}</h2>
    <p>{step.text}</p>
    {step.path && <Link className="guided-tour-visit" href={`/books/${bookId}${step.path}`}>Abrir este paso</Link>}
    <div className="guided-tour-actions">
      <button type="button" className="secondary-button" onClick={close}>{last ? "Cerrar" : "Saltar recorrido"}</button>
      <span>
        {index > 0 && <button type="button" className="secondary-button" onClick={() => setIndex(index - 1)}>Anterior</button>}
        {last
          ? <button type="button" onClick={close}>Empezar a escribir</button>
          : <button type="button" onClick={() => setIndex(index + 1)}>Siguiente</button>}
      </span>
    </div>
  </aside>;
}
