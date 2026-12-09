# 02 · Catálogo de ejercicios

`/alumno` · Alumno · Capa 1 · 3 h

## Objetivo

Que el alumno vea los ejercicios asignados a sus grupos, una pestaña por grupo y agrupados por bloque, con su dificultad, su estado y su progreso, y que abra cualquiera con un clic (RF-02).

## Datos

- Lee `ExerciseService.listAssigned(userId)` con `resource()`, con el usuario de `AuthStore`. Sin store (4.5): todo lo demás se deriva con `computed()`.
- Cada ejercicio asignado trae el ejercicio (título, dificultad y contenidos), su grupo con su asignatura, su bloque con su título (traducibles), el estado del intento que cuenta (el primero entregado), cuándo cambió por última vez, las pistas pedidas en él con el nivel alcanzado, la práctica posterior y cuántas veces se repitió (D-034, D-046). Lo oculto por el docente no llega (RLS).
- El grupo de la pestaña va en la URL (`?grupo=`), que se lee de `ActivatedRoute`; el texto buscado, en `?buscar=` y el estado, en `?estado=` (7.4h1).
- Los grupos de cursos anteriores en los que estuvo el alumno siguen saliendo, con sus intentos: le sirven de repaso (decidido en el 7.4a). Sus pestañas van al final, del más reciente al más antiguo, y llevan el curso («Programación básica · 2025/26»), y el catálogo abre en una del curso actual (7.4b). `AssignedGroup` trae el curso de su clase.
- No escribe nada: abrir un ejercicio crea el intento en la pantalla de trabajo (1.3).

## Contenido y disposición

- Referencia: boceto (figura 7 de la memoria) y prototipo (figura 16).
- Cabecera: el `h1` «Ejercicios» y una línea de ayuda con el nombre del alumno («Hola, Lucía. Elige un ejercicio. Tu progreso se guarda automáticamente»).
- Con más de un grupo, pestañas (`mat-tab-nav-bar`, enlaces) con el nombre de la asignatura de cada uno (y el del grupo si dos del mismo curso comparten asignatura; los de cursos anteriores, con el curso), debajo de la tarjeta destacada; el resumen y los bloques son los del grupo de la pestaña (2.5c, 7.4b).
- Resumen (1.2b): el progreso del grupo «n/N superados» en grande, con una barra de progreso determinada, y contadores por estado («1 listo para entregar», «2 con fallos», «1 en curso», «7 entregados»; los que están a cero no salen). «Superados» cuenta los superados y los entregados (D-027); los contadores avisan de lo superado que falta por entregar.
- Tarjeta destacada (1.2b, D-034), en el color principal del tema y con la mascota (no en el móvil):
  - «Continúa donde lo dejaste»: el intento abierto (en curso, con fallos o superado sin entregar, también una práctica) que cambió el último, en cualquier grupo;
  - si no hay ninguno abierto, «Tu siguiente ejercicio»: el primero sin empezar;
  - con todo entregado, en su lugar, «¡Enhorabuena, Lucía!» con la mascota contenta.
    Lleva el título, «asignatura (con varios grupos) · título del bloque · contenidos», el chip de estado y el botón relleno con flecha.
- Buscar y filtrar (7.4h1), entre el resumen y los bloques: un campo «Buscar por título o contenido» y un desplegable «Estado» (Todos, Sin entregar, Sin empezar, En curso, Con fallos, Superado, Entregado, con los nombres de los chips). La búsqueda no distingue acentos ni mayúsculas y exige todas las palabras escritas en el título o los contenidos del ejercicio (no en el título del bloque). Con un filtro puesto, los bloques salen desplegados con solo los ejercicios que lo cumplen (los que quedan sin ninguno no salen), los puntos y «n/N superados» de cada bloque siguen contando todo, y una línea dice «3 de 15 ejercicios» con «Quitar los filtros». Sin coincidencias, «Ningún ejercicio coincide». El filtro vale para el grupo de la pestaña abierta, y «Quitar los filtros» devuelve el foco al campo.
- Un bloque tras otro, en orden, cada uno sobre una superficie propia: un `h2` con su título («Tema 1: Bucles», «Recuperación del tema 2»; sin número, que solo ordena), un punto por ejercicio del color de su estado y su propio «n/N superados»; debajo, la lista de ejercicios separados por líneas. Cada bloque se pliega y despliega desde su encabezado; al llegar, los entregados enteros empiezan plegados y los que tienen algo pendiente, abiertos (uno superado con algo sin entregar sigue abierto).
- Cada ejercicio:
  - un círculo con su número dentro del bloque, o ✓ si está superado, del color de su estado (decorativo: el chip lo dice con texto);
  - título del ejercicio (`h3`) y, debajo, sus contenidos separados por «·» («Bucles · rangos · condicionales»);
  - si está superado sin entregar, «Listo para entregar»;
  - si el intento tiene pistas pedidas, «n pistas pedidas · nivel n»;
  - si el alumno lo practicó de nuevo, «Repetido N veces» (2.5c);
  - chip de dificultad (neutro) y chip de estado (color e icono);
  - el botón según el estado: «Empezar» si no está empezado, «Continuar» si está en curso, con fallos o superado (o si tiene una práctica abierta), y «Repasar» si está entregado. «Continuar» es el principal (relleno); «Empezar», tonal, y «Repasar», con borde, para que destaque lo que está a medias. Todos con el mismo ancho mínimo, para que queden alineados.
- Escritorio y tablet: una fila por ejercicio, con el círculo y el texto a la izquierda y chips y botón a la derecha. Móvil (375 px): el título y los contenidos arriba, y debajo los chips y el botón; el resumen apila los contadores bajo la barra.
- La lista crece con la página: es el contenido principal y no tiene una zona propia con scroll.

## Interacciones

- **Empezar, Continuar o Repasar:** navega a `/alumno/ejercicio/:id` (`:id` es la asignación). Es un enlace con aspecto de botón, porque cambia de página.
- **Pestaña de un grupo:** cambia `?grupo=`; recargar o «Atrás» la conservan.
- **Buscar o elegir un estado** (7.4h1): cambia `?buscar=` y `?estado=` sin añadir una entrada al historial (`replaceUrl`), así que recargar o compartir el enlace conserva el filtro y «Atrás» no pasa por cada letra.
- **Encabezado de un bloque:** la pliega o la despliega; el chevron gira (sin animación con `prefers-reduced-motion`).
- **Reintentar** (estado de error): vuelve a cargar la lista.
- **Al volver de un ejercicio** (7.4n4, D-160), con la flecha, la asignatura de su cabecera, «Ejercicios» de la barra o «Atrás»: una vez cargada de nuevo la lista, el ejercicio queda a la vista, en el centro, y su enlace («Continuar: FizzBuzz») recibe el foco; si estaba en un bloque entregado entero, ese bloque sale desplegado. No se guarda nada: la página sabe de dónde viene por el router, así que la lista nunca muestra estados viejos. Si un filtro u otra pestaña lo dejan fuera, la página se queda como al llegar.

## Estados

- **Cargando:** esqueletos con la forma de las tarjetas (`shared/skeleton/`), solo si la espera pasa de 300 ms.
- **Vacío:** la mascota en reposo y «Aún no tienes ejercicios asignados. Cuando tu docente te asigne alguno, aparecerá aquí» (`shared/empty-state/`).
- **Error:** mensaje según el tipo de error y botón «Reintentar» (`shared/load-error/`).
- **Con datos:** los bloques con sus tarjetas.

## Accesibilidad

- Al llegar, el foco va al `h1` y la pestaña dice «Ejercicios · TutorIA». Al volver de un ejercicio, va al enlace de ese ejercicio, como un diálogo devuelve el foco a lo que lo abrió (7.4n4, D-160).
- Encabezados en orden (`h1` → `h2` por bloque → `h3` por ejercicio) y cada bloque es una lista (`ul`).
- Bloques plegables con el patrón de acordeón de las prácticas de ARIA: un botón dentro del `h2`, con `aria-expanded` y `aria-controls` hacia su lista. Su nombre lee el título y el progreso («Tema 1: Bucles y condicionales 2/2 superados»); los puntos de estado son decorativos (`aria-hidden`).
- Las pestañas siguen el patrón de Material (`role="tablist"` con nombre «Asignaturas», cada una `tab` con `aria-selected` y el panel `tabpanel`). Un título sin traducción lleva su `lang`.
- El resumen, la tarjeta destacada y cada bloque son regiones con nombre (`section` con `aria-labelledby`).
- El nombre accesible de cada botón incluye el título del ejercicio («Empezar: Contar números pares»), para que los botones no suenen todos igual fuera de contexto. El texto visible va al principio del nombre (WCAG 2.5.3).
- La barra de progreso tiene nombre («Ejercicios superados») y su valor.
- Mientras carga, la zona tiene `aria-busy`, el esqueleto `aria-hidden` y un «Cargando los ejercicios…» para el lector de pantalla. El error se anuncia con `role="alert"`.
- El chip de estado no depende solo del color: lleva icono y texto.

## Criterios de aceptación

- [x] Lucía Martín ve los 8 ejercicios de 1.º DAW A agrupados en las sesiones 1 a 4, con sus títulos, el estado de su último intento y el progreso correcto (en el 2.5c, bloques «Tema 1» a «Tema 4» y la recuperación).
- [x] Lucía ve su último ejercicio, superado sin entregar, como «Listo para entregar» en la tarjeta destacada, en el resumen y en la sesión 4, que no empieza plegada (1.2b).
- [x] Hugo ve «Continúa donde lo dejaste» con el intento que tocó el último; un alumno sin empezar, «Tu siguiente ejercicio»; Aya, con todo entregado, la enhorabuena (1.2b).
- [x] Una sesión sin título (1.º DAM B, sesión 2) se muestra como «Sesión 2» (1.2b; desde el 2.5c todo bloque tiene título).
- [x] Cada tarjeta muestra los contenidos del ejercicio y, si las hay, las pistas pedidas con su nivel.
- [x] Cada botón dice Empezar, Continuar o Repasar según el estado y abre su ejercicio.
- [x] Los bloques entregados enteros empiezan plegados, y cualquiera se pliega y despliega con el ratón o el teclado.
- [x] Con latencia, aparecen los esqueletos; sin latencia, no parpadean.
- [x] Lucía, en dos asignaturas, ve sus pestañas («Programación básica» y «Desarrollo web en entorno cliente»), con el resumen y los bloques de cada una, y la pestaña sigue al recargar (2.5c).
- [x] Los bloques salen por su título y el oculto («Repaso final») y la asignación oculta de la recuperación no aparecen; «Repetido 1 vez» en el ejercicio que practicó (2.5c).
- [x] Un alumno sin ejercicios ve el estado vacío, y un error de red muestra el mensaje con «Reintentar», que funciona.
- [x] Responsive a 375, 768 y 1280 px sin scroll horizontal; axe sin infracciones en claro y oscuro.
- [x] Escribir «vector» deja solo los ejercicios que lo tratan, y el estado «Con fallos» o «Sin entregar» deja los que lo cumplen; los dos juntos se suman, y «Quitar los filtros» lo devuelve todo (7.4h1).
- [x] Al volver de «FizzBuzz», al final de la lista, la página baja hasta él con el foco en «Continuar: FizzBuzz»; al volver de «Invertir un vector», su bloque entregado sale desplegado; con la red simulada normal y sin espera (7.4n4).

## Fuera de alcance

Nada de momento.

## Pulido pendiente

Se rellena si se agota el tiempo de la pantalla.
