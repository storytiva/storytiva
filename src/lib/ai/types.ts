/** Who pays for hosted AI actions: the Storytiva Cloud plans, or the author's own provider. */
export type AiPlan = "free" | "pro" | "pack" | "own";
/** What the author can still do this month. `remaining: null` means no limit is counted (own provider). */
export type AiQuota = { plan: AiPlan; limit: number | null; remaining: number | null };
export type AiFailure = "off" | "paused" | "quota" | "pack" | "license" | "failed";
export type AiResult = { ok: true; text: string } | { ok: false; error: AiFailure };
