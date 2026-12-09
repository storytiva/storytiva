import assert from "node:assert/strict";
import test from "node:test";
import { aiAllowed, aiConnection, cloudFailure, completionText } from "../src/lib/ai/settings.ts";

const cloud = { STORYTIVA_CLOUD_URL: "https://cloud.example/", STORYTIVA_CLOUD_SECRET: "s" };
const own = { STORYTIVA_AI_BASE_URL: "https://api.example/v1", STORYTIVA_AI_API_KEY: "k", STORYTIVA_AI_MODEL: "m" };

test("Storytiva Cloud wins when configured, then an own provider, else none", () => {
  assert.deepEqual(aiConnection({ ...cloud, ...own }), { kind: "cloud", url: "https://cloud.example", secret: "s" });
  assert.deepEqual(aiConnection(own), { kind: "own", baseUrl: "https://api.example/v1", apiKey: "k", model: "m" });
  assert.equal(aiConnection({}), null);
  assert.equal(aiConnection({ STORYTIVA_CLOUD_URL: "https://cloud.example" }), null);
  assert.equal(aiConnection({ ...own, STORYTIVA_AI_MODEL: "" }), null);
});

test("secrets never travel over plain HTTP, except to this machine", () => {
  assert.equal(aiConnection({ ...cloud, STORYTIVA_CLOUD_URL: "http://cloud.example" }), null);
  assert.equal(aiConnection({ ...cloud, STORYTIVA_CLOUD_URL: "http://127.0.0.1:3148" })?.kind, "cloud");
  assert.equal(aiConnection({ ...cloud, STORYTIVA_CLOUD_URL: "not a url" }), null);
});

test("AI is on for everyone, for one test account, or off", () => {
  assert.ok(aiAllowed({ ...cloud, STORYTIVA_AI: "on" }, "u2"));
  assert.ok(aiAllowed({ ...cloud, STORYTIVA_AI: "test", STORYTIVA_AI_TEST_USER_ID: "u1" }, "u1"));
  assert.ok(!aiAllowed({ ...cloud, STORYTIVA_AI: "test", STORYTIVA_AI_TEST_USER_ID: "u1" }, "u2"));
  assert.ok(!aiAllowed({ ...cloud, STORYTIVA_AI: "test" }, ""));
  assert.ok(!aiAllowed({ ...cloud }, "u1"));
  assert.ok(!aiAllowed({ STORYTIVA_AI: "on" }, "u1"));
});

test("cloud error codes map to what the editor says; unknown ones are failures", () => {
  assert.equal(cloudFailure("QUOTA"), "quota");
  assert.equal(cloudFailure("PACK_EMPTY"), "pack");
  assert.equal(cloudFailure("PAUSED"), "paused");
  assert.equal(cloudFailure("SOMETHING"), "failed");
  assert.equal(cloudFailure("toString"), "failed");
});

test("completion text comes from the first choice", () => {
  assert.equal(completionText({ choices: [{ message: { content: "hola" } }] }), "hola");
  assert.equal(completionText({}), "");
  assert.equal(completionText(null), "");
});
