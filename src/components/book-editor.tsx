"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";
import { WritingResume, type ResumeContext } from "@/components/writing-resume";
import StarterKit from "@tiptap/starter-kit";
import { readDraft, removeDraft, writeDraft } from "@/lib/draft-cache";
import { VersionHistory } from "@/components/version-history";
import { IdeasInbox } from "@/components/ideas-inbox";
import { ChapterNavigator, type ChapterItem } from "@/components/chapter-navigator";

type NodeData = { id: string; title: string; content: Record<string, unknown>; revision: number };
type Props = { bookId: string; bookTitle: string; language: string; node: NodeData; chapters: ChapterItem[]; archivedChapters: ChapterItem[]; chapterPositions: Record<string, number>; initialCursor: number; resumeContext: ResumeContext; saveNextStepAction: (previous: string, data: FormData) => Promise<string>; isSavedChapter: boolean };

export function BookEditor({ bookId, bookTitle, language, node, chapters, archivedChapters, chapterPositions, initialCursor, resumeContext, saveNextStepAction, isSavedChapter }: Props) {
  const router = useRouter();
  const [revision, setRevision] = useState(node.revision);
  const [status, setStatus] = useState("Guardado");
  const [conflict, setConflict] = useState<Record<string, unknown> | null>(null);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const savedRevision = useRef(node.revision);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveInFlight = useRef<Promise<boolean> | null>(null);
  const lastSavedContent = useRef(JSON.stringify(node.content));
  const positionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editor = useEditor({
    extensions: [StarterKit],
    content: node.content,
    immediatelyRender: false,
    editorProps: { attributes: { class: "manuscript-editor", "aria-label": "Manuscript editor" } },
    onCreate: ({ editor: current }) => {
      if (initialCursor <= 0) return;
      const { doc, tr } = current.state;
      const position = Math.min(initialCursor, doc.content.size);
      const selection = Selection.near(doc.resolve(position), -1);
      current.view.dispatch(tr.setSelection(selection).setMeta("restore-writing-position", true));
    },
    onUpdate: ({ editor: current }) => {
      const content = current.getJSON();
      setStatus("Guardando…");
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
    if (!recover && serialized === lastSavedContent.current) return true;

    if (saveInFlight.current) {
      const previousSucceeded = await saveInFlight.current;
      if (!previousSucceeded) return false;
      if (!recover && serialized === lastSavedContent.current) return true;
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
        setStatus("Guardado");
        setRecoveryReady(false);
        setConflict(null);
        await removeDraft(node.id);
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

  const openChapter = async (chapterId: string) => {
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
      router.push(`/books/${bookId}?node=${encodeURIComponent(chapterId)}`);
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

  return <div className="book-workspace"><ChapterNavigator bookId={bookId} language={language} chapters={chapters} archivedChapters={archivedChapters} activeChapterId={node.id} onOpenChapter={openChapter}/><section className="editor-layout"><div className="editor-heading"><div><p className="eyebrow">{bookTitle}</p><h1>{node.title}</h1></div><span className="save-status" role="status">{status}</span></div>{conflict && <aside className="conflict-panel"><strong>{recoveryReady ? "Se encontró un borrador en este dispositivo." : "Este capítulo cambió en otra sesión."}</strong><p>Puedes guardar el borrador como nueva revisión; la versión de la nube quedará registrada para recuperación.</p><div className="button-row"><button type="button" onClick={recover}>Recuperar mi borrador</button><button className="secondary-button" type="button" onClick={copyDraft}>Copiar borrador</button><button className="secondary-button" type="button" onClick={() => { setConflict(null); setRecoveryReady(false); setStatus("La versión de la nube se conserva"); }}>Usar versión guardada</button></div></aside>}<WritingResume
    key={bookId}
    context={resumeContext}
    saveAction={saveNextStepAction}
    onContinue={() => { editor?.commands.focus(); }}
    editorReady={Boolean(editor)}
    isSavedChapter={isSavedChapter}
  /><div className="editor-toolbar"><span>Revisión {revision}</span><span>·</span><span>El contenido se guarda automáticamente</span><button type="button" className="secondary-button ideas-button" onClick={() => setIdeasOpen(true)}>Ideas sueltas</button><button type="button" className="secondary-button history-button" onClick={() => setHistoryOpen(true)}>Historial</button><details className="export-menu"><summary>Exportar</summary><div><a href={`/api/books/${bookId}/export?format=md`}>Markdown (.md)</a><a href={`/api/books/${bookId}/export?format=docx`}>Word (.docx)</a></div></details></div><div className="editor-paper"><EditorContent editor={editor}/></div>{ideasOpen && <IdeasInbox bookId={bookId} onClose={() => { setIdeasOpen(false); router.refresh(); }} onInsertIdea={async (body) => { if (!editor) return false; editor.chain().focus("end").insertContent({ type: "paragraph", content: [{ type: "text", text: body }] }).run(); if (saveTimer.current) clearTimeout(saveTimer.current); saveTimer.current = null; return save(editor.getJSON()); }}/>}{historyOpen && <VersionHistory nodeId={node.id} currentContent={editor?.getJSON() ?? node.content} beforeCheckpoint={async () => editor ? save(editor.getJSON()) : false} onClose={() => setHistoryOpen(false)} onRestored={() => window.location.reload()}/>}</section></div>;
}
