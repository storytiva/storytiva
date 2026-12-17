import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque, Literata } from "next/font/google";
import { siteUrl } from "@/lib/site";
import "./globals.css";

// next/font serves these files from this site, so readers never load anything from Google.
const display = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-bricolage", display: "swap" });
const text = Atkinson_Hyperlegible_Next({ subsets: ["latin", "latin-ext"], variable: "--font-atkinson", display: "swap" });
const book = Literata({ subsets: ["latin", "latin-ext"], variable: "--font-literata", display: "swap" });

const description = "Escribe, da formato y prepara tu libro para KDP en un solo recorrido. La IA propone, tú decides.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Storytiva · tu libro, de la idea al PDF para KDP", template: "%s · Storytiva" },
  description,
  applicationName: "Storytiva",
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Storytiva", locale: "es", url: "/", title: "Storytiva", description },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${display.variable} ${text.variable} ${book.variable}`}>
      <body>
        {children}
        {/* AGPL-3.0 section 13: people who use Storytiva over the network can get its source. */}
        <footer className="site-footer">
          <a href="https://github.com/storytiva/storytiva">Código fuente</a> · AGPL-3.0 ·{" "}
          <a href="/terminos">Términos</a> · <a href="/privacidad">Privacidad</a>
        </footer>
      </body>
    </html>
  );
}
