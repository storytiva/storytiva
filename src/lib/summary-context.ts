// Construct the outbound payload explicitly: only the approved text belongs here.
export function summaryContext(passage: unknown, notes: unknown) {
  if (typeof passage !== "string" || !passage.trim() || passage.length > 8000 ||
      !Array.isArray(notes) || notes.length > 5 ||
      !notes.every(note => typeof note === "string" && note.trim() && note.length <= 2000)) return null;
  return { passage, notes: notes as string[] };
}
