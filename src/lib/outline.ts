export type OutlineChapter = { title: string; summary: string };
export type OutlineVariant = { name: string; chapters: OutlineChapter[] };
export type OutlineBrief = {
  topic: string;
  audience: string;
  goals: string;
  count: number;
  language: "es" | "en";
};

export function validText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

export function readVariants(value: unknown, count: number): OutlineVariant[] | null {
  if (!value || typeof value !== "object" || !("variants" in value)) return null;
  const variants = value.variants;
  if (!Array.isArray(variants) || variants.length !== 2) return null;
  const result: OutlineVariant[] = [];
  for (const variant of variants) {
    if (!validText(variant?.name, 80) || !Array.isArray(variant.chapters) || variant.chapters.length !== count) return null;
    const chapters: OutlineChapter[] = [];
    for (const chapter of variant.chapters) {
      if (!validText(chapter?.title, 200) || !validText(chapter?.summary, 1000)) return null;
      chapters.push({ title: chapter.title.trim(), summary: chapter.summary.trim() });
    }
    result.push({ name: variant.name.trim(), chapters });
  }
  return result;
}

export function templateVariants(brief: OutlineBrief): OutlineVariant[] {
  const { topic, audience, goals, count, language } = brief;
  const es = language === "es";
  const frames = es
    ? [
      { name: "De los fundamentos a la práctica", middle: ["Conceptos esenciales", "Decisiones y obstáculos", "Ejemplos guiados", "Aplicación práctica", "Errores y alternativas", "Evaluar el progreso"] },
      { name: "De una pregunta a su respuesta", middle: ["Primera hipótesis", "Pistas y contexto", "Una perspectiva distinta", "El punto de giro", "Consecuencias", "Lo que cambia"] },
    ]
    : [
      { name: "From foundations to practice", middle: ["Essential concepts", "Decisions and obstacles", "Guided examples", "Practical application", "Mistakes and alternatives", "Evaluating progress"] },
      { name: "From a question to its answer", middle: ["An initial hypothesis", "Clues and context", "A different perspective", "The turning point", "Consequences", "What changes"] },
    ];

  return frames.map(({ name, middle }, index) => {
    const first = es ? ["El punto de partida", "La pregunta que abre el libro"] : ["The starting point", "The opening question"];
    const last = es ? ["Conclusiones y próximos pasos", "La respuesta y sus implicaciones"] : ["Conclusions and next steps", "The answer and its implications"];
    const titles = [first[index], ...middle.slice(0, count - 2), last[index]];
    const chapters = titles.map((title, position) => {
      const summary = es
        ? `${title}: desarrolla «${topic}» desde la perspectiva de ${audience}. ${position === 0 ? "Establece el punto de partida y la promesa" : position === count - 1 ? "Conecta lo aprendido con el objetivo final" : "Elige un ejemplo o escena y explica cómo hace avanzar el objetivo"}: ${goals}.`
        : `${title}: explore “${topic}” from the perspective of ${audience}. ${position === 0 ? "Establish the starting point and promise" : position === count - 1 ? "Connect the work to the final goal" : "Choose an example or scene and show how it advances the goal"}: ${goals}.`;
      return { title, summary };
    });
    return { name, chapters };
  });
}
