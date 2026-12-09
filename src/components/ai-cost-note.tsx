import Link from "next/link";
import type { AiQuota } from "@/lib/ai/types";

// Every AI action says, before it runs, what it sends, where, and what it uses up.
export function AiCostNote({ quota, sends }: { quota: AiQuota; sends: string }) {
  if (quota.plan === "own") {
    return <p className="ai-cost-note">Envía {sends} al proveedor de IA configurado en esta instalación de Storytiva.</p>;
  }
  const left = quota.remaining ?? 0;
  const usage = quota.plan === "pack"
    ? <>Usa 1 acción de tu paquete (te quedan {left}). </>
    : quota.plan === "pro"
      ? <>Incluido en Pro: te quedan {left} de {quota.limit} acciones este mes. </>
      : left
        ? <>Usa 1 de tus {quota.limit} acciones gratis de este mes (te quedan {left}). </>
        : <>Ya usaste tus {quota.limit} acciones gratis de este mes; se renuevan el día 1. </>;
  return <p className="ai-cost-note">
    {usage}Envía {sends} a la IA alojada de Storytiva (Cloudflare Workers AI), que no lo guarda ni lo usa para entrenar.
    {quota.plan === "free" && <> <Link href="/account">Más acciones</Link></>}
  </p>;
}
