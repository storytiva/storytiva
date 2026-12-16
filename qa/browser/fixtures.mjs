export const appUrl = "http://127.0.0.1:3147";
export const fakeUrl = "http://127.0.0.1:3148";
export const user = { id: "11111111-1111-4111-8111-111111111111", email: "pilot@example.test", aud: "authenticated", role: "authenticated" };
export const book = { id: "22222222-2222-4222-8222-222222222222", owner_id: user.id, title: "Libro ficticio", language: "es", next_step: "" };
export const chapterId = "33333333-3333-4333-8333-333333333333";
export const passage = "Este es el pasaje seleccionado.";
export const otherParagraph = "Otro párrafo que no se debe enviar.";
export const approvedNote = "Ficha aprobada: una decisión.";
export const unapprovedNote = "Ficha no aprobada: otra decisión.";
export const proposal = "Propuesta del proveedor simulado.";

// The code in the fictional email link that the local Auth fixture accepts.
export const magicLinkCode = "fictional-email-link-code";

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

// Synthetic session tokens. The local Auth fixture validates them; no real credentials.
export function sessionTokens() {
  const expires_at = Math.floor(Date.now() / 1000) + 3600;
  const access_token = [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({ sub: user.id, exp: expires_at, role: user.role }),
    Buffer.from("synthetic signature").toString("base64url"),
  ].join(".");
  return { access_token, refresh_token: "fictional", token_type: "bearer", expires_at, expires_in: 3600 };
}

export function sessionCookie() {
  return {
    name: "sb-127-auth-token",
    value: "base64-" + encode({ ...sessionTokens(), user }),
    url: appUrl,
  };
}
