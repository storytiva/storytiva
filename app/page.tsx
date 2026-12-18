import Link from "next/link";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

const SOURCE_URL = "https://github.com/storytiva/storytiva";
const HILVANA_URL = "https://pdf.jorgegrajales.dev";

const steps = [
  { name: "Nicho y mercado", text: "Reúne libros comparables de Amazon y tus notas antes de escribir la primera línea." },
  { name: "Esquema", text: "Capítulos y secciones que puedes proponer con IA, ordenar y convertir en borrador." },
  { name: "Escritura", text: "Un editor tranquilo con guardado, historial de versiones y resúmenes de lo que llevas." },
  { name: "Formato e impresión", text: "Tamaños de KDP, márgenes y un PDF interior revisado con Hilvana." },
  { name: "Portada", text: "Portada para ebook y cubierta completa con lomo, sangrado y zona del código de barras." },
];

export default async function Home() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) redirect("/books");
  }

  return (
    <div className="home">
      <header className="home-nav">
        <Link className="home-logo" href="/">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG icon; next/image adds nothing here. */}
          <img src="/icon.svg" alt="" width={28} height={28} />
          Storytiva
        </Link>
        <nav aria-label="Secciones">
          <a href="#pasos">Cómo funciona</a>
          <a href="#ia">IA</a>
          <a href="#abierto">Código abierto</a>
        </nav>
        <a className="home-button home-button--small" href="/login">Entrar</a>
      </header>

      <main>
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-hero-text">
            <p className="home-eyebrow">Para autores y creadores de libros de bajo contenido</p>
            <h1 id="home-title">Tu libro, de la idea al PDF listo para KDP.</h1>
            <p className="home-lead">
              Investiga el nicho, arma el esquema, escribe, da formato y diseña la cubierta en un solo
              recorrido. La IA propone, tú decides, y tu libro sigue siendo tuyo.
            </p>
            <div className="home-actions">
              <a className="home-button" href="/login">Empezar a escribir</a>
              <a className="home-link" href="#pasos">Ver los cinco pasos</a>
            </div>
          </div>

          <figure className="home-wrap" aria-label="Cubierta completa de tapa blanda con sus guías de impresión">
            <div className="home-wrap-sheet">
              <div className="home-wrap-back">
                <span className="home-wrap-label">Contraportada</span>
                <span className="home-wrap-lines" />
                <span className="home-wrap-barcode">Código de barras</span>
              </div>
              <div className="home-wrap-spine"><span>Mi libro · Ana Pérez</span></div>
              <div className="home-wrap-front">
                <span className="home-wrap-label">Portada</span>
                <strong>Mi libro</strong>
                <span>Ana Pérez</span>
              </div>
            </div>
            <figcaption>6 × 9 pulg. · 300 páginas · lomo de 0.676 pulg. con sangrado de 0.125</figcaption>
          </figure>
        </section>

        <section className="home-section" id="pasos" aria-labelledby="pasos-title">
          <h2 id="pasos-title">Cinco pasos, un libro</h2>
          <p className="home-section-lead">Cada libro muestra en qué paso va y cuál sigue, para que retomes sin reorganizarlo todo.</p>
          <ol className="home-steps">
            {steps.map((step) => (
              <li key={step.name}>
                <h3>{step.name}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="home-section home-split" id="ia" aria-labelledby="ia-title">
          <div>
            <h2 id="ia-title">La IA propone, tú decides</h2>
            <p className="home-section-lead">
              Ninguna sugerencia entra en tu manuscrito hasta que la aceptas. Cada acción de IA muestra
              cuántas te quedan en el mes.
            </p>
          </div>
          <ul className="home-points">
            <li><strong>Para empezar.</strong> Un cupo de acciones de IA cada mes, sin tarjeta.</li>
            <li><strong>Para quien publica seguido.</strong> Un plan Pro con una licencia que activas en tu cuenta.</li>
            <li><strong>Con tu propio proveedor.</strong> Si instalas Storytiva tú mismo, conéctalo a cualquier servicio compatible con OpenAI.</li>
          </ul>
        </section>

        <section className="home-section home-split" id="abierto" aria-labelledby="abierto-title">
          <div>
            <h2 id="abierto-title">Abierto y tuyo</h2>
            <p className="home-section-lead">
              El editor, el formato y la exportación son código abierto. Descarga tu manuscrito en Word o
              Markdown cuando quieras, y el PDF final se prepara con Hilvana.
            </p>
          </div>
          <ul className="home-points">
            <li><a href={SOURCE_URL}>Código fuente en GitHub</a></li>
            <li><a href={HILVANA_URL}>Hilvana, herramientas PDF que no suben tus archivos</a></li>
          </ul>
        </section>

        <section className="home-closing" aria-labelledby="closing-title">
          <h2 id="closing-title">Abre tu primer libro</h2>
          <p>Entras con un enlace a tu correo. Sin contraseñas.</p>
          <a className="home-button home-button--light" href="/login">Empezar a escribir</a>
        </section>
      </main>

      <footer className="home-footer">
        <span>Hecho por Jorge Grajales</span>
        <a href={HILVANA_URL}>Hilvana</a>
        <span>Storytiva</span>
        <a href={SOURCE_URL}>Código fuente · AGPL-3.0</a>
        <a href="/terminos">Términos</a>
        <a href="/privacidad">Privacidad</a>
      </footer>
    </div>
  );
}
