"use client";

import { useEffect, useRef, useState } from "react";
import { drawScene } from "@/lib/trailer";

export function TrailerStudio({ bookTitle }: { bookTitle: string }) {
  const [synopsis, setSynopsis] = useState("");
  const [scenes, setScenes] = useState<string[]>([]);
  const [warm, setWarm] = useState(false);
  const [vertical, setVertical] = useState(false);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const [ext, setExt] = useState("mp4");
  const canvas = useRef<HTMLCanvasElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  function reset() {
    setApproved(false);
    setUrl("");
    setMessage("");
  }

  function render() {
    const surface = canvas.current;
    if (!approved || !surface || cancel.current) return;
    let stream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    let timer: ReturnType<typeof setTimeout>;
    function cleanup() {
      clearTimeout(timer);
      if (recorder) {
        recorder.onstop = null;
        recorder.onerror = null;
        if (recorder.state !== "inactive") recorder.stop();
      }
      stream?.getTracks().forEach(track => track.stop());
      cancel.current = null;
    }
    function fail() {
      cleanup();
      setBusy(false);
      setMessage("No se pudo generar el video. Prueba en un navegador con grabación de video habilitada.");
    }
    try {
      const mime = ["video/mp4", "video/webm;codecs=vp8", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
      if (!mime) throw new Error();
      drawScene(surface, scenes[0], warm);
      stream = surface.captureStream(24);
      recorder = new MediaRecorder(stream, { mimeType: mime });
      const chunks: Blob[] = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = fail;
      recorder.onstop = () => {
        cleanup();
        setBusy(false);
        if (!chunks.length) return setMessage("El navegador devolvió un video vacío.");
        setExt(mime.includes("mp4") ? "mp4" : "webm");
        setUrl(URL.createObjectURL(new Blob(chunks, { type: mime })));
        setMessage("Video listo para revisar y descargar.");
      };
      cancel.current = cleanup;
      setBusy(true);
      setUrl("");
      setMessage("Generando video. Mantén esta pestaña visible.");
      recorder.start();
      const start = performance.now();
      function frame() {
        if (document.hidden) return fail();
        const index = Math.floor((performance.now() - start) / 3000);
        if (index >= scenes.length) return recorder?.stop();
        drawScene(surface!, scenes[index], warm);
        timer = setTimeout(frame, 100);
      }
      frame();
    } catch { fail(); }
  }

  return <section className="trailer-workspace">
    <div className="outline-card"><fieldset disabled={busy}>
      <label>Sinopsis<textarea rows={4} readOnly={scenes.length > 0} aria-describedby="synopsis-help" maxLength={480} value={synopsis} onChange={e => {
        setSynopsis(e.target.value); setScenes([]); reset();
      }} /></label>
      <small id="synopsis-help">{scenes.length ? "El guion ya está creado. Puedes editar cada escena más abajo." : "El título abre el video. Cada frase de la sinopsis se convierte en una escena."} · {synopsis.length}/480</small>
      {scenes.length > 0 ? <button type="button" className="secondary-button" onClick={() => {
        if (window.confirm("¿Volver a editar la sinopsis? Se descartarán los cambios del guion y el video generado.")) {
          setScenes([]); reset();
        }
      }}>Volver a editar la sinopsis</button> : <button type="button" disabled={!synopsis.trim()} onClick={() => {
        reset();
        setScenes([bookTitle, ...(synopsis.trim().match(/[^.!?。！？]+[.!?。！？]*|[.!?。！？]+/gu) ?? [synopsis]).map(s => s.trim()).filter(Boolean)]);
      }}>Aprobar sinopsis y crear guion</button>}
    </fieldset></div>
    {scenes.length > 0 && <>
      <div className="outline-card"><fieldset disabled={busy}>
        <legend>Guion gráfico</legend>
        <p>Revisa el texto que aparecerá en pantalla. Cada escena dura tres segundos.</p>
        {scenes.map((scene, i) => <label key={i}>Escena {i + 1} · {i * 3}–{(i + 1) * 3} s<textarea rows={2} value={scene} maxLength={480} onChange={e => {
          reset(); setScenes(scenes.map((s, n) => n === i ? e.target.value : s));
        }} /></label>)}
      </fieldset></div>
      <div className="outline-card"><fieldset disabled={busy}>
        <legend>Formato y exportación</legend>
        <div className="trailer-options"><label>Estilo visual<select value={warm ? "warm" : "dark"} onChange={e => { reset(); setWarm(e.target.value === "warm"); }}>
          <option value="dark">Nocturno</option><option value="warm">Editorial</option>
        </select></label>
        <label>Orientación<select value={vertical ? "portrait" : "landscape"} onChange={e => { reset(); setVertical(e.target.value === "portrait"); }}>
          <option value="landscape">Horizontal · 1920 × 1080</option><option value="portrait">Vertical · 1080 × 1920</option>
        </select></label>
        </div>
        <p>{scenes.length} escenas · {scenes.length * 3} segundos · Video sin audio · Generación local gratuita</p>
        <label className="niche-checkbox"><input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)} /> Apruebo el guion y el formato</label>
        <button type="button" disabled={!approved || scenes.some(s => !s.trim())} onClick={render}>{busy ? "Generando…" : "Generar video"}</button>
        {scenes.some(s => !s.trim()) && <small>Completa el texto de las escenas vacías para generar el video.</small>}
      </fieldset>
      <canvas ref={canvas} width={vertical ? 1080 : 1920} height={vertical ? 1920 : 1080} hidden />
      <p role="status">{message}</p>
      {url && <><h2>Video generado</h2><video src={url} controls style={{ maxWidth: "100%", maxHeight: "55vh" }} /><p><a href={url} download={bookTitle + "-trailer." + ext}>Descargar {ext.toUpperCase()}</a></p></>}
    </div></>}
  </section>;
}
