import { inspect, kdpCheck, kdpPageRange, kdpPrepare, type KdpPrepareReport, type KdpReport, type KdpSpec } from "@hilvana/core";

export type KdpRequest = { type: "storytiva:kdp-check"; bytes: ArrayBuffer; spec: KdpSpec; prepare?: { padToMinimum: boolean } };
export type KdpResponse =
  | { type: "report"; report: KdpReport; changes?: KdpPrepareReport; bytes?: ArrayBuffer }
  | { type: "failed" };

self.addEventListener("message", async (event: MessageEvent<unknown>) => {
  const message = event.data;
  const reply = event.ports[0];
  if (!message || typeof message !== "object" || !("type" in message)
    || message.type !== "storytiva:kdp-check" || !reply) return;
  event.stopImmediatePropagation();

  try {
    const { bytes, spec, prepare } = message as KdpRequest;
    const input = new Uint8Array(bytes);
    if (prepare) {
      const range = kdpPageRange(spec);
      const padToMinimum = prepare.padToMinimum && range !== undefined
        && (range.min - (await inspect(input)).pageCount) <= 10;
      const prepared = await kdpPrepare(input, spec, { padToMinimum });
      const report = await kdpCheck(prepared.bytes, spec);
      const canDownload = report.ok && !report.issues.some((issue) =>
        issue.code === "KDP_TRANSPARENCY" || issue.code === "KDP_METADATA"
      );
      const output = canDownload ? new Uint8Array(prepared.bytes).buffer : undefined;
      reply.postMessage({ type: "report", report, changes: prepared.report, bytes: output } satisfies KdpResponse,
        output ? [output] : []);
    } else {
      const report = await kdpCheck(input, spec);
      reply.postMessage({ type: "report", report } satisfies KdpResponse);
    }
  } catch {
    reply.postMessage({ type: "failed" } satisfies KdpResponse);
  } finally {
    reply.close();
  }
});
