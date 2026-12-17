import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Política de privacidad", robots: { index: false } };

export default function PrivacyPage() {
  return <LegalPage title="Política de privacidad" />;
}
