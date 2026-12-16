# Storytiva · Revalidación de exportación y cubierta

15 de diciembre de 2026, hora de Bogotá. Referencias: `main` en `e323684` y suite independiente original en `0ea14c7`. Pruebas locales con Linux, Node 24.24.0, Chromium 158.0.8127.0 y servicios simulados. Solo datos sintéticos.

| Caso | Qué cambió y cómo comprobarlo |
| --- | --- |
| ST-X01 · Word y Markdown | Antes del fix, los dos formatos fallaron la aserción del aviso. Con el fix, al interrumpir el guardado, Exportar indica que el archivo no contiene los cambios pendientes y ofrece descargar la versión guardada. La revisión previa conserva los párrafos de control. Al recuperar el borrador y guardar, se descarga con el párrafo nuevo; Word se verifica abriendo el XML del archivo descargado. También se cubren el conflicto entre sesiones, una edición nueva durante un guardado anterior y el menú de Word a 320 px. |
| ST-X02 · Cubierta de tapa blanda | Tras el fix, en 6 × 9 y papel blanco, los PDF de 101/102 miden 898.5384 pt de ancho; los de 79/80, 894.9744 pt. Las alturas coinciden en cada par. Solo cambia la geometría; se mantiene la regla de Storytiva de no dibujar texto de lomo si se ingresan menos de 80 páginas. |
| ST-R04 · EPUB | Editar un capítulo y esperar Guardado, abrir Formato y descargar el EPUB. La vista previa y el XHTML descargado contienen los párrafos de prueba en orden y conservan caracteres especiales. El EPUB contiene `mimetype` como primera entrada ZIP sin compresión. El servicio simulado devuelve el conteo exacto de capítulos solicitado por Formato. No requiere proveedor externo. |

## Cómo volver a correrlo

```sh
npm test
npm run typecheck
npm run test:browser
npm run e2e:validations
```

Corre las dos suites de navegador por separado: usan los mismos puertos locales. No se probaron EPUB con borrador pendiente, un lector físico, KDP Print Previewer ni producción. La geometría se contrastó con la [regla de recuento de KDP](https://kdp.amazon.com/en_US/help/topic/G202145060); no se envió ningún archivo a Amazon. La suite independiente queda en el flujo de QA del PR con artefacto HTML para revisión humana.
