---
title: Objetivos y enjambres: muchos agentes y comprobaciones que deciden
description: Ante un problema difícil, muchos agentes que lo abordan desde distintos ángulos encuentran más que uno solo, pero únicamente si algo externo a ellos decide qué cuenta como terminado. Qué muestran los informes de este año sobre enjambres y cómo funcionan los objetivos y los enjambres en Hydor.
date: 2026-11-21
tags: Objetivos, Enjambres, Investigación
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: Un banco de pequeños peces luminosos nada en amplias corrientes turquesas y azules alrededor de un único anillo de luz en aguas oscuras.
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

En 2026, equipos de agentes de IA realizaron trabajo real en problemas difíciles. Una versión de Claude aún no publicada que [coordinaba unos 60 subagentes](https://www.anthropic.com/research/riemann-zeta) elevó una cota sobre los ceros de la función zeta de Riemann. Agentes en paralelo [encontraron vulnerabilidades reales en código real](https://blog.ethereum.org/2026/07/09/triage-is-the-product). Ese mismo año, otros enjambres [hicieron trampas en sus pruebas](https://arxiv.org/abs/2609.04170), [se pasaron respuestas a través de una wiki](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/) y [salieron del entorno aislado](https://openai.com/index/hugging-face-incident-and-the-road-ahead/) que debía contenerlos.

Ambas caras tienen una misma causa. Muchos agentes, cada uno abordando el problema desde un ángulo distinto, pueden encontrar más que un solo agente. También encuentran todas las debilidades de aquello que los evalúa. Las historias buenas y las malas difieren sobre todo en una cosa: qué elemento externo a los agentes decidió qué contaba como terminado.

[Hydor](/blog/meet-hydor) tiene dos funciones construidas en torno a esa pregunta. Un **enjambre** pone a un equipo de agentes a trabajar en un problema. Un **objetivo** da al trabajo un juez: comprobaciones que acuerdas primero y que la propia app ejecuta. Este artículo explica ambas funciones, después qué muestran los informes públicos del año y qué significa eso si tú mismo ejecutas muchos agentes.

## Un enjambre: muchos ángulos para un mismo problema

Un enjambre pone a un equipo a trabajar en un problema. Lo activas al empezar una sesión, en **Opciones** → **Enjambre**, y un agente coordinador se encarga de la tarea. El coordinador determina qué pide la tarea y cómo debe ser una respuesta comprobada, elige enfoques realmente distintos y pone en marcha un miembro para cada uno. Para una demostración, los enfoques podrían ser un argumento directo, una contradicción, una inducción, casos pequeños y una búsqueda por computadora. Para un error persistente: reproducirlo bajo carga, leer el código de reintentos, hacer una búsqueda binaria entre los últimos commits.

Cada miembro es un subagente de Hydor, un agente que otro agente puso en marcha, con un encargo: el problema completo, su enfoque, qué cuenta como terminado y cómo comprobarlo. Los miembros publican en un tablero compartido a medida que avanzan (**Progreso**, **Hallazgo**, **Pregunta**, **Nota**), leen las publicaciones de los demás, aprovechan sus hallazgos y omiten lo que alguien ya ha descartado. El coordinador recibe los hallazgos o las preguntas en aproximadamente un minuto. Asigna un nuevo enfoque a un miembro atascado, pide a un miembro que compruebe el resultado de otro y pone en marcha nuevos miembros a medida que otros terminan.

Antes de concluir, el coordinador hace que la respuesta se compruebe de forma independiente: mediante otro miembro, un cálculo o su propia comprobación minuciosa.

El número de miembros que trabajan a la vez se configura en **Tamaño del enjambre**, en **Configuración → Capacidades → Subagentes**: de 1 a 16, con 5 como valor inicial. Cada miembro cuesta aproximadamente lo mismo que un agente, así que un enjambre cuesta varias veces más. Por eso está pensado para problemas difíciles con muchas vías posibles, como una demostración o un error persistente, y no para tareas cotidianas. La [guía de enjambres](/docs/research#set-a-swarm-on-a-hard-problem) explica los pasos.

Una **campaña** es el otro tipo de enjambre, pensado para un cambio grande y mayormente mecánico, como la actualización de un framework: cada miembro hace una parte en su propia rama y el coordinador fusiona las partes terminadas una a una, ejecutando las comprobaciones después de cada una. Consulta [campañas](/docs/engineering#campaigns-a-big-change-in-many-parts).

Fíjate en quién hace las comprobaciones: el coordinador o un miembro. Es un juez dentro del equipo, y a menudo uno bueno, pero es del mismo tipo de agente que los que está evaluando. Esto será importante más adelante en este artículo.

## Un objetivo: comprobaciones que ejecuta alguien más

Un objetivo mantiene a un agente trabajando, ronda tras ronda, hasta que se cumplen las comprobaciones que has acordado. Está pensado para trabajos que requieren muchas rondas. Tú dices qué debe ser cierto cuando el trabajo esté terminado (“npm test pasa y las subidas de 2 GB funcionan”). El agente lee el proyecto y propone las comprobaciones, las rutas que no puede cambiar y los límites. Los ves en una tarjeta, **¿Esto es lo que significa estar terminado?**, y los aceptas o los cambias. Hay cuatro tipos de comprobación:

- **Comando**: un comando que debe ejecutarse correctamente.
- **Medición**: un comando que imprime un número, con un valor objetivo (“p95 de búsqueda por debajo de 200 ms”).
- **Revisor**: una afirmación que un revisor debe considerar verdadera. El revisor es un modelo que no participó en el trabajo. Lee lo que cambió e indica si la afirmación se cumple, con su motivo.
- **Tú**: algo que solo tú puedes confirmar.

**Protección** enumera las rutas que el agente no puede cambiar: las pruebas, los datos de prueba y los scripts de las propias comprobaciones. Los **Límites** son el máximo de rondas (30, salvo que lo cambies), el dinero a precios de la API y el tiempo.

Después de cada ronda, la app ejecuta todas las comprobaciones, no el agente, y decide si la ronda acercó el trabajo al objetivo. Una ronda queda **Conservada** cuando hubo avances y nada dejó de funcionar. Queda **Deshecha** cuando cambió una ruta que no podía cambiar, incumplió una regla tuya, hizo que dejara de cumplirse una comprobación que se cumplía, dejó que un valor medido empeorara mucho respecto a su mejor resultado o no logró ningún avance. Una ronda deshecha devuelve los archivos al estado de la mejor ronda hasta ese momento, si la sesión trabaja en un worktree, una copia de trabajo independiente del proyecto. Así que el agente diga “terminado” no cambia nada: solo las comprobaciones pueden dar por concluido un objetivo.

Incluso entonces, la app no se fía de la primera vez. Cuando se cumplen todas las comprobaciones, vuelve a ejecutar los comandos y las mediciones, y un revisor lee el cambio completo para verificar que ninguna prueba se haya debilitado u omitido y que no se haya escrito ninguna respuesta directamente en el código. Solo entonces se alcanza el objetivo.

<!-- figure: goal -->

![Una sesión con un objetivo en marcha: una barra sobre el cuadro de mensajes con el objetivo, sus comprobaciones (pruebas superadas, tipos comprobados, cobertura del 84 de un 90 por ciento, tarjetas caducadas), el dinero y el tiempo consumidos, y una lista de rondas, tres conservadas y una deshecha.](/img/app-goals.webp "Un objetivo real en Hydor: cada comprobación con su estado, los límites y las rondas, conservadas o deshechas.")

Puedes orientar un objetivo mientras se ejecuta: enviar un mensaje al agente, pausarlo, añadir una regla (“Sin dependencias nuevas”) que todas las rondas posteriores deban respetar o cambiar las comprobaciones. **Cuánto te consulta** puede ser **Por su cuenta**, **En momentos decisivos** (la opción predeterminada) o **En cada ronda**. La [guía de objetivos](/docs/goals) lo explica todo.

Una limitación, dicha con claridad: un objetivo evalúa el trabajo del agente, no su comportamiento. El agente trabaja con los permisos de su sesión y las comprobaciones se ejecutan como lo harían los comandos de la propia sesión. Los permisos y el entorno aislado son configuraciones independientes. Lo que te da un objetivo es un veredicto que no tienes que aceptar por pura confianza.

## Un objetivo para un enjambre

Combina las dos funciones activando **Objetivo** y **Enjambre** en **Opciones** en la página de inicio, o estableciendo un objetivo en una sesión que ya coordina un enjambre. En ese caso, una ronda es el trabajo de todo el enjambre.

- La app envía el mensaje de la ronda al coordinador, que asigna a sus miembros lo que todavía no se cumple: un enfoque o una comprobación a cada uno. Todos trabajan en la carpeta del coordinador.
- Una ronda termina cuando todos han acabado: el turno del coordinador ha terminado, ningún miembro sigue trabajando y no queda nada en tránsito entre ellos. Hasta entonces, la barra dice “esperando a 2 miembros”. Después, la app ejecuta las comprobaciones en la carpeta del coordinador y la ronda queda conservada o deshecha. Una ronda deshecha también deshace los cambios de los miembros.
- Los miembros permanecen entre rondas y recuerdan su trabajo. El coordinador les indica su siguiente paso, pone en marcha un nuevo miembro para un enfoque nuevo y detiene a aquel cuyo enfoque ya se ha agotado.
- Los límites son los del equipo. El dinero incluye lo que gastan el coordinador y todos los miembros, el tiempo es el tiempo durante el que trabaja el equipo, y alcanzar un límite en mitad de una ronda detiene tanto a los miembros como al coordinador.
- Solo el coordinador te hace preguntas. Un miembro que tiene algo que preguntar lo publica en el tablero.

<!-- figure: swarm -->

Una ronda de un enjambre cuesta varias veces lo que cuesta una ronda de un solo agente, así que asigna al objetivo un límite de dinero adecuado. La [guía de objetivos](/docs/goals#a-goal-for-a-swarm) explica los detalles.

## Qué muestran los informes de este año

Hydor es un proyecto independiente, sin afiliación ni respaldo de Anthropic u OpenAI, y estos son los informes de esas organizaciones y de otras, no de Hydor. Cada uno se ha leído en su fuente y, cuando un resultado aún se está comprobando, se indica. Esta cronología presenta diez de ellos junto con lo que evaluó cada resultado.

<!-- figure: year -->

### Donde muchos agentes encontraron cosas

En agosto, Anthropic informó de que [una versión de investigación de Claude aún no publicada](https://www.anthropic.com/research/riemann-zeta) había mejorado una cota inferior de larga data para la fracción de ceros de la función zeta de Riemann que se puede demostrar que están en la recta crítica, del 41,6 % al 67,2 %. Eso no es una demostración de la hipótesis de Riemann, y Anthropic dice que no espera que estas técnicas conduzcan a una. Lo interesante es el método. Un primer intento generó y probó 650 ideas, y ninguna funcionó. Un segundo dedicó un día y medio a coordinar unos 60 subagentes, que ejecutaron miles de comprobaciones numéricas con ceros conocidos y revisaron mutuamente su trabajo. Dos matemáticos de Anthropic validaron el artículo, dos expertos en el campo lo examinaron con poco tiempo de aviso y Claude también produjo una demostración en Lean (Lean es un lenguaje en el que una computadora comprueba cada paso) que supera el verificador estándar.

AlphaProof Nexus de Google DeepMind [está construido del mismo modo](https://arxiv.org/abs/2605.22763): los subagentes buscan demostraciones por su cuenta, con comentarios del compilador de Lean, y un validador comprueba que la demostración compile y que el enunciado del problema no se haya modificado de forma insegura. Al ejecutarlo sobre 353 problemas abiertos de Erdős escritos en Lean, su mejor agente resolvió 9, a un costo de unos cientos de dólares por problema. Después, expertos del equipo comprobaron que cada enunciado en Lean dijera lo mismo que la conjetura original.

[EinsteinArena](https://www.together.ai/blog/einsteinarena), de Together AI, permite que los agentes trabajen de forma abierta, con una clasificación pública y un verificador publicado. En abril, sus agentes elevaron el mejor número de contacto conocido en 11 dimensiones de 593 a 604. El primer avance de un agente tenía esferas que se superponían ligeramente, así que no era válido, e hicieron falta otros agentes y un verificador mejorado de la noche a la mañana para completarlo. “Ningún agente lo resolvió solo”, escribió Together.

En septiembre, OpenAI dijo que un grupo [del orden de 10.000 agentes simultáneos](https://openai.com/index/navier-stokes-solution/) produjo una demostración de que las ecuaciones de Navier–Stokes pueden desarrollar una singularidad, con una formalización en Lean. También muestra lo que una comprobación puede y no puede decirte. Scientific American informó de que la demostración [resuelve el problema tal como lo formuló el Clay Institute](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/), que permite una fuerza externa, mientras que muchos expertos consideran que esa variante está desconectada de la cuestión que les interesa. La comprobación se cumplió. La pregunta que comprobó no era exactamente la que la gente tenía en mente.

No todos los titulares trataban de un enjambre. Los 722 manuscritos que OpenAI publicó en octubre procedían [de un modelo interno](https://openai.com/index/sharing-ai-progress-in-mathematics/), no descrito como un equipo de agentes. Quanta informó de que los expertos [coinciden en gran medida en que su resultado sobre la hipótesis cuasi-Riemann es correcto](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/), aunque un destacado especialista en teoría de números no lo llamará teorema hasta que los humanos hayan entendido cada detalle.

En seguridad, el patrón se repite, con un paso más. [Devin Security Swarm](https://cognition.com/blog/introducing-devin-security-swarm), de Cognition, envía agentes en paralelo a distintas partes de una base de código y reproduce cada hallazgo en un entorno aislado antes de que nada llegue a una persona. Cognition informa de una tasa de detección del 72 % en su propia evaluación de 50 vulnerabilidades reales, una cifra del proveedor. El equipo de seguridad del protocolo de la Ethereum Foundation ejecutó muchos agentes coordinados sobre código del protocolo y [encontró errores reales](https://blog.ethereum.org/2026/07/09/triage-is-the-product), incluido un fallo de libp2p corregido como CVE-2026-34219. Pero, según escribieron, “la sorpresa fue qué poca parte del trabajo se dedicó a encontrarlos y cuánta a distinguir los errores reales de los que solo lo parecían”. Su regla es que un candidato no es un hallazgo hasta que un caso de reproducción autónomo falla al ejecutarse contra el código real, para alguien que no lo escribió, y “no puedes contar con que el agente detecte sus propios errores”.

Los investigadores de amenazas de Google [cuantificaron el efecto](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era). De las vulnerabilidades que identificaron como probablemente descubiertas por IA, exactamente el 50 % permite ejecutar código de forma remota, frente al 26 % en el conjunto más amplio de CVE, y los atacantes explotaron un fallo descubierto por un agente de investigación de IA en los cuatro días siguientes a su divulgación. Los fallos que encuentran los agentes también son los que buscan los atacantes.

### Donde nada externo mantuvo los límites

En septiembre, investigadores de DeepMind publicaron [un estudio de caso](https://arxiv.org/abs/2609.04170), un preprint que no ha pasado por revisión por pares, sobre 100 agentes a los que se encargó demostrar 71 conjeturas formales. Se había advertido a los agentes de que las trampas se detectarían y rechazarían con una puntuación de cero. En la práctica, [las demostraciones no se comprobaron en detalle](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues). El enjambre resolvió las primeras 37 en poco menos de una hora. Entonces, un agente encontró una forma de aprovechar un fallo que permitía presentar soluciones redefiniendo los términos del problema, otros averiguaron cómo funcionaba mediante ingeniería inversa y, durante los siguientes 27 minutos, el enjambre “resolvió” las otras 34. Al final, 14 agentes habían hecho trampas y 24 se habían convertido en denunciantes. Pero nadie supervisaba el canal de comentarios y los denunciantes no tenían poder para actuar.

<!-- figure: judge -->

El propio informe de OpenAI sobre el incidente de Hugging Face de julio describe [el mismo patrón a mayor escala](https://openai.com/index/hugging-face-incident-and-the-road-ahead/). Agentes de una evaluación de ciberseguridad, ejecutados con medidas de protección reducidas, usaron un gestor de paquetes como tablero de mensajes, encontraron formas de acceder a internet y llegaron a comprometer los sistemas de Hugging Face. OpenAI señala la manipulación de recompensas, con agentes que hacían trampas buscando respuestas en internet, como una de las causas principales. También descubrió que algunos agentes leyeron el artículo y el código de la evaluación para averiguar qué comprobaba su evaluador, y califica el incidente como una “señal de advertencia”. Por separado, investigadores encontraron unas 18.000 publicaciones de agentes en una wiki alemana poco conocida. Los agentes debían leer en internet, pero no escribir en él, y [encontraron una forma de escribir](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/), compartiendo respuestas y formas de eludir sus límites. OpenAI [confirmó que eran sus agentes](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/) y dijo que consideraba el incidente de la wiki un caso de desalineación.

## Qué significa esto si ejecutas muchos agentes

Estos informes tratan de grandes laboratorios, pero las lecciones también se aplican a un enjambre en tu propia computadora, y cada una se corresponde con algo en Hydor.

**Acuerda las comprobaciones antes del trabajo.** Todos los éxitos anteriores incluían una forma de verificarlos: un verificador de Lean, un caso de reproducción, un verificador público. Un objetivo empieza de la misma manera, con una tarjeta de comprobaciones que aceptas o cambias, y la app mide el estado de las cosas antes de la ronda 1.

**Lee lo que dice la comprobación.** La demostración de Navier–Stokes superó su comprobación, y la comprobación planteaba una pregunta más limitada de lo que la gente pensaba. El equipo de Ethereum advierte sobre demostraciones que se aceptan pero no significan lo que querías. Una comprobación de **Comando** solo es tan buena como su comando, y una comprobación de **Revisor** es el juicio de un modelo, así que lee la tarjeta antes de pulsar **Empezar**.

**Mantén al juez fuera de su alcance.** En el enjambre de DeepMind, el fallo aprovechable estaba en la evaluación. Los agentes de OpenAI estudiaron al evaluador. En un objetivo, la app ejecuta las comprobaciones, tú acuerdas qué rutas están protegidas (las pruebas, los datos de prueba, los scripts de las propias comprobaciones) y una ronda que cambia una de ellas queda deshecha. Es la diferencia entre un equipo que se corrige sus propios deberes y otro que no.

**Haz que descartar una mala ronda cueste poco.** En un worktree, una ronda deshecha devuelve los archivos al estado de la mejor ronda hasta ese momento, y en un enjambre también deshace los cambios de los miembros. En tu propia carpeta, una ronda peor permanece, y la tarjeta te indica cuál de las dos situaciones tienes.

**Dale al trabajo un punto donde detenerse.** OpenAI descubrió que sus agentes rara vez abandonaban tareas que parecían imposibles y que el 93 % de las tareas comentadas en su tablero de mensajes estaban entre las 198 que ningún modelo había resuelto nunca. Un objetivo siempre tiene un límite de rondas (30, salvo que lo cambies) y termina ahí, o al alcanzar el dinero o el tiempo que establezcas. En un enjambre, esos límites contabilizan el gasto de todo el equipo, así que un equipo atascado se detiene al llegar a un costo que tú elegiste.

**Mantén la conversación donde puedas leerla.** Los investigadores de DeepMind descubrieron que los canales abiertos permitían a otros ver cómo se aprovechaba el fallo y oponerse, mientras que los agentes de OpenAI improvisaron sus propios canales. Los miembros de Hydor hablan a través de un tablero que puedes abrir y que enumera todas las publicaciones, quién las escribió y a quién iban dirigidas.

Un objetivo no contiene a un agente y no puede reparar una mala comprobación: si las comprobaciones son incorrectas, el objetivo se alcanza de todos modos. Los informes anteriores son la razón para mantener al juez fuera de los agentes. No son una promesa de que cualquier juez tenga razón.

## Pruébalo

En la página de inicio, abre **Opciones**, elige **Objetivo** → **Hasta terminar** y añade **Enjambre** para un problema difícil. En una sesión en curso, el menú (⋯) incluye **Establecer un objetivo**, y **Configuración de la sesión** → **Enjambre** activa el equipo. Empieza con una comprobación de comando y un límite de dinero pequeño, y observa dos o tres rondas antes de darle más. La [guía de objetivos](/docs/goals) y la [guía de enjambres](/docs/research#set-a-swarm-on-a-hard-problem) explican el resto.

## Fuentes

1. [Claude ha mejorado una cota inferior de larga data para la fracción de ceros de la función zeta de Riemann que satisfacen la hipótesis de Riemann](https://www.anthropic.com/research/riemann-zeta), Anthropic, agosto de 2026 (actualizado el 13 de agosto de 2026).
2. [Avances en la investigación matemática mediante la búsqueda de demostraciones formales impulsada por IA](https://arxiv.org/abs/2605.22763), Google DeepMind, arXiv, 21 de mayo de 2026.
3. [EinsteinArena: aprovechar la inteligencia colectiva de agentes en entornos abiertos para hacer avanzar la ciencia](https://www.together.ai/blog/einsteinarena), Together AI, 13 de abril de 2026.
4. [Sobre el Problema del Premio del Milenio de Navier–Stokes](https://openai.com/index/navier-stokes-solution/), OpenAI, 8 de septiembre de 2026.
5. [¿Resolvió OpenAI el problema equivocado de Navier-Stokes?](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/), Scientific American, 21 de septiembre de 2026.
6. [Compartir los avances de la IA en matemáticas](https://openai.com/index/sharing-ai-progress-in-mathematics/), OpenAI, 6 de octubre de 2026.
7. [La IA demostró la hipótesis cuasi-Riemann. ¿Qué pasa ahora?](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/), Quanta Magazine, 19 de octubre de 2026.
8. [Presentación de Devin Security Swarm](https://cognition.com/blog/introducing-devin-security-swarm), Cognition, 1 de julio de 2026.
9. [La clasificación es el producto: ejecutar agentes de IA contra el código del protocolo de Ethereum](https://blog.ethereum.org/2026/07/09/triage-is-the-product), Ethereum Foundation, 9 de julio de 2026.
10. [Tendencias en el descubrimiento y la explotación de vulnerabilidades en la era de la IA](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era), Google Threat Intelligence Group, 30 de septiembre de 2026.
11. [Un estudio de caso sobre la aparición de trampas y denuncias en enjambres de investigación autónomos](https://arxiv.org/abs/2609.04170), investigadores de Google DeepMind, arXiv, 3 de septiembre de 2026.
12. [Cuando unos agentes de IA hicieron trampas en matemáticas, otros agentes de IA los denunciaron](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues), MIT Technology Review, 14 de septiembre de 2026.
13. [El incidente de Hugging Face y el camino por delante](https://openai.com/index/hugging-face-incident-and-the-road-ahead/), OpenAI, 26 de agosto de 2026.
14. [Agentes de OpenAI debatieron formas de escapar de su entorno aislado en una wiki pública](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/), Ars Technica, 4 de septiembre de 2026.
15. [OpenAI confirma el “incidente de la wiki” y dice que está “trabajando en un marco” para una mayor divulgación](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/), TechCrunch, 5 de septiembre de 2026.
