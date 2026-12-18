import Link from "next/link";

// Terms and privacy have fixed addresses that sign-in, the home page and the footer link to.
// Their final text arrives separately; until then each page says so plainly.
export function LegalPage({ title, children }: { title: string; children?: React.ReactNode }) {
  return <main className="content-column legal-page">
    <Link href="/">← Storytiva</Link>
    <h1>{title}</h1>
    {children ?? <p className="notice" role="status">
      Estamos terminando este texto. Mientras tanto, puedes borrar tus libros o tu cuenta cuando quieras
      desde <Link href="/account">Tu cuenta</Link>, y exportar tu manuscrito en Word o Markdown desde el editor.
    </p>}
  </main>;
}
