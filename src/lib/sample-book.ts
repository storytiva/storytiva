// The example book a new author can open to see the five steps with something already in them.
// Everything here is plain text: the tour works with the AI switched off.

export const SAMPLE_TITLE = "Ejemplo · Un huerto en el balcón";

const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

export const SAMPLE_FIRST_CHAPTER = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Por qué empezar pequeño" }] },
    paragraph("Este es un libro de ejemplo. Puedes escribir aquí, cambiar el texto o borrarlo: Storytiva lo guarda solo mientras escribes."),
    paragraph("Un balcón con cuatro horas de sol alcanza para hierbas, lechugas y tomates cherry. Este capítulo ayuda a elegir las tres primeras macetas sin gastar de más."),
    paragraph("Prueba a seleccionar un párrafo: verás las acciones del editor. Abre el historial para ver cómo cada versión queda guardada."),
  ],
};

export function sampleOutline(newId: () => string = () => crypto.randomUUID()) {
  return [
    { id: newId(), title: "Sol, viento y macetas", summary: "Cómo medir la luz del balcón y elegir recipientes que no se vuelquen." },
    { id: newId(), title: "Tierra y riego sin complicarse", summary: "Una mezcla de sustrato sencilla y un calendario de riego por estación." },
    { id: newId(), title: "Tu primera cosecha", summary: "Qué sembrar primero, cuándo cosechar y cómo llevar un registro." },
  ];
}

export type TourStep = { id: string; title: string; text: string; path?: string };

/** The guided tour: an introduction and one stop per journey step, in the journey's order. */
export const TOUR_STEPS: TourStep[] = [
  { id: "intro", title: "Así se hace un libro en Storytiva", text: "Este libro de ejemplo ya tiene un capítulo escrito y un esquema. Te mostramos los cinco pasos que ves arriba; puedes saltar el recorrido cuando quieras." },
  { id: "niche", title: "1. Nicho y mercado", text: "Antes de escribir, guarda libros comparables de Amazon y tus notas sobre el público. Todo queda dentro del libro.", path: "/niche" },
  { id: "outline", title: "2. Esquema", text: "Arma los capítulos con plantillas y conviértelos en borradores. Funciona sin IA: las plantillas no la necesitan.", path: "/outline" },
  { id: "writing", title: "3. Escritura", text: "Estás aquí. El editor guarda mientras escribes, conserva versiones y te deja exportar en Word o Markdown." },
  { id: "format", title: "4. Formato e impresión", text: "Elige el tamaño de KDP, revisa márgenes y prepara el PDF interior o el EPUB.", path: "/formatter" },
  { id: "cover", title: "5. Portada", text: "Diseña la portada del ebook o la cubierta completa de tapa blanda, con lomo y sangrado calculados.", path: "/cover" },
];
