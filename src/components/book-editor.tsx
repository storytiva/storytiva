"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import { SelectionSummary } from "@/components/selection-summary";
import { ProjectMemory } from "@/components/project-memory";
import type { MemoryCard, MemoryOrigin } from "@/lib/project-memory";
import type { AiQuota } from "@/lib/ai/types";
import type { Editor } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";
import { WritingResume, type ResumeContext } from "@/components/writing-resume";
import StarterKit from "@tiptap/starter-kit";
import { readDraft, removeDraft, writeDraft } from "@/lib/draft-cache";
import { VersionHistory } from "@/components/version-history";
import { IdeasInbox } from "@/components/ideas-inbox";
import { ChapterNavigator, type ChapterItem } from "@/components/chapter-navigator";

type NodeData = { id: string; title: string; content: Record<string, unknown>; revision: number };
type Props = { aiQuota: AiQuota | null; cards: MemoryCard[]; initialMemory?: string; memoryUnavailable: boolean; bookId: string; bookTitle: string; language: string; node: NodeData; chapters: ChapterItem[]; archivedChapters: ChapterItem[]; chapterPositions: Record<string, number>; initialCursor: number; resumeContext: ResumeContext; saveNextStepAction: (previous: string, data: FormData) => Promise<string>; isSavedChapter: boolean };

export function BookEditor({ aiQuota, cards, initialMemory, memoryUnavailable, bookId, bookTitle, language, node, chapters, archivedChapters, chapterPositions, initialCursor, resumeContext, saveNextStepAction, isSavedChapter }: Props) {
  const router = useRouter();
  const [revision, setRevision] = useState(node.revision);
  const [status, setStatus] = useState("Guardado");
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);
  const exportDescriptionId = useId();
  const [conflict, setConflict] = useState<Record<string, unknown> | null>(null);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [memory, setMemory] = useState<{ origin: MemoryOrigin | null } | null>(null);
  const [summary, setSummary] = useState<MemoryOrigin | null>(null);
  const [memoryNotice, setMemoryNotice] = useState("");
  function showOrigin(current: Editor, card: MemoryCard) {
    const doc = current.state.doc;
    let from = card.start_pos, to = card.end_pos;
    if (to > doc.content.size || doc.textBetween(from, to, "\n") !== card.excerpt) {
      const matches: number[] = [];
      doc.descendants((node, pos) => {
        if (!node.isTextblock) return;
        const text = node.textBetween(0, node.content.size, "", "\ufffc");
        let at = text.indexOf(card.excerpt);
        while (at >= 0) {
          matches.push(pos + 1 + at);
          at = text.indexOf(card.excerpt, at + 1);
        }
        return false;
      });
      if (matches.length !== 1) {
        setMemoryNotice("El fragmento cambió o aparece varias veces. Consulta la cita original en la ficha.");
        setMemory({ origin: null });
        return;
      }
      from = matches[0]; to = from + card.excerpt.length;
    }
    setMemoryNotice(""); setMemory(null);
    current.chain().focus().setTextSelection({ from, to }).scrollIntoView().run();
  }
  const savedRevision = useRef(node.revision);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveInFlight = useRef<Promise<boolean> | null>(null);
  const lastSavedContent = useRef(JSON.stringify(node.content));
  const latestEditorContent = useRef(JSON.stringify(node.content));
  const positionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editor = useEditor({
    extensions: [StarterKit],
    content: node.content,
    immediatelyRender: false,
    editorProps: { attributes: { class: "manuscript-editor", "aria-label": "Manuscript editor" } },
    onCreate: ({ editor: current }) => {
      const source = cards.find(card => card.id === initialMemory && card.node_id === node.id);
      if (source) { showOrigin(current, source); return; }
      if (initialCursor <= 0) return;
      const { doc, tr } = current.state;
      const position = Math.min(initialCursor, doc.content.size);
      const selection = Selection.near(doc.resolve(position), -1);
      current.view.dispatch(tr.setSelection(selection).setMeta("restore-writing-position", true));
    },
    onUpdate: ({ editor: current }) => {
      const content = current.getJSON();
      latestEditorContent.current = JSON.stringify(content);
      setHasUnsavedEdits(true);
      setStatus("Guardando…");
      // eslint-disable-next-line react-hooks/purity -- runs in the editor's update handler, not during render.
      void writeDraft({ nodeId: node.id, revision: savedRevision.current, content, updatedAt: Date.now() });
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => { saveTimer.current = null; void save(content); }, 900);
    },
    onSelectionUpdate: ({ editor: current, transaction }) => {
      if (transaction.getMeta("restore-writing-position")) return;
      const pos = current.state.selection.from;
      if (positionTimer.current) clearTimeout(positionTimer.current);
      positionTimer.current = setTimeout(() => {
        positionTimer.current = null;
        void fetch(`/api/books/${bookId}/position`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nodeId: node.id, cursorPosition: pos }) });
      }, 700);
    },
  });

  const save = useCallback(async (content: Record<string, unknown>, recover = false): Promise<boolean> => {
    const serialized = JSON.stringify(content);
    if (saveInFlight.current) {
      const previousSucceeded = await saveInFlight.current;
      if (!previousSucceeded) return false;
    }
    if (!recover && serialized === lastSavedContent.current) {
      if (serialized === latestEditorContent.current) {
        setHasUnsavedEdits(false);
        setStatus("Guardado");
      }
      return true;
    }

    const operation = (async (): Promise<boolean> => {
      setStatus("Guardando…");
      try {
        const response = await fetch(`/api/nodes/${node.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, expectedRevision: savedRevision.current, recover }),
        });
        if (response.status === 409) {
          setConflict(content);
          setStatus("Hay otra versión guardada");
          return false;
        }
        if (!response.ok) {
          setStatus("No se pudo guardar. El borrador sigue en este dispositivo.");
          return false;
        }
        const result = await response.json() as { revision: number };
        savedRevision.current = result.revision;
        lastSavedContent.current = serialized;
        setRevision(result.revision);
        // An older save must not clear the warning or recovery copy for a newer edit.
        if (recover || serialized === latestEditorContent.current) {
          setHasUnsavedEdits(false);
          setStatus("Guardado");
          setRecoveryReady(false);
          setConflict(null);
          await removeDraft(node.id);
        }
        return true;
      } catch {
        setStatus("Sin conexión. El borrador sigue en este dispositivo.");
        return false;
      }
    })();

    saveInFlight.current = operation;
    const succeeded = await operation;
    if (saveInFlight.current === operation) saveInFlight.current = null;
    return succeeded;
  }, [node.id]);

  useEffect(() => {
    let active = true;
    void readDraft(node.id).then((draft) => {
      if (active && draft && draft.updatedAt > Date.now() - 30 * 24 * 60 * 60 * 1000) {
        setConflict(draft.content as Record<string, unknown>);
        setRecoveryReady(true);
        setStatus("Hay un borrador local pendiente");
      }
    }).catch(() => undefined);
    return () => { active = false; if (saveTimer.current) clearTimeout(saveTimer.current); if (positionTimer.current) clearTimeout(positionTimer.current); };
  }, [node.id]);

  const openChapter = async (chapterId: string, memoryId?: string) => {
    if (chapterId === node.id || !editor) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (!await save(editor.getJSON())) return;
    if (positionTimer.current) clearTimeout(positionTimer.current);
    const currentPosition = editor.state.selection.from;
    const targetPosition = chapterPositions[chapterId] ?? 0;
    try {
      const saveCurrentPosition = await fetch(`/api/books/${bookId}/position`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nodeId: node.id, cursorPosition: currentPosition }) });
      if (!saveCurrentPosition.ok) throw new Error("position");
      const activateChapter = await fetch(`/api/books/${bookId}/position`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nodeId: chapterId, cursorPosition: targetPosition }) });
      if (!activateChapter.ok) throw new Error("position");
      router.push(`/books/${bookId}?node=${encodeURIComponent(chapterId)}${memoryId ? "&memory=" + encodeURIComponent(memoryId) : ""}`);
    } catch {
      setStatus("No se pudo guardar la posición del capítulo.");
    }
  };

  const recover = async () => {
    if (conflict && await save(conflict, true)) window.location.reload();
  };
  const copyDraft = async () => {
    if (!conflict) return;
    await navigator.clipboard.writeText(JSON.stringify(conflict, null, 2));
    setStatus("Borrador copiado como JSON");
  };

  const exportingWithoutDraft = hasUnsavedEdits || Boolean(conflict);
  const exportSuffix = exportingWithoutDraft ? " · versión guardada" : "";

  return <div className="book-workspace"><ChapterNavigator bookId={bookId} language={language} chapters={chapters} archivedChapters={archivedChapters} activeChapterId={node.id} onOpenChapter={openChapter}/><section className="editor-layout"><div className="editor-heading"><div><p className="eyebrow">{bookTitle}</p><h1>{node.title}</h1></div><span className="save-status" role="status">{status}</span></div>{conflict && <aside className="conflict-panel"><strong>{recoveryReady ? "Se encontró un borrador en este dispositivo." : "Este capítulo cambió en otra sesión."}</strong><p>Puedes guardar el borrador como nueva revisión; la versión de la nube quedará registrada para recuperación.</p><div className="button-row"><button type="button" onClick={recover}>Recuperar mi borrador</button><button className="secondary-button" type="button" onClick={copyDraft}>Copiar borrador</button><button className="secondary-button" type="button" onClick={() => { setConflict(null); setRecoveryReady(false); setStatus("La versión de la nube se conserva"); }}>Usar versión guardada</button></div></aside>}<WritingResume
    key={bookId}
    context={resumeContext}
    saveAction={saveNextStepAction}
    onContinue={() => { editor?.commands.focus(); }}
    editorReady={Boolean(editor)}
    isSavedChapter={isSavedChapter}
  /><div className="editor-toolbar"><span>Revisión {revision}</span><span>·</span><span>El contenido se guarda automáticamente</span><button type="button" className="secondary-button ideas-button" onClick={() => setIdeasOpen(true)}>Ideas sueltas</button><button type="button" className="secondary-button history-button" onClick={() => setHistoryOpen(true)}>Historial</button><button type="button" className="secondary-button" onClick={() => { setMemoryNotice(""); setMemory({ origin: null }); }}>Memoria del proyecto</button>
    <button type="button" className="secondary-button" onMouseDown={e => e.preventDefault()} onClick={() => {
      if (!editor) return;
      const { from, to } = editor.state.selection;
      const excerpt = editor.state.doc.textBetween(from, to, "\n");
      if (!excerpt.trim() || excerpt.length > 2000) { setMemoryNotice("Selecciona entre 1 y 2000 caracteres del capítulo."); return; }
      setMemoryNotice(""); setMemory({ origin: { start_pos: from, end_pos: to, excerpt } });
    }}>Guardar en memoria</button>{aiQuota && <button type="button" className="secondary-button" onMouseDown={e => e.preventDefault()} onClick={() => {
      if (!editor) return;
      const { from, to } = editor.state.selection;
      const excerpt = editor.state.doc.textBetween(from, to, "\n");
      if (!excerpt.trim() || excerpt.length > 8000) { setMemoryNotice("Selecciona un pasaje de hasta 8000 caracteres para resumir."); return; }
      setMemoryNotice(""); setSummary({ start_pos: from, end_pos: to, excerpt });
    }}>Resumir selección</button>}<details className="export-menu"><summary>Exportar</summary><div>
      <p id={exportDescriptionId} role="status" className={exportingWithoutDraft ? "export-warning" : undefined}>
        {exportingWithoutDraft
          ? "Hay cambios sin guardar. La descarga no los incluye: solo contiene la última versión guardada."
          : "La descarga contiene la última versión guardada del libro, no los borradores locales."}
      </p>
      <a aria-describedby={exportDescriptionId} href={`/api/books/${bookId}/export?format=md`}>Markdown (.md){exportSuffix}</a>
      <a aria-describedby={exportDescriptionId} href={`/api/books/${bookId}/export?format=docx`}>Word (.docx){exportSuffix}</a>
    </div></details></div>{memoryNotice && <p role="status">{memoryNotice}</p>}
    {summary && aiQuota && <SelectionSummary key={JSON.stringify(summary)} bookId={bookId} aiQuota={aiQuota} passage={summary.excerpt} cards={cards}
      close={() => setSummary(null)} insert={text => {
        if (!editor || conflict || summary.end_pos > editor.state.doc.content.size ||
          editor.state.doc.textBetween(summary.start_pos, summary.end_pos, "\n") !== summary.excerpt) return false;
        return editor.chain().focus().insertContentAt(summary.end_pos, { type: "text", text: " " + text }).run();
      }} />}
    {memory && <ProjectMemory key={JSON.stringify(memory)} bookId={bookId} nodeId={node.id} origin={memory.origin} cards={cards}
      chapters={chapters} unavailable={memoryUnavailable} close={() => setMemory(null)}
      visit={card => { if (editor && card.node_id === node.id) showOrigin(editor, card); else void openChapter(card.node_id, card.id); }} />}
    <div className="editor-paper"><EditorContent editor={editor}/></div>{ideasOpen && <IdeasInbox bookId={bookId} onClose={() => { setIdeasOpen(false); router.refresh(); }} onInsertIdea={async (body) => { if (!editor) return false; editor.chain().focus("end").insertContent({ type: "paragraph", content: [{ type: "text", text: body }] }).run(); if (saveTimer.current) clearTimeout(saveTimer.current); saveTimer.current = null; return save(editor.getJSON()); }}/>}{historyOpen && <VersionHistory nodeId={node.id} currentContent={editor?.getJSON() ?? node.content} beforeCheckpoint={async () => editor ? save(editor.getJSON()) : false} onClose={() => setHistoryOpen(false)} onRestored={() => window.location.reload()}/>}</section></div>;
}
