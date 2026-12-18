/**
 * Who may create an account. "invite" (the closed beta) only signs in people who already have
 * an account, created from Supabase's "Invite user"; "open" lets any email create one.
 * Supabase's own "Allow new users to sign up" switch must agree: turn it off for "invite",
 * or anyone holding the publishable key can still sign up through the Auth API.
 */
export type SignupMode = "open" | "invite";

export function signupMode(env: Record<string, string | undefined> = process.env): SignupMode {
  return env.STORYTIVA_SIGNUPS?.trim().toLowerCase() === "invite" ? "invite" : "open";
}

// Answers Supabase gives when an email has no account and new accounts are not allowed.
const NOT_INVITED = new Set(["otp_disabled", "signup_disabled", "user_not_found"]);

/** In a closed beta, an uninvited email gets the same answer as an invited one. */
export function isUninvitedAnswer(mode: SignupMode, code: string | undefined): boolean {
  return mode === "invite" && code !== undefined && NOT_INVITED.has(code);
}
