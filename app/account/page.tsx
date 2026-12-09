import Link from "next/link";
import { redirect } from "next/navigation";
import { aiQuota, cloudPlans } from "@/lib/ai";
import { createClient } from "@/lib/supabase/server";
import { LicenseForm } from "@/components/license-form";
import { removeLicense, saveLicense } from "./actions";

const planNames = { free: "Gratis", pro: "Storytiva Pro", pack: "Paquete de acciones", own: "Proveedor propio" } as const;

export default async function AccountPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const quota = await aiQuota(user.id);
  const plans = cloudPlans(user.id);
  // Checkout links live in configuration: prices are set in the store, never in this code.
  const buy = [
    { href: process.env.STORYTIVA_BUY_PRO_URL, label: "Comprar Storytiva Pro" },
    { href: process.env.STORYTIVA_BUY_PACK_URL, label: "Comprar un paquete de acciones" },
  ].filter((link): link is { href: string; label: string } => Boolean(link.href?.startsWith("https://")));

  return <main className="content-column outline-page">
    <Link href="/books">← Mis libros</Link>
    <p className="eyebrow">Tu cuenta</p>
    <h1>Plan e IA</h1>
    <section className="outline-card account-plan" aria-labelledby="plan-heading">
      <h2 id="plan-heading">Tu plan</h2>
      {!quota ? <p>La IA no está disponible para esta cuenta. El editor, el formato y la exportación funcionan igual.</p> : <>
        <p><strong>{planNames[quota.plan]}</strong></p>
        {quota.plan === "own" && <p>Esta instalación usa su propio proveedor de IA; Storytiva no cuenta tus acciones.</p>}
        {quota.plan === "free" && <p>Te quedan {quota.remaining} de {quota.limit} acciones de IA gratis este mes.</p>}
        {quota.plan === "pro" && <p>Te quedan {quota.remaining} de {quota.limit} acciones este mes (uso justo).</p>}
        {quota.plan === "pack" && <p>Te quedan {quota.remaining} acciones en tu paquete. No vencen.</p>}
      </>}
      {buy.length > 0 && <div className="button-row">
        {buy.map((link) => <a key={link.href} className="secondary-button outline-link" href={link.href}>{link.label}</a>)}
      </div>}
    </section>
    {plans && <LicenseForm hasLicense={quota?.plan === "pro" || quota?.plan === "pack"}
      saveAction={saveLicense} removeAction={removeLicense} />}
  </main>;
}
