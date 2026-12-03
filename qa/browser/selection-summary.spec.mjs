import { expect, test } from "@playwright/test";
import {
  appUrl, approvedNote, book, fakeUrl, otherParagraph, passage, proposal, sessionCookie, unapprovedNote,
} from "./fixtures.mjs";

async function state(request) {
  const response = await request.get(fakeUrl + "/__state");
  expect(response.ok()).toBe(true);
  return response.json();
}

async function openReview(page) {
  const editor = page.getByLabel("Manuscript editor");
  const firstParagraph = editor.getByText(passage, { exact: true });
  // Select the paragraph through the browser, independent of line wrapping.
  await editor.focus();
  await firstParagraph.evaluate((paragraph) => {
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await expect.poll(() => page.evaluate(() => window.getSelection().toString())).toBe(passage);
  await page.getByRole("button", { name: "Resumir selección", exact: true }).click();

  const review = page.getByRole("region", { name: "Resumir selección" });
  await expect(review.getByRole("heading", { name: "Revisar contexto" })).toBeVisible();
  await expect(review.locator("blockquote")).toHaveText(passage);
  return { editor, review };
}

test.beforeEach(async ({ context, page, request }) => {
  expect((await request.post(fakeUrl + "/__reset")).ok()).toBe(true);
  await context.addCookies([sessionCookie()]);
  // Prevent unexpected browser-originated data traffic too.
  await context.route("**/*", (route) => new URL(route.request().url()).origin === appUrl
    ? route.continue()
    : route.abort());
  await page.goto("/books/" + book.id);
  await expect(page.getByLabel("Manuscript editor")).toBeVisible();
});

test("only the selected passage and checked note reach the simulated provider", async ({ page, request }) => {
  const { editor, review } = await openReview(page);
  await review.getByText("Fichas opcionales (0/5)", { exact: true }).click();
  await review.getByRole("checkbox", { name: approvedNote, exact: true }).check();
  await expect(review.getByRole("checkbox", { name: unapprovedNote, exact: true })).not.toBeChecked();

  expect((await state(request)).providerRequests).toEqual([]);
  await review.getByRole("button", { name: "Generar resumen" }).click();
  await expect(review.getByText(proposal, { exact: true })).toBeVisible();
  const { providerRequests, manuscriptWrites } = await state(request);
  expect(providerRequests).toHaveLength(1);
  expect(providerRequests[0]).toMatchObject({ store: false });
  expect(JSON.parse(providerRequests[0].input)).toEqual({ passage, notes: [approvedNote] });
  expect(JSON.stringify(providerRequests[0])).not.toContain(unapprovedNote);
  expect(JSON.stringify(providerRequests[0])).not.toContain(otherParagraph);
  expect(manuscriptWrites).toEqual([]);
  await expect(editor.locator("p")).toHaveText([passage, otherParagraph]);
});

test("discarding a proposal leaves the manuscript unchanged", async ({ page, request }) => {
  const { editor, review } = await openReview(page);
  await review.getByRole("button", { name: "Generar resumen" }).click();
  await expect(review.getByText(proposal, { exact: true })).toBeVisible();
  await review.getByRole("button", { name: "Descartar", exact: true }).click();
  await expect(review).toBeHidden();
  await expect(editor.locator("p")).toHaveText([passage, otherParagraph]);

  const { providerRequests, manuscriptWrites } = await state(request);
  expect(providerRequests).toHaveLength(1);
  expect(JSON.parse(providerRequests[0].input)).toEqual({ passage, notes: [] });
  expect(manuscriptWrites).toEqual([]);
  await page.reload();
  await expect(editor.locator("p")).toHaveText([passage, otherParagraph]);
});

test("explicit insertion appends the suggestion once and saves it", async ({ page, request }) => {
  const { editor, review } = await openReview(page);
  await review.getByRole("button", { name: "Generar resumen" }).click();
  await expect(review.getByText(proposal, { exact: true })).toBeVisible();
  await expect(editor.locator("p")).toHaveText([passage, otherParagraph]);
  expect((await state(request)).manuscriptWrites).toEqual([]);

  await review.getByRole("button", { name: "Insertar después del pasaje" }).click();
  await expect(review).toBeHidden();
  const expected = [passage + " " + proposal, otherParagraph];
  await expect(editor.locator("p")).toHaveText(expected);
  await expect.poll(async () => (await state(request)).manuscriptWrites).toHaveLength(1);
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  await page.reload();
  await expect(editor.locator("p")).toHaveText(expected);
});
