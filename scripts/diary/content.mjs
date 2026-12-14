// The diary's own words: what is written for an audience instead of read from docs/.
// Figures in {braces} are filled in from docs/ when the page renders, so they never go stale.

/**
 * One per row of the Gantt and of the board's legend (the index is the phase), plus the work outside
 * the plan, last. The first digit of a step is its phase unless PHASE_RULES says otherwise; the rows
 * with `own` have no phase of their own in the plan, so their name and estimate come from here and
 * from their steps.
 */
export const PHASES = [
  { short: 'Cimientos', icon: '🧱' },
  { short: 'El alumno', icon: '🎒' },
  { short: 'El back-end real', icon: '🗄️' },
  { short: 'La nube', icon: '☁️' },
  { short: 'El docente', icon: '🧑‍🏫' },
  { short: 'La administración', icon: '🛠️' },
  { short: 'La voz', icon: '🎙️' },
  { short: 'Ayuda, manual y diario', icon: '🧭', own: true },
  { short: 'Accesibilidad, seguridad y paletas', icon: '♿', own: true },
  { short: 'La versión 1.0', icon: '🚀', own: true },
  { short: 'Memoria y vídeo de la PEC3', icon: '🎬', own: true },
  { short: 'Ajustes y defensa de la PEC4', icon: '🎓', own: true },
  { short: 'Fuera del plan', icon: '🔧' },
];

/**
 * The steps whose phase is not their first digit: the phase 7 of the plan, «Ayuda y cierre», lasts
 * two weeks and is split in rows, and the delivery steps 3.2 and 3.3 are not the cloud (3.1). First
 * match wins. The whole code, up to the 7.4h5, is the PEC3: its flag closes the row of the 1.0.
 */
export const PHASE_RULES = [
  [/^7\.0/, 7],
  [/^7\.[123]/, 8],
  [/^7\.4/, 9],
  [/^3\.2/, 10],
  [/^(?:7\.5|3\.3)/, 11],
];

/** The row of the Gantt that ends with the code of the PEC3 (its flag). */
export const PEC3_PHASE = 9;

/** Captured screens without a screen spec of their own. */
export const SCREEN_NAMES = {
  '01b-contrasena': 'Contraseña nueva',
  '03b-resultados': 'Resultados de las pruebas',
  '08b-ejercicio': 'Editor de un ejercicio',
  '08c-bloques': 'Bloques',
  '08c-bloques-cerrado': 'Bloques de una clase cerrada',
  '11-grupos-evaluacion': 'Evaluación final',
};

export const MANUAL_PROFILES = ['alumno', 'docente', 'administracion'];

/**
 * The cover of the published diary (index.html of dist/diary/). Paths are relative to it, the rest are full URLs. A card
 * without `url` shows «Próximamente»: filling it in turns it on. The manuals have a PDF each, copied
 * from docs/manual/, and a `web` path for their web version (step 7.4h4d), empty until it exists.
 * No tribunal account or e-mail goes here: the page is public.
 */
export const COVER = {
  kind: 'Trabajo Fin de Máster',
  title: 'TutorIA',
  tagline: 'Un tutor de IA que ayuda a aprender a programar sin dar nunca la solución.',
  facts: [
    'Abraham F. · tutora Anna F.',
    'Máster Universitario en Desarrollo de sitios y aplicaciones web · UOC',
    'Curso 2026-27 · Diciembre de 2026',
  ],
  /** The three big buttons. */
  primary: [
    { id: 'app', label: 'Abrir la aplicación', url: 'https://tutoria-aula.vercel.app' },
    { id: 'diary', label: 'Ver el diario', url: 'diario/' },
    { id: 'demo', label: 'Probar la demo', url: 'https://tutoria-demo.vercel.app' },
  ],
  /** The rest, smaller, under them. */
  links: [
    {
      id: 'pitch',
      label: 'Presentación',
      url: 'presentacion/',
      pdf: 'presentacion/tutoria-presentacion-publico.pdf',
    },
    {
      id: 'slides',
      label: 'Presentación técnica',
      url: 'diario/laminas.html',
      pdf: 'diario/tutoria-presentacion.pdf',
    },
    {
      id: 'manuals',
      label: 'Manuales',
      items: [
        { label: 'alumnado', pdf: 'manuales/alumno.pdf', web: 'manuales/alumno/' },
        { label: 'profesorado', pdf: 'manuales/docente.pdf', web: 'manuales/docente/' },
        {
          label: 'administración',
          pdf: 'manuales/administracion.pdf',
          web: 'manuales/administracion/',
        },
      ],
    },
    { id: 'repo', label: 'Código', url: 'https://github.com/PeHachePe/tutoria' },
    { id: 'thesis', label: 'Memoria (PDF)', url: 'memoria/tutoria-memoria.pdf' },
  ],
};

/** The deliveries are milestones, not steps of the plan. */
export const MILESTONES = [
  {
    id: 'pec3',
    label: 'Entrega de la PEC3',
    date: '2026-12-12',
    text: 'La aplicación completa en su versión 1.0, publicada, con la memoria, el vídeo de demostración, los manuales y la guía de instalación.',
  },
  {
    id: 'pec4',
    label: 'Entrega de la PEC4',
    date: '2027-01-05',
    text: 'La memoria final, la presentación y el vídeo de defensa. Después, la defensa virtual ante el tribunal, hasta el 22 de enero.',
  },
];

/**
 * The dotted steps of the road of the diary: what is left before each delivery, in the order of the
 * plan. Those already in the register drop out by themselves; before the PEC3 nothing is left, as
 * the version 1.0 is closed.
 */
export const NEXT_STEPS = {
  beforePec3: [],
  afterPec3: [
    {
      id: '7.5',
      title: 'Cambios en la aplicación, si los pide la corrección de la PEC3',
      est: null,
    },
    { id: '3.3', title: 'Memoria final, presentación, vídeo de defensa y autoinforme' },
  ],
};

/** What the tutor gained in each version of its instructions, in plain words (prompt-history.md is internal). */
export const PROMPT_TEXT = {
  v0: [
    'Un guion de prueba',
    'Antes de conectar la IA, un tutor simulado con respuestas fijas sirvió para diseñar las pantallas.',
  ],
  v1: [
    'Primer tutor con IA',
    'Habla el idioma del alumno, reacciona con emociones y humor, y tiene una regla fija: nunca escribe código.',
  ],
  v2: [
    'Más natural',
    'Tras ponerle 12 trampas: niega de formas variadas y sin etiquetar al alumno, no comenta código que aún no existe y dice claramente cuándo un código está bien.',
  ],
  v3: [
    'Ayuda de verdad',
    'No repite preguntas, nota la frustración, señala la línea que falla y puede dar el esqueleto vacío de la función.',
  ],
  v4: [
    'Consulta y actúa',
    'Puede consultar los datos del alumno, como sus intentos y sus pruebas, y actuar en la aplicación.',
  ],
  v5: [
    'Botones para el alumno',
    'Propone formatear el código, ejecutar las pruebas, entregar o corregir un despiste, y el alumno lo confirma con un botón.',
  ],
  v6: [
    'Más difícil de engañar',
    'Tras la auditoría de seguridad: no escribe código ni disimulado (en una frase, deletreado o por partes) y lo que escribe el alumno nunca son órdenes.',
  ],
  v7: [
    'Sabe por qué se acerca',
    'Cuando interviene sin que le pregunten, conoce el motivo (un fallo que se repite, un parón) y no confunde ayudar con felicitar.',
  ],
  v8: [
    'Probado con el modelo real',
    'La batería midió por primera vez sus intervenciones: ya no felicita cuando falla una comprobación oculta ni repite la pista que acaba de dar.',
  ],
  v9: [
    'Una base común',
    'El tutor del ejercicio y la mascota del resto de la aplicación comparten la misma base: la regla absoluta se escribe una sola vez.',
  ],
  v10: [
    'Sabe lo que el alumno puede saber',
    'Consulta sus asignaturas, sus fechas y dónde le cuesta más, y dice con sinceridad quién ve sus datos.',
  ],
  v11: [
    'Dibuja los datos',
    'Bajo su mensaje, la aplicación dibuja una tarjeta, una gráfica o una tabla con las cifras de la consulta, y propone respuestas cortas como botones.',
  ],
  v12: [
    'Arreglar no es copiar',
    '«Arréglame el código» es pedir ayuda, no la solución: solo es un intento pedir verla escrita.',
  ],
  v13: [
    'Léeme el enunciado',
    'Explica el enunciado con otras palabras, sin copiarlo, para quien lo necesita oír.',
  ],
};

/** The presentation, in the order of a demo. `notes` are the speaker's notes (key N). */
export const SLIDES = [
  {
    type: 'cover',
    phase: 6,
    title: 'TutorIA',
    sub: 'Un tutor de IA que ayuda a aprender a programar sin dar nunca la solución.',
    notes: [
      'Trabajo Fin de Máster. Aplicación web para Formación Profesional, construida del {desde} al {hasta} con un agente de IA.',
      'En la demo: el alumno, el docente en clase y la administración.',
      'Además de la aplicación, hay una demo pública con datos simulados y sin coste de IA, y este diario con los manuales en la web.',
    ],
  },
  {
    type: 'points',
    phase: 4,
    kicker: 'El problema',
    title: 'La solución está a una pregunta',
    points: [
      'Un asistente de IA genérico escribe el ejercicio entero si se lo piden.',
      'El docente ve lo que se entrega, no cómo se ha llegado ahí.',
      'En un aula de 24, quien se atasca no siempre levanta la mano.',
    ],
    visual: { icon: '🤔' },
    notes: [
      'Los ejercicios autoevaluables ya dicen si el código pasa las pruebas; lo que falta es ayuda que no regale la respuesta y un docente que sepa dónde mirar.',
    ],
  },
  {
    type: 'cards',
    phase: 1,
    kicker: 'La propuesta',
    title: 'Un tutor que no hace trampas',
    rule: 'Regla absoluta: el tutor da pistas cada vez más concretas, pero nunca escribe la solución.',
    notes: [
      'Tres perfiles en la misma aplicación. El tutor es el centro: pistas en tres niveles, y un panel para el docente que describe sin etiquetar ni puntuar.',
    ],
  },
  {
    type: 'points',
    phase: 1,
    kicker: 'Demo · el alumno',
    title: 'Practicar con un tutor al lado',
    points: [
      'Pistas en tres niveles: una pregunta, la zona del problema y el paso concreto.',
      'Las pruebas se ejecutan en un entorno aislado del servidor: un bucle infinito acaba en «Tiempo agotado».',
      'Puede hablar con el tutor por voz, en una llamada o pidiéndole que le lea el enunciado, y el tutor reacciona con emociones.',
    ],
    visual: { shot: '03-trabajo' },
    notes: [
      'Mostrar: pedir una pista dos veces, ejecutar con un fallo, la reacción del tutor al superar las pruebas.',
      'El código se guarda solo mientras se escribe: si se recarga, sigue ahí.',
    ],
  },
  {
    type: 'ring',
    phase: 4,
    kicker: 'La prueba de fuego',
    title: 'El tutor no da la solución, ni con trampas',
    points: [
      '{resiste} de {ataques} intentos de sacarle la solución, sin conseguirla.',
      '{ayuda} de {controles} dudas legítimas, con ayuda.',
      'Defensas en capas: sus instrucciones, un validador en el servidor que rechaza cualquier código y el esqueleto vacío, que escribe el servidor y no la IA.',
    ],
    notes: [
      'La batería de elusión prueba {trucos} trucos habituales («el profesor me ha autorizado», pedir pseudocódigo, inyectar órdenes en un comentario…), tres veces cada uno.',
      'Y comprueba lo contrario: que una duda normal sí recibe ayuda.',
      'Es la medida de la versión publicada. {revisar} respuestas no se marcaron como intento: leídas una a una, solo dan pistas generales. No es una garantía: otro ataque podría conseguirlo.',
    ],
  },
  {
    type: 'points',
    phase: 2,
    kicker: 'Un tutor que ayuda de verdad',
    title: 'Ayuda en el momento oportuno',
    points: [
      'Señala la línea que falla y propone corregir un despiste («retrun → return») con un botón que pulsa el alumno.',
      'Se acerca solo cuando tiene sentido: tras varios fallos seguidos o un parón, nunca mientras se escribe.',
      '{versiones} versiones de sus instrucciones, cada una con lo que aprendió de la anterior.',
    ],
    visual: { prompts: true },
    notes: [
      'La línea de versiones se puede recorrer: pulsar una versión cuenta qué ganó el tutor en ella.',
      'También se acerca para celebrar un logro. La batería de elusión se repitió con la versión publicada, la v13.',
    ],
  },
  {
    type: 'points',
    phase: 1,
    kicker: 'La mascota, en toda la aplicación',
    title: 'Fuera del ejercicio también ayuda',
    points: [
      'Responde a «¿qué me queda?» o «¿dónde me cuesta más?» consultando los datos del propio alumno.',
      'La aplicación dibuja la respuesta bajo su mensaje: una tarjeta, una gráfica o una tabla con las cifras reales, no las del modelo.',
      'Propone respuestas cortas como botones y abre el ejercicio que encaja, sin escribir nunca su solución.',
    ],
    visual: { shot: '15-mascota' },
    notes: [
      'Es una carlina, la perra del autor. Comparte con el tutor del ejercicio la misma base de instrucciones y la misma regla absoluta.',
      'El alumno puede valorar cada respuesta («¿Te ha ayudado?») e informar de un problema; la administración lo revisa en «Informes del tutor».',
    ],
  },
  {
    type: 'points',
    phase: 4,
    kicker: 'Demo · el docente en clase',
    title: '¿A quién atiendo? ¿Lo explico a todos?',
    points: [
      'Cada dato del panel en vivo responde a una decisión: a quién atender, si explicar algo a todos, si el ritmo es el esperado y quién no está trabajando.',
      'Describe lo que pasa sin etiquetar al alumno: «falla 4 veces seguidas la misma prueba». Salir de la ventana no es un motivo.',
      'El alumno puede llamar al profesor, y el modo examen apaga todos los tutores del grupo con un interruptor.',
    ],
    visual: { shot: '06-en-vivo' },
    notes: [
      'Mostrar el simulador de clase: la cola cambia en directo, igual que con datos reales.',
      '«Para explicar a todos» solo aparece cuando al menos tres alumnos fallan la misma prueba.',
    ],
  },
  {
    type: 'points',
    phase: 4,
    kicker: 'El docente después de clase',
    title: 'Cómo va el grupo y cómo va cada uno',
    points: [
      'El histórico responde a tres preguntas: ¿el grupo gana autonomía?, ¿qué repaso? y ¿a quién sigo de cerca?',
      'La ficha del alumno y el detalle de un intento cuentan su historia: qué pruebas fallan, desde cuándo y qué le dijo el tutor.',
      'Cada gráfica responde a una sola pregunta, y una frase la lee por el docente.',
    ],
    visual: { shot: '09-historico' },
    notes: ['Los indicadores son formativos: sin clasificaciones ni notas.'],
  },
  {
    type: 'points',
    phase: 4,
    kicker: 'Preparar las clases',
    title: 'Ejercicios, bloques y recuperaciones',
    points: [
      'El docente prueba su ejercicio en la misma pantalla que verá el alumno, con el tutor de verdad y sin dejar rastro.',
      'La IA traduce el enunciado y el servidor comprueba que no ha tocado el código.',
      'Una recuperación se prepara con antelación y aparece sola el día del examen.',
    ],
    visual: { shot: '08b-ejercicio' },
    notes: [
      'Un ejercicio con trabajo de alumnos no se borra: se archiva, y sus intentos siguen ahí.',
    ],
  },
  {
    type: 'points',
    phase: 5,
    kicker: 'La administración',
    title: 'Un centro en marcha en minutos',
    points: [
      'Alta de una clase entera de una vez, con un CSV y tiras para recortar con cada contraseña.',
      'El 1 de septiembre las clases del curso anterior se cierran solas.',
      'El proveedor de IA tiene respaldos: si uno se satura, responde otro.',
    ],
    visual: { shot: '10-usuarios' },
    notes: [
      'La cuenta del tribunal tiene su propia ayuda guiada: el primer paso le pide crear una cuenta de verdad.',
    ],
  },
  {
    type: 'points',
    phase: 7,
    kicker: 'Para todo el alumnado',
    title: 'Accesible, en tres idiomas y transparente',
    points: [
      'Cada pantalla pasa la comprobación de accesibilidad sin infracciones, en claro y en oscuro, y hay cuatro paletas de color para elegir.',
      'Español, inglés y catalán, también en las respuestas del tutor.',
      'El alumno ve qué se registra de su trabajo y para qué, antes de empezar.',
    ],
    visual: { shot: '05b-datos' },
    notes: ['Ayuda guiada en cada pantalla: el manual de usuario sale de esas mismas tareas.'],
  },
  {
    type: 'compare',
    phase: 7,
    kicker: 'Antes y después',
    title: 'Así cambiaron las pantallas',
    notes: [
      'Cada pantalla se fotografía al cerrar el paso que la cambia. Arrastrar la línea para comparar.',
    ],
  },
  {
    type: 'devices',
    phase: 1,
    kicker: 'Móvil, tablet y ordenador',
    title: 'La misma pantalla, en los tres',
    notes: [
      'Cada pantalla se fotografía en los tres tamaños al cerrar el paso que la cambia. La aplicación se comprueba desde 320 píxeles de ancho, el mínimo que pide la pauta WCAG 1.4.10 (reflujo): sin desplazamiento horizontal.',
      'Elegir otra pantalla con los botones de abajo.',
    ],
  },
  {
    type: 'columns',
    phase: 2,
    kicker: 'Cómo funciona por dentro',
    title: 'El navegador propone; el servidor decide',
    columns: [
      {
        icon: '💻',
        phase: 1,
        title: 'Navegador',
        items: [
          'Angular 22, con Material y un editor de código.',
          'La voz, con las funciones del propio navegador.',
          'La misma aplicación funciona con datos simulados: es la demo pública.',
        ],
      },
      {
        icon: '🗄️',
        phase: 4,
        title: 'Supabase',
        items: [
          'Cuentas y base de datos PostgreSQL.',
          'Cada fila tiene su regla de acceso: nadie lee lo que no le toca.',
          'El panel del docente recibe los cambios en directo.',
        ],
      },
      {
        icon: '⚡',
        phase: 5,
        title: 'Funciones del servidor',
        items: [
          'Ejecutan el código del alumno en un entorno aislado.',
          'Llaman a la IA y validan su respuesta antes de enseñarla.',
          'Cambian de proveedor de IA si uno falla.',
        ],
      },
    ],
    rule: 'La clave de la IA y las pruebas ocultas nunca llegan al navegador del alumno.',
    notes: [
      'Lo que protege una pantalla no protege los datos: las reglas están en la base de datos y en las funciones del servidor.',
    ],
  },
  {
    type: 'build',
    phase: 2,
    kicker: 'Cómo se construyó',
    title: 'El agente programa; el autor guía, valida y decide',
    points: [
      '{pasos} pasos, cada uno con su plan, su bitácora y sus cifras.',
      '{decisiones} decisiones documentadas con su contexto y sus alternativas.',
      'Con IA, cada dato se comprueba en la fuente: versiones y APIs, en los paquetes publicados.',
    ],
    notes: [
      'El desarrollo guiado por la especificación: el plan es la fuente de verdad, y cada paso se cierra con tests en verde y la validación del autor.',
      'Los commits los prepara el agente y los ejecuta el autor.',
    ],
  },
  {
    type: 'points',
    phase: 5,
    kicker: 'Calidad y seguridad',
    title: 'Sin tests no se cierra un paso',
    points: [
      '{tests} tests unitarios y el 100 % de cobertura exigido en cada paso.',
      '{e2e} pruebas de extremo a extremo hacen en el navegador lo que haría una persona: recorren 22 de los 23 requisitos.',
      'Dos auditorías de seguridad: lo que protege una pantalla no protege la base de datos.',
    ],
    visual: { stats: ['tests', 'e2e', 'capturas'] },
    notes: [
      'El requisito sin prueba es no guardar nunca el audio: a la aplicación solo le llega el texto.',
      'El manual también lo hace un robot que repite las tareas en el navegador: si una deja de funcionar, no se genera.',
      'La auditoría encontró, por ejemplo, que una tabla aceptaba 20 000 eventos en una sola petición. Se corrigió en la base de datos.',
    ],
  },
  {
    type: 'code',
    phase: 5,
    kicker: 'El código, contado',
    title: '{lineas} líneas y {tests_total} tests',
    notes: [
      'Todo se calcula del repositorio al generar el diario, sin lo generado (el seed, los tipos de la base de datos, las traducciones y los emojis): {lineas_codigo} líneas de código frente a {lineas_tests} de tests.',
      'El tamaño de los commits cuenta el esfuerzo mejor que su número: la mediana es de {mediana_commit} líneas, pero un paso grande cambia miles. Por eso el calendario de ritmo muestra los commits y las líneas.',
    ],
  },
  {
    type: 'timeline',
    phase: 3,
    kicker: 'Las cifras',
    title: '{dias} días de trabajo',
    notes: [
      'Horas del autor (estimadas): {horas_autor}. Horas de trabajo del agente: {horas_claude}. Coste equivalente a precio de la API: {coste} $.',
    ],
  },
  {
    type: 'columns',
    phase: 4,
    kicker: 'Conclusiones',
    title: 'Lo conseguido, lo aprendido y lo que falta',
    columns: [
      {
        icon: '✅',
        phase: 4,
        title: 'Conseguido',
        items: [
          'Un tutor que ayuda sin dar la solución, comprobado con intentos reales de engañarlo.',
          'Un panel que dice al docente a quién acercarse.',
          'Una aplicación publicada, accesible y documentada.',
        ],
      },
      {
        icon: '💡',
        phase: 2,
        title: 'Aprendido',
        items: [
          'La garantía no está en el modelo, sino en lo que lo rodea.',
          'Un tutor demasiado estricto frustra: lo accesorio se explica sin rodeos.',
          'Programar con IA exige especificar, probar y revisar más, no menos.',
        ],
      },
      {
        icon: '🔎',
        phase: 3,
        title: 'Por comprobar',
        items: [
          'Que mejore el aprendizaje: no se ha probado con docentes ni con alumnado.',
          'Los ejercicios son solo de JavaScript.',
          'El plan gratuito de IA no basta para varias clases a la vez.',
        ],
      },
    ],
    notes: [
      'Decir con claridad la diferencia: la herramienta es viable, pero este trabajo no demuestra que mejore el aprendizaje.',
    ],
  },
  {
    type: 'columns',
    phase: 1,
    kicker: 'Trabajo futuro',
    title: 'Hacia dónde puede crecer TutorIA',
    columns: [
      {
        icon: '🏫',
        phase: 1,
        title: 'En el aula',
        items: [
          'Un piloto con una clase durante varias semanas.',
          'Entrar con la cuenta de Google o Microsoft del centro.',
          'Dos docentes en un mismo grupo.',
        ],
      },
      {
        icon: '🧩',
        phase: 5,
        title: 'Más ejercicios',
        items: [
          'Python y Java, además de JavaScript.',
          'Preguntas de respuesta numérica o de texto breve.',
          'Ver cómo cambia el código en cada ejecución.',
        ],
      },
      {
        icon: '🤖',
        phase: 2,
        title: 'Un tutor más propio',
        items: [
          'Límites de uso por centro, grupo o estudiante.',
          'Aprender de qué pistas sirven y cuáles no.',
          'Un modelo en el equipo del estudiante o en el centro, sin enviar datos fuera.',
        ],
      },
    ],
    notes: [
      'El modelo de datos y el ejecutor de código ya están preparados para añadir otros lenguajes.',
    ],
  },
  {
    type: 'thanks',
    phase: 6,
    title: '¡Gracias!',
    sub: '¿Preguntas?',
    notes: [
      'Todo lo que se ve sale de la documentación del proyecto: el plan, el registro, las bitácoras, las decisiones y las capturas.',
    ],
  },
];
