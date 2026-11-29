export const categories = {
  demand: "Demanda",
  competition: "Competencia",
  reader: "Necesidades del lector",
  opportunity: "Diferenciación y oportunidades",
} as const;
export const confidenceLevels = { low: "Baja", medium: "Media", high: "Alta" } as const;
export const evidenceKinds = { observation: "Observación", estimate: "Estimación", hypothesis: "Hipótesis" } as const;
export type Evidence = {
  id: string;
  topic: string;
  market: string;
  category: keyof typeof categories;
  source_name: string;
  source_url: string;
  observed_on: string;
  confidence: keyof typeof confidenceLevels;
  evidence_kind: keyof typeof evidenceKinds;
  finding: string;
};
export type Comparable = { title: string; author: string; year?: number; url: string };

export function sourceUrl(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}
