import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLE_FIRST_CHAPTER, sampleOutline, TOUR_STEPS } from "../src/lib/sample-book.ts";

test("the example outline fits what append_outline_chapters accepts", () => {
  const outline = sampleOutline();
  assert.ok(outline.length >= 1 && outline.length <= 8);
  assert.equal(new Set(outline.map((chapter) => chapter.id)).size, outline.length);
  for (const chapter of outline) {
    assert.match(chapter.id, /^[0-9a-f-]{36}$/);
    assert.ok(chapter.title.trim().length >= 1 && chapter.title.length <= 200);
    assert.ok(chapter.summary.trim().length >= 1 && chapter.summary.length <= 1000);
  }
});

test("the example chapter is an editor document and the tour follows the journey", () => {
  assert.equal(SAMPLE_FIRST_CHAPTER.type, "doc");
  assert.ok(SAMPLE_FIRST_CHAPTER.content.length > 1);
  assert.deepEqual(TOUR_STEPS.map((step) => step.id), ["intro", "niche", "outline", "writing", "format", "cover"]);
});
