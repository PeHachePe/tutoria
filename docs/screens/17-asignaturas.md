# 17 · Asignaturas

`/admin/asignaturas?buscar=&pagina=` · Administrador · Capa 2 · 0,5 h (7.4k5)

## Objetivo

Que la administración gestione las asignaturas que los docentes eligen para sus clases, con su nombre en cada idioma (2.5c). Hasta el 7.4k5 eran una sección de Sistema (ficha 12); salen a su pantalla, con búsqueda y páginas como Usuarios, porque un centro tiene unas decenas y no tienen que ver con el proveedor de IA (D-148).

## Datos

- `AdminService.listSubjects()` y `saveSubject()`.
- Sin store: el estado es de la pantalla (`resource()` y un `linkedSignal` que se cambia en el sitio al guardar).
- Funciones puras: `filterSubjects()`, `subjectRows()` y `SUBJECTS_PAGE_SIZE` (`subject-list.ts`); `toSubjectFormModel()`, `toSubjectDraft()` y `subjectSchema()` (`subject-form.ts`); y `pageOf()` y `searchable()` de `shared/`.

## Contenido y disposición

Una columna a todo el ancho, como Usuarios e Informes:

- Cabecera: «Asignaturas», lo que es la pantalla y «Nueva asignatura».
- Buscar por nombre, en cualquier idioma, sin tildes ni mayúsculas: «programacion» encuentra «Programación básica» por su nombre en español y por «Programming basics».
- «21 asignaturas», o «4 asignaturas de 21» al buscar, con `aria-live`; con búsqueda y resultados, «Quitar la búsqueda» a su lado.
- La lista, en una tarjeta que se desplaza dentro de su zona (`list-page` y `list-zone`, D-148), por nombre en el idioma de la interfaz: cada asignatura con su nombre (con su `lang` si se ve en otro idioma), los idiomas en que está («ES · EN · CA», dicho entero para el lector de pantalla) y «Editar».
- 10 por página, con el paginador solo si hay más.
- El diálogo de la asignatura, el de Sistema hasta ahora (ficha 12): idioma en que se escribe, nombre y traducciones opcionales; ningún nombre puede repetir el de otra en ese idioma.

## Interacciones

- **Buscar:** cambia la URL sin llenar el historial y vuelve a la primera página; solo espacios no buscan nada.
- **«Quitar la búsqueda»:** todas otra vez; el foco va al buscador.
- **Paginar:** la página en la URL; el foco vuelve a la lista, arriba.
- **«Nueva asignatura» / «Editar»:** el diálogo; al guardar, «Asignatura creada» o «Asignatura guardada» y la asignatura aparece o cambia en su orden. Cancelar no dice nada.

## Estados

- **Cargando:** esqueleto.
- **Vacío:** «Aún no hay asignaturas», «Cada grupo es de una asignatura: crea la primera.». Sin coincidencias, «Ninguna asignatura coincide» con «Quitar la búsqueda».
- **Error:** `LoadError` con «Reintentar»; «Nueva asignatura», deshabilitada mientras tanto.
- **Con datos:** las 21 asignaturas del seed.

## Accesibilidad

- La lista se nombra con la línea del número, que se anuncia al buscar.
- «Editar» dice cuál («Editar Programación básica»).
- La zona de la lista es enfocable para devolverle el foco al paginar.

## Criterios de aceptación

- [x] Buscar en el nombre de cualquier idioma y paginar, en la URL.
- [x] Crear y editar asignaturas con sus traducciones (2.5c), como en Sistema.
- [x] La misma disposición que Usuarios e Informes, con una sola barra de desplazamiento.
- [ ] Revisión visual del autor.

## Fuera de alcance

- Eliminar asignaturas: los grupos y ejercicios las referencian.

## Pulido pendiente

—
