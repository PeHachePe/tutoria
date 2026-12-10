# 09 · Histórico

`/docente/historico?grupo=` y `/docente/historico/:intento` · Docente y administrador · Capa 2 · 3 h (4.4, datos simulados), 2 h (4.5, datos reales) y 3 h (7.4d, rehecho)

## Objetivo

Que el docente, fuera de clase, vea lo que ya pasó en un grupo (RF-13, CU-04 3b; figuras 10 y 19 de la memoria) para tres decisiones (D-068, D-118): si el grupo gana autonomía (la gráfica de pistas y la frase que la lee), qué repasar (cada bloque con sus ejercicios y su entrega, con quién faltó, D-054) y a quién seguir de cerca (el alumnado, bloque a bloque). Todo a la vista, sin elegir nada. Describe sin clasificar: ni rankings ni orden por cifras, y las listas de personas van por nombre.

## Datos

- `BlockService.listGroups()`: los grupos del docente con su asignatura (la administración, todos).
- `StatsService.latestGroupId()`: el grupo del intento que cambió el último, de los que el usuario da (la administración, de todos).
- `StatsService.groupHistory(groupId)`: el alumnado matriculado hoy; de cada bloque del grupo en orden, las cuentas en bruto (asignaciones que cuentan, intentos que cuentan, alumnos activos, pistas, superados, mediana de segundos entre abrir y entregar, quiénes se atascaron con el código, con su nombre desde el 7.4j, y cuándo se abrió el primer intento y cambió el último) y las mismas cuentas de cada uno de sus ejercicios; de cada fecha de entrega (bloque y fecha) de lo que el alumnado ve, las entregas a tiempo, en las últimas 24 horas (`DEADLINE_LAST_HOURS`), después del plazo y quién tiene algo sin entregar; y de cada alumno, por nombre, sus intentos que cuentan (ejercicio, intento y estado). `not_found` si el grupo no es suyo.
- Cuenta solo el intento que cuenta de cada alumno y asignación (`countedAttempt()`, D-046): la práctica no. Las asignaciones que cuentan son las que el alumnado ve o en las que alguien trabajó. Superado es el intento que cuenta en `passed` o `submitted`.
- Sin store: dos `resource()` en la página (los grupos con el más reciente, y el histórico). No escribe nada.
- Funciones puras: `groupHistoryOf()` (simulados), `longestFailureStreak()` y `formatDuration()` (en `shared/`), `averageHints()`, `solvedPercent()`, `isStarted()`, `isRepresentative()`, `formatAverage()`, `formatPercent()`, `hintTrend()` y `missingNames()`.
- En Supabase, las RPC `group_work_stats`, `group_deadline_stats` (4.5) y `group_student_attempts` (7.4d), las tres `security definer` y con las mismas reglas que los datos simulados.

## Contenido y disposición

Referencia: figura 19 (la gráfica con su frase). Una sola columna a todos los anchos, con tres tarjetas a todo el ancho.

- **Cabecera:** la asignatura encima (`eyebrow`), «{grupo} · Histórico» y, con más de un grupo, el selector de curso y grupo.
- **Evolución del grupo:** la frase que lee la tendencia («Las pistas bajan de 1,1 a 0,0 por ejercicio: el grupo recurre cada vez menos a la ayuda»), la leyenda («Cuenta para la tendencia» y «Menos de media clase: no cuenta», solo si hay alguna barra gris), una barra por bloque empezado con su valor encima y su título debajo, y qué mide la gráfica. Los bloques que ha trabajado menos de media clase van en gris con «1 alumno» debajo y no cuentan para la frase. Las barras miden de 4 a 10 rem; si no caben, la gráfica se desplaza dentro de su tarjeta. Con un solo bloque empezado no hay gráfica: «Aún no hay evolución que comparar: el grupo solo ha trabajado un bloque».
- **Bloque a bloque:** una tabla con cada bloque empezado, en su orden: el título, cuándo se trabajó («6 oct» o «29 oct – 2 dic»), «Lo trabajaron» («24 de 24»), «Superado» (de los ejercicios de la clase), «Pistas por ejercicio», «Tiempo» (la mediana entre abrir y entregar, o «—» sin entregas) y «Se atascaron» («6 de 24» o «Nadie»). Bajo la fila del bloque, si alguien se atascó, «Se atascaron en alguna prueba:» con sus nombres, cada uno enlazado a su ficha en el mismo grupo (7.4j, D-134). Debajo de cada bloque, una fila por ejercicio con las mismas cifras (atascados como número, solo si los hay) y su entrega, si tiene fecha (una por fecha): «Entrega: vie 6 nov, 23:59 · hace 12 días», las entregas a tiempo («40 de 72 a tiempo»; si la fecha aún no ha llegado, «3 de 48 entregadas»), las de las últimas 24 horas y las de después del plazo (solo si no son cero) y quién falta, siempre a la vista: «Faltan 19: Ana López, Bruno Gil (falta 1 de 3) y …». Solo quien entregó una parte dice cuánto le queda. Si nadie ha entregado, «Nadie ha entregado todavía»; si todos, «Todo entregado». El nombre del bloque o del ejercicio queda fijo al desplazarse de lado.
- **El alumnado, bloque a bloque:** una fila por alumno, por nombre (que lleva a su ficha, 7.4j), y una columna por bloque empezado. Cada celda dice cuántos ejercicios del bloque superó: un ✓ si los superó todos, «1 de 3» si no, o «–» si no lo empezó. La tabla mide lo que sus columnas, y el nombre queda fijo al desplazarse de lado. Debajo, la leyenda: «Todo superado», «“1 de 3”: ejercicios superados del bloque», «–: sin empezar» y «Pulsa una celda para ver sus ejercicios».

## Interacciones

- **Cambiar de grupo:** cambia `?grupo=` (y quita un `?bloque=` de un enlace antiguo).
- **Abrir una celda del alumnado:** un menú con los ejercicios del bloque y su estado («Entregado», «Superado», «Con fallos», «En curso», «Sin empezar»). Uno empezado abre su detalle del intento en `/docente/historico/:intento`, con «Volver al histórico» al mismo grupo; uno sin empezar sale desactivado.
- **Al llegar sin grupo en la URL,** el de actividad más reciente de este curso y, si no hay ninguno, el primero del curso.
- **WebMCP** (`getBlockProgress`, 7.4l, D-173): un agente del navegador lee las cifras de la tabla de bloques de un grupo y, de un bloque, las de cada ejercicio y sus fechas de entrega, con quién falta.

## Estados

- **Cargando:** esqueleto con la forma de las tres tarjetas, con `aria-busy` y «Cargando el histórico…».
- **Vacío:** sin grupos, «Aún no tienes grupos» con «Crear tu clase»; con el grupo sin ningún bloque empezado, «Este grupo aún no tiene actividad».
- **Error:** de los grupos y del histórico, cada uno con «Reintentar».
- **Con datos:** lo descrito arriba.

## Accesibilidad

- La gráfica es una lista (`ol`) con nombre, que se lee como texto («Tema 1: Bucles y condicionales: 1,1 pistas por ejercicio»); el valor dibujado y la barra son decorativos. «1 alumno» está en texto.
- El gris se explica en la leyenda y en texto.
- Las dos tablas tienen `caption`, sus filas tienen cabecera (`th scope="row"`) y, como se desplazan de lado, su contenedor es una región con nombre que toma el foco.
- Cada celda del alumnado es un botón con nombre propio («Ana López, Tema 4: Cadenas y formato: 1 de 3 superados. Ver sus ejercicios»), que contiene lo visible (WCAG 2.5.3). En su menú, un ejercicio sin empezar está desactivado pero se alcanza (`disabledInteractive`), así que el lector de pantalla también lo dice.
- Al llegar, el foco va al `h1` (`HeadingFocus`).

## Criterios de aceptación

- [x] Gráfica propia de pistas por ejercicio, bloque a bloque, con su leyenda y la frase de la tendencia sobre los bloques representativos; sin gráfica con un solo bloque.
- [x] Todos los bloques empezados a la vista, con cuándo se trabajaron, sus cifras, sus ejercicios y su entrega (7.4d).
- [x] El alumnado bloque a bloque, por nombre, con cada celda hasta el detalle del intento y la vuelta al histórico (7.4d).
- [x] Abre en el grupo con actividad más reciente (7.4d).
- [x] Selector de grupo con su asignatura, solo con más de un grupo.
- [x] Solo cuenta el intento que cuenta de cada asignación (D-046).
- [x] La entrega de cada bloque: a tiempo, en las últimas 24 horas, después y quién falta, por nombre, a la vista y sin etiquetar (D-054).
- [x] Sin huecos ni desplegables: lo que se viene a buscar se ve sin pulsar.
- [x] Estados de carga, vacío (sin grupos y sin actividad) y error con reintento.
- [x] Los datos reales, con las mismas cifras que los simulados (4.5 y 7.4d).

## Fuera de alcance

- Las entregas que vienen, como recordatorio: su sitio es Bloques, donde se ponen las fechas, que recuerda las de los últimos y los próximos 14 días con quién falta (7.4d, D-118).
- La trayectoria de cada alumno: está en su ficha (ficha 14, 7.4j), a la que llevan los nombres de quien se atascó y del alumnado.
- El histórico por sesión: los bloques generalizan la sesión (D-046).

## Pulido pendiente
