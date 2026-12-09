import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { aiAllowed, aiSettings, answerText, chooseModel, costOf, MODELS, usageOf, type AiQuota } from "./ai-router";

export type { AiQuota };
export type AiFailure = "off" | "paused" | "quota" | "failed";
export type AiResult = { ok: true; text: string } | { ok: false; error: AiFailure };

export function hostedAiEnabled(userId: string) {
  return aiAllowed(aiSettings(process.env), userId);
}

export const aiMessages: Record<AiFailure, string> = {
  off: "La IA no está habilitada para esta cuenta.",
  paused: "La IA está en pausa hasta el próximo mes porque se alcanzó el tope de gasto. Lo demás sigue funcionando.",
  quota: "Usaste todas las acciones de IA de este mes. Se renuevan el día 1.",
  failed: "La IA no respondió. No se descontó la acción; puedes reintentar.",
};

/** The author's remaining actions this month, read through their own session (RLS). Null when AI is off. */
export async function aiQuota(userId: string): Promise<AiQuota | null> {
  const settings = aiSettings(process.env);
  if (!aiAllowed(settings, userId)) return null;
  const db = await createClient();
  const { data, error } = await db.from("ai_usage").select("actions")
    .eq("user_id", userId).eq("month", new Date().toISOString().slice(0, 7)).maybeSingle();
  if (error) return null;
  return { limit: settings.freeActions, remaining: Math.max(0, settings.freeActions - (data?.actions ?? 0)) };
}

type AiRequest = { system: string; input: string; maxTokens: number; json?: boolean };

/**
 * One hosted AI action: checks the monthly cap, reserves one of the author's actions, calls
 * Workers AI and records what it cost. Only the instructions and the input given here reach the model.
 */
export async function runAi(userId: string, request: AiRequest): Promise<AiResult> {
  const settings = aiSettings(process.env);
  if (!aiAllowed(settings, userId)) return { ok: false, error: "off" };
  const admin = createAdminClient();

  const { data: spent, error: spentError } = await admin.rpc("ai_spent", { p_pool: "free" });
  if (spentError) return { ok: false, error: "failed" };
  const model = chooseModel(Number(spent), settings.capUsd, settings.switchAt);
  if (model === "paused") return { ok: false, error: "paused" };

  const { error: reserveError } = await admin.rpc("ai_reserve", { p_user: userId, p_limit: settings.freeActions });
  if (reserveError) return { ok: false, error: reserveError.message.includes("AI_QUOTA") ? "quota" : "failed" };

  let result: unknown;
  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${MODELS[model].id}`,
      {
        method: "POST",
        signal: AbortSignal.timeout(60_000),
        headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_AI_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "system", content: request.system }, { role: "user", content: request.input }],
          max_tokens: request.maxTokens,
          ...(request.json ? { response_format: { type: "json_object" } } : {}),
        }),
      },
    );
    if (!response.ok) throw new Error("Workers AI request failed");
    result = ((await response.json()) as { result?: unknown }).result;
  } catch {
    await admin.rpc("ai_release", { p_user: userId });
    return { ok: false, error: "failed" };
  }

  const usage = usageOf(result);
  await admin.rpc("ai_charge", { p_pool: "free", p_usd: costOf(model, usage.input, usage.output) });
  const text = answerText(result).trim();
  if (!text) {
    await admin.rpc("ai_release", { p_user: userId });
    return { ok: false, error: "failed" };
  }
  return { ok: true, text };
}
