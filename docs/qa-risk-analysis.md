# QA basado en riesgo

El alcance cubre lo que ya existe en Storytiva. P0 identifica pérdida o exposición de datos. P1 identifica un flujo principal bloqueado o un respaldo incorrecto. La probabilidad es una estimación cualitativa basada en la frecuencia de uso y en los estados que combina cada flujo, sin datos de producción.

| Prioridad | Flujo y fallo | Impacto / probabilidad | Cobertura |
| --- | --- | --- | --- |
| P0 | Acceso a otro libro, ideas, historial o posición | Crítico / media | PostgreSQL con dos identidades y RLS real. Verificar también login, expiración y descargas entre cuentas en navegador. |
| P0 | Autoguardado pisa una revisión más nueva o pierde cambios sin conexión | Crítico / alta | PostgreSQL comprueba revisión obsoleta y conservación del texto. Navegador para IndexedDB, red lenta y concurrencia real. |
| P0 | Recuperar un borrador o restaurar una versión reemplaza texto sin respaldo | Crítico / media | PostgreSQL comprueba contenido, revisión, hito y copia anterior. Navegador para abrir historial y elegir la versión. |
| P0 | Archivar deja el libro sin capítulos activos o pierde el manuscrito | Alto / media | PostgreSQL comprueba último capítulo, archivo repetido, cambio de posición activa y restauración del texto. |
| P1 | Cambiar de capítulo pierde el cursor o altera el orden | Alto / media | PostgreSQL comprueba inicialización, reordenamiento y cursor al archivar. Navegador para reanudar tras recarga. |
| P1 | Una idea desaparece o se duplica al insertarla | Alto / media | PostgreSQL comprueba ciclo bandeja/archivo. Navegador para inserción, fallo parcial y reintento. |
| P1 | La exportación devuelve un archivo corrupto, incompleto o con formato alterado | Alto / media | Node comprueba Markdown, orden, Unicode, anexos y estructura ZIP de Word. Navegador y Word para descarga y apertura. |
| P1 | El enlace de acceso o la creación del libro bloquea el inicio | Alto / media | PostgreSQL comprueba creación inicial. Navegador para correo, callback y sesión real. |

## Ejecución

- Ejecutar `npm test` con Node 22.17 o posterior. Las pruebas de exportación no necesitan instalar dependencias ni conectarse a Supabase.
- GitHub Actions aplica todas las migraciones a un PostgreSQL desechable y ejecuta `qa/database.sql`. El archivo `qa/postgres-auth.sql` simula la identidad que proporciona Supabase para probar RLS y las funciones SQL. El entorno queda aislado de cualquier proyecto real.
- Revisar los dos jobs del workflow **QA** antes de integrar cambios de este alcance.

## Regresión en navegador

Usar un proyecto de prueba y dos cuentas. Crear un libro en español y otro en inglés con datos desechables.

1. Entrar por enlace, cerrar sesión e intentar abrir un libro y descargar ambos formatos con la otra cuenta y sin sesión. Comprobar que no se devuelve contenido.
2. Abrir el mismo capítulo en dos sesiones. Guardar en una, editar en la otra y comprobar que el conflicto no sobrescribe el texto. Cortar la red después de escribir, recargar y recuperar el borrador. Repetir con una respuesta lenta mientras se siguen escribiendo caracteres.
3. Crear un hito, cambiar el contenido y restaurarlo desde el historial. Comprobar que la revisión anterior a la restauración sigue accesible.
4. Crear, renombrar y mover capítulos. Cambiar de capítulo y volver tras recargar. Archivar el activo, intentar archivar el último y restaurar el archivado.
5. Capturar una idea, insertarla y comprobar que se guarda al final y pasa a Archivadas. Si falla el archivo después de guardar el texto, comprobar que el aviso permite archivarla sin repetir la inserción.
6. Descargar Markdown y Word con texto recién escrito, capítulos en distinto orden, acentos, listas, ideas y capítulos archivados. Abrir Word y revisar que no solicita reparar el archivo. Comparar con el contenido guardado. Repetir con suficientes registros para superar el límite de filas de Supabase.

## Riesgos pendientes observados en el código

- El guardado exitoso borra el borrador de IndexedDB por capítulo. Una edición más reciente que llegue durante la petición podría quedar sin copia local hasta el siguiente guardado.
- La descarga lee el estado persistido sin esperar un autoguardado en curso. Las consultas tampoco recorren páginas, así que un libro que supere el máximo de filas del servidor puede producir una descarga incompleta.
- La inserción de ideas guarda el capítulo y archiva la idea en pasos separados. Un reintento después de un fallo parcial puede duplicar el texto.

Estos casos requieren una prueba de navegador con condiciones controladas y un cambio de producto antes de considerarlos resueltos.
