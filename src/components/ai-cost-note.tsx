import type { AiQuota } from "@/lib/ai-router";

// Every hosted AI action says what it sends and what it costs before it runs.
export function AiCostNote({ quota, sends }: { quota: AiQuota; sends: string }) {
  return <p className="ai-cost-note">
    {quota.remaining
      ? <>Usa 1 de tus {quota.limit} acciones de IA de este mes (te quedan {quota.remaining}). </>
      : <>Ya usaste tus {quota.limit} acciones de IA de este mes; se renuevan el día 1. </>}
    Envía {sends} a Cloudflare Workers AI, que no lo guarda ni lo usa para entrenar.
  </p>;
}
