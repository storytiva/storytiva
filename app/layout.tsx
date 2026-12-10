import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Storytiva - vuelve a escribir",
  description:
    "Un espacio de escritura que te ayuda a organizar tu libro y retomarlo con facilidad.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>
        {children}
        {/* AGPL-3.0 section 13: people who use Storytiva over the network can get its source. */}
        <footer className="site-footer">
          <a href="https://github.com/storytiva/storytiva">Código fuente</a> · AGPL-3.0
        </footer>
      </body>
    </html>
  );
}

