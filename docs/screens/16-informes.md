# 16 · Informes del tutor

`/admin/informes?buscar=&estado=&pagina=` · Administrador · Capa 2 · 1 h (7.4k5)

## Objetivo

Que la administración, que se ocupa del proveedor de IA y de las instrucciones del tutor, lea lo que los alumnos envían con «Informar de un problema» (fichas 04 y 15): la conversación tal como la vieron, con la versión de la instrucción, el modelo, las consultas y lo que devolvieron, y las acciones de cada respuesta, para entender qué falló sin pedirle nada al alumno (D-145, D-148).

## Datos

- `AdminService.listTutorReports()`: todos los informes, del más nuevo al más antiguo, cada uno con su alumno (`id` y nombre) y, si es de un ejercicio, el ejercicio del intento. `reviewTutorReport(id)` lo marca como revisado y devuelve cuándo; marcarlo otra vez devuelve la primera fecha.
- `TutorReportsStore` (§4.5): los informes y cuántos quedan por revisar, compartidos con el número del menú (`StaffLayout`), que baja en cuanto se marca uno. Solo carga para la administración. Al entrar en la pantalla se recarga, para que salgan los enviados desde la última visita.
- Funciones puras: `filterReports()` y `REPORTS_PAGE_SIZE` (`report-filter.ts`); `reportPlace()`, `turnOpening()` y `languageName()` (`report-labels.ts`); y `pageOf()` y `searchable()` de `shared/`.
- En Supabase, la tabla `tutor_report` (RLS: solo la administración lee; nadie inserta directamente) y las funciones `report_tutor_problem()` (el alumno, de su intento o de su conversación general, 20 al día) y `review_tutor_report()`.

## Contenido y disposición

Una columna a todo el ancho, como Usuarios y Asignaturas:

- Cabecera: «Informes del tutor» y lo que es la pantalla.
- Filtros, en la URL, en una fila desde `sm`: buscar por alumno, ejercicio o comentario (sin tildes ni mayúsculas, también en el nombre de la página: «ejercicios» encuentra los de la conversación general en Ejercicios) y el estado («Sin revisar», por defecto, «Revisados» o «Todos»).
- «21 informes», o «3 informes de 27» al filtrar, con `aria-live`; con filtros y resultados, «Ver todos» a su lado.
- La lista, en una tarjeta que se desplaza dentro de su zona (`list-page` y `list-zone`, D-148): cada informe con el alumno, la fecha, dónde estaba («Ejercicio «Suma de un vector»», «Conversación general, en Ajustes» o «Conversación general»), el comentario en dos líneas como mucho (o «Sin comentario»), «Sin revisar» o «Revisado» con su icono, y «Ver».
- 10 por página, con el paginador solo si hay más.
- **El diálogo del informe:** «Informe de Lucía Martín Gómez»; una lista con Enviado, Dónde, Intento (si es de un ejercicio), Idioma, Versión, Navegador y Revisado («Todavía no»); «Qué ha pasado», el comentario o «Sin comentario»; y «La conversación», un turno por tarjeta: la hora, la versión de la instrucción y el modelo; «Alumno:» y la pregunta, o cómo empezó sin ella («Pidió una pista.», «El tutor intervino sin que se lo pidiera.»); «Tutor:» o «Tutor (pista 2 de 3):» y la respuesta, o «La respuesta no llegó.»; «Consultas:» con sus nombres; «Lo que devolvió», desplegable, con el JSON de cada consulta; y una línea por acción, «Acción (pending): navigate {"page":"settings"}». Al pie, «Cerrar» y «Marcar como revisado».

- **La ayuda guiada** (7.4i5, ficha 13): «Conocer Informes» (la búsqueda y el estado, la lista y «Ver») y la tarea «Revisar un informe del tutor» (filtrar, abrir uno con «Ver» y «Marcar como revisado», que si el informe ya lo estaba lo dice y termina). Las anclas están en los filtros, en la lista, en el primer «Ver» y en el botón del diálogo.

## Interacciones

- **Buscar y filtrar:** cambian la URL sin llenar el historial, y vuelven a la primera página.
- **«Ver todos»** (junto al número o en un estado vacío): quita la búsqueda y enseña todos los estados; el foco va al buscador.
- **Paginar:** la página en la URL (`pagina`); el foco vuelve a la lista, arriba.
- **«Ver»:** abre el informe entero.
- **«Marcar como revisado»:** «Marcando…» mientras tanto; el diálogo se cierra, el aviso «Informe marcado como revisado», el número del menú baja y, en «Sin revisar», el informe sale de la lista. Si falla, el diálogo sigue abierto con «No se ha podido marcar como revisado. Inténtalo de nuevo.».

## Estados

- **Cargando:** esqueleto de los filtros y tres filas.
- **Vacío:** «No hay informes», «Cuando un alumno informe de un problema con el tutor, aparecerá aquí.». Con todos revisados, «Ya están todos revisados» con «Ver todos»; sin coincidencias, «Ningún informe coincide» con «Ver todos».
- **Error:** `LoadError` con «Reintentar».
- **Con datos:** los informes que se envíen con los datos simulados, en memoria; con Supabase local, los de la base.

## Accesibilidad

- La lista se nombra con la línea del número (`aria-labelledby`), que se anuncia al filtrar.
- «Ver» dice de quién («Ver el informe de Lucía Martín Gómez»).
- La zona de la lista es enfocable (`tabindex="-1"`) para devolverle el foco al paginar, con su contorno.
- Lo que escribió el alumno y lo que devolvió el modelo se ven como texto, nunca como marcado.

## Criterios de aceptación

- [x] Los informes sin revisar, del más nuevo al más antiguo, con quién, cuándo, dónde y qué escribió.
- [x] Buscar, filtrar por estado y paginar, en la URL.
- [x] El informe entero, con cada turno como lo vio el alumno, su instrucción, su modelo, sus consultas con lo que devolvieron y sus acciones.
- [x] Marcarlo como revisado baja el número del menú al momento.
- [x] Una sola barra de desplazamiento, la de la lista, en escritorio y tableta; en el móvil, la de la página.
- [x] La ayuda guiada de la pantalla: su recorrido y su tarea (7.4i5).
- [ ] Revisión visual del autor.

## Fuera de alcance

- Contestar al alumno o borrar informes: se ven y se marcan.

## Pulido pendiente

—
