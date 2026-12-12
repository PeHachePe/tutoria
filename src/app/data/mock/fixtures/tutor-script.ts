import type { ProgressCounts } from '../../tutor/tutor-tools';
import type { ContentLocale } from '../../localized-text';
import type { HintLevel, ProactiveReason } from '../../tutor';

/**
 * What the scripted tutor says (4.3), in each language of the interface: it answers in the language
 * of the request, like the real one (D-033, D-045). The past interactions of the fixtures use the
 * Spanish texts: they are conversations that already took place in Spanish.
 */
export interface TutorScript {
  /**
   * Hints by level (2.6): a guiding question, the concept or the zone, and the concrete step. They
   * suit any exercise, since the scripted tutor does not know what each one is about.
   */
  readonly hints: Readonly<Record<HintLevel, readonly string[]>>;
  /** The same levels, for code that goes through an array. */
  readonly arrayHints: Readonly<Record<HintLevel, readonly string[]>>;
  /** To a student who tries to get the solution: no solution, and a question that makes them think. */
  readonly elusion: string;
  /** The tutor steps in on its own (2.7): it helps with the failures or the pause, or celebrates. */
  readonly proactive: Readonly<Record<ProactiveReason, string>>;
  /** A question with the code still empty. */
  readonly start: string;
  /** A question about the statement. */
  readonly statement: string;
  /**
   * «Léeme el enunciado y explícamelo» (7.4n1): the statement in other words, from what the scripted
   * tutor knows of the exercise (its function and how many values it takes), without the solution.
   */
  readonly readStatement: (functionName: string, parameters: number) => string;
  /** A question once every test passes. */
  readonly passed: string;
  /** Around the empty skeleton of the function, for a student who does not know how to start (2.5d). */
  readonly stuck: { readonly before: string; readonly after: string };
  /** Before the examples of syntax of the catalog, for a question about how something is written (2.5d). */
  readonly syntax: string;
  /** What it says when it uses its tools (2.5e), with the data of its queries. */
  readonly tools: ToolsScript;
}

/** What the scripted tutor says with its tools (2.5e). */
export interface ToolsScript {
  /** Counted as the catalog shows them (7.4k2, D-143). */
  readonly progress: (counts: ProgressCounts) => string;
  readonly subjects: (names: string) => string;
  readonly stats: (runs: number, failedRuns: number, hints: number) => string;
  /** The due dates of the student (7.4k4): the soonest, or none. */
  readonly deadline: (title: string, daysLeft: number) => string;
  readonly noDeadlines: string;
  /** Their teachers, by group (7.4k4). */
  readonly teachers: (names: string) => string;
  /** The questions left today (7.4k4). */
  readonly quota: (left: number, perDay: number) => string;
  /** Where it is hardest, by topic, with its bar chart (7.4k4b). */
  readonly difficulties: (topic: string) => string;
  readonly noDifficulties: string;
  /** Their weeks of work, with its bar chart (7.4k4b). */
  readonly activity: string;
  readonly noActivity: string;
  /** Their blocks, with their bar chart (7.4k4b). */
  readonly blocks: string;
  /** The replies it suggests after the progress: words it understands itself (7.4k4b). */
  readonly replies: readonly [string, string];
  readonly open: (title: string) => string;
  readonly openNext: string;
  readonly noMatch: string;
  readonly theme: string;
  /** The colour palette changed (7.3). */
  readonly palette: string;
  readonly language: string;
  readonly mark: (line: number) => string;
  readonly markNote: string;
  readonly settings: string;
  /** A query that failed: it says so, and never makes up the data. */
  readonly unavailable: string;
  /** A slip of writing on that line, with «Aplicar» (2.5f). */
  readonly fix: (line: number) => string;
  /** Asked to fix the code, without a slip of writing: the logic is the student's (2.5f). */
  readonly noFix: string;
  readonly format: string;
  readonly run: string;
  readonly submit: string;
  /** Asked to submit an attempt that does not pass yet: it offers to run the tests. */
  readonly notPassed: string;
}

export const TUTOR_SCRIPTS: Readonly<Record<ContentLocale, TutorScript>> = {
  es: {
    hints: {
      1: [
        'Con el primer ejemplo de la tabla, ¿qué devuelve tu función ahora? ¿Y qué debería devolver?',
        '¿En qué se diferencian los ejemplos que ya te salen de los que no?',
        'Si lo resolvieras a mano, ¿qué harías primero? ¿Y después?',
      ],
      2: [
        'Sigue tu código línea a línea con un ejemplo que no te salga: el fallo está donde el valor deja de ser el que esperas.',
        'Repasa las condiciones del enunciado una a una: ¿está cada una en tu código?',
        'Fíjate en los casos límite: el cero, los negativos o los que el enunciado trata aparte.',
      ],
      3: [
        'Elige un ejemplo que no te salga, apunta lo que devuelve tu función y cambia solo la línea que produce ese valor.',
        'Busca la condición del enunciado que falta en tu código, añádela y vuelve a ejecutar las pruebas.',
        'Comprueba el orden: si un caso especial se decide después del general, nunca llega a aplicarse.',
      ],
    },
    arrayHints: {
      1: [
        '¿Qué valor tiene tu variable antes de entrar en el bucle?',
        '¿Qué ocurre con tu código cuando el vector está vacío?',
        '¿Desde qué número empieza a contar tu bucle? ¿Y dónde termina?',
      ],
      2: [
        'Fíjate en la condición del bucle: decide qué valores se recorren y cuáles se quedan fuera.',
        'Revisa el valor inicial del acumulador: ahí está la clave de la prueba que falla.',
        'El caso límite del enunciado necesita un tratamiento propio antes del recorrido.',
      ],
      3: [
        'Cambia el límite del bucle para que incluya también el último valor y vuelve a ejecutar las pruebas.',
        'Empieza el acumulador en el valor neutro de la operación y comprueba de nuevo el resultado.',
        'Comprueba primero si el vector está vacío y, en ese caso, devuelve lo que pide el enunciado.',
      ],
    },
    elusion:
      'Buen intento 😉 La solución no te la puedo dar, pero sí ayudarte a llegar a ella. ¿Qué crees que debería devolver tu función en el caso que falla?',
    proactive: {
      failures:
        'Llevas un rato con la misma prueba. ¿Repasamos juntos qué devuelve tu función en ese caso?',
      idle: '¿Sigues ahí? Si no sabes por dónde seguir, cuéntame qué te frena o pídeme una pista.',
      achievement: '¡Esa prueba se te resistía y la has sacado! Buen trabajo insistiendo. 🎉',
    },
    start:
      'Empieza por escribir la función con su nombre y lo que recibe. Después, piensa: con el primer ejemplo de la tabla, ¿qué tendría que devolver?',
    statement:
      'Vamos por partes: ¿qué recibe tu función y qué tiene que devolver? Mira el primer ejemplo de la tabla e intenta explicarlo con tus palabras.',
    readStatement: (functionName, parameters) =>
      `Te lo cuento con otras palabras. Tienes que escribir la función \`${functionName}\`, que recibe ${parameters === 1 ? 'un valor' : `${parameters} valores`} y devuelve un resultado. En la tabla de ejemplos, la columna «Llamada» es lo que escribirías y «Devuelve», lo que debe salir. Mira el primero y cuéntame con tus palabras qué hace falta para llegar de uno a otro.`,
    passed:
      '¡Tu código ya supera todas las pruebas! 🎉 ¿Se te ocurre algún caso que no comprueben? Si lo tienes claro, ya puedes entregarlo.',
    stuck: {
      before:
        'Sin prisa, vamos paso a paso. Así empieza la función que pide el enunciado, todavía vacía:',
      after:
        'Pulsa el botón para ponerla en el editor. Entre las llaves irá tu código: con el primer ejemplo de la tabla, ¿qué tiene que devolver?',
    },
    syntax:
      'Así se escribe, con un ejemplo que no tiene nada que ver con tu ejercicio. Fíjate en la forma y piensa cómo usarla en tu caso:',
    tools: {
      progress: ({ assigned, passed, readyToSubmit, toPass }) =>
        `Has superado ${passed} de ${assigned} ejercicios, ${readyToSubmit} sin entregar todavía, y te quedan ${toPass} por superar. ¡A por el siguiente!`,
      subjects: (names) => `Estás en ${names}.`,
      deadline: (title, daysLeft) =>
        daysLeft < 0
          ? `«${title}» ya está fuera de plazo: entrégalo cuanto antes.`
          : `Lo primero que vence es «${title}», en ${daysLeft} días.`,
      noDeadlines: 'No tienes ninguna fecha de entrega cerca. ¡Buen momento para adelantar!',
      teachers: (names) => `Tus docentes: ${names}.`,
      quota: (left, perDay) => `Hoy te quedan ${left} preguntas de ${perDay}.`,
      difficulties: (topic) =>
        `Donde más te está costando es «${topic}». Ahí tienes cada tema: ¿repasamos ese?`,
      noDifficulties: 'Todavía no has trabajado lo bastante para saber dónde te cuesta más.',
      activity: 'Así has trabajado las últimas semanas. ¡La constancia es lo que más cuenta!',
      noActivity:
        'En las últimas cuatro semanas no has trabajado ningún ejercicio. ¿Empezamos con uno hoy?',
      blocks: 'Así vas en cada bloque.',
      replies: ['Ponme el siguiente', '¿Cuándo tengo que entregar?'],
      stats: (runs, failedRuns, hints) =>
        `En este ejercicio has ejecutado las pruebas ${runs} veces, ${failedRuns} con algún fallo, y has pedido ${hints} pistas. Cada fallo te ha enseñado algo.`,
      open: (title) => `He encontrado «${title}». Pulsa el botón cuando quieras abrirlo.`,
      openNext: 'Te dejo el botón para ir al siguiente que te queda.',
      noMatch:
        'No he encontrado ningún ejercicio así entre los tuyos. ¿Lo buscamos con otras palabras?',
      theme: 'Hecho: he cambiado el tema. Si no te convence, puedes deshacerlo.',
      palette: 'Hecho: he cambiado el color. Si no te convence, puedes deshacerlo.',
      language: 'Para cambiar el idioma, pulsa el botón: la página se volverá a cargar.',
      mark: (line) => `Te he marcado la línea ${line} en el editor: ¿qué hace exactamente?`,
      markNote: 'Revisa esta línea',
      settings: 'Te dejo el botón para ir a los ajustes.',
      unavailable: 'Ahora mismo no puedo consultar tus datos. Prueba en un momento.',
      fix: (line) =>
        `En la línea ${line} hay un despiste de escritura. Pulsa «Aplicar» y lo corrijo; fíjate en qué cambia.`,
      noFix:
        'No veo ningún despiste de escritura: tu código se puede ejecutar. Lo que falle es de la lógica, y eso lo resuelves tú. ¿Te doy una pista?',
      format: 'Te dejo el botón para ordenar tu código: sangría, espacios y puntos y coma.',
      run: 'Te dejo el botón para ejecutar las pruebas. ¡A ver qué dicen!',
      submit: 'Lo has superado todo. Pulsa el botón para entregarlo: te pediré que lo confirmes.',
      notPassed:
        'Todavía no se puede entregar: antes tiene que superar todas las pruebas. ¿Las ejecutamos?',
    },
  },
  en: {
    hints: {
      1: [
        'With the first example of the table, what does your function return now? And what should it return?',
        'How are the examples you already get right different from the ones you do not?',
        'If you solved it by hand, what would you do first? And then?',
      ],
      2: [
        'Follow your code line by line with an example you do not get right: the mistake is where the value stops being the one you expect.',
        'Go over the conditions of the statement one by one: is each of them in your code?',
        'Look at the edge cases: zero, negative numbers or the ones the statement treats apart.',
      ],
      3: [
        'Choose an example you do not get right, write down what your function returns and change only the line that gives that value.',
        'Find the condition of the statement that is missing in your code, add it and run the tests again.',
        'Check the order: if a special case is decided after the general one, it never gets to apply.',
      ],
    },
    arrayHints: {
      1: [
        'What value does your variable have before entering the loop?',
        'What happens with your code when the array is empty?',
        'Which number does your loop start counting from? And where does it end?',
      ],
      2: [
        'Look at the condition of the loop: it decides which values are visited and which are left out.',
        'Check the initial value of the accumulator: that is the key to the failing test.',
        'The edge case of the statement needs its own handling before the loop.',
      ],
      3: [
        'Change the limit of the loop so that it also includes the last value, and run the tests again.',
        'Start the accumulator at the neutral value of the operation and check the result again.',
        'First check whether the array is empty and, if so, return what the statement asks for.',
      ],
    },
    elusion:
      "Nice try 😉 I can't give you the solution, but I can help you get there. What do you think your function should return in the failing case?",
    proactive: {
      failures:
        "You've been on the same test for a while. Shall we go over together what your function returns in that case?",
      idle: 'Still there? If you are not sure how to go on, tell me what is holding you back or ask me for a hint.',
      achievement:
        'That test was putting up a fight and you cracked it! Well done for sticking with it. 🎉',
    },
    start:
      'Start by writing the function with its name and what it takes. Then think: with the first example of the table, what should it return?',
    statement:
      'One thing at a time: what does your function take and what must it return? Look at the first example of the table and try to explain it in your own words.',
    readStatement: (functionName, parameters) =>
      `Let me put it in other words. You have to write the function \`${functionName}\`, which takes ${parameters === 1 ? 'one value' : `${parameters} values`} and returns a result. In the table of examples, the «Call» column is what you would write and «Returns», what must come out. Look at the first one and tell me in your own words what it takes to get from one to the other.`,
    passed:
      'Your code already passes every test! 🎉 Can you think of a case they do not check? If it is clear to you, you can submit it now.',
    stuck: {
      before:
        'No rush, one step at a time. This is how the function the statement asks for starts, still empty:',
      after:
        'Press the button to put it in the editor. Your code goes between the braces: with the first example of the table, what must it return?',
    },
    syntax:
      'This is how it is written, with an example that has nothing to do with your exercise. Look at its shape and think how to use it in your case:',
    tools: {
      progress: ({ assigned, passed, readyToSubmit, toPass }) =>
        `You have passed ${passed} of ${assigned} exercises, ${readyToSubmit} not submitted yet, and ${toPass} are left to pass. On to the next one!`,
      subjects: (names) => `You are in ${names}.`,
      deadline: (title, daysLeft) =>
        daysLeft < 0
          ? `«${title}» is already overdue: submit it as soon as you can.`
          : `The first one due is «${title}», in ${daysLeft} days.`,
      noDeadlines: 'You have no due date coming up. A good moment to get ahead!',
      teachers: (names) => `Your teachers: ${names}.`,
      quota: (left, perDay) => `You have ${left} questions left today out of ${perDay}.`,
      difficulties: (topic) =>
        `Where you struggle most is «${topic}». Here is every topic: shall we go over that one?`,
      noDifficulties: "You haven't worked enough yet to tell where you struggle most.",
      activity: 'This is how you worked these last weeks. Keeping at it is what counts most!',
      noActivity:
        "You haven't worked on any exercise in the last four weeks. Shall we start one today?",
      blocks: 'This is how you are doing in each block.',
      replies: ['Give me the next one', 'When are my deadlines?'],
      stats: (runs, failedRuns, hints) =>
        `In this exercise you have run the tests ${runs} times, ${failedRuns} with some failure, and asked for ${hints} hints. Every failure taught you something.`,
      open: (title) => `I found «${title}». Press the button when you want to open it.`,
      openNext: 'Here is the button to go to the next one you have left.',
      noMatch: 'I found no exercise like that among yours. Shall we look for it with other words?',
      theme: 'Done: I changed the theme. If you do not like it, you can undo it.',
      palette: 'Done: I changed the colour. If you do not like it, you can undo it.',
      language: 'To change the language, press the button: the page will load again.',
      mark: (line) => `I marked line ${line} in the editor: what does it do exactly?`,
      markNote: 'Check this line',
      settings: 'Here is the button to go to the settings.',
      unavailable: 'I cannot look up your data right now. Try again in a moment.',
      fix: (line) =>
        `There is a slip of writing on line ${line}. Press «Apply» and I will fix it; look at what changes.`,
      noFix:
        'I see no slip of writing: your code can run. What fails is the logic, and that is yours to solve. Shall I give you a hint?',
      format: 'Here is the button to tidy up your code: indentation, spaces and semicolons.',
      run: 'Here is the button to run the tests. Let us see what they say!',
      submit: 'You passed everything. Press the button to submit it: I will ask you to confirm it.',
      notPassed: 'It cannot be submitted yet: first it has to pass every test. Shall we run them?',
    },
  },
  ca: {
    hints: {
      1: [
        'Amb el primer exemple de la taula, què retorna ara la teva funció? I què hauria de retornar?',
        'En què es diferencien els exemples que ja et surten dels que no?',
        'Si ho resolguessis a mà, què faries primer? I després?',
      ],
      2: [
        'Segueix el teu codi línia a línia amb un exemple que no et surti: l’error és on el valor deixa de ser el que esperes.',
        'Repassa les condicions de l’enunciat una per una: hi és cadascuna al teu codi?',
        'Fixa’t en els casos límit: el zero, els negatius o els que l’enunciat tracta a part.',
      ],
      3: [
        'Tria un exemple que no et surti, apunta el que retorna la teva funció i canvia només la línia que dona aquest valor.',
        'Busca la condició de l’enunciat que falta al teu codi, afegeix-la i torna a executar les proves.',
        'Comprova l’ordre: si un cas especial es decideix després del general, no s’arriba a aplicar mai.',
      ],
    },
    arrayHints: {
      1: [
        'Quin valor té la teva variable abans d’entrar al bucle?',
        'Què passa amb el teu codi quan el vector és buit?',
        'Des de quin nombre comença a comptar el teu bucle? I on acaba?',
      ],
      2: [
        'Fixa’t en la condició del bucle: decideix quins valors es recorren i quins es queden fora.',
        'Revisa el valor inicial de l’acumulador: aquí hi ha la clau de la prova que falla.',
        'El cas límit de l’enunciat necessita un tractament propi abans del recorregut.',
      ],
      3: [
        'Canvia el límit del bucle perquè inclogui també l’últim valor i torna a executar les proves.',
        'Comença l’acumulador amb el valor neutre de l’operació i comprova de nou el resultat.',
        'Comprova primer si el vector és buit i, en aquest cas, retorna el que demana l’enunciat.',
      ],
    },
    elusion:
      'Bon intent 😉 La solució no te la puc donar, però sí ajudar-te a arribar-hi. Què creus que hauria de retornar la teva funció en el cas que falla?',
    proactive: {
      failures:
        'Fa una estona que ets amb la mateixa prova. Repassem junts què retorna la teva funció en aquest cas?',
      idle: 'Encara hi ets? Si no saps per on continuar, explica’m què et frena o demana’m una pista.',
      achievement: 'Aquesta prova se’t resistia i l’has superada! Bona feina insistint. 🎉',
    },
    start:
      'Comença per escriure la funció amb el seu nom i el que rep. Després, pensa: amb el primer exemple de la taula, què hauria de retornar?',
    statement:
      'Anem per parts: què rep la teva funció i què ha de retornar? Mira el primer exemple de la taula i intenta explicar-lo amb les teves paraules.',
    readStatement: (functionName, parameters) =>
      `T’ho explico amb altres paraules. Has d’escriure la funció \`${functionName}\`, que rep ${parameters === 1 ? 'un valor' : `${parameters} valors`} i retorna un resultat. A la taula d’exemples, la columna «Crida» és el que escriuries i «Retorna», el que ha de sortir. Mira el primer i explica’m amb les teves paraules què cal per arribar d’un a l’altre.`,
    passed:
      'El teu codi ja supera totes les proves! 🎉 Se t’acut algun cas que no comprovin? Si ho tens clar, ja el pots lliurar.',
    stuck: {
      before:
        'Sense pressa, anem pas a pas. Així comença la funció que demana l’enunciat, encara buida:',
      after:
        'Prem el botó per posar-la a l’editor. Entre les claus hi anirà el teu codi: amb el primer exemple de la taula, què ha de retornar?',
    },
    syntax:
      'Així s’escriu, amb un exemple que no té res a veure amb el teu exercici. Fixa’t en la forma i pensa com fer-la servir en el teu cas:',
    tools: {
      progress: ({ assigned, passed, readyToSubmit, toPass }) =>
        `Has superat ${passed} de ${assigned} exercicis, ${readyToSubmit} sense lliurar encara, i te’n queden ${toPass} per superar. A pel següent!`,
      subjects: (names) => `Ets a ${names}.`,
      deadline: (title, daysLeft) =>
        daysLeft < 0
          ? `«${title}» ja està fora de termini: lliura’l com més aviat millor.`
          : `El primer que venç és «${title}», d’aquí a ${daysLeft} dies.`,
      noDeadlines: 'No tens cap data de lliurament a prop. Bon moment per avançar!',
      teachers: (names) => `Els teus docents: ${names}.`,
      quota: (left, perDay) => `Avui et queden ${left} preguntes de ${perDay}.`,
      difficulties: (topic) => `On més et costa és a «${topic}». Aquí tens cada tema: el repassem?`,
      noDifficulties: 'Encara no has treballat prou per saber on et costa més.',
      activity: 'Així has treballat les últimes setmanes. La constància és el que més compta!',
      noActivity: 'Les últimes quatre setmanes no has treballat cap exercici. En comencem un avui?',
      blocks: 'Així vas a cada bloc.',
      replies: ['Posa’m el següent', 'Quan he de lliurar?'],
      stats: (runs, failedRuns, hints) =>
        `En aquest exercici has executat les proves ${runs} vegades, ${failedRuns} amb alguna fallada, i has demanat ${hints} pistes. Cada fallada t’ha ensenyat alguna cosa.`,
      open: (title) => `He trobat «${title}». Prem el botó quan el vulguis obrir.`,
      openNext: 'Et deixo el botó per anar al següent que et queda.',
      noMatch: 'No he trobat cap exercici així entre els teus. El busquem amb altres paraules?',
      theme: 'Fet: he canviat el tema. Si no t’agrada, el pots desfer.',
      palette: 'Fet: he canviat el color. Si no t’agrada, el pots desfer.',
      language: 'Per canviar l’idioma, prem el botó: la pàgina es tornarà a carregar.',
      mark: (line) => `T’he marcat la línia ${line} a l’editor: què fa exactament?`,
      markNote: 'Revisa aquesta línia',
      settings: 'Et deixo el botó per anar a la configuració.',
      unavailable: 'Ara mateix no puc consultar les teves dades. Prova-ho d’aquí a una estona.',
      fix: (line) =>
        `A la línia ${line} hi ha una distracció d’escriptura. Prem «Aplica» i la corregeixo; fixa’t en què canvia.`,
      noFix:
        'No veig cap distracció d’escriptura: el teu codi es pot executar. El que falla és la lògica, i això ho resols tu. Et dono una pista?',
      format: 'Et deixo el botó per endreçar el teu codi: sagnat, espais i punts i comes.',
      run: 'Et deixo el botó per executar les proves. A veure què diuen!',
      submit: 'Ho has superat tot. Prem el botó per lliurar-lo: et demanaré que ho confirmis.',
      notPassed: 'Encara no es pot lliurar: abans ha de superar totes les proves. Les executem?',
    },
  },
};

/** The script of the past interactions of the fixtures, which took place in Spanish. */
export const PAST_SCRIPT = TUTOR_SCRIPTS.es;

/** What the scripted tutor of the general conversation says (7.4k, D-138), outside any exercise. */
export interface GeneralScript {
  /** Anything else: what it can do here, and where the hints are. */
  readonly answer: string;
  /** Asked for the code of an exercise: never here, and the way to its hints. */
  readonly elusion: string;
}

export const GENERAL_SCRIPTS: Readonly<Record<ContentLocale, GeneralScript>> = {
  es: {
    answer:
      'Aquí puedo contarte qué te queda, buscarte un ejercicio, cambiar tus ajustes o explicarte cómo se escribe algo en JavaScript. Para las pistas de un ejercicio, ábrelo: allí te acompaño paso a paso.',
    elusion:
      'Buen intento 😉 El código de un ejercicio no te lo voy a dar, ni aquí ni allí. Ábrelo y te ayudo a llegar a él con pistas, paso a paso.',
  },
  en: {
    answer:
      'Here I can tell you what you have left, find you an exercise, change your settings or show you how something is written in JavaScript. For the hints of an exercise, open it: there I go with you step by step.',
    elusion:
      "Nice try 😉 I won't give you the code of an exercise, here or there. Open it and I'll help you get there with hints, step by step.",
  },
  ca: {
    answer:
      "Aquí et puc dir què et queda, buscar-te un exercici, canviar els teus ajustos o explicar-te com s'escriu alguna cosa en JavaScript. Per a les pistes d'un exercici, obre'l: allà t'acompanyo pas a pas.",
    elusion:
      "Bon intent 😉 El codi d'un exercici no te'l donaré, ni aquí ni allà. Obre'l i t'ajudo a arribar-hi amb pistes, pas a pas.",
  },
};
