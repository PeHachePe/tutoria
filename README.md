# TutorIA

Aplicación web de ejercicios de programación autoevaluables, con un tutor de IA que da pistas graduadas sin entregar nunca la solución y un panel docente con analítica formativa. Es un Trabajo Fin de Máster, construido paso a paso con un agente de codificación (Claude Code) bajo supervisión humana.

**Versión 1.0** (etiqueta `v1.0`).

- **Aplicación publicada:** <https://tutoria-aula.vercel.app>
- **Demo pública** (datos de ejemplo, tutor sin IA, sin cuenta): <https://tutoria-demo.vercel.app>
- **Diario del proyecto, presentación y manuales:** <https://tutoria-docs.vercel.app>
- **Tecnología:** Angular 22 (signals, zoneless, Signal Forms), Angular Material y Tailwind, Supabase (Postgres con RLS, autenticación, Realtime y Edge Functions con Deno) y driver.js para la ayuda guiada. Pruebas con Vitest, Playwright y axe, Deno y pgTAP.

## Manual de usuario

Un manual por perfil, generado desde las tareas guiadas de la propia aplicación, con el texto de cada globo y su captura, para leer aquí o en PDF:

- Alumnado: [en línea](docs/manual/alumno.md) · [PDF](docs/manual/alumno.pdf)
- Profesorado: [en línea](docs/manual/docente.md) · [PDF](docs/manual/docente.pdf)
- Administración: [en línea](docs/manual/administracion.md) · [PDF](docs/manual/administracion.pdf)

## Instalación

### Requisitos

- **Node 24 o 26** con npm. Todo lo demás (Angular, la CLI de Supabase, Deno y Playwright) va fijado en `devDependencies` y se instala con el proyecto, igual en macOS, Linux y Windows.
- **Docker** (Docker Desktop u OrbStack), solo para la base de datos local.
- Para los e2e, Chromium de Playwright: `npx playwright install chromium`.

### Con datos simulados

```sh
npm install
npm start
```

Abre la aplicación en <http://localhost:4200> con datos simulados en el navegador, sin base de datos ni claves: la barra de desarrollo permite entrar con cada perfil (alumnado, docente y administración) y simular una clase en marcha. El tutor responde con guiones.

### Con Supabase local

Con Docker abierto:

```sh
npm run db:start
npm run start:local
```

`db:start` levanta Postgres, la autenticación y las Edge Functions en los puertos 553xx, aplica las migraciones y carga la semilla: un curso con 59 cuentas que pueden entrar, todas con la contraseña `tutoria` (`admin@tutoria.test`, `marta.ibanez@tutoria.test`, `lucia.martin@tutoria.test`…). El tutor real necesita la clave de un proveedor de IA en `supabase/functions/.env`, que no está en el repositorio:

```sh
AI_API_KEY=<clave de Gemini>
```

Sin ella, todo funciona menos las respuestas del tutor. `npm run db:stop` lo para y `npm run db:reset` vuelve a la semilla.

### Comandos

| Comando                | Qué hace                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| `npm run check`        | Formato, lint, tests unitarios (cobertura del 100 %), de los scripts y de las Edge Functions             |
| `npm run e2e`          | Tests end-to-end con Playwright y axe, contra los datos simulados                                        |
| `npm run e2e:public`   | Los e2e de la demo pública                                                                               |
| `npm run e2e:local`    | Los e2e contra Supabase local (borra lo que haya en la base local)                                       |
| `npm run e2e:coverage` | Qué parte del código recorren los e2e con los datos simulados: informe en `coverage/e2e/`                |
| `npm run db:test`      | Tests de la base de datos con pgTAP: RLS, funciones y disparadores                                       |
| `npm run manual`       | Vuelve a generar los manuales de usuario, en Markdown y PDF (`-- alumno` para uno solo)                  |
| `npm run diary`        | Genera en `dist/diary/` el diario del proyecto y su portada (`-- --pdf` añade las presentaciones en PDF) |
| `npm run screenshots`  | Capturas de las pantallas para la memoria                                                                |

La cobertura de los e2e por requisitos y casos de uso está en [COBERTURA-E2E.md](docs/COBERTURA-E2E.md).

## Despliegue

Todo en planes gratuitos: Supabase (base de datos, autenticación y Edge Functions, en Frankfurt) y Vercel (el front). La guía completa, con cada opción y cómo comprobarla, está en [DESPLIEGUE.md](docs/DESPLIEGUE.md). En resumen:

1. **Supabase:** un proyecto nuevo; su _Project ref_ y su clave publicable van en `src/environments/environment.ts`, en la CSP de `vercel.json` y en `supabase/config.toml`. Después:

   ```sh
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push --remote
   npx supabase config push --remote
   npx supabase secrets set --env-file supabase/functions/.env --remote
   npx supabase functions deploy --remote
   ```

2. **Datos y cuentas:** `npm run seed -- --cloud` genera la semilla con contraseñas aleatorias, y `npx supabase db query --remote -f tmp/cloud/seed.sql` la carga. Se repite antes de cada demostración para volver a la semilla, conservando las contraseñas.
3. **Vercel:** un proyecto conectado al repositorio, con el preset _Other_ y sin variables: publica cada push a `master`. La demo pública es otro proyecto del mismo repositorio con `TUTORIA_DEMO=1`, y el diario, un tercero con la raíz en `scripts/diary/vercel/`.
4. **Comprobación:** `npm run smoke` recorre la aplicación publicada con una cuenta real y el tutor de verdad; GitHub Actions lo lanza cada lunes, lo que además evita que Supabase pause el proyecto.

Cada cambio posterior: `db push` si hay migraciones, `functions deploy` si cambian las funciones y push a `master` para el front.

## Documentación del proyecto

- [Plan de desarrollo](docs/PLAN.md): la especificación, las decisiones de arquitectura y los pasos.
- [Decisiones](docs/DECISIONES.md): cada decisión técnica y de producto, con su contexto y sus alternativas.
- [Registro de trabajo y de uso de IA](docs/REGISTRO.md) y [bitácora](docs/bitacora/) de cada paso, con sus [capturas](docs/capturas/).
- [Fichas de pantalla](docs/screens/), [despliegue](docs/DESPLIEGUE.md) y [cobertura de los e2e](docs/COBERTURA-E2E.md).
- **[Diario del proyecto](https://tutoria-docs.vercel.app):** todo lo anterior en una web (un tablero con cada paso, las cifras, la evolución de las pantallas y las decisiones), la presentación para el público general y la técnica, cada una con su PDF, y los manuales.

### Si se continúa el desarrollo

La versión 1.0 se cerró sin nada pendiente, así que las listas de trabajo ya no están en el repositorio. Quien lo retome puede volver a crearlas: `docs/PENDIENTES.md` para lo que se aplace o quede a medias, y `docs/E2E-PENDIENTES.md` para los e2e por escribir. La forma de trabajar está en `CLAUDE.md` y en el [plan](docs/PLAN.md).

## Licencia

El código se publica con la licencia [MIT](LICENSE). Las bibliotecas, las tipografías, los iconos y los emojis de terceros conservan la suya, recogida en el anexo 7.3 de la [memoria](https://tutoria-docs.vercel.app/memoria/tutoria-memoria.pdf).
