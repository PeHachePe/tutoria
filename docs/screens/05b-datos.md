# 05b · Datos registrados

`/alumno/datos` · Alumno · Capa 1 · 1 h · Figuras 14 y 23 del TFM

## Objetivo

Que el alumno sepa qué registra TutorIA mientras trabaja, qué no registra nunca, para qué, quién lo ve y qué servicios externos intervienen (RF-07, §2.2 y §2.10), y que lo sepa antes de empezar a trabajar, como pide el RGPD citado en la memoria.

## Datos

- Contenido fijo, contrastado con los eventos que existen (`ProcessEvent`, §2.8), con el código guardado y con la conversación del tutor.
- Abrir la pantalla cuenta como haber visto el aviso (`SettingsStore.markDataNoticeSeen`).
- La petición de baja (7.4e): `AuthService.dataDeletionRequest()` y `requestDataDeletion()`; en Supabase, la tabla `data_deletion_request`, que solo ven el alumno y la administración, y la función `request_data_deletion()`, solo para alumnos activos, una vez y con la hora del servidor.

## Contenido y disposición

Como la figura 23:

- Cabecera: `h1` «Datos registrados» y «Qué registra TutorIA mientras trabajas, para qué y quién puede verlo».
- **Se registra** (columna izquierda), con un icono por dato: cuándo trabajas, tu código, las ejecuciones de las pruebas, las pistas, la conversación con el tutor (también si pides la solución), si una respuesta del tutor te ha ayudado («¿Te ha ayudado?», 7.4i4, D-152), cuándo pegas código y cuándo sales de la pantalla de trabajo y cuánto tiempo (no adónde).
- **Nunca se registra**, destacado en verde: el audio. Tampoco lo que haces fuera de TutorIA.
- **Para qué:** para aprender, no para sancionar.
- **Quién lo ve:** tu docente, solo en sus grupos, y la administración; el resto del alumnado no.
- **Servicios externos**, a todo el ancho: el proveedor de IA (recibe enunciado, código, conversación y nivel de pista, sin nombre ni correo) y el reconocimiento de voz del navegador, que dice lo que hace este navegador si la voz está activada (6.1b): «la transcribe en tu equipo», «envía el audio a su servicio de reconocimiento… TutorIA no lo graba» o «no reconoce la voz: al tutor se le escribe»; con la voz apagada, lo que puede hacer cualquier navegador. Todo, como la lista de lo que se registra (icono, título y detalle), con los iconos en el color secundario para separar a los terceros (2.5c).
- **Tus derechos** (7.4e), a todo el ancho: «El responsable de tus datos es tu centro educativo. Puedes pedirle:» y, en dos columnas desde `sm`, acceder a ellos, corregirlos, que se borren y oponerte a su uso, cada uno con a quién pedirlo; debajo, separado por una línea, la reclamación ante la Agencia Española de Protección de Datos y «Solicitar la baja de mis datos» (con borde). Con su globo en la ayuda guiada.
- Abajo, el panel «Tú decides» (como el de privacidad de los ajustes): qué se elige en los ajustes, con «Ir a los ajustes» (con borde) e «Ir a los ejercicios» (relleno, con flecha) (2.5c).
- «Nunca se registra», en el color de éxito sin borde, como la enhorabuena del catálogo; los paneles, a 24 px entre sí, igual que en los ajustes (2.5c).

## Aviso de la primera vez

- Diálogo «Antes de empezar: tus datos» con un resumen de lo que se registra, «Nunca graba el audio» destacado, quién lo ve (docente y administración) y qué recibe el proveedor de IA (sin nombre ni correo), «Ver los detalles» (lleva aquí) y «Entendido».
- Lo abre el shell del alumno en cualquiera de sus páginas, también si entra directo a un ejercicio por un enlace; no en esta pantalla, que ya cuenta como vista.
- No se cierra con Esc ni pulsando fuera: hay que elegir uno de los dos botones. Se recuerda por usuario.

## Estados

Solo el de con datos.

## Accesibilidad

- Cada bloque es una región con su encabezado (`aria-labelledby`); los iconos son decorativos.
- El diálogo recibe el foco al abrirse y lo devuelve al cerrarse (Material).

## Criterios de aceptación

- [x] El aviso sale la primera vez que el alumno entra y no vuelve a salir tras «Entendido» o «Ver los detalles».
- [x] Lo registrado coincide con lo que la aplicación guarda de verdad.
- [ ] La conversación general con la mascota dice que solo la ves tú y que en Ajustes › Mascota se puede borrar entera o dejar de guardar (7.4i5).
- [ ] «Si una respuesta del tutor te ha ayudado» está en la lista, dice que lo ve el docente y que se puede cambiar o quitar (7.4i4, D-152).
- [x] Sin scroll horizontal a 375 px.
- [x] Con la voz activada, el reconocimiento de voz dice dónde transcribe este navegador (6.1b).

## Interacciones

- **Solicitar la baja de mis datos** (7.4e): pide confirmación («¿Solicitar la baja de tus datos?», con lo que pasa: la administración da de baja la cuenta, deja de poder entrar y se borra su trabajo; «Cancelar» tiene el foco). Al enviarla, el botón deja paso a «Pediste la baja de tus datos el 3 de diciembre de 2026. La administración de TutorIA dará de baja tu cuenta.», anunciado. Pedirla otra vez no cambia la fecha. Si falla, un aviso y el botón sigue. El alumno no borra su cuenta: se quedaría fuera de clase.

## Fuera de alcance

- Descargar los propios datos (portabilidad) y la petición con su estado («Enviada», «Atendida»): trabajo futuro en la memoria; en la 1.0, la versión corta (7.4a).
- Guardar en el servidor la fecha en que el alumno vio el aviso, como prueba del consentimiento (RGPD art. 7.1).

## Pulido pendiente
