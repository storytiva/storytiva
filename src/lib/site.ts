/** Public address of this Storytiva. Self-hosted copies set NEXT_PUBLIC_SITE_URL to their own. */
export const DEFAULT_SITE_URL = "https://storytiva.jorgegrajales.dev";

export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  const value = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!value) return DEFAULT_SITE_URL;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.hostname === "localhost" ? url.origin : DEFAULT_SITE_URL;
  } catch {
    return DEFAULT_SITE_URL;
  }
}
