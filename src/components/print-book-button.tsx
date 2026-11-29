"use client";

export function PrintBookButton() {
  return <button type="button" onClick={() => window.print()}>Imprimir o guardar PDF</button>;
}
