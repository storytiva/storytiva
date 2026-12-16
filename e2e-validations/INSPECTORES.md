# Storytiva: guía para inspectores independientes

Valida el candidato exacto antes de recomendar revisión humana. Una persona decide si se publica y registra cualquier excepción. No apruebes ni mezcles tus propios cambios; no cambies el producto durante la inspección. Si el candidato falla, conserva la evidencia inicial y abre un hallazgo antes de corregir o actualizar una prueba.

## 1. Ejecutar la regresión determinística

Desde la raíz, con Node 22.17.1 o posterior compatible y Chromium:

```sh
npm ci
npx playwright install --with-deps --only-shell chromium
npm test
npm run test:browser
npm run e2e:validations
```

En local, si ya hay un Chromium compatible, se puede indicar con `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. No correr ambas suites de navegador en paralelo: comparten los puertos de loopback 3147/3148. El runner inicia Next y servicios locales de Auth, almacenamiento y proveedor simulado; cada caso reinicia sus datos. Nunca apunta a producción, nunca usa una cuenta, un manuscrito, correo, credencial o proveedor real ni hace compras.

Conserva el SHA, los comandos, la versión de navegador/Node, sistema, fechas, idioma, tamaños, resultado inicial y enlace al HTML. En CI, busca el artefacto `storytiva-independent-validations`. Las capturas son evidencia y los controles de geometría son determinísticos; no hay baselines píxel a píxel aprobadas. Un fallo esperado **no es un aprobado del producto**; conserva su ID visible. Si pasa tras un arreglo, quita la marca, vuelve a ejecutar y enlaza la evidencia. Nunca marques fallos nuevos como esperados para poner CI en verde.

## 2. Explorar aparte, por riesgo

Después de la regresión, reserva 30 minutos si se solicita una sesión formal. Anota inicio, fin, área y preguntas. Prioriza un cambio concreto: borrador local al perder conexión, conflicto entre sesiones, archivo de exportación tras salvar, o coherencia entre formato y cubierta. Amplía con teclado y móvil cuando cambie la interfaz. Verifica la descarga real y su contenido además del mensaje de éxito. Los servicios simulados no cubren RLS ni credenciales reales, correos de acceso, cuotas/cobro de Storytiva Cloud ni la aceptación de Amazon. RLS se valida por separado con los checks de Postgres existentes. KDP Print Previewer requiere una revisión autorizada de un borrador, sin publicar.

## 3. Capturar y convertir hallazgos en pruebas

Reproduce con datos sintéticos. Anota pasos, esperado, observado, frecuencia, impacto y evidencia. Añade un caso estable en esta carpeta si protege un riesgo nuevo; evita duplicar `qa/browser`. Separa fallos confirmados, mejoras y riesgos sin verificar. Actualiza [cobertura](COBERTURA.md) y deja un [reporte](reportes/PLANTILLA.md). Recomienda «listo para revisión humana», «no listo» o «evidencia insuficiente», indicando si el alcance es escritura, exportación, cubierta o todo el candidato.
