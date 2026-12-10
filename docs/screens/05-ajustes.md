# 05 · Ajustes

`/alumno/ajustes` · Alumno · Capa 1 (la capa 3 añade los ajustes de la voz, en el 6.1a y el 6.1b) · 1,5 h

## Objetivo

Que el alumno adapte TutorIA a su gusto: aspecto, idioma, reacciones del tutor (RF-10), mascota y tutor proactivo, y que llegue desde aquí a los datos registrados (RF-07).

## Datos

- Lee y escribe `SettingsStore` (reacciones, emojis 3D, proactividad, accesorios de la mascota y voz).
- El tema y el color los lleva `ThemeService`, y el idioma, `LanguageService`: cambiarlo vuelve a cargar la página (D-023).
- Todo se guarda en la cuenta (tabla `user_preferences`, 7.4h2, D-127) y en `localStorage` como copia, que el acceso y `index.html` usan antes de saber quién entra. Las de la cuenta se leen al entrar, antes de la primera pantalla: la página no espera nada, sin estados de carga, vacío ni error.

## Contenido y disposición

- Cabecera: `h1` «Ajustes» y «Los cambios se aplican al momento y se guardan en tu cuenta, para cualquier equipo» (7.4h2).
- Cuatro tarjetas en dos columnas desde 1024 px y en una sola por debajo:
  - **Apariencia:** tema (claro, oscuro, sistema), color (verde, azul, violeta y teja, cada uno con su muestra; 7.3, D-114) e idioma, con botones conmutadores; bajo el idioma, «Al cambiarlo, la página se vuelve a cargar». En el móvil, el color enseña solo las muestras y el nombre del elegido va junto a «Color».
  - **Mascota:** la mascota en vista previa en directo y tres interruptores: auriculares con micro, pajarita de cuadros (los dos activados por defecto) y puntero de hueso al pasar por encima.
  - **Reacciones del tutor:** completas, reducidas o desactivadas, con una línea que explica la elegida; «Emojis animados»; «Probar una reacción», que lanza una reacción alegre distinta cada vez, pasando por las tres intensidades, con la opción elegida (y la mascota de la vista previa se mueve con ella).
  - **Tutor:** «El tutor puede escribirme por iniciativa propia» (activado por defecto) y «Hablar con el tutor por voz», que funciona desde el 6.1a.
  - **Voz** (6.1a y 6.1b, §2.11, D-066 y D-078). «Hablar con el tutor por voz», en la tarjeta del tutor, está apagado por defecto y dice lo que ya funciona: «Podrás escuchar sus respuestas. Nunca se graba el audio» en el 6.1a, y «Podrás escucharle y dictarle. Nunca se graba el audio» en el 6.1b, y «Podrás escucharle, dictarle y llamarle. Nunca se graba el audio» desde el 6.1c. Al activarlo aparecen:
    - **Voz del tutor:** un grupo de opciones con las voces del navegador para el idioma de la interfaz, con el nombre que les da el sistema y su región si el nombre no la dice, de la más natural a la menos (D-078). Mientras el alumno no elija otra, está marcada la más natural, con «Tiene la que suena más natural en tu navegador. Puedes elegir otra»: la aplicación elige por calidad, no por género, que la API no dice. Las robóticas y las de broma de macOS van tras «Ver todas las voces (N más)». Cada una con «Probar», que dice una frase corta y pasa a «Parar» mientras suena. Debajo, «¿Suenan robóticas?», con cómo conseguir voces naturales (Edge, voces mejoradas del Mac). Sin voces del idioma: «Tu navegador no tiene voces en catalán: el tutor te escribirá»;
    - **Velocidad:** lenta, normal o rápida, con botones conmutadores; «Probar» la usa;
    - «Leer las respuestas en voz alta» (apagado por defecto): fuera de una llamada, las respuestas nuevas suenan solas;
    - **Tono de llamada** (7.4n7a, D-163): Trino (por defecto), Campanitas, Gotas o Melodía, con botones conmutadores; elegir uno lo hace sonar una vez y «Probar el tono» (▷) lo repite. Con «Suena mientras la llamada se prepara.» debajo;
    - «Interrumpir al tutor hablando» (6.1c, D-087, apagado por defecto; donde el navegador no reconoce la voz, tachado y deshabilitado con el motivo en lugar de la pista, como «Tono de llamada» y el de la tecla Control, 7.4n7a, D-163), con «En una llamada, el micrófono sigue abierto mientras te habla. En Chrome y Edge de ordenador funciona también con altavoces; en otros navegadores, mejor con auriculares: puede oír al tutor y cortarle sin querer» (7.4n7b, D-164, medido en `/dev/eco`). Lo mismo, con la velocidad, el tono y el de la tecla Control, se cambia también desde «Ajustes de la llamada», en la tarjeta de la llamada (ficha 04);
    - «Interrumpir al tutor con la tecla Control» (7.4m, D-155, encendido por defecto; junto al anterior y con la misma condición), con «En una llamada, pulsar y soltar Control lo calla. Apágalo si lo cortas sin querer al empezar un atajo». Solo enciende o apaga Control sola (D-087), no elige otra tecla. Apagado, la tecla no hace nada en la llamada, y «Interrumpir» deja de nombrarla en su tooltip y en `aria-keyshortcuts`;
    - **Dónde se transcribe tu voz** (6.1b), una línea según el navegador: «En este equipo: el audio no sale de él»; «En el servicio de tu navegador, que recibe el audio para transcribirlo», con «Reconocer la voz en este equipo» si se puede descargar el paquete del idioma, y debajo «Descarga una sola vez un paquete de idioma de varios MB» (7.4m) («Descargando…» mientras tanto; al acabar, el foco pasa al título de la línea y la línea nueva se anuncia); o «Tu navegador no reconoce la voz: puedes escuchar al tutor y escribirle»;
    - una nota: «Si usas un lector de pantalla, no necesitas activar la voz: ya te lee las respuestas».

    Todo esto va en una tarjeta propia, «Voz», a todo el ancho y justo debajo del tutor (7.0a): a la izquierda la voz del tutor; a la derecha la velocidad, leer las respuestas, interrumpir hablando, dónde se transcribe y la nota. Antes iba dentro de la tarjeta del tutor, que crecía tanto que «Reacciones del tutor», a su lado, se quedaba con media tarjeta vacía.
- Abajo, a todo el ancho, **Cuenta** (7.4h2, D-128): «Entras con <correo>. Tu contraseña es solo tuya: cámbiala si alguien más la sabe», con «Cambiar la contraseña», el mismo diálogo que el menú de usuario (la actual, la nueva y su repetición).
- Debajo, a todo el ancho, **Privacidad**, con el enlace «Ver los datos registrados» y, bajo su texto, «Solicitar la baja de mis datos», la misma de «Datos registrados» (7.4e).
- Tema, color e idioma siguen también en la barra, como acceso rápido: el color, en el menú del tema, para todos los perfiles.
- Sin prototipo en la memoria: sigue la paleta y las tarjetas del catálogo.

## Interacciones

- Cada control aplica y guarda su cambio al momento; no hay botón de guardar ni formulario (D-038).
- Con las reacciones desactivadas, «Emojis animados» y «Probar una reacción» se deshabilitan.
- «Dictar» y «Llamar al tutor» (ficha 04) también encienden este ajuste al pulsarlos con la voz apagada (7.4i6, D-154): el interruptor aparece activado, y desactivarlo, aquí, es la única forma de apagarla después.
- Activar la voz carga su código en ese momento y despliega sus controles; desactivarla los pliega, calla al tutor y conserva lo elegido. Elegir una voz la prueba; salir de los ajustes calla la prueba. Al cambiar el idioma de la interfaz, si la voz elegida no es de ese idioma, el tutor habla con la más natural del nuevo idioma, y al volver sigue la elegida (6.1a). Una voz que el navegador añade con la página abierta aparece en la lista sin recargar.
- Los mismos ajustes se pueden pedir al tutor («pon el modo oscuro») o a un agente del navegador con WebMCP (2.5e, D-051): se aplican al momento y el chat ofrece «Deshacer»; el idioma, con un botón, porque recarga la página. Desde el 7.4l también la velocidad de la voz, «Leer las respuestas en voz alta», el tono de llamada y la tecla Control; activar la voz, interrumpir hablando, mostrar la mascota y guardar su conversación solo se leen, y se cambian aquí (D-173).

## Estados

Solo el de con datos: la pantalla no lee nada que tarde.

## Accesibilidad

- Cada grupo de botones conmutadores toma su nombre del encabezado (`aria-labelledby`) y se anuncia como grupo de opciones; cada idioma lleva su `lang`.
- Los interruptores tienen su explicación asociada con `aria-describedby`; la del modo de reacción se anuncia al cambiar (`aria-live`).
- La vista previa de la mascota y la capa de reacciones son decorativas (`aria-hidden`).
- Las voces son un grupo de opciones con nombre («Voz del tutor»); cada «Probar» dice de qué voz es («Probar la voz Jorge»). Los controles que aparecen al activar la voz no reciben el foco solos.

## Criterios de aceptación

- [x] Los ajustes, el tema, el color y el idioma siguen a la cuenta en otro navegador, y al cerrar sesión el navegador vuelve a los suyos (7.4h2).
- [x] «Cambiar la contraseña» pide la actual y avisa si no es correcta (7.4h2).
- [x] Cada ajuste se aplica al momento y sigue tras recargar, por usuario (otro alumno en el mismo navegador tiene los suyos).
- [x] La mascota de la vista previa, la del tutor y la del catálogo llevan los accesorios elegidos.
- [x] «Probar una reacción» respeta el modo y los emojis elegidos, y enseña las tres intensidades.
- [x] Sin scroll horizontal a 375 px.
- [x] Al activar la voz está marcada la más natural del navegador y las robóticas y de broma quedan tras «Ver todas las voces»; «Probar» suena con la voz y la velocidad elegidas y «Parar» la calla; todo sigue tras recargar, por usuario (6.1a).
- [x] La línea «Dónde se transcribe tu voz» dice lo que hace este navegador, y en uno sin reconocimiento la voz se puede activar igual para escuchar (6.1b).
- [x] «Interrumpir al tutor hablando» se guarda por usuario; donde el navegador no reconoce la voz sale tachado y deshabilitado, con el motivo (6.1c, 7.4n7a).
- [x] «Tono de llamada» se guarda en la cuenta y cada tono suena al elegirlo (7.4n7a).
- [x] «Interrumpir al tutor con la tecla Control» está encendido por defecto, se guarda en la cuenta y, apagado, Control sola no corta al tutor ni se nombra en «Interrumpir» (7.4m).
- [x] La voz del tutor también se cambia desde el chat, en «Más opciones › Voz del tutor», y aquí queda marcada la elegida allí (7.4m, ficha 04).
- [ ] axe sin infracciones en claro y oscuro con la voz activada (6.1a).
- [x] Cada color se aplica al momento, sigue tras recargar sin parpadear y no baja el contraste: axe sin infracciones de contraste con las cuatro paletas en claro y en oscuro (7.3).

## Fuera de alcance

- La proactividad y la voz funcionando (pasos 6.2 y 6.1a a 6.1c).

## Pulido pendiente
