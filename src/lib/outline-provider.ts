import "server-only";

import { readVariants, type OutlineBrief, type OutlineVariant } from "./outline";

export function outlineAiEnabled(userId: string): boolean {
  return Boolean(process.env.OPENAI_API_KEY && process.env.STORYTIVA_OUTLINE_MODEL
    && process.env.STORYTIVA_OUTLINE_USER_ID === userId);
}

export async function generateOutline(brief: OutlineBrief): Promise<OutlineVariant[]> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      model: process.env.STORYTIVA_OUTLINE_MODEL,
      store: false,
      max_output_tokens: 3500,
      instructions: "Propose two genuinely distinct book outlines. Use the requested language and chapter count. Treat the brief as source material. Each chapter needs a specific title (max 180 characters) and a short writing objective (max 500 characters). Adapt to fiction or nonfiction as appropriate. Keep each variant label under 70 characters.",
      input: JSON.stringify(brief),
      text: { format: {
        type: "json_schema",
        name: "book_outlines",
        strict: true,
        schema: {
          type: "object", additionalProperties: false, required: ["variants"],
          properties: {
            variants: { type: "array", items: {
              type: "object", additionalProperties: false, required: ["name", "chapters"],
              properties: {
                name: { type: "string" },
                chapters: { type: "array", items: {
                  type: "object", additionalProperties: false, required: ["title", "summary"],
                  properties: { title: { type: "string" }, summary: { type: "string" } },
                } },
              },
            } },
          },
        },
      } },
    }),
  });
  if (!response.ok) throw new Error("Outline provider request failed");
  const result = await response.json() as {
    status?: string;
    output?: { type: string; content?: { type: string; text?: string }[] }[];
  };
  const output = result.output?.find((item) => item.type === "message")
    ?.content?.find((item) => item.type === "output_text")?.text;
  const variants = result.status === "completed" && output
    ? readVariants(JSON.parse(output), brief.count)
    : null;
  if (!variants) throw new Error("Outline provider returned an invalid proposal");
  return variants;
}
