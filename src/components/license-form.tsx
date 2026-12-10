"use client";

import { useActionState } from "react";

export function LicenseForm({ hasLicense, saveAction, removeAction }: {
  hasLicense: boolean;
  saveAction: (previous: string, form: FormData) => Promise<string>;
  removeAction: () => Promise<void>;
}) {
  const [message, save, saving] = useActionState(saveAction, "");
  return <section className="outline-card" aria-labelledby="license-heading">
    <h2 id="license-heading">¿Tienes una licencia?</h2>
    <form action={save} className="stack-form">
      <label htmlFor="license-key">Clave de licencia</label>
      <input id="license-key" name="key" autoComplete="off" spellCheck={false} maxLength={100} required />
      <p className="ai-cost-note">La clave queda guardada con tu cuenta en el servicio de Storytiva y se comprueba con la tienda. Nunca llega a la IA.</p>
      <button type="submit" disabled={saving}>{saving ? "Comprobando…" : "Activar licencia"}</button>
      <p role="status">{message}</p>
    </form>
    {hasLicense && <form action={removeAction}>
      <button type="submit" className="secondary-button">Quitar la licencia de esta cuenta</button>
    </form>}
  </section>;
}
