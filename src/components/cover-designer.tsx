"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { coverSizes, coverStyles, drawCover, type CoverDesign } from "@/lib/cover-layout";
import { PAPERBACK_TRIMS, PAPERS, paperbackCoverLayout, type CoverLayout, type Paper } from "@/lib/print-cover";
import { drawFullCover, fullCoverPdf, type FullCoverDesign } from "@/lib/print-cover-render";

type Destination = keyof typeof coverSizes | "paperback";
type Genre = CoverDesign["genre"];

function Preview({ design, destination }: { design: CoverDesign; destination: Destination }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = coverSizes[destination === "paperback" ? "kindle" : destination];
  useEffect(() => {
    if (ref.current) drawCover(ref.current, design, 400, Math.round(400 * height / width));
  }, [design, width, height]);
  return <canvas ref={ref} width={400} height={Math.round(400 * height / width)} aria-hidden="true" />;
}

function FullPreview({ design, layout, guides }: { design: FullCoverDesign; layout: CoverLayout; guides: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawFullCover(ref.current, layout, design, 900 / layout.width, guides);
  }, [design, layout, guides]);
  return <canvas ref={ref} className="cover-full-preview" aria-hidden="true" />;
}

const failedPart = {
  front: "El texto no cabe en la portada. Acorta el título, subtítulo o nombre del autor.",
  back: "El texto de contraportada no cabe sobre el área del código de barras. Acórtalo.",
  spine: "El título y el autor no caben en el lomo. Acórtalos o usa el apellido del autor.",
} as const;

export function CoverDesigner({ bookTitle }: { bookTitle: string }) {
  const [text, setText] = useState({ title: bookTitle, subtitle: "", author: "" });
  const [genre, setGenre] = useState<Genre>("illustrated");
  const [destination, setDestination] = useState<Destination>("kindle");
  const [variant, setVariant] = useState(0);
  const [artwork, setArtwork] = useState<{ image: HTMLImageElement; name: string } | null>(null);
  const [rights, setRights] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();
  const [print, setPrint] = useState({ trim: "6x9", pages: "", paper: "white" as Paper, blurb: "", guides: true });
  const request = useRef(0);
  const paperback = destination === "paperback";
  const format = coverSizes[paperback ? "kindle" : destination];
  const layoutResult = paperbackCoverLayout(print.trim, Number(print.pages), print.paper);
  const layout = paperback && layoutResult.ok ? layoutResult.layout : null;
  const palettes = coverStyles[genre].palettes;

  useEffect(() => () => { request.current++; }, []);

  async function chooseImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const id = ++request.current;
    setNotice(undefined);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > 12 * 1024 * 1024) {
      setLoading(false);
      setNotice({ message: "Elige un PNG, JPEG o WebP de hasta 12 MiB.", error: true });
      return;
    }
    setLoading(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) {
        throw new Error("Invalid size");
      }
      if (request.current !== id) return;
      setArtwork({ image, name: file.name });
      setRights(false);
    } catch {
      if (request.current === id) setNotice({ message: "No se pudo abrir la ilustración. Revisa el archivo y su tamaño.", error: true });
    } finally {
      URL.revokeObjectURL(url);
      if (request.current === id) setLoading(false);
    }
  }

  const design: CoverDesign = { ...text, genre, variant, artwork: artwork?.image ?? null };
  const fullDesign: FullCoverDesign = { ...design, blurb: print.blurb };

  async function downloadFull(layout: CoverLayout) {
    const canvas = document.createElement("canvas");
    const drawn = drawFullCover(canvas, layout, fullDesign, 300);
    if (!drawn.ok) {
      setNotice({ message: failedPart[drawn.part], error: true });
      return;
    }
    const bytes = await fullCoverPdf(canvas, layout);
    save(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), "pdf");
    setNotice({ message: `Cubierta descargada · ${layout.width.toFixed(3)} × ${layout.height.toFixed(3)} pulg., lomo de ${layout.spine.toFixed(3)} pulg.` });
  }

  function save(blob: Blob, extension: string) {
    const url = URL.createObjectURL(blob);
    const filename = text.title.trim().replace(/[^a-zA-Z0-9\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80);
    const link = document.createElement("a");
    link.href = url;
    link.download = (filename || "portada") + (paperback ? "-cubierta" : "") + "." + extension;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15_000);
  }

  async function download() {
    if (!text.title.trim() || (artwork && !rights) || exporting || loading) return;
    setNotice(undefined);
    setExporting(true);
    try {
      if (paperback) {
        if (layout) await downloadFull(layout);
        return;
      }
      const canvas = document.createElement("canvas");
      if (!drawCover(canvas, design, format.width, format.height)) {
        setNotice({ message: "El texto no cabe en la plantilla. Acorta el título, subtítulo o nombre del autor.", error: true });
        return;
      }
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format.mime, 0.96));
      if (!blob || blob.type !== format.mime) throw new Error("Export failed");
      save(blob, format.extension);
      setNotice({ message: "Portada descargada · " + format.width + " × " + format.height + " px." });
    } catch {
      setNotice({ message: "No se pudo exportar la portada. Inténtalo de nuevo.", error: true });
    } finally {
      setExporting(false);
    }
  }

  return <div className="cover-designer">
    <section className="outline-card cover-settings" aria-labelledby="cover-settings">
      <h2 id="cover-settings">Personaliza la portada</h2>
      <fieldset disabled={exporting}>
        <label>Título<input value={text.title} maxLength={200}
          onChange={(event) => setText({ ...text, title: event.target.value })} /></label>
        <label>Subtítulo (opcional)<input value={text.subtitle} maxLength={180}
          onChange={(event) => setText({ ...text, subtitle: event.target.value })} /></label>
        <label>Autor (opcional)<input value={text.author} maxLength={120}
          onChange={(event) => setText({ ...text, author: event.target.value })} /></label>
        <label>Estilo<select value={genre} onChange={(event) => {
          setGenre(event.target.value as Genre);
          setVariant(0);
        }}>
          {Object.entries(coverStyles).map(([value, style]) => <option value={value} key={value}>{style.label}</option>)}
        </select></label>
        <label>Destino<select value={destination} onChange={(event) => setDestination(event.target.value as Destination)}>
          {Object.entries(coverSizes).map(([value, size]) => <option value={value} key={value}>
            {size.label} · {size.width} × {size.height} px
          </option>)}
          <option value="paperback">Tapa blanda KDP · cubierta completa en PDF</option>
        </select></label>
        {paperback && <>
          <label>Tamaño del libro<select value={print.trim} onChange={(event) => setPrint({ ...print, trim: event.target.value })}>
            {PAPERBACK_TRIMS.map((trim) => <option value={trim} key={trim}>{trim.replace("x", " × ")} pulg.</option>)}
          </select></label>
          <label>Papel y tinta<select value={print.paper} onChange={(event) => setPrint({ ...print, paper: event.target.value as Paper })}>
            {Object.entries(PAPERS).map(([value, paper]) => <option value={value} key={value}>{paper.label}</option>)}
          </select></label>
          <label>Páginas del interior<input type="number" inputMode="numeric" min={1} max={900} value={print.pages}
            onChange={(event) => setPrint({ ...print, pages: event.target.value })} aria-describedby="cover-pages-hint" /></label>
          <p id="cover-pages-hint" className="cover-hint">Usa el número de páginas del PDF final del interior: el lomo depende de él.</p>
          <label>Texto de contraportada (opcional)<textarea value={print.blurb} maxLength={1500} rows={5}
            onChange={(event) => setPrint({ ...print, blurb: event.target.value })} /></label>
          <label className="cover-rights"><input type="checkbox" checked={print.guides}
            onChange={(event) => setPrint({ ...print, guides: event.target.checked })} /> Mostrar guías en la vista previa</label>
        </>}
        <label>Ilustración propia (opcional)
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void chooseImage(event)} />
        </label>
        {loading && <p role="status">Abriendo la ilustración…</p>}
        {artwork && <div className="cover-artwork">
          <span>{artwork.name}</span>
          <button type="button" className="secondary-button" onClick={() => {
            request.current++;
            setLoading(false);
            setArtwork(null);
            setRights(false);
          }}>Quitar ilustración</button>
          <label className="cover-rights"><input type="checkbox" checked={rights}
            onChange={(event) => setRights(event.target.checked)} /> Tengo derecho a publicar esta ilustración.</label>
        </div>}
        <button type="button" disabled={!text.title.trim() || Boolean(artwork && !rights) || loading || (paperback && !layout)}
          onClick={() => void download()}>{exporting ? "Preparando…" : "Descargar " + (paperback ? "PDF" : format.extension.toUpperCase())}</button>
      </fieldset>
      {notice && <p className={notice.error ? "ideas-error" : undefined} role={notice.error ? "alert" : "status"}>{notice.message}</p>}
    </section>

    <section className="outline-card cover-gallery" aria-labelledby="cover-variants">
      <h2 id="cover-variants">Elige una variante</h2>
      <div className="cover-variants" role="group" aria-label="Variantes de portada">
        {palettes.map((palette, index) => <button key={palette.name} type="button" className="secondary-button cover-option"
          aria-pressed={index === variant} onClick={() => setVariant(index)}>
          <Preview design={{ ...design, variant: index }} destination={destination} />
          <span>{palette.name}</span>
        </button>)}
      </div>
      {paperback ? <div className="cover-selected cover-full">
        {layout ? <>
          <p>Cubierta completa · {layout.width.toFixed(3)} × {layout.height.toFixed(3)} pulg. con sangrado ·
            lomo de {layout.spine.toFixed(3)} pulg.{layout.spineText ? "" : " · sin texto en el lomo (KDP lo permite desde 80 páginas)"}</p>
          <div role="img" aria-label={"Cubierta completa " + palettes[variant].name + " de " + (text.title || "libro sin título")}>
            <FullPreview design={fullDesign} layout={layout} guides={print.guides} />
          </div>
          {print.guides && <p className="cover-hint">Rojo: corte. Líneas punteadas: pliegues del lomo. Azul: zona segura para el texto.
            Recuadro gris: KDP imprime ahí el código de barras. Las guías no salen en el PDF.</p>}
        </> : <p role="status">{!layoutResult.ok && layoutResult.reason === "pages" && layoutResult.range && print.pages
          ? `Con este tamaño y papel, KDP acepta de ${layoutResult.range.min} a ${layoutResult.range.max} páginas.`
          : !layoutResult.ok && layoutResult.reason === "paper"
            ? "KDP no ofrece este papel para este tamaño."
            : "Escribe el número de páginas del interior para calcular el lomo."}</p>}
      </div> : <div className="cover-selected">
        <p>Vista previa · {palettes[variant].name}</p>
        <div role="img" aria-label={"Portada " + palettes[variant].name + " de " + (text.title || "libro sin título")}>
          <Preview design={design} destination={destination} />
        </div>
      </div>}
      <p className="cover-note">Los cambios se conservan mientras esta página esté abierta. Descarga una copia para guardarla.</p>
    </section>
  </div>;
}
