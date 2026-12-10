# Comprobaciones pendientes y repaso del trabajo futuro

09–10/12/2026 · Sesión de Claude Code · Commits: `7a03330`, `0893840` y `6c22e3d` (plan, trabajo futuro y los e2e que fallan); los de las comprobaciones, propuestos al final de la sesión

## Objetivo

Repasar lo que queda hasta la versión 1.0 y cerrar las comprobaciones de `PENDIENTES.md` que no necesitan un dispositivo concreto. Esas filas eran del autor, pero se pueden hacer en el navegador integrado y enseñar con capturas.

## Qué se pidió

- Un resumen de los pasos y las filas que quedan, y del trabajo futuro.
- Elegir qué mejoras de `TRABAJO-FUTURO.md` entran en la 1.0:
  - el lote de la llamada, que pasa a ser el 7.4n7, con los sonidos de llamar y colgar y el criterio de enseñar tachado lo que el navegador no soporta;
  - WebMCP del docente, que se une al 7.4l;
  - los recursos de ruta de Angular, que siguen en trabajo futuro;
  - las recetas de las reacciones, que se descartan.
- Quitar la comprobación de los e2e intermitentes en Windows, porque en una máquina con pocos recursos fallan muchos tests por tiempo.
- Hacer las cuatro comprobaciones a mano que no necesitan hardware propio.

## Qué hizo Claude

1. **Plan y trabajo futuro.** Añadió el 7.4n7 a `PLAN.md` (commit `7a03330`). Amplió el 7.4l con WebMCP del docente y escribió D-165, que descarta las recetas en el servidor (commit `0893840`). Comprobó en npm que `nonBlocking()` y `withRouterResources()` siguen marcados `@developerPreview 22.2` en la 22.2.4, la 22.3.3 y la 22.4.0-next.1.
2. **Los e2e que fallan** pasan al 7.4g. Se arreglarán con el CI de GitHub como referencia y, en local, con menos trabajadores (`--workers`).
3. **Procesos abiertos.** Cerró un servidor de una sesión anterior que ocupaba el puerto 4300, el de Playwright, y dos `ng serve` olvidados. También paró Supabase local.
4. **1.6, el editor de solo lectura en el móvil.**
   - En el navegador, el editor de un intento entregado tenía `contenteditable="true"` y `aria-readonly="true"`. En un móvil, tocar el código abría el teclado.
   - Primero escribió un test que lo comprueba, y fallaba. Después añadió `EditorView.editable.of(!readonly)` en `code-editor.ts`.
   - Comprobado en el navegador: ya no es editable, recibe el foco con Tab y el código se puede seleccionar.
5. **7.0b1, el globo en un diálogo alto a 375 px.**
   - Probado con la tarea «Crear tu clase y matricular a su alumnado».
   - El diálogo baja y el globo sube (D-105). Los botones quedan libres y la tarea sigue.
   - Cada paso se anuncia en una región `polite` y el foco se queda en el diálogo.
   - El globo solo tapa el título del diálogo de asignaturas, como ya se aceptó en D-105.
6. **5.2c, «Copiar de otro grupo».**
   - Funcionan la copia («9 bloques copiados de 1.º DAW A · Programación básica · 2026/27») y «Deshacer».
   - Revisado en claro y oscuro, escritorio y móvil.
   - El desplegable ofrece 45 grupos sin decir cuántos bloques tiene cada uno, así que uno vacío solo se descubre al copiar («Ese grupo no tiene bloques: no se ha copiado nada»).
7. **5.3b, la pantalla del sistema.**
   - Probado: los cinco proveedores y «Otro», que habilita la URL; subir, bajar, quitar y añadir respaldos; «Guardar», que espera a «Probar la conexión», y el aviso «Proveedor de IA guardado».
   - Revisado en claro y oscuro, escritorio y móvil, sin desbordamiento horizontal.
   - Las asignaturas con sus traducciones ya tienen su propia pantalla, `/admin/asignaturas`.
8. Borró las cuatro filas de `PENDIENTES.md`, marcó las casillas de las fichas 08 y 12 y lo anotó en las bitácoras del 1.6, el 5.2c, el 5.3b y el 7.0b1. Al acabar, reinició los datos simulados.

## Comandos e instalaciones

| Comando                                                              | Para qué                                        |
| -------------------------------------------------------------------- | ----------------------------------------------- |
| `npm view @angular/router dist-tags` y `npm pack` de dos versiones   | Ver si los recursos de ruta siguen en _preview_ |
| `npx ng test --include …code-editor.spec.ts …workspace-page.spec.ts` | El test nuevo, rojo y luego verde               |
| `npm run db:stop`                                                    | Parar Supabase local                            |
| `npm run metrics -- comprobaciones-pendientes`                       | Métricas de la sesión                           |

## Archivos creados o modificados

- Nuevo: `docs/bitacora/comprobaciones-pendientes.md`.
- Código: `src/app/shared/code-editor/code-editor.ts` y su spec.
- Documentación: `docs/PENDIENTES.md`, `docs/screens/08-ejercicios.md`, `docs/screens/12-sistema.md`, `docs/REGISTRO.md`, `docs/bitacora/metricas.csv` y las bitácoras del 1.6, el 5.2c, el 5.3b y el 7.0b1. Con los commits ya hechos: `docs/PLAN.md`, `docs/TRABAJO-FUTURO.md` y `docs/DECISIONES.md`.

## Problemas y cómo se resolvieron

- **El puerto 4300 estaba ocupado** por un servidor de comparación de emojis del 7.4n6. Era temporal y estaba fuera del repositorio, así que se cerró.
- **`npm run metrics` contó 152 tests unitarios**, los de la última ejecución parcial. En `metricas.csv` se corrigió a 4568, que son los 4567 del 7.4n7b más el nuevo.

## Decisiones

- Las comprobaciones de pantalla se hacen en el navegador integrado y se enseñan con capturas. Solo quedan para el autor las que dependen de su hardware: el pitido del micrófono en Chrome de Android y el dictado en Chrome de macOS.

## Tests

- Unitarios: 4568 (+1, `does not open the keyboard of a phone when it is read only…`). Pasan los 152 del editor y de la pantalla de trabajo. `npm run check` completo, pendiente antes del commit del arreglo.
- e2e: 319 (+0).

## Validación humana

- Eligió las mejoras que entran en la 1.0 y el destino de cada fila de trabajo futuro.
- Las cuatro comprobaciones se dieron por buenas con las capturas.
- Iteración 1: el autor probó en Chrome para Android una llamada con la demo publicada. El micrófono se reabre sin un pitido que se note (la fila del 6.1 se cierra) e «Interrumpir al tutor hablando» funciona también allí, donde la llamada escucha sin pista y solo con el filtro de eco por software (D-164).
- Iteración 2: en Chrome de macOS el dictado sigue sin devolver texto. Se cierra la fila del 6.1b como limitación conocida (tabla de motores, §2.11) y su investigación pasa a `TRABAJO-FUTURO.md`, para otra sesión. `PENDIENTES.md` queda sin comprobaciones del autor antes del 7.4h5.

## Capturas

Enseñadas en la sesión, sin guardar en el repositorio.

## Métricas

8 h 29 min de sesión medidos, con pausas largas. ≈ 1 h 30 min de trabajo, de los que ≈ 40 min son las comprobaciones. 153 peticiones al modelo. Tokens: caché leída 26,0 M, caché escrita 285 k, salida 67 k. 8,83 $ equivalentes en API (`claude-opus-5-5`).

## Para la presentación

Una comprobación «a mano» en el móvil se resolvió leyendo el DOM: el teclado sale si el contenido es `contenteditable`, y eso se ve sin un teléfono.
