"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { coverSizes, coverStyles, drawCover, type CoverDesign } from "@/lib/cover-layout";

type Destination = keyof typeof coverSizes;
type Genre = CoverDesign["genre"];

function Preview({ design, destination }: { design: CoverDesign; destination: Destination }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = coverSizes[destination];
  useEffect(() => {
    if (ref.current) drawCover(ref.current, design, 400, Math.round(400 * height / width));
  }, [design, width, height]);
  return <canvas ref={ref} width={400} height={Math.round(400 * height / width)} aria-hidden="true" />;
}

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
  const request = useRef(0);
  const format = coverSizes[destination];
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

  async function download() {
    if (!text.title.trim() || (artwork && !rights) || exporting || loading) return;
    setNotice(undefined);
    setExporting(true);
    try {
      const canvas = document.createElement("canvas");
      if (!drawCover(canvas, design, format.width, format.height)) {
        setNotice({ message: "El texto no cabe en la plantilla. Acorta el título, subtítulo o nombre del autor.", error: true });
        return;
      }
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format.mime, 0.96));
      if (!blob || blob.type !== format.mime) throw new Error("Export failed");
      const url = URL.createObjectURL(blob);
      const filename = text.title.trim().replace(/[^a-zA-Z0-9\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80);
      const link = document.createElement("a");
      link.href = url;
      link.download = (filename || "portada") + "." + format.extension;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15_000);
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
        </select></label>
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
        <button type="button" disabled={!text.title.trim() || Boolean(artwork && !rights) || loading}
          onClick={() => void download()}>{exporting ? "Preparando…" : "Descargar " + format.extension.toUpperCase()}</button>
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
      <div className="cover-selected">
        <p>Vista previa · {palettes[variant].name}</p>
        <div role="img" aria-label={"Portada " + palettes[variant].name + " de " + (text.title || "libro sin título")}>
          <Preview design={design} destination={destination} />
        </div>
      </div>
      <p className="cover-note">Los cambios se conservan mientras esta página esté abierta. Descarga una copia para guardarla.</p>
    </section>
  </div>;
}
