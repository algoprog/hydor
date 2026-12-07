# Primeros pasos

Este tema te muestra Hydor: qué es, qué hay en la pantalla, cómo empezar tu primera sesión, cómo encontrar cualquier cosa con el cuadro de búsqueda y cómo usar la app en un teléfono. Termina con todos los atajos de teclado en una sola tabla.

![La app: la barra de iconos con las herramientas y la barra lateral con tus sesiones a la izquierda, y la página de inicio, donde dices qué quieres que se haga](images/start.webp)

## Qué es Hydor

Hydor ejecuta agentes de IA en tu propia computadora, y tú los usas desde cualquier navegador, en tu escritorio o en tu teléfono. Un agente es un programa que trabaja en una tarea por ti: lee y escribe archivos, ejecuta comandos, busca en la web y te cuenta lo que hizo. Puedes usar Claude Code y Codex con tus propias suscripciones, Custom (el agente propio de la app, que funciona con cualquier modelo, incluidos los modelos abiertos en tu propia computadora) y otros agentes como Gemini CLI u OpenCode. Cada conversación con un agente es una **sesión**. Las sesiones siguen ejecutándose cuando cierras la página, así que puedes empezar una en tu escritorio y responderla desde tu teléfono. Mucha gente lo usa para programar, pero sirve para cualquier cosa: investigación, redacción, documentos, planificación y tareas del día a día.

## Orientarte en la app

La pantalla tiene tres partes: la **barra de iconos**, una franja estrecha de herramientas en el extremo izquierdo; una **columna** a su lado en algunas páginas, la **barra lateral** con tus sesiones en la página de inicio y dentro de una sesión, o la lista propia de Apps, Agentes, Ayuda o Configuración; y la página en la que estás (la página de inicio, una sesión, Configuración…). En una computadora la barra de iconos siempre está ahí. En un teléfono no hay barra de iconos: la barra lateral es un panel que se desliza y también contiene las herramientas (consulta [Usar la app en un teléfono](#use-the-app-on-a-phone)).

En una computadora puedes hacer la columna más ancha o más estrecha, de 180 a 560 píxeles: arrastra su borde derecho, o haz clic en el borde y pulsa las flechas izquierda y derecha. El ancho es el mismo para todas las columnas y se guarda en este navegador.

### La barra de iconos

La barra de iconos es una columna de iconos; apunta a uno, o llega a él con Tab, y una información emergente a su lado muestra su nombre y, si lo tiene, su atajo. El icono de la página en la que estás está iluminado, con una barra del color de acento en el borde de la pantalla a su lado. Desde arriba:

- **Sesiones**: muestra tus sesiones en la barra lateral. Mientras estás en la página de inicio o dentro de una sesión, oculta o muestra la barra lateral (igual que Ctrl+B). Desde cualquier otra página muestra la barra lateral y te lleva de vuelta a la última sesión que tuviste abierta en esta ventana, o a la página de inicio si no había ninguna. Mientras la barra lateral está oculta, un pequeño punto en este icono indica que ocurrió algo en otra máquina (consulta [Cambiar entre máquinas](/guide/devices#switch-between-machines)).

Luego vienen las secciones de la app (la app de escritorio tiene ocho; la app web y un teléfono tienen siete, sin **Navegador**):

- **Navegador**: un navegador propio, solo en la app de escritorio, con pestañas, pestañas privadas, una barra de direcciones inteligente, traducción de páginas, vista de lectura, marcadores, historial, un bloqueador de anuncios y extensiones de Chrome, desde el cual puedes pasarle una página a un agente. Consulta [Tu propio navegador](/guide/web#your-own-browser).
- **Proyectos**: cada proyecto como una tarjeta, con lo que contiene y cuándo trabajó por última vez; un clic en una tarjeta abre los detalles del proyecto. Consulta [Encontrar todos tus proyectos](/guide/projects#find-all-your-projects).
- **Archivos**: los archivos de esta computadora, para explorarlos, abrirlos y editarlos. Consulta [Abrir la página de Archivos](/guide/files-git#open-the-files-page).
- **Agentes**: tus agentes, cada uno con lo que hace, dónde y cuándo trabaja, con qué piensa y a quién le pregunta, y los que vienen con la app. Consulta [Agentes](/guide/agents).
- **Apps**: tareas que ejecutas una y otra vez: rellenas un formulario y un agente hace el trabajo. Consulta [Apps](/guide/apps).
- **Git**: tus repositorios, sus cambios, ramas e historial, con un recorrido corto la primera vez que abres la página. Consulta [Ver tus repositorios en la página de Git](/guide/files-git#see-your-repositories-on-the-git-page).
- **Experimentos**: trabajos de entrenamiento y evaluación que esperan una GPU libre, se ejecutan solos y se guardan como registros, con un recorrido corto la primera vez que abres la página. Consulta [Experimentos](/guide/experiments).
- **Jobs**: el trabajo largo que tus sesiones ejecutan en segundo plano, con el tiempo que le queda y qué está esperando a qué. Un número sobre él indica cuántos jobs se están ejecutando. Consulta [Jobs](/guide/jobs).

Justo debajo, siempre en el mismo lugar:

- **Bandeja de entrada**: todo lo que está esperando a que hagas algo, como aprobaciones, preguntas y formularios, de todas las sesiones, tareas programadas y máquinas. Un número en su esquina indica cuántas cosas te esperan ahora mismo. Consulta [Bandeja de entrada y notificaciones](/guide/inbox).
- **Búsqueda**: abre el cuadro de búsqueda (igual que Ctrl+K).

Después, tras un espacio, las herramientas:

- **Uso**: cuánto has usado de los límites de cada plan y cuándo se restablecen, con las pestañas **Actividad** y **Arena**; una barra fina bajo su icono muestra cuánto te queda en tus suscripciones de pago, o en las gratuitas si no tienes ninguna de pago, y se pone roja cuando no queda nada. Consulta [Uso, límites y costos](/guide/usage).
- **Sistema**: esta computadora, con una pestaña para cada una de sus herramientas: **Resumen** (cómo está funcionando y qué contienen ahora sus herramientas), **Terminal** (shells que siguen ejecutándose cuando sales de la página), **Vista previa** (el servidor de desarrollo de una app web que se ejecuta aquí; solo en las páginas propias de esta máquina) y **Monitor** (procesadores, tarjetas gráficas, memoria, discos y los programas más ocupados, en vivo). Consulta [Archivos, Git, Terminal y Vista previa](/guide/files-git).
- **Configuración**: todo lo que se puede ajustar en la app. Un punto en ella significa que hay una versión más reciente. Consulta [Todos los ajustes](/guide/settings).
- **Ayuda**: abre esta guía, donde también puedes preguntarle a un agente sobre la app. El recorrido de bienvenida también empieza desde ahí.

Las secciones van en el orden Navegador, Proyectos, Archivos, Agentes, Apps, Git, Experimentos, Jobs, luego Bandeja de entrada y Búsqueda, y las herramientas de abajo en el orden Uso, Sistema, Configuración, Ayuda: ese es su orden habitual. Para cambiarlo, arrastra un icono a otro lugar dentro de su propio grupo (las secciones, o las herramientas de abajo); Bandeja de entrada y Búsqueda se quedan justo debajo de las secciones. Un icono que trae una versión más reciente ocupa su lugar habitual en el orden que fijaste (Archivos justo antes de Agentes, por ejemplo), no el final de la lista. Los iconos mantienen el orden que fijaste en todos los dispositivos, desde cualquier máquina que mires. Cuando los hayas movido, haz clic derecho en un icono y elige **Volver al orden habitual** para devolverlos todos a su lugar. En una ventana demasiado baja para todos los iconos, la barra de iconos se desplaza.

La barra lateral con tus sesiones solo aparece en la página de inicio, dentro de una sesión y en su revisión. **Apps**, **Agentes**, **Ayuda** y **Configuración** tienen una columna del mismo tipo, con el logo, su propia lista (los lugares de la página de Apps y de la página de Agentes, los temas de la guía, las secciones de Configuración) y **Ocultar barra lateral**; la página **Navegador** muestra sus pestañas en una columna propia, y las demás páginas (Proyectos, Bandeja de entrada, Uso, Sistema…) usan todo el ancho. **Ctrl+B** oculta o muestra la columna de la página en la que estás, y todas las columnas tienen el mismo ancho. Una columna que contiene más de lo que cabe muestra su barra de desplazamiento, y su parte inferior se desvanece mientras hay más contenido debajo. Mientras la página se reconecta con la app, un icono de Wi-Fi tachado aparece junto al logo en la parte superior de la columna, o en la parte superior de la barra de iconos cuando no se muestra ninguna columna (está oculta, o la página no tiene).

### La barra lateral

La barra lateral es la columna junto a la barra de iconos. Contiene:

- El logo **HYDΩR**, con el botón **Filtrar y agrupar sesiones** y **Ocultar barra lateral** (Ctrl+B) al final. Mientras la barra lateral está oculta, el botón de la esquina superior izquierda de la página la vuelve a mostrar, y la barra de iconos permanece. En un teléfono, el panel tiene aquí el logo, la bandeja de entrada, el botón de filtro y **Cerrar menú**.
- Un selector de máquinas, solo cuando has añadido otras máquinas en [Configuración → Máquinas](/settings?s=machines). Indica la máquina que estás viendo y dice qué ocurrió en las otras: un número en una píldora de color de acento para las sesiones de allí que terminaron desde la última vez que miraste, y un punto naranja cuando hay sesiones allí que te necesitan. Consulta [Teléfonos, otras máquinas y cómo compartir](/guide/devices).
- **Nueva sesión** abre la [página de inicio](#the-start-page).
- Para encontrar una sesión, usa el cuadro de búsqueda: **Búsqueda** en la barra de iconos (en un teléfono, **Búsqueda** entre las herramientas de la parte inferior del panel), o Ctrl+K (⌘K en una Mac). Encuentra sesiones por su título, su carpeta, el agente con el que se empezaron (escribe Tutor para encontrar las sesiones empezadas como Tutor; General se excluye) y las palabras dichas en ellas, también las sesiones archivadas, marcadas como **Archivada** y listadas después de las demás (consulta [Buscar todo con Ctrl+K](#search-everything-with-ctrlk)).
- El botón de filtro del encabezado (**Filtrar y agrupar sesiones**) acota la lista. En un teléfono, su menú se abre como una hoja desde la parte inferior de la pantalla. Sus secciones son filas de etiquetas: **Agente** (**Todos**, y luego los agentes con los que se empezaron tus sesiones, los más usados primero; aparece cuando alguna sesión se empezó como un agente), **Se ejecuta en** (**Todos**, y luego cada programa en el que se ejecutan tus sesiones: Claude Code, Codex, Custom, Antigravity CLI, Grok Build u otro agente que hayas añadido) y, cuando ya tienes proyectos, **Proyecto** (**Todos**, y luego tus proyectos que tienen sesiones, los de más sesiones primero). Cada etiqueta indica cuántas de las sesiones de la lista mostraría junto con tus otras elecciones, y la que no mostraría ninguna aparece atenuada. Una sección con más de diez opciones muestra nueve y **+N más** para el resto. Una elección se aplica al instante y el menú sigue abierto, así que los filtros funcionan juntos, como las sesiones de un agente en Antigravity CLI en un proyecto. Mientras hay un filtro activo, la primera línea del menú indica cuántas sesiones coinciden (“12 sesiones coinciden”), con **Borrar todo**. En un teléfono, el botón de abajo (**Mostrar 12 sesiones**) lo cierra. **Nuevo proyecto…** crea un proyecto, y **Nueva carpeta…** (visible mientras la lista está agrupada) crea una carpeta para sesiones (consulta [Ordenar las sesiones en carpetas](#sort-sessions-into-folders)). El botón toma el color de énfasis mientras hay un filtro activo, y bajo **Nueva sesión** aparece una etiqueta por cada filtro activo, con su icono y su nombre: su × vuelve a mostrar todas las sesiones para ese filtro. Una lista filtrada sin nada dice “Ninguna sesión coincide con el filtro.” y ofrece **Mostrar todas las sesiones**. El interruptor **Agrupar por carpeta o proyecto** activa o desactiva los grupos de tus proyectos y carpetas (consulta [La lista de sesiones](#the-session-list)). Consulta [Encontrar las sesiones de un agente](/guide/agents#find-an-agents-sessions) y [Proyectos y conocimiento](/guide/projects).

### La lista de sesiones

Bajo **Nueva sesión** están todas las sesiones, en grupos:

- **Activas**: todas las sesiones con actividad en los últimos cinco minutos, aquí, en VS Code o en una terminal, incluidas las que ya terminaron. Tras cinco minutos sin actividad vuelven a su grupo habitual, aunque su agente siga abierto. Las sesiones detenidas por un límite de uso se quedan aquí mientras estén programadas para reanudarse automáticamente; si cancelas esa reanudación, vuelve a valer la regla de los cinco minutos. Las sesiones cuyos agentes, comandos o monitores en segundo plano siguen ejecutándose también se quedan aquí, por callada que esté la sesión, hasta que terminen. Una sesión que está en un proyecto, en una carpeta que creaste o en el grupo de una carpeta dentro de **Proyectos** aparece también ahí mientras está activa, además de aquí: dos filas para la misma sesión, y ambas la abren y muestran cómo va. Cuando deja de estar activa, solo desaparece su fila de aquí. Una sesión fijada aparece también en **Fijadas** mientras está activa, en lugar de en su proyecto o carpeta; una sesión sin proyecto y sin carpeta aparece solo aquí (no se coloca además en **Hoy** y los demás); una pospuesta aparece solo en **Pospuestas**. Las filas conservan su lugar mientras están en la lista; arrastra una para moverla, o sobre una carpeta de su proyecto o sobre el encabezado de otro proyecto para ponerla ahí (consulta [Mover una sesión a otro proyecto](#move-a-session-to-another-project)); también sigue en **Activas**.
- **Fijadas**: las sesiones que fijaste, en el orden en que las arrastras. Arrastra hasta ahí una sesión de los grupos de abajo para fijarla (las filas de **Fijadas** también se pueden arrastrar sobre una carpeta de su proyecto o sobre el encabezado de otro proyecto, y siguen fijadas). Haz clic en el encabezado para plegarlo; mientras está plegado, al arrastrar una sesión aparece un recuadro **Suelta aquí para fijar** bajo el encabezado para soltarla en él.
- **Carpetas**: las carpetas que creaste tú para sesiones que no están en ningún proyecto, si creaste alguna (consulta [Ordenar las sesiones en carpetas](#sort-sessions-into-folders)). Está encima de **Proyectos**.
- **Proyectos**: un grupo para cada uno de tus proyectos que tenga sesiones, y para cada carpeta tuya en la que trabajen dos o más sesiones, bajo su nombre; el usado más recientemente va primero, hasta que los pongas en un orden propio: arrastra un grupo por su encabezado a otro lugar entre ellos (en un teléfono, mantén pulsado un momento el encabezado antes). Ese orden es el mismo en todos los dispositivos, y un grupo que nunca moviste (un proyecto creado después) va primero. Cada uno muestra sus cinco sesiones más recientes; **Mostrar 12 más** (o la cantidad que haya) enumera el resto, y **Mostrar menos** vuelve atrás. Las carpetas propias de un proyecto (consulta [Ordenar las sesiones en carpetas](#sort-sessions-into-folders)) van primero bajo su encabezado.
- **Hoy**, **Ayer**, **Esta semana**, y después nombres de meses y años: el resto, según cuándo estuvieron activas por última vez.
- **Pospuestas**: al final, hasta que llegue su hora.

Solo las carpetas que elegiste tienen un grupo. La carpeta personal, la carpeta predeterminada, las carpetas nuevas de tareas, las carpetas en las que se ejecutan las apps y las carpetas temporales no tienen ninguno, así que sus sesiones se ordenan por día. Una sesión en un worktree va en el grupo de la carpeta a partir de la cual se creó el worktree, y cualquier sesión que trabaje en la carpeta de un proyecto, o en una carpeta dentro de ella, va en el grupo del proyecto, se haya empezado donde se haya empezado: en Hydor, Claude Code o Codex. Una carpeta de un proyecto de Codex aparece con el nombre del proyecto. Las carpetas que la app de Codex crea para tus proyectos de ChatGPT se nombran solo con un id, así que, si Codex no conoce el nombre del proyecto, tampoco tienen grupo, y sus sesiones muestran **Proyecto de ChatGPT** como carpeta. Ponle un nombre con **Cambiar nombre de la carpeta** en el menú de una de sus sesiones y tendrá un grupo con ese nombre. Dos carpetas con el mismo nombre se muestran con tantas de las carpetas superiores como haga falta para distinguirlas (“client/app”, “server/app”).

Bajo **Carpetas** y **Proyectos** la lista es un árbol: cada encabezado tiene primero su flecha (haz clic en ella para plegar), las sesiones de un proyecto o de una carpeta aparecen sangradas bajo su encabezado a lo largo de una línea fina, y un encabezado plegado muestra cuántas sesiones contiene en su extremo derecho. Los encabezados **Activas**, **Fijadas**, **Carpetas** y **Proyectos** se pliegan: haz clic en uno para ocultar todo lo que tiene debajo, y otra vez para mostrarlo. Plegados, **Activas** y **Fijadas** muestran cuántas sesiones contienen, y un punto cuando alguna terminó desde la última vez que miraste. La sesión que tienes abierta permanece a la vista bajo su encabezado, incluso con su sección plegada. Se quedan como los dejaste en esta computadora, salvo el plegado de cada proyecto o carpeta dentro de **Proyectos**. El **+** al final del encabezado **Proyectos** siempre está a la vista: **Nuevo proyecto…**, **Nuevo grupo de proyectos…** (consulta [Crear un proyecto](/guide/projects#make-a-project)) y **Nueva carpeta…**.

Haz clic en el encabezado de una carpeta para plegarla a una línea, con cuántas sesiones contiene y un punto cuando alguna terminó desde la última vez que miraste; haz clic de nuevo para abrirla. El encabezado de un proyecto funciona de otro modo: haz clic en su nombre para abrir sus detalles en una ventana (consulta [Abrir los detalles de un proyecto](/guide/projects#open-a-projects-details)), y usa la flecha que hay antes del nombre para plegar sus sesiones. Cada grupo empieza plegado, como su encabezado con cuántas sesiones contiene; abre los que quieras y se quedan como los dejaste. La sesión abierta permanece a la vista en su grupo, esté plegado o no. La forma en que pliegas los grupos se guarda en este navegador. Los botones al final de un encabezado (en una computadora, sobre el extremo del encabezado cuando lo señalas; en una pantalla táctil siempre están ahí) son el lápiz, que empieza una nueva sesión en esa carpeta o proyecto, y el **⋯**, que abre su menú (un clic derecho en el encabezado también lo abre): para un proyecto, **Detalles del proyecto**, **Cambiar nombre** y **Nueva carpeta**; para una carpeta de tu computadora, **Cambiar nombre**, **Usar el nombre de la carpeta** (una vez que la renombraste), **Convertir en proyecto** y **Abrir en Archivos**. Para cambiar el nombre de una carpeta, también puedes hacer doble clic en su nombre: escribe el nuevo y pulsa Enter (Esc lo deja como estaba). Un proyecto se renombra desde su ⋯ → **Cambiar nombre** (o con un clic derecho en su encabezado). El nuevo nombre de un proyecto es su nombre en todas partes; el de una carpeta es como la llama la app, en la barra lateral, bajo cada sesión y en los menús de carpetas, en todos los dispositivos (la carpeta en sí conserva su nombre en el disco). Vacía el nombre para devolverle a una carpeta el suyo propio.

Las sesiones que tuviste en Claude Code o Codex fuera de Hydor (en VS Code, una terminal, la app de escritorio de Claude o la app de Codex) también aparecen en la lista. Las ejecuciones puntuales que inicia un script o un comando de un agente con `claude -p` o `codex exec` (una traducción rápida o una comprobación) quedan fuera: no son sesiones en las que alguien trabaje. Las carpetas en las que trabajas con ellos se convierten en proyectos por sí solas (consulta [Proyectos encontrados en Claude Code y Codex](/guide/projects#projects-found-in-claude-code-and-codex)), así que su grupo es el del proyecto, con la marca de Claude Code o de Codex después del nombre (o ambas). Una carpeta cuyas sesiones vinieron de fuera pero que no es un proyecto (tiene una sola sesión de fuera, o Hydor la dejó fuera) conserva su grupo de carpeta, como cualquier otra carpeta. Una carpeta cuya primera sesión se empezó fuera de Hydor muestra de dónde vinieron sus sesiones: la marca de Claude Code o de Codex después de su nombre, o ambas cuando tiene sesiones de cada uno. Señala el nombre, o abre el **⋯** del encabezado, para ver las apps en las que se empezaron, como **Desde Codex: VS Code, Terminal**, con el nombre de la cuenta cuando están en una que añadiste en [Configuración → Agentes → Cuentas](/settings?s=accounts&find=Accounts). La marca se mantiene cuando sigues trabajando ahí desde Hydor: indica dónde empezó el trabajo de la carpeta.

Para listar las sesiones solo por día, como antes, desmarca **Agrupar por carpeta o proyecto** en el menú del botón de filtro, o busca **Agrupar las sesiones por carpeta o proyecto** en el cuadro de búsqueda; se vuelve a activar del mismo modo. Mientras la lista muestra un solo proyecto, sus sesiones se ordenan por día.

Las sesiones archivadas no aparecen en la lista, pero el cuadro de búsqueda (Ctrl+K) todavía las encuentra, marcadas como **Archivada**. “Aún no hay sesiones.” aparece antes de tu primera sesión.

Cada fila muestra el icono del agente con un punto de estado, el título de la sesión y una segunda línea. Mientras el agente se ejecuta, la segunda línea dice qué está haciendo (“Trabajando · 2m 10s”, con el tiempo total que ha trabajado sumando los turnos anteriores, “Trabajando · 2m 10s (47m)”; “Te necesita”, “Lista”, “Trabajando · 1 en segundo plano”, “Abierta en VS Code”). Si no, muestra la carpeta (“Carpeta personal” para la tuya), hace cuánto estuvo activa la sesión y cuántas líneas añadió y quitó. Una sesión iniciada con un agente distinto del habitual (el agente propio de su proyecto, para una sesión en un proyecto que lo tiene, y General para todas las demás sesiones) empieza su segunda línea con el icono y el nombre de ese agente: “Planificador · web-agent · 5 d” cuando está inactiva, “Investigador · Trabajando · 2m 10s” mientras trabaja. El agente habitual, las sesiones iniciadas fuera de Hydor y un agente que has eliminado desde entonces no se nombran, así que la mayoría de las filas se ven como antes: en un proyecto cuyo agente propio es Programador, las sesiones de Programador no se nombran, pero sí una sesión de Investigador, y también una de General. Bajo **Proyectos**, donde el nombre del grupo ya indica la carpeta, una fila ocupa una línea: el título y después hace cuánto estuvo activa la sesión (tras la rama de un worktree). Mientras el agente trabaja, te necesita o se está deteniendo, lo que hace va en una segunda línea bajo el título, como en el resto de la lista; una sesión iniciada con un agente distinto del habitual también conserva ahí una segunda línea que lo nombra (“Planificador · 5 d”). Pueden seguir al título pequeñas marcas:

- un punto del color de acento: terminó desde la última vez que miraste (su segunda línea dice “Terminada · hace 5 min”); al abrirla se marca como leída en todos los dispositivos;
- una insignia de pull request con su estado;
- una diana: la sesión tiene un objetivo;
- una chincheta: está fijada (en el grupo **Fijadas**, que ya lo indica, no aparece).

Mientras Custom trabaja o arranca, su indicador de actividad usa la animación de carga de Hydor (una corriente de agua brillante que recorre su Ω) en lugar de un icono de agente que gira. Las marcas de carga quedan centradas verticalmente junto a su texto.

El punto de estado indica cómo va una sesión:

| Punto | Qué significa |
| --- | --- |
| Azul, que “respira” | Trabajando: se está ejecutando un turno, o las tareas o trabajos en segundo plano que inició |
| Ámbar | Te necesita: hay una aprobación, una pregunta o un formulario esperando |
| Verde | Lista: el agente se está ejecutando y espera tu siguiente mensaje |
| Gris | Abierta en VS Code o en una terminal, e inactiva allí |
| Sin punto | Detenida: el agente no se está ejecutando; tu siguiente mensaje lo vuelve a iniciar |

La pestaña del navegador muestra cuántas sesiones te esperan, como en “(2) Hydor”.

Los subagentes, las sesiones que un agente inició para partes de su trabajo (subagentes de Hydor) y las que su programa ejecutó dentro de la sesión (los propios de Claude Code y de Codex), aparecen plegados bajo ella mientras trabajan o te esperan, con una línea como “3 subagentes · 1 te necesita”; haz clic en ella para verlos. Cuando uno termina, sale de la barra lateral, a menos que lo tengas abierto: sigue en la tarjeta de subagentes de la conversación y en la línea que hay sobre el cuadro de mensaje. Consulta [Subagentes](/guide/sessions#subagents). Archivar, eliminar o mover una sesión a otro proyecto se lleva consigo las sesiones de sus subagentes de Hydor (consulta [Cambiar el nombre, fijar, posponer, archivar o eliminar](/guide/sessions#rename-pin-snooze-settle-archive-or-delete)).

Cada sesión tiene un menú en la lista: señala su fila y haz clic en **⋯** al final, o haz clic derecho en la fila (en un teléfono, toca su **⋯**). Contiene **Seleccionar** (consulta [Seleccionar varias sesiones](#select-several-sessions)), **Cambiar nombre**, **Cambiar nombre de la carpeta** (para una sesión que no está en un proyecto), **Fijar** (o **Dejar de fijar**), **Mover a carpeta** (consulta [Ordenar las sesiones en carpetas](#sort-sessions-into-folders)), **Mover al proyecto** (cuando ya tienes proyectos; consulta [Mover una sesión a otro proyecto](#move-a-session-to-another-project)), **Posponer**, **Dar por terminada**, **Archivar** y **Eliminar**. **Eliminar** pregunta primero, e indica cuántas sesiones de subagentes de la sesión se eliminan con ella (“Sus 3 sesiones de subagentes se eliminan con ella.”). Haz doble clic en un título, o pulsa F2 con una fila seleccionada, para cambiarle el nombre. Todo esto se explica en [Cambiar el nombre, fijar, posponer, archivar o eliminar](/guide/sessions#rename-pin-snooze-settle-archive-or-delete).

### Mover una sesión a otro proyecto

Una sesión pertenece al proyecto en el que trabaja, pero puedes ponerla en otro sin cambiar dónde trabaja. Abre su menú (**⋯** o clic derecho) → **Mover al proyecto** y elige el proyecto: tus proyectos aparecen en una lista con el de la propia sesión marcado (a partir de ocho aparece un cuadro de búsqueda), y **Sin proyecto** la saca de su proyecto. Debajo hay una línea que dice “Sigue trabajando en su carpeta: solo cambia su proyecto.” O arrastra la fila hasta el encabezado de un proyecto en la lista; el encabezado se resalta cuando la fila pasa por encima (en un teléfono, mantén pulsada la fila un momento para levantarla primero).

Solo cambia el proyecto: desde su siguiente mensaje, la sesión recibe las pautas, la memoria y los documentos del nuevo proyecto, y sigue trabajando en la carpeta en la que estaba. Sale de la carpeta de la barra lateral en la que estaba (una carpeta pertenece a su proyecto), y sus sesiones de subagentes de Hydor se mueven con ella. Un mensaje indica adónde fue, con **Deshacer**. Consulta [Proyectos y conocimiento](/guide/projects#move-a-session-to-another-project).

### Seleccionar varias sesiones

Para hacer algo con muchas sesiones a la vez, primero selecciónalas:

- **Ctrl+clic** (⌘+clic en una Mac) en una fila la selecciona sin abrirla; vuelve a hacer clic con Ctrl o ⌘ para quitarla de la selección.
- **Mayús+clic** selecciona todas las filas desde la última que elegiste (o la sesión abierta) hasta esa; **Ctrl+Mayús+clic** (⌘+Mayús+clic) añade ese rango a lo que ya está seleccionado.
- Apunta con el cursor al icono de una fila y se convierte en una casilla: haz clic en ella para elegir solo esa fila. Mientras haya alguna fila seleccionada, todas las filas muestran su casilla.
- Un clic normal en una fila borra la selección y la abre. **Esc** también la borra, y **Espacio** en una fila con el foco la selecciona o la quita de la selección.
- En un teléfono, abre el **⋯** de una fila → **Seleccionar**, y luego toca las filas para añadirlas o quitarlas. El menú de la fila también tiene **Seleccionar** en las computadoras.

Las sesiones que todavía se están iniciando y las filas de subagentes que hay bajo una sesión no se pueden seleccionar.

Mientras haya sesiones seleccionadas, una barra ocupa el lugar de **Nueva sesión** y de los filtros: “3 sesiones seleccionadas”, con **Borrar selección** (la ✕) y un botón para cada acción:

- **Archivar**: las archiva, junto con sus sesiones de subagentes de Hydor.
- **Posponer**: las horas que ofrece el menú, o **Elegir fecha y hora** a tu gusto.
- **Mover a carpeta**: las carpetas de su proyecto cuando todas están en un mismo proyecto, o todas están en ninguno, con una marca cuando todas están en esa carpeta, **Sacar de sus carpetas** y **Nueva carpeta…**, que crea una carpeta y mueve todas a ella. Cuando están en proyectos distintos, lo indica en su lugar: una carpeta solo admite sesiones de su propio proyecto.
- **Mover al proyecto**: igual que con una sola sesión; sus sesiones de subagentes de Hydor van con ellas.
- **Dar por terminada**: para las que ya están terminadas.
- **Eliminar**: pregunta antes (“¿Eliminar 3 sesiones?”), indica cuántas de sus sesiones de subagentes se van con ellas y que no se puede deshacer.

Después de una acción, un mensaje indica lo que se hizo, con las sesiones de subagentes que se incluyeron, y tiene **Deshacer** para archivar, posponer y los movimientos. Una sesión que una acción no pudo procesar se nombra con el motivo, en el mensaje cuando son una o dos, y si no en una ventana, **Se dejan como están**: por ejemplo, una sesión en marcha no se puede archivar, y una carpeta solo admite sesiones de su propio proyecto.

### Ordenar las sesiones en carpetas

Las carpetas son tuyas, para ordenar las sesiones como tú las piensas: “Viajes”, “Impuestos”, “Para leer”. Solo existen en la barra lateral: no cambia nada en tu computadora, y todos los dispositivos muestran las mismas. No las confundas con las carpetas en las que trabajan tus sesiones en la computadora, que tienen un grupo propio bajo **Proyectos**.

Una carpeta es de uno de estos dos tipos:

- **Fuera de cualquier proyecto**: aparece en la sección **Carpetas**, encima de **Proyectos**, y admite sesiones que no están en ningún proyecto.
- **Dentro de un proyecto**: aparece bajo el encabezado de ese proyecto, antes de las demás sesiones del proyecto, y admite las sesiones de ese proyecto.

Para crear una:

- Haz clic en el **+** del encabezado **Carpetas**, o en el **+** del encabezado **Proyectos** → **Nueva carpeta…**. Así se crea una carpeta fuera de cualquier proyecto.
- Para una carpeta dentro de un proyecto, abre el menú **⋯** del proyecto en la barra lateral → **Nueva carpeta**.
- Abre el menú de una sesión (⋯ o clic derecho) → **Mover a carpeta** → **Nueva carpeta…**: se crea la carpeta y la sesión entra en ella (el botón dice **Crear y mover**). Bajo un proyecto, se crea dentro de ese proyecto.
- El menú del botón de filtro (**Filtrar y agrupar sesiones**) también tiene **Nueva carpeta…** mientras la lista está agrupada.

Ponle un nombre (hasta 60 caracteres; dos carpetas en el mismo lugar no pueden tener el mismo nombre) y pulsa **Crear**.

Para meter una sesión en una carpeta, abre su menú → **Mover a carpeta** y elige la carpeta; la carpeta en la que está la sesión lleva una marca, y **Sacar de la carpeta** la saca. O arrastra la sesión hasta el encabezado de la carpeta (en un teléfono, mantén pulsada la sesión un momento para levantarla primero). Esto funciona también desde **Activas** y **Fijadas**, así que una sesión que está trabajando se puede meter en una carpeta enseguida. Para meter varias en una carpeta, consulta [Seleccionar varias sesiones](#select-several-sessions). Una sesión está como máximo en una carpeta, y una sesión de un proyecto solo puede ir en las carpetas de ese proyecto.

El encabezado de una carpeta la pliega, como en cualquier otro encabezado; las carpetas empiezan plegadas y muestran cuántas sesiones contienen. Las carpetas se ordenan por nombre. Para cambiar el nombre de una carpeta, haz doble clic en el nombre o abre su **⋯** → **Cambiar nombre**. **⋯** → **Eliminar carpeta** la elimina: sus sesiones no se eliminan, siguen en la lista donde estaban (si la carpeta contiene alguna, antes te lo pregunta). Al eliminar un proyecto se quitan sus carpetas de la misma manera; sus sesiones se quedan.

Para empezar una sesión en una carpeta, haz clic en el lápiz al final de su encabezado (**Nueva sesión en** y el nombre de la carpeta), o abre su menú **⋯**, que empieza con **Nueva sesión**. La página de inicio se abre en el proyecto de la carpeta (para una carpeta fuera de cualquier proyecto, en un lugar fuera de cualquier proyecto), con un chip “En carpeta” y su nombre: la sesión empieza en esa carpeta, y la × del chip la descarta. Si eliges en la página de inicio el lugar de otro proyecto, la carpeta ya no puede aplicarse y el chip desaparece.

Una sesión que está trabajando sigue apareciendo en **Activas** además de en su carpeta, y una fijada en **Fijadas** mientras esté fijada (consulta [La lista de sesiones](#the-session-list)). Las carpetas solo se muestran mientras **Agrupar por carpeta o proyecto** esté activado en el menú del botón de filtro.

### La página de inicio

**Nueva sesión** abre la página de inicio. Pregunta “What should we work on?”, dice “Ask for anything: research, documents, plans, code.” y tiene un cuadro de mensaje grande con una fila de opciones debajo:

- **Se ejecuta en**: el programa que hace el trabajo (Claude Code, Codex, Custom u otro agente que agregaste).
- **Modelo**: el modelo de ese agente.
- **Carpeta**: dónde trabaja el agente, o un proyecto, o una carpeta nueva creada para la tarea.
- **Agente**: como quién trabaja la sesión (General, Investigador, Redactor, Programador, Tutor, Planificador, Analista, Creador de apps, o uno tuyo; consulta [Agentes](/guide/agents)).
- **Opciones**: esfuerzo, permisos, memoria, un límite de gasto y más. El chip nombra cualquiera de ellos que hayas cambiado respecto al valor habitual.

En una computadora, una línea bajo el cuadro te recuerda: “Enter to start · Shift+Enter for a new line”. Cuando el plan de un agente se quedó sin uso, un aviso sobre el cuadro lo indica y dice cuándo se restablece.

Cuando algo ocurrió desde tu última visita, **Mientras estabas fuera** aparece bajo el cuadro en una línea: lo que terminó, lo que te espera, lo que se ejecutó solo y lo que se ejecutará a continuación (consulta [Mientras estabas fuera](#while-you-were-away)). Cuando no pasó nada, no aparece.

Mientras el cuadro está vacío, las **ideas para empezar** aparecen debajo: tres solicitudes de ejemplo, dos de tus apps y una automatización.

- Haz clic en un ejemplo para ponerlo en el cuadro. Cámbialo como quieras y luego envíalo: no se envía nada hasta que lo hagas. Donde dice “…”, van tus propias palabras. Los ejemplos cambian cada día, y en una carpeta con código tratan de código.
- Haz clic en una app para abrir su formulario: las dos apps que más ejecutas, o **Informe de investigación profunda** y **Planificador de viajes** hasta que hayas ejecutado algunas (consulta [Apps](/guide/apps)).
- Haz clic en la automatización (“Every Monday at 8:00, send me …”) para ponerla en el cuadro: termínala y envíala, y el agente la configura como una [tarea programada](/guide/tasks).

Las ideas se pliegan en cuanto escribes. **Ocultar** las guarda para siempre, en todos los dispositivos; activa [Ideas para empezar](/settings?s=general&find=Starter%20ideas) en Configuración → App → General para recuperarlas. En un teléfono son una fila que se desplaza hacia los lados.

Debajo, **Hoy** resume el día en una línea: “Today · 7 sessions · 12 file edits · $0.84”, omitiendo la parte que sea cero. El dinero es lo que costarían los tokens del día a precios de API, la misma estimación que **Costo de API (est.)** en la página de Actividad: con un plan (Claude Code, Codex) pagas en cambio la cuota de tu plan. Pasa el cursor sobre la línea para ver las líneas cambiadas, los tokens y los prompts; haz clic en ella para ir a la página de Actividad. En un teléfono, **Recientes** lista tus seis sesiones más recientes bajo el cuadro.

Arriba a la derecha, **Explorar** abre una revista hecha para ti: artículos y noticias recientes sobre lo que trabajas y te interesa, elegidos a partir de tu perfil y tus últimas sesiones (consulta [Explorar](/guide/apps#explore)). Un punto sobre él indica que hay una nueva edición lista que aún no abriste.

La página de inicio guarda sus elecciones por separado para cada proyecto, cada carpeta y **Nueva carpeta de tarea**, de modo que un proyecto puede abrirse con su propio programa, modelo y agente (consulta [Lo que recuerda la página de inicio](/guide/sessions#what-the-start-page-remembers)). Todo lo de la página de inicio se explica en [Empezar una sesión](/guide/sessions#start-a-session).

### Mientras estabas fuera

Al volver a la app, ves en un solo lugar lo que pasó mientras estabas fuera, debajo del cuadro de mensaje de la página de inicio (encima de las ideas para empezar). Aparece plegado en una línea, con lo más importante primero, por ejemplo "1 te necesita · 1 fallido · 3 hechas · siguiente: Resumen de la mañana a las 07:30 · Desde ayer 18:40", y omite la parte que es cero. Haz clic en la línea para abrirla, o en una de sus partes: **te necesita**, **fallido** o **hechas** la abre solo con esos elementos (**Mostrar todo** recupera el resto), **siguiente** abre las tareas programadas, y la hora muestra todo. En un teléfono toda la línea es un solo botón que la abre, y la hora está en el encabezado del bloque abierto.

Abierto, muestra hasta seis filas, las más importantes primero (**Mostrar … más** muestra el resto):

- **Te necesita**: aprobaciones, preguntas, formularios, llamadas retenidas en la Bandeja de salida y cualquier otra cosa que esté esperándote, como en la [bandeja de entrada](/guide/inbox). Una aprobación, una pregunta, un formulario o una llamada retenida tiene **Responder aquí**, que abre debajo de la fila la propia tarjeta de la bandeja de entrada; haz clic en cualquier otra fila para ir al lugar donde espera.
- **Hecho** y **Fallido**: sesiones que terminaron desde tu última visita y que no has abierto desde entonces, cada una con el comienzo de su última respuesta (o lo que salió mal) y los archivos que creó. Haz clic en un archivo para abrirlo en Archivos, o en la fila para abrir la sesión. Una sesión cuyo turno terminó mientras los subagentes, las tareas en segundo plano o los jobs que inició siguen ejecutándose no ha terminado: aparece aquí cuando acaben.
- **Se ejecutó sola**: ejecuciones de tus [tareas programadas](/guide/tasks), de las programaciones de tus agentes y de tus apps (iniciadas desde la página Apps, un enlace, la API o una app de chat), cada una con cómo le fue (**Hecho**, **Fallido** o **Nada nuevo**) y cuánto costó. Haz clic en una para abrir la sesión en la que se ejecutó, o la ejecución de la app.
- **Siguiente hoy**: las tareas programadas que tocan más tarde hoy, debajo de las filas.

Permanece plegado hasta que lo abras, incluso cuando algo te necesita. Abierto o plegado, queda como lo dejaste en este dispositivo. **Marcar todo como visto** lo despeja: lo que enumera cuenta como visto, y las sesiones que contiene como abiertas, en todos los dispositivos (sus puntos en la barra lateral también desaparecen). Lo que ocurra después vuelve a mostrarse. Las ejecuciones que no encontraron nada nuevo, y lo que se ejecutará a continuación, nunca lo hacen aparecer por sí solos.

Tu última visita es el final de la última vez que la app estuvo abierta, al frente y en uso durante más de un minuto, en cualquiera de tus dispositivos: una visita en tu teléfono cuenta también en tu computadora. Recargar la página, o un vistazo de menos de un minuto, no la mueve, y una ventana que se queda abierta mientras estás lejos de la computadora no cuenta. Abrir una sesión la marca como vista, como antes. Hasta tu primera visita, mira un día hacia atrás. La página de inicio de otra máquina (Configuración → Máquinas) muestra la de esa máquina; una con una versión anterior de Hydor no muestra nada.

En una terminal, `hydor away` muestra lo mismo y `hydor away seen` lo despeja (consulta [Hydor en una terminal](/guide/terminal)).

## Empezar tu primera sesión

1. Asegúrate de que el agente pueda trabajar. Claude Code, Codex, Grok Build y Antigravity CLI funcionan una vez que has iniciado sesión en ellos: abre [Configuración → Agentes → Cuentas](/settings?s=accounts&find=Accounts), busca el grupo **Cuentas**, pulsa **Iniciar sesión** junto al agente y sigue los pasos (abres un enlace, apruebas, y pegas o escribes un código). Custom necesita un modelo: añade uno en [Configuración → Agentes → Modelos](/settings?s=models). El recorrido de bienvenida lo hace contigo la primera vez. Consulta [Agentes, cuentas y modelos](/guide/agents-models).
2. Pulsa **Nueva sesión** en la parte superior de la barra lateral. La app también se abre en la página de inicio.
3. Pulsa **Se ejecuta en** debajo del cuadro de mensaje y elige el programa. **Modelo**, a su lado, elige su modelo; el marcado como "predeterminado" está bien para empezar.
4. Pulsa **Carpeta** y elige dónde trabaja el agente:
   - un proyecto, en **Proyectos**, para trabajar en la carpeta de ese proyecto con sus documentos y pautas;
   - una de las carpetas que usaste últimamente, en **Carpetas**, u otra: **Examinar** tus carpetas, o escribe el nombre o la ruta de una carpeta en **Busca un proyecto o una carpeta, o escribe una ruta**;
   - **Nueva carpeta de tarea**, para una carpeta nueva con el nombre de tu tarea (en `~/Hydor` a menos que lo cambies en [Configuración → Capacidades → Tus agentes](/settings?s=assistants&find=Task%20folders)).

   La mayoría de los agentes empiezan en una carpeta de tarea nueva si no eliges una carpeta; Programador trabaja en la carpeta que elijas.
5. Escribe lo que quieres que se haga en el cuadro de mensaje: describe una tarea o haz una pregunta. Añade archivos con el clip, o suéltalos sobre el cuadro. Los archivos que ya están en esta computadora se envían desde la página Archivos: **Empezar una sesión con él** en el menú de un archivo (consulta [Empezar una sesión con archivos](/guide/files-git#start-a-session-with-files)).
6. Pulsa Enter, o **Inicio**. En un teléfono, toca la flecha redonda.

Se abre la sesión. Ves los pasos del agente mientras trabaja, en palabras sencillas, y su respuesta al final. Cuando quiere ejecutar un comando o cambiar un archivo que sus permisos no permiten por sí solos, una tarjeta te pide **Permitir** o **Rechazar**. Escribe en el cuadro de mensaje de abajo para continuar la conversación. Lo que eliges en la página de inicio se mantiene para la siguiente sesión, en todos los dispositivos.

Siguiente: [Sesiones](/guide/sessions) explica todo lo que puedes hacer en una sesión.

## Buscar todo con Ctrl+K

El cuadro de búsqueda encuentra cualquier cosa de la app mientras escribes, como Spotlight en un Mac. Ábrelo con Ctrl+K (⌘K en un Mac) desde cualquier página, excepto mientras escribes en un editor de código o en una terminal. El mosaico **Búsqueda** de la barra de iconos (en un teléfono, **Búsqueda** entre las herramientas del panel) también lo abre. Pulsa Ctrl+K de nuevo, o Esc, para cerrarlo.

### Qué encuentra

- **Ir a**: las páginas de Hydor, como Nueva sesión, Bandeja de entrada, Archivos, Buscar en archivos, Git, Experimentos, Jobs, Terminal, Apps, Nueva app, Proyectos, Conocimiento compartido, Publicado, Vista previa, Uso y límites, Arena de modelos, Actividad, Sistema y Configuración.
- **Acciones**: Hacer el recorrido, Lo que Hydor puede hacer, Hablar con manos libres, Notas de la versión, Cambiar entre claro y oscuro, Mostrar u ocultar la barra lateral, Agrupar las sesiones por carpeta o proyecto, Mostrar u ocultar el panel de la terminal.
- **Configuración**: cada sección de Configuración y las opciones que contiene. Al abrir una, se abre su sección y señala la opción.
- **Temas**: los temas integrados y los tuyos. Al abrir uno, cambias a él.
- **Sesiones**: por título, carpeta, rama, primer mensaje y el agente con el que empezaron (General se omite, ya que la mayoría de las sesiones lo son), también las archivadas, marcadas como **Archivada** y después de las demás. Al abrir una, se abre. Su vista previa muestra su **Agente**.
- **En mensajes**: mensajes que contienen las palabras que escribiste. Al abrir uno, se abre su sesión en esas palabras, con la barra de búsqueda lista.
- **Memoria**: tus notas de memoria. Al abrir una, se abre Configuración → Memoria en esa nota.
- **Proyectos**: tus proyectos, por nombre y descripción. Al abrir uno, se abren los detalles del proyecto: en la sección **Proyectos**, su propia página; en cualquier otro lugar, una ventana sobre la página en la que estás.
- **Apps**, **Tareas programadas**, **Agentes**, **Habilidades**, **Páginas**, **Imágenes, videos y audio** y **Conexiones**: las tuyas y las ya preparadas. Cada una se abre donde vive.
- **Archivos**: hasta cinco archivos cuyos nombres coinciden, en la carpeta que muestra la página Archivos (o la carpeta predeterminada de la app).
- **Historial**, **Marcadores**, **Descargas** y **Chats de IA**: en la app de escritorio, las páginas que visitaste en tu propio [navegador](/guide/web#your-own-browser), tus marcadores, los archivos que descargó y las conversaciones que conserva de los [sitios de chat de IA](/guide/web#ai-chat-sites). Coinciden por sus palabras y, con la [Búsqueda por significado](/settings?s=memory&find=Search%20by%20meaning) activada, por de qué tratan, aunque las palabras sean distintas. Al abrir una página, se abre en una pestaña nueva de la página **Navegador**; al abrir una descarga, se muestra el archivo en su carpeta; al abrir un chat, se muestra junto a la página. Se quedan en esta computadora, el cuadro no recuerda lo que escribiste para encontrarlos, y los agentes nunca reciben tu historial, marcadores ni descargas (en los chats de IA que conservas sí pueden buscar).

### Elegir dónde busca

**Buscar en**, al final del campo, indica dónde busca el cuadro: **En todas partes** hasta que eliges lugares. Haz clic para ver la lista: **Sesiones**, **Mensajes** (las palabras dichas en las sesiones), **Proyectos**, **Archivos guardados** (las páginas, imágenes, videos y sonidos que los agentes crearon y tú guardaste), **Apps**, **Archivos**, **Memoria**, **Tareas programadas**, **Agentes**, **Habilidades**, **Conexiones**, **Configuración** (con los temas), **Ir a y acciones** (las páginas y acciones propias de la app), **Guía** y, solo en la app de escritorio, **Navegador** (tu historial, marcadores, descargas y chats de IA).

- Marca uno o más, y el cuadro busca solo ahí. El botón los nombra ("Sesiones, Archivos guardados", o "3 lugares") en el color de acento. Haz clic de nuevo en un lugar para quitarlo, o en **En todas partes** para volver a buscar en todos.
- Sin nada escrito, enumera lo que contienen los lugares que elegiste, empezando por los que más usas: tus sesiones, proyectos y páginas recientes, las secciones de Configuración, los temas de la guía. Los mensajes, las notas de memoria y los archivos esperan tus palabras.
- Lo que eliges se mantiene en todos los dispositivos hasta que lo cambies. Cuando no se encuentra nada, **Buscar en todas partes**, debajo del mensaje, vuelve a buscar en todos los lugares.
- En un teléfono, **Buscar en** es el icono de filtro junto a **Cancelar** (nombra los lugares una vez que eliges algunos), y su lista se abre desde la parte inferior de la pantalla.

### Cómo se muestran los resultados

- La **Mejor coincidencia** va primero. Luego cada tipo tiene su propio grupo de hasta cuatro filas; "3 más en Sesiones" muestra el resto.
- Las imágenes, videos, sonidos, páginas guardadas y archivos se muestran con una miniatura y sus detalles: qué es cada uno (una imagen, un video, un documento, diapositivas, una hoja de cálculo, una imagen PNG…), su tamaño o duración, dónde está (algo guardado dice "Archivos › el nombre del proyecto", en los archivos del proyecto) y cuándo cambió por última vez. A continuación aparece la descripción de una página.
- En una pantalla ancha, una vista previa junto a la lista dice más sobre el resultado en el que estás, y adónde lleva abrirlo. Una imagen o una página se muestra más grande ahí (haz clic en ella para abrirla), y un video o un sonido se reproduce allí mismo.
- En un teléfono los resultados llenan la pantalla, sin la vista previa: cada fila dice lo suficiente para distinguir los resultados, y es lo bastante grande para tocarla.
- ↑ y ↓ se mueven, Enter abre. Esc borra lo que escribiste, y un segundo Esc cierra el cuadro (con la lista de **Buscar en** abierta, Esc cierra primero la lista).
- Sin nada escrito, enumera las **Sesiones recientes** y las **Sugerencias**: los lugares que más usas (algunos útiles hasta que los conoce). Con lugares elegidos en **Buscar en**, enumera en cambio lo que contienen.
- La línea inferior dice **Palabras** o **Palabras y significado**. Con la [Búsqueda por significado](/settings?s=memory&find=Search%20by%20meaning) activada (lo está, a menos que la desactives en Configuración → Capacidades → Memoria), los resultados también coinciden con lo que quieres decir con otras palabras, y en otros idiomas.

### Aprende lo que usas

- Lo que eliges, con lo que escribiste. Escribe las mismas palabras de nuevo y ese resultado va primero, al instante.
- Los lugares que visitas, sin importar cómo llegaste: páginas, secciones de Configuración, sesiones, apps, archivos. Entre los resultados que coinciden, suben los que usas, más cuanto mejor coinciden con lo que escribiste, y menos a medida que pasa el tiempo.
- La app lo guarda por ti, así que tu teléfono y tu computadora aprenden juntos.

## Usar la app en un teléfono

Para acceder a la app desde tu teléfono, necesita una dirección HTTPS. [Configuración → App → Usar en tu teléfono](/settings?s=phone) te da una en unos pocos clics, de forma privada con Tailscale: solo tus propios dispositivos acceden a ella, y un código QR la abre en el teléfono. Un túnel de Cloudflare o tu propio proxy también funciona. Consulta [Teléfonos, otras máquinas y compartir](/guide/devices).

### Añadirla a la pantalla de inicio

La app se instala como una app y se abre a pantalla completa:

- **iPhone o iPad**: ábrela en Safari y luego Compartir → **Añadir a pantalla de inicio**.
- **Android**: ábrela en Chrome y luego ⋮ → **Añadir a pantalla de inicio** (o **Instalar app**).

Instalada en Android, o con Chrome o Edge en una computadora, Hydor también aparece en el menú de compartir: comparte una foto, un archivo o un enlace desde otra app con ella, y la página de inicio se abre con eso en el cuadro de mensaje. Consulta [Compartir con Hydor desde otras apps](/guide/devices#share-to-hydor-from-other-apps).

En un iPhone o iPad, las notificaciones funcionan solo en la app añadida a la pantalla de inicio: ábrela desde ahí y luego activa [Notificar a este dispositivo](/settings?s=notifications&find=Notify%20this%20device) en Configuración → App → Notificaciones. Consulta [Bandeja de entrada y notificaciones](/guide/inbox).

### La barra lateral es un cajón

- El botón **Menú** de la esquina superior izquierda de cada página lo abre. Ocupa toda la pantalla.
- Las herramientas, entre ellas **Proyectos**, están en una cuadrícula en la parte inferior del cajón.
- Al tocar una sesión o una herramienta, vas a ella y el cajón se cierra. **Cerrar menú** (la ×) también lo cierra.
- Mantén pulsada una sesión un momento para levantarla y luego arrástrala: para reordenar las sesiones activas o fijadas, para fijar una, o hasta el encabezado de una carpeta o de un proyecto para colocarla ahí.
- Mantén pulsada una herramienta de la parte inferior un momento para levantarla y luego arrástrala a otro lugar entre ellas.
- El botón **⋯** al final de cada fila abre el menú de la sesión: **Seleccionar**, **Cambiar nombre**, **Cambiar nombre de la carpeta**, **Fijar**, **Mover a carpeta**, **Mover al proyecto**, **Posponer**, **Dar por terminada**, **Archivar** y **Eliminar**, que antes pide confirmación.
- Para elegir varias sesiones, abre el **⋯** de una fila → **Seleccionar**, y luego toca las filas para añadirlas o quitarlas; la barra con **Archivar**, **Posponer**, los movimientos, **Dar por terminada** y **Eliminar** aparece en la parte superior del cajón. Un toque en una fila vuelve a abrirla cuando no hay ninguna seleccionada (consulta [Seleccionar varias sesiones](#select-several-sessions)).

### Los menús se abren como hojas

En un teléfono, las opciones que hay debajo del cuadro de mensaje de la página de inicio (Se ejecuta en, Modelo, Carpeta, Agente, Opciones) se abren como hojas desde la parte inferior de la pantalla, sin tapar el teclado. El campo de búsqueda de la hoja de carpetas espera hasta que lo toques, para que el teclado no cubra la lista.

### Escribir y enviar

- La página de inicio muestra tus seis últimas sesiones debajo del cuadro de mensaje, como **Recientes**; **Todas las sesiones** abre el panel.
- Enter inicia una nueva línea. Toca la flecha redonda para empezar una sesión o enviar un mensaje (con un teclado conectado, Ctrl+Enter o ⌘Enter también envía).
- En una sesión, el cuadro de mensaje muestra un chip con el modelo (y el esfuerzo y los permisos cuando no son los habituales). Abre una hoja con **Modelo**, **Esfuerzo**, **Permisos** y cuánto del espacio de la conversación se ha usado, con **Compactar**.
- Para citar parte de una respuesta o de tu propio mensaje, selecciónala: **Presupuesto** aparece justo debajo de la selección.
- **Detalles** se abre sobre la conversación, solo cuando lo pides.
- El cuadro de búsqueda llena la pantalla; **Cancelar** lo cierra.
- El botón de captura de pantalla solo está en las computadoras.

## Atajos de teclado

En un Mac, usa ⌘ donde esta tabla dice Ctrl, excepto en Ctrl+` y Ctrl+Space, que siguen siendo Ctrl.

| Teclas | Qué hace | Dónde |
| --- | --- | --- |
| Ctrl+K | Abre o cierra el cuadro de búsqueda | En cualquier lugar, excepto al escribir en un editor de código o en una terminal |
| Ctrl+B | Muestra u oculta la columna junto a la barra de iconos: la barra lateral, o la de Apps, Agentes, Ayuda o Configuración (la barra de iconos se mantiene) | En cualquier lugar de una computadora, excepto en un editor de código |
| Ctrl+` | Muestra u oculta el panel de la terminal en la parte inferior | En una computadora |
| Ctrl+P | Apertura rápida: salta a un archivo por una parte de su nombre, en la carpeta que muestra la página Archivos | En cualquier lugar |
| Ctrl+Z | Deshace un fijado, un cambio a «Dejar de fijar», un archivado, un desarchivado o una pausa, dentro de 8 segundos | Fuera de los campos de texto |
| Enter | Empieza la sesión o envía el mensaje | La página de inicio y el cuadro de mensaje (en un teléfono: una línea nueva) |
| Shift+Enter | Una línea nueva | El cuadro de mensaje |
| Ctrl+Enter | Mientras el agente trabaja: lo contrario de Enter (poner en cola en lugar de unirse al turno, o al revés). En un teléfono: envía | El cuadro de mensaje |
| Shift+Tab | Cambia al siguiente modo de permisos | El cuadro de mensaje, en la página de inicio o en una sesión |
| ↑ en un cuadro vacío | Recupera tus mensajes anteriores de esta sesión, uno por uno (↓ avanza de nuevo) | El cuadro de mensaje en una sesión |
| Ctrl+S | Aparta el borrador; en un cuadro vacío, lo recupera | El cuadro de mensaje en una sesión |
| @ | Muestra una lista de archivos de la carpeta de la sesión para señalar uno | El cuadro de mensaje |
| / al principio | Muestra una lista de los comandos y las habilidades del agente (Claude Code) | El cuadro de mensaje |
| ↑ ↓, Enter o Tab, Esc | Moverse por las listas de @ y /, insertar un elemento o cerrarlas | El cuadro de mensaje |
| Ctrl+F | Busca texto en los mensajes de esta sesión | En una sesión |
| Enter, Shift+Enter | Coincidencia anterior, coincidencia siguiente | La barra de búsqueda |
| 1 a 9 | Elige una opción de la pregunta que hizo el agente | Una tarjeta de pregunta, mientras ningún campo de texto tenga el teclado |
| F2 | Cambia el nombre de la sesión seleccionada | La lista de sesiones de la barra lateral |
| Ctrl+clic | Selecciona o deselecciona una sesión sin abrirla | La lista de sesiones de la barra lateral |
| Shift+clic, Ctrl+Shift+clic | Selecciona las filas desde la última seleccionada hasta esta; añade ese rango a lo seleccionado | La lista de sesiones de la barra lateral |
| Space | Selecciona o deselecciona la fila con el foco | La lista de sesiones de la barra lateral |
| Esc | Borra la selección de sesiones | La lista de sesiones de la barra lateral |
| ↑ ↓, Enter, Esc | Moverse, abrir, borrar y luego cerrar | El cuadro de búsqueda |
| ↑ ↓, Enter, Tab | Moverse, elegir, mostrar las carpetas que hay dentro | El menú de carpetas de la página de inicio |
| Ctrl+S | Guarda el archivo | El editor de archivos |
| Ctrl+Space, → | Muestra sugerencias de comandos; acepta la sugerencia en gris | Una terminal |

## Obtener ayuda

**Ayuda** en la barra de iconos (en el panel lateral en un teléfono) abre esta guía. En una ventana ancha tiene una columna del mismo tipo que la de la barra lateral: el logotipo y **Ocultar barra lateral** en una fila, luego **Inicio de Ayuda** y todos los temas, agrupados como los agrupa la primera página, cada uno con su icono y el abierto marcado. La primera página muestra entonces su cuadro, algunas preguntas que la gente suele hacer y **Lo que Hydor puede hacer** (más abajo). En una ventana más estrecha o en un teléfono, las tarjetas de la primera página abren los temas, y **Todos los temas** en la parte superior de un tema vuelve atrás; en una ventana ancha con la columna oculta, las tarjetas también están en la primera página. Escribe una pregunta o unas pocas palabras en el cuadro de su primera página:

- **Las secciones que coinciden** aparecen mientras escribes; haz clic en una para abrirla. El cuadro de búsqueda (Ctrl+K) también las encuentra. Mientras escribes, las preguntas y **Lo que Hydor puede hacer** se apartan.
- **Pulsa Enter**, o haz clic en **Preguntar**, y un agente responde en un panel junto a la guía, con enlaces al lugar correcto. También puede cambiar una configuración o preparar algo por ti, una vez que confirmes el cambio en una tarjeta. La respuesta es una sesión normal, con el agente y el modelo que elegiste por última vez en la página de inicio: haz más preguntas en el panel, o ábrela en su propia página con la flecha de la parte superior del panel.

Debajo del cuadro, la primera página tiene **Lo que Hydor puede hacer**, una tarjeta por cada cosa que la gente suele pasar por alto: **Traer desde ChatGPT o Claude**, **Apps**, **Crea tu propia app**, **Tarjetas de respuesta**, **Sugerencias de palabras**, **Documentos, diapositivas y hojas de cálculo**, **Investigación profunda**, **Trabajo que se ejecuta solo**, **Objetivos**, **Experimentos**, **En tu teléfono** y, en las apps de escritorio, **Un navegador propio**. Cada una tiene una línea sobre lo que hace y por dónde empezar: una petición como “Planifica 4 días en Lisboa en mayo” que va al cuadro de mensaje de la página de inicio (nunca se envía por ti, así que puedes cambiarla antes), o un botón que abre el lugar (**Abrir Traer desde otra app**, **Crear una app**, **Abrir la configuración**, **Abrir Experimentos**, **Usar en tu teléfono**, **Abrir el navegador**). **Cómo funciona** abre la sección de la guía sobre ello. La sección tiene una dirección propia, [Ayuda → Lo que Hydor puede hacer](/guide#what-hydor-can-do), que abren la última página del recorrido y «Lo que Hydor puede hacer» en el cuadro de búsqueda.

En una ventana estrecha o en un teléfono, **Preguntar a un agente**, arriba a la derecha, abre el mismo panel; también lo hace “Preguntar a un agente sobre la app” en el cuadro de búsqueda. Los temas se agrupan bajo el cuadro como tarjetas, o en la columna en una ventana ancha. En un tema, el cuadro de arriba a la derecha encuentra secciones y también pregunta a un agente. Cada tema abre sus secciones de una en una (**Abrir todo** las muestra todas) y termina con cosas que preguntar a un agente: haz clic en una para ponerla en el cuadro del panel, cámbiala si quieres y envíala.

- El recorrido de bienvenida te muestra la app y configura los agentes que quieres usar. Empieza con **Hacer el recorrido** en la parte superior de Ayuda, desde [Hacer el recorrido](/settings?s=general&find=Take%20the%20tour) en Configuración → App → General, o escribiendo "tour" en el cuadro de búsqueda. Todos ven un paso sobre lo que otros asistentes saben de ti. Si no hay nada de otro agente en esta computadora, es **¿Vienes de ChatGPT o Claude?**: explica cómo pedirles tus datos (la exportación que te envían por correo, un .zip: en ChatGPT, Configuración → Controles de datos → Exportar datos; en Claude, Configuración → Privacidad → Exportar datos), y **Trae lo que saben** abre [Traer](/guide/memory#bring-in-from-other-assistants) sobre el recorrido, para leerlo en las notas que elijas. Si Hydor encuentra en esta computadora la carpeta de otro agente que usaste antes (Claude Code, Codex u otro), el paso es **¿Vienes de otro agente?**: indica lo que encontró, menciona también la exportación, y el mismo botón trae lo que ese agente sabe de ti y las habilidades que creaste. **Siguiente** continúa sin hacerlo. Después de los pasos que muestran las herramientas de la barra lateral llega uno para **Apps**, con tres peticiones para probar, y la última página tiene **Ver lo que Hydor puede hacer**, que termina el recorrido y abre [Lo que Hydor puede hacer](/guide#what-hydor-can-do) en Ayuda. En una app de escritorio, cuando Hydor encuentra otros navegadores en esta computadora, sigue un paso más, **¿Traer tus marcadores y tu historial?**: enumera cada navegador con cuántos marcadores y páginas de historial tiene, y **Importar** junto a uno trae lo que esté activado, **Marcadores** e **Historial** (consulta [Traer marcadores](/guide/web#bring-in-bookmarks) e [Historial](/guide/web#history)); **Siguiente** continúa sin importar. En un Mac, mientras macOS impide que Hydor lea Safari, su fila tiene **Abrir Configuración del Sistema** en lugar de **Importar**; si Hydor tiene que reabrirse después de que lo permitas allí, el recorrido vuelve a este paso. Mientras otro navegador sea tu predeterminado, un paso más pregunta **¿Quieres que Hydor sea tu navegador predeterminado?**, con **Establecer como predeterminado** y **Omitir** (consulta [Establecer Hydor como tu navegador predeterminado](/guide/web#make-hydor-your-default-browser)). En una app de escritorio, un paso más pregunta **¿Usarlo también en tu teléfono?**: **Configurarlo** termina el recorrido en [Usar en tu teléfono](/settings?s=phone), y **Ahora no** continúa. Después, unos consejos señalan el resto de la app, una parte a la vez, la primera vez que llegas a cada una (consulta [Hacer el recorrido](/guide/app#take-the-tour)).
- **Notas de la versión** (en Configuración → App → General, o desde el cuadro de búsqueda) explican qué cambió en cada versión. Después de una actualización, se muestra una sola vez una nota de “Novedades”.
- Los agentes de la app también leen esta guía: pregunta en cualquier sesión “¿cómo hago…?” y puede responderte, o hacerlo por ti (consulta [Deja que los agentes manejen la app por ti](/guide/ask-agents)).

## Pregunta a un agente

- “¿Cuáles de mis sesiones están esperando una respuesta mía ahora mismo y qué necesita cada una?”
- “Empieza una sesión de Codex en ~/code/shop que haga pasar las pruebas del pago.”
- “Busca la sesión donde planeamos el viaje a Lisboa y fíjala.”
- “¿Por qué una sesión que espera a que se restablezca el uso sigue en Activas?”
- “Muestra mis sesiones en la barra lateral por día, sin los grupos de carpetas.”
- “Crea una carpeta llamada Viajes y pon en ella mis sesiones de Lisboa.”
- “Crea una carpeta llamada Revisiones dentro de mi proyecto Tesis y pon en ella esta sesión.”
- “Mueve mis sesiones de Lisboa al proyecto Viajes.”
- “Archiva todas mis sesiones de la semana pasada que ya estén terminadas, junto con sus subagentes.”
- “¿Cómo elijo varias sesiones en la barra lateral y las pospongo juntas?”
- “La próxima vez que abra la página de inicio, déjala configurada con Claude Code y el agente Investigador.”
- “Oculta las ideas para empezar que aparecen debajo del cuadro de mensaje en la página de inicio.”
- “¿Qué pasó mientras estuve fuera? ¿Falló algo?”
- “Marca como vistos todos los elementos de Mientras estabas fuera.”
- “¿Cuánto costaron mis sesiones de hoy a precios de la API?”
- “Haz que mi cuadro de búsqueda mire solo en mis sesiones y páginas.”
- “¿Puede el cuadro de búsqueda encontrar la página sobre hoteles de Lisboa que visité el mes pasado?” (en la app de escritorio: tu historial, marcadores y descargas, por sus palabras o por de qué tratan; los agentes no pueden verlos, solo los chats de IA que conservas)
- “Pon Configuración primero entre las herramientas de la parte inferior de mi barra de iconos.”
- “Pon Proyectos primero entre las secciones de mi barra de iconos.”
- “Pon mi proyecto Tesis primero entre los grupos de mi barra lateral.”
- “¿Cuáles de mis proyectos creó Hydor a partir de mis sesiones de Claude Code y Codex?”
- “¿Qué hay en mi bandeja de entrada?”
- “Configura la app para poder usarla en mi teléfono.”
- “¿Qué ejecuciones de Codex desde la terminal aparecen en la barra lateral?”
