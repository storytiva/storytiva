"use server";

import { redirect } from "next/navigation";
import { isUninvitedAnswer, signupMode } from "@/lib/signups";
import { createClient } from "@/lib/supabase/server";

export async function requestMagicLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email || !email.includes("@")) redirect("/login?error=invalid_email");

  const supabase = await createClient();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const emailRedirectTo = new URL("/auth/callback?next=/books", siteUrl).toString();
  const mode = signupMode();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo, shouldCreateUser: mode === "open" },
  });

  // An uninvited email sees the same page as an invited one, so the form never tells
  // a stranger which addresses have an account.
  if (error && !isUninvitedAnswer(mode, error.code)) redirect("/login?error=send_failed");
  redirect("/login?sent=1");
}
