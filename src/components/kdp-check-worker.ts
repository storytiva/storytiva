import { kdpCheck, type KdpReport, type KdpSpec } from "@hilvana/core";

export type KdpRequest = { type: "storytiva:kdp-check"; bytes: ArrayBuffer; spec: KdpSpec };
export type KdpResponse = { type: "report"; report: KdpReport } | { type: "failed" };

self.addEventListener("message", async (event: MessageEvent<unknown>) => {
  const message = event.data;
  const reply = event.ports[0];
  if (!message || typeof message !== "object" || !("type" in message)
    || message.type !== "storytiva:kdp-check" || !reply) return;
  event.stopImmediatePropagation();

  try {
    const { bytes, spec } = message as KdpRequest;
    const report = await kdpCheck(new Uint8Array(bytes), spec);
    reply.postMessage({ type: "report", report } satisfies KdpResponse);
  } catch {
    reply.postMessage({ type: "failed" } satisfies KdpResponse);
  } finally {
    reply.close();
  }
});
