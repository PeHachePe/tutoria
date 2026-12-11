# e2e pendientes

Los e2e no se escriben ni se ejecutan durante los pasos (D-026). Cada paso apunta aquí los que le tocarían, y todos se hacen en el 7.1.

| Paso | Pantalla o pieza | e2e pendiente |
| ---- | ---------------- | ------------- |

Se vació en el 7.1c2, que hizo las tres últimas filas (la ayuda guiada de los tres perfiles). Las del 7.3, el 7.4d, el 7.4h2, el 7.4h3 y el 7.4j se hacen en el 7.4g, con los e2e finales, repartidas entre sus cinco subpasos (`PLAN.md`, D-176). Las del 7.4i1, el 7.4k5 (Asignaturas), el 7.4o2, el 7.4o3 y la del propio 7.4g se añadieron el 11/12/2026, al revisar antes del 7.4g qué pantallas y pasos no habían dejado fila.

El 7.4g4 (11/12/2026) hizo, contra los datos simulados, las filas del 7.4d, el 7.4i2, el 7.4j, el 7.4k5 (Informes y Asignaturas), el 7.4l, el 7.4n3 y el 7.4n5, y de las del 7.4h3 y el 7.4o1 lo que no es contra Supabase local ni `demo-public`; a la del 7.4h3 le queda lo de `demo-public` y a la del 7.4o1 el cuerpo de la petición, para el 7.4g5. La fila del 7.4h3 decía que `demo` no enseña la etiqueta «Probar la demo», pero la enseña (solo la oculta `demo-public`).

El 7.4g2 (11/12/2026) hizo, contra los datos simulados, las filas del 7.4b, el 7.4h1, el 7.4i6, el 7.4m, el 7.4n1, el 7.4n4, el 7.4n7a y el 7.4n7b, y de la del 7.4i1 lo que no es contra Supabase; a esta le queda lo del `channel`, para el 7.4g5.

El 7.4g3 (11/12/2026) hizo, contra los datos simulados, las filas del 7.3, el 7.4k1, el 7.4k3, el 7.4k4a, el 7.4k4b, el 7.4i4 y el 7.4i5, y de las del 7.4h2, el 7.4i3 y el 7.4k2 lo que no es contra Supabase local; a esas tres les queda lo de Supabase local, para el 7.4g5. De la del 7.4i5, la etiqueta «Practicar «bucles»» solo la cubren los tests unitarios: el tutor simulado no emite `openExercise` con `text`, y el e2e comprueba lo que sí hace (`practicar if`, «Ponme uno de bucles», el ejercicio que no existe y `openExercise` por WebMCP).

El 7.4g5a (11/12/2026) hizo, contra Supabase local, las filas del 7.4h2, el 7.4i3, el 7.4k2, el 7.4o1, el 7.4i1 y el 7.4o2, y de la del 7.4g, la comprobación del 7.4c: le faltaban el nombre de la pestaña de Histórico, «Probar como alumno» desde el banco y el globo de «Duplicar…». La carga que `LiveStore` corta al cambiar de grupo o de bloque (7.4c) es una carrera que no se ve en la pantalla, y la cubren sus tests unitarios. Los tests contra Supabase local que necesitan una respuesta del tutor se saltan sin la clave del proveedor de IA (`supabase/functions/.env`), como en el CI. Quedan, para el 7.4g5b, las filas del 7.4h3, el 7.4o3 y el 7.4g.

El 7.4g5b (11/12/2026) hizo las tres últimas filas y cerró el 7.4g con la lista vacía:

- **7.4h3:** la cinta, la insignia «DEMO» de la barra y el aviso del acceso, contra el build `demo-public`, en un proyecto propio de Playwright (`npm run e2e:public`, `e2e/public/`), con su paso en el CI.
- **7.4o3:** contra Supabase local, de Marta a una alumna en la misma pestaña y de vuelta, también recargando: ninguna consulta del área del otro perfil, ningún 403 y la ayuda guiada de cada cuenta. Las consultas del alumno se reconocen por su forma (`exercise_assignment`, o `attempt` filtrado por `user_id`), porque En vivo también lee `attempt`, por grupo.
- **7.4g:** los tres recorridos por perfil con los datos simulados (`e2e/journeys/`) y, contra Supabase local, Duplicar, «Copiar de otro grupo» y el alta y la matrícula con `admin-users`.

No queda nada que no se pueda automatizar.
