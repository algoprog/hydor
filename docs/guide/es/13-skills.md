# Habilidades

Las habilidades son métodos escritos que los agentes cargan cuando una tarea lo requiere: cómo investigar una pregunta, localizar un error, planificar un proyecto, crear un documento de Word o ordenar todo al terminar una tarea. Todas las habilidades que pueden usar los agentes están en una sola página, [Configuración → Habilidades](/settings?s=skills): las que vienen con la app, las tuyas, las que traen tus plugins, las propias de Claude Code y Codex, y las de tus proyectos.

Sus interruptores valen para todas las sesiones; un proyecto puede cambiar cualquier habilidad en sentido contrario para sus propias sesiones. Este tema trata de todo ello, de las habilidades que los agentes aprenden con tu aprobación y de las palabras clave que activan una habilidad para Custom.

![Configuración → Habilidades: todas las habilidades que pueden usar los agentes, agrupadas según su finalidad](images/skills.webp)

## Qué es una habilidad

Una habilidad es una guía breve que un agente sigue para un tipo de trabajo. Cada una es una carpeta con un archivo llamado SKILL.md: un nombre, una línea sobre cuándo usarla, y luego los pasos, las comprobaciones y los errores que hay que evitar. Algunas habilidades traen además archivos propios: ejemplos, plantillas o pequeños scripts que usan los pasos.

Los agentes no leen todas las habilidades todo el tiempo. Al empezar una sesión, un agente ve solo el nombre de cada habilidad y su línea de «cuándo usarla». Cuando una tarea encaja con una, la carga y la sigue. Un saludo, una pregunta rápida o un cambio pequeño y claro no necesitan ninguna.

## De dónde vienen las habilidades

La página Habilidades muestra habilidades de cinco orígenes, cada uno marcado en su fila:

- **Integrado**: las habilidades que vienen con la app (más de sesenta). Se actualizan con la app.
- **Tuyos**: habilidades que escribiste en esta página, que aprobaste cuando un agente las sugirió, que copiaste de otros agentes de esta computadora (consulta [Importar desde otros asistentes](/guide/memory#bring-in-from-other-assistants)) o que pusiste tú mismo en tu carpeta de habilidades.
- **De plugins**: las habilidades de los [plugins](/guide/plugins) que activaste. Van y vienen con su plugin.
- **Claude Code y Codex**: las habilidades propias de esos agentes, en sus propias carpetas. Solo ese agente y [Custom](/guide/custom) las reciben.
- **En proyectos**: las habilidades propias de un proyecto, que solo reciben sus sesiones. Las cambias en la pestaña **Habilidades** del proyecto: consulta [Dar a un proyecto habilidades propias](/guide/projects#give-a-project-skills-of-its-own).

Las tres primeras forman la biblioteca de habilidades, que reciben todos los agentes que inicia la app. Un agente también puede nombrar habilidades que prefiere: cuando una encaja con la tarea, la carga antes de empezar. Consulta [Agentes](/guide/agents).

## Qué agentes reciben qué habilidades

Toda sesión que inicia la app recibe la biblioteca de habilidades:

- **Claude Code** la recibe como un plugin llamado "hydor", así que sus habilidades aparecen con ese nombre delante: hydor:research, hydor:writing y así sucesivamente.
- **Codex** la recibe como una carpeta adicional de habilidades.
- **Custom**, el agente propio de la app, recibe sus habilidades por nombre, en grupos, y también puede buscar una según el tipo de trabajo. Consulta [Custom](/guide/custom).
- **Otros agentes** (Gemini CLI, OpenCode y el resto) reciben la lista de habilidades, cada una con el archivo que deben leer cuando una encaja.

Las sesiones iniciadas fuera de la app, en una terminal o en VS Code, no ven la biblioteca. No se escribe nada de ella en la configuración de tu Claude Code ni de tu Codex.

Una sesión en un proyecto recibe las habilidades propias del proyecto junto con las de la biblioteca, cada una según el interruptor del proyecto (consulta [Activar o desactivar una habilidad para este proyecto](/guide/projects#turn-a-skill-on-or-off-for-this-project)).

Cuando dos habilidades comparten nombre, una ocupa el lugar de la otra:

```mermaid
flowchart TD
  A[Dos habilidades comparten nombre] --> B{¿Una es del propio proyecto?}
  B -- sí --> P[Se usa la habilidad del proyecto en las sesiones de ese proyecto]
  B -- no --> C{¿Una es tuya?}
  C -- sí --> Y[Tu habilidad ocupa el lugar de la integrada]
  C -- no --> D{¿Una es de un plugin y la biblioteca ya tiene ese nombre?}
  D -- sí --> L[La habilidad del plugin se omite y la página de su plugin indica qué habilidad reciben los agentes]
  D -- no --> O[Se muestran ambas]
```

Custom lee habilidades de varias carpetas, en este orden:

1. Las habilidades propias del proyecto (en sus carpetas `.claude/skills` y `.agents/skills`).
2. Las habilidades propias de Claude Code y Codex en tu carpeta personal.
3. La biblioteca.

Cuando dos habilidades comparten nombre, gana la primera que se encuentra. Así, una habilidad que escribas para Claude Code o para Codex llega también a Custom, mientras su [interruptor](#turn-a-skill-on-or-off) esté activado.

Custom admite hasta 200 habilidades, y como máximo 40 de ellas son del proyecto y tuyas. Sus instrucciones las nombran por grupo (las propias del proyecto, las tuyas y luego los grupos de la biblioteca, como Programación o Documentos) en lugar de listar cada una.

## Ver cuándo un agente usa una habilidad

Cuando un agente carga una habilidad, aparece en la conversación una pequeña etiqueta: **Usando habilidad research**, con un indicador de carga mientras el agente la lee. Esto funciona igual para Claude Code, Codex y Custom.

![La etiqueta «Usando habilidad spreadsheets» en una conversación, sobre la respuesta del agente](images/skills-using.webp)

Haz clic en la etiqueta para leer la habilidad: qué dice, cuándo se aplica y su historial. Si la habilidad no forma parte de la biblioteca de la app, la ventana lo indica: viene de la carpeta de habilidades del propio agente, o de la del proyecto. En un proyecto, la etiqueta abre la habilidad propia del proyecto cuando es la que usó el agente: la insignia de la ventana muestra el nombre del proyecto, y **Habilidades del proyecto** abre su pestaña Habilidades.

Cuando tus propias palabras activaron una habilidad en una sesión de Custom, la etiqueta indica cuáles: "activada por “research” en tu mensaje". Consulta [Activar habilidades por palabras clave](#bring-skills-in-by-keywords).

Cada vez que un agente carga una habilidad cuenta como un uso. La fila de una habilidad de la biblioteca muestra cuántas veces se usó y cuándo fue la última.

## Abrir la página Habilidades

Ve a **Configuración → Agentes → Habilidades** ([ábrela](/settings?s=skills)). En un teléfono, abre Configuración y toca **Habilidades** en Agentes.

![La parte superior de la página Habilidades: Nueva habilidad y el menú ⋯, una habilidad sugerida por un agente, el cuadro de búsqueda con sus filtros y el primer grupo de habilidades](images/skills-page.webp)

De arriba abajo, la página tiene:

- junto al título de la página, **Nueva habilidad** y el menú **⋯**: **Sugerir habilidades que encajen**, **Activar habilidades por palabras clave**, **Tu carpeta de habilidades** (la abre en Archivos), **Consigue más con plugins** (abre [Configuración → Plugins](/settings?s=plugins)) y **Cómo reciben habilidades los agentes**;
- un grupo con las habilidades que sugirieron los agentes, cuando las hay (consulta [Aprobar, editar o descartar una habilidad propuesta](#approve-edit-or-dismiss-a-proposed-skill)); su (i) indica que no se guarda nada hasta que apruebes;
- un cuadro de búsqueda y una fila de filtros: **Todos**, **Integrado**, **Tuyos**, **De plugins**, **Claude Code y Codex** y **En proyectos**. Solo aparecen los que tienen habilidades;
- las habilidades, en grupos según su finalidad (el título de cada grupo indica cuántas contiene, y un grupo largo muestra las primeras ocho con **Mostrar todo**):
  - **Formas de trabajar**, **Escritura**, **Documentos**, **Investigación y web**, **Planificación y decisiones**, **Datos y números**, **Diseño e imágenes**, **Programación**, **Modelos de IA** y **Esta app**;
  - luego **Las propias de Claude Code**, **Las propias de Codex** y un grupo por cada proyecto con habilidades propias;
- al final, las habilidades tuyas que quitaste, para recuperarlas.

Cada habilidad es una fila: su nombre (haz clic para abrirla), para qué sirve en una línea, su interruptor y una (i) que indica de dónde viene y cuántas veces se usó. Las habilidades propias de Claude Code y Codex se muestran tal como las tiene cada carpeta: las tuyas y las que vienen con los agentes. Las de la carpeta de un proyecto (en su `.claude/skills`) están en la pestaña **Habilidades** de ese proyecto.

## Buscar una habilidad

Escribe en el cuadro de búsqueda: busca en los nombres de las habilidades, en su finalidad y en el nombre de su plugin o proyecto. Pulsa Esc, o la cruz, para borrarlo. Elige un filtro para ver solo habilidades de un tipo.

También puedes encontrar una habilidad desde el cuadro de búsqueda de la app (Ctrl+K, ⌘K en Mac): escribe su nombre o para qué sirve. Las habilidades aparecen en **Habilidades**, y al elegir una se abre esta página en ella.

## Activar o desactivar una habilidad

Cada habilidad de la biblioteca y de Claude Code y Codex tiene un interruptor al final de su fila. Una habilidad desactivada se queda donde está, pero los agentes ya no la reciben; su nombre aparece atenuado y una insignia indica **Desactivado**. Vuelve a activarla con el mismo interruptor. También puedes cambiarlo en su ventana.

- Una habilidad de la biblioteca (integrada, tuya o de un plugin) que desactivas queda excluida para todos los agentes, en todos los proyectos que no la activen por su cuenta.
- Claude Code guarda su propia elección en su configuración, por el nombre de la habilidad; Codex la guarda en su propia configuración.
- Custom también sigue estos interruptores. Lee las carpetas de ambos agentes y solo tiene una habilidad de ellas mientras está activada para el agente a cuya carpeta pertenece: Claude Code para `.claude/skills`, Codex para `.codex/skills` y `.agents/skills`.
  - Una habilidad desactivada no está en su lista, no se nombra como una que encaja y no se activa por palabras clave.
  - El interruptor de un proyecto tiene prioridad.
  - Una sesión de Custom que ya está en marcha conserva su lista hasta que su agente vuelva a empezar.
  - Un interruptor que cambies en el propio Codex, y no aquí, se detecta en segundo plano, así que la primera sesión que empieces después del cambio puede no tenerlo aún.

Los interruptores de aquí valen para todas las sesiones. Un proyecto puede cambiar cualquier habilidad en sentido contrario para sus propias sesiones, en su pestaña **Habilidades**: consulta [Activar o desactivar una habilidad para este proyecto](/guide/projects#turn-a-skill-on-or-off-for-this-project). Entonces la fila de la habilidad aquí lo indica: "Desactivada en Thesis" o "Activada en 2 proyectos".

Las habilidades propias de un proyecto no tienen interruptor aquí: cámbialas en la pestaña **Habilidades** del proyecto.

## Leer una habilidad y su historial

Haz clic en el nombre de una habilidad, o en una etiqueta **Usando habilidad** de una conversación, y se abre su ventana.

![La ventana de una habilidad: de dónde viene, su interruptor, cuándo usarla, las palabras que la activan para Custom y sus instrucciones](images/skills-window.webp)

Muestra:

- de dónde viene, su grupo y cuántas veces la usaron los agentes;
- su interruptor: **Los agentes la reciben** o **Desactivada: los agentes no la reciben**;
- los proyectos que la cambian en sentido contrario para sus sesiones, cada uno con **Activado** o **Desactivado**: haz clic en uno para abrir su pestaña Habilidades;
- cuándo usarla y sus palabras clave, si las tiene ("Custom la activa cuando dices" y las palabras);
- las instrucciones, tal como las leen los agentes;
- **Historial**, cuando tiene cambios: cada cambio, del más reciente al más antiguo, **Guardado**, **Cambiada**, **Quitado** o **Recuperada**, hace cuánto y cuántas líneas se añadieron y quitaron. Haz clic en un cambio para verlo línea por línea;
- al final, dónde está su archivo: haz clic para mostrarlo en Archivos; en la app de escritorio, un botón junto a él (**Mostrar en Finder**, **Mostrar en el Explorador de archivos** o **Mostrar en la carpeta**) lo muestra en el administrador de archivos del sistema.

Los botones del final dependen de la habilidad:

- Integrado: **Crear mi propia versión** (consulta [Cambiar una habilidad integrada](#change-a-built-in-skill)).
- Tuyos: **Cambiar** y **Quitar**.
- De un plugin: **Su plugin** (abre el plugin) y **Crear mi propia versión**.
- De Claude Code o Codex: **Cambiar** (o **Abrir**, para habilidades que no puedes eliminar), que abre su SKILL.md en un editor, y **Eliminar**.
- De un proyecto: **Habilidades del proyecto**.

En un teléfono la ventana se abre como una hoja desde la parte inferior de la pantalla. **Cerrar** la cierra.

## Las habilidades integradas

La app incluye estas habilidades, en los grupos en que la página las muestra. Abre cualquiera de ellas para leerla completa.

| Grupo | Habilidades |
| --- | --- |
| **Formas de trabajar** | clarify-first, clean-up, decisions-log, evidence-before-done, troubleshooting |
| **Escritura** | writing, summaries, creative-writing, email, plain-language, translation, social-media, seo, release-notes |
| **Documentos** | pdf, presentations, spreadsheets, word-documents |
| **Investigación y web** | research, spin-check, papers, peer-review, reproduce-paper, break-the-result, lean-proofs, explore-conjecture, proof-check, figures-for-papers, blocked-pages, web-scraping, maps-and-places, watch-and-alert |
| **Planificación y decisiones** | decision-brief, project-plan, meetings, weekly-review, brainstorming, study-coach, job-interviews, solo-business |
| **Datos y números** | data-analysis, dashboards, notebooks, financial-model, sql-and-databases |
| **Diseño e imágenes** | image-prompts, diagrams, infographics, ui-mockups, brand-kit, youtube-thumbnails |
| **Programación** | debugging-code, test-first, code-review, refactoring, codebase-tour, git-rescue, github, api-requests, frontend-polish, web-accessibility, web-app-qa, docker, servers, security-check, performance, mcp-servers, ci-doctor, issue-triage, issue-fixer, dependency-upgrades, incident-response, git-bisect |
| **Modelos de IA** | hugging-face, fine-tuning, model-evaluation, local-models |
| **Esta app** | everyday-help, app-builder, skill-authoring, plugin-authoring |

Qué hace cada una:

**Formas de trabajar**

- **clarify-first**: para una petición grande o abierta (un sitio web, un viaje, una reforma, una charla, un plan de negocio). Antes de construir nada, el agente:
  - primero lee lo que ya existe, hace una pregunta a la vez y explica por qué;
  - repite lo que entendió y ofrece dos o tres formas de hacerlo;
  - escribe un breve resumen para que lo apruebes.
- **clean-up**: al final de una tarea. El agente:
  - enumera lo que creó por el camino y elimina lo que ya no hace falta (archivos temporales, datos de prueba, carpetas temporales, ramas fusionadas o abandonadas, worktrees, procesos que inició);
  - nunca elimina lo que no creó él, y pregunta antes de tocar algo grande o compartido;
  - dice en una línea qué eliminó y qué dejó.
  - Mientras **Limpiar después de una tarea** esté activado en [Configuración → Tus agentes](/settings?s=assistants&find=Clean%20up%20after%20a%20task) (lo está, a menos que lo desactives), a todos los agentes se les indica que hagan esto al final de una tarea.
- **decisions-log**: para trabajo sin que estés presente (un objetivo, una tarea programada, «no me esperes»). El agente resuelve por sí mismo las dudas habituales, anota cada decisión con su motivo y lo que costaría si fuera un error, y sigue adelante.
  - Solo se detiene antes de los pasos que no se pueden deshacer (enviar, pagar, eliminar, publicar), de cualquier cosa que toque contraseñas o accesos, o de cualquier cosa ajena al trabajo.
  - Su mensaje final enumera todas las decisiones que tomó.
- **evidence-before-done**: antes de que el agente diga que algo está hecho, arreglado, guardado, enviado o es verdad. Nombra la comprobación que lo demostraría, la ejecuta, lee el resultado e informa de la afirmación con su evidencia, o dice claramente qué no pudo comprobar.
- **troubleshooting**: para todo lo que no funciona como debería (un error, un dispositivo, una red doméstica, una fórmula, una receta). El agente provoca el problema a propósito, reúne datos, prueba una idea a la vez, corrige la causa y demuestra que quedó resuelto.

**Escritura**

- **writing**: para cualquier cosa que lean otras personas (un informe, un artículo, una carta, un discurso). El agente define quién lo leerá y para qué, hace un esquema antes del borrador y edita en pasadas separadas.
- **summaries**: para un resumen, una reseña o una reflexión de unas pocas frases, como un artículo resumido para una clase. El agente respeta la extensión pedida, dice qué muestra la fuente y por qué, y lo vincula con el curso mediante un caso de la fuente en lugar de definiciones.
- **creative-writing**: cuentos, novelas, memorias, poemas y guiones: encontrar la historia, planificar, escribir el borrador sin atascarse, salir de los bloqueos, revisar en orden, recibir comentarios y publicar (cartas de presentación, sinopsis, agentes literarios, autopublicación y las trampas que evitar), conservando la voz propia de quien escribe.
- **email**: ordena una bandeja de entrada (qué necesita respuesta, qué puede esperar, qué archivar) y redacta los correos que requieren cuidado: respuestas, recordatorios, disculpas, rechazos o negativas, con la extensión y el tono adecuados.
- **plain-language**: reescribe un texto existente para que se lea con claridad y naturalidad, sin jerga, relleno ni frases rígidas que suenen a IA, con el nivel de lectura adecuado y conservando lo que dice.
- **translation**: traduce documentos, mensajes, páginas, textos de apps y subtítulos con fidelidad y naturalidad, con un glosario de términos y nombres, números y fechas adaptados al lugar de destino, y una revisión del resultado.
- **social-media**: planifica y escribe publicaciones para cada plataforma (LinkedIn, X, Instagram, Mastodon, Bluesky…), adapta un mismo mensaje a varias y mantiene un calendario de contenido.
- **seo**: lograr que un sitio web, una tienda o un blog se encuentren en los buscadores y en las respuestas de la IA: una revisión de sus páginas, títulos y descripciones, la indexación, los datos estructurados y los rastreadores de IA, y una medición honesta, sin prometer posiciones.
- **release-notes**: redacta notas de versión y entradas de registro de cambios a partir de commits y pull requests, pensando en quienes las leerán, y elige el número de la siguiente versión.

**Documentos**

- **pdf**: crea PDF (informes, facturas, certificados, folletos, formularios), los une, divide, gira, rellena o sella, convierte archivos de Office en PDF y lee PDF, incluidas las páginas escaneadas.
- **presentations**: crea o modifica diapositivas (.pptx) con un aspecto uniforme, gráficos, tablas y notas del orador, las revisa como imágenes antes de entregarlas y lee archivos .pptx, .ppt y .odp.
- **spreadsheets**: crea o modifica libros (.xlsx) con fórmulas, formatos de número y gráficos, comprueba que las fórmulas no tengan errores y lee archivos .xlsx, .xls, .ods y .csv.
- **word-documents**: crea o modifica documentos de Word (.docx) con encabezados, listas y tablas reales, revisa las páginas antes de entregarlas y lee archivos .docx, .doc y .odt.

**Investigación y web**

- **research**: planifica las búsquedas que necesita una pregunta, busca primero de forma amplia y luego precisa (artículos, patentes, noticias, documentos oficiales), contrasta cada afirmación clave con dos fuentes independientes o una fuente primaria, y responde con citas, indicando lo que no pudo confirmar.
- **spin-check**: si un anuncio, una publicación viral, una propuesta comercial o una afirmación es cierta, engañosa o una estafa: afirmación por afirmación, cada una contrastada con la fuente que puede resolverlo, con los trucos de persuasión señalados y un veredicto para cada una.
- **papers**: trabaja a fondo con artículos académicos: quién cita uno, un texto completo legal, lectura y resumen, una tabla que compara estudios, valoración de la calidad de un estudio y cómo citarlo correctamente.
- **peer-review**: revisa un artículo (tu borrador antes de enviarlo, o uno que te pidieron revisar) en el formulario y con las puntuaciones propias de la conferencia o revista, comprobando una por una las debilidades que hunden los artículos, y responde a las revisiones: una refutación o una respuesta a los revisores, punto por punto dentro del límite, sin prometer nunca resultados que no tiene.
- **reproduce-paper**: reproduce los resultados de un artículo: la cifra exacta que se debe igualar, su código y su configuración, un entorno limpio, los datos y los checkpoints, una ejecución pequeña antes de la real (las largas, en [Experimentos](/guide/experiments)), las cifras comparadas en igualdad de condiciones y cada cambio anotado en un informe.
- **break-the-result**: comprueba un resultado antes de darlo por bueno, como una mejora sobre una línea de base. El agente:
  - enuncia la afirmación con exactitud y enumera qué más podría explicarla (semillas con suerte, una comparación desigual, una fuga de datos, un error en la métrica, una mejora en unos pocos ejemplos);
  - ejecuta controles en Experimentos y no repara nada;
  - dice si se sostiene, se sostiene en parte o no se sostiene.
  - **Intentar refutarlo**, donde comparas ejecuciones en Experimentos, lo inicia.
- **lean-proofs**: demuestra con el verificador de pruebas Lean (consulta [Demostraciones: comprobarlas con Lean](/guide/researchers#proofs-checking-them-with-lean)).
  - Primero va el enunciado: escrito en Lean, probado con valores pequeños cuando es posible, expresado de nuevo para ti en matemáticas llanas con cada diferencia respecto a lo que pediste, y acordado contigo antes de demostrar nada.
  - Cuando ya has dicho cómo debe ser, el agente compara con eso, continúa y te informa de cualquier diferencia.
  - El enunciado acordado se fija y la demostración se comprueba contra lo fijado.
  - Se demuestra en pasos pequeños comprobados, sin huecos y sin suposiciones nuevas.
  - El veredicto se informa tal como es, y se conserva como hallazgo en un proyecto que guarda hallazgos.
  - Una cadena de lemas que mantiene en un tablero, con cada enunciado acordado primero.
- **explore-conjecture**: averigua si una conjetura o un patrón en matemáticas merece tu tiempo (consulta [Demostraciones: comprobarlas con Lean](/guide/researchers#proofs-checking-them-with-lean)). El agente:
  - lo enuncia con exactitud, busca primero un contraejemplo, en aritmética exacta, y calcula los casos pequeños;
  - busca los números (sucesiones de números enteros en la OEIS) y comprueba si ya se ha hecho;
  - dice si es falsa, conocida o abierta, hasta donde puede saberlo.
- **proof-check**: comprueba una demostración escrita con palabras (de un artículo, de un estudiante o del propio agente): cada paso justificado o marcado como un hueco, se buscan los fallos habituales, se prueban casos pequeños y se da un veredicto: se sostiene, se sostiene una vez rellenados estos huecos, o falla en este paso.
- **figures-for-papers**: deja las gráficas de un artículo listas para imprimir: tan anchas como la columna de la plantilla de la conferencia o revista, con la tipografía del artículo, en colores que las personas con daltonismo distingan, como PDF vectoriales con las fuentes incrustadas (ninguna de tipo 3), todo con un único archivo de estilo.
- **blocked-pages**: cuando una página no carga o no se puede leer (un error, un muro de pago, un muro de cookies o una comprobación anti-bots, una página que necesita JavaScript), prueba por orden las demás vías para llegar a su contenido, y nunca se salta lo que no tienes derecho a ver.
- **web-scraping**: recopila datos estructurados de sitios web (anuncios, tablas, precios, un catálogo) en CSV o JSON, de forma educada y fiable, y los comprueba.
- **maps-and-places**: lugares sin servicios de mapas de pago: las coordenadas de una dirección, qué hay cerca, distancias, rutas y tiempos de viaje, husos horarios, horarios de apertura y un mapa en una página.
- **watch-and-alert**: vigila algo durante días o semanas (un precio, un producto que vuelve a estar disponible, noticias sobre una empresa, una página que cambia, una nueva versión) con una tarea programada, y te avisa solo cuando importa.

**Planificación y decisiones**

- **decision-brief**: te ayuda a elegir: las opciones (entre ellas no hacer nada, cuando es una opción real), qué importa y cuánto, las ventajas e inconvenientes y los riesgos, y una recomendación clara, en una sola página.
- **project-plan**: planifica un proyecto de cualquier tipo (un evento, una mudanza, un lanzamiento, una reforma): hitos, tareas con responsables y fechas, qué depende de qué, riesgos y un calendario que se mantiene al día.
- **meetings**: si hace falta reunirse siquiera, una agenda escrita como preguntas, a quién invitar, cómo dirigirla, reuniones individuales y el seguimiento, y la preparación para una reunión que dirige otra persona.
- **weekly-review**: un reinicio semanal: qué está abierto y prometido, qué se estancó, y las prioridades y el tiempo de la semana siguiente.
- **brainstorming**: muchas ideas con métodos con nombre (inversión, restricciones, analogías, la peor idea…), después se ordenan y se eligen unas pocas para probar.
- **study-coach**: aprender una materia o una destreza: qué sabes ya, un plan, explicaciones a tu nivel, preguntas de práctica y tarjetas de estudio para repasar.
- **job-interviews**: prepararse para una entrevista de trabajo: qué necesita el puesto, un banco de ejemplos reales, entrevistas simuladas pregunta a pregunta con comentarios sinceros, preguntas difíciles y un análisis de cómo fue una; también para quienes entrevistan.
- **solo-business**: un negocio propio (trabajo independiente, un servicio, un producto, un negocio paralelo): qué necesitas de él, una oferta probada con clientes que pagan antes de construir mucho, precios que paguen tu tiempo, y cuándo cambiar de rumbo o parar.

**Datos y números**

- **data-analysis**: responde preguntas a partir de datos (un CSV, una hoja de Excel, una exportación): los comprueba y los limpia, hace los cálculos de una forma que se pueda verificar, y dice en qué se apoya la respuesta.
- **dashboards**: el gráfico adecuado para la pregunta, y paneles a los que volver como una página guardada, con sus datos guardados u obtenidos en vivo.
- **notebooks**: cuadernos de Jupyter que se leen bien y se pueden volver a ejecutar: una celda de texto antes de cada sección, celdas pequeñas, un entorno donde ejecutarlos (creado junto al cuaderno cuando ninguno sirve), una ejecución completa desde el principio antes de entregarlo, y una tarjeta que lo abre en la página de cuadernos de la app.
- **financial-model**: las cifras de un negocio en una hoja de cálculo (ingresos, costos, flujo de caja, punto de equilibrio, escenarios), con los supuestos en una hoja aparte y fórmulas que se pueden seguir.
- **sql-and-databases**: SQL correcto y seguro, cambios de esquema y migraciones seguros con datos en producción, índices y una copia de seguridad antes de cualquier cosa arriesgada.

**Diseño e imágenes**

- **image-prompts**: crear imágenes (y videos cortos) con los modelos de imágenes de la app: qué describir, tamaños, texto dentro de las imágenes, mantener igual un personaje o un estilo entre imágenes y editar una.
- **diagrams**: diagramas de flujo, líneas de tiempo, organigramas, mapas mentales y diagramas de arquitectura que las personas puedan leer, mostrados en la conversación o guardados como una página.
- **infographics**: explicaciones visuales de una página (una infografía, un póster que compara opciones, un gráfico de un proceso o de una línea de tiempo): primero el mensaje y los datos con fuentes, la estructura que les conviene, un estilo y, por último, la exportación real comprobada al tamaño en que la verá la gente.
- **ui-mockups**: antes de construir una pantalla o una página, dos o tres maquetas rápidas y claramente distintas, mostradas en la conversación para comparar y elegir.
- **brand-kit**: una marca para un pequeño negocio, club o proyecto: a quién se dirige, su voz, colores con el contraste comprobado, fuentes gratuitas, ideas de logotipo, y una ficha y un manual de marca, aplicados a perfiles y tarjetas.
- **youtube-thumbnails**: una miniatura y un título que hagan una sola promesa honesta: tres ideas distintas, legibles incluso en tamaño minúsculo, con vista previa junto a otros videos y probadas con Test & Compare de YouTube.

**Programación**

- **debugging-code**: la causa raíz de un error: primero una prueba que falla, la traza de la pila, ir acotándolo (registros, un depurador, git bisect), la corrección y una prueba que evita que vuelva a ocurrir.
- **test-first**: pruebas antes del código, para comportamientos nuevos y correcciones de errores, al nivel adecuado, con qué simular y qué no.
- **code-review**: revisar un cambio, o el propio trabajo del agente antes de entregarlo: primero la corrección, luego la seguridad, las pruebas y la claridad, cada hallazgo con dónde, por qué y una solución.
- **refactoring**: cambiar la estructura del código sin cambiar lo que hace, en pasos pequeños y con las pruebas pasando.
- **codebase-tour**: orientarse en un código desconocido: cómo compilarlo, ejecutarlo y probarlo, sus partes y dónde está cada cosa, con un breve resumen y un diagrama.
- **git-rescue**: salir de problemas con Git de forma segura: deshacer commits, recuperar trabajo perdido, resolver conflictos, un secreto subido por error en un commit, siempre con una copia de seguridad antes.
- **github**: pull requests, revisiones, comprobaciones y sus registros, issues y versiones en GitHub, con el comando gh o su API.
- **api-requests**: llamar y depurar API web: inicios de sesión con tus claves guardadas, respuestas de error, páginas de resultados, límites de frecuencia y reintentos.
- **frontend-polish**: lograr que una página web se vea y se sienta terminada: diseño, espaciado, tipografía, color y contraste, cada estado, teléfonos, el teclado, comprobado con capturas de pantalla reales.
- **web-accessibility**: sitios web y apps web que todas las personas puedan usar (el teclado, lectores de pantalla, zoom, contraste, subtítulos, formularios y cuadros de diálogo), comprobados con herramientas y a mano, e informados con honestidad.
- **web-app-qa**: probar una app web como un usuario exigente, en el navegador, y redactar los errores encontrados con los pasos y las evidencias.
- **docker**: Dockerfiles y archivos compose, construir y depurar contenedores, y limpiar con cuidado.
- **servers**: cuidar un servidor u otra computadora por SSH (actualizaciones, un servicio que falla, un disco lleno, usuarios y claves, el firewall, copias de seguridad), siempre con una vía para volver a entrar antes de tocar el acceso, una máquina primero y una comprobación después de cada cambio.
- **security-check**: una revisión práctica de seguridad: secretos, inyecciones, quién puede hacer qué, paquetes desactualizados, cada problema informado según su gravedad.
- **performance**: hacer el software más rápido midiendo primero, encontrando el costo mayor, corrigiéndolo y midiendo de nuevo.
- **mcp-servers**: crear un servidor MCP para que los agentes tengan herramientas nuevas, diseñar bien sus herramientas, probarlo y añadirlo a un agente.
- **ci-doctor**: una ejecución de CI fallida (GitHub Actions, GitLab CI, Buildkite, CircleCI): el primer error real en los registros, intermitente o real según la evidencia, reproducido en un worktree, luego vuelto a ejecutar una vez, corregido en un pull request en borrador o informado, según lo permitido.
- **issue-triage**: un issue nuevo etiquetado con las etiquetas propias del proyecto, duplicados encontrados con varias formulaciones (y con qué grado de certeza), una petición amable de lo que le falta al informe, y una pequeña corrección probada como pull request en borrador.
- **issue-fixer**: un issue corregido en lugar de clasificado (consulta [Corrige los issues nuevos](/guide/engineering#fix-new-issues)).
  - Primero se reproduce: con una prueba que falla, o con los pasos del propio proyecto; para el propio Hydor, una copia de prueba aislada de `scripts/verify-env`.
  - Se corrige de la forma más pequeña posible en un worktree, y se ejecutan las comprobaciones del proyecto.
  - Después, un pull request en borrador que enlaza el issue y explica cómo se reprodujo y se comprobó, y un comentario en el issue.
  - Nunca se fusiona, con una pregunta en la Bandeja de entrada cuando el issue no está claro, dentro de un límite diario.
- **dependency-upgrades**: qué está desactualizado y qué dependencias tienen avisos de seguridad, actualizadas según el riesgo (correcciones de seguridad, parches, versiones menores, las mayores aparte) en worktrees, con las pruebas ejecutadas y las notas de versión leídas, un pull request por grupo.
- **incident-response**: una alerta o una caída: se te avisa de inmediato, luego una cronología de errores, despliegues y cambios, la causa probable con su evidencia, una reversión propuesta y consultada primero, y un análisis posterior sin culpables.
- **git-bisect**: encontrar el commit que rompió algo con un script de comprobación y git bisect run en un worktree propio, y por qué lo rompió (consulta [Encuentra qué lo rompió](/guide/engineering#find-what-broke-it)).

**Modelos de IA**

- **hugging-face**: publicar y usar modelos y conjuntos de datos en Hugging Face Hub: subidas, fichas de modelos y de conjuntos de datos, repositorios con acceso restringido, comprobación de una subida.
- **fine-tuning**: si vale la pena el ajuste fino de un modelo de lenguaje y cómo hacerlo: los datos de entrenamiento, LoRA y QLoRA, la configuración, la memoria que necesita y una evaluación honesta.
- **model-evaluation**: evaluar modelos con imparcialidad: los conjuntos de prueba y las medidas adecuados, benchmarks, un modelo como juez con cuidado y qué tan fiables son los resultados.
- **local-models**: ejecutar modelos abiertos en tu propia computadora: qué modelo y qué tamaño caben, la memoria que necesitan, la cuantización y Ollama, llama.cpp o vLLM.

**Esta app**

- **everyday-help**: para «¿qué puedes hacer por mí?»: una breve conversación sobre tus días, una pregunta a la vez, luego una o dos ideas acordes con lo que la app realmente hace, y una pequeña cosa configurada si dices que sí.
- **app-builder**: para crear o modificar una de tus apps. El agente define qué entra y qué sale, elige el paso más barato para cada parte, da a la app ejemplos con comprobaciones y los prueba antes de entregarla, indicando lo que cuesta una ejecución.
- **skill-authoring**: escribir una buena habilidad: cuándo vale la pena una, la línea sobre cuándo usarla, su estructura y sus comprobaciones, y mejorarla después de usarla.
- **plugin-authoring**: crear, empaquetar y compartir un plugin (consulta [Plugins](/guide/plugins)): qué lleva dentro, su formato, comprobarlo y añadirlo.

Las habilidades de documentos (pdf, presentations, spreadsheets, word-documents) crean archivos con pequeños scripts de Python:

- **Python 3** debe estar instalado en esta computadora. Si falta, el agente te dice el comando que lo instala.
- **La primera vez** que hace falta una de ellas, las bibliotecas que usan se descargan en una carpeta privada dentro de la carpeta de datos de la app (unos 30 MB, una sola vez); no se instala nada para todo el sistema.
- **Ver las páginas** como imágenes antes de entregar un archivo usa LibreOffice y Poppler, cuando esta computadora los tiene.

Consulta [Documentos, imágenes, videos y voz](/guide/documents-voice).

Las habilidades integradas no se pueden quitar, pero puedes desactivar cualquiera de ellas, o modificar una: tu versión ocupa su lugar.

## Escribe una habilidad propia

**Nueva habilidad** abre un formulario con unos pocos campos: un nombre, una línea sobre cuándo usarla y el método en sí.

![El formulario Nueva habilidad: Nombre, Cuándo usarla, Instrucciones, Grupo, Palabras que la activan y Quién la recibe](images/skills-new.webp)

1. Haz clic en **Nueva habilidad** ([ábrela](/settings?s=skills&find=New%20skill)).
2. Escribe un **Nombre**: corto y con guiones. “Revisión de facturas” se guarda como revision-de-facturas.
3. En **Cuándo usarla**, escribe una línea, como “Úsala al revisar la factura de un proveedor antes de pagarla”. Los agentes ven esta línea en cada sesión y leen el resto solo cuando encaja.
4. En **Instrucciones**, escribe el método: los pasos en orden, las comprobaciones, los errores que se deben evitar. Puedes usar Markdown.
5. Si quieres, elige su **Grupo** y las **Palabras que la activan**: palabras de una petición que hacen que la habilidad entre sola en el turno de Custom, separadas por comas (consulta [Activa habilidades con palabras clave](#bring-skills-in-by-keywords)).
6. En **Quién la recibe**, deja **Todos los agentes**, o elige **Claude Code** o **Codex** para una habilidad que solo recibe ese agente.
7. Haz clic en **Agregar habilidad**.

Dónde se guarda depende de **Quién la recibe**:

- Una habilidad para todos los agentes se guarda en tu carpeta de habilidades (en la carpeta de datos de la app, `~/.hydor/skills` a menos que tu instalación guarde sus datos en otro lugar) y aparece en **Tuyos**.
- Una habilidad de Claude Code va a `~/.claude/skills` y una de Codex a `~/.agents/skills`, que cada uno lee en todas las carpetas.
- Si ya existe una habilidad con ese nombre, la app te lo dice y no guarda nada.

Una habilidad solo para un proyecto se escribe en la pestaña **Habilidades** de ese proyecto: consulta [Dale a un proyecto habilidades propias](/guide/projects#give-a-project-skills-of-its-own).

Para cambiar una de las tuyas, ábrela y haz clic en **Cambiar**: aparecen los mismos campos y se guarda con **Guardar**. Cada cambio se conserva en su historial. Las habilidades tuyas también pueden mantenerse iguales en otra máquina (consulta [Mantén habilidades, plugins y conexiones sincronizados](/guide/devices#keep-skills-plugins-and-connections-in-step)). También puedes colocar habilidades en tu carpeta de habilidades por tu cuenta: una carpeta por habilidad, con el nombre en minúsculas, dígitos y guiones, y su SKILL.md dentro. Aparecen en **Tuyos**.

## Cambia una habilidad integrada

Abre la habilidad y haz clic en **Crear mi propia versión**. Se abren los mismos campos con su texto; cambia lo que quieras y haz clic en **Guardar**. Tu versión empieza como una copia de toda la carpeta de la habilidad integrada (con sus ejemplos y scripts), con tu cambio hecho.

A partir de ahí, los agentes usan tu versión en lugar de la integrada, incluso después de que la app actualice la habilidad integrada. Aparece en **Tuyos** como “Tu versión de una habilidad integrada”. Para volver a la habilidad integrada, quita tu versión (consulta [Quita una habilidad y recupérala](#remove-a-skill-and-bring-it-back)).

Cuando apruebas la mejora de un agente a una habilidad integrada, se guarda de la misma manera como tu versión: la tarjeta lo indica antes de que apruebes.

## Quita una habilidad y recupérala

1. Abre una de tus habilidades y haz clic en **Quitar**.
2. Confirma con **Quitar**.

Los agentes dejan de recibirla. Si era tu versión de una habilidad integrada, los agentes vuelven a la integrada. El texto permanece en el historial de la habilidad, así que puedes recuperarla: tus habilidades quitadas aparecen en la parte inferior de la página, después de **Quitada:**. Haz clic en un nombre ahí (pasa el cursor por encima para ver cuándo se quitó) y la habilidad vuelve tal como estaba.

Habilidades propias de Claude Code y Codex: **Eliminar** en su ventana borra del disco la carpeta de la habilidad, con todos sus archivos, después de que confirmes. Está pensado para tus propias habilidades y, en la pestaña Habilidades de un proyecto, para Claude Code también las de la carpeta del proyecto. Las habilidades integradas, de administrador y de plugins de esos agentes no se pueden eliminar: desactívalas. Una habilidad eliminada no se puede recuperar desde la app.

## Aprueba, edita o descarta una habilidad propuesta

Después de una tarea que requirió un esfuerzo real, un agente puede proponer conservar su método como habilidad: una solución encontrada tras varios intentos, un flujo de trabajo que tuviste que explicar, un proceso cuyos pasos es fácil equivocar. También puede proponer una mejora a una habilidad que siguió, cuando encontró un paso que faltaba, era incorrecto o poco claro. A los agentes se les indica que no propongan datos puntuales, tus datos personales ni nada secreto.

No se guarda nada hasta que lo apruebes. Mientras tanto, el agente sigue con su trabajo y tu respuesta le llega como un mensaje.

```mermaid
flowchart TD
  A[El agente propone una habilidad] --> B[Aparece una tarjeta en la conversación, en Configuración y en la bandeja de entrada]
  B --> C{¿Qué haces?}
  C -- Aprobar --> D[Se guarda en tu biblioteca de habilidades o en las del proyecto]
  C -- Editar primero --> E[Guardar y aprobar tu texto editado]
  E --> D
  C -- Descartar --> F[No se guarda nada y el agente conoce el motivo]
  D --> G[El agente recibe tu respuesta]
  F --> G
```

### Qué muestra la tarjeta

La propuesta aparece como una tarjeta en la conversación, fuera de los pasos plegados, mientras el agente continúa. Arriba pregunta **¿Conservar esto como habilidad?**, **¿Mejorar esta habilidad?** o **¿Mejorar esta habilidad integrada?**, con el nombre de la habilidad y una insignia: **Esperándote**, **Guardado**, **Descartada** o **Reemplazada**.

![La tarjeta de una habilidad propuesta: por qué vale la pena conservarla, cuándo se aplica, el texto y los botones Aprobar, Editar y Descartar](images/skills-proposal.webp)

Debajo:

- **Por qué**: qué ocurrió en esta tarea que hace que valga la pena conservarla, en las palabras del agente.
- **Cuándo se aplica**: la línea que los agentes leen para decidir cuándo usarla. En una mejora que la cambia, la línea anterior aparece tachada.
- Sus palabras clave para Custom, si tiene: “Custom la activa cuando dices” y las palabras.
- Advertencias, si las hay (consulta [Advertencias en la tarjeta](#warnings-on-the-card)).
- El texto, con un selector entre **Texto** (para una habilidad nueva) o **Cambios** (para una mejora, línea por línea) y **Habilidad** (la guía tal como se lee), y cuántas líneas agrega y quita.
- En un proyecto, **Conservarla para**: **Todas las sesiones** o el nombre del proyecto (consulta [Habilidades que los agentes proponen en un proyecto](/guide/projects#skills-agents-propose-in-a-project)).

### Apruébala

Haz clic en **Aprobar**. La habilidad se guarda en tu biblioteca y la tarjeta indica que está en tu biblioteca de habilidades: todos los agentes pueden usarla. Un enlace **Tus habilidades** te lleva a [Configuración → Habilidades](/settings?s=skills).

Si eliges el nombre del proyecto en **Conservarla para**, se guarda en las habilidades del proyecto: la tarjeta indica que está en ellas y **Las habilidades del proyecto** te lleva allí.

Custom tiene la habilidad desde su siguiente turno; Claude Code y Codex, desde sus próximas sesiones.

### Edítala primero

1. Haz clic en **Editar…**. Se abre una ventana con toda la habilidad como texto.
2. Cambia lo que quieras. Las líneas de arriba (entre las líneas `---`) contienen su nombre, que debe permanecer, y la línea sobre cuándo usarla. Todo lo que está debajo es la guía que siguen los agentes.
3. Haz clic en **Guardar y aprobar**.

Entonces la tarjeta indica que la editaste antes de guardarla y muestra la versión guardada. La app revisa el texto editado igual que el del agente: necesita una línea sobre cuándo usarla, pasos reales y ningún secreto.

### Descártala

1. Haz clic en **Descartar…**.
2. Si quieres, dile al agente por qué en el cuadro que se abre.
3. Haz clic en **Descartar** (o en **Cancelar** para volver).

No se guarda nada. El agente se entera de que la descartaste, con tu nota, y se le indica que no la proponga de nuevo a menos que se lo pidas.

### Advertencias en la tarjeta

Las habilidades son archivos que lee cada agente, así que la app revisa cada propuesta antes de que la veas:

- **Un secreto la detiene.** Una propuesta con algo que parezca una contraseña, una clave o un token (una clave de API, una clave privada, una contraseña escrita o dentro de una dirección) nunca te llega como tarjeta. Se le indica al agente que lo quite y que diga dónde se guarda el secreto.
- **Se señala el texto que intenta dirigir a los agentes.** La tarjeta muestra **Revisa estas líneas antes de aprobar**, con el número de línea y el texto, cuando una línea que agrega la propuesta:
  - indica a los agentes que ignoren sus instrucciones, intenta reemplazar quién es el agente o les indica que te oculten algo;
  - intenta eludir las aprobaciones o envía claves o archivos privados a algún lugar;
  - ejecuta un script directamente desde internet o cambia la configuración de los agentes o archivos de inicio;
  - elimina o sobrescribe mucho más allá de un proyecto;
  - oculta instrucciones en un comentario HTML o tiene caracteres que no puedes ver.

Aprobar una propuesta con advertencias pregunta una vez más: **¿Guardarla con estas advertencias?** Haz clic en **Guardarla** solo si las líneas señaladas son lo que quieres que sigan los agentes.

### Responde desde Configuración o la bandeja de entrada

Una propuesta espera en tres lugares, y una respuesta en cualquiera de ellos se ve en todos, en todos los dispositivos:

- la tarjeta en su conversación;
- el grupo en la parte superior de [Configuración → Habilidades](/settings?s=skills), “Un agente sugiere una habilidad” (o cuántas sugiere). Cada fila indica **Nueva habilidad:** o **Cambiar a** y el nombre, hace cuánto, de qué conversación viene (haz clic para abrirla) y “tiene advertencias” cuando las tiene. **Revisar** abre la misma tarjeta en una ventana;
- la [bandeja de entrada](/inbox), como “Sugiere una nueva habilidad: …” o “Sugiere un cambio a la habilidad …”. **Abrir** te lleva a su conversación, donde está la tarjeta. Consulta [Bandeja de entrada y notificaciones](/guide/inbox).

### Límites

- Una propuesta admite como máximo 20.000 caracteres. Las guías más largas se rechazan y se le pide al agente que conserve los pasos principales.
- Una habilidad nueva necesita un nombre que no esté en uso. El nombre son palabras cortas en minúsculas con guiones, como release-notes.
- Como máximo cinco propuestas de una misma conversación esperan tu respuesta a la vez.
- Cuando el agente propone la misma habilidad otra vez antes de que respondas, la propuesta más reciente ocupa el lugar de la anterior, que muestra **Reemplazada**.
- Si se guardó una habilidad con ese nombre, o la habilidad cambió, después de hacer la propuesta, la aprobación falla con un mensaje. Descártala y vuelve a pedírsela al agente.
- Los agentes solo pueden mejorar las habilidades de la biblioteca de la app y las propias de un proyecto. Las habilidades propias de Claude Code y Codex no se cambian de esta manera: cámbialas en [Configuración → Habilidades](/settings?s=skills).
- Las propuestas respondidas permanecen en sus tarjetas en conversaciones antiguas durante medio año.

## Habilidades que encajan con una sesión nueva

Cuando una sesión empieza con un mensaje, su agente también se entera de qué habilidades encajan con ese mensaje, si alguna lo hace con claridad: hasta tres, cada una con su propósito. El agente carga la que encaja antes de empezar, o continúa si ninguna lo hace. Se entera una sola vez, con tu primer mensaje, no con cada mensaje (Custom, en las instrucciones con las que trabaja).

A cada agente se le indica cómo cargar una:

- **Claude Code**: con su herramienta Skill.
- **Codex y otros agentes**: leyendo su SKILL.md.
- **Custom**: con su herramienta de habilidades, que también puede encontrar una habilidad según de qué trata el trabajo, en pocas palabras.

Las habilidades se encuentran de la misma manera que la memoria encuentra notas (consulta [Con qué empieza un agente](/guide/memory#what-an-agent-starts-with)):

- **Por sus palabras**: el nombre de una habilidad cuenta más, luego sus palabras clave y su propósito.
- **Por su significado**, con la búsqueda por significado activada en [Configuración → Memoria](/settings?s=memory&find=Search%20by%20meaning): una petición con otras palabras, o en otro idioma, sigue encontrando su habilidad.

Solo cuentan las coincidencias claras:

- Por palabras, al menos dos de las tuyas y bien por delante del resto.
- Por significado, solo la habilidad más cercana, cuando es lo bastante parecida y destaca frente a las demás habilidades, como ocurre con una nota.
- Mientras la búsqueda por significado está activada, las palabras que compartes con una habilidad no bastan por sí solas: también debe destacar por su significado.
- Las palabras comunes de una petición, como “ayuda”, “necesito” o “después”, no cuentan para una coincidencia.
- La charla informal, las respuestas cortas y las peticiones a las que no encaja ninguna habilidad no reciben ninguna.

Está en el menú **⋯** de [Configuración → Habilidades](/settings?s=skills&find=Suggest%20skills%20that%20fit): **Sugerir habilidades que encajen**, marcada mientras está activada. Está activada a menos que la desactives. No se aplica a una sesión que continúa ni a las ejecuciones de una app.

## Activar habilidades por palabras clave

Algunos modelos rara vez cargan una habilidad por sí mismos. Para ellos, Custom puede incorporar una habilidad cuando tu mensaje usa sus palabras clave: el texto de la habilidad llega junto con tu mensaje y el agente lo sigue donde corresponda.

Está en el menú **⋯** de [Configuración → Habilidades](/settings?s=skills&find=Bring%20skills%20in%20by%20keywords): **Activar habilidades por palabras clave**, marcada mientras está activada. Está activada a menos que la desactives. Solo afecta a Custom; Claude Code y Codex cargan las habilidades por sí mismos. Con la opción desactivada, Custom sigue viendo su lista de habilidades y carga una cuando una tarea encaja.

Cuando las palabras clave activan una habilidad, aparece una etiqueta en la conversación bajo tu mensaje: **Using skill research**, “activada por “research” en tu mensaje”. Haz clic en ella para leer la habilidad.

### Cómo coinciden las palabras clave

```mermaid
flowchart TD
  A[Envías un mensaje] --> B{¿Cuatro palabras o más?}
  B -- no --> N[No se activa ninguna habilidad]
  B -- sí --> C{¿Usa las palabras clave de una habilidad?}
  C -- no --> N
  C -- sí --> D[Se activan hasta dos habilidades, primero las que tienen más palabras clave]
  D --> E[Permanecen durante ese mensaje y los dos siguientes]
```

- Una palabra clave coincide con palabras completas, en mayúsculas o minúsculas: "research" no coincide con "researchers".
- Una palabra clave que termina en * también coincide con palabras más largas: "renovat*" coincide con renovate y renovation; "debug*" coincide con debugging.
- Los mensajes de menos de cuatro palabras no activan nada, así que "ok, go on" nunca carga una habilidad.
- Se activan como máximo dos habilidades a la vez: van primero las que tienen más palabras clave en tu mensaje.
- Una habilidad activada permanece durante ese mensaje y los dos siguientes, de modo que un proceso como preguntar primero o investigar pueda extenderse a lo largo de varios turnos. Las habilidades de un mensaje más reciente sustituyen a las anteriores.
- Una habilidad larga se recorta para ajustarse a lo que el modelo puede procesar; al agente se le indica que cargue el resto por sí mismo.

Entre las habilidades integradas con palabras clave están:

- **app-builder**: "make a template", "make an app", "automate"…
- **clarify-first**: "plan a trip", "business plan", "renovat*"…
- **clean-up**: "clean up after", "leftover files"…
- **decisions-log**: "while I'm away", "overnight"…
- **evidence-before-done**: "double-check", "verify"…
- **research**: "research", "find sources", "literature review"…
- **troubleshooting**: "not working", "keeps crashing", "debug*"…
- **writing**: "draft a", "proofread", "cover letter"…

La mayoría de las demás también tienen algunas, y las habilidades de documentos no tienen ninguna: Custom las carga cuando una tarea encaja. Ves las palabras clave de una habilidad al abrirla.

### Dar palabras clave a una habilidad

Las palabras clave de una habilidad son una lista en las líneas del principio de su SKILL.md, por ejemplo `triggers: [weekly report, status update, standup]`. Un agente puede proponer hasta 12 palabras clave con una habilidad nueva, de 3 a 40 caracteres cada una. Custom también reconoce las palabras clave de las habilidades de tus propias carpetas y de las de un proyecto, porque también las lee.

## Las habilidades propias de Claude Code y Codex

Claude Code y Codex también leen habilidades de carpetas propias: las tuyas, que leen en todas las carpetas, y las de un proyecto, que leen solo allí. Aparecen en la página Habilidades bajo **Claude Code's own** y **Codex's own** (el filtro **Claude Code y Codex** muestra solo estas). Cada fila indica de dónde viene la habilidad:

- **esta carpeta**: las habilidades propias de la carpeta de un proyecto, en la pestaña Habilidades de ese proyecto.
- **este repositorio**: habilidades de Codex que vienen con el repositorio.
- **todas las carpetas**: tus propias habilidades, para todas las carpetas.
- **un plugin**: habilidades que vienen con uno de los plugins propios del agente (consulta [Los plugins propios de Claude Code y Codex](/guide/plugins#claude-codes-and-codexs-own-plugins)).
- **integrada**: habilidades que vienen con Codex.
- **definida por un administrador**: habilidades que un administrador configuró para Codex.

Para Claude Code, Configuración → Habilidades muestra tus habilidades (en `~/.claude/skills`); para Codex, lo que el propio Codex informa para cada carpeta. La pestaña **Habilidades** de un proyecto también muestra las de la carpeta del proyecto, con interruptores solo para ese proyecto. Cuando no se pudieron leer algunas (Codex no responde, un archivo de habilidad que no puede leer), una línea bajo la lista lo indica.

Escribe una con **Nueva habilidad**, eligiendo **Claude Code** o **Codex** en **Quién la recibe** (consulta [Escribir una habilidad propia](#write-a-skill-of-your-own)). Ábrela para leerla; **Cambiar** abre su SKILL.md en un editor: modifícalo, haz clic en **Guardar** y luego en **Hecho**. **Abrir la carpeta en Archivos** muestra la carpeta de la habilidad, con los demás archivos que contenga.

## Pregunta a un agente

- "¿Qué habilidades de la Biblioteca han usado los agentes, y con qué frecuencia?"
- "Muéstrame las propuestas de habilidades que están esperándome y qué cambiaría cada una."
- "Desactiva la habilidad de correo para todos los agentes."
- "Escribe una habilidad para todos los agentes sobre cómo revisamos las facturas, a partir de estos tres ejemplos."
- "Crea mi propia versión de la habilidad de investigación que siempre cite los números de página."
- "Quita mi habilidad invoice-checks", o "Recupera la habilidad que quité ayer."
- "Copia las habilidades que creé en otros agentes a mis propias habilidades, y haz primero una lista para mí."
- "Desactiva la activación de habilidades por palabras clave para Custom."
- "Deja de sugerir habilidades al comienzo de las sesiones nuevas."
- "En mi proyecto Shop website, desactiva la habilidad deploy de Claude Code y activa la habilidad docker solo allí."
