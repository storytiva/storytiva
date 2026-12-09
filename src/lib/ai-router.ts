// Hosted AI on Cloudflare Workers AI with a monthly spending cap, as in Hilvana
// (docs/cobro.md there). Workers AI has no hard cap of its own, so this router is
// the protection: when the budget cannot be read, no model is called.

/** Models the router can pick, with Workers AI prices in USD per million tokens (input, output). */
export const MODELS = {
  main: { id: "@cf/openai/gpt-oss-120b", price: [0.35, 0.75] },
  saver: { id: "@cf/openai/gpt-oss-20b", price: [0.2, 0.3] },
} as const;
export type ModelKey = keyof typeof MODELS;

/** The main model below `switchAt` of the cap, the cheaper one up to the cap, then paused until next month. */
export function chooseModel(spent: number, cap: number, switchAt: number): ModelKey | "paused" {
  if (!(cap > 0) || !Number.isFinite(spent) || spent >= cap) return "paused";
  return spent < cap * switchAt ? "main" : "saver";
}

/** Cost of one call. Free daily Neurons are not subtracted: the counter errs on the safe side. */
export function costOf(model: ModelKey, inputTokens: number, outputTokens: number): number {
  const [input, output] = MODELS[model].price;
  return (Math.max(0, inputTokens) * input + Math.max(0, outputTokens) * output) / 1e6;
}

/** Tokens used, from whichever usage fields the answer carries. Missing usage counts as a generous average. */
export function usageOf(out: unknown): { input: number; output: number } {
  const usage = (out as { usage?: Record<string, unknown> } | undefined)?.usage ?? {};
  const input = Number(usage.prompt_tokens ?? usage.input_tokens);
  const output = Number(usage.completion_tokens ?? usage.output_tokens);
  return { input: Number.isFinite(input) ? input : 4_000, output: Number.isFinite(output) ? output : 1_500 };
}

/** The text of a Workers AI answer. The output shape for gpt-oss varies by endpoint, so several are read. */
export function answerText(out: unknown): string {
  if (typeof out === "string") return out;
  if (!out || typeof out !== "object") return "";
  const o = out as Record<string, unknown> & {
    choices?: { message?: { content?: unknown } }[];
    output?: { type?: string; content?: { text?: unknown }[] }[];
  };
  const fromChoices = o.choices?.[0]?.message?.content;
  if (typeof fromChoices === "string") return fromChoices;
  if (typeof o.response === "string") return o.response;
  if (o.response && typeof o.response === "object") return JSON.stringify(o.response);
  if (typeof o.output_text === "string") return o.output_text;
  if (Array.isArray(o.output)) {
    return o.output.flatMap((item) => item?.type === "message" && Array.isArray(item.content) ? item.content : [])
      .map((part) => typeof part?.text === "string" ? part.text : "").join("");
  }
  return "";
}

export type AiQuota = { limit: number; remaining: number };

export type AiSettings = {
  mode: "on" | "test" | "off";
  testUserId: string;
  capUsd: number;
  switchAt: number;
  freeActions: number;
};

function positive(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return value && Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * STORYTIVA_AI is "on" for every signed-in author, "test" for STORYTIVA_AI_TEST_USER_ID only,
 * and anything else keeps hosted AI off. Without the Cloudflare and Supabase secrets it is off too.
 */
export function aiSettings(env: Record<string, string | undefined>): AiSettings {
  const configured = Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_AI_TOKEN && env.SUPABASE_SECRET_KEY);
  const mode = !configured ? "off" : env.STORYTIVA_AI === "on" ? "on" : env.STORYTIVA_AI === "test" ? "test" : "off";
  const switchAt = Number(env.STORYTIVA_AI_SWITCH_AT);
  return {
    mode,
    testUserId: env.STORYTIVA_AI_TEST_USER_ID ?? "",
    capUsd: positive(env.STORYTIVA_AI_BUDGET_USD, 10),
    switchAt: Number.isFinite(switchAt) && switchAt > 0 && switchAt <= 1 ? switchAt : 0.8,
    freeActions: Math.trunc(positive(env.STORYTIVA_AI_FREE_ACTIONS, 20)),
  };
}

export function aiAllowed(settings: AiSettings, userId: string): boolean {
  return settings.mode === "on" || (settings.mode === "test" && Boolean(userId) && settings.testUserId === userId);
}
