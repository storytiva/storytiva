import test from "node:test";
import assert from "node:assert/strict";
import { summaryContext } from "../src/lib/summary-context.ts";

test("only approved strings enter provider input, including when no notes are chosen", () => {
  assert.deepEqual(summaryContext("Pasaje", []), { passage: "Pasaje", notes: [] });
  assert.deepEqual(summaryContext("Pasaje", ["Una decisión"]), { passage: "Pasaje", notes: ["Una decisión"] });
  assert.equal(summaryContext("Pasaje", [{ body: "nota", excerpt: "privado" }]), null);
  assert.equal(summaryContext(" ", []), null);
  assert.equal(summaryContext("x".repeat(8001), []), null);
  assert.equal(summaryContext("Texto", Array(6).fill("nota")), null);
});
