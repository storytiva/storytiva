import { fakeUrl } from "./fixtures.mjs";

// Loaded only by Playwright's Next process, never by Storytiva in production.
// Capture the *server-side* request rather than mocking the browser's Server Action.
const networkFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.href === "https://api.openai.com/v1/responses") {
    return networkFetch(new Request(fakeUrl + "/v1/responses", new Request(input, init)));
  }
  if (url.origin !== fakeUrl) {
    throw new Error("External server fetch blocked during Storytiva browser tests: " + url.origin);
  }
  return networkFetch(input, init);
};
