import { expect, test } from "@playwright/test";
import { appUrl, book, user } from "./fixtures.mjs";
import { backendState, startClean } from "./flow-setup.mjs";

test("the closed beta sends no link to an uninvited email and does not say so", async ({ page, context, request }) => {
  await startClean({ context, request }, { signedIn: false });
  await page.goto("/login");
  await expect(page.getByText("Storytiva está en beta cerrada: el enlace llega solo a los correos invitados.")).toBeVisible();
  await page.getByLabel("Correo electrónico").fill("desconocido@example.test");
  await page.getByRole("button", { name: "Enviar enlace de acceso" }).click();
  await expect(page.getByRole("status")).toHaveText("Revisa tu correo para continuar.");
  const state = await backendState(request);
  expect(state.refusedOtp).toEqual(["desconocido@example.test"]);
  expect(state.otpRequests).toEqual([]);
});

test("sign-in links to the terms and privacy pages", async ({ page, context, request }) => {
  await startClean({ context, request }, { signedIn: false });
  await page.goto("/login");
  await page.getByRole("link", { name: "política de privacidad" }).click();
  await expect(page.getByRole("heading", { name: "Política de privacidad" })).toBeVisible();
  await page.goto("/terminos");
  await expect(page.getByRole("heading", { name: "Términos de uso" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("an author deletes a book after confirming it", async ({ page, context, request }) => {
  await startClean({ context, request });
  await page.goto("/account");
  const row = page.getByRole("listitem").filter({ hasText: book.title });
  await row.getByRole("button", { name: "Borrar libro" }).click();
  expect((await backendState(request)).deletedBooks).toEqual([]); // the checkbox is required
  await row.getByLabel(`Borrar «${book.title}» y todo su contenido`).check();
  await row.getByRole("button", { name: "Borrar libro" }).click();
  const data = page.getByRole("region", { name: "Tus datos" });
  await expect(data.getByRole("status")).toHaveText("Libro borrado, con sus capítulos, versiones e ideas.");
  expect((await backendState(request)).deletedBooks).toEqual([book.id]);
  await expect(page.getByText("No tienes libros.")).toBeVisible();
});

test("an author deletes their account by typing their email", async ({ page, context, request }) => {
  await startClean({ context, request });
  await page.goto("/account");
  await page.getByLabel(/Escribe tu correo para confirmar/).fill("otra@example.test");
  await page.getByRole("button", { name: "Borrar mi cuenta" }).click();
  await expect(page.getByRole("region", { name: "Tus datos" }).getByRole("alert")).toHaveText("Escribe tu correo exactamente como lo usas para entrar.");
  expect((await backendState(request)).accountDeleted).toBe(false);

  await page.getByLabel(/Escribe tu correo para confirmar/).fill(user.email.toUpperCase());
  await page.getByRole("button", { name: "Borrar mi cuenta" }).click();
  await expect(page).toHaveURL(/\/login\?deleted=1$/);
  await expect(page.getByRole("status")).toHaveText("Borramos tu cuenta y todos tus libros.");
  const state = await backendState(request);
  expect(state.accountDeleted).toBe(true);
  expect(state.signOuts).toBe(1);
  expect((await context.cookies(appUrl)).map((cookie) => cookie.name)).not.toContain("sb-127-auth-token");
});

test("pages are served with security headers and cannot be framed", async ({ request }) => {
  const response = await request.get(appUrl + "/");
  const headers = response.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();
});
