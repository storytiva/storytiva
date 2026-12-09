import assert from "node:assert/strict";
import test from "node:test";
import { journeySteps, suggestedStep } from "../src/lib/book-journey.ts";

test("journey lists the five steps in order with book links", () => {
  const steps = journeySteps("b1", { nicheFindings: 0, chapters: 0 });
  assert.deepEqual(steps.map((step) => step.id), ["niche", "outline", "writing", "format", "cover"]);
  assert.deepEqual(steps.map((step) => step.href), [
    "/books/b1/niche", "/books/b1/outline", "/books/b1", "/books/b1/formatter", "/books/b1/cover",
  ]);
  assert.ok(steps.every((step) => !step.started));
});

test("steps report only progress the saved data proves", () => {
  const steps = Object.fromEntries(journeySteps("b1", { nicheFindings: 1, chapters: 3 }).map((step) => [step.id, step]));
  assert.equal(steps.niche.summary, "1 hallazgo");
  assert.equal(steps.outline.summary, "3 capítulos");
  assert.ok(steps.niche.started && steps.outline.started && steps.writing.started);
  assert.ok(!steps.format.started && !steps.cover.started);
});

test("invalid counts never show negative progress", () => {
  const [niche, outline] = journeySteps("b1", { nicheFindings: -2, chapters: Number.NaN });
  assert.equal(niche.summary, "Sin hallazgos");
  assert.equal(outline.summary, "Sin capítulos");
  assert.ok(!outline.started);
});

test("suggested step moves to writing once the book has chapters", () => {
  assert.equal(suggestedStep({ nicheFindings: 0, chapters: 0 }), "outline");
  assert.equal(suggestedStep({ nicheFindings: 4, chapters: 0 }), "outline");
  assert.equal(suggestedStep({ nicheFindings: 0, chapters: 2 }), "writing");
});
