import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { fonts, formatOptions, formatQuery, renderManuscript, trimSizes } from "@/lib/book-formatter";
import { loadFormatBook } from "@/lib/load-format-book";
import { BookJourney } from "@/components/book-journey";
import { KdpPdfCheck } from "@/components/kdp-pdf-check";
import { PrintBookButton } from "@/components/print-book-button";

export default async function BookFormatterPage({ params, searchParams }: {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ bookId }, query] = await Promise.all([params, searchParams]);
  const result = await loadFormatBook(bookId);
  if ("error" in result) {
    if (result.error === "unauthorized") redirect("/login");
    if (result.error === "not_found") notFound();
    return <main className="content-column">
      <Link href={`/books/${bookId}`}>← Volver al libro</Link>
      <h1>Formato e impresión</h1>
      <p role="alert">{result.error === "too_large"
        ? "El libro supera el límite de capítulos que se pueden maquetar en una sola salida. No se generó una copia parcial."
        : "No se pudo cargar el manuscrito. Inténtalo de nuevo."}</p>
    </main>;
  }

  const { book } = result;
  const options = formatOptions((key) => typeof query[key] === "string" ? query[key] : undefined);
  const kdpMode = query.output === "kdp";
  const { chapters, unsupported } = renderManuscript(book, !kdpMode);
  const emptyChapters = chapters.filter((chapter) => chapter.empty);
  const pageSize = trimSizes[options.trim];
  const font = fonts[options.font].family;
  const printCss = `
    @page { size: ${pageSize.width}in ${pageSize.height}in; margin: ${options.margin}in; }
    .formatter-pages { font: ${options.textSize}pt / 1.55 ${font}; }
    @media screen {
      .formatter-sheet { width:${pageSize.width}in; min-height:${pageSize.height}in; padding:${options.margin}in; }
    }
    @media screen and (max-width:700px) { .formatter-sheet { padding:clamp(18px,6vw,${options.margin}in); min-height:0; } }
  `;

  return <>
  <BookJourney bookId={book.id} bookTitle={book.title} current="format" />
  <main className={kdpMode ? "formatter-workspace formatter-kdp" : "formatter-workspace"}>
    <style>{printCss}</style>
    <div className="formatter-controls">
      <p className="eyebrow">{book.title}</p>
      <h1>Formato e impresión</h1>
      <form method="get" className="outline-card">
        <h2>Ajustar la vista previa</h2>
        <fieldset className="formatter-options">
          <label>Perfil de salida<select name="output" defaultValue={kdpMode ? "kdp" : "proof"}>
            <option value="proof">Prueba general</option><option value="kdp">Interior KDP · tapa blanda sin sangrado</option>
          </select></label>
          <label>Tamaño de impresión<select name="trim" defaultValue={options.trim}>
            {Object.entries(trimSizes).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
          </select></label>
          <label>Margen de impresión<select name="margin" defaultValue={String(options.margin)}>
            {[0.5, 0.75, 1].map((value) => <option key={value} value={value}>{value} pulg.</option>)}
          </select></label>
          <label>Tipografía<select name="font" defaultValue={options.font}>
            {Object.entries(fonts).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
          </select></label>
          <label>Tamaño de letra impresa<select name="textSize" defaultValue={String(options.textSize)}>
            {[10, 11, 12, 14].map((value) => <option key={value} value={value}>{value} pt</option>)}
          </select></label>
          <label>Nombre del autor (opcional)<input name="author" defaultValue={options.author} maxLength={120} /></label>
          <label>Página de título<select name="titlePage" defaultValue={options.titlePage ? "1" : "0"}>
            <option value="1">Incluir</option><option value="0">Omitir</option>
          </select></label>
          <label>Tabla de contenido visible<select name="contents" defaultValue={options.contents ? "1" : "0"}>
            <option value="1">Incluir</option><option value="0">Omitir</option>
          </select></label>
          <button type="submit">Actualizar vista previa</button>
        </fieldset>
      </form>
      <section className="outline-card">
        <h2>Revisión antes de exportar</h2>
        {!chapters.length ? <p role="alert">Añade al menos un capítulo activo para exportar el libro.</p> : <>
          {emptyChapters.length > 0 && <p>Capítulos sin texto: {emptyChapters.map((chapter) => chapter.title).join(", ")}.</p>}
          {unsupported.length > 0 && <p>Formato que puede perderse: {unsupported.join(", ")}.</p>}
          {!emptyChapters.length && !unsupported.length && <p>No se detectaron capítulos vacíos ni formatos sin soporte.</p>}
          <p>Las descargas usan la última vista previa aplicada. El lector electrónico controla el tamaño del texto y la página del EPUB. Revisa la paginación final en el diálogo de impresión.</p>
          {kdpMode && <p>En impresión, guarda el PDF base con escala al 100 % y desactiva los encabezados y pies del navegador. Luego selecciona el archivo en <a href="#kdp-pdf">Preparar o validar PDF para KDP</a>.</p>}
          <div className="button-row">
            <PrintBookButton />
            <a className="secondary-button outline-link" href={`/books/${book.id}/formatter/export?${formatQuery(options)}`}>Descargar EPUB</a>
          </div>
        </>}
      </section>
      <KdpPdfCheck key={options.trim} initialTrim={options.trim} />
    </div>
    {chapters.length > 0 && <div className="formatter-pages" lang={book.language} aria-label="Vista previa del libro">
      {options.titlePage && <section className="formatter-sheet formatter-title">
        <h1>{book.title}</h1>
        {options.author && <p>{options.author}</p>}
      </section>}
      {options.contents && <section className="formatter-sheet">
        <h2>{book.language === "es" ? "Contenido" : "Contents"}</h2>
        <ol>{chapters.map((chapter) => <li key={chapter.id}>{kdpMode ? chapter.title : <a href={"#" + chapter.id}>{chapter.title}</a>}</li>)}</ol>
      </section>}
      {chapters.map((chapter) => <section className="formatter-sheet" id={chapter.id} key={chapter.id}>
        <h2>{chapter.title}</h2>
        <div dangerouslySetInnerHTML={{ __html: chapter.body }} />
      </section>)}
    </div>}
  </main>
  </>;
}
