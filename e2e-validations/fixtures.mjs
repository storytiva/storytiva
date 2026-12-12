import { expect, test as base } from "@playwright/test";
import { appUrl, book, fakeUrl, sessionCookie } from "../qa/browser/fixtures.mjs";

export const test = base;
export { expect };

export async function isolate(context, signedIn = false) {
  await context.route("**/*", (route) => new URL(route.request().url()).origin === appUrl
    ? route.continue() : route.abort());
  if (signedIn) await context.addCookies([sessionCookie()]);
}

export async function reset(request) {
  expect((await request.post(fakeUrl + "/__reset")).ok()).toBe(true);
}

export async function cloudState(request) {
  const response = await request.get(fakeUrl + "/__state");
  expect(response.ok()).toBe(true);
  return response.json();
}

export async function editorAt(page) {
  await page.goto("/books/" + book.id);
  const editor = page.getByLabel("Manuscript editor");
  await expect(editor.locator("p")).toHaveCount(2);
  return editor;
}

export async function append(editor, text) {
  await editor.focus();
  await editor.locator("p").last().evaluate((paragraph) => {
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  const keyboard = editor.page().keyboard;
  await keyboard.press("Enter");
  await keyboard.insertText(text);
  await expect(editor.locator("p").last()).toHaveText(text);
}
