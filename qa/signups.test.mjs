import assert from "node:assert/strict";
import test from "node:test";
import { isUninvitedAnswer, signupMode } from "../src/lib/signups.ts";

test("sign-ups stay open unless the closed beta is switched on", () => {
  assert.equal(signupMode({}), "open");
  assert.equal(signupMode({ STORYTIVA_SIGNUPS: "open" }), "open");
  assert.equal(signupMode({ STORYTIVA_SIGNUPS: " Invite " }), "invite");
  assert.equal(signupMode({ STORYTIVA_SIGNUPS: "cerrado" }), "open");
});

test("in the closed beta, Supabase's no-account answers look like a sent link", () => {
  for (const code of ["otp_disabled", "signup_disabled", "user_not_found"]) assert.equal(isUninvitedAnswer("invite", code), true);
  assert.equal(isUninvitedAnswer("invite", "over_email_send_rate_limit"), false);
  assert.equal(isUninvitedAnswer("invite", undefined), false);
  assert.equal(isUninvitedAnswer("open", "otp_disabled"), false);
});
