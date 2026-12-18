import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Términos de uso", robots: { index: false } };

export default function TermsPage() {
  return <LegalPage title="Términos de uso" />;
}
