import { expect, test } from "@playwright/test";
import { appUrl, book, magicLinkCode, user } from "./fixtures.mjs";
import { backendState, startClean } from "./flow-setup.mjs";

test.beforeEach(async ({ context, request }) => startClean({ context, request }, { signedIn: false }));

async function requestLink(page) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(user.email);
  await page.getByRole("button", { name: "Enviar enlace de acceso" }).click();
  await expect(page).toHaveURL(/\/login\?sent=1$/);
  await expect(page.getByRole("status")).toHaveText("Revisa tu correo para continuar.");
}

test("the books page sends a signed-out visitor to the sign-in page", async ({ page }) => {
  await page.goto("/books");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Entra a tu taller." })).toBeVisible();
});

test("an email link signs the author in and opens their library", async ({ page, context, request }) => {
  await requestLink(page);
  const { otpRequests } = await backendState(request);
  expect(otpRequests).toHaveLength(1);
  expect(otpRequests[0]).toMatchObject({ email: user.email, redirectTo: appUrl + "/auth/callback?next=/books", method: "s256" });
  expect(otpRequests[0].challenge).toBeTruthy();
  // The link only works in the browser that asked for it: it holds the PKCE verifier.
  expect((await context.cookies()).map((cookie) => cookie.name)).toContain("sb-127-auth-token-code-verifier");

  await page.goto(`/auth/callback?code=${magicLinkCode}&next=/books`);
  await expect(page).toHaveURL(/\/books$/);
  await expect(page.getByRole("heading", { name: "Tus libros" })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(book.title) })).toHaveAttribute("href", "/books/" + book.id);
  expect((await context.cookies()).map((cookie) => cookie.name)).toContain("sb-127-auth-token");

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await backendState(request)).signOuts).toBe(1);
  expect((await context.cookies()).map((cookie) => cookie.name)).not.toContain("sb-127-auth-token");
  await page.goto("/books");
  await expect(page).toHaveURL(/\/login$/);
});

test("an invalid or used link returns to sign-in without a session", async ({ page, context }) => {
  await requestLink(page);
  await page.goto("/auth/callback?code=not-the-emailed-code&next=/books");
  await expect(page).toHaveURL(/\/login\?error=link_expired$/);
  await expect(page.getByRole("alert")).toBeVisible();
  expect((await context.cookies()).map((cookie) => cookie.name)).not.toContain("sb-127-auth-token");
});

test("the callback never redirects outside the app", async ({ page }) => {
  await requestLink(page);
  await page.goto(`/auth/callback?code=${magicLinkCode}&next=//example.test/phish`);
  await expect(page).toHaveURL(appUrl + "/books");
});
