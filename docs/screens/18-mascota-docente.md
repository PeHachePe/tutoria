# 18 · La mascota del docente

Todas las pantallas del área del docente (`/docente/…`) · Docente (no la administración) · Capa 1, con las herramientas del 7.4l · ≈4–5 h la app (7.4o1) y ≈3 h el servidor (7.4o2) · D-138, D-140, D-146, D-173, D-174, D-175

## Objetivo

Que el docente pregunte a la mascota por sus grupos sin buscar en cada pantalla: quién necesita ayuda ahora, cómo va un grupo en un bloque o cómo trabaja un alumno, y que le lleve a la pantalla donde actuar. Los nombres de sus alumnos no salen de su navegador.

## Datos

- **Las mismas piezas que la mascota del alumno** (ficha 15): `FloatingTutor`, su panel y `TutorStore` con la conversación general, que pide lo que cambia según el área a un contrato común, `MASCOT_AREA` (`src/app/mascot/`). El área del docente lo da con su propia conversación, sus textos y sus etiquetas.
- **Sus herramientas** (7.4l, D-173), declaradas por la ruta del área: `getTeacherGroups`, `getStuckStudents`, `getBlockProgress`, `getStudentSummary` y `openTeacherPage`; y `assignExercise`, que solo existe en Bloques. Leen con la sesión del docente y su RLS, por los mismos servicios que sus pantallas. Sus definiciones están en el contrato, en un fichero propio (`data/tutor/teacher-tools.ts`), aparte de las del alumno.
- **`TutorService.converseAsTeacher()`:** la pregunta, el idioma, la página en la que está, los resultados de sus consultas y los turnos de la sesión. Sin papel en la petición: el servidor lo decide por la cuenta (7.4o2). La versión simulada responde con un guion del docente.
- **Solo en la pestaña** (como «Guardar la conversación» desactivado, D-140): sin tabla ni ajustes. Los turnos van al `sessionStorage` con una clave propia del docente (`tutoria.mascot-session.teacher.<id>`), que cerrar la sesión borra con la del alumno.
- **En el servidor** (7.4o2, D-175): la función `tutor` decide la conversación por la cuenta. Un docente activo recibe la suya, con la instrucción `t1`, solo sus herramientas (`assignExercise`, solo con la página `blocks`) y el contador del personal, que comparte con «Probar como alumno»; no se guarda nada. Un alumno que pide la del docente, un docente que pide la del alumno, la administración o una cuenta desactivada reciben un 403, y la herramienta del otro papel que el modelo pida se descarta.
- **Seudónimos** (D-174): antes de salir de la pestaña, los nombres de los alumnos (también los que escribe el docente, enteros o en parte) y sus ids pasan a «Alumno 3»; lo que vuelve del modelo trae los nombres de nuevo, en el texto y en los botones. La tabla de equivalencias no sale de la pestaña.

## Contenido y disposición

Como la ficha 15: la mascota abajo a la derecha y, abierta, el panel de 24rem (a pantalla completa en el móvil), con «Conversación general» bajo «Tutor».

- **Sin conversación:** «¡Hola, Marta!», «Pregúntame por tus grupos: quién necesita ayuda, cómo va un bloque o cómo trabaja un alumno. Los nombres de tus alumnos no salen de tu navegador.» y tres sugerencias: «¿Quién necesita ayuda ahora?», «¿Cómo va mi grupo por bloques?» y «¿Qué grupos tengo?».
- **Reducida:** sin voz (ni «Escuchar», ni «Dictar», ni la llamada), sin «Informar de un problema», sin «¿Te ha ayudado?», sin pistas y sin bienvenida en un bocadillo. «Copiar la conversación», sí.
- **Hueco al pie:** el contenido deja sitio al final para la mascota, como en el área del alumno, y lo que flota al pie (el «Nuevo» de Bloques y del banco de ejercicios, la barra «Guardar los cambios» del formulario) sube por encima de ella (`above-mascot-*`, en el muestrario). Para la administración, todo queda donde estaba.

## Interacciones

- **Consultas, al momento:** «Ha consultado quién necesita ayuda», «tus grupos», «cómo va el grupo», «la ficha de un alumno».
- **Qué grupo:** si pregunta por «mi grupo» y tiene varios este curso, primero consulta sus grupos y le pregunta cuál, nombrándolos («¿De qué grupo? Este curso tienes 1.º DAW A o 1.º DAW B.»).
- **Ir a una pantalla:** un botón que dice adónde («Abrir la ficha de Aya Benali», «Abrir En vivo de 1.º DAW A», «Abrir el detalle del intento»). Al pulsarlo, queda con su marca de hecho, como en la mascota del alumno.
- **Asignar** (solo en Bloques): un botón «Asignar «Suma» a «Tema 1»» que abre la confirmación de Bloques, que dice que lo pide un asistente; solo «Asignar» cambia algo, y la conversación lo anota («“Suma” asignado a “Tema 1”» o «Sin asignar: no ha cambiado nada»). Fuera de Bloques responde «Solo puedo asignar desde Bloques» con un botón para ir.

## Estados

Los del tutor (ficha 04): cargando, respondiendo, respuesta fallida con «Reintentar» y el límite de peticiones.

## Accesibilidad

La de la ficha 15: botón con `aria-expanded`, región «Tutor», Esc pliega y devuelve el foco, nunca roba el foco, axe sin infracciones.

## Criterios de aceptación

- [ ] Sale en todas las pantallas del docente; nunca en las del alumno ni en la administración, tampoco para la administración dentro del área del docente.
- [ ] «¿Quién necesita ayuda ahora?» da la cola de En vivo con los nombres reales, y el botón abre la ficha o el detalle.
- [ ] Lo que sale hacia el modelo no lleva ningún nombre de alumno, tampoco el que escribe el docente.
- [ ] La conversación sigue al recargar y se pierde al cerrar la pestaña o la sesión; un alumno que entra después en la misma pestaña no la ve, ni el docente la del alumno.
- [ ] En Bloques, «asigna Suma al tema 1» abre la confirmación y solo asigna con «Asignar»; fuera de Bloques, lleva a Bloques sin asignar nada.
- [ ] Contra Supabase, responde con el modelo real y los nombres de vuelta; la petición a `tutor` no lleva ningún nombre de alumno, y la mascota del alumno sigue igual.
- [ ] El «Nuevo» de Bloques y del banco y la barra de guardar del formulario quedan por encima de la mascota.

## Fuera de alcance

- Guardarla en la cuenta, la voz, los informes, las gráficas y las respuestas sugeridas: versión reducida (7.4o).
- La mascota de la administración (D-138).
