import assert from "node:assert/strict";
import test from "node:test";
import { aiAllowed, aiSettings, answerText, chooseModel, costOf, usageOf } from "../src/lib/ai-router.ts";

const secrets = { CLOUDFLARE_ACCOUNT_ID: "a", CLOUDFLARE_AI_TOKEN: "t", SUPABASE_SECRET_KEY: "s" };

test("router uses the main model, then the cheaper one, then pauses at the cap", () => {
  assert.equal(chooseModel(0, 10, 0.8), "main");
  assert.equal(chooseModel(7.99, 10, 0.8), "main");
  assert.equal(chooseModel(8, 10, 0.8), "saver");
  assert.equal(chooseModel(10, 10, 0.8), "paused");
  assert.equal(chooseModel(0, 0, 0.8), "paused");
  assert.equal(chooseModel(Number.NaN, 10, 0.8), "paused");
});

test("cost uses Workers AI prices per million tokens", () => {
  assert.equal(costOf("main", 1_000_000, 1_000_000), 1.1);
  assert.equal(costOf("saver", 2_000_000, 0), 0.4);
  assert.equal(costOf("main", -5, -5), 0);
});

test("missing usage counts as a generous average", () => {
  assert.deepEqual(usageOf({ usage: { prompt_tokens: 120, completion_tokens: 30 } }), { input: 120, output: 30 });
  assert.deepEqual(usageOf({ usage: { input_tokens: 9, output_tokens: 3 } }), { input: 9, output: 3 });
  assert.deepEqual(usageOf({}), { input: 4000, output: 1500 });
});

test("answer text is read from the shapes Workers AI returns", () => {
  assert.equal(answerText({ choices: [{ message: { content: "a" } }] }), "a");
  assert.equal(answerText({ response: "b" }), "b");
  assert.equal(answerText({ response: { variants: [] } }), '{"variants":[]}');
  assert.equal(answerText({ output: [{ type: "reasoning" }, { type: "message", content: [{ text: "c" }, { text: "d" }] }] }), "cd");
  assert.equal(answerText(null), "");
});

test("hosted AI stays off without secrets or an explicit mode", () => {
  assert.equal(aiSettings({ STORYTIVA_AI: "on" }).mode, "off");
  assert.equal(aiSettings(secrets).mode, "off");
  assert.equal(aiSettings({ ...secrets, STORYTIVA_AI: "yes" }).mode, "off");
});

test("test mode allows only the test account; on allows everyone", () => {
  const testing = aiSettings({ ...secrets, STORYTIVA_AI: "test", STORYTIVA_AI_TEST_USER_ID: "u1" });
  assert.ok(aiAllowed(testing, "u1"));
  assert.ok(!aiAllowed(testing, "u2"));
  assert.ok(!aiAllowed(aiSettings({ ...secrets, STORYTIVA_AI: "test" }), ""));
  assert.ok(aiAllowed(aiSettings({ ...secrets, STORYTIVA_AI: "on" }), "u2"));
});

test("settings fall back to safe defaults", () => {
  const settings = aiSettings({ ...secrets, STORYTIVA_AI: "on", STORYTIVA_AI_BUDGET_USD: "-3", STORYTIVA_AI_SWITCH_AT: "2", STORYTIVA_AI_FREE_ACTIONS: "abc" });
  assert.deepEqual([settings.capUsd, settings.switchAt, settings.freeActions], [10, 0.8, 20]);
  const custom = aiSettings({ ...secrets, STORYTIVA_AI: "on", STORYTIVA_AI_BUDGET_USD: "25", STORYTIVA_AI_SWITCH_AT: "0.5", STORYTIVA_AI_FREE_ACTIONS: "50" });
  assert.deepEqual([custom.capUsd, custom.switchAt, custom.freeActions], [25, 0.5, 50]);
});
