// Connection points for AI. The open core never runs paid services itself: it either calls a
// hosted service (Storytiva Cloud, private) server to server, or an OpenAI-compatible provider
// chosen by whoever runs this instance (self-hosting, or an author's own key).

export type AiConnection =
  | { kind: "cloud"; url: string; secret: string }
  | { kind: "own"; baseUrl: string; apiKey: string; model: string };

type Env = Record<string, string | undefined>;

/** STORYTIVA_CLOUD_URL + STORYTIVA_CLOUD_SECRET, else STORYTIVA_AI_BASE_URL + _API_KEY + _MODEL, else none. */
export function aiConnection(env: Env): AiConnection | null {
  const https = (value: string | undefined) => {
    try {
      const url = new URL(value ?? "");
      return url.protocol === "https:" || url.hostname === "127.0.0.1" || url.hostname === "localhost" ? url.href.replace(/\/$/, "") : null;
    } catch { return null; }
  };
  const cloud = https(env.STORYTIVA_CLOUD_URL);
  if (cloud && env.STORYTIVA_CLOUD_SECRET) return { kind: "cloud", url: cloud, secret: env.STORYTIVA_CLOUD_SECRET };
  const own = https(env.STORYTIVA_AI_BASE_URL);
  if (own && env.STORYTIVA_AI_API_KEY && env.STORYTIVA_AI_MODEL) {
    return { kind: "own", baseUrl: own, apiKey: env.STORYTIVA_AI_API_KEY, model: env.STORYTIVA_AI_MODEL };
  }
  return null;
}

/** STORYTIVA_AI is "on" for every signed-in author, "test" for STORYTIVA_AI_TEST_USER_ID only; anything else is off. */
export function aiAllowed(env: Env, userId: string): boolean {
  if (!aiConnection(env) || !userId) return false;
  return env.STORYTIVA_AI === "on" || (env.STORYTIVA_AI === "test" && env.STORYTIVA_AI_TEST_USER_ID === userId);
}

/** The text of an OpenAI-compatible chat completion. */
export function completionText(out: unknown): string {
  const content = (out as { choices?: { message?: { content?: unknown } }[] } | null)?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : "";
}

const failures = { AI_OFF: "off", PAUSED: "paused", QUOTA: "quota", PACK_EMPTY: "pack", LICENSE_CHECK: "license" } as const;
/** Maps a Storytiva Cloud error code to what the editor tells the author. */
export function cloudFailure(code: unknown) {
  return typeof code === "string" && Object.hasOwn(failures, code) ? failures[code as keyof typeof failures] : "failed";
}
