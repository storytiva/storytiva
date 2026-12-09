import Link from "next/link";
import { journeySteps, suggestedStep, type JourneyStepId } from "@/lib/book-journey";
import { loadJourneyFacts } from "@/lib/load-journey-facts";

export async function BookJourney({ bookId, bookTitle, current }: {
  bookId: string;
  bookTitle: string;
  current: JourneyStepId;
}) {
  const facts = await loadJourneyFacts(bookId);
  const steps = journeySteps(bookId, facts ?? { nicheFindings: 0, chapters: 0 });
  const next = facts ? suggestedStep(facts) : null;

  return <nav className="book-journey" aria-label={`Pasos de ${bookTitle}`}>
    <Link className="book-journey-back" href="/books">Mis libros</Link>
    <ol>
      {steps.map((step, index) => {
        const isCurrent = step.id === current;
        const isNext = !isCurrent && step.id === next;
        return <li key={step.id} className={step.started ? "journey-started" : undefined}>
          <Link href={step.href} aria-current={isCurrent ? "step" : undefined}>
            <span className="journey-number" aria-hidden="true">{index + 1}</span>
            <span className="journey-text">
              <span className="journey-label">{step.label}{isNext && <em className="journey-next">Siguiente</em>}</span>
              <small>{facts ? step.summary : "Estado no disponible"}</small>
            </span>
          </Link>
        </li>;
      })}
    </ol>
  </nav>;
}
