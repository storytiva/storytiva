"use client";

import { useEffect, useRef, useState } from "react";
import type { KdpCode, KdpPrepareReport, KdpReport, KdpSpec } from "@hilvana/core";
import type { KdpRequest, KdpResponse } from "./kdp-check-worker";

const messages: Record<KdpCode, string> = {
  KDP_TRIM_UNSUPPORTED: "El tamaño de corte no está disponible para este perfil.",
  KDP_INK_UNSUPPORTED: "La combinación de tinta y papel no está disponible.",
  KDP_PAGE_SIZE: "Las dimensiones no coinciden con el perfil de impresión.",
  KDP_PAGE_ROTATED: "Hay páginas giradas.",
  KDP_PAGE_COUNT_LOW: "El PDF tiene menos páginas de las requeridas.",
  KDP_PAGE_COUNT_HIGH: "El PDF supera el máximo de páginas.",
  KDP_PAGE_COUNT_ODD: "El total de páginas es impar.",
  KDP_MARGINS: "Parte del contenido invade los márgenes.",
  KDP_FONTS_NOT_EMBEDDED: "Hay fuentes sin incrustar.",
  KDP_LOW_RESOLUTION: "Hay imágenes por debajo de 300 DPI a su tamaño impreso.",
  KDP_TRANSPARENCY: "Hay transparencias que conviene revisar.",
  KDP_ENCRYPTED: "El PDF está protegido.",
  KDP_ANNOTATIONS: "El PDF contiene anotaciones.",
  KDP_BOOKMARKS: "El PDF contiene marcadores.",
  KDP_METADATA: "El PDF contiene metadatos.",
};

const trimLabels = { "8.5x11": "8,5 × 11 pulgadas", "6x9": "6 × 9 pulgadas", "5x8": "5 × 8 pulgadas" };
const maxBytes = 50 * 1024 * 1024;

type CheckState =
  | { phase: "idle" }
  | { phase: "checking" }
  | { phase: "failed"; message: string }
  | { phase: "done"; report: KdpReport; name: string; changes?: KdpPrepareReport; bytes?: ArrayBuffer };

export function KdpPdfCheck({ initialTrim }: { initialTrim: keyof typeof trimLabels }) {
  const [state, setState] = useState<CheckState>({ phase: "idle" });

  const active = useRef<{ dispose: () => void } | null>(null);

  useEffect(() => () => {
    active.current?.dispose();
    active.current = null;
  }, []);

  async function review(file: File, spec: KdpSpec, prepare?: KdpRequest["prepare"]) {
    if (active.current) return;
    if (!file.size || file.size > maxBytes) {
      setState({ phase: "failed", message: "Elige un PDF de hasta 50 MiB." });
      return;
    }
    setState({ phase: "checking" });

    let worker: Worker | undefined;
    let channel: MessageChannel | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = {
      dispose() {
        clearTimeout(timer);
        channel?.port1.close();
        channel?.port2.close();
        worker?.terminate();
      },
    };
    active.current = attempt;

    function finish(next: CheckState) {
      if (active.current !== attempt) return;
      active.current = null;
      attempt.dispose();
      setState(next);
    }

    const fail = () => finish({
      phase: "failed",
      message: "Hilvana no pudo leer el PDF. Comprueba que se abre y que no tiene contraseña.",
    });

    try {
      worker = new Worker(new URL("./kdp-check-worker.ts", import.meta.url), { type: "module" });
      worker.onerror = fail;
      channel = new MessageChannel();
      // Use a private channel: PDF.js also sends its own messages through the worker.
      channel.port1.onmessage = (event: MessageEvent<KdpResponse | null>) => {
        const result = event.data;
        if (result?.type !== "report" || !result.report || typeof result.report.ok !== "boolean"
          || !Array.isArray(result.report.issues) || !result.report.pageSize) return fail();
        finish({ phase: "done", report: result.report, name: file.name, changes: result.changes, bytes: result.bytes });
      };
      channel.port1.onmessageerror = fail;
      timer = setTimeout(() => finish({
        phase: "failed",
        message: "La revisión tardó demasiado. Reintenta con un PDF más pequeño.",
      }), 120_000);

      const bytes = await file.arrayBuffer();
      if (active.current !== attempt) return;
      worker.postMessage({ type: "storytiva:kdp-check", bytes, spec, prepare } satisfies KdpRequest, [bytes, channel.port2]);
    } catch {
      fail();
    }
  }

  return <section id="kdp-pdf" className="outline-card" aria-labelledby="kdp-check-title">
    <h2 id="kdp-check-title">Preparar o validar PDF para KDP</h2>
    <p>Guarda el PDF base desde la vista previa, selecciónalo aquí y decide si quieres revisarlo o preparar una copia para KDP. Hilvana procesa el archivo en tu navegador.</p>
    <p>Perfil: tapa blanda, tinta negra en papel blanco y sin sangrado. Preparar crea otra copia: puede escalar y centrar las páginas, quitar anotaciones y metadatos y añadir una página final si el total es impar.</p>
    <form onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
      const file = data.get("pdf");
      const trim = data.get("trim");
      if (file instanceof File && (trim === "8.5x11" || trim === "6x9" || trim === "5x8")) {
        const prepare = data.get("mode") === "prepare" ? { padToMinimum: data.get("pad") === "on" } : undefined;
        void review(file, { binding: "paperback", trim, ink: "black-white", bleed: false }, prepare);
      }
    }}>
      <fieldset className="formatter-options" disabled={state.phase === "checking"}>
        <label>Tamaño de corte
          <select name="trim" defaultValue={initialTrim} onChange={() => setState({ phase: "idle" })}>
            {Object.entries(trimLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
        <label>PDF del interior
          <input type="file" name="pdf" accept=".pdf,application/pdf" required onChange={() => setState({ phase: "idle" })} />
        </label>
        <label className="kdp-padding">
          <input type="checkbox" name="pad" onChange={() => setState({ phase: "idle" })} />
          Completar el mínimo con páginas en blanco al final (hasta 10)
        </label>
        <div className="button-row">
          <button type="submit" name="mode" value="check" className="secondary-button">Revisar PDF</button>
          <button type="submit" name="mode" value="prepare">Preparar copia para KDP</button>
        </div>
      </fieldset>
    </form>
    {state.phase === "checking" && <p role="status">Hilvana está revisando el archivo.</p>}
    {state.phase === "failed" && <p role="alert" className="ideas-error">{state.message}</p>}
    {state.phase === "done" && <div role="status">
      <h3>{state.changes && !state.bytes ? "La copia requiere correcciones"
        : state.report.ok ? "Sin errores detectados" : "El PDF tiene errores que corregir"}</h3>
      <p>{state.name} · {state.report.pageCount} páginas · Tamaño esperado: {state.report.pageSize.width} × {state.report.pageSize.height} pulgadas.</p>
      <p>Rango para este perfil: {state.report.pageRange.min}–{state.report.pageRange.max} páginas.</p>
      {state.changes && <p>Copia revisada · {state.changes.resized.length} páginas redimensionadas · {state.changes.fitted.length} páginas ajustadas a los márgenes · {state.changes.added} páginas en blanco añadidas · {state.changes.annotationsRemoved} anotaciones eliminadas.</p>}
      {state.report.issues.length > 0 && <ul>{state.report.issues.map((issue) => <li key={issue.code}>
        <strong>{issue.severity === "error" ? "Error" : "Aviso"}:</strong> {messages[issue.code]}
        {issue.pages?.length ? " Páginas: " + issue.pages.slice(0, 20).join(", ")
          + (issue.pages.length > 20 ? " y " + (issue.pages.length - 20) + " más." : ".") : ""}
      </li>)}</ul>}
    </div>}
    {state.phase === "done" && state.changes && (state.bytes
      ? <button type="button" onClick={() => {
        if (!state.bytes) return;
        const url = URL.createObjectURL(new Blob([state.bytes], { type: "application/pdf" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = state.name.replace(/\.pdf$/i, "") + "-kdp.pdf";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15_000);
      }}>Descargar PDF para KDP</button>
      : <p role="alert">La copia aún tiene hallazgos pendientes. Corrígelos en el original y vuelve a exportar. Si faltan más de diez páginas, añade contenido. Si hay transparencias, aplánalas en el archivo de origen.</p>)}
    <p>Revisa las páginas en blanco que ya tenía el original: KDP permite hasta diez seguidas al final.</p>
    <p>Confirma el interior y la portada con <a href="https://kdp.amazon.com/en_US/help/topic/G200641240"
      target="_blank" rel="noreferrer">KDP Print Previewer</a> antes de publicar.</p>
  </section>;
}
