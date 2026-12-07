# 12 · Sistema

`/admin/sistema` · Administrador · Capa 2 · 1,5 h (5.3b)

## Objetivo

Que la administración elija el proveedor de IA que responde como tutor y traduce, y lo pruebe antes de guardarlo (RF-19, CU-07). Figura 13 del TFM. Las asignaturas, que estaban aquí, tienen su pantalla desde el 7.4k5 (ficha 17, D-148).

## Datos

- `AdminService` (5.3a): `getAiProvider()`, `checkAiProvider()` (un resultado por modelo, en orden), y `setAiProvider()`.
- Sin store: el estado es de la pantalla (`resource()`), cambiado en el sitio tras guardar.
- Funciones puras: `toProviderFormModel()`, `toProviderSetting()`, `providerSchema()` y `applyPreset()` (`provider-form.ts`); `checkMessage()` (`check-message.ts`). La forma la valida `isValidAiProvider()` con `MAX_AI_FALLBACKS` y `AI_PROVIDER_PRESETS`.

## Contenido y disposición

Una columna a todo el ancho, como el resto de pantallas de la administración (7.4k5), con la sección en su tarjeta con su `h2`:

- **Proveedor de IA:** su explicación; «Proveedor» (Gemini, Groq, OpenRouter, Ollama local u «Otro»), «URL base», «Modelo principal», «Tiempo máximo (segundos)», «Nombre del secreto con la clave» (con su pista: la clave no se escribe aquí) y «Formato de la respuesta». Con un proveedor predefinido, la URL, el secreto y el formato se ven bloqueados. En escritorio y tablet, modelo y tiempo en una fila, y secreto y formato en otra; en móvil, uno bajo otro.
  - **Respaldos, en orden (D-077):** una fila por respaldo con su proveedor («El del principal» por defecto, uno predefinido u «Otro»), su modelo, sus segundos, «Subir», «Bajar» y «Quitar». Con un predefinido, su URL y su secreto (o «sin clave») en una línea; con «Otro», sus campos. En el móvil, el modelo y los segundos en una fila. Un respaldo que repite un modelo de antes (el principal incluido; el mismo nombre en otro proveedor es otro modelo) dice «Ya está antes en la lista», porque las funciones lo descartarían. «Añadir un respaldo» se deshabilita con cinco.
  - **Pie:** «Probar la conexión», «Guardar» y «Descartar los cambios». «Guardar» está deshabilitado, con su motivo debajo, mientras no haya nada que guardar («No hay cambios que guardar»), falte la prueba de lo que se va a guardar («Prueba la conexión antes de guardar») o el principal no la supere.
  - **Resultado de la prueba:** una lista bajo el pie, una línea por modelo con su icono y «Responde en N ms» o su problema.

## Interacciones

- **Elegir un proveedor:** rellena la URL, el secreto y el formato; «Otro» deja escribirlos, partiendo de los que había.
- **Probar la conexión:** con algo que falta o mal escrito, no prueba: marca los errores y lleva el foco al primer campo con uno (como «Guardar» o Intro en un campo). Si no, «Probando…» en el botón y el resultado debajo. También se puede probar lo guardado, sin cambios. Si el principal responde, «Guardar» se habilita; si no, «El modelo principal no responde: se mantiene el proveedor anterior.». Un respaldo que falla avisa, pero deja guardar.
- **Cualquier cambio de lo que se guarda** invalida la prueba: el resultado se borra y «Guardar» vuelve a deshabilitarse. Lo que no cambia el ajuste (elegir otra vez el mismo proveedor, espacios alrededor del modelo, deshacer lo escrito) no la invalida.
- **Guardar:** aviso «Proveedor de IA guardado» (`MatSnackBar`); el borrador pasa a ser el guardado y el resultado de su prueba sigue a la vista.
- **Descartar los cambios:** vuelve al guardado; deshabilitado sin cambios.

## Estados

- **Cargando:** esqueleto.
- **Vacío:** sin proveedor guardado, el formulario con Gemini y su modelo vacío.
- **Error:** `LoadError` con «Reintentar». Un fallo al probar o guardar, junto al pie (`role="alert"`).
- **Con datos:** el ajuste del seed (Gemini con dos respaldos).

## Accesibilidad

- El resultado de la prueba, en una región `role="status"`; el icono de cada línea tiene su texto.
- «Guardar» deshabilitado sigue enfocable (`disabledInteractive`) con su motivo enlazado.
- Cada respaldo es un grupo con nombre («Respaldo 2»); sus botones de icono «Subir», «Bajar» y «Quitar» dicen cuál («Quitar el respaldo 2»), también en su tooltip. Al añadir un respaldo, el foco va a su modelo; al quitarlo, al siguiente o a «Añadir un respaldo»; al moverlo, se queda en el mismo botón, que sigue enfocable aunque se deshabilite en el extremo.
- Con algo que falta, el foco va al primer campo con un error.

## Criterios de aceptación

- [ ] Elegir un proveedor predefinido u «Otro», con su modelo, su tiempo y sus respaldos.
- [ ] Probar la conexión modelo a modelo; guardar solo con el principal superado (CU-07).
- [ ] Respaldos del mismo proveedor o de otro, en el orden elegido (D-077).
- [ ] Revisión visual del autor.

## Fuera de alcance

- Escribir la clave: vive en los secretos de las Edge Functions.

## Pulido pendiente

—
