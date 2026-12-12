# Cobertura independiente de Storytiva

| ID | Recorrido | Qué valida |
| --- | --- | --- |
| ST-R01 | Guardado fallido → recarga → recuperación | El borrador local reaparece, solo se aplica al pedir recuperar y persiste tras recargar. El fixture no comprueba el historial real en Postgres. |
| ST-R02 | Dos contextos editan el mismo capítulo | La revisión obsoleta avisa y no sobrescribe la guardada en el otro contexto. |
| ST-R03 | Editar → esperar Guardado → descargar Markdown | El archivo descargado tiene el título, el capítulo y los párrafos en el orden previsto. |
| ST-X01 | Exportar Markdown con borrador local pendiente | Reproduce una descarga que excluye el borrador sin aviso específico al exportar. Deuda conocida, no aprobada. |
| ST-X02 | Descargar cubiertas de 101 y 102 páginas | Compara dimensiones reales de los PDF con el redondeo descrito por KDP. Deuda conocida; no demuestra rechazo en KDP. |
| ST-V01 | Inicio público a 320 y 1280 px | CTA completo, sin desbordamiento horizontal, activo por teclado y ruta de acceso correcta. Dos casos y captura por tamaño; no es un dispositivo físico ni comparación de píxeles. |

La suite existente en `qa/browser` mantiene el recorrido de cinco pasos, la selección y el consentimiento de IA, propuestas y cuota simuladas, licencia simulada, inicio público y cubiertas base. No se duplica esa batería. Quedan fuera de esta tanda Word/EPUB de extremo a extremo, restauración del historial mediante Postgres real, flujos comerciales reales, importación larga y Safari físico.

Consulta el [reporte inicial](reportes/2026-12-12-exploracion-inicial.md) para las observaciones y los pasos.
