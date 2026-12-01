export const memoryKinds = ["concepto", "persona", "término", "decisión", "fuente"] as const;
export type MemoryOrigin = { excerpt: string; start_pos: number; end_pos: number };
export type MemoryCard = MemoryOrigin & { id: string; node_id: string; kind: string; body: string; revision: number };
