# 15 · La mascota por toda el área del alumno

Todas las pantallas del alumno salvo la del ejercicio (`/alumno`, `/alumno/ajustes`, `/alumno/datos`) · Alumno · Capa 1 (con las herramientas del 2.5e) · ≈3 h (7.4k1), ≈3 h el servidor (7.4k2) y ≈1,5 h una sola mascota (7.4k3) ≈3 h lo que sabe del alumno (7.4k4a) y ≈2,5 h lo que enseña (7.4k4b) · D-137 a D-149

## Objetivo

Que el alumno tenga a mano al tutor también fuera de un ejercicio, para preguntar por sus ejercicios, por la app o por una duda general de JavaScript, sin que le dé nunca el código de un ejercicio (RF-05).

## Datos

- `TutorStore` provisto en el área del alumno (`student.routes.ts`), con la conversación general: sin intento, sin código y sin pistas graduadas (D-139). La pantalla del ejercicio provee el suyo, con el intento, que la tapa dentro.
- `TutorService.converse()` envía cada pregunta, con el idioma de la interfaz, y `TutorService.conversation()` carga lo hablado: una sola conversación por alumno, que no se corta (D-138).
- Las herramientas del área (2.5e): `getMyProgress`, `searchExercises`, `getSettings`, `openExercise`, `navigate` y `updateSettings`. Las del ejercicio (marcar líneas, señalar, ejecutar, tocar el código) no existen aquí. `getMyProgress` cuenta como el catálogo, por asignatura y en total: superados (de ellos, entregados y listos para entregar) y por superar (a medias, con pruebas que fallan y sin empezar), con las sumas hechas por la app (D-143).
- Lo que el alumno puede saber de sí mismo (7.4k4a, D-147): `getExerciseStats` (también fuera de un ejercicio, si dice cuál), `getDeadlines`, `getMyDifficulties`, `getMyActivity`, `getTutorQuota`, `getMyAccount` (con su profesor), `getBlocks`, `getExerciseInfo` y `getGuideSteps`, más `getTeacherView`, solo si pregunta qué ve su docente. Las declara el área (`selfTools`), así que valen igual dentro de un ejercicio, y las calcula la app con funciones puras (`self-queries.ts`) sobre su ficha (`StatsService.studentRecord`), el catálogo, la guía y dos funciones de la base (`my_group_teachers()` y `my_tutor_requests()`). Nunca datos de compañeros, valores de pruebas ocultas, lo que solo escribe el docente ni la configuración de la IA; la matriz de qué da cada una y quién lo ve, en D-147.
- `SettingsStore.mascotEverywhere`: el ajuste «Mostrar la mascota fuera de los ejercicios», guardado en la cuenta (7.4h2), como `mascotWelcomeSeen`, si ya vio la bienvenida.
- `TutorSpeaker` también en el área: «Escuchar» con la voz activada; «Dictar», siempre que el navegador reconozca la voz, y pulsarlo con la voz apagada la enciende (7.4i6, D-154, como en la ficha 04); la llamada, solo en el ejercicio.
- El tutor simulado responde con frases fijas por tema y usa las herramientas como en el ejercicio (`scriptedTools`). El real (7.4k2) es la función `tutor` con su instrucción `g2`, sobre la base que comparte con la v9 del ejercicio (D-141, D-143), y con la página en la que está el alumno, y guarda cada turno en `general_interaction`, que solo lee y borra su alumno (D-140). La aplicación muestra las 50 últimas interacciones; el modelo lee las 10 últimas.
- `SettingsStore.mascotHistory`: «Guardar la conversación en tu cuenta», activado por defecto. Desactivado, el servidor no guarda nada y `SessionConversation` la guarda en el `sessionStorage` de la pestaña, por usuario, hasta cerrar la pestaña, el navegador o la sesión (D-140).
- `TutorService.clearConversation()` borra toda la guardada; `TutorStore.clearConversation()`, también la de esta sesión.
- `MASCOT_OPEN` (7.4k3, D-146): si la mascota está abierta, un signal del área que leen la mascota general y la del ejercicio. La última respuesta vista la guarda cada `TutorStore` (`seenAnswerId`), y la pregunta a medias, su borrador: los dos siguen mientras el alumno está en un ejercicio.

## Contenido y disposición

Boceto, en escritorio, con el catálogo debajo:

```
┌───────────────────────────────────────────────────────────┐
│ TutorIA  Ejercicios                       ?  ◐  ES  (L)    │
├───────────────────────────────────────────────────────────┤
│  Ejercicios                                               │
│  [ Programación · 1.º DAW A ]                             │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐   ┌────────────┐  │
│  │ Bucles   │ │ Vectores │ │ Cadenas  │   │ 🐶 Tutor  – │  │
│  └──────────┘ └──────────┘ └──────────┘   │ ¡Hola, Lucía!│  │
│                                           │ Pregúntame  │  │
│                                           │ por tus     │  │
│                                           │ ejercicios… │  │
│                                           │ [¿Qué me    │  │
│                                           │  queda?]    │  │
│                                           │ [Pregunta…] │  │
│                                           └────────────┘  │
│                                                   (🐶)    │
└───────────────────────────────────────────────────────────┘
```

- **La mascota plegada:** abajo a la derecha, como en el ejercicio (ficha 04): un botón redondo con la mascota, que abre el panel encima. Con una respuesta sin ver, el punto y el bocadillo con sus primeras palabras.
- **El panel:** el mismo del tutor del ejercicio, 24rem de ancho, con la cabecera «Tutor» y «Minimizar el tutor». Sin medidor de nivel, «Pedir pista», llamada ni «Fijar»: aquí no hay pistas ni columna.
- **Sin conversación:** la mascota grande, «¡Hola, Lucía!», «Pregúntame por tus ejercicios, por la app o por una duda de JavaScript. Esta conversación solo la ves tú.» y tres preguntas sugeridas: «¿Qué me queda por hacer?», «Ponme uno de bucles» y «¿Cómo se escribe un bucle for?».
- **Conversación:** abajo, junto al campo, como en cualquier chat, con el saludo arriba, más pequeño y sin la mascota, que pasa a la cabecera: una conversación corta no deja el panel en blanco y una larga lo aparta al desplazarse. Como la del ejercicio: burbujas, separador de día, código del catálogo de sintaxis con «Copiar», lo que hizo con sus herramientas con sus botones («Abrir el ejercicio», «Ir a los ajustes», «Tema oscuro» con «Deshacer»), «Copiar» y, con la voz, «Escuchar».
- **La bienvenida, la primera vez:** con la mascota plegada y sin conversación, un bocadillo fijo, sin IA: «¿Te ayudo a elegir ejercicio?», que abre el panel; abrir la mascota o «Cerrar el aviso» lo quitan para siempre (se guarda en la cuenta). Espera al aviso de los datos (RF-07) y a la bienvenida de la ayuda guiada y su recorrido: nunca dos a la vez.
- **Móvil:** la mascota, más pequeña (3rem), abajo a la derecha; el contenido de la página deja un hueco al final de su altura, para que lo último nunca quede debajo. Abierta, el panel ocupa toda la pantalla, con «Minimizar el tutor».
- **Una sola mascota** (7.4k3, D-146): en el ejercicio, la misma mascota (`FloatingTutor`) abre el tutor de su intento cuando flota (ficha 04), en la misma esquina y del mismo tamaño, y queda abierta o plegada como estaba fuera; al salir, vuelve a la conversación general igual. Fijada a la derecha, es la columna del tutor, como siempre. En el móvil, dentro del ejercicio es la pestaña «Tutor» y la mascota vuelve plegada. La página del ejercicio aparece con su fundido, pero la mascota no. Con las barras de desplazamiento de Windows, entre una página que se desplaza y otra que no, se desliza de lado lo mismo que se mueve la cabecera, en 300 ms (transiciones de vista; quieta con `prefers-reduced-motion`).
- **En qué conversación está:** bajo «Tutor», una línea: «Conversación general» fuera de los ejercicios y «Sobre este ejercicio» dentro, también en la columna y en la pestaña; es la descripción de la región.

## Interacciones

- **Abrir y minimizar:** la mascota abre el panel con el foco en la pregunta; «Minimizar el tutor», la mascota o Esc lo pliegan y el foco vuelve a la mascota.
- **«Más opciones»** (7.4k5, D-148): como en el tutor del ejercicio (ficha 04), «Copiar la conversación» e «Informar de un problema», sin «Descargar la conversación». El informe lleva la página en la que está el alumno (Ejercicios, Ajustes o «Datos registrados») en lugar del ejercicio, y el diálogo avisa de que la conversación, que hasta entonces solo veía el alumno, la leerá la administración.
- **Preguntar:** Intro o enviar; Mayús + Intro, nueva línea; las sugerencias, de un clic.
- **Herramientas:** las consultas, al momento («Ha consultado tu progreso», «Ha consultado tus fechas de entrega», «Ha consultado lo que ve tu docente»…); abrir un ejercicio o ir a los ajustes, con su botón; un ajuste, al momento con «Deshacer». Al abrir un ejercicio, el panel se pliega con la página: allí está su tutor. Nunca hay un botón para ir a la página en la que ya está el alumno: la app lo quita aunque el modelo lo pida (al catálogo con una asignatura sí, porque cambia de pestaña).
- **Pedir un ejercicio** (7.4k4a): por tema, dificultad y asignatura a la vez («uno medio de bucles de Entorno cliente»): el botón abre el primero que encaja y aún no ha superado, solo de esa asignatura, y dice lo pedido con palabras («Abrir uno de dificultad media», «Abrir uno de «bucles»»). Si no hay ninguno, el tutor lo dice.
- **Lo que enseña** (7.4k4b, D-149): como en el tutor del ejercicio (ficha 04), la tarjeta del progreso, barras, sectores, anillo o una tabla con los datos de la consulta, y las respuestas sugeridas con «Otra respuesta». Al preguntar «¿qué me queda?», la tarjeta, con lo listo para entregar resaltado. El panel es estrecho: una gráfica o una tabla que no cabe se desplaza dentro de su recuadro, nunca la conversación.
- **Pedir la solución de un ejercicio:** la broma de siempre y una invitación a abrirlo, donde el tutor tiene las pistas.
- **Ocultarla:** el ajuste «Mostrar la mascota fuera de los ejercicios» de Ajustes › Mascota. Oculta, no hay conversación general; la del ejercicio sigue.
- **No guardarla** (7.4k2): «Guardar la conversación en tu cuenta», en Ajustes › Mascota, con su explicación debajo: desactivado, solo dura mientras la pestaña está abierta. Lo ya guardado sigue hasta borrarlo.
- **Borrarla** (7.4k2): «Borrar la conversación general», en Ajustes › Mascota (7.4i5: con «general» para no confundirla con la de cada ejercicio). Un diálogo pregunta «¿Borrar toda la conversación general con la mascota?», dice que se borra lo guardado y lo de esta sesión, que no se puede deshacer y que las conversaciones del tutor de cada ejercicio no se tocan, con el foco en «Cancelar». Después, «Conversación borrada.» o el aviso de que no se pudo.

## Estados

- **Cargando, error al cargar, respondiendo y respuesta fallida:** los del tutor del ejercicio (ficha 04).
- **Vacío:** la bienvenida con sus sugerencias.
- **Oculta** (ajuste): ni mascota ni hueco al final de la página.
- **Modo examen** (7.4i2, D-137, D-150): con un grupo del alumno en modo examen, la mascota desaparece de toda el área, con su hueco, y encima de cada página sale el aviso del tutor del ejercicio (ficha 04): «Modo examen: tutor apagado. Lo ha activado tu docente de …». Vuelve, como estaba, cuando el docente lo desactiva. El servidor tampoco responde a la conversación general.

## Accesibilidad

- La mascota es un botón «Abrir el tutor» / «Cerrar el tutor», con `aria-expanded` y `aria-controls`, y con un punto, «Abrir el tutor, respuesta nueva».
- El panel es la región «Tutor», como en el ejercicio; plegado, la respuesta nueva se anuncia una vez en su propia región `polite`.
- Va después del contenido de la página en el orden del teclado, y nunca roba el foco. Lo que recibe el foco o se desplaza a la vista queda por encima de ella, nunca debajo (WCAG 2.4.11).
- axe sin infracciones en claro y oscuro, plegada, abierta, con conversación y con la bienvenida.
- Lo que dibuja (7.4k4b) es una figura con su título; las barras y los sectores son decorativos, y lo que se lee es su lista o su leyenda, con cada cifra separada de su nombre. La tabla es nativa, con su título, en una región que alcanza el teclado para desplazarla. Las respuestas sugeridas son una lista de botones, «Respuestas sugeridas».

## Criterios de aceptación

- [ ] En el catálogo, Ajustes y «Datos registrados» sale la mascota; en el ejercicio, solo la de su tutor.
- [ ] «¿Qué me queda por hacer?» responde con los datos del alumno; «Practicar bucles» (o «practicar if») deja «Practicar «bucles»», que abre uno; si ningún ejercicio asignado encaja, la respuesta dice «No he encontrado ningún ejercicio de «…»» y no un fallo (7.4i5); «pon el modo oscuro» lo aplica con «Deshacer».
- [ ] Pedir la solución recibe la broma y no da código; una duda de sintaxis recibe el ejemplo del catálogo.
- [ ] La conversación sigue al recargar y al volver de un ejercicio.
- [ ] Con el ajuste desactivado no hay mascota, y se recuerda en la cuenta.
- [ ] En el móvil no tapa nada al final de la página, y abierta ocupa la pantalla.
- [ ] La bienvenida sale una sola vez.
- [ ] Con Supabase, la conversación responde como con los datos simulados y se guarda solo para su alumno (7.4k2).
- [ ] Sin guardar en la cuenta, la conversación sigue al recargar y se pierde al cerrar la pestaña o la sesión, sin nada nuevo en el servidor.
- [ ] «Borrar la conversación general» pregunta antes, borra la de la mascota y no las de los ejercicios, y lo dice.
- [ ] «Datos registrados» dice que se guarda la conversación con la mascota, que solo la ve el alumno y dónde borrarla.
- [ ] «¿Cuántos me quedan?» da las cifras de cada asignatura y el total, que cuadran con el catálogo, con lo listo para entregar primero; en el catálogo no ofrece «Ir a los ejercicios» (7.4k2, D-143).
- [ ] «Llévame al más difícil» ofrece abrir un ejercicio avanzado (7.4k2, D-143).
- [ ] «Llévame a uno medio de entorno cliente» abre uno de dificultad media de esa asignatura, con «Abrir uno de dificultad media» (7.4k4a).
- [ ] «¿Cuándo tengo que entregar?», «¿Cuántas preguntas me quedan?» y «¿Quién es mi profe?» responden con los datos del alumno y dicen qué han consultado; «¿Qué ve mi profe de mí?» da lo que registra la ficha, sin juzgar, y la mascota no lo saca si no se pregunta (7.4k4a).
- [ ] Fuera de un ejercicio, «¿cómo voy en Suma?» da sus ejecuciones, fallos y pistas; sin decir cuál, pregunta de cuál (7.4k4a).
- [ ] «¿Qué me queda?» enseña la tarjeta del progreso y respuestas sugeridas; «Mi progreso en anillo», el anillo; una gráfica que no cabe se desplaza dentro de su recuadro y no ensancha la conversación (7.4k4b, D-149).
- [ ] Al entrar en un ejercicio y al salir, la mascota no parpadea, no salta (en Windows, se desliza lo que la cabecera) ni cambia de estado (abierta o plegada), y el panel dice en qué conversación está; en el móvil, el ejercicio tiene su pestaña «Tutor» (7.4k3).
- [ ] Una pregunta sin enviar de la conversación general sigue al volver de un ejercicio, una respuesta que llega dentro sale al volver con su punto, y una ya vista no vuelve a salir como nueva (7.4k3).
- [ ] Con un grupo en modo examen, ni mascota ni hueco al final de la página, y el aviso de por qué en el catálogo, Ajustes y «Datos registrados»; al desactivarlo, la mascota vuelve sin recargar (7.4i2, D-150).

## Fuera de alcance

- La llamada fuera del ejercicio y la mascota de la administración: trabajo futuro. La del docente tiene su ficha (18, 7.4o), con las mismas piezas: lo que cambia según el área lo da cada una por `MASCOT_AREA` (D-174), y su conversación, en la pestaña, va con una clave aparte de la del alumno.
- **«¿Te ha ayudado?» (7.4i4, D-152):** los pulgares bajo cada respuesta son de los ejercicios, no de la conversación general. Esta solo la ve su alumno (D-138), así que una valoración que nadie va a leer sería engañosa; el alumno que quiera decir algo de una respuesta de aquí informa de un problema (7.4k5).

## Pulido pendiente

Se rellena si se agota el tiempo de la pantalla.
