"use client";

import { useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { mapChapters, markdownBlocks, MAX_IMPORT_CHAPTERS, MAX_IMPORT_TEXT, MAX_SOURCE_BYTES,
  type ImportBlock, type ImportChapter } from "@/lib/manuscript-import";
import { readDocx } from "@/lib/read-docx";

type Preview = { id: string; file: File; format: "md" | "docx"; blocks: ImportBlock[] };

async function base64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

export function ImportManuscript({ bookId }: { bookId: string }) {
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [chapters, setChapters] = useState<ImportChapter[]>([]);
  const [splitLevel, setSplitLevel] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setStatus("");
    const extension = file.name.split(".").at(-1)?.toLowerCase();
    const format = extension === "docx" ? "docx" : "md";
    if (extension !== "md" && extension !== "markdown" && extension !== "docx") {
      setError("Elige un archivo Markdown o DOCX.");
      return;
    }
    if (!file.size || file.size > MAX_SOURCE_BYTES) {
      setError("El archivo debe contener texto y pesar hasta 256 KiB.");
      return;
    }

    setBusy(true);
    try {
      const blocks = format === "docx" ? await readDocx(file)
        : markdownBlocks(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()));
      if (!blocks.some((block) => block.text.trim())) throw new Error("El archivo no contiene texto.");
      if (blocks.reduce((sum, block) => sum + block.text.length, 0) > MAX_IMPORT_TEXT || blocks.length > 3000) {
        throw new Error("El borrador supera 100.000 caracteres o 3.000 bloques de texto.");
      }
      const level = blocks.some((block) => block.level === 2) ? 2 : blocks.some((block) => block.level === 1) ? 1
        : blocks.find((block) => block.level)?.level ?? 0;
      setSplitLevel(level);
      setChapters(mapChapters(blocks, level));
      setPreview({ id: crypto.randomUUID(), file, format, blocks });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo leer el borrador.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (!preview || busy || !window.confirm("¿Añadir estos capítulos al final del libro?")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/books/" + bookId + "/imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: preview.id, name: preview.file.name.slice(0, 200), format: preview.format,
          source: await base64(preview.file), chapters,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No se pudo importar el borrador.");
        return;
      }
      setStatus(result.count ? "Capítulos incorporados al final del libro." : "Esta importación ya estaba guardada.");
      setPreview(null);
      setChapters([]);
      router.refresh();
    } catch {
      setError("No se pudo confirmar la importación. Reintenta con la misma vista previa.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="outline-card" aria-labelledby="draft-import">
    <h2 id="draft-import">Importar borrador</h2>
    <fieldset disabled={busy}>
      <label>Archivo Markdown o Word
        <input type="file" accept=".md,.markdown,.docx" onChange={(event) => void openFile(event)} />
      </label>
      <p>Hasta 256 KiB. Se importan el texto y los encabezados detectados. El formato original queda en el archivo descargable.</p>
      {preview && <>
        <h3>{preview.file.name}</h3>
        <label>Separar capítulos por
          <select value={splitLevel} onChange={(event) => {
            const level = Number(event.target.value);
            setSplitLevel(level);
            setChapters(mapChapters(preview.blocks, level));
          }}>
            <option value={0}>Un solo capítulo</option>
            {[...new Set(preview.blocks.flatMap((block) => block.level ? [block.level] : []))].sort().map((level) =>
              <option key={level} value={level}>Encabezado de nivel {level}</option>
            )}
          </select>
        </label>
        {chapters.length > MAX_IMPORT_CHAPTERS ? <p role="alert">Elige un nivel que genere hasta 40 capítulos.</p>
          : <ol className="outline-chapters">
            {chapters.map((chapter, index) => <li key={index}>
              <label>Título del capítulo {index + 1}
                <input value={chapter.title} maxLength={200} onChange={(event) => {
                  const title = event.target.value;
                  setChapters((current) => current.map((item, position) => position === index ? { ...item, title } : item));
                }} />
              </label>
              <details>
                <summary>Ver contenido</summary>
                <div className="import-text">{chapter.blocks.map((block) => block.text).join("\n") || "Capítulo sin texto."}</div>
              </details>
            </li>)}
          </ol>}
        <button type="button" onClick={() => void confirmImport()} disabled={!chapters.length
          || chapters.length > MAX_IMPORT_CHAPTERS || chapters.some((chapter) => !chapter.title.trim())}>
          Incorporar {chapters.length} capítulo(s)
        </button>
      </>}
    </fieldset>
    {error && <p className="ideas-error" role="alert">{error}</p>}
    <p role="status">{busy ? "Procesando…" : status}</p>
  </section>;
}
