# Storytiva · Exploración inicial y regresión independiente

12 de diciembre de 2026 UTC (noche del 11 en Bogotá). Base `e323684f276b2c7d5df74cc4a4865f350c535eab`. Se exploró el navegador contra Next local, con las rutas de la aplicación y los servicios simulados del repo. Linux, Node 24.24.0, Chromium 158.0.8127.0. No fue una sesión formal de 30 minutos ni una prueba contra producción.

## Hallazgos reproducidos

| ID / prioridad sugerida | Cómo reproducir con un libro de prueba | Esperado | Observado |
| --- | --- | --- | --- |
| ST-X01 / alta · exportación | Mantener la página y la descarga accesibles, pero bloquear únicamente el guardado del capítulo. Escribir una línea, esperar el aviso de que el borrador sigue en el dispositivo y elegir Exportar → Markdown. Abrir el archivo. | Exportar el contenido visible o impedir la descarga / avisar expresamente que solo se exportará la última revisión guardada. | El Markdown se descarga con la revisión anterior y omite la línea nueva. El editor sí avisa del problema de conexión; **el menú de exportación no avisa qué versión descarga**. No se observó pérdida del borrador; ST-R01 verificó que se puede recuperar. |
| ST-X02 / media · cubierta | En Portada → Tapa blanda KDP, elegir 6 × 9 pulgadas, blanco/tinta negra, descargar un PDF con 101 páginas de interior y repetir con 102. Comparar el ancho de la página PDF. | Mismo ancho si la cubierta sigue el recuento que usa KDP: KDP redondea el interior impar al siguiente par. | 101: **898.380 pt**; 102: **898.5384 pt**. La diferencia es **0.1584 pt** (≈ 0.056 mm). No se probó Amazon ni se observó un rechazo. |

Fuente para el recuento: [KDP, Save Your Manuscript File](https://kdp.amazon.com/en_US/help/topic/G202145060). Para una cubierta real de interior impar, cotejar primero con la [plantilla oficial](https://kdp.amazon.com/cover-calculator) y después en Print Previewer, sin publicar. Para exportar, esperar «Guardado» o recuperar el borrador antes de descargar.

## Evidencia

- `npm run e2e:validations`: cinco controles pasaron y dos fallos de producto (ST-X01 y ST-X02) ocurrieron tal como se esperaba. El código marca esos dos como esperados solo después de verificar las precondiciones; no representan flujos aprobados. El HTML conserva el Markdown sintético, las medidas de PDF y las dos capturas del inicio.
- `npm test`: 33/33 pruebas de código pasaron. `npm run test:browser`: 16/16 pruebas existentes de navegador pasaron por separado, con los mismos servicios simulados.
- No se utilizaron datos personales, claves, IA real, cuentas de producción ni servicios de pago. No es evidencia de RLS en Supabase real, de fidelidad en dispositivos físicos ni de la aceptación de KDP.

## Recomendación

Priorizar el aviso o bloqueo de exportación cuando el guardado no haya concluido. No dar por validada la cubierta de interior impar hasta contrastarla con KDP. Mantener ambos casos visibles para la revisión humana. GitHub Actions debe confirmar el comando y la disponibilidad del artefacto al abrir el PR.
