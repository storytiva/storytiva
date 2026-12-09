import "server-only";

import { aiAllowed, aiConnection, cloudFailure, completionText, type AiConnection } from "./settings";
import type { AiFailure, AiQuota, AiResult } from "./types";

export type { AiFailure, AiQuota, AiResult };

export const aiMessages: Record<AiFailure, string> = {
  off: "La IA no está habilitada para esta cuenta.",
  paused: "La IA está en pausa hasta el próximo mes porque se alcanzó el tope de gasto. Lo demás sigue funcionando.",
  quota: "Usaste todas las acciones de IA de este mes. Se renuevan el día 1.",
  pack: "Tu paquete de acciones se agotó. Puedes comprar otro o seguir con las acciones gratis del mes.",
  license: "No se pudo comprobar tu licencia. Inténtalo en unos minutos.",
  failed: "La IA no respondió. No se descontó la acción; puedes reintentar.",
};

type AiRequest = { system: string; input: string; maxTokens: number; json?: boolean };

const connectionFor = (userId: string) => aiAllowed(process.env, userId) ? aiConnection(process.env) : null;
const cloudHeaders = (connection: Extract<AiConnection, { kind: "cloud" }>) =>
  ({ Authorization: `Bearer ${connection.secret}`, "Content-Type": "application/json" });

/** True when this instance sells AI through Storytiva Cloud (plans and licenses apply). */
export function cloudPlans(userId: string) {
  return connectionFor(userId)?.kind === "cloud";
}

/** The author's plan and remaining actions this month. Null when AI is off or cannot be read. */
export async function aiQuota(userId: string): Promise<AiQuota | null> {
  const connection = connectionFor(userId);
  if (!connection) return null;
  if (connection.kind === "own") return { plan: "own", limit: null, remaining: null };
  try {
    const response = await fetch(`${connection.url}/v1/quota?user=${encodeURIComponent(userId)}`, {
      headers: cloudHeaders(connection), cache: "no-store", signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const quota = await response.json() as AiQuota & { enabled?: boolean };
    return quota.enabled === false ? null : { plan: quota.plan, limit: quota.limit, remaining: quota.remaining };
  } catch {
    return null;
  }
}

/** One AI action. Only the instructions and the input given here leave this server. */
export async function runAi(userId: string, request: AiRequest): Promise<AiResult> {
  const connection = connectionFor(userId);
  if (!connection) return { ok: false, error: "off" };
  try {
    if (connection.kind === "cloud") {
      const response = await fetch(`${connection.url}/v1/ai`, {
        method: "POST", headers: cloudHeaders(connection), signal: AbortSignal.timeout(75_000),
        body: JSON.stringify({ user: userId, ...request, json: Boolean(request.json) }),
      });
      if (!response.ok) return { ok: false, error: "failed" };
      const result = await response.json() as { ok?: boolean; text?: unknown; error?: unknown };
      return result.ok && typeof result.text === "string" && result.text.trim()
        ? { ok: true, text: result.text.trim() }
        : { ok: false, error: cloudFailure(result.error) };
    }
    const response = await fetch(`${connection.baseUrl}/chat/completions`, {
      method: "POST", signal: AbortSignal.timeout(75_000),
      headers: { Authorization: `Bearer ${connection.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: connection.model,
        messages: [{ role: "system", content: request.system }, { role: "user", content: request.input }],
        max_tokens: request.maxTokens,
        ...(request.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    if (!response.ok) return { ok: false, error: "failed" };
    const text = completionText(await response.json()).trim();
    return text ? { ok: true, text } : { ok: false, error: "failed" };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export type LicenseAnswer = { ok: true; kind: "pro" | "pack"; left?: number } | { ok: false; error: string };

/** Hands a license key the author pasted to Storytiva Cloud, which checks it with the seller. */
export async function activateLicense(userId: string, key: string): Promise<LicenseAnswer> {
  const connection = connectionFor(userId);
  if (connection?.kind !== "cloud") return { ok: false, error: "LICENSE_CHECK" };
  try {
    const response = await fetch(`${connection.url}/v1/license`, {
      method: "POST", headers: cloudHeaders(connection), signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ user: userId, key }),
    });
    return response.ok ? await response.json() as LicenseAnswer : { ok: false, error: "LICENSE_CHECK" };
  } catch {
    return { ok: false, error: "LICENSE_CHECK" };
  }
}

export async function forgetLicense(userId: string): Promise<boolean> {
  const connection = connectionFor(userId);
  if (connection?.kind !== "cloud") return false;
  try {
    const response = await fetch(`${connection.url}/v1/license?user=${encodeURIComponent(userId)}`, {
      method: "DELETE", headers: cloudHeaders(connection), signal: AbortSignal.timeout(15_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
