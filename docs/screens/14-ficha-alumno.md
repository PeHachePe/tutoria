# 14 · Ficha del alumno

`/docente/alumnos/:alumno?grupo=` y `/docente/alumnos/:alumno/:intento` · Docente y administrador · Capa 2 · 8–12 h (7.4j)

## Objetivo

Que el docente vea, en una sola pantalla, todo lo de un alumno de sus grupos (fila del 4.2 de `TRABAJO-FUTURO.md`, D-132): sus intentos en todos los bloques, su progreso, las pistas que pide en cada bloque, lo que destaca de cómo trabaja y una gráfica de su evolución. Para dos decisiones fuera de clase: si el alumno gana autonomía y qué conviene hablar con él. Describe sin clasificar ni vigilar (D-054): nada lo compara con el resto de la clase, ni le pone etiquetas, ni suma el tiempo que pasa fuera de la ventana.

## Datos

- `StatsService.studentRecord(studentId)` (nuevo, 7.4j): el alumno y, de cada grupo del usuario en el que está matriculado (la administración, todos los suyos), los bloques en orden con los ejercicios que cuentan para él (los que ve hoy o los que trabajó) y, de cada uno, el intento que cuenta (`countedAttempt()`, D-046) con su estado, sus fechas, sus ejecuciones, sus pistas y el nivel más alto, si se atascó en una prueba (`longestFailureStreak()` frente a `maxRepeatedFailures`), lo que trajo de fuera (pegado o arrastrado) y las veces que llamó al profesor; y las repeticiones de práctica después de él. `not_found` si el alumno no está en ningún grupo del usuario.
- Las reglas, en una función pura que comparten las dos versiones (`studentRecordOf()`, en `data/`): los datos simulados le pasan sus tablas, y Supabase lo que la RLS le deja leer.
- En Supabase, sin funciones nuevas: tres lecturas a la vez con la RLS de siempre (el alumno en `app_user`, sus matrículas con el grupo, sus bloques y sus ejercicios, y sus intentos con los eventos incrustados). La RLS decide: el docente lee los intentos de los grupos que da y nada más (D-062), la administración, todos.
- Sin store: un `resource()` en la página. No escribe nada.
- Funciones puras de la pantalla (`student-figures.ts`): las cifras de cada bloque, el progreso, la tendencia de sus pistas y sus patrones.
- **El histórico** (7.4j): `WorkStats.stuck` pasa de un número a la lista de quién se atascó, por nombre; en Supabase, `group_work_stats` devuelve sus ids en lugar del número (`stuck_student_ids`, migración `group_stuck_students`, D-134), y los nombres salen del alumnado que ya trae el histórico.

## Boceto (antes de construir)

Escritorio, una sola columna como el histórico y el detalle. En la tablet igual; en el móvil, las tablas se desplazan de lado con el nombre fijo, como en el histórico.

```
← Volver al histórico
PROGRAMACIÓN BÁSICA                                      [Curso ▾] [Grupo ▾]   (con más de un grupo)
Hugo Sánchez Ferrer
1.º DAW A · Última actividad: 2 dic, 10:40

┌ Progreso ─────────────────────────────────────────────────────────────────────────┐
│ 9 de 14 ejercicios superados · 7 entregados                                        │
│ [██████████████▓▓▓▓▓▓▒▒▒▒░░░░░░░░░░]                                               │
│ ■ Entregados 7  ■ Superados sin entregar 2  ■ Con fallos 1  ■ En curso 1  □ Sin empezar 3 │
└───────────────────────────────────────────────────────────────────────────────────┘

┌ Evolución ────────────────────────────────────────────────────────────────────────┐
│ Sus pistas bajan de 2,0 a 0,5 por ejercicio: recurre cada vez menos a la ayuda.     │
│      2,0                                                                             │
│     ████    1,5                                                                      │
│     ████   ████     0,7      0,5                                                     │
│     ████   ████    ████     ████                                                     │
│    Tema 1 Tema 2  Tema 3   Tema 4                                                    │
│    2 de 2  1 de 2  2 de 3  1 de 3   ← superados                                     │
│ Las pistas que pide por ejercicio, en el intento que cuenta de cada uno.            │
└───────────────────────────────────────────────────────────────────────────────────┘

┌ Lo que destaca ───────────────────────────────────────────────────────────────────┐
│ • Se atascó en una prueba en 2 ejercicios: Suma de un vector, Contar vocales.       │
│ • Entregó tras traer mucho texto de fuera y ejecutar poco en 1: Palíndromos         │
│   (420 caracteres, 1 ejecución).                                                     │
│ • Pidió la pista de nivel 3 en 1 ejercicio: Suma de un vector.                       │
│ • Dijo que el tutor no le servía en 2 ejercicios: Suma de un vector, Contar vocales. │
│ • Llamó al profesor en 1 ejercicio: Contar vocales.                                  │
│ • Repitió 2 ejercicios ya entregados para practicar: Tabla de multiplicar, …         │
│ (sin nada que destacar: «Nada que destacar: …»)                                      │
└───────────────────────────────────────────────────────────────────────────────────┘

┌ Bloque a bloque ──────────────────────────────────────────────────────────────────┐
│ Bloque y ejercicios        Estado        Pistas  Ejecuciones  Tiempo   Última vez   │
│ Tema 1: Bucles             2 de 2        2       9           —        6 oct        │
│   Tabla de multiplicar     [Entregado]   1       4           12 min   6 oct  +1 práctica │
│   Suma de un vector ⚑      [Entregado]   3·n3    5           25 min   6 oct        │
│ Tema 4: Cadenas            1 de 3        …                                          │
│   Contar vocales ⚑ ✋      [Con fallos]  …                                          │
│   Palíndromos              [Sin empezar]                                             │
└───────────────────────────────────────────────────────────────────────────────────┘
   Cada ejercicio empezado lleva a su detalle del intento, que vuelve a la ficha.
```

- **Una ficha por grupo,** con el selector de curso y grupo del histórico cuando hay más de uno: los bloques, la gráfica y los patrones son de una asignatura, y mezclar dos no se lee.
- **La gráfica es la del histórico** (una barra por bloque empezado con sus pistas por ejercicio), sacada a una pieza común, `BarChart`, que usan las dos; debajo de cada barra, cuántos superó del bloque.
- **Sin comparar con la clase:** ni la media del grupo ni posiciones. Sería un juicio relativo que D-054 evita.
- **Los patrones son hechos con su ejercicio** y su enlace, en el mismo tono que los chips de En vivo; sin la salida de la ventana, que sumada en una ficha sería vigilancia.

## Contenido y disposición

- **Cabecera:** «Volver al histórico» (al grupo mostrado), la asignatura encima (`eyebrow`), el nombre del alumno como `h1`, el grupo y su última actividad en él; con más de un grupo, el selector de curso y grupo.
- **Progreso:** «9 de 14 ejercicios superados · 7 entregados» y una barra apilada con los estados (Entregado, Superado sin entregar, Con fallos, En curso y Sin empezar), con su leyenda y la cifra de cada uno.
- **Evolución:** la frase de la tendencia (con dos bloques empezados o más), la gráfica y qué mide. Con un solo bloque empezado, «Aún no hay evolución que comparar: solo ha trabajado un bloque».
- **Lo que destaca:** la lista de hechos (atascos, entregas tras traer mucho texto de fuera con pocas ejecuciones, la pista de nivel 3, las respuestas del tutor que dijo que no le servían —«¿Te ha ayudado?», 7.4i4, D-152—, las llamadas al profesor y las repeticiones para practicar), cada uno con sus ejercicios enlazados; o «Nada que destacar: ni atascos, ni entregas tras traer mucho texto de fuera, ni llamadas al profesor».
- **Bloque a bloque:** una tabla con cada bloque que tiene ejercicios, en su orden: su fila con superados, pistas, ejecuciones y cuándo se trabajó; debajo, una fila por ejercicio con el estado (el chip de siempre), las pistas (con el nivel más alto), las ejecuciones, el tiempo entre abrir y entregar, la última vez y las prácticas; un icono con texto para quien se atascó y para quien llamó al profesor. El título del ejercicio empezado enlaza a su detalle del intento.

## Interacciones

- **Cambiar de grupo:** cambia `?grupo=`.
- **Abrir un ejercicio:** su detalle del intento en `/docente/alumnos/:alumno/:intento`, con «Volver a la ficha» al mismo grupo.
- **Volver al histórico:** al grupo mostrado.
- **Llegar a la ficha:** desde el nombre del alumno en el detalle del intento y en el histórico (la tabla del alumnado y la lista de quién se atascó); en En vivo, el nombre sigue llevando al intento, que es lo que se busca en clase, y un botón con icono al lado lleva a la ficha (sin intento, el nombre mismo).
- **Al llegar sin grupo en la URL,** el del intento que cambió el último y, sin ninguno, el primero de este curso.
- **WebMCP** (`getStudentSummary` y `openTeacherPage`, 7.4l, D-173): un agente del navegador lee lo que enseña la ficha (estado de los ejercicios, tendencia de las pistas, lo que destaca y cada bloque), sin el correo, y la abre por el nombre del alumno.

## Estados

- **Cargando:** esqueleto con la forma de las cuatro tarjetas, con `aria-busy` y «Cargando la ficha…».
- **No encontrado:** «No encontramos a este alumno», con «Puede que no esté en ninguno de tus grupos».
- **Sin grupos** (solo la administración, con un alumno sin matrícula): «No está matriculado en ningún grupo».
- **Sin actividad en el grupo:** el progreso con todo «Sin empezar» y, en lugar de la evolución y los patrones, «Aún no ha empezado ningún ejercicio de este grupo».
- **Error:** con «Reintentar».

## Accesibilidad

- La gráfica es una lista con nombre que se lee como texto («Tema 1: Bucles: 2,0 pistas por ejercicio, 2 de 2 superados»); las barras son decorativas.
- La barra de progreso es decorativa: su leyenda dice cada cifra en texto.
- La tabla tiene `caption`, cabeceras de fila y un contenedor que toma el foco, porque se desplaza de lado.
- Los iconos de atasco y llamada llevan texto para el lector de pantalla y `matTooltip` para la vista.
- El botón de la ficha de En vivo tiene nombre propio («Ficha de Hugo Sánchez Ferrer»).
- Al llegar, el foco va al `h1` (`HeadingFocus`).

## Criterios de aceptación

- [x] Una pantalla nueva en `/docente/alumnos/:alumno`, perezosa, para el docente y la administración.
- [x] Sus intentos en todos los bloques de cada grupo, con su estado, sus cifras y el enlace a su detalle, que vuelve a la ficha.
- [x] Su progreso, las pistas por bloque y una gráfica de su evolución con su alternativa en texto.
- [x] Sus patrones, descritos como hechos y sin etiquetas (D-054).
- [x] Su nombre lleva a la ficha desde el detalle, En vivo y el histórico.
- [x] El histórico dice quién se atascó en cada bloque, con enlace a la ficha de cada uno.
- [x] La misma RLS: el docente solo ve lo de sus grupos (sin función nueva, D-133; la prueba con Supabase local, en el 7.4i5).
- [x] Estados de carga, no encontrado, sin grupos, sin actividad y error con reintento.
- [ ] Un alumno que valoró con el pulgar hacia abajo alguna respuesta del tutor lo tiene en «Lo que destaca», con sus ejercicios enlazados (7.4i4, D-152).

## Fuera de alcance

- Comparar con la media de la clase o con otros alumnos (D-054).
- El tiempo fuera de la ventana sumado y el porcentaje de preguntas dictadas (D-131: las cifras agregadas de la voz esperan a tener datos).
- Notas o comentarios del docente sobre el alumno: escribirían datos nuevos de una persona.

## Pulido pendiente
