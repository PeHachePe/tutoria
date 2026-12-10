# 08 · Ejercicios

`/docente/ejercicios?asignatura=&buscar=&dificultad=&mios=&pagina=` (banco), `/docente/ejercicios/nuevo?copia=&asignatura=` y `/docente/ejercicios/:exerciseId` (formulario), `/docente/bloques?grupo=` (bloques) · Docente y administrador · Capa 2 · 5 h (4.3), 3 h (4.3b), 3 h (4.3c), 2 h (4.3d), 3 h (4.3e), parte del 5.2c y el 5.2f

## Objetivo

Que el docente encuentre en el banco común los ejercicios de sus asignaturas, los cree y los edite (RF-14, RF-17, CU-05): título, enunciado y contenidos en cada idioma, dificultad, asignaturas, la función con sus parámetros, la batería de pruebas y los umbrales del tutor proactivo. Puede probarlo como un alumno antes de guardar (CU-05, 5b): leerlo en cada idioma, escribir, ejecutar y pedir pistas sin que se guarde nada (4.3e).

## Datos

**Bloques (4.3b, D-058):** `BlockService.listGroups()` (los grupos del docente con su asignatura; la administración, todos) y `listBlocks(groupId)` (los bloques en orden, ocultos incluidos, con sus ejercicios en orden y cuántos alumnos ha empezado cada uno). `createBlock`, `updateBlock`, `removeBlock` y `reorderBlocks`; `assign`, `updateAssignment` (oculta y fecha de entrega), `unassign` y `reorderAssignments`. Desde el 7.2e (D-111), `reorderBlocks` y `reorderAssignments` reciben también el orden del que parten y fallan con `conflict` si ya no es el guardado: la página relee los bloques y avisa «El orden ya había cambiado en otra pestaña o en otro equipo. Aquí tienes el actual.». También los relee al volver a la pestaña. Solo se borra lo que nadie empezó. `copyBlocks(origen, destino, conFechas)` (5.2c, D-079) copia los bloques de otro grupo detrás de los que hay; los grupos llegan con su curso (`PlannedGroup`) y, desde el 5.2d, con el nombre de su clase y el de su desdoble; desde el 5.2f, también si su clase está abierta (`open`). `removeBlocks(ids)` (5.2f) borra varios de una vez y dice cuántos: lo empezado se queda. En una clase cerrada nada se escribe, y cada escritura falla como en Supabase. Desde el 7.4d (D-118), `StatsService.groupHistory(groupId)` da las fechas de entrega del grupo con quién falta, para el recordatorio; se vuelve a leer al cambiar una fecha, y si falla, el recordatorio no sale. Funciones puras: `moveItem()`, `datesNote()` (en `shared/`), `toBlockFormModel()`, `toBlockDraft()`, `blockSchema` y, en `shared/`, `dueDistance()` y `withTime()`.

**Probar y traducir (4.3c, D-059):** `CodeRunnerService.check({ code, functionName, tests })` ejecuta la solución del docente en `execute` sin intento, con el detalle de todas las pruebas, y no guarda nada. `ExerciseService.translate({ from, to, texts, functionName, parameters })` pide el borrador de una traducción a la Edge Function `translate`. Las dos, solo para docentes y administración y con un límite por minuto (`staff_request`). Funciones puras: `toSolutionCheck()`, `solutionSkeleton()`, `textFieldsOf()`, `toExerciseText()`, `fillFormModel()`, `subjectsByName()` y `formActionMessage()`.

**Probar como alumno (4.3e, D-061):** el diálogo provee los stores de la pantalla de trabajo sobre servicios en memoria (`teacher/exercises/tryout/`): `TryoutAttemptService` (intentos, ejecuciones y respuestas), `TryoutCodeRunner` («Ejecutar» con `CodeRunnerService.check`, las ocultas sin detalle), `TryoutTutorService` (`TutorService.tryOut()` con el ejercicio y la prueba hasta entonces) y `TryoutEventService` (nada). La Edge Function `tutor` responde en vista previa sin guardar nada, solo al profesorado y con su límite (`staff_request`).

**Banco y formulario (4.3):**

- `ExerciseService.listBank(scope)`: los ejercicios de la parte del banco que se pide, del más nuevo al más antiguo, con sus asignaturas, cuántas pruebas tienen, cuántos alumnos los han empezado (en cualquier grupo) y en qué grupos del docente están asignados. Además devuelve todas las asignaturas y las del docente. Por defecto, las de sus grupos («Mis asignaturas»); también una concreta o «Todas». Quien no tiene grupos, como la administración, ve el banco entero.
- `ExerciseService.listSubjects()` y `getWithTests(id)`: el ejercicio con todas sus pruebas (también las ocultas), sus asignaturas y su uso.
- `create(draft)` y `update(id, draft)`: guardan el ejercicio, sus pruebas y sus asignaturas a la vez (`save_exercise` en Supabase). `remove(id)`: solo si nadie lo ha empezado.
- Solo su autor o la administración cambia o borra un ejercicio (RLS, D-057). Los demás lo leen y lo duplican.
- Funciones puras: `filterBank()` y `pageOf()` (banco), y `toFormModel()`, `copyFormModel()`, `toDraft()`, `previewContent()` y `exerciseSchema` (formulario).

## Contenido y disposición

**Banco** (escritorio, tablet y móvil en una columna; dos columnas de tarjetas desde `2xl`):

- Cabecera con el título y lo que es el banco.
- Filtros, en la URL: buscar (título y contenidos en cualquier idioma, y la función, sin tildes ni mayúsculas), asignatura («Mis asignaturas», cada asignatura con las del docente primero, «Todas»), dificultad, «Solo los míos» y «Archivados» (4.3d), que muestra los archivados en lugar de los demás.
- «30 ejercicios», o «5 ejercicios de 30» al filtrar, anunciado con `aria-live`.
- Una tarjeta por ejercicio: el título como enlace al formulario, los contenidos, la dificultad, sus asignaturas, `función()`, «Tuyo» o «De otro docente», las pruebas, dónde está asignado y cuántos alumnos lo han empezado. Un menú con «Editar» o «Ver», «Duplicar», «Asignar a un bloque…» y, en lo propio, «Archivar» y «Borrar» si nadie lo ha empezado; si alguien lo empezó, solo «Archivar» (4.3d). Un archivado lleva «Archivado» y, en su menú, «Desarchivar» en lugar de «Asignar» y «Archivar».
- 20 por página, con el paginador solo si hay más.
- «Nuevo ejercicio», botón flotante abajo a la derecha, como el tutor de la pantalla de trabajo.

**Formulario** (Figura 20 de la memoria; dos columnas desde `xl`):

- Volver a los ejercicios y el título: «Nuevo ejercicio», «Nuevo ejercicio a partir de otro», «Editar el ejercicio» o «Ejercicio de otro docente». A su derecha, «Probar como alumno» (4.3e), que espera a una función y unas pruebas válidas y lo dice al pasar por encima.
- Avisos: el de otro docente, con «Duplicar»; el de un ejercicio que ya han empezado alumnos, con «Duplicar» y «Archivar»; y el de un archivado, con «Desarchivar» (4.3d).
- **Título y enunciado:** el idioma en que se escribe y una pestaña por idioma, con su marca de traducido o de error. Cada pestaña tiene título, enunciado (con el código entre comillas invertidas) y contenidos. La pestaña abierta es el idioma en que se abre «Probar como alumno».
- **Dificultad y asignaturas:** dificultad con botones y asignaturas en un desplegable múltiple.
- **Umbrales del tutor proactivo:** dos deslizadores con su valor (fallos seguidos de la misma prueba, de 1 a 10; minutos sin actividad, de 1 a 30).
- **La función:** su nombre y sus parámetros, recomendando el inglés y sin mezclar idiomas, con el esqueleto que dará el tutor.
- **Pruebas automáticas:** cada prueba en su grupo, con los argumentos como en la llamada y el resultado esperado en JSON, «Oculta», «Quitar» y la llamada tal como la verá el alumno. «Añadir prueba».
- **Probar mi solución** (4.3c): plegado bajo las pruebas. Un editor con el esqueleto, «Ejecutar las pruebas» y los resultados como los ve el alumno, pero con el detalle también de las ocultas. Cada prueba dice «Tu solución la supera» o «no la supera» mientras siga igual.
- **Traducir con IA** (4.3c): en cada pestaña de traducción, «Traducir con IA» (o «Volver a traducir con IA»), que pide antes el título y el enunciado del original. El borrador llega con el aviso «Borrador de la IA: revísalo antes de guardar» y «Deshacer», que se va al cambiarlo.
- Un panel flotante abajo a la derecha con «Hay cambios sin guardar», «Cancelar» y «Guardar los cambios» o «Crear el ejercicio».

**Probar como alumno** (4.3e, diálogo a pantalla completa sobre el formulario):

- Cabecera: «Cerrar la vista previa», «Probar como alumno» y el título del ejercicio, la dificultad, el estado del intento y «Empezar de nuevo».
- Un aviso: «Vista previa del ejercicio tal como está en el formulario: escribe, ejecuta y pide pistas como un alumno. No se guarda nada» (en el móvil, «Vista previa: no se guarda nada»).
- La pantalla de trabajo del alumno (`WorkspaceLayout`): enunciado, código y tutor, con las mismas disposiciones, sin «Guardado» y sin enlaces al catálogo o al siguiente ejercicio.

**Bloques** (`/docente/bloques?grupo=`, captura `08c-bloques`):

- Cabecera con el título, lo que es la pantalla y el grupo (desplegable con la asignatura, o su nombre si solo hay uno).
- Una tarjeta por bloque: asa para arrastrar (no en el móvil), título en su idioma, cuántos ejercicios tiene, si está oculto y, hasta que se abre, cuándo («Se abre el lun 23 nov, 09:00 · en 8 días», 4.3d), «Visible» y un menú con «Editar el bloque», «Añadir ejercicios», «Fecha de entrega para todo el bloque», «Subir», «Bajar» y «Borrar» (desactivado si alguien ha empezado alguno de sus ejercicios).
- Bajo el título de un bloque, el recordatorio de cada fecha de entrega de los últimos o los próximos 14 días (`RECENT_DEADLINE_DAYS`, 7.4d): «Entrega: vie 27 nov, 23:59 · hace 5 días» y, debajo, «5 de 24 lo han entregado todo · Faltan 19: Ana López (falta 1 de 3), …», «Nadie ha entregado todavía» o «Todos lo han entregado». Por nombre y a la vista, sin etiquetar a nadie (D-054).
- Dentro, sus ejercicios en orden: asa, número, título (enlace al formulario), quién lo ha empezado, «Archivado» si lo está, dificultad, fecha de entrega («mié 18 nov, 23:59 · en 3 días» o «Sin fecha de entrega»), mostrar u ocultar y un menú con «Subir», «Bajar», «Mover a otro bloque» (un submenú con los demás bloques del grupo; desactivados los que ya lo tienen) y «Quitar del bloque». Debajo, «Añadir ejercicios».
- «Nuevo bloque», botón flotante abajo a la derecha (no mientras se seleccionan bloques para borrar).
- Sobre la lista, a la derecha, «Copiar de otro grupo» y «Seleccionar» (5.2f).
- «Copiar de otro grupo» (5.2c), si el usuario tiene más de un grupo: sobre la lista y, en un grupo sin bloques, junto a «Nuevo bloque». Su diálogo elige el grupo de origen (los de la misma asignatura primero y, dentro, el curso más reciente; también los de clases cerradas, que es como se reutiliza un curso pasado), dice dónde irán los bloques («después de los 6 bloques que ya tiene») y, con «Con sus fechas», dónde caerán («pasan a 2027/28, el mismo día de la semana» o «Las mismas fechas»). Desde el 5.2f, si el grupo ya tiene bloques con los mismos títulos, lo avisa antes de copiar («Este grupo ya tiene «Tema 1», «Tema 2»: se añadirán otra vez…»), sin impedirlo. Los bloques llegan con sus ejercicios, orden, visibilidad y traducciones; el aviso dice cuántos y de dónde («4 bloques copiados de 1.º DAW A · Programación básica · 2025/26»), con «Deshacer».
- «Seleccionar» (5.2f): una casilla en cada bloque (desactivada en los que alguien ha empezado) y, arriba, una barra con fondo propio que se queda fija al bajar: el recuento («4 bloques marcados»), «Marcar los no empezados» (o «Desmarcar todos»), «Borrar 4» y «Cancelar», donde estaba «Seleccionar».
- **Un grupo de una clase cerrada** (curso pasado, 5.2f, D-083): un aviso con candado («El curso 2025/26 ya terminó: estos bloques se pueden ver, pero no cambiar. Para reutilizarlos, abre tu grupo de 2026/27 y pulsa «Copiar de otro grupo».»; la administración lee además «Para corregirlos, reabre la clase en Grupos») y los bloques sin asas, «Visible», menús, «Añadir ejercicios», «Nuevo bloque», «Copiar de otro grupo» ni «Seleccionar». La fecha de entrega y lo oculto se ven como texto. Sin bloques, «Este grupo no tuvo bloques». Reabierta, todo vuelve y el aviso lo dice.
- El desplegable de grupos añade el curso cuando «nombre · asignatura» se repite (la misma clase de otro año). Desde el 5.2d (D-081), el nombre es el de la clase y un desdoble añade el suyo tras la asignatura («1.º DAW A · Programación básica · Desdoble inglés»), como en Histórico y en el panel en vivo.
- Diálogos: el del bloque (título, idioma en que se escribe, títulos en los otros idiomas, «Oculto para los alumnos» y, opcional, el día y la hora en que se abre a los alumnos), «Añadir ejercicios» (el banco de la asignatura del grupo o de todas, con buscador; marca los que ya están y en qué otros bloques), la fecha de entrega (día y hora, «Quitar la fecha») y, desde el banco, «Asignar a un bloque…» (grupo y bloque).
- El alumno ve la fecha en su catálogo («Entrega: vie 20 nov, 23:59 · en 5 días») hasta que entrega.

## Interacciones

- **Ordenar bloques y ejercicios:** arrastrando o con «Subir» y «Bajar»; se ve al momento, se anuncia («Bloque «Tema 2» en el lugar 1 de 8») y vuelve atrás si no se puede guardar.
- **Crear un bloque:** va al final, y la página baja hasta él con un desplazamiento suave (inmediato con «reducir movimiento»), lo deja arriba y pone el foco en su título (5.2f).
- **Copiar de otro grupo:** la página baja igual al primer bloque copiado. «Deshacer» dura 10 segundos (los demás avisos, 6) y borra de una vez lo copiado; pasado ese tiempo, «Seleccionar» lo hace (5.2f).
- **Borrar varios bloques** (5.2f): «Seleccionar», marcar y «Borrar N», que pregunta antes («¿Borrar 4 bloques? … No se puede deshacer»). Lo que alguien empiece mientras tanto se queda, y el aviso lo dice («Bloques borrados: 3. Los demás ya tienen intentos.»).
- **Quitar un ejercicio:** sin preguntar, con «Deshacer», que lo devuelve a su sitio con su fecha y su visibilidad. **Borrar un bloque:** pregunta antes y dice cuántos ejercicios salen con él.
- **Fecha de entrega:** sin hora, a las 23:59; el día se escribe en el orden del idioma («25/11/2026»).
- **Fecha de apertura** (4.3d): sin hora, a las 0:00. Hasta ese momento, el alumno no ve el bloque ni sus ejercicios, como si estuviera oculto (lo hace cumplir la RLS); el docente lo ve con «Se abre el…».
- **Mover a otro bloque** (4.3d): con el submenú (va al final) o arrastrándolo a otro bloque (al sitio donde se suelta; un bloque que ya lo tiene no lo acepta). También si alguien lo ha empezado: los intentos van con él. Se anuncia («… en «Repaso final», en el lugar 3 de 3»), vuelve atrás si no se puede guardar y el aviso tiene «Deshacer».

- **Buscar y filtrar:** cambian la URL sin llenar el historial y vuelven a la página 1. Solo la asignatura pide datos al servidor; mientras llegan, se quedan los filtros y la lista con una barra fina encima.
- **Quitar los filtros:** conserva la asignatura. Con filtros y resultados, junto al recuento; sin resultados, en el estado vacío (7.4e). Deja el foco en el buscador. **Buscar en todas las asignaturas:** cuando no se encuentra nada en la asignatura elegida.
- **Cambiar de página:** el foco vuelve a la lista.
- **Duplicar:** abre el formulario nuevo con todo copiado y «(copia)» en los títulos.
- **Borrar:** pregunta antes (y dice de qué bloques saldrá), borra y lo dice con un aviso.
- **Archivar** (4.3d): sin preguntar, con «Deshacer». Sale del banco, de «Añadir ejercicios» y de «Asignar a un bloque…», pero sigue en los bloques donde ya estaba, con sus intentos. «Desarchivar» lo devuelve.
- **Nuevo ejercicio:** empieza en el idioma de la interfaz, con una prueba vacía y la asignatura que mostraba el banco.
- **Guardar:** si falta algo, marca los errores y lleva el foco al primero, abriendo su pestaña si es de otro idioma. Si va bien, «Cambios guardados» o «Ejercicio creado», y el nuevo se abre como tal.
- **Probar como alumno** (4.3e): el ejercicio tal como está, guardado o no, en el idioma de la pestaña abierta de los textos (así se revisa cada traducción; el tutor responde en el de la interfaz). Sustituye a «Ver como el alumno» del 4.3. «Ejecutar» corre las pruebas en el servidor; el tutor responde igual que a un alumno, con las pistas subiendo de nivel; «Entregar» y «Practicar de nuevo» funcionan en memoria. Nada llega a la base de datos. «Empezar de nuevo» lo vacía todo. Se cierra con su botón (Esc no, porque la pantalla lo usa) y el foco vuelve al botón que lo abrió; el formulario sigue como estaba.
- **Salir con cambios sin guardar:** pregunta antes; al cerrar la pestaña, avisa el navegador.
- **Probar mi solución:** la solución vive mientras el formulario está abierto y nunca se guarda. Se ejecuta con el botón o con Ctrl + Intro (⌘ + Intro en el Mac); si cambian la solución o las pruebas, los resultados dicen que son de antes y las marcas de las pruebas se van. Sin función o con pruebas mal escritas, el botón espera y dice qué corregir.
- **Traducir con IA:** el código del enunciado se queda tal cual (lo comprueba el servidor). Si la IA no responde o no respeta el código, lo dice y propone traducirlo a mano.
- **WebMCP** (`fillExerciseForm`): un agente del navegador rellena el formulario (textos en un idioma, dificultad, asignaturas por su nombre, función, parámetros, pruebas y umbrales) y recibe los errores que quedan. Nunca guarda: el docente revisa y pulsa el botón.
- **WebMCP en Bloques** (`assignExercise`, 7.4l, D-173): un agente del navegador pide asignar un ejercicio de la asignatura del grupo a un bloque, por su título o su id. La página abre «¿Asignar este ejercicio?», que dice quién lo pide, qué ejercicio, en qué bloque y de qué grupo; con «Asignar» se añade al final del bloque como con «Añadir ejercicios», y con «Cancelar» no cambia nada. En un grupo de una clase cerrada, o con el ejercicio ya en el bloque, responde por qué no sin preguntar.

## Estados

- **Cargando:** esqueleto de la lista o de las dos columnas; al cambiar de asignatura, la barra fina.
- **Vacío:** «Todavía no hay ejercicios aquí», o «Ningún ejercicio con estos filtros» con «Quitar los filtros», y en los dos «Buscar en todas las asignaturas».
- **Error:** con «Reintentar»; un ejercicio inexistente o sin acceso, sin reintento, con el enlace de vuelta de la cabecera.
- **Guardando:** «Guardando…», con el error del servidor junto al botón (`role="alert"`).

## Accesibilidad

- Cada prueba es un `fieldset` con su leyenda («Prueba 2»), y los botones de icono tienen nombre propio («Acciones de «Año bisiesto»», «Quitar la prueba 2»).
- Los idiomas de las pestañas y los títulos sin traducción llevan su `lang`.
- La pestaña con errores lo dice también en texto («con errores»).
- La barra de carga solo aparece pasados 300 ms y se anuncia («Cargando los ejercicios…»).
- Al cambiar de página, el foco va a la lista.
- El resultado de «Probar mi solución» se anuncia («6 de 6 pruebas superadas»), y el aviso del borrador de la IA es un `role="status"`. Solo lo escrito en cada pestaña lleva su `lang`, no las etiquetas de la interfaz.

## Criterios de aceptación

- [x] El banco trae solo las asignaturas del docente por defecto y pide al servidor las demás.
- [x] Buscar, filtrar y paginar, en la URL y sin perder los filtros al cambiar de asignatura.
- [x] Crear, editar, duplicar y borrar; los ejercicios de otros, solo leerlos y duplicarlos.
- [x] Formulario con Signal Forms y validación junto a cada campo; pruebas con `applyEach`.
- [x] Un idioma original y pestañas de traducción, que se completan o se dejan vacías.
- [x] Parámetros con nombre, en inglés, que el tutor usa en el esqueleto.
- [x] Aviso al editar un ejercicio ya empezado y antes de salir sin guardar.
- [x] Vista previa como la verá el alumno (desde el 4.3e, «Probar como alumno» en el idioma de la pestaña abierta).
- [x] Bloques: crear, titular y traducir, ordenar, ocultar y borrar lo que nadie empezó (4.3b).
- [x] Asignar ejercicios del banco a un bloque, desde Bloques y desde el banco, con orden y fecha de entrega opcional que el alumno ve en el catálogo (4.3b).
- [x] Probar la solución del docente contra las pruebas del formulario, en el servidor y sin guardarla (4.3c).
- [x] Borrador de la traducción con la IA, que conserva el código del enunciado (4.3c).
- [x] El formulario como herramienta de WebMCP, que rellena sin guardar (4.3c).
- [x] Fecha de apertura de un bloque, que la RLS hace cumplir (4.3d).
- [x] Archivar y desarchivar un ejercicio, con «Archivados» en el banco (4.3d).
- [x] Mover un ejercicio a otro bloque del grupo, con el menú o arrastrándolo, aunque esté empezado (4.3d).
- [x] Probar el ejercicio como alumno, con el tutor en vista previa y sin guardar nada (4.3e).
- [x] Revisión visual del autor (4.3e).
- [x] Copiar los bloques de otro grupo, con sus fechas en el curso del grupo o sin ellas (5.2c).
- [x] Revisión visual del autor de «Copiar de otro grupo» (5.2c).
- [x] Los bloques de una clase cerrada, de solo lectura, con su aviso, y abiertos otra vez al reabrirla; también en la RLS y las funciones (5.2f).
- [x] Aviso de títulos repetidos al copiar, «Deshacer» tras copiar y «Seleccionar» para borrar varios bloques que nadie ha empezado (5.2f).
- [x] Revisión del autor en el navegador (5.2f): el aviso, la barra de selección, el desplazamiento y la duración del «Deshacer».
- [x] El recordatorio de las entregas cercanas, con quién falta (7.4d).

## Fuera de alcance

- Probar como alumno desde el banco, sin abrir el formulario ([PENDIENTES](../PENDIENTES.md)).

## Pulido pendiente

—
