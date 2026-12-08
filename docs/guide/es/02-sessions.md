# Sesiones

Una sesión es una conversación con un agente, en una carpeta: dices lo que quieres, el agente trabaja y tú sigues el avance, apruebas lo que quiere hacer y lo diriges. Este tema cubre todo lo relacionado con las sesiones: la página de inicio y sus opciones, lo que ves mientras un agente trabaja, cómo enviarle mensajes en pleno turno y todo lo que hay en el menú de una sesión, desde bifurcar y los objetivos hasta los worktrees y compartir.

![Una sesión en marcha: los pasos y las respuestas del agente, y una tarjeta que pide ejecutar un comando](images/sessions.webp)

## Empezar una sesión

**Nueva sesión**, en la parte superior de la barra lateral, abre la página de inicio. Escribe lo que quieres que se haga en el cuadro de mensaje, revisa la fila de opciones que hay debajo y pulsa Enter (o **Inicio**; en un teléfono, la flecha redonda). La página de la sesión se abre al instante, con tu mensaje y el agente trabajando en él (**Funcionando**). Si la sesión no puede empezar, su página explica por qué, y **Volver a la página de inicio** devuelve tu mensaje (y lo que adjuntaste) al cuadro.

Si la conexión se pierde antes de que la app responda (tu teléfono se durmió o cambió la red), la página muestra **Reconectando…** y, en cuanto puede, le pregunta a la app qué pasó con tu mensaje: la sesión se abre si llegó a empezar, y una sesión nunca empieza dos veces. Si la app sigue sin responder después de aproximadamente un minuto, la página dice **No se pudo acceder a la app**; **Reintentar** vuelve a preguntar una vez más.

Un momento después de empezar, la sesión recibe su título: unas pocas palabras sobre lo que pediste (“Fin de semana en Lisboa”, “Arreglar las pruebas del pago”), que el modelo auxiliar ([Configuración → Agentes → Modelos](/settings?s=models&find=Helper%20model)) escribe por su cuenta, sin que se muestre nada en la conversación. La barra lateral, el encabezado de la sesión y el cuadro de búsqueda lo muestran (en la barra lateral, sus palabras van apareciendo una tras otra en lugar de las de tu mensaje), y Claude Code y Codex también lo reciben, para sus propias listas. Mientras no llega, y cuando el modelo auxiliar no puede responder, se usa el comienzo de tu mensaje. Un título que tú le pones a la sesión con **Cambiar nombre** nunca se reemplaza. Si tu primer mensaje es demasiado vago para ponerle un buen nombre a la sesión (un enlace y nada más, “hola”, “continúa”, un error pegado sin palabras tuyas o menos de cuatro palabras), la sesión se nombra de nuevo, una sola vez, después de la primera respuesta del agente, a partir de tu mensaje y de esa respuesta: una pregunta corta más al modelo auxiliar, sin segundo intento. Un título que tú o el agente hayáis puesto entretanto se mantiene. Puedes decirle al modelo auxiliar con palabras cómo nombrar las sesiones (una fecha delante, un número de ticket, un idioma) en [**Reglas de títulos**](/settings?s=general&find=Title%20rules), y un proyecto puede añadir reglas propias (consulta [Configuración](/guide/projects#settings)); van con la primera y con la segunda pregunta. Una [sesión confidencial](#keep-a-session-confidential) se nombra solo a partir de sus primeras palabras o con un modelo auxiliar de este equipo, y nunca por segunda vez. La barra lateral muestra la sesión desde el momento en que la envías, al principio de **Activas** (**Iniciando**).

La fila bajo el cuadro de mensaje contiene **Se ejecuta en**, **Modelo**, **Carpeta** (o **Proyecto**), **Agente** y, al final, **Opciones**. En un teléfono, cada uno de ellos se abre como una hoja desde la parte inferior de la pantalla.

### Elegir el agente y su modelo

**Se ejecuta en** muestra todos los programas que puedes usar, uno junto a otro:

- **Claude Code**: el agente de Anthropic, con un plan de Claude o una clave de API.
- **Codex**: el agente de OpenAI, con un plan de ChatGPT o una clave de API.
- **Custom**: el agente propio de la app, para cualquier modelo: de OpenRouter, Ollama o vLLM. Consulta [Custom, el agente propio de la app](/guide/custom).
- Cualquier otro agente que hayas añadido y que hable ACP (Gemini CLI, OpenCode, Qwen Code, Goose…), con su comando debajo de su nombre.

Un Claude Code o Codex en el que no has iniciado sesión aparece atenuado en la lista, con **Sin configurar**: no se puede elegir, y **Configuración**, a su lado, abre [Configuración → Agentes → Cuentas](/settings?s=accounts), donde inicias sesión. Si en algún lugar ya estaba elegido, la elección se mantiene: **Se ejecuta en** lo muestra con un punto ámbar (**Sin configurar** al pasar el puntero por encima), una línea bajo el cuadro explica por qué, y no empieza nada hasta que inicies sesión o elijas otro. Hydor nunca lo cambia por otro programa en tu lugar. La primera vez, antes de que hayas elegido nada, **Se ejecuta en** es Claude Code si has iniciado sesión en él; si no, Codex; y si no, Custom.

Cuando **Se ejecuta en** es Custom y Custom todavía no tiene ningún modelo (no se ha agregado ninguno ni se ha iniciado sesión con un plan de Claude, ChatGPT o Grok), una línea debajo del cuadro lo indica y el mensaje no se puede enviar: **Agregar un modelo** abre [Configuración → Agentes → Modelos](/settings?s=models), y **Configurar Claude Code o Codex** abre [Configuración → Agentes → Cuentas](/settings?s=accounts).

Al final, **Modelos para Custom** abre [Configuración → Modelos](/settings?s=models) y **Añadir o administrar agentes** abre [Configuración → Más agentes](/settings?s=agents). Consulta [Agentes, cuentas y modelos](/guide/agents-models).

**Modelo** se abre en **Automático**: la sesión empieza con el modelo del nivel Mejor, su agente principal entrega partes claras a subagentes de niveles más económicos, y puede pasar por sí mismo al de Máximo cuando un problema resulta demasiado difícil (consulta [Niveles: un modelo para cada tipo de trabajo](/guide/agents-models#tiers-a-model-for-each-kind-of-job)). Debajo, el menú muestra solo los modelos propios del agente elegido, los de todas sus cuentas con sesión iniciada juntos. El modelo predeterminado del agente aparece marcado con “predeterminado”. Las versiones anteriores de un modelo esperan detrás de “2 modelos anteriores”; una lista larga tiene un campo **Buscar modelos** (Enter elige la primera coincidencia). Custom muestra los modelos que añadiste en Configuración → Modelos; otro agente ACP muestra los modelos que ofreció la última vez que se ejecutó, y el chip aparece una vez que se ha ejecutado.

### Elegir una carpeta, un proyecto o una nueva carpeta de tarea

El chip **Carpeta** indica dónde trabaja el agente. Su menú (“Proyecto o carpeta de trabajo”) tiene un campo, **Busca un proyecto o una carpeta, o escribe una ruta**, sobre dos listas cortas, cada fila con su ubicación:

- **Proyectos**: tus proyectos por nombre, los cinco con trabajo más reciente (y el elegido), cada uno con su carpeta. Al elegir uno, la carpeta pasa a ser la del propio proyecto, y también se aplican su agente y sus pautas para la sesión; el chip entonces dice **Proyecto** y muestra el nombre del proyecto. Un grupo de proyectos funciona igual, con todos sus proyectos. **Nueva**, al final del encabezado, crea un proyecto (sesiones, archivos y memoria juntos) y lo elige. Consulta [Proyectos y conocimiento](/guide/projects) y [Pautas de los agentes](/guide/guidelines).
- **Carpetas**: la carpeta en uso y las tres últimas que elegiste, cada una con la carpeta que la contiene. **Examinar**, al final del encabezado, muestra las carpetas de tu carpeta personal.
- **Nueva carpeta de tarea** (“una nueva en ~/Hydor”): una carpeta nueva para esta tarea, con un nombre formado por el día y unas pocas palabras de tu mensaje (como `2026-11-01-plan-trip-lisbon`), en `~/Hydor` a menos que definas otro lugar en [Carpetas de tarea](/settings?s=assistants&find=Task%20folders) (Configuración → Capacidades → Tus agentes).

La carpeta propia de un proyecto es el proyecto: el menú la muestra solo como el proyecto, y una sesión que empieza en ella trabaja en el proyecto, incluso cuando en la página de inicio se había elegido la carpeta y no el proyecto.

El menú se abre encima o debajo del chip, donde haya más espacio, y cabe sin necesidad de desplazarse: en una ventana pequeña muestra menos carpetas y luego menos proyectos, y una línea como “2 más” bajo los proyectos recupera el resto.

Escribe en el campo para encontrar más:

- Un nombre encuentra proyectos que coincidan, y carpetas entre las que usaste hace poco, en la carpeta en uso y en tu carpeta personal. La carpeta de un proyecto, encontrada por su nombre, aparece como el proyecto.
- Una ruta (`~/code/`, o `code/` desde tu carpeta personal) muestra las carpetas que hay allí, igual que **Examinar**. La flecha al final del campo sube una carpeta; la cruz, o Escape, vuelve a las listas.
- ↑ ↓ y Enter eligen. Tab, o la flecha al final de una fila, muestra las carpetas que contiene.

Cuando la carpeta está en un repositorio de git (y no has elegido una nueva carpeta de tarea), el menú termina con un interruptor: **Nuevo worktree desde main** (o la rama que esté activa), “Una rama nueva, en una copia del” repositorio. Con él activado, la sesión trabaja en una copia propia sobre una rama nueva; el chip dice “· nuevo worktree”. Consulta [Trabajar en un worktree](#work-in-a-worktree).

Que una sesión reciba por defecto una nueva carpeta de tarea depende del agente: la mayoría empieza en una a menos que elijas una carpeta; Programador trabaja en la carpeta que elijas, y un agente de un proyecto, en ese proyecto.

### Elegir un agente

**Agente** define como quién trabaja la sesión: **General** (hasta que elijas otro; en un proyecto que tiene un agente propio, ese agente), **Investigador**, **Redactor**, **Programador**, **Tutor**, **Planificador**, **Analista**, **Creador de apps**, o uno de los tuyos en **Tuyos** (los que funcionan en todas partes y los del proyecto elegido). Apunta a uno para leer qué hace y qué programa y modelo usa. Al elegir uno también pueden fijarse el programa, el modelo y los permisos que sugiere (el modelo de su nivel, cuando piensa con uno), y activarse sus cuentas conectadas. **Crear o cambiar agentes** abre la [página Agentes](/agents). Consulta [Agentes](/guide/agents).

### Opciones: esfuerzo, permisos y más

**Opciones** contiene el resto. Su chip dice “Opciones”, o nombra lo que fijaste distinto de lo habitual, por ejemplo “Esfuerzo alto · Planificar · Límite de $5,00”. En una computadora, su menú termina con un recordatorio: Shift+Tab en el cuadro de mensaje cambia los permisos.

- **Esfuerzo**: cuánto piensa el modelo. **Predeterminado** usa el propio del modelo; luego vienen los niveles que ofrece el modelo: **Bajo** (razonamiento rápido y ligero), **Media** (equilibrado), **Alto** (razonamiento más profundo), **Xhigh** (razonamiento muy profundo), **Máximo** (razonamiento máximo) y, en algunos modelos, **Minimalista**, **Ninguno** o **Ultra**. Custom lo ofrece para un modelo de tu plan de Claude, ChatGPT o Grok (los esfuerzos que su programa indica para él), para un [modelo de OpenRouter](/guide/agents-models#effort-for-openrouter-models) que razona (donde **Predeterminado** es medio) y para un [modelo de un endpoint](/guide/agents-models#other-openai-compatible-endpoints) que razona (Bajo, Media y Alto, o los niveles que le definas); otros agentes ACP lo ofrecen cuando indican niveles, y los modelos sin niveles no lo tienen.
- **Permisos**: lo que el agente puede hacer sin preguntarte antes. Cada agente tiene sus propios modos; consulta [Qué significa cada modo de permisos](#what-each-permissions-mode-means). Shift+Tab en el cuadro de mensaje pasa al siguiente. Cambiar los permisos se aplica de inmediato —permitiendo que las tarjetas de aprobación abiertas sigan adelante cuando el nuevo modo lo permite— y también actualiza los subagentes de Hydor actuales y futuros de la sesión.
- **Cuenta**: solo cuando el agente tiene dos o más cuentas entre las que elegir (Claude Code, Codex o Grok Build, con otra añadida en [Configuración → Agentes → Cuentas](/settings?s=accounts&find=Accounts)). **Automático** (“La que tenga más uso disponible”), la primera fila y la opción predeterminada, empieza la sesión en una cuenta con sesión iniciada que tenga uso disponible, primero la menos usada. Elige una cuenta en su lugar, y las sesiones nuevas empezarán en ella mientras pueda aceptarlas; cada una tiene una línea que indica cuánto se ha usado. **Administrar cuentas** abre Configuración.
- **Confidencial**, un interruptor con un candado (“Solo modelos de esta computadora. Nada sale de ella.”): para un artículo que revisas, datos de pacientes o el código de un cliente. **Se ejecuta en** pasa a **Custom** y **Modelo** al mejor modelo instalado aquí. Consulta [Mantener una sesión confidencial](#keep-a-session-confidential).
- **Memoria**: solo mientras la memoria esté activada en Configuración. **Activado** usa y añade lo que los agentes recuerdan; **Desactivada para esta sesión** empieza desde cero y no conserva nada de ella. Consulta [Memoria](/guide/memory).
- **Límite de gasto**: lo máximo que puede gastar esta sesión, a precios de API. Escribe una cantidad y pulsa **Fijar**, o elige $1, $5, $10 o $25; **Sin tope** lo quita. La sesión se detiene en el límite hasta que lo subas, y te pregunta por el camino, al 50 % y al 80 % del límite, salvo que lo cambies. Consulta [Uso, límites y costos](/guide/usage#cap-what-a-session-spends).
- **Reglas**: cuántas reglas alcanzan a la sesión («2 reglas», o **Ninguno**) y si este agente no puede aplicar algunas aquí. Abre las reglas de la sesión, donde añades las suyas y pruebas un paso. Consulta [Reglas: lo que pueden hacer los agentes](#rules-what-agents-may-do).
- **Enjambre**: **Desactivado**; **Enjambre**: un agente líder divide la tarea en ángulos de ataque y pone en marcha un miembro para cada uno, con tantos trabajando a la vez como permita **Tamaño del enjambre** ([Configuración → Capacidades → Subagentes](/settings?s=children&find=Swarm%20size)). Los miembros comparten lo que encuentran en un tablero y se envían mensajes entre sí. Es para problemas difíciles; cuesta varias veces lo que cuesta un solo agente. O **Campaña** (“Un gran cambio en partes, cada una en un worktree”): el líder divide un gran cambio en partes, cada miembro hace una en su propia rama con sus pruebas, y el líder las fusiona; la carpeta debe ser un repositorio de git (consulta [Campañas](/guide/engineering#campaigns-a-big-change-in-many-parts)).
- **Investigación**: **Desactivado**, o **Investigación profunda**: el agente planifica las búsquedas, envía investigadores a cada parte, comprueba las afirmaciones clave con dos fuentes y entrega un informe con citas. Define **Investigadores a la vez** (de 1 a 8), **Rondas** (de 1 a 5), **Búsquedas en total** (de 10 a 500) y **El informe** (**Página** o **Word**).
- **Objetivo**: **Desactivado** (“El agente trabaja hasta que cree haber terminado”), o **Hasta terminar** (el chip de Opciones entonces dice “Modo objetivo”) (“Trabaja ronda tras ronda hasta que se cumplan las comprobaciones que aceptes”): tu primer mensaje es el objetivo, el agente primero averigua cómo comprobarlo y te lo muestra, y no empieza nada antes de que estés de acuerdo. En **Cuánto te pregunta** elige con qué frecuencia te pregunta qué camino seguir. Funciona con todos los agentes, consume muchos turnos y se detiene en los límites que aceptes (rondas, dinero, tiempo). Consulta [Objetivos](/guide/goals).
- **Arena**: **Desactivado**, o **Comparar modelos**: el mismo mensaje también se envía a uno o dos modelos más que marques (un campo **Buscar un modelo** ayuda en una lista larga), cada uno en su propia sesión en la misma carpeta. Comparas las respuestas y te quedas con la mejor; las demás se archivan. En un repositorio de git, activa **Nuevo worktree** en el menú de carpeta para que cada modelo trabaje en su propia copia.

Enjambre (o una campaña) e investigación profunda dirigen subagentes de Hydor, así que activar uno desactiva el otro. **Objetivo** se combina con un enjambre (su responsable tiene el objetivo: [Un objetivo para un enjambre](/guide/goals#a-goal-for-a-swarm)), pero no con una campaña, la investigación profunda ni la arena: activar **Objetivo** desactiva estas, activar una de ellas desactiva el objetivo, y una sesión que dirige una de ellas no puede tener un objetivo (su menú no tiene **Establecer un objetivo**). **Confidencial** desactiva Enjambre, la investigación profunda y la arena, y activar uno de ellos desactiva Confidencial (un objetivo sí puede ejecutarse en una sesión confidencial). El enjambre, la investigación profunda, la arena y un objetivo no se conservan para la siguiente sesión, porque cuestan más; los números de la investigación y los modelos de la arena que elegiste se conservan en este navegador para cuando vuelvas a activarlos. Consulta [Investigación profunda, segundas opiniones y varios agentes](/guide/research).

### Qué significa cada modo de permisos

**Claude Code**

| Modo | Qué puede hacer el agente |
| --- | --- |
| Preguntar (su modo predeterminado) | Pregunta antes de hacer ediciones y de ejecutar comandos que no están permitidos en su configuración |
| Aceptar ediciones | Edita archivos libremente, pregunta antes de otros comandos |
| Automático | Una comprobación de seguridad aprueba las acciones rutinarias y te consulta las arriesgadas |
| Planificar | Solo lee y planifica, y luego propone un plan para que lo apruebes |
| Omitir | Nunca pregunta (acceso total) |

**Codex**

| Modo | Qué puede hacer el agente |
| --- | --- |
| Planificar | Conversa y planifica primero; puede hacerte preguntas para aclarar |
| Solo lectura | Lee archivos y responde; pregunta antes de cambiar cualquier cosa |
| Automático (su modo predeterminado) | Edita archivos y ejecuta comandos en su carpeta; pregunta para ir más allá |
| Revisión automática | Como Automático, pero un agente revisor responde a sus solicitudes de aprobación |
| Acceso total | Sin sandbox y sin aprobaciones |

Dentro de Docker, el sandbox propio de Codex no puede iniciarse, así que **Acceso total** es el modo predeterminado allí y el menú explica por qué.

**Custom**

| Modo | Qué puede hacer el agente |
| --- | --- |
| Preguntar (su modo predeterminado) | Pregunta antes de editar archivos y antes de ejecutar comandos; mirar alrededor se ejecuta libremente |
| Aceptar ediciones | Edita archivos de la carpeta libremente, pregunta antes de ejecutar comandos |
| Automático | Los pasos rutinarios siguen adelante; una comprobación rápida te consulta los arriesgados |
| Acceso total | Ejecuta herramientas y comandos sin solicitudes de aprobación ni el sandbox de comandos, con los permisos de la cuenta de tu computadora |
| Planificar | Solo lee y planifica: sin ediciones, sin comandos |

Fuera de Acceso total, Custom te pregunta antes de ejecutar comandos arriesgados. En Preguntar, Aceptar ediciones y Planificar también pregunta antes de leer o cambiar archivos fuera de la carpeta, o archivos que contienen claves o contraseñas; en Automático, la comprobación rápida los evalúa primero. Consulta [Custom, el agente propio de la app](/guide/custom).

**Antigravity CLI**

| Modo | Qué puede hacer el agente |
| --- | --- |
| Preguntar (su modo predeterminado) | Pregunta antes de editar y de ejecutar comandos, y antes de leer fuera de la carpeta, según su propia configuración |
| Aceptar ediciones | Edita archivos de la carpeta libremente, pregunta antes de ejecutar comandos |
| Automático | Los pasos rutinarios siguen adelante; una comprobación rápida te consulta los arriesgados |
| Planificar | Planifica primero y espera tu visto bueno |
| Omitir | Nunca pregunta (acceso total) |

**Grok Build** tiene los mismos modos **Preguntar**, **Aceptar ediciones** y **Omitir**. Planifica por sí mismo cuando ve que lo necesita, así que no hay un modo **Planificar** que elegir, y tampoco tiene **Automático**.

Ninguno de los dos programas ofrece a otras apps un modo que nunca pregunte, así que en **Omitir** Hydor responde él mismo a sus solicitudes, cada una con un sí; una pregunta para ti sigue mostrándose. Puedes cambiar en cualquier momento, también en mitad de un turno: **Omitir** deja seguir a un paso que espera en una tarjeta, y con cualquier otro modo el siguiente vuelve a preguntar. **Automático** es el propio de Antigravity CLI donde lo ofrece (necesita que su sandbox de terminal funcione en esta computadora). En el resto de casos es el de Hydor: se rige por [las reglas y la comprobación rápida del modo automático de Custom](/guide/custom#auto-mode), y lo que eso detendría sin más se convierte en una tarjeta para ti.

**Otros agentes ACP** ofrecen sus propios modos, que se muestran una vez que el agente se ha ejecutado.

### Mantener una sesión confidencial

Algunos trabajos no deben salir de tu computadora: un artículo que te enviaron para revisar (la mayoría de las conferencias y revistas prohíben entregar un manuscrito a una IA en línea), registros de pacientes o clientes, o el código de una empresa en el que trabajas bajo acuerdo. Una sesión confidencial se ejecuta con un modelo de esta computadora, y nada de ella se envía a ningún sitio.

1. En la página de inicio, abre **Opciones** y activa **Confidencial** (“Solo modelos de esta computadora. Nada sale de ella.”). Su chip entonces dice “Confidencial”.
2. **Se ejecuta en** pasa a **Custom** y **Modelo** al mejor modelo instalado aquí; mientras está activado, sus menús ofrecen solo esos. Si todavía no hay ninguno, lo dice: [Configuración → Agentes → Modelos](/settings?s=models) instala con un clic los que se sugieren para esta computadora.
3. Escribe lo que quieres, adjunta el artículo o elige su carpeta, y pulsa Enter. Por ejemplo: “Revisa el manuscrito adjunto como revisor de NeurIPS: resumen, puntos fuertes, puntos débiles, preguntas para los autores y una puntuación.”

Los modelos de esta computadora son los de Ollama y vLLM instalados aquí, y los endpoints cuya dirección es esta computadora o tu red privada: `localhost`, `127.0.0.1`, `::1`, `10.…`, `192.168.…`, `172.16.…` a `172.31.…`, o un nombre que termine en `.local` (consulta [Conectar Ollama, vLLM u otro endpoint](/guide/agents-models#connect-ollama-vllm-or-another-endpoint)). Los modelos en la nube de Ollama, cuyos nombres terminan en “cloud”, se ejecutan en ollama.com y no cuentan. La página de inicio mantiene el interruptor activado para tus siguientes sesiones hasta que lo desactives.

Una sesión confidencial tiene un candado junto a su título, en su encabezado y en la barra lateral, y su cuadro de mensaje tiene un tranquilo borde verde; una línea sobre el cuadro explica qué significa eso hasta que la cierres. Haz clic en el candado para ver qué está activado y qué no.

- **Desactivado**: la búsqueda web y las páginas web, el navegador y tu pantalla, las apps conectadas y tus claves, las apps, la publicación, las tareas programadas, crear, encontrar o editar imágenes, dibujos, gráficos, videos o sonido, los modelos de fuera (investigación profunda, enjambre y arena; una [segunda opinión](/guide/research) solo puede venir de un modelo de otro fabricante que esté en esta computadora), pasar la conversación a otro agente, guardar cualquier cosa en la memoria y exportar una página como archivo (expórtala tú mismo desde la página).
- **Comandos sin red**: los comandos del agente se ejecutan sin conexión a la red, en todos los modos de permisos, de modo que no se puede descargar, instalar desde internet, enviar (push) ni transmitir nada. Donde eso no se puede lograr (Windows, algunos contenedores), cada comando te pregunta primero, sea cual sea el modo, y la nota del candado lo indica.
- **Sigue activado**: los archivos de la carpeta, los documentos (leídos en esta computadora), las páginas, imágenes y archivos que conservaste, la búsqueda en los [chats de IA que conservas](/guide/web#ai-chat-sites), las capturas de pantalla que te muestra desde archivos, el conocimiento compartido, tus notas de memoria y tu perfil (se leen, nunca se les añade nada), los subagentes de Hydor, que también son confidenciales, y las UI de respuesta (sin imágenes ni mapas de la web).
- **Nada se envía sobre ella**: su título lo escribe el modelo auxiliar cuando se ejecuta en esta computadora, o si no, sale de las primeras palabras de tu mensaje; las notificaciones dicen solo “Una sesión confidencial” y si terminó, te necesita o falló; no hay enlace de solo lectura, ni pull request desde su menú, ni automatización ni app creada a partir de ella; los agentes de otras sesiones y los agentes de otros lugares no pueden leerla; sus respuestas no muestran imágenes de la web, y las páginas que muestra no cargan nada de ningún sitio (así que un gráfico que necesite una biblioteca de la web no se dibujará); el dictado funciona solo con reconocimiento de voz en esta computadora ([Configuración → Capacidades → Voz](/settings?s=voice)), y las respuestas se leen en voz alta solo con una voz de tu dispositivo.
- **Sigue siendo confidencial**: las bifurcaciones y **Editar desde aquí** también son confidenciales, y no se puede desactivar, de modo que lo que se dijo se queda donde está. Para un trabajo que pueda salir de la computadora, empieza una nueva sesión.

Lo que no puede prometer: Hydor comprueba dónde está el servidor de un modelo, no lo que ese servidor hace, así que un endpoint que configures en tu red y que reenvíe las solicitudes a un servicio en línea sigue estando en línea. Lo que copies de la sesión, o abras o envíes tú mismo desde otro lugar (un enlace en una respuesta, una página que creó abierta desde los archivos del proyecto, un push desde la página de Git), es cosa tuya vigilarlo, y también lo que leas de ella en otro dispositivo: las páginas de la app viajan hasta él como siempre (por tu túnel, si usas uno).

### Adjuntar archivos, señalar archivos, usar comandos

- **Adjuntar archivos** (el **+** a la izquierda de la fila inferior del cuadro), suelta archivos sobre el cuadro de mensaje, o pega imágenes y archivos en él. Un mensaje admite hasta 25 MB de archivos. Las imágenes (PNG, JPEG, GIF, WebP) llegan al modelo como imágenes, hasta 8 por mensaje; los demás archivos (hasta 20) se guardan en esta computadora y se enumeran al final de tu mensaje, para que el agente los abra. Quita uno con su × antes de enviar. Los archivos que has adjuntado esperan en el cuadro hasta que los envíes, incluso si vas a otra página (recargar la página los borra).
- **Adjuntar una captura de pantalla** (en el mismo menú **+**, en computadoras; donde el navegador no puede tomar una, el **+** es un clip que adjunta archivos): tu navegador te pregunta qué pantalla, ventana o pestaña, y se adjunta una imagen de ella.
- **@**: escribe @ y parte del nombre de un archivo para ver una lista de los archivos coincidentes de la carpeta; ↑ ↓ para moverte, Enter o Tab para insertarlo, Esc para cerrar.
- **/**: al comienzo mismo del mensaje, / muestra los comandos y las habilidades del agente (los de Claude Code), con lo que hace cada uno.
- El micrófono (dictar tu mensaje) y los auriculares (modo de voz manos libres) están junto al botón de enviar cuando tu navegador o esta computadora pueden reconocer voz. Consulta [Documentos, imágenes, videos y voz](/guide/documents-voice).

### Qué recuerda la página de inicio

La página de inicio conserva tus elecciones para cada lugar en el que trabajas: cada proyecto, cada carpeta y **Nueva carpeta de tarea**, en todos tus dispositivos. Un lugar conserva su **Se ejecuta en** (el programa), el **Modelo** de cada programa y, en **Opciones**, su **Esfuerzo** y **Permisos**, el **Agente**, la **Memoria**, el **Límite de gasto**, **Confidencial** y el interruptor **Nuevo worktree**. La cuenta (**Opciones → Cuenta**) no se conserva por lugar: sigue en **Automático**, o es la que elegiste, en todas partes. Al elegir un programa en un lugar, vuelve lo que usaste por última vez con él allí.

Un lugar conserva sus elecciones cuando cambias una de ellas allí o empiezas una sesión allí; mirar un lugar sin más no conserva nada. Elige un lugar en el chip **Carpeta** (un proyecto, una carpeta o **Nueva carpeta de tarea**) y el cuadro se abre con las elecciones de ese lugar, mientras lo que has escrito y adjuntado se queda en él. Empezar desde un proyecto (**Nueva sesión** en su tarjeta o su página, o el proyecto en la barra lateral) abre la página de inicio con las elecciones de ese proyecto, y **Nueva sesión en esta carpeta** en una carpeta (en Archivos o en la barra lateral) la abre con las elecciones de esa carpeta. La página se abre en el último lugar que elegiste.

Un lugar donde todavía no has elegido ni empezado nada se abre con los valores predeterminados: el agente es **General**, o el agente propio del proyecto cuando el proyecto tiene uno (y se aplica lo que ese agente sugiere, igual que cuando lo eliges: su programa, el modelo de su nivel y sus permisos); el **Modelo** es **Automático** donde se ofrece, o si no, el predeterminado del programa; el **Esfuerzo** y los **Permisos** son los habituales del programa; la memoria está activada; no hay límite de gasto; **Confidencial** y **Nuevo worktree** están desactivados. **Se ejecuta en** sigue siendo el programa que usaste por última vez (la primera vez: Claude Code si has iniciado sesión en él; si no, Codex; y si no, Custom). El lugar que habías elegido por última vez antes de que se añadiera esto conserva las elecciones que tenías.

Un enlace a la página de inicio puede rellenarla, por ejemplo `/?prompt=Summarize%20my%20notes&agent=codex`; se pueden añadir `model=`, `cwd=` (la ruta de una carpeta), `assistant=` (el id de un agente, como `app-builder`, que también elige el programa, el modelo y los permisos que sugiere, a menos que el enlace nombre un programa o un modelo) y `confidential=1` (Confidencial activado). Solo rellena el cuadro y las opciones; nunca empieza nada por sí mismo. Los caracteres invisibles se eliminan de un mensaje enlazado, con un aviso.

Lo que escribes en el cuadro espera allí mientras vas a otras páginas: el mensaje, los archivos que adjuntas, las opciones solo para esta tarea (**Enjambre**, **Investigación profunda**, **Arena**, **Pautas** para esta sesión) y la carpeta en la que lo abrió un enlace o **Nueva sesión de agente aquí**. El cuadro se vacía cuando empieza la sesión: mientras el agente arranca, la flecha de **Inicio** sigue subiendo; luego la página de inicio se convierte en la sesión, con el cuadro bajando a su lugar en la parte inferior y lo que escribiste subiendo como tu primer mensaje. El mensaje y esas opciones se conservan en este navegador, así que siguen ahí después de recargar; los archivos adjuntos no.

## Seguir el trabajo en una sesión

### El encabezado

En la parte superior de una sesión:

- el icono del agente y el título (haz doble clic en él para cambiarle el nombre), y un candado si es una [sesión confidencial](#keep-a-session-confidential);
- un estado: **Funcionando**, **Te necesita**, **Listo**, **Iniciando**, **Creando memoria**, **Deteniendo**, o “Abrir en VS Code” para una sesión que se ejecuta en otro lugar; cuando su agente ya no se está ejecutando, cómo terminó el trabajo: **Hecho** cuando terminó su último turno (con “· 2 archivos creados” o “· 3 archivos modificados” si creó o modificó archivos), **Detenidas** cuando la detuviste tú o se interrumpió antes de terminar, **Fallido** cuando terminó con un error. Apunta con el cursor al estado para ver qué hacer a continuación;
- la carpeta (haz clic en ella para explorarla en Archivos), una insignia de pull request, la cuenta cuando se ejecuta con una cuenta añadida y, en pantallas más anchas, la rama de git y el modelo;
- un botón para lo que puedes hacer ahora: **Detener** mientras se ejecuta un turno, **Reanudar** cuando el agente no se está ejecutando (después de **Detenidas** o **Fallido**; más discreto después de **Hecho**, ya que un mensaje en el cuadro continúa la sesión de todos modos), o **Continuar aquí** para una sesión de Claude Code abierta en VS Code o en una terminal;
- **Detalles** (que muestra las líneas añadidas y eliminadas cuando hay archivos modificados), que abre [el panel de detalles](#the-details-panel-changes-commands-and-info);
- mientras la conversación está [ampliada](#zoom-in-and-full-screen), **− 125% +** con el nivel en el que está;
- el menú de la sesión (⋯): consulta [Todo lo que hay en el menú de la sesión](#everything-in-the-sessions-menu).

### Turnos, pasos y respuestas

La conversación se lee como un chat. Cada turno es tu mensaje, el trabajo del agente y la respuesta con la que termina:

- **Tu mensaje** aparece a la derecha, con sus imágenes y archivos adjuntos, en cuanto lo envías, antes de que el agente lo reciba: el agente aparece trabajando debajo y el cuadro de mensaje queda libre para el siguiente. Si no se envía (sin conexión, un límite de gasto alcanzado), desaparece y vuelve al cuadro de mensaje, con un aviso que explica el motivo. Uno largo se pliega a sus primeras líneas; **Mostrar más** lo abre.
- **El trabajo** queda bajo una línea que lo resume: “Trabajó 2m 10s · 3 comandos”, “Pensó”, “Detenido tras 40s” o “Falló tras 5s”, con lo que costó el turno a la derecha (“≈ $0,12”): haz clic en ella para ver el [tiempo y costo](/guide/sessions#a-turns-time-and-cost) del turno. En un plan (Claude Code, Codex) es lo que costarían sus tokens a precios de API, no lo que pagas; si no se conoce el precio del modelo, se muestran los tokens en su lugar. Mientras el turno se ejecuta, la línea dice “Funcionando · 1m 2s” (o “Esperándote”) y el esquema del trabajo crece a medida que ocurre; después de turnos anteriores añade cuánto ha trabajado la sesión en total, todos sus turnos juntos: “Funcionando · 1m 2s (47m)”. Un turno terminado pliega su trabajo; haz clic en la línea para abrirlo.
- **El esquema del trabajo**: cada nota breve que el agente escribe entre sus pasos (lo que encontró, lo que hará a continuación) inicia una parte, y los pasos que da después van dentro de ella. Una parte terminada es una sola línea con una marca de verificación: la nota en pocas palabras (“Ejecutar primero las pruebas del pago para ver qué falla”, “Aplicar primero el descuento y redondear una sola vez”), cuántos pasos dio y las líneas que cambió. Haz clic en ella para ver la nota completa y cada paso. La parte en curso muestra la nota del agente completa y, debajo, el paso que se está dando ahora, como “Editando total.ts · 4 s”; haz clic en esa línea para ver los pasos de la parte hasta ahora. Los pasos dados antes de la primera nota del agente forman una parte con un nombre según lo que hicieron (“Ejecutó 3 comandos, leyó 2 archivos”). Un turno largo muestra sus últimas partes; **Mostrar 12 partes anteriores** muestra el resto.
- Los **Pasos** se nombran con palabras sencillas: “Ejecutar las pruebas”, “Leer index.ts”, “Búsqueda en la web”, con el comando en sí en letra más discreta. Haz clic en uno para ver lo que hizo. Claude Code ejecuta por su cuenta un comando u otro paso que cambia cosas; los pasos propios de Hydor que el agente pidió después de él en el mismo mensaje (búsquedas en la web, lectura de páginas…) esperan hasta que este termine. Un paso así muestra **Esperando** en lugar de su reloj, de forma discreta, hasta que realmente empieza; entonces su reloj cuenta desde ese momento, y un paso terminado muestra el tiempo que realmente tardó. La línea del esquema para el paso en curso nombra el paso que de verdad se está ejecutando.
- Los **pensamientos** aparecen como “Pensó durante 12s” con su primer encabezado; haz clic para leerlos.
- **La respuesta** es lo que el agente escribió después de su último paso. Las páginas que el agente mostró van con ella. Mientras el agente trabaja, una nota breve que escribe después de su último paso aparece en el esquema, como la parte en curso; si el turno termina ahí, se convierte en la respuesta.
- **Lo que no funcionó**: cuando un agente intenta mostrarte algo (capturas de pantalla, archivos, una página, un documento que guarda) y no funciona, lee el motivo y casi siempre lo intenta de nuevo. El intento es uno de sus pasos, marcado en rojo, como “No se pudieron mostrar las capturas de pantalla”; haz clic en él para ver qué pidió y qué recibió. Solo si el turno termina sin que funcione, esa línea aparece junto a la respuesta. Si un agente le pide algo a Hydor con palabras algo distintas de las que Hydor espera, se le entiende igualmente, así que la mayoría de estos casos nunca fallan.
- **Respuestas entre pasos**: lo que el agente escribe entre sus pasos y se lee como una respuesta (su respuesta a un mensaje que enviaste mientras trabajaba, o lo que encontró antes de seguir, en varios párrafos, una lista o una tabla) también aparece como respuesta, en su lugar, sin plegarse dentro del trabajo. El trabajo anterior y el posterior quedan cada uno bajo su propia línea, como “Trabajó 20s · 2 comandos”.
- **Archivos modificados**: bajo la respuesta, un chip indica cuántos archivos modificó el turno, con las líneas añadidas y eliminadas. Haz clic en él para ver la lista y luego en un archivo para ver su diff (si es un solo archivo, su diff se abre enseguida); **Abrir archivo** lo abre. Si son más de cinco, el resto se pliega tras “Mostrar 3 archivos más”. Los chips de los commits y de la memoria del turno están en la misma línea, a su lado, y cada uno se abre debajo de esa línea.
- **Documentos creados**: bajo la respuesta, los documentos que el agente creó o modificó en el turno (PDF, Word, Excel, PowerPoint, LaTeX, cuadernos, Markdown y más) aparecen como tarjetas marcadas como **Nueva** o **Actualizada**, los haya entregado o no, y los nombres de archivo y las rutas en la respuesta son enlaces que abren el archivo en una ventana sobre la conversación ([Documentos que creó o modificó](/guide/documents-voice#documents-it-made-or-changed-and-file-names-in-its-reply)). En una pantalla ancha, cuando el turno creó o modificó uno solo, también se abre al lado de la conversación.
- **Commits**: cuando el agente hizo commits en el turno, un chip bajo la respuesta lo indica: **Commit hecho** · el título del commit, o “3 commits” con las ramas, y las líneas añadidas y eliminadas. Haz clic en él (si hay varios, luego en un commit) para leer el mensaje completo, quién lo hizo y cuándo, su hash (haz clic para copiarlo) y cada archivo que modificó con su diff. **Abrir en Git** lo abre en el repositorio de la sesión, en la [página de Git](/git). Un commit que el agente modificó o descartó con un rebase en el mismo turno no aparece.

El agente también puede llevar una lista de comprobación (**Plan** o **Pendientes**, con cuántos están hechos), que se va marcando a medida que trabaja. Las notas de la app siguen al turno al que se refieren: lo que la memoria guardó, una segunda opinión, un límite de gasto alcanzado o un punto de control superado, un cambio a un modelo más barato, la tarjeta de los subagentes que inició un turno. Los mensajes de otras sesiones aparecen como “De …”, la respuesta de un subagente (de Hydor, de Claude Code o de Codex) como “Respuesta de …” (haz clic para leerla), y la ejecución de una tarea programada empieza con una línea que nombra la tarea.

Unas líneas de día (“Ayer”, “Hoy”) separan los días; una conversación toda de hoy no las tiene. Los mensajes más antiguos se cargan al desplazarte hacia arriba, o con **Mostrar mensajes anteriores**. Los mensajes y respuestas nuevos entran al final de la conversación, sin dejar espacio vacío debajo. Cuando una respuesta es lo bastante larga para llenar la pantalla, la vista se detiene en su primera línea y se queda ahí mientras crece, así que lees una respuesta larga desde el principio; una corta simplemente queda bajo lo anterior. Si te desplazas hacia arriba mientras el agente trabaja, la vista se queda donde estás; **Último** te lleva de vuelta al final, y también aparece mientras una respuesta sigue escribiéndose debajo de la pantalla.

Bajo cada respuesta terminada están **Copiar mensaje**, **Bifurcar desde esta respuesta** y **Leer en voz alta**. **Bifurcar desde esta respuesta** funciona en cualquier respuesta de Claude Code, y en la última respuesta de un turno terminado para Codex y Custom, ya que estos bifurcan un turno completo. Bajo la última respuesta de un turno en el que el agente usó una herramienta o mostró una tarjeta, **Hacer esto de nuevo…** (las flechas circulares) repite ese trabajo sin que tengas que pedirlo otra vez: **Convertir en app** crea el borrador de una app a partir del turno, con tus correcciones durante el proceso incluidas en su tarea y sus tarjetas como respuesta ([A partir de una sesión que salió bien](/guide/apps#make-your-own-app)), y **Ejecutar cada…** abre una nueva [tarea programada](/guide/tasks) con lo que pediste. No está en una sesión confidencial. Bajo cada uno de tus propios mensajes, **Copiar mensaje**, **Editar desde aquí** y la hora de envío se muestran siempre, no solo al pasar el cursor.

### El tiempo y el costo de un turno

El costo a la derecha de la línea de un turno terminado (“≈ $0,12”, o los tokens cuando no se conoce el precio del modelo) abre **Tiempo y costo**, para ver por qué un turno tardó mucho o costó mucho:

- **Duración**: una barra de adónde fue el tiempo del turno, cada parte con su porcentaje y su duración: **El modelo** (leer lo que recibió, pensar y escribir), **Comandos**, **Lectura y edición de archivos**, **La web**, **Otros pasos** (subagentes, herramientas de las apps conectadas), **Esperándote** (aprobaciones, preguntas y formularios, desde que llegó cada tarjeta hasta que respondiste) y **El resto** (el inicio y el tiempo entre pasos). Los pasos que se ejecutaron en paralelo cuentan una sola vez. Debajo, “Primera respuesta o paso tras 3 s”: lo pronto que empezó el agente.
- **Tokens**: **Leído de nuevo**; **Escrito en la caché** (leído de nuevo y conservado por el proveedor del modelo, de modo que la siguiente solicitud lo lee por menos); **Leído de la caché**, con su porcentaje de todo lo leído; y **Escrito** (respuestas, pensamientos y pasos).
- **Costo**: el costo del turno y, cuando se conoce el precio del modelo, el de cada tipo, con “La caché ahorró unos $0,80.”. En un plan (Claude Code y Codex, salvo que una sesión se ejecute con crédito de API) dice “A precios de API: en un plan pagas la tarifa de tu plan”. Si no se conoce el precio del modelo, dice que su costo no se contabiliza.

Los turnos de Claude Code indican el tiempo propio del modelo y la primera respuesta; en otros agentes, la parte del modelo es su razonamiento. El costo y este panel se muestran en pantallas más anchas.

### Matemáticas, diagramas, figuras e imágenes en las respuestas

Los agentes escriben sus respuestas para esta app, no para una terminal, así que una respuesta puede contener más que texto. Todos los agentes saben hacerlo y usan esto por sí solos cuando aclara una respuesta:

- **Formato**: encabezados, listas, tablas, negrita y código, dispuestos para leerse bien. Un bloque de código tiene **Ajustar líneas** en su barra (junto a **Pantalla completa** y **Copiar**): si está activado, sus líneas largas se cortan en el borde en lugar de salirse hacia un lado; se aplica a cada bloque por separado y se restablece al recargar.
- **Matemáticas**: ecuaciones dibujadas como en un libro de texto, dentro de una frase o aparte en su propia línea, y ecuaciones químicas (2H₂ + O₂ → 2H₂O). Los números entre pares de signos de dólar (`$1$`, `$0$`) también son matemáticas; los precios normales como $4,70 siguen siendo dinero.
- **Diagramas**: diagramas de flujo, de secuencia y de estados, líneas de tiempo, mapas mentales, diagramas de Gantt y gráficos circulares, dibujados con los colores de la app, claros u oscuros. La barra sobre uno tiene **Mostrar el código** (lo que escribió el agente; el mismo botón vuelve a mostrar el diagrama), **Guardar como imagen (SVG)**, **Pantalla completa** y un botón que copia su código. Un diagrama que no se puede dibujar muestra su código, con el motivo.
- **Figuras y pequeñas herramientas**: un gráfico, una figura anotada, una calculadora, una simulación con controles deslizantes o un breve cuestionario se ejecuta dentro de la respuesta, aislado de la app y de tus archivos, como las páginas que muestran los agentes. Adopta el aspecto de la app y crece para ajustarse (**Ver todo** abre uno alto); su barra tiene **Mostrar el código** (**Mostrar** vuelve atrás), **Guardar como archivo** y **Pantalla completa**. Las opciones que eliges en él van a tu cuadro de mensaje. Mientras la respuesta aún se está escribiendo, se construye en su lugar (“Escribiendo…” hasta que tiene algo que mostrar), y cobra vida cuando está completo.
- **Imágenes**: fotos de la web (un lugar, un producto, una planta, una obra de arte) e imágenes de esta computadora, ajustadas a la respuesta; haz clic en una para verla en grande, donde **Editar** la abre en el editor de imágenes ([Editar imágenes y videos](/guide/library#edit-pictures-and-videos)). Varias imágenes seguidas se muestran como una cuadrícula, cada una con su descripción debajo: dos una al lado de la otra, cuatro de dos en dos, y si son más, de tres por fila (dos en un teléfono). Haz clic en cualquiera de las imágenes de una respuesta y el visor las contiene todas, con flechas para ir de una a otra. Las capturas de pantalla de una app o de una página llegan, en cambio, en una sola tarjeta, que revisas junto a la conversación ([Revisar los cambios de un agente en una app web](/guide/files-git#review-an-agents-changes-to-a-web-app)). Las imágenes de la web pasan por el servidor de esta app, de modo que el sitio que las tiene nunca ve tu navegador. Una que no se puede cargar aparece como un enlace a ella.

Para obtener texto sin formato, dilo en tus [Pautas de los agentes](/guide/guidelines) (“Responde en texto sin formato, sin diagramas ni imágenes”) o en tu mensaje. También puedes pedir cualquiera de estas cosas con palabras sencillas: “dibuja los pasos como un diagrama de flujo”, “muéstrame una imagen de eso”, “dame un control deslizante para probar otros valores”.

### UI de respuesta: tarjetas, gráficos y mapas en las respuestas

Cuando una parte de una respuesta es algo para mirar, comparar, elegir, seguir, probar o practicar en lugar de leer, el agente la muestra en una de las UI de respuesta de la app: más de 230 tarjetas, tablas, gráficos, mapas, galerías, líneas de tiempo y pequeñas herramientas ya hechas, rellenadas con el propio contenido de la respuesta. La mayoría de las respuestas de más de unas pocas líneas tienen una parte así, de modo que las verás en casi todas. Unas opciones para comparar se convierten en una tabla con el mejor valor de cada fila marcado, una receta en una tarjeta cuyas porciones escalan las cantidades, un pronóstico en las próximas horas y días, unos lugares en un mapa con chinchetas numeradas, un cuestionario o unos problemas de práctica en preguntas que respondes en el lugar. Cada una se va construyendo a medida que llega la respuesta, con el aspecto de la app, claro u oscuro. En un teléfono, cada una se ajusta a la pantalla estrecha: los nombres y las etiquetas pasan a más líneas en lugar de cortarse, una tabla que es sobre todo texto muestra cada fila como un bloque propio (**Ordenar por** las ordena), una tabla ancha de números se desplaza de lado con su primera columna siempre a la vista, y al tocar un gráfico ves los valores que en una computadora ves al señalarlo.

- **Lo que puedes hacer en una**: ordenar y filtrar una tabla, cambiar un gráfico a sus números, marcar una lista de comprobación, iniciar los temporizadores de una receta, voltear tarjetas de estudio, unir pares o rellenar huecos, responder las preguntas de una guía de solución de problemas, girar una ruleta para que elija por ti, mover los controles deslizantes de una calculadora o del gráfico de una función, reproducir un video. Lo que marcas o respondes sigue ahí cuando vuelves a la conversación en este dispositivo (también las respuestas de práctica). Un botón que dice **Enviar** (**Enviar mi elección**, **Enviar mi puntuación**, **Enviar mi resultado**, **Enviar** y similares) envía de inmediato lo que nombra como tu siguiente mensaje, como si lo hubieras escrito y pulsado Intro: la opción que elegiste, tu puntuación del cuestionario, dónde se detuvo la ruleta. **Enviado** a su lado indica que se envió. Lo que estés escribiendo se queda en el cuadro de mensaje; cuando la sesión no puede recibir un mensaje en ese momento (otro sigue en camino), las palabras pasan al cuadro para que las envíes tú. Algunas van más allá:
  - Los **Problemas de práctica** que respondes con tus propias palabras o números se comprueban al instante (un número dentro de una tolerancia, palabras sin tener en cuenta las mayúsculas; una respuesta correcta cuyo único fallo es una tilde lo indica). **Mostrar una pista** da pistas de una en una; la solución resuelta aparece después de un intento, o cuando se han mostrado todas las pistas. Obtienes una puntuación, y **Enviar mis resultados** se la envía al agente. Tu respuesta a una pregunta abierta se envía con **Enviar para revisar**, para que el agente la revise.
  - **Código que puedes ejecutar y cambiar**: un área de pruebas ejecuta JavaScript, Python o una pequeña página web en el lugar, aislada de la app, con su salida (y los gráficos de Python) debajo. Tiene **Ejecutar**, **Restablecer**, **Copiar** y **Enviar mi código** (va al agente para que lo revise), y puede plantear ejercicios para probar. Python se carga desde la web la primera vez, por lo que no se ejecuta en una [sesión confidencial](/guide/sessions#keep-a-session-confidential).
  - **Un recorrido por el código** explica el código como una visita guiada: pasos numerados junto al código, cada uno iluminando las líneas que explica mientras el resto se atenúa. Recórrelos con las flechas (o las teclas **←** y **→**), o toca una línea para abrir el paso que la explica. **Preguntar sobre este paso** pone una pregunta sobre él en tu cuadro de mensaje.
  - **Un programa ejecutado paso a paso** muestra en qué punto está un programa en cada paso: la línea en que se encuentra, sus variables (lo que acaba de cambiar aparece marcado), las llamadas en curso y lo que ha impreso hasta ahora. Avanza y retrocede, arrastra el control deslizante o pulsa reproducir. Cuando te pide predecir primero la salida, escribe tu apuesta y pulsa **Comprobar**. **Preguntar sobre este paso** también funciona aquí.
  - **Un grafo de red** muestra cómo se conectan las cosas (un mapa conceptual, los personajes de una novela, qué depende de qué): toca un nodo para iluminar sus conexiones y leer su nota, arrastra los nodos, lee la leyenda o cambia a la vista **Lista**.
  - El **Texto anotado** marca pasajes de un texto: toca uno para leer su nota (una corrección, un comentario, un significado) y el cambio que sugiere, o **Preguntar sobre esto**. Filtra las notas por tipo, cambia entre **Original** y **Corregido** y usa **Copiar texto corregido**, o escucha el texto.
  - **Una verificación de datos** repasa afirmaciones una por una, cada una con su veredicto, el porqué, qué tan seguro está el agente y las pruebas a favor y en contra, con fuentes. El recuento de veredictos de arriba filtra las afirmaciones cuando lo tocas.
  - Los **Seguimientos** son de dos a cinco botones con las siguientes preguntas o pasos al final de una respuesta: toca uno para enviarlo como tu siguiente mensaje cuando tu cuadro de mensaje está vacío, o para añadirlo a lo que estás escribiendo. Un botón que ya usaste recibe una marca de verificación.
  - **Listas que reordenas y envías de vuelta**: mueve elementos entre niveles en una lista por niveles, elige uno de dos cada vez hasta encontrar tu favorito, cambia el impacto o el esfuerzo de una idea y mira cómo las prioridades se ordenan de nuevo, o marca con una estrella las ideas de un tablero de lluvia de ideas. **Enviar mi lista por niveles**, **Enviar mi clasificación**, **Enviar mis prioridades** y **Desarrollar estas** envían el resultado al agente.
  - **Tarjetas que sigues usando**: marca los medicamentos de hoy, una lista de equipaje o una lista de compras a medida que avanzas, lleva la puntuación ronda por ronda, o marca una tarea de mantenimiento como **Hecho hoy**. Lo que marcas o añades se queda en este dispositivo cuando vuelves.
  - **Números que la tarjeta calcula**: un plan para pagar una deuda, un plan de jubilación, ofertas de trabajo, un sueldo, un ritmo de carrera, horas de sueño, el tamaño de una muestra, los aumentos de un telescopio, una relación de contraste o una tabla de verdad se calculan en la propia tarjeta a partir de lo que cambias, así que las cifras son correctas sea lo que sea que haya escrito el agente.
- **Imágenes**: una entrada sin imagen, o cuya imagen no se puede cargar, se muestra sin ella, y su texto ocupa el espacio, de modo que no queda ningún cuadro vacío.
- **Enlaces**: cualquier cosa que una respuesta nombre y que quizá quieras abrir (un lugar, un producto, un artículo, un libro, una película, un evento, una página) enlaza a su propia página, con las palabras del agente y en sus tarjetas, para que nunca tengas que buscarlo otra vez. En una tarjeta, un nombre que es un enlace va subrayado y lleva una pequeña ↗ después, para que lo reconozcas como enlace también en el teléfono: toca o haz clic para abrir la página en una pestaña nueva (en una tarjeta en la que eliges algo, se abre la página sin elegir la opción). La dirección de un lugar lo abre en Google Maps, y una tabla puede convertir una columna de nombres en enlaces.
- **Números de una hoja de cálculo o de un archivo**: una tabla, un gráfico, cifras clave, un ranking, un histograma o valores en un mapa pueden leer sus números de una de tus hojas de cálculo (consulta [Hojas de cálculo](/guide/library#spreadsheets)), o de un archivo CSV, TSV, JSON o JSONL en la carpeta de la conversación o en la de su proyecto, en lugar de contenerlos. Los agentes lo hacen cuando los números viven ahí, cuando hay más de unas pocas docenas de filas, o para una tarjeta que quizá quieras conservar: la tarjeta suma, cuenta, agrupa, filtra y ordena por sí misma, así que no se vuelve a escribir nada, y muestra los números más recientes cada vez que se muestra (también las filas que añadas después, salvo que nombre un rango fijo de celdas). Una línea debajo indica de dónde vienen (**Datos de** *Cifras de la tienda · Ventas*, un enlace que abre la hoja de cálculo o el archivo), cuándo se leyeron y, cuando muestra solo una parte, cuánto (“1.000 de 12.400 mostradas”); **Volver a leer** los lee una vez más, y cuando guardas la hoja de cálculo la tarjeta se redibuja sola. Si la hoja de cálculo, su pestaña, una columna o el archivo ya no están, la tarjeta lo dice con palabras sencillas, con **Reintentar**. Una tarjeta solo lee archivos de las carpetas de su conversación, no de otros lugares de tu computadora, de hasta 50 MB (un archivo JSON, 20 MB) y sus primeras 1.000.000 de filas; una hoja de cálculo creada en una [sesión confidencial](/guide/sessions#keep-a-session-confidential) solo la leen las tarjetas de esa sesión.
- **Datos escritos de otra manera**: a veces un agente escribe los datos de una tarjeta en una forma distinta de la que espera la tarjeta, por ejemplo las filas de una tabla como simples listas, o los puntos buenos y malos de cada opción debajo de la opción en lugar de en filas. La tarjeta los muestra de todos modos: la app pone cada cosa donde la tarjeta tiene un sitio para ella, y muestra los datos con los que no se puede hacer ninguna tarjeta como simples etiquetas y valores, de modo que no se pierde nada de la respuesta. El agente se entera con tu siguiente mensaje, así que la siguiente tarjeta sale bien desde el principio.
- **Al pasar el cursor** (o al llegar a ella con el teclado), aparece una pequeña barra arriba a la derecha: **Mostrar los datos** muestra lo que escribió el agente (en una tarjeta que lee una hoja de cálculo o un archivo, de dónde lee y qué muestra de él; **Mostrar** vuelve atrás), **Copiar como texto** lo copia como texto sin formato, y **Pantalla completa** muestra la tarjeta sola sobre la página, tan ancha como tu ventana (en un teléfono, toda la pantalla), con desplazamiento cuando es alta; **Esc**, **Cerrar** o un clic a un lado te devuelve. En **Más** (…): **Fijar en un tablero** conserva una copia de la tarjeta en uno de tus tableros, uno que elijas o un **Nuevo tablero…** al que le pongas nombre ahí, para volver a ella junto a otras tarjetas (consulta [Tableros](/guide/library#boards)); **Guardar como imagen** guarda un PNG de la tarjeta tal como se ve, en el tema en que la ves y al doble de su tamaño para que siga nítida, con el nombre de su título, y **Copiar como imagen** pone la misma imagen en el portapapeles, para pegarla en un mensaje o un documento (donde tu navegador permita a las páginas hacerlo). La pantalla completa tiene las mismas dos arriba. Una tarjeta con un mapa, un gráfico dibujado por una biblioteca de gráficos, un reproductor de video o la salida de un área de pruebas de código dentro no tiene botones de imagen (aun así se puede fijar): esas partes no se pueden dibujar en una imagen.
- **Cuándo las usan los agentes**: a los agentes se les indica que usen una para cada parte de una respuesta que sea algo para mirar, comparar, elegir, seguir, probar, practicar o conservar, lo que ocurre la mayor parte del tiempo en una respuesta de más de unas pocas líneas: opciones que sopesar, cosas con imágenes y detalles (lugares, productos, películas, libros, personas, artículos, noticias), números, tiempo y planes, cosas por hacer, cosas por aprender, textos por revisar, afirmaciones por verificar y próximos pasos que quizá quieras dar. Rellenan las imágenes y reproducen un video donde ver ayuda más que una foto. Lo que una tarjeta no puede decir (el razonamiento, el consejo, las salvedades) se queda en las palabras del agente. La conversación normal, una respuesta corta a una pregunta corta y los cambios de código siguen siendo texto. Cada respuesta, la primera y cada una de las siguientes, puede contener varias, una para cada una de sus partes (el itinerario de un viaje, su clima y una lista de equipaje), así que una conversación reúne tantas como necesiten sus respuestas; una respuesta posterior puede mostrar una de nuevo con sus datos actualizados. El agente encuentra las que encajan con una sola búsqueda: por nombre las que ya conoce, y con unas pocas palabras sobre lo que muestra cada otra parte (por palabras y, cuando la **Búsqueda por significado** está activada en [Configuración → Memoria](/settings?s=memory), también por significado), de modo que nunca se le entregan todas. Los [agentes integrados](/guide/agents#the-built-in-agents) se apoyan cada uno en las que se ajustan a su trabajo.
- **En tus apps**: la respuesta de una app también puede ser una tarjeta así, rellenada por el agente de la app en cada ejecución (consulta [La respuesta](/guide/apps#the-answer)), y **Hacer esto de nuevo…** bajo una respuesta que mostró tarjetas crea una app cuya respuesta son esas tarjetas.
- **Verlas todas**: [UI de respuesta](/answers) muestra cada una con un ejemplo, por grupos: resúmenes, comparaciones, compras, lugares y viajes, comida, planes, trabajo y negocios, números y gráficos, dinero, aprendizaje, ciencia, medios, personas y deportes, escritura, y código. **Reproducir mientras llega** muestra una llegando como lo haría en una respuesta.

También puedes pedir una con palabras sencillas: “compáralos en una tabla”, “ponlos en un mapa”, “hazme un cuestionario sobre eso”, “dame problemas de práctica sobre esto”, “marca en mi ensayo lo que hay que corregir”. Tus [Pautas de los agentes](/guide/guidelines) (“Responde en texto sin formato, sin tarjetas ni gráficos”) o tu mensaje pueden pedir texto sin formato.

### Zoom y pantalla completa

Una conversación se puede mostrar más grande o más pequeña por sí sola, mientras la barra lateral, el encabezado y el cuadro de mensaje se quedan como están. Todo lo que contiene crece o se reduce (texto, código, tarjetas e imágenes) y las líneas se vuelven a ajustar para caber. Los niveles son 67, 80, 90, 100, 110, 125, 150, 175 y 200%; cada dispositivo guarda el suyo, para todas sus sesiones.

- **Teclas**: **Ctrl** (**⌘** en una Mac) con **+** o **=** acerca, con **−** aleja y con **0** vuelve al 100%. En la app de escritorio también están en **View → Zoom In**, **Zoom Out** y **Actual Size**; fuera de una sesión, aplican el zoom a toda la ventana. Con la conversación ya en 100%, **0** restablece el zoom propio del navegador o de la ventana.
- **Mouse y panel táctil**: mantén **Ctrl** y desplázate, o pellizca en el panel táctil. En Safari, el pellizco también funciona.
- **El encabezado**: mientras el nivel no sea 100%, aparece **− 125% +** junto a **Detalles**; haz clic en el porcentaje para volver al 100%.
- **El menú**: el menú ⋯ de la sesión siempre tiene una fila **Zoom**, también en el teléfono.

Lo que estabas leyendo en la parte de arriba de la pantalla se queda ahí cuando cambia el nivel. Una terminal o un editor de código se reservan estas teclas.

El zoom no es lo mismo que [Configuración → App → General → Apariencia → Tamaño del texto](/settings?s=general&find=Text%20size). **Tamaño del texto** agranda el texto de lectura en toda la app (los mensajes, las páginas de Ayuda y el cuadro donde escribes) y deja las tarjetas y las imágenes como están; el zoom amplía toda la conversación de una sesión, y nada fuera de ella.

**Tablas, código y diagramas en pantalla completa**: una tabla tiene un pequeño botón en su esquina superior derecha, un bloque de código tiene uno junto a **Copiar** (con **Ajustar líneas** al lado, para dividir las líneas largas en lugar de desplazarse hacia los lados; la vista de pantalla completa conserva ese ajuste), y un diagrama tiene **Pantalla completa** en su barra. Cada uno se abre sobre la página, donde:

- **− 100% +** arriba aplica el zoom a lo que se muestra, y hacer clic en el porcentaje vuelve al 100%;
- **Ctrl** o **⌘** con **+**, **−** y **0** hacen lo mismo, y **Ctrl** con desplazamiento, o un pellizco, hacen zoom alrededor del puntero;
- una vez ampliado, arrastra con el mouse para moverte (desplazarte también funciona);
- **Esc**, **Cerrar** o un clic fuera de él te devuelven.

Las imágenes ya se abren en grande cuando haces clic en ellas.

### Abrir un paso para ver su salida

Haz clic en cualquier paso para abrirlo:

- un comando: el comando, la carpeta en la que se ejecutó, su código de salida y cuánto tardó, un botón de copiar y su salida (**Cargar toda la salida** cuando se cortó);
- una edición de archivo: el diff (**Cargar el diff completo** cuando se cortó);
- una lectura de archivo: un enlace al archivo y lo que se leyó;
- una página web: su dirección y lo que se leyó de ella;
- una tarea dada a un subagente: **Tarea asignada**, y lo que devolvió;
- cualquier otra cosa: lo que envió el agente y lo que volvió.

Un paso puede estar marcado como **en segundo plano** (sigue ejecutándose), **Auto** (decidió el modo Auto de Custom, con el motivo al pasar el cursor), o mostrar un código de salida en rojo. Las tareas en segundo plano (un comando que se dejó ejecutándose, un monitor, un flujo de trabajo) aparecen sobre el cuadro de mensajes, junto con los subagentes de la sesión; abre una tarea para ver su salida (Claude Code) y **Detener**la, lo que pide confirmación antes. Un subagente se abre como una sesión propia. Consulta [Subagentes](/guide/sessions#subagents). Los trabajos que inició y que esperan o se ejecutan (con el comando `job`, trabajos de SLURM que envió, ejecuciones de Experimentos) también aparecen allí, antes del trabajo terminado, ya que cuentan en su «N en segundo plano»; abre un trabajo para ver su panel y su salida.

### El plan

Una sesión puede tener un **Plan**: los pasos del trabajo, cada uno con un estado (**Por hacer**, **Funcionando**, **Hecho**, **Te necesita** o **Fallido**), una nota cuando hace falta y las versiones anteriores del plan. Aparece sobre la conversación, plegado en una línea («Plan · 3 de 7 completados», con el paso en el que está el agente), y al hacer clic se abre y muestra sus pasos. Ábrelo desde el menú de la sesión (⋯) → **Añadir un plan** o **Mostrar el plan**.

El agente no tiene que hacer nada nuevo para que exista. La lista de tareas de Claude Code y las actualizaciones del plan de Codex se copian en él a medida que el agente las escribe, y cualquier agente puede además leerlo y escribirlo con sus propias herramientas (`plan_get`, `plan_set`, `plan_step` y `plan_note`). La app guarda el plan en su propia base de datos, fuera de la conversación, así que sobrevive a una compactación, a un reinicio y a un cambio a otra cuenta, y una [bifurcación](#fork-a-session) tiene una copia.

También puedes cambiarlo tú:

- Escribe un paso en **Añadir un paso** y pulsa Intro. Haz clic en las palabras de un paso para reformularlas, en su marca redonda para elegir otro estado, muévelo con las flechas, añádele una nota con **+** o quítalo con **×**. Las flechas, **+** y **×** aparecen al señalar un paso (siempre en el móvil).
- El botón del reloj muestra las **Versiones anteriores**: qué cambió, quién lo cambió y cuándo, con **Volver a ella** para recuperar una (como una versión nueva). Cada cambio tuyo o del agente crea una, y se guardan las últimas 60. El botón de la papelera vacía el plan.
- Lo que cambias llega al agente con tu siguiente mensaje, como una nota breve que dice qué cambió y cómo queda el plan; hasta entonces el plan dice «Tus cambios llegan al agente con tu siguiente mensaje». Si el agente escribe su lista de tareas con lo que sabía antes de tu cambio, tus cambios se mantienen, y `plan_set` le muestra primero tu versión en lugar de escribir encima.

Tras compactarse la conversación, el plan vuelve al agente en una nota breve, con tu siguiente mensaje o con su siguiente llamada a las herramientas de la app. Una sesión que vuelve a arrancar lo recibe con su primer mensaje mientras quede algún paso. La siguiente ejecución de una [tarea programada](/guide/tasks) recibe el plan y las notas de la última, y sigue donde esta lo dejó, y las rondas de un [objetivo](/guide/goals#rounds-kept-or-undone) aparecen entre los pasos (las gestiona el objetivo: no puedes editarlas). El agente de una [sesión confidencial](#keep-a-session-confidential) no tiene las herramientas del plan y su lista de tareas no se copia en el plan; los pasos que añadas sí le llegan.

## Crear la memoria de un proyecto antes de que empiece el agente

Cuando empiezas una sesión en la página de inicio en un proyecto cuya [memoria wiki](/guide/wiki-memory) todavía es nueva (menos de 10 artículos, sin ninguna creación a partir del historial), y el proyecto tiene material con el que crearla (conversaciones, mensajes de commit, documentos, notas, un README o una carpeta docs/), la sesión pregunta primero. Una tarjeta bajo tu mensaje dice **¿Crear primero la memoria de <proyecto>?**, con lo que leería y cuánto tarda aproximadamente antes de que empiece el agente. La sesión muestra **Te necesita** (y recibes la notificación) hasta que elijas:

- **Crear memoria y empezar**: la memoria empieza a crearse, la tarjeta pasa a mostrar su progreso y la sesión muestra **Creando memoria**. Tu mensaje espera («Se enviará al agente cuando la memoria esté lista») y llega al agente en cuanto se ha escrito la parte más importante: una visión general del proyecto a partir de sus archivos, sus notas y las conversaciones con más contenido. El resto se sigue creando en segundo plano, y los agentes lo encuentran a medida que se añade. **Empezar ahora** envía tu mensaje de inmediato y deja que la creación continúe; **Detener la creación** la detiene (lo que se escribió se conserva) y arranca el agente. Puedes cerrar la app: el agente empieza solo. Si la creación falla antes de ese punto, la tarjeta lo indica, con **Reintentar** y **Empezar de todos modos**. Si el agente terminó antes de recibir tu mensaje (se bloqueó, o la computadora se reinició durante la espera) y no se puede volver a arrancar, la tarjeta ofrece **Empezar en una nueva sesión**: una nueva sesión con la misma configuración recibe tu mensaje, asume lo que enviaste entretanto, y la vacía se archiva.
- **Empezar sin memoria**: el agente empieza ahora, y este proyecto no vuelve a preguntar durante una semana.
- **No preguntar para este proyecto**: no vuelve a preguntar nunca para este proyecto. **Crear la wiki a partir del historial…** permanece en el menú **⋯** de la pestaña **Memoria** de los detalles del proyecto.

Todo lo que envíes mientras espera llega al agente después de tu primer mensaje. Solo pregunta cuando empiezas tú mismo una sesión en la página de inicio, nunca en ejecuciones programadas, apps, subagentes ni sesiones que empiece un agente, y tampoco en un proyecto que ya ha tenido una creación.

## Aprobar o rechazar lo que el agente quiere hacer

Cuando el agente quiere hacer algo que sus permisos no le dejan hacer solo, espera y lo pregunta con una tarjeta al final de la conversación: lo que quiere ejecutar, un cambio en un archivo con su diff u otra herramienta y sus detalles, con el tiempo que lleva esperando. El punto de la sesión se pone ámbar, la bandeja de entrada lo cuenta y recibes una notificación si las activaste. Puedes responder desde la tarjeta, desde la [bandeja de entrada](/guide/inbox) o, para un simple sí o no, desde la propia notificación cuando el navegador muestra botones.

Los botones dependen del agente:

- **Claude Code**: **Permitir**, **Rechazar** y, a menudo, una regla como «Permitir siempre Bash npm test» o «Permitir todas las ediciones en esta sesión».
- **Codex**: **Permitir**, **Permitir en esta sesión**, **Permitir siempre este comando**, **Rechazar**, **Rechazar y detener**; para cambios en archivos, **Permitir ediciones en esta sesión**; para permisos más amplios, **Permitir en este turno** y **Permitir en esta sesión**.
- **Custom**: **Permitir**, **Permitir siempre** seguido de exactamente lo que cubre (solo el comando que aprobaste, para que nada pueda colarse después) y **Rechazar**.
- Otros agentes: las opciones que ofrezcan.

**Rechazar** abre primero un cuadro, «Opcional: dile al agente qué hacer en su lugar»; pulsa **Rechazar** de nuevo para enviar, con nota o sin ella. (**Rechazar** de Custom y **Rechazar y detener** de Codex responden al instante.)

Una herramienta de una cuenta conectada que configuraste en **Preguntar primero** no pregunta en la sesión: la llamada queda retenida en la Bandeja de salida y el agente continúa. Una línea en la conversación dice **Espera tu visto bueno en la Bandeja de salida** y, más tarde, si se envió o se descartó ([La Bandeja de salida](/guide/inbox#the-outbox-calls-held-for-your-ok)).

En el modo **Auto** de Claude Code, la comprobación de seguridad puede rechazar un comando directamente en lugar de preguntar. Una tarjeta sobre el cuadro de mensaje dice entonces «Claude bloqueó un comando» y explica por qué. **Aprobar y reintentar** cambia la sesión a Preguntar y hace que el agente lo ejecute de nuevo, de modo que te llega como una aprobación normal; **Descartar** lo deja como está.

## Reglas: lo que pueden hacer los agentes

Las reglas dicen lo que pueden hacer los agentes, sea cual sea su modo de permisos: **Permitir** (sigue adelante sin preguntar), **Preguntar** (espera tu aprobación en una tarjeta) o **Bloquear** (nunca se hace). Escribes una regla con tus propias palabras, como «nunca hacer push a main en algoprog/hydor», «preguntar antes de enviar cualquier correo» o «Drive: cambiar solo los archivos que creó el agente», y Hydor comprueba cada paso con tus reglas antes de que se ejecute, igual en Claude Code, Codex, Custom y los agentes que hablan ACP.

Una regla abarca una o varias de estas cosas:

- **Comandos**: un programa y lo que hace, leído como lo lee el shell, así que las comillas, las tuberías, `&&`, `sudo` o `env` delante no lo esconden: `git push` a una rama o a un repositorio, o con `--force`; `rm` sobre archivos fuera de la carpeta de la sesión; `curl` a un sitio.
- **Archivos**: leer, cambiar o borrar archivos, por ruta (`~/.ssh/**`, `*.env`), o dentro o fuera de la carpeta de la sesión. Un enlace se sigue hasta donde está de verdad el archivo.
- **Herramientas de las apps conectadas**: una herramienta de una [app conectada](/guide/connections), con condiciones sobre lo que recibe: las herramientas de Gmail que envían pero no las que crean borradores, GitHub solo en los repositorios que nombres, Drive solo en los archivos que creó esta sesión.
- **La web**: los sitios de los que los agentes descargan páginas o a los que envían cosas.

### Escribir una regla

Abre [Configuración → Capacidades → Reglas](/settings?s=rules&find=New%20rule), escribe la regla en **Nueva regla** y pulsa **Crear la regla**. El modelo auxiliar lee tus palabras y Hydor te muestra la regla: qué pasa (**Permitir**, **Preguntar** o **Bloquear**, que puedes cambiar ahí), cada parte de lo que abarca y algunos pasos con los que **Coincidiría** y **No coincidiría**. Hydor comprueba esos ejemplos por sí mismo, así que muestran lo que la regla hace de verdad. Si tus palabras no eran lo bastante claras, una línea dice lo que no se pudo poner en la regla. Pulsa **Guardar regla** cuando esté bien, o **Cambiar las palabras** para intentarlo de nuevo.

Una regla cuenta al momento, también en las sesiones en marcha. Su interruptor la desactiva sin borrarla.

### Todas las sesiones, un agente, un proyecto o una sesión

Las reglas se guardan en cuatro niveles, y cuenta cada nivel que alcanza a una sesión:

- **Todas las sesiones**: en [Configuración → Capacidades → Reglas](/settings?s=rules).
- **Un agente**: la sección **Reglas** de la configuración del agente ([Agentes](/guide/agents#change-an-agent)). Sus sesiones las cumplen.
- **Un proyecto**: la pestaña **Reglas** del proyecto ([Proyectos](/guide/projects#rules)). Todas las sesiones del proyecto las cumplen.
- **Una sesión**: **Opciones** → **Reglas** bajo el cuadro de mensaje, o el menú de la sesión → **Configuración de la sesión** → **Reglas**. El diálogo también enumera cada regla que alcanza a la sesión.

Cuando varias reglas se aplican a un paso, gana la más estricta: **Bloquear** antes que **Preguntar** antes que **Permitir**, sea cual sea su nivel. **Permitir** deja pasar un paso solo cuando lo abarca entero: `npm test && rm -rf build` necesita una regla para las dos partes. Un paso que Hydor no puede leer con seguridad (un comando guardado en una variable, código ejecutado en línea, una rama que no puede averiguar) nunca pasa por una regla, y donde podría aplicarse **Bloquear**, te pregunta a ti.

### Probar una regla

En **Probar una regla**, escribe un paso tal como lo daría un agente y pulsa **Probar**: un comando (`git push origin main`), `read ~/.ssh/config` o `write ~/notes.txt`, una llamada a una herramienta (`gmail: send_email {"to": "someone@example.com"}`) o una dirección web. Ves lo que harían tus reglas con él (**Bloqueado**, **Pregunta antes**, **Permitido sin preguntar**, o que no se aplica ninguna regla) y la regla que hay detrás. En las **Reglas** de una sesión, prueba con cada regla que alcanza a esa sesión.

### Cuando una regla bloquea o pregunta

Un paso que una regla bloquea no se hace: al agente se le dice qué regla lo detuvo, y una línea discreta bajo el turno dice **Bloqueado por tu regla** y la nombra. Un paso por el que una regla pregunta espera en una tarjeta como cualquier otra aprobación, con la regla nombrada en ella, y la línea dice **Pregunta antes por tu regla**. Las tarjetas con las que pregunta una regla te esperan en todos los modos de permisos, también en **Omitir** y **Acceso total**.

Cuando permites el mismo tipo de paso tres veces, su tarjeta ofrece convertirlo en regla: elige dónde cuenta (todas las sesiones, el agente, el proyecto o esta sesión) y pulsa **Permitir y crear una regla**, o **No volver a ofrecer**.

### No se aplica aquí

La mayoría de los agentes dejan que Hydor compruebe cada paso antes. Algunos no pueden en ciertas configuraciones, y entonces la regla dice **No se aplica aquí**, con el motivo:

- **Claude Code** con los hooks desactivados en su propia configuración: Hydor comprueba solo los pasos por los que Claude Code te pregunta (en **Omitir**, ninguno).
- **Codex** cuya versión no deja que Hydor compruebe cada paso antes, o con los hooks desactivados: solo los pasos por los que pregunta, los que salen de su sandbox (en **Acceso total**, ninguno).
- **Antigravity CLI**, **Grok Build** y otros agentes que hablan ACP: solo los pasos por los que te preguntan antes.

Las reglas sobre [las herramientas de las apps conectadas](/guide/connections) y sobre las herramientas propias de Hydor cuentan en todas partes, porque esas llamadas pasan por Hydor. Custom comprueba cada paso.

## Responder preguntas y aprobar planes

Cuando el agente te pregunta algo, una tarjeta con borde ámbar muestra las preguntas y sus opciones:

- Elige una opción, o varias donde dice «Elige las que quieras». **Otra — escribe tu propia respuesta** admite tus propias palabras.
- **Adjuntar archivos** añade archivos a una respuesta.
- Las teclas 1 a 9 eligen una opción de la primera pregunta aún sin responder.
- **Enviar respuesta** la envía como tu siguiente mensaje. Si la sesión se detuvo mientras preguntaba, **Reanudar y responder** la inicia de nuevo con tu respuesta. En una sesión de Claude Code que espera en VS Code o en una terminal, **Responder aquí** la termina allí y la continúa aquí con tu respuesta; una sesión de Codex que está allí tiene que responderse allí.

Cuando Antigravity CLI hace una sola pregunta con opciones numeradas, elige una en la tarjeta para enviar su número y ver tu elección en el historial. También puedes responder en el cuadro de mensaje.

Cuando la pregunta llega como tarjeta de aprobación, sus botones son **Enviar respuestas** y, en Claude Code, **Omitir**.

**Planes.** En el modo **Plan** de Claude Code, el agente lee y planifica, y luego muestra su plan en una tarjeta: **Aprobar, aceptar ediciones automáticamente** (adelante, editando sin preguntar), **Aprobar, preguntar antes de editar** o **Seguir planificando** (se queda en Plan; dile qué cambiar). En el modo Plan de Codex, Codex primero conversa y planifica, y puede hacerte preguntas para aclarar. El modo Plan de Custom termina con un plan numerado; cambia los permisos (Shift+Tab) y responde para que se lleve a cabo.

## Rellenar los formularios que pide un servicio

Cuando un servicio que conectaste necesita algo de ti a mitad de una tarea (una fecha, una elección, una página que aprobar), su formulario aparece como una tarjeta, sea cual sea el agente que trabaja: «Linear te pide que rellenes un formulario», «… te pide que abras una página» o «… pide permiso para continuar». Rellena los campos y pulsa **Enviar** (o **Abrir**, que abre la página, o **Permitir**), o pulsa **Rechazar** o **Ahora no**. Los servidores de herramientas propios de Codex preguntan de la misma manera. Consulta [Apps conectadas, claves y herramientas](/guide/connections).

## Escribir al agente mientras trabaja

Puedes escribir mientras un turno está en marcha. Lo que hace Enter entonces lo define **Enviar mientras un agente trabaja** en [Configuración → App → General](/settings?s=general&find=Sending%20while%20an%20agent%20works), para cada navegador:

- **Unirse al turno** (el valor predeterminado): Enter añade tu mensaje al turno en curso, de modo que el agente lo tiene en cuenta enseguida. Ctrl+Enter (⌘Enter en Mac) lo pone en la cola.
- **Esperar**: Enter pone tu mensaje en la cola, para que salga cuando termine el turno. Ctrl+Enter lo añade al turno.

El cuadro de mensaje indica cuál: «Envía un mensaje de seguimiento al turno en curso» o «Pon un mensaje en cola para cuando termine este turno». En una pantalla táctil, el botón de enviar hace lo que haría Enter. Todos los agentes permiten unirse a un turno en curso — tanto los mensajes de seguimiento enviados mientras trabajan como **Enviar ahora** en un mensaje en cola: Claude Code, Codex, Custom, Antigravity CLI, Grok Build y Hermes incorporan tu mensaje al turno en curso sin cancelarlo (Custom lo recoge en el siguiente paso del modelo cuando terminan las herramientas en ejecución; si una sesión de Custom anterior a una actualización de la app todavía no admite mensajes en vivo, o Antigravity CLI espera una tarjeta de permiso, el mensaje se queda en la cola hasta poder enviarse), y otros agentes ACP que solo aceptan una solicitud a la vez detienen el paso actual y continúan de inmediato con tu mensaje. Un mensaje que entró mientras el agente trabajaba muestra debajo «enviado mientras trabajaba». La respuesta del agente aparece como respuesta bajo tu mensaje, incluso cuando el agente sigue después con su trabajo.

## Gestionar la cola

Los mensajes en cola esperan sobre el cuadro de mensaje, numerados en el orden en que saldrán; uno que pones en cola aparece allí en el momento en que lo envías. Sale uno cada vez que termina un turno, automáticamente.

- Arrastra un mensaje por su asa para cambiar el orden.
- **Enviar ahora** (la flecha): lo envía de inmediato, al turno en curso.
- **Editar** (el lápiz): cambia su texto, quita adjuntos o añade más (**Adjuntar**, o pega o suelta archivos). Enter guarda, Esc cancela.
- **Quitar** (la papelera): lo saca de la cola; sus adjuntos se eliminan.
- La respuesta de un subagente de Hydor no espera a que termine el turno cuando el agente puede recibirla mientras trabaja ([Cómo llegan las respuestas](/guide/research#how-replies-come-back)): se muestra con «entra en el siguiente paso» hasta que el agente la recibe, y **Quitar** la retira (Codex no la devuelve). Las respuestas que sí esperan a que termine el turno salen juntas, en un solo mensaje.
- Cuando detienes al agente, o la app se reinicia, la cola se pausa: «La cola está en pausa (el agente se detuvo o el servidor se reinició)». **Reanudar** permite que los mensajes salgan de nuevo a medida que el agente queda libre. Los mensajes que los agentes se envían entre sí (los de una sesión a sus subagentes de Hydor y sus respuestas) no se pausan con un reinicio: si el agente al que esperan sigue trabajando, una respuesta entra en su turno y los demás mensajes salen cuando termina el turno. Un límite de gasto alcanzado también retiene la cola; si lo subes, continúa.

## Cambiar el agente, el modelo, el esfuerzo o los permisos

El cuadro de mensaje de una sesión tiene el **Agente** de la página de inicio y sus tres opciones **Modelo**, **Esfuerzo** y **Permisos**, en un solo chip junto al **+** (que abre **Opciones**, una hoja desde la parte inferior en un teléfono). Debajo están el resto de las opciones de la página de inicio para esta sesión, en el mismo orden: **Cuenta** (otra cuenta se hace cargo de la sesión desde tu siguiente mensaje; se muestra cuando el agente tiene dos o más cuentas), **Confidencial** y **Arena** (se muestran tal cual: ambas se eligen al empezar una sesión, y un clic explica cómo conseguir la otra), **Memoria**, **Límite de gasto**, **Enjambre**, **Investigación** y **Pautas** (las mismas opciones y diálogos que en [Configuración de la sesión](/guide/research#turn-it-on) del menú de la sesión; Enjambre e Investigación cambian desde tu siguiente mensaje). El chip indica el agente y el modelo, y el esfuerzo y los permisos cuando no son los habituales; se pone ámbar mientras el agente puede hacerlo todo sin preguntar (**Omitir**, o **Acceso total** de Codex). Otro agente se aplica desde tu siguiente mensaje (consulta [Cambiar de agente en una sesión](/guide/agents#switch-agents-in-a-session)). Un cambio de modelo, esfuerzo o permisos se aplica al agente en marcha de inmediato y se queda con la sesión. Shift+Tab pasa al siguiente modo de permisos. El menú **Modelo** también te permite elegir un modelo de otro programa —Claude Code, Codex, Antigravity CLI, Grok Build, Custom u otro agente añadido— mediante las pestañas de arriba o buscando entre todos; al elegir uno, la conversación continúa en ese programa con tu siguiente mensaje (consulta [Continuar en otro agente](#continue-in-another-agent)).

## Citar parte de una respuesta

Selecciona texto en una respuesta del agente, o en uno de tus propios mensajes: aparece un botón **Presupuesto** encima (debajo en una pantalla táctil). Pone el texto en el cuadro de mensaje como una cita, con el cursor después, para que puedas responder a esa parte o recuperar algo que dijiste antes.

## Buscar texto en una sesión

Pulsa Ctrl+F (⌘F) en una sesión. **Buscar en esta sesión** busca en tus mensajes y en los del agente, incluidas las partes que aún no se han cargado (no en la salida de los comandos). Escribe dos letras o más; salta a la coincidencia más reciente, resalta las palabras y dice «3 de 12». Enter va a la coincidencia más antigua, Shift+Enter a la más reciente (o usa las flechas), y Esc lo cierra. Un mensaje largo plegado se abre en lo encontrado. Un mensaje elegido en el cuadro de búsqueda (Ctrl+K) abre su sesión con esta barra ya rellenada.

## Más sobre el cuadro de mensaje

- ↑ en un cuadro vacío recupera tus mensajes anteriores de esta sesión, del más reciente al más antiguo; ↓ avanza de nuevo.
- Lo que escribes se guarda como borrador para cada sesión en este navegador, así que sigue ahí cuando vuelves.
- Ctrl+S (⌘S) aparta el borrador y vacía el cuadro; Ctrl+S en un cuadro vacío lo recupera.
- Un pegado muy largo (32.000 caracteres o más) se adjunta como archivo de texto en lugar de llenar el cuadro.
- El texto de ejemplo te dice qué hará el envío: «Escribe a Claude…», o «Escribe para continuar…» cuando el agente no está en marcha: al enviar, lo arranca de nuevo con toda la conversación.

## El panel de detalles: cambios, comandos e información

**Detalles** en el encabezado abre un panel con tres pestañas. En una pantalla ancha se sitúa junto a la conversación y permanece abierto al pasar de una sesión a otra; en una más estrecha se desliza sobre la página; en un teléfono solo se abre cuando lo pides.

- **Cambios**: cada archivo que la sesión cambió, los más modificados primero, con las líneas añadidas y quitadas. Haz clic en un archivo para ver el diff de cada edición; **Abrir** abre el archivo.
- **Comandos**: cada comando de shell que ejecutó el agente, los más recientes primero, con los filtros **Todos**, **Fallido** y **Fondo**. Haz clic en uno para ver su salida.
- **Información**: el agente, el estado (como en el encabezado: **Hecho**, **Detenidas**, **Fallido** o lo que hace ahora), la carpeta, la rama, el modelo y el esfuerzo, cuánto del contexto se usa, cuándo empezó y cuándo estuvo activa por última vez, su actividad (prompts, turnos, llamadas a herramientas, comandos), los tokens (de entrada, en caché, de salida), el coste de la API (lo que costaría el mismo trabajo a precios de API), la velocidad de salida, dónde se empezó (Hydor, VS Code, una terminal, la app de escritorio de Claude…) y, mientras su agente está en marcha, **Sus programas**: lo que usan ahora (CPU, memoria y cuántos), con los [límites](/guide/app#limit-each-session) bajo los que se ejecuta. Más abajo: sus tareas en segundo plano (abre una para ver lo que hizo, o **Detener** la), y **Continuar en una terminal**: el comando que reanuda la sesión en una terminal y el id de la sesión, cada uno con un botón de copiar (Claude Code y Codex).

## Leer los indicadores: contexto, caché y velocidad

Un pequeño anillo con un porcentaje junto al micrófono se va llenando a medida que la conversación consume la ventana de contexto del modelo; el resto está al pie del menú del chip de Opciones:

- **Contexto**: el anillo y la fila **Contexto** en Opciones («42 % en uso»). Apunta al anillo para ver el número exacto de tokens. Se pone ámbar por encima del 85 %. Haz clic en el anillo, o en **Compactar** en Opciones, para compactar la conversación (no mientras se ejecuta un turno). En una sesión de Custom, apunta al anillo para ver los tokens y un desglose de en qué se usan, y el desglose está bajo la flecha de la fila **Contexto**; Custom condensa por sí mismo, así que no hay **Compactar** y hacer clic en el anillo no hace nada (consulta [Conversaciones largas y salidas largas](/guide/custom#long-conversations-and-long-output)).
- **caché 4m** (Claude Code): la caché del prompt mantiene la conversación lista durante un tiempo (5 minutos o una hora), de modo que el siguiente mensaje es más barato y rápido. Cuenta atrás mientras no envías nada; un mensaje antes de que termine la reutiliza y reinicia la cuenta. **caché fría** significa que el siguiente mensaje la reconstruye.
- **85 tok/s**: la velocidad a la que se escribió la última respuesta, en tokens por segundo.

## Detener un turno, detener el agente o reanudar

El botón Detener junto al cuadro de mensaje tiene un anillo giratorio mientras el agente se inicia o trabaja. El anillo se pausa cuando te necesita, y se queda quieto si tu dispositivo pide reducir el movimiento. Cuando el turno termina, el botón Detener se mantiene, con su anillo, mientras sigan en ejecución tareas en segundo plano o subagentes que el agente inició, como un subagente de Hydor, un subagente de Claude Code, un comando que quedó en ejecución o un monitor; el botón de enviar está a su lado, y el cuadro recibe tus mensajes como siempre. Apunta con el cursor a Detener para ver qué detiene: “Detiene este turno, 2 subagentes y 1 tarea en segundo plano”, o “Detiene 2 subagentes”. Lo detiene todo a la vez: el turno, cada subagente que se está ejecutando, cada tarea en segundo plano que se está ejecutando, y las que estos iniciaron a su vez. Un subagente de Hydor detenido de este modo no informa a su agente principal, y un informe que ya estaba en camino espera en la cola pausada del agente principal en lugar de despertarlo; pulsa **Reanudar** para dejar pasar la cola. Mientras sigan en ejecución o pendientes los jobs que la sesión inició (con el comando `job`, o como ejecuciones de Experimentos) o el trabajo que su agente dejó ejecutándose por su cuenta (Hydor lo encuentra solo), la sesión mantiene el estado “Trabajando · 1 en segundo plano”. Pero **Detener** no los detiene, así que el botón no aparece solo por ellos: deténlos en **Jobs**.

- **Detener un turno**: pulsa **Detener** en el encabezado, o el botón cuadrado redondeado junto al cuadro de mensaje, que también detiene lo que la sesión inició (arriba). (Esc no lo detiene: solo cierra lo que esté abierto, como la barra de búsqueda o una lista.) El agente deja de hacer lo que hacía; el turno muestra “Detenido tras…”. La sesión indica que se detuvo en el mismo momento en que pulsas **Detener**, incluso si el agente tarda unos segundos en terminar (por ejemplo, para finalizar un comando que estaba ejecutando); si 20 segundos después el agente sigue trabajando, la sesión vuelve a mostrarlo trabajando. El agente queda listo para tu siguiente mensaje, y la cola se pausa hasta que la reanudes.
- **Detener el proceso del agente**: el menú de la sesión (⋯) → **Más** → **Detener el proceso del agente**, cuando no hay ningún turno en ejecución. El programa del agente termina; la sesión y su historial se conservan, y se muestra cómo terminó su último turno (**Hecho**, **Detenidas** o **Fallido**).
- **Reanudar**: el botón **Reanudar** del encabezado vuelve a iniciar el agente con toda la conversación, o simplemente envía un mensaje (“Message to continue…”): eso también lo inicia de nuevo, tanto en Claude Code como en Codex y Custom. Después de **Hecho**, **Reanudar** es un botón más discreto, ya que basta con tu siguiente mensaje. Si se escribió en la sesión hace unos segundos, quizá desde VS Code o una terminal, la app pregunta primero, porque dos programas que escriben en una misma sesión pueden dañar su historial.
- Un agente inactivo se detiene solo después de tres horas (cuando nada te espera y no hay ninguna tarea en segundo plano en ejecución); tu siguiente mensaje lo inicia de nuevo.

## Dar un objetivo a la sesión

Un objetivo mantiene al agente trabajando, ronda tras ronda, hasta que se cumplan las comprobaciones que acuerdas. Establece uno desde el menú de la sesión (⋯) → **Establecer un objetivo**, o empieza una sesión con uno desde **Opciones** en la página de inicio. Cómo funcionan los objetivos, desde acordar las comprobaciones hasta dirigir uno mientras trabaja, está en [Objetivos](/guide/goals).

## Bifurcar una sesión

Una bifurcación es una sesión nueva que empieza con esta conversación y luego prueba otra cosa; esta sesión se queda como está.

1. Abre el menú de la sesión (⋯) → **Bifurcar**, o pulsa **Bifurcar desde esta respuesta** debajo de una respuesta (cualquier respuesta de Claude Code; la última respuesta de un turno terminado en Codex y Custom) para conservar la conversación solo hasta ese punto.
2. Escribe lo que debe hacer la bifurcación (“¿Qué debería probar la bifurcación en su lugar?”).
3. Pulsa **Bifurcar** (o Ctrl+Enter).

La bifurcación se abre con el título “… · fork”, con el mismo agente, modelo, esfuerzo, permisos y cuenta (cuando esa cuenta ha cerrado sesión o ha llegado a su límite, la sesión que bifurcas pasa primero a otra cuenta). Una línea en la parte superior dice “Forked from …” con **Abrir** (una bifurcación de Codex solo muestra lo que vino después; la conversación anterior está en la original). Las bifurcaciones funcionan con Claude Code, Codex y Custom, y no con una sesión abierta en otra app. También se puede bifurcar una respuesta de Claude Code anterior a la compactación de la conversación: la bifurcación empieza con toda la conversación hasta esa respuesta, tal como estaba antes de compactarse. La bifurcación también tiene una copia del [plan](#the-plan) de esta sesión y se entera de él con su primer mensaje.

## Editar desde aquí

Vuelve a uno de tus mensajes y di otra cosa en su lugar:

1. Pulsa **Editar desde aquí** debajo de tu mensaje.
2. Cambia el texto.
3. Marca **Restaurar los archivos como estaban antes de este mensaje** si también se deben deshacer los cambios que el agente ha hecho desde entonces.
4. Pulsa **Enviar desde aquí** (Enter), o **Cancelar** (Esc).

La conversación continúa en una copia hasta justo antes de ese mensaje, que toma el título de esta sesión; esta sesión se archiva. Restaurar los archivos funciona con Claude Code (desde sus propios puntos de control de los mensajes enviados desde esta app), con Custom (los archivos que cambiaron sus propias ediciones; lo que cambiaron los comandos se queda) y con cualquier sesión en un worktree (se toma una instantánea cada vez que envías un mensaje). Las sesiones de Codex solo pueden restaurar archivos en un worktree. Detén primero al agente si hay un turno en ejecución. Restaurar los archivos se rechaza mientras el [objetivo](/guide/goals) de la sesión está comprobando sus archivos o restaurándolos (“El objetivo de esta sesión está comprobando sus archivos ahora mismo: espera a que termine o pausa primero el objetivo”); el propio objetivo se detiene cuando se reemplaza la sesión. Editar desde aquí funciona con Claude Code, Codex y Custom.

## Continuar en otro agente

Pasa la conversación a otro agente y sigue allí:

1. Abre **Opciones** → **Modelo** debajo del cuadro de mensaje, elige la pestaña de otro programa (o busca entre todos) y selecciona un modelo; o abre el menú de la sesión (⋯) → **Continuar en** y elige **Claude Code**, **Codex**, **Custom**, **Antigravity CLI**, **Grok Build** u otro agente añadido.
2. Una nota sobre el cuadro de mensaje indica que tu próximo mensaje irá allí; las opciones de modelo, esfuerzo y permisos ahora se aplican al nuevo agente. El agente comienza con el modo que aparece en **Opciones → Permisos** antes de enviar, incluido el valor predeterminado mostrado del nuevo programa si no has elegido un modo. Una elección explícita tiene prioridad; por ejemplo, Codex conserva **Acceso total** cuando eso es lo que muestra la opción. Pulsa × («Quedarse aquí») o elige uno de los modelos propios de esta sesión para cancelar.
3. Escribe un mensaje, o simplemente envía para continuar.

La conversación continúa en la misma sesión y URL, con el chat anterior visible. Se conservan la carpeta, el proyecto, el worktree, los archivos, las páginas guardadas y los demás artefactos. El nuevo agente recibe la compactación nativa del agente anterior si está disponible, o el contexto reciente en caso contrario, y una referencia a la transcripción completa. Funciona salvo en sesiones confidenciales o de solo navegador. Una bifurcación sigue creando una sesión separada.

## Compactar la conversación

Compactar sustituye el historial hasta ahora por un resumen, lo que libera espacio en el contexto del modelo para lo que viene después. Usa el menú de la sesión (⋯) → **Más** → **Compactar la conversación**, o haz clic en el medidor de contexto del cuadro de mensaje, y confirma con **Compactar**. Funciona con Claude Code y Codex, entre turnos. Custom condensa por sí solo una conversación larga. El [plan](#the-plan) de la sesión se mantiene: el agente lo recibe de nuevo en una nota breve.

## Cambiar nombre, fijar, posponer, dar por terminada, archivar o eliminar

La mayoría de estas opciones están en el menú de la sesión (⋯) y en el menú de su fila en la barra lateral: apunta a la fila y haz clic en **⋯** al final, o haz clic derecho sobre ella (en un teléfono, toca su **⋯**).

- **Cambiar nombre**: escribe un título nuevo (hasta 200 caracteres); Enter lo guarda y Esc lo cancela. Hacer doble clic en el título, en el encabezado o en la barra lateral, o pulsar F2 con una fila seleccionada, hace lo mismo.
- **Cambiar nombre de la carpeta** (en la barra lateral, para una sesión que no está en un proyecto): un nombre tuyo para la carpeta en la que trabaja, que la barra lateral, las filas de las sesiones y los menús de carpetas muestran en todos los dispositivos; la carpeta conserva su propio nombre en el disco. Déjalo vacío para usar el nombre propio de la carpeta.
- **Seleccionar** (en la barra lateral): elige la fila, para archivar, posponer, mover, dar por terminadas o eliminar varias sesiones a la vez. Consulta [Seleccionar varias sesiones](/guide/start#select-several-sessions).
- **Mover a carpeta** (en la barra lateral): coloca la sesión en una de tus carpetas de sesiones, la saca de ella o crea una carpeta nueva para ella. También puedes arrastrar la sesión hasta el encabezado de una carpeta. Consulta [Ordenar las sesiones en carpetas](/guide/start#sort-sessions-into-folders).
- **Mover al proyecto** (en la barra lateral, cuando ya tienes proyectos): coloca la sesión en otro proyecto, o en ninguno. Solo cambia su proyecto, así que desde su siguiente mensaje recibe las pautas, la memoria y los documentos de ese proyecto; sigue trabajando en su carpeta, sale de su carpeta de la barra lateral y sus sesiones de subagentes de Hydor se mueven con ella. Un mensaje indica adónde fue, con **Deshacer**. También puedes arrastrar la fila hasta el encabezado de un proyecto. Consulta [Mover una sesión a otro proyecto](/guide/start#move-a-session-to-another-project).
- **Fijar arriba** / **Dejar de fijar**: las sesiones fijadas permanecen en el grupo **Fijadas**, en el orden en que las arrastres. También puedes arrastrar una sesión desde los grupos de abajo (el de un proyecto o una carpeta, Hoy, Ayer…) hasta Fijadas, o hasta “Suelta aquí para fijar” cuando aún no hay nada fijado.
- **Posponer**: oculta la sesión en el grupo **Pospuestas**, al final, hasta **Durante una hora**, **Durante 3 horas**, **Esta tarde** (mientras sean antes de las 5 pm), **Mañana por la mañana**, **Semana siguiente** (el lunes por la mañana) o **Elegir fecha y hora**. Vuelve por sí sola, con un aviso, o antes si te necesita. **Dejar de posponer** la devuelve ahora mismo.
- **Notificaciones**: qué notificaciones envía esta sesión: **Todos**, **Solo cuando me necesite** (aprobaciones, preguntas y fallos) o **Ninguno**, cada una durante una hora, hasta mañana por la mañana (9) o hasta que lo cambies. Su elección prevalece sobre la de su proyecto. Consulta [Silenciar una sesión o un proyecto](/guide/inbox#mute-a-session-or-a-project).
- **Dar por terminada: lista por ahora**: para el trabajo que ya está acabado. El agente se detiene (no se ofrece mientras se ejecuta un turno) y la sesión cuenta como leída; su historial y cualquier worktree se conservan. Si la sesión está en un worktree, se abre el cuadro de diálogo del worktree para que puedas quitarlo.
- **Archivar** / **Desarchivar**: saca la sesión de la lista; no se elimina nada. Sus sesiones de subagentes de Hydor, a cualquier profundidad, que aún no estén archivadas se archivan con ella. Las sesiones archivadas se encuentran con el cuadro de búsqueda (Ctrl+K), marcadas como **Archivada**; abre una y elige **Desarchivar** en su menú: las sesiones de subagentes que se archivaron con ella también vuelven, mientras que una que archivaste por separado sigue archivada.
- **Eliminar sesión**: después de que confirmes, el historial de la sesión se borra del disco, por lo que desaparece también de la línea de comandos del propio agente y de VS Code. Sus sesiones de subagentes de Hydor se eliminan con ella, incluidas las archivadas, y la pregunta indica cuántas son (“Sus 3 sesiones de subagentes se eliminan con ella.”). Esta acción no se puede deshacer. **Eliminar** en el menú de su fila en la barra lateral hace lo mismo.

Hasta que la elimines, la app conserva todas las sesiones, incluso cuando el programa propio del agente borra su conversación (Claude Code lo hace tras 30 días, salvo que se le indique otra cosa): vuelve a aparecer, en la lista y se puede abrir. Las sesiones que nadie ha usado durante un año se eliminan solas, a menos que las fijes o cambies eso en Configuración → General (consulta [Eliminar sesiones inactivas](/guide/app#delete-inactive-sessions)).

Fijar, dejar de fijar, archivar, desarchivar y posponer muestran un aviso con **Deshacer**, y Ctrl+Z los deshace en un plazo de 8 segundos. Para hacer cualquiera de estas acciones con varias sesiones a la vez, selecciónalas en la barra lateral (consulta [Seleccionar varias sesiones](/guide/start#select-several-sessions)).

## Compartir un enlace de solo lectura

El menú de la sesión (⋯) → **Compartir un enlace de solo lectura** crea un enlace que cualquiera puede abrir sin tu contraseña (no para una [sesión confidencial](#keep-a-session-confidential)). Ven la conversación a medida que ocurre (mensajes, los pasos por su nombre, cambios en archivos y páginas que mostró el agente), no la salida de los comandos ni el razonamiento del agente, y no pueden escribir ni cambiar nada. Elige cuánto tiempo funciona (**Un día**, **Una semana**, **Un mes**, **Hasta que lo desactives**) y pulsa **Crear un enlace**; el enlace se muestra una sola vez. El mismo cuadro de diálogo enumera los enlaces que funcionan ahora, cuántas veces se abrió cada uno, y permite desactivar uno. Consulta [Teléfonos, otras máquinas y uso compartido](/guide/devices).

## Exportar una conversación

El menú de la sesión (⋯) → **Exportar** saca la conversación del chat:

- **Exportar como Markdown** la descarga como un archivo Markdown con el nombre del título de la sesión, para guardarla, enviarla o abrirla en cualquier app de notas.
- **Copiar como Markdown** pone el mismo texto en el portapapeles, para pegarlo en notas, un correo u otra app.
- **Guardar como documento** crea un documento con ella, guardado en el proyecto de la sesión (aparece en los **Archivos** del proyecto; si no hay proyecto, se queda con esta conversación), para leerlo, editarlo, comentarlo, imprimirlo y exportarlo como Word o PDF desde allí. Un mensaje avisa cuando está listo; **Abrir** te lleva a él.

Qué incluye: el título y la fecha, luego cada uno de tus mensajes y cada una de las respuestas del agente, en orden, con sus horas. Los pasos de un turno se omiten, con una línea como “Worked for 2 min · 5 steps” en su lugar. Los archivos que entregó el agente se enumeran por nombre. Las tarjetas de respuesta se convierten en texto legible, con las tablas como tablas (una comparación, una tabla de datos, los números de un gráfico). Los diagramas se quedan como su código Mermaid y las fórmulas como LaTeX, tal como las escribió el agente. En el documento también están las imágenes que adjuntaste a tus mensajes y las imágenes que entregó el agente.

Una [sesión confidencial](#keep-a-session-confidential) también se exporta, y su documento se queda en esta computadora como el resto de su trabajo: las imágenes de la web se dejan como enlaces en lugar de descargarse. Desde una terminal, `hydor sessions export` hace lo mismo ([Hydor en una terminal](/guide/terminal)).

## Trabajar en un worktree

Un worktree es una copia separada de los archivos de un repositorio en una rama nueva, de modo que un agente pueda cambiar cosas sin tocar tu propia copia, y varios agentes puedan trabajar a la vez en un mismo repositorio.

- **Empezar uno**: en la página de inicio, abre **Carpeta** y activa **New worktree from …** (la carpeta debe estar en un repositorio git). La app crea una rama llamada `agent/` más unas palabras de tu tarea, a partir de la rama activa, y una carpeta para ella en la carpeta de datos de la app. El interruptor se recuerda para la próxima vez.
- **Instantáneas**: en un worktree, la app guarda una instantánea de los archivos cada vez que envías un mensaje, para que [Editar desde aquí](#edit-from-here) pueda restaurarlos.
- **Verlo**: el menú de la sesión (⋯) → **Carpeta y código** → **Worktree: agent/…** muestra la rama y aquella de la que salió, su carpeta, cuántos commits lleva de adelanto o de retraso, y los cambios sin confirmar, con **Revisar sus cambios** y **Abrir en Git**.
- **Quitarlo** cuando el trabajo esté terminado: en el mismo cuadro de diálogo, **Quitar worktree**. La carpeta desaparece; la sesión conserva su historial. La rama se queda, así que no se pierde nada de lo confirmado, salvo que marques **Delete branch … too** (una rama sin nada nuevo se elimina de todos modos). Si hay cambios sin confirmar, marca primero **Discard the … uncommitted changes**. El agente se detiene si estaba en ejecución, y las bifurcaciones o ediciones que compartan el worktree también lo pierden.

## Abrir un pull request

Desde la rama de una sesión, el menú de la sesión (⋯) → **Carpeta y código** → **Abrir un pull request** abre un pull request en GitHub o Gitea. **Escríbelo por mí** redacta el título y la descripción a partir de los commits y del diff; una casilla puede confirmar antes los cambios sin confirmar; **Borrador** lo marca como borrador; la rama se sube cuando pulsas **Abrir pull request**. Necesitas una cuenta en [Configuración → Control de código fuente](/settings?s=scm). **Vincular un pull request que ya existe…** vincula uno abierto en otro lugar.

Una vez vinculado, su estado y sus comprobaciones se muestran como una insignia en la barra lateral y en el encabezado, y se actualizan cada pocos minutos, con un aviso cuando se fusiona o terminan sus comprobaciones. El mismo elemento del menú, ahora **Pull request #12**, tiene **Open on GitHub** (o Gitea), **Revisar los cambios**, **Comprobar ahora** y **Desvincular**. **Revisar los cambios** en el submenú recorre lo que cambia la rama, archivo por archivo. Consulta [Archivos, Git, Terminal y Vista previa](/guide/files-git).

## Cuando un límite de uso detiene una sesión

Cuando un plan de Claude Code o Codex se queda sin uso, un banner sobre el cuadro de mensaje indica de quién es el límite alcanzado, qué límite y cuándo se restablece: “You've hit the Claude Code usage limit” con una cuenta con sesión iniciada de ese agente, “All your Claude Code accounts have hit their usage limit” cuando tienes varias y ninguna tiene uso disponible, o la cuenta por su nombre o correo (“Work alcanzó su límite de uso”) cuando otra aún tiene algo. Las cuentas que han cerrado sesión no cuentan. Cuando ninguna tiene uso y **Cambiar de cuenta en un límite** está activado, el banner nombra la cuenta que se restablece primero, donde la sesión sigue entonces (“Work se restablece primero, en 3 h 36 min”).

Cuando otra cuenta de ese agente aún tiene uso disponible, no ves ningún banner mientras **Cambiar de cuenta en un límite** está activado: la sesión pasa a esa cuenta y sigue (las sesiones nuevas también empiezan en una con uso disponible). Si esa cuenta está reservada para las sesiones que se movieron allí justo antes, la sesión espera en su lugar y su aviso lo dice (“A Work 3 todavía le queda uso, reservado para las 4 sesiones que se movieron allí.”). Con la opción desactivada, el banner nombra esa cuenta y ofrece **Activar**.

- **Reanudar al restablecer** continúa la sesión por sí sola un minuto después de que se restablezca el límite, con el mensaje “Continue where you left off.” Entonces el banner indica cuándo, con **Cancelar**.
- **Usar un restablecimiento**: cuando tu cuenta tiene restablecimientos de límite, el banner indica cuántos, y esto usa uno ahora.
- [Reanudar tras los límites de uso](/settings?s=general&find=Resume%20after%20usage%20limits) en Configuración → App → General hace esto con todas las sesiones que un límite detiene. Con la opción activada, no ves ninguna advertencia en la sesión: una línea sobre el cuadro de mensaje indica de quién es el límite alcanzado (como hace el banner), qué límite y cuándo continúa (“All your Claude Code accounts have hit their usage limit”, luego “Current session (5 h) · Continues by itself in 3 h 15 min.”), con **Usar un restablecimiento** cuando tienes uno, y **Cancelar**. Una sesión que detuviste tú mismo con **Detener** no continúa por sí sola.

La hora sigue al límite: si el restablecimiento se mueve, o el uso vuelve antes, la sesión continúa entonces. Consulta [Uso, límites y costos](/guide/usage).

## Sesiones que se ejecutan en VS Code o en una terminal

Las sesiones interactivas de Claude Code y Codex de esta computadora aparecen en la lista, también las que ejecutas en VS Code, en una terminal o en la app de escritorio de Claude. Mientras se ejecutan allí, la lista muestra “Working in VS Code”, “Needs you in terminal” u “Open in VS Code” (un punto gris), y puedes seguirlas mientras trabajan. Si una está esperándote allí, la app solo te avisa si sigue esperando un minuto después.

- **Tomar el control de una sesión de Claude Code**: pulsa **Continuar aquí** en su encabezado, o simplemente envía un mensaje (“Open in VS Code — sending moves it here”). La app pregunta antes: termina la sesión en esa app, deteniendo lo que esté haciendo, y la reanuda aquí con todo su historial. Esa app la muestra como terminada; puedes volver a abrirla allí más tarde.
- **Las sesiones de Codex** abiertas en otro lugar son de solo lectura aquí, porque un único proceso de Codex allí atiende todos sus hilos. Continúala allí, o ciérrala allí y luego reanúdala aquí.
- No se ofrece bifurcar mientras una sesión está abierta en otra app.

## Subagentes

Un agente puede encargar partes de un trabajo a subagentes y recibir sus resultados. Hay dos tipos, y la app indica cuál es cuál:

- Un **subagente de Hydor** es una sesión propia que Hydor inicia, con el mismo programa que su sesión principal (otro distinto solo cuando lo pides por su nombre). Tiene una línea en la tarjeta de subagentes de la conversación de la sesión principal, aparece bajo ella en la barra lateral, y puedes abrirlo y hablar con él. Tiene su propio costo y su propia parte del límite de gasto de la sesión principal, y su respuesta le llega a esta como un mensaje.
- Un **subagente de Claude Code** (con Codex, un “subagente de Codex”: el nombre del programa de la propia sesión) es uno que ese programa ejecuta dentro de la sesión durante una parte breve de su trabajo. Hydor los desactiva en las sesiones que ejecuta, así que solo los ves en sesiones que se ejecutan en VS Code o en una terminal, y en sesiones anteriores. Se muestra y se abre igual que un subagente de Hydor: una línea en una tarjeta de la conversación, una fila en la barra lateral y en la bandeja, y una página propia con toda su conversación. Pero no puedes hablar con él (su agente principal sí), lo que gasta cuenta como gasto del agente principal, y no tiene parte de ningún límite de gasto.

En la barra lateral, los subagentes aparecen plegados bajo su sesión principal mientras trabajan o esperan por ti, los de Hydor y los del propio programa juntos, en una sola línea (“3 subagentes · 1 te necesita”, “2 subagentes”); haz clic en la línea para ver una fila por cada uno. Uno que ha terminado sale de la barra lateral, salvo que lo estés viendo, y la línea sigue abierta mientras miras alguno de ellos. Los miembros de un enjambre se muestran como “miembros del enjambre”, y los de una campaña como “miembros de la campaña”. En la conversación de la sesión principal, los subagentes que inició un turno se muestran juntos en una tarjeta bajo ese turno: los subagentes de Hydor en una tarjeta, los del propio programa (de Claude Code o de Codex) en otra. Su línea superior indica cuántos hay y de qué tipo, con lo que todos comparten (“6 subagentes de Claude Code · Sonnet 5.5”, “3 subagentes de Hydor · Claude Code · Sonnet 5.5”, “4 investigadores” en una investigación profunda), y cómo van (“5 trabajando · 1 terminado”, también “1 te necesita”, “1 detenido”, “1 fallido”). Haz clic en esa línea para plegar o desplegar la tarjeta: está abierta mientras alguno trabaja o te necesita, y se pliega a esa única línea cuando todos han terminado.

Debajo, cada subagente tiene una línea: un punto del color de su estado (azul mientras trabaja, con un pulso suave; ámbar cuando te necesita; verde cuando ha terminado; gris cuando está detenido; rojo cuando ha fallado), su título, en una pantalla ancha lo que tiene y los demás no (su tipo o modelo, el agente tuyo con el que trabaja, su nivel), y cómo va: cuánto lleva trabajando, “Te necesita”, cuándo terminó (“hace 3 min”), “Detenido” o “Fallido”. La línea de un subagente de Hydor también muestra cuánto costó, y al apuntar a uno que subió de nivel aparece “Subió de nivel desde” su primer nivel y el motivo. Haz clic en una línea para abrir el subagente. Mientras otros siguen trabajando, los que han terminado se pliegan en una sola línea, como “4 terminados: ” y sus títulos: haz clic en ella para verlos. Los que han fallado se quedan como líneas propias. Con más de seis trabajando, se muestran cinco, con **Mostrar 3 más**.

Un turno que inició un solo subagente lo muestra como una tarjeta de una línea: su icono con un punto de estado, su título, qué es (“Subagente de Claude Code · Explore · Sonnet 5.5”, o “Subagente de Hydor · Claude Code · Sonnet 5.5”, con el agente con el que trabaja y su nivel cuando los tiene) y cómo va.

Para detener uno, apunta a su línea (o llega a ella con Tab) y aparece **Detener** en lugar de su tiempo; en una pantalla táctil siempre hay un pequeño botón de detener. Un subagente de Claude Code pregunta primero (“¿Detener este subagente?”), un subagente de Hydor se detiene de inmediato, y un subagente de Codex no se puede detener uno por uno desde aquí. El menú **⋯** de la tarjeta tiene **Detener 5 subagentes** (con cuántos se pueden detener), que los detiene todos sin preguntar. La llamada que inició un subagente sigue siendo un paso dentro del trabajo plegado del turno.

Cuando vuelve un subagente que trabajó en segundo plano, la conversación de la sesión principal muestra una línea: “Respuesta de” y su título, o “… fue detenido”, o “… se detuvo con un error”, con el comienzo de lo que escribió. Haz clic en ella para leer la respuesta, y en **Abrir su sesión** para ir a ella. La respuesta de un subagente de Codex se obtiene de su propia conversación cuando abres la línea. Una respuesta que llegó mientras la sesión principal aún trabajaba se muestra en su lugar, entre los pasos anteriores y posteriores.

Dentro de un subagente de Hydor, una barra sobre el cuadro de mensajes dice “Subagente de” y el título de la sesión principal (“sus respuestas vuelven allí”), con **Abrir la sesión principal**. Un subagente de Claude Code o de Codex también se abre como sesión, de solo lectura: muestra la tarea que recibió, sus pasos y su respuesta, en directo mientras trabaja, sin cuadro de mensajes y sin **Reanudar** ni menú de sesión. En lugar del cuadro de mensajes, una barra dice “Subagente de Claude Code de” y el título de la sesión principal (“sus respuestas vuelven allí”), con **Abrir la sesión principal**. Mientras un subagente de Claude Code trabaja, **Detener** en su encabezado lo detiene, preguntando primero. Enviarle un mensaje, reanudarlo, bifurcarlo, traspasarlo o eliminarlo se rechaza: su programa lo ejecuta dentro de la sesión de su sesión principal, así que habla con esta.

Una sesión principal cuyo propio turno ha terminado mientras sus subagentes siguen en marcha no ha terminado: su punto sigue “respirando” en azul, el anillo del botón Detener del cuadro de mensajes sigue girando, su estado dice “Trabajando · 2 subagentes en marcha”, no muestra la marca “Hecho” y permanece en Activas, y aún puedes enviarle un mensaje. Esto vale tanto para una sesión de Claude Code como para una de Codex. Un subagente de Hydor también cuenta como en marcha mientras los subagentes o las tareas en segundo plano que inició (un comando, un monitor), o jobs que inició o trabajo que dejó ejecutándose por su cuenta, siguen ejecutándose después de que terminó su propio turno, así que su sesión principal aparece como trabajando, no como terminada. Un límite de gasto en la sesión principal cubre a sus subagentes de Hydor, y lo que gasta un subagente de Claude Code o de Codex ya es gasto de la sesión principal. Consulta [Investigación profunda, segundas opiniones y varios agentes](/guide/research).

Un subagente de Hydor es una sesión propia, pero va con su agente principal cuando archivas, eliminas o mueves a este: al archivar al agente principal se archivan también las sesiones de sus subagentes, a cualquier profundidad, y al desarchivarlo se recuperan las que se archivaron con él; al eliminarlo se eliminan también ellas, incluidas las archivadas, tras una pregunta que indica cuántas son; y al moverlo a otro proyecto se mueven también a ese proyecto. Un subagente que ha terminado y ha salido de la barra lateral se archiva igualmente con su agente principal. Consulta [Cambiar el nombre, fijar, posponer, dar por cerrada, archivar o eliminar](#rename-pin-snooze-settle-archive-or-delete).

La bandeja de trabajo sobre el cuadro de mensajes se titula **Subagentes y tareas**. De un vistazo, cuenta lo que te necesita, lo que está en marcha, los jobs en cola, lo que ha fallado y lo que ha terminado. Ábrela para ver primero los subagentes que te necesitan, después los subagentes y tareas en marcha, luego los jobs en marcha y en cola, y por último los subagentes y tareas que han fallado. Toca un subagente para abrir su sesión, o una tarea o un job para ver su salida. Si una fila ofrece **Detener**, puedes parar ese subagente o esa tarea. Hydor te pide confirmación antes de detener una tarea. Usa el menú de un job para detenerlo. **Detener todo** detiene el turno, los subagentes y las tareas en segundo plano. Mientras haya otros elementos, los que ya han terminado o se han detenido se agrupan bajo un recuento. Si solo quedan elementos terminados, se muestran directamente al abrir la bandeja. Una sesión abierta en VS Code o en una terminal muestra sus tareas en la bandeja, pero no puede detenerlas. Los miembros de un enjambre o una campaña aparecen en su tablero, no aquí.

Cuántos subagentes de Hydor ejecuta una sesión a la vez se define en [Configuración → Capacidades → Subagentes](/settings?s=children): esos ajustes son para los subagentes de Hydor, porque los subagentes propios de Claude Code y de Codex se ejecutan dentro de su sesión. Con [Dirigir con subagentes](/settings?s=models&find=Lead%20with%20subagents) activado en Configuración → Modelos → Niveles, el agente principal de una sesión planifica, encarga partes claras a subagentes de niveles más económicos y revisa su trabajo.

## Todo lo que hay en el menú de la sesión

El botón ⋯ de la esquina superior derecha de una sesión abre su menú. Algunos elementos solo aparecen cuando corresponden; el menú de una [sesión confidencial](#keep-a-session-confidential) no incluye **Compartir un enlace de solo lectura**, **Abrir un pull request**, **Abrir un navegador**, **Cuentas conectadas**, **Convertir esto en una automatización** ni **Guardar como app**, y su memoria permanece desactivada.

- **Cambiar nombre**: edita el título directamente.
- **Zoom**: **−**, el nivel y **+**, para [la conversación](#zoom-in-and-full-screen) en este dispositivo; haz clic en el nivel para volver al 100%.
- **Fijar arriba** / **Dejar de fijar**.
- **Posponer** (un submenú con horas), o **Dejar de posponer (de vuelta a las …)** mientras está pospuesta.
- **Notificaciones** (un submenú): **Todos**, **Solo cuando me necesite** o **Ninguno**, y luego por cuánto tiempo (consulta [Silenciar una sesión o un proyecto](/guide/inbox#mute-a-session-or-a-project)).
- **Dar por terminada: lista por ahora**: detiene al agente y marca la sesión como leída (no mientras se ejecuta un turno).
- **Bifurcar**: una nueva sesión a partir de esta conversación (Claude Code, Codex, Custom).
- **Continuar en** (o **Continuar en Codex**, **Continuar en Claude Code**, …): llevan la conversación a otro agente (Claude Code, Codex, Custom, Antigravity CLI, Grok Build u otro agente añadido).
- **Establecer un objetivo**: tú y el agente acuerdan las comprobaciones, y el agente trabaja ronda tras ronda hasta que se cumplen; para todos los agentes; mientras no haya un objetivo establecido. Consulta [Objetivos](/guide/goals).
- **Añadir un plan**, o **Mostrar el plan** / **Contraer el plan** cuando la sesión ya tiene uno: el [plan](#the-plan) sobre la conversación.
- **Segunda opinión**: un modelo de otra empresa revisa el trabajo de un turno según lo que pediste, y sus hallazgos aparecen debajo de ese turno. Consulta [Investigación profunda, segundas opiniones y varios agentes](/guide/research).
- **Compartir un enlace de solo lectura**.
- **Exportar** (un submenú): **Exportar como Markdown**, **Copiar como Markdown** y **Guardar como documento**. Consulta [Exportar una conversación](#export-a-conversation).
- **Carpeta y código** (un submenú, para sesiones con una carpeta):
  - **Revisar los cambios**: lo que cambia la rama, archivo por archivo.
  - **Abrir un pull request**, o **Pull request #12** cuando ya existe uno.
  - **Worktree: agent/…**: el diálogo del worktree (sesiones en un worktree).
  - **Explorar la carpeta**: abre Archivos en la carpeta de la sesión.
  - **Mostrar en Finder**, **Mostrar en el Explorador de archivos** o **Mostrar en la carpeta**: en la app de escritorio, la carpeta de la sesión seleccionada en el administrador de archivos del sistema (consulta [Trabajar con archivos y carpetas](/guide/files-git#work-with-files-and-folders)).
  - **Abrir una terminal aquí**: una nueva terminal en la carpeta (en el panel inferior en una computadora, en la página Terminal en un teléfono).
- **Configuración de la sesión** (un submenú):
  - **Memoria**, con **Activado** o **Desactivado** al lado: activa o desactiva la memoria para esta sesión (“Desactivada para todo” cuando la memoria está desactivada en Configuración). Consulta [Memoria](/guide/memory).
  - **Límite de gasto**, con el límite al lado: establécelo, cámbialo o aumentalo, y elige dónde te pregunta por el camino (**Preguntarme en**). Consulta [Uso, límites y costos](/guide/usage).
  - **Reglas**: cada regla que alcanza a la sesión, las suyas propias para añadir y **Probar una regla**. Consulta [Reglas: lo que pueden hacer los agentes](#rules-what-agents-may-do).
  - **Cuentas conectadas**: activa o desactiva cada cuenta conectada solo para esta sesión. Consulta [Apps conectadas, claves y herramientas](/guide/connections).
  - **Enjambre**, con **Desactivado**, **Activado** o **Campaña** al lado: abre un diálogo para activar o desactivar un enjambre o una campaña a partir de tu próximo mensaje. Consulta [Investigación profunda, segundas opiniones y varios agentes](/guide/research#set-a-swarm-on-a-hard-problem).
  - **Investigación profunda**, con **Desactivado** o el número de búsquedas al lado: abre un diálogo para activar, desactivar o cambiar una investigación profunda a partir de tu próximo mensaje. Consulta [Investigación profunda, segundas opiniones y varios agentes](/guide/research#turn-it-on). (Enjambre e Investigación profunda no se muestran en una sesión confidencial, ni en una sesión iniciada por otra sesión.)
  - **Agente**, con su nombre al lado: abre la página del agente (sesiones con un agente). El cuadro de mensaje lo cambia.
- **Más** (un submenú):
  - **Abrir un navegador** / **Mostrar el navegador**: el navegador de los agentes para esta sesión, que puedes observar y controlar. Consulta [Búsqueda y navegador](/guide/web).
  - **Convertir esto en una automatización**: el modelo auxiliar lee la sesión y redacta a partir de ella una tarea programada; cambia lo que quieras, pruébala con una ejecución de prueba y luego guárdala. Consulta [Tareas programadas](/guide/tasks).
  - **Guardar como app**: empieza una nueva app a partir de esta sesión. Consulta [Apps](/guide/apps).
  - **Compactar la conversación** (Claude Code y Codex).
  - **Copiar el comando para reanudar en la CLI**: el comando para continuar esta sesión en una terminal.
  - **Detener el proceso del agente** (mientras el agente se ejecuta y no hay ningún turno en curso).
- **Archivar** / **Desarchivar**: junto con sus sesiones de subagentes de Hydor.
- **Eliminar sesión**: elimina su historial del disco, y también el de sus sesiones de subagentes de Hydor, después de que lo confirmes.

## Pedir a un agente

- "Continúa esta conversación en Codex en la misma sesión."
- "Empieza una sesión de Claude Code en ~/code/blog en un worktree nuevo que añada un feed RSS, con un límite de gasto de 5 $."
- "Pregúntame cuando esta sesión haya gastado $2, y otra vez a los $4."
- "¿Qué sesiones terminaron desde esta mañana? Da por cerradas las que ya están listas y archiva las de la semana pasada."
- "¿Por qué esta sesión dice Failed y qué debo enviar para intentarlo de nuevo?"
- "Amplía la conversación al 125 % en este dispositivo."
- "El texto de mis sesiones se ve pequeño en mi laptop: haz más grande la conversación."
- "¿Cuánto costó el último turno de esta sesión y qué parte fue de la caché?"
- «Silencia esta sesión durante una hora, pero avísame si necesita una aprobación.»
- «Nombra mis sesiones nuevas con la fecha delante.»
- "Pospón la sesión sobre los formularios de impuestos hasta el lunes a las 9."
- "Mueve esta sesión a mi proyecto Tesis y archiva las sesiones que empezó cuando terminen."
- "Pon el gráfico de ventas y las cifras clave que me acabas de mostrar en mi tablero Tienda."
- "Bifurca la sesión de las notas de la versión y prueba una versión más corta."
- "Haz un plan para esta refactorización y marca cada paso según lo termines."
- "¿Qué queda en el plan de esta sesión y qué paso me necesita a mí?"
- "Muestra las versiones anteriores del plan de esta sesión y vuelve a la anterior a mi último cambio."
- "Cambia la sesión “Limpieza de datos” a Accept edits y envía: continúa con el siguiente archivo."
- "¿Qué permisos usará Codex si continúo esta conversación allí?"
- "Envía esta corrección a mi sesión Custom en ejecución; si es anterior a la actualización, ponla en cola hasta que termine el turno."
- "¿Qué significa el anillo giratorio en Stop?"
- "Detén todo lo que inició esta sesión: sus subagentes y sus tareas en segundo plano."
- «¿Qué cuenta la bandeja de trabajo **Subagentes y tareas** sobre el cuadro de mensajes y en qué orden muestra las filas?»
- "¿Cuáles de estos subagentes inició Hydor y cuáles Claude Code?"
- "Abre el subagente que escribió las pruebas."
- "Explícame cómo funciona una bomba de calor, con un diagrama del ciclo y una imagen de una."
- "Compara los tres lectores de libros electrónicos en una tabla y elige uno por mí."
- "Guarda nuestra conversación sobre bicicletas eléctricas como un documento en mi proyecto Tesis."
- "Muéstrame en un mapa los mejores lugares de ramen cerca de la estación de Shibuya."
- "Hazme un cuestionario sobre la Revolución francesa: cinco preguntas."
- "Dame problemas de práctica sobre cómo resolver ecuaciones cuadráticas, con pistas."
- "Marca en mi ensayo lo que hay que corregir y dame la versión corregida."
- "Verifica estas cinco afirmaciones del artículo."
- "Déjame probar este fragmento de Python y modificarlo."
- "¿Cuáles de mis modelos pueden ejecutar una sesión confidencial y cuál usaría?"
- "Empieza una sesión confidencial en ~/reviews/4711 que revise el artículo que hay allí para ICLR."
- "¿Por qué mi sesión confidencial no puede buscar en la web y qué sí sigue funcionando en ella?"
- "Muestra por qué los pesos de atención suman 1, con las ecuaciones y un ejemplo numérico."
- "Haz un gráfico de la pestaña Ventas de mi hoja de cálculo Cifras de la tienda por mes, una línea por región, y mantenlo actualizado."
- "¿Por qué mi nueva sesión preguntó si construir primero la memoria del proyecto y qué pasa si elijo Empezar ahora?"
- “¿Puedo seguir la sesión de Codex en Hydor mientras se ejecuta en VS Code?”
- «Crea una regla para todas las sesiones: nunca hacer push a main en algoprog/hydor».
- «¿Cuál de mis reglas detendría `git push --force origin main` en esta sesión?».
- «¿Por qué mi regla sobre enviar correos dice No se aplica aquí para Grok Build?».
