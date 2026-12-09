# 01 · Acceso

`/login` · Todos los roles (sin sesión) · Capa 1 · 2 h

## Objetivo

Que cualquier usuario entre con su correo y su contraseña y llegue al inicio de su rol (RF-01). En desarrollo, entrar con un clic con las cuentas de demostración.

## Datos

- Escribe la sesión con `AuthStore.signIn()`, que usa `AuthService` (simulado o Supabase según el entorno).
- No lee nada al cargar: la pantalla no tiene estado de carga ni vacío.
- Las cuentas de demostración llegan por el token `DEMO_ACCOUNTS`, que solo proveen los entornos de desarrollo, de modo que ni las cuentas ni su contraseña de prueba llegan al build de producción (D-014, D-018).

## Contenido y disposición

- Una tarjeta centrada en la página, de ancho máximo ≈ 28 rem en móvil y tablet, 32 rem desde 1024 px y 36 rem desde 1280 px (iteración 1: más grande si hay espacio). A 375 px ocupa el ancho con el margen de 16 px. Cabe sin scroll a 375×667, 768×1024 y 1280×720.
- Arriba a la derecha, el botón «Cambiar el tema» (claro, oscuro o sistema), porque antes de entrar no hay menú de usuario (iteración 1).
- Arriba, la marca «TutorIA», el `h1` «Acceso» y una línea: «Entra con la cuenta que te ha dado tu centro».
- A la derecha de la cabecera, la mascota (`<app-mascot>`, paso 1.1b), que da la bienvenida con dos saltitos al abrir la página. Es decorativa (`aria-hidden`).
- Campos «Correo» y «Contraseña», cada uno con su error debajo. La contraseña tiene un botón para mostrarla u ocultarla.
- Error del servidor encima del botón, como error del formulario.
- Botón «Entrar» a todo el ancho.
- Pie: «¿No tienes cuenta o has olvidado la contraseña? Pídesela a tu docente». El registro público no existe (§2.3) y las cuentas las crea el administrador.
- Solo en desarrollo, debajo de la tarjeta, el botón «Cuentas de demostración», que abre un menú con una cuenta por rol (alumna Lucía Martín, docente de 1.º DAW A, administración) y la cuenta desactivada, para ver cómo se rechaza. Es un menú y no una lista para no descentrar la tarjeta (iteración 1).
- Sin prototipo en la memoria: sigue la paleta y la tipografía del tema.

## Interacciones

- **Entrar con datos válidos:** el botón pasa a «Entrando…» y se deshabilita hasta que se ve la página siguiente: la que se pidió sin sesión (`?redirect=`, solo rutas de la app) o `/`, que lleva al inicio del rol (D-019, D-021).
- **Entrar con campos vacíos o un correo mal escrito:** no se envía, se muestran los errores bajo cada campo y el foco va al primer campo con error.
  - Correo: «Introduce tu correo» / «El correo no es válido».
  - Contraseña: «Introduce tu contraseña».
- **Error del servidor**, según el tipo de `DataError`:
  - `unauthorized`: «Correo o contraseña incorrectos», igual para un correo desconocido, para no revelar qué cuentas existen.
  - `forbidden`: «Tu cuenta está desactivada. Si crees que es un error, habla con tu docente». Supabase Auth lo dice antes de comprobar la contraseña, así que ocultarlo solo confundiría al alumno (D-041).
  - `network`: «No hay conexión. Comprueba la red e inténtalo de nuevo».
  - `rate_limited`: «Demasiados intentos. Espera un momento e inténtalo de nuevo».
  - cualquier otro: «No se ha podido entrar. Inténtalo de nuevo».
- **Llegar sin haber cerrado sesión:** si la sesión se cerró en otra pestaña o no se pudo renovar, un aviso dice «Se ha cerrado tu sesión, quizá en otra pestaña. Vuelve a entrar para seguir donde lo dejaste»; tras «Volver a entrar», «Tu sesión ha caducado…». Al entrar, se vuelve a la página en la que estaba (D-041).
- **Mostrar u ocultar la contraseña:** cambia el tipo del campo sin perder lo escrito.
- **Acceso rápido (desarrollo):** rellena el formulario con la cuenta y lo envía, con el mismo «Entrando…».
- **Con sesión abierta**, `/login` lleva al inicio del rol (`guestGuard`, ya hecho en el 0.6).

## Estados

- **Inicial:** formulario vacío.
- **Enviando:** «Entrando…», botón y accesos rápidos deshabilitados.
- **Error del servidor:** mensaje del formulario; se puede corregir y volver a enviar.
- Cargando, vacío y error con reintento no aplican: la pantalla no lee datos.

## Accesibilidad

- Al llegar, el foco va al `h1` (`HeadingFocus`, salvo en la primera carga) y la pestaña dice «Acceso · TutorIA».
- `autocomplete="username"` en el correo y `current-password` en la contraseña, para los gestores de contraseñas.
- El botón de mostrar la contraseña es un botón conmutador: nombre fijo («Mostrar contraseña») y `aria-pressed`, como recomiendan las prácticas de ARIA (cambiar a la vez el nombre y el estado confunde al lector de pantalla).
- El error del servidor se anuncia con `role="alert"`; los de los campos los asocia Material.
- Pasa axe en claro y oscuro; se usa entero con teclado (Intro envía).

## Criterios de aceptación

- [x] Un alumno, un docente y un administrador del seed entran con su correo y `tutoria` y llegan a su inicio.
- [x] Con los campos vacíos o un correo no válido, no se envía y cada campo dice qué falta.
- [x] Una contraseña incorrecta o una cuenta desactivada muestran «Correo o contraseña incorrectos».
- [x] Mientras se envía, el botón dice «Entrando…» y no se puede pulsar otra vez.
- [x] En desarrollo, cada acceso rápido entra con su cuenta; en producción no aparecen.
- [x] Responsive a 375, 768 y 1280 px, sin scroll horizontal ni vertical; axe sin infracciones en claro y oscuro.
- [x] Una sesión abierta mientras la administración restablece su contraseña va a «Elige tu contraseña» en cuanto la pestaña vuelve a verse, y de ahí a la página en que estaba (7.4i5).
- [x] Quien entra con una contraseña de la administración tiene que elegir otra antes de llegar a su inicio, y la RLS no le da nada más hasta hacerlo (7.4i3, D-151).

- **Demo pública (7.4h3, D-129):** en la app real, una etiqueta de precio en el color primario cuelga de un cordel bajo la esquina derecha de la tarjeta («Gratis · Probar la demo · sin cuenta», algo inclinada, se endereza al pasar el ratón) y abre `tutoria-demo.vercel.app`; va detrás del formulario al tabular. En la demo, un aviso en el color primario («Estás en la demo de TutorIA»: datos de ejemplo y un tutor con respuestas predefinidas, no con IA), la insignia «DEMO» junto al nombre en la barra de cada perfil y la cinta «DEMO» de la esquina inferior izquierda (no en las pantallas táctiles, donde basta la insignia), que el lector de pantalla lee entera (iteración 1 del 7.4h3).
- **Primer acceso (7.4i3, D-151):** quien entra con una contraseña que le dio la administración (al crear su cuenta, en las tiras o el CSV del alta de varios, o tras un restablecimiento) no llega a su inicio, sino a `/contrasena-nueva` («Elige tu contraseña · TutorIA»), con la página pedida en `?redirect=`. Vale para los tres perfiles y lo exige el servidor: hasta cambiarla, la RLS solo le deja leer su cuenta. Una tarjeta como esta, con su marca, la mascota, los menús de idioma y tema arriba a la derecha y el foco en el `h1` «Elige tu contraseña»; la línea «La que te dio tu centro solo sirve para entrar la primera vez. Elige una que solo sepas tú.» y, en un recuadro de información, «Entras como Claudia Ferrer Ruiz (claudia.ferrer@tutoria.test).». Los campos son los del diálogo «Cambiar la contraseña» (D-128): «Contraseña que te dio el centro», la nueva y repetirla, con los mismos errores y un solo botón para mostrar u ocultar las tres; un campo de usuario oculto con su correo, para que el gestor de contraseñas guarde la nueva en su cuenta. «Guardar y entrar» pasa a «Guardando…» y deshabilita los botones; un fallo se dice encima, con `role="alert"` («La contraseña actual no es correcta.», demasiados intentos…). Al guardar, el aviso «Contraseña cambiada» y la página pedida, y desde ahí, en su orden, el aviso de los datos (RF-07), la bienvenida y el recorrido de la ayuda y la bienvenida de la mascota. Abajo, «¿No es tu cuenta o no tienes la contraseña a mano?» y «Cerrar sesión». Sin la marca, la ruta lleva al inicio del rol; sin sesión, al acceso. En la demo, la cuenta «Primer acceso» lo enseña.

## Fuera de alcance

- Recuperar la contraseña y el registro público: las cuentas las gestiona el administrador (paso 5.x).
- Acceso con proveedores externos (Google, Microsoft).

## Pulido pendiente

Se rellena si se agota el tiempo de la pantalla.
