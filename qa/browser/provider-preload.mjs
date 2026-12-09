import { fakeUrl } from "./fixtures.mjs";

// Loaded only by Playwright's Next process, never by Storytiva in production.
// Capture the *server-side* request rather than mocking the browser's Server Action.
const networkFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin === "https://api.cloudflare.com" && url.pathname.startsWith("/client/v4/accounts/story-test-account/ai/run/")) {
    return networkFetch(new Request(fakeUrl + "/ai/run" + url.pathname.split("/ai/run")[1], new Request(input, init)));
  }
  if (url.origin !== fakeUrl) {
    throw new Error("External server fetch blocked during Storytiva browser tests: " + url.origin);
  }
  return networkFetch(input, init);
};
