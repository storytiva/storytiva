import { expect } from "@playwright/test";
import { appUrl, fakeUrl, sessionCookie } from "./fixtures.mjs";

// Each case starts from a clean local backend, signed in unless it tests signing in,
// and the browser may only reach the app itself.
export async function startClean({ context, request }, { signedIn = true, origins = [appUrl] } = {}) {
  expect((await request.post(fakeUrl + "/__reset")).ok()).toBe(true);
  if (signedIn) await context.addCookies([sessionCookie()]);
  await context.route("**/*", (route) => origins.includes(new URL(route.request().url()).origin)
    ? route.continue()
    : route.abort());
}

export async function backendState(request) {
  const response = await request.get(fakeUrl + "/__state");
  expect(response.ok()).toBe(true);
  return response.json();
}
