import { kdpCheck, type KdpReport, type KdpSpec } from "@hilvana/core";

export type KdpRequest = { bytes: ArrayBuffer; spec: KdpSpec };
export type KdpResponse = { report: KdpReport } | { failed: true };

self.addEventListener("message", async (event: MessageEvent<KdpRequest>) => {
  try {
    const { bytes, spec } = event.data;
    const report = await kdpCheck(new Uint8Array(bytes), spec);
    self.postMessage({ report } satisfies KdpResponse);
  } catch {
    self.postMessage({ failed: true } satisfies KdpResponse);
  }
});
