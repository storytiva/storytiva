export type JourneyStepId = "niche" | "outline" | "writing" | "format" | "cover";

export type JourneyFacts = {
  nicheFindings: number;
  chapters: number;
};

export type JourneyStep = {
  id: JourneyStepId;
  label: string;
  href: string;
  summary: string;
  started: boolean;
};

const order: JourneyStepId[] = ["niche", "outline", "writing", "format", "cover"];

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function count(value: number) {
  return Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

// Each step reports only what the book's saved data can prove. Format and cover
// keep no saved state yet, so they never claim progress.
export function journeySteps(bookId: string, facts: JourneyFacts): JourneyStep[] {
  const base = `/books/${bookId}`;
  const nicheFindings = count(facts.nicheFindings);
  const chapters = count(facts.chapters);
  const steps: Record<JourneyStepId, JourneyStep> = {
    niche: {
      id: "niche",
      label: "Nicho",
      href: `${base}/niche`,
      summary: nicheFindings ? plural(nicheFindings, "hallazgo", "hallazgos") : "Sin hallazgos",
      started: nicheFindings > 0,
    },
    outline: {
      id: "outline",
      label: "Esquema",
      href: `${base}/outline`,
      summary: chapters ? plural(chapters, "capítulo", "capítulos") : "Sin capítulos",
      started: chapters > 0,
    },
    writing: {
      id: "writing",
      label: "Escritura",
      href: base,
      summary: chapters ? "Editor e importación" : "Escribe o importa un borrador",
      started: chapters > 0,
    },
    format: {
      id: "format",
      label: "Formato",
      href: `${base}/formatter`,
      summary: "EPUB y PDF para KDP",
      started: false,
    },
    cover: {
      id: "cover",
      label: "Portada",
      href: `${base}/cover`,
      summary: "Portada para Kindle",
      started: false,
    },
  };
  return order.map((id) => steps[id]);
}

// Suggests where to go next without blocking any step: the author can skip
// steps and come back. Research is optional, so a book with chapters moves on
// to writing even with no niche findings.
export function suggestedStep(facts: JourneyFacts): JourneyStepId {
  return count(facts.chapters) > 0 ? "writing" : "outline";
}
