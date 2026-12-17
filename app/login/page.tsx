import Link from "next/link";
import { signupMode } from "@/lib/signups";
import { requestMagicLink } from "./actions";

const errorMessages: Record<string, string> = {
  link_expired: "El enlace de acceso venció o ya se usó. Escribe tu correo y te enviaremos uno nuevo.",
  invalid_email: "Escribe un correo electrónico válido.",
};
const sendFailed = "No pudimos enviar el enlace. Revisa el correo e inténtalo de nuevo.";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string; deleted?: string }>;
}) {
  const params = await searchParams;
  const closedBeta = signupMode() === "invite";

  return (
    <main className="page-shell">
      <section className="welcome-card auth-card">
        <Link className="wordmark" href="/">Storytiva</Link>
        <p className="eyebrow">Acceso privado · Private workspace</p>
        <h1>Entra a tu taller.</h1>
        <p className="intro">Te enviaremos un enlace de acceso a tu correo.</p>
        {closedBeta && <p className="login-beta">Storytiva está en beta cerrada: el enlace llega solo a los correos invitados.</p>}
        <form action={requestMagicLink} className="stack-form">
          <label htmlFor="email">Correo electrónico</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
          <button type="submit">Enviar enlace de acceso</button>
        </form>
        {params.sent && <p className="notice" role="status">Revisa tu correo para continuar.</p>}
        {params.deleted && <p className="notice" role="status">Borramos tu cuenta y todos tus libros.</p>}
        <p className="login-legal">
          Al entrar aceptas los <Link href="/terminos">términos</Link> y la <Link href="/privacidad">política de privacidad</Link>.
        </p>
        {params.error && (
          <p className="notice error" role="alert">
            {Object.hasOwn(errorMessages, params.error) ? errorMessages[params.error] : sendFailed}
          </p>
        )}
      </section>
    </main>
  );
}
