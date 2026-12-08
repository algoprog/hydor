# Agentes, cuentas y modelos

Hydor ejecuta varios agentes de IA: Claude Code, Codex, Custom (el agente propio de la app, para cualquier modelo) y otros agentes que hablan ACP, como Gemini CLI, OpenCode, Qwen Code, Goose, Grok Build o Antigravity CLI (el agente de Google para tu plan de Google AI). Este tema explica en qué se diferencian, cómo se instalan sus programas y se mantienen al día, cómo iniciar sesión en ellos (también con más de una cuenta) y de dónde vienen los modelos de Custom: OpenRouter, Ollama, modelos de Hugging Face que se ejecutan en esta computadora, o cualquier endpoint compatible con OpenAI.

![Elegir el agente en la página de inicio: Claude Code, Codex o Custom](images/agents-models.webp)

## ¿Qué agente debo usar?

Un agente es el programa que hace el trabajo en una sesión: lee tu mensaje, usa herramientas (archivos, comandos, la web) y responde. El modelo es la IA que hay detrás. Todos los agentes de aquí reciben la misma ayuda de la app (búsqueda web, el navegador, la memoria, las habilidades, tus conexiones), pero se diferencian en el origen de sus modelos.

- **Claude Code** (Anthropic). Se ejecuta con tu plan de Claude, o factura a una cuenta de la API de Anthropic. Sus modelos son los de Anthropic (Opus, Sonnet, Haiku). Tiene sus propios límites de uso, que muestra la [página de Uso](/usage).
- **Codex** (OpenAI). Se ejecuta con tu plan de ChatGPT. Sus modelos son los de OpenAI. También tiene límites de uso, que se muestran en la página de Uso. Codex viene con la app.
- **Custom**, el agente propio de la app. Ejecuta los modelos de tus planes de Claude, ChatGPT y Grok (mediante los inicios de sesión de Claude Code, Codex y Grok Build), y cualquier modelo que añadas en [Configuración → Agentes → Modelos](/settings?s=models): modelos a través de OpenRouter, modelos en esta computadora (con Ollama o vLLM), o cualquier endpoint compatible con OpenAI. Úsalo para modelos abiertos, modelos más baratos o modelos que nunca salen de tu computadora. Consulta [Custom, el agente propio de la app](/guide/custom).
- **Agentes que hablan ACP**: Gemini CLI, OpenCode, Qwen Code, Goose, Kimi CLI, Auggie, Grok Build (el agente de programación de xAI, con sus modelos Grok), Antigravity CLI (el agente de programación de Google, con tu plan de Google AI) y otros, o un comando propio. ACP (Agent Client Protocol) es una forma común de que una app hable con un programa de agente. Cada uno inicia sesión una sola vez y usa sus propios modelos: la mayoría en su propio programa, y Grok Build y Antigravity CLI en [Configuración → Agentes → Cuentas](/settings?s=accounts), donde aparecen desde el principio: **Iniciar sesión** los configura. Desde el 18 de junio de 2026, Gemini CLI ya no atiende a Google AI Pro y Ultra (ni a Gemini Code Assist para particulares): para esos planes, el agente de terminal de Google es Antigravity CLI (consulta [Antigravity CLI](#antigravity-cli)). Gemini CLI sigue disponible para una clave de la API de Gemini o una licencia de Gemini Code Assist Standard o Enterprise.

Qué puede hacer cada uno en la app:

- Objetivos (la app mantiene al agente trabajando, ronda tras ronda, hasta que se cumplen las comprobaciones que acordaste; consulta [Objetivos](/guide/goals)): todos los agentes, Claude Code, Codex, Custom y los demás agentes ACP. Un `/goal` escrito en un chat de Claude Code o Codex es el objetivo propio de ese programa, más sencillo. Forks (una copia de la sesión a partir de una respuesta anterior): Claude Code, Codex y Custom. No los demás agentes ACP.
- **Continuar en…** (pasar la conversación a otro agente): desde cualquier agente a cualquier otro (Claude Code, Codex, Custom, Antigravity CLI, Grok Build u otro agente añadido), directamente desde el selector **Modelo** de la sesión o su menú (⋯).
- Esfuerzo (cuánto piensa el modelo): Claude Code, Codex, Grok Build y Antigravity CLI, y cualquier otro agente ACP cuyos modelos lo ofrezcan.
- Más de una cuenta y cambio de cuenta al llegar a un límite: Claude Code, Codex y Grok Build. Límites de uso del plan que se muestran en la página de Uso: esos tres y Antigravity CLI, cuyos límites se leen cuando miras (tiene un solo inicio de sesión y funciona solo en las sesiones que empiezas tú y como subagente: consulta [Antigravity CLI](#antigravity-cli)).
- Niveles, **Automático** y un agente principal que lidera subagentes en niveles más baratos: Claude Code, Codex, Custom, Grok Build y Antigravity CLI (consulta [Niveles: un modelo para cada tipo de trabajo](#tiers-a-model-for-each-kind-of-job)). Una sesión de otro agente ACP conserva su propio modelo.
- Reinicios de límites y crédito de la API al llegar a un límite: solo Claude Code y Codex.

## Elegir el agente y el modelo de una nueva sesión

En la página de inicio (`/`), la fila bajo el cuadro de mensaje indica quién hace el trabajo.

1. Haz clic en **Se ejecuta en**. La lista muestra **Claude Code** (“Anthropic · plan de Claude o clave de API”), **Codex** (“OpenAI · plan de ChatGPT o clave de API”), **Custom** (“Cualquier modelo: OpenRouter, Ollama, vLLM”) y cada agente que hayas añadido en Configuración → Más agentes (“Agente ACP · ” y su comando; Grok Build dice “xAI · plan de Grok o clave de API” y Antigravity CLI “Google · plan de Google AI (Gemini)”). Al final, **Vincular una suscripción** abre Configuración → Cuentas, **Modelos para Custom** abre Configuración → Modelos, y **Añadir o administrar agentes** abre Configuración → Más agentes.
2. Haz clic en **Modelo** y elige uno. **Automático**, arriba y seleccionado al empezar, deja que los niveles elijan: Mejor, y Máximo si el problema resulta demasiado difícil (consulta [Niveles: un modelo para cada tipo de trabajo](#tiers-a-model-for-each-kind-of-job)). Debajo, la lista muestra solo los modelos propios de ese agente. El modelo predeterminado del agente aparece marcado como “predeterminado”. Las versiones anteriores de un modelo quedan tras una línea como “2 modelos anteriores”; haz clic en ella para verlas. Cuando hay más de ocho modelos, arriba aparece un cuadro **Buscar modelos**: escribe unas letras y pulsa Intro para elegir la primera coincidencia. Si el agente no arrancó como la app le pidió para sus modelos, el menú lo indica, con las palabras del propio agente sobre el motivo, y **Reintentar** vuelve a preguntar.
3. En **Opciones** encuentras **Esfuerzo** (para los agentes y modelos que lo tienen: Predeterminado, Bajo, Medio, Alto, etc.; para Grok Build, consulta [Esfuerzo en Grok Build](#effort-for-grok-build)) y **Permisos** (lo que el agente puede hacer sin preguntarte). Mayús+Tab en el cuadro de mensaje también cambia los permisos.

La página de inicio recuerda lo que elegiste para cada lugar donde trabajas (cada proyecto, cada carpeta y **Nueva carpeta de tarea**), en todos tus dispositivos: el modelo, el esfuerzo y los permisos de cada programa vuelven allí tal como los dejaste (consulta [Lo que recuerda la página de inicio](/guide/sessions#what-the-start-page-remembers)).

Un agente ACP distinto de Custom muestra sus opciones de **Modelo** y **Permisos** solo después de su primera sesión: enumeran lo que el agente ofreció la última vez que se ejecutó. Grok Build y Antigravity CLI son las excepciones: sus modelos (con los esfuerzos que admite cada uno) y sus modos de permisos aparecen en cuanto se configuran, porque la app les pide los modelos a sus programas y conoce los modos.

Con **Opciones** → **Confidencial** activado, **Se ejecuta en** es **Custom** y **Modelo** enumera solo los modelos que están en esta computadora o en tu red privada, con el mejor de ellos elegido primero: consulta [Mantener una sesión confidencial](/guide/sessions#keep-a-session-confidential).

En un teléfono, cada uno de estos menús se abre como una hoja desde la parte inferior de la pantalla.

## Cambiar de modelo en mitad de una sesión

En una sesión, el modelo, el esfuerzo y los permisos están bajo el cuadro de mensaje. Forman un solo chip que se lee como “Opus 5.5 · Alto · Planificar”: haz clic en él para ver **Modelo**, **Esfuerzo** y **Permisos**.

Elige otro modelo y la sesión continúa con él:

- Claude Code cambia al instante.
- Codex usa el nuevo modelo a partir de su siguiente turno.
- Custom lo usa desde su siguiente paso, incluso en mitad de un turno.
- Otro agente ACP cambia si ofrece varios modelos para elegir.

El **Esfuerzo** de la sesión funciona igual. Elige uno y el agente en ejecución lo usa desde su siguiente turno. Si el modelo al que cambias no admite el esfuerzo que tenías, el selector muestra el valor predeterminado de ese modelo, y el modelo se ejecuta con ese.

El menú de modelos empieza mostrando los modelos del propio agente de la sesión, los de todas sus cuentas con sesión iniciada en conjunto, ya que un plan puede tener un modelo que otro no tiene; en una sesión confidencial, solo lista los que están en esta computadora o en tu red privada. En cualquier otra sesión (salvo una de solo navegador), las pestañas en la parte superior del menú **Modelo** —y su cuadro **Buscar modelos**— te permiten elegir también un modelo de otro programa (**Claude Code**, **Codex**, **Custom**, **Antigravity CLI**, **Grok Build** o cualquier otro agente añadido), igual que el menú de la sesión (⋯) → **Continuar en**. Al elegir un modelo de otro programa se prepara el traspaso: tu siguiente mensaje continúa la conversación con ese programa en la misma sesión; Claude Code y Codex solo aparecen cuando has iniciado sesión en ellos. Una sesión detenida se reanuda con el último modelo que usó, a menos que elijas otro antes de enviar.

## Esfuerzo en Grok Build

Los modelos de Grok admiten un esfuerzo de razonamiento, la misma opción que te dan Claude Code y Codex:

- Grok 4.6 (y los modelos más nuevos que ofrezcan lo mismo): **xhigh**, **alto**, **medio** o **bajo**. **Alto** es el valor predeterminado.
- Grok 4.5: **alto**, **medio** o **bajo**.

En la página de inicio, elige **Grok Build** en **Se ejecuta en**, y luego **Opciones** → **Esfuerzo**: enumera los esfuerzos del modelo que elegiste, con **Predeterminado**. Aparecen en cuanto se añade Grok Build, incluso antes de su primera sesión. Una sesión de Grok Build en ejecución cambia su esfuerzo en su propio selector de **Esfuerzo** (el chip bajo el cuadro de mensaje), y una ejecución de una [app](/guide/apps) también admite uno. Cuando cambias una sesión a un modelo que no admite el esfuerzo que tenías (xhigh en Grok 4.5), el selector muestra el valor predeterminado de ese modelo, y con ese se ejecuta.

No es solo para Grok: cualquier otro agente que hable ACP y cuyos modelos ofrezcan esfuerzos obtiene la misma opción de **Esfuerzo**.

## Niveles: un modelo para cada tipo de trabajo

Los agentes eligen los modelos por nivel y no por nombre: **Rápido** para trabajos pequeños y muy claros cuyo resultado se puede comprobar, **Estándar** para tareas claras de tamaño medio, **Mejor** para el agente principal de una sesión, que planifica, lidera a los subagentes y revisa su trabajo, y **Máximo** para los problemas más difíciles. La mayor parte de un trabajo son partes claras que un modelo más barato resuelve bien, así que una sesión cuesta menos de esta forma sin que el resultado empeore: el modelo más potente sigue planificando el trabajo y revisándolo.

En la página de inicio, **Modelo** se abre en **Automático**: la sesión empieza en Mejor (el mismo **Automático** inicia las sesiones de una [tarea programada](/guide/tasks#model-effort-permissions-and-other-options), y una [app](/guide/apps) puede pensar con un nivel en lugar de con un modelo por nombre). Su agente principal encarga las partes claras a subagentes en Estándar y Rápido, y puede pasarse a Máximo cuando un problema resulta más difícil de lo que Mejor puede manejar (una corrección que ha fallado dos veces, una causa que no encuentra, una demostración); una línea en la conversación lo indica, con el motivo. Una petición no se envía a Máximo solo por cómo está redactada: Mejor resuelve la mayoría de lo que parece difícil, por menos. Elige en cambio un modelo por nombre y la sesión piensa con ese; sus subagentes siguen recibiendo niveles. Un agente tuyo puede pensar con un solo nivel (consulta [Con qué piensa un agente: los niveles](/guide/agents#what-an-agent-thinks-with-tiers)).

[Configuración → Agentes → Modelos → Niveles](/settings?s=models&find=Tiers) indica qué significa cada nivel para cada programa: una fila por nivel, con un interruptor junto al título del grupo para elegir el programa (**Claude Code**, **Codex** o **Custom**, y **Grok Build** y **Antigravity CLI** cuando están entre tus agentes; con más de tres, el interruptor tiene para sí la primera línea del grupo), y en cada fila un modelo y, para todos los programas menos Custom, un esfuerzo. El (i) de un nivel da más información sobre él. Al empezar, Rápido es Haiku, Estándar es Sonnet, Mejor es Opus y Máximo es el Fable más reciente para Claude Code; para Codex, Rápido es Luna, Estándar es Terra, Mejor es Sol y Máximo es Astra (en un plan sin alguno de ellos, el más cercano que ofrezca, con más esfuerzo para el nivel superior cuando dos comparten un modelo); para Grok Build, los cuatro niveles son el Grok más reciente, con esfuerzo low, medium, high y xhigh en la medida en que lo admita (un modelo mini, si el plan tiene uno, es Rápido; uno llamado Fast nunca se elige, porque es el mismo modelo al doble de precio); para Antigravity CLI, Rápido es Gemini 4 Hydrogen con low, Estándar es Gemini 4 Neon con medium, Mejor es Gemini 4 Neon con high y Máximo es Gemini 4 Carbon con high (en un plan sin alguno de ellos, el más cercano que ofrezca, con más esfuerzo para el nivel superior cuando dos comparten modelo, y con Hydrogen solo, los cuatro con más esfuerzo cada uno); los niveles de Custom se rellenan solos: un nivel que dejas sin tocar toma el modelo más reciente de su tipo entre los modelos que tiene Custom. Con tu plan de Claude, eso es Haiku para Rápido, Sonnet para Estándar, Opus para Mejor y el Fable más reciente para Máximo; si no, con tu plan de ChatGPT, Luna, Terra, Sol y Astra; si no, de los modelos de tu plan de Grok (su Grok más reciente y, para Rápido, uno mini donde lo haya); si no, de los modelos que añadiste que no están en esta computadora (OpenRouter, un endpoint) cuyos nombres indican una de esas familias. Un modelo de esta computadora nunca se elige por ti, porque su nombre no dice lo potente que es, y un modelo pequeño (Haiku, Luna) nunca pasa a ser Mejor: con solo modelos pequeños o locales, los niveles quedan vacíos hasta que elijas, y una sesión de Custom conserva entonces el modelo que eligió. Cuando Mejor nombra un modelo, la página de inicio ofrece **Automático** para Custom, y sus sesiones lideran a subagentes (subagentes de Hydor, como en todas las sesiones). En la pestaña **Custom** puedes nombrar cualquiera de sus modelos para un nivel (consulta [De dónde vienen los modelos de Custom](#where-customs-models-come-from)). Un Claude Code o Codex en el que no has iniciado sesión aparece atenuado en el interruptor, con una fila que dice que está **Sin configurar** y un botón **Configuración**; la sección se abre en el primer programa que puedes usar. Los niveles guardados para él se quedan como están, para cuando inicies sesión. Un nivel que dejas sin tocar sigue el modelo más reciente de su tipo en su programa. **Volver a los valores predeterminados**, en el menú **⋯** junto al título, los restablece, incluidas las elecciones de Custom.

Dos interruptores del grupo **Niveles en las sesiones**, bajo los niveles, indican cómo los usan las sesiones:

- **Liderar con subagentes** (activado al empezar): al agente principal de una sesión se le indica que planifique, encargue las partes claras a subagentes en niveles más baratos y revise su trabajo, y un subagente pedido sin nivel recibe Estándar. Desactivado, los agentes trabajan solos a menos que decidan otra cosa, y la página de inicio y el formulario de tareas no tienen Automático.
- **Máximo para problemas difíciles** (activado al empezar): un agente principal en Automático puede pasarse a Máximo cuando un problema resulta demasiado difícil para Mejor. Desactivado, las sesiones en Automático se quedan en Mejor.

## Los programas de agentes se instalan y se actualizan solos

Claude Code, Codex, Gemini CLI, Grok Build y los demás son programas de esta computadora. No tienes que instalarlos a mano. Antigravity CLI viene del instalador del propio Google, que se ejecuta al iniciar sesión en él (consulta [Antigravity CLI](#antigravity-cli)). Se actualiza solo.

Abre [Configuración → Agentes → Cuentas](/settings?s=accounts&find=Agent%20programs) y mira el grupo **Programas de agentes**. Enumera Claude Code, Codex, Gemini CLI, OpenCode, Qwen Code, Auggie, Grok Build y los agentes que necesitan un adaptador ACP, cada uno con la versión que ejecutan las sesiones y de dónde viene:

- **instalación propia**: lo instalaste tú (para Grok Build, también con el instalador de xAI, que lo deja en `~/.grok/bin`).
- **instalado por la app**: la app lo instaló en su propia carpeta.
- **viene con la app**: Codex se incluye con la app.
- **No está aquí: se instala solo la primera vez que se usa**: falta. Haz clic en **Instalar** para obtenerlo ahora.

Una fila también dice “… is out” cuando hay una versión más nueva disponible. La fila de Codex añade “yours in the terminal: …” cuando tienes además un Codex propio: las sesiones ejecutan el de la app, y una terminal ejecuta el tuyo.

Un programa que falta también se instala solo la primera vez que hace falta: Claude Code cuando inicias sesión en él o empiezas una sesión de Claude Code, un agente ACP cuando lo añades en Configuración → Agentes → Más agentes o empiezas una sesión con él, y Grok Build cuando pulsas **Iniciar sesión** para él. La app los instala con npm en su propia carpeta, así que no necesitas permisos de administrador.

Goose, Kimi CLI y algunos otros agentes no están en esta lista: instálalos tú (Configuración → Agentes → Más agentes muestra dónde conseguirlos). Antigravity CLI tampoco está: **Iniciar sesión** en Cuentas lo instala. Un agente que necesita un adaptador ACP se instala en dos partes, el adaptador y el agente en sí; la lista muestra una sola fila para ambos.

## Mantén actualizados los programas de agentes

Con [**Actualizar automáticamente**](/settings?s=accounts&find=Update%20automatically) activado, la última fila de **Programas de agentes** (está activado a menos que lo desactives), la app lleva cada programa de agente a su versión más reciente una vez al día. La primera ejecución llega unos diez minutos después de que la app se inicia.

- Las copias que instaló la app se actualizan con npm, en su propia carpeta. Codex cambia a una copia más nueva que la que venía con la app.
- Tus propias instalaciones se actualizan con su propio actualizador: `claude update` para Claude Code, `codex update` para Codex (el que ejecuta tu terminal), `opencode upgrade` para OpenCode, `grok update` para Grok Build.
- Gemini CLI, Qwen Code, Auggie, Grok Build o un agente con un adaptador ACP que instalaste con `npm install -g` se actualizan con npm, cuando tu usuario puede escribir en esa carpeta. Todo lo que se instaló de otra manera queda para que lo actualices tú, del modo en que lo instalaste.
- Claude Code sigue su propia línea de versiones: la estable cuando su configuración dice `"autoUpdatesChannel": "stable"`, y si no, la más reciente.
- Si desactivaste las actualizaciones propias de Claude Code con `DISABLE_AUTOUPDATER=1` (la imagen de Docker lo hace), la app tampoco actualiza tu Claude Code por sí sola. **Actualizar ahora** sí lo hace.

La app conserva una versión nueva solo cuando funciona como la usan las sesiones. Claude Code debe responder al empezar una sesión y listar sus modelos, Codex debe iniciar su servidor de app y listar sus modelos, y los demás deben iniciarse y decir su versión. Nada de esto requiere iniciar sesión ni consume nada de tu plan. Cada uno tiene un minuto para responder, y solo cuenta el tiempo en que la computadora está activa, así que una Mac que se suspende en medio de la comprobación no gasta el minuto. Uno que tarda en responder la primera vez (una Mac examina un programa nuevo antes de ejecutarlo por primera vez) se vuelve a iniciar con dos minutos más, y falla solo si tampoco responde entonces. Una versión que falla se deshace:

- Una copia que instaló la app, o una tuya que actualizó con npm, vuelve a la versión anterior.
- En tu propio Claude Code, las sesiones siguen ejecutando la versión anterior, que el instalador de Claude Code conserva junto a la nueva. El comando `claude` en una terminal se queda en la nueva. La fila dice «… did not work here».
- Una versión que falló no se vuelve a probar por sí sola, pero la siguiente sí, y **Actualizar ahora** la prueba de nuevo.

Bajo esa fila, se indica cuándo miró la app por última vez, por ejemplo «Up to date · checked 2h ago», con **Comprobar ahora** para volver a mirar. Cuando hay versiones más nuevas, lo dice, con **Actualizar ahora** para instalarlas todas a la vez (no hay un botón por programa); mientras trabaja, muestra qué programa está actualizando. Las líneas de abajo indican qué cambió la última actualización, por ejemplo «Claude Code 2.1.308 → 2.1.316», o por qué no se pudo instalar una versión.

Las sesiones que están en ejecución siguen con la versión con la que empezaron; las sesiones nuevas usan la nueva. Con **Actualizar automáticamente** desactivado, la app sigue mirando una vez al día y muestra lo que hay disponible, pero no instala nada hasta que hagas clic en **Actualizar ahora**.

## Inicia sesión en Claude Code, Codex y Grok Build

Claude Code y Codex necesitan iniciar sesión antes de poder funcionar, y también Grok Build y Antigravity CLI: aparecen aquí desde el principio, así que no hace falta añadirlos antes en Más agentes (consulta [Añadir Gemini CLI, OpenCode y otros agentes ACP](#add-gemini-cli-opencode-and-other-acp-agents)). Abre [Configuración → Agentes → Cuentas](/settings?s=accounts) (en un teléfono, Configuración es una lista de secciones: toca **Cuentas** en Agentes; el título de la parte superior te lleva de vuelta). El grupo **Cuentas** (su (i) dice que cada fila es el inicio de sesión de un agente, que usan sus sesiones, que iniciar sesión en uno lo añade a los agentes con los que puedes empezar una sesión, y que puedes añadir otra suscripción, una de trabajo y una personal por ejemplo: cada sesión empieza con una que tenga uso disponible, o con la que elijas) lista Claude Code, Codex, Grok Build y Antigravity CLI en ese orden, cada uno con todas sus cuentas: la propia (con la que ha iniciado sesión el programa en una terminal) y las que añadiste. Todas son iguales; las que tienen la sesión iniciada aparecen primero. Cada una muestra su correo, el plan y el método de inicio de sesión, o en rojo «Sin iniciar sesión» o lo que salió mal; un Grok Build o Antigravity CLI que aún no está vinculado dice «xAI · plan de Grok o clave de API» o «Google · plan de Google AI (Gemini)», con un botón **Iniciar sesión**. La cuenta propia de un programa que no tiene la sesión iniciada mientras otra de sus cuentas sí la tiene dice discretamente «Sin iniciar sesión y no es necesario: las sesiones usan tus otras cuentas».

Para iniciar sesión:

1. Haz clic en **Iniciar sesión** junto al agente.
2. Elige cómo:
   - Claude Code: **Suscripción de Claude** (tu plan de Claude) o **Consola (facturación de API)** (una cuenta de API de Anthropic).
   - Codex: **Código del dispositivo** o **Redirección del navegador**.
   - Grok Build: no hay nada que elegir, siempre inicia sesión con un código.
3. Haz clic en **Obtener enlace de inicio de sesión**.
4. Sigue los pasos que muestra el cuadro de diálogo:
   - Claude Code: abre el enlace (**Abrir la página de inicio de sesión**), aprueba el acceso en tu navegador, luego pega el código que muestra la página en **Pega el código de la página** y haz clic en **Terminar el inicio de sesión**.
   - Codex, Código del dispositivo: abre el enlace en cualquier dispositivo, inicia sesión en ChatGPT e introduce el código de un solo uso que muestra el cuadro de diálogo. El cuadro de diálogo se da cuenta por sí solo cuando terminas.
   - Codex, Redirección del navegador: después de iniciar sesión, tu navegador intenta abrir una página «localhost» y falla. Copia la dirección de esa página, pégala en **Pega la dirección localhost de tu navegador** y haz clic en **Terminar el inicio de sesión**.
   - Grok Build: recibes un enlace y un código de un solo uso. Abre el enlace en cualquier dispositivo, inicia sesión con tu cuenta de Grok y confirma el código (**2. Confirma este código**). No hay que pegar nada de vuelta: el cuadro de diálogo se da cuenta por sí solo cuando terminas. Cuando Grok Build no está en esta computadora, el cuadro de diálogo dice primero «Instalando primero Grok Build: tarda un minuto o dos.»

Cuando funciona, ves «Claude Code is signed in» (o Codex, o Grok Build). Si falla, el cuadro de diálogo dice por qué; haz clic en **Reintentar**. Si ya habías iniciado sesión en Grok Build o Antigravity CLI desde una terminal, **Iniciar sesión** solo lo vincula («Already signed in»). Un inicio de sesión terminado añade el agente a los que puedes usar para empezar una sesión.

Antigravity CLI, el agente de Google para tu plan de Google AI, tiene una fila **Antigravity CLI** propia en el mismo grupo. Su inicio de sesión funciona igual, con un código que se pega de vuelta, e instala primero el programa de Google cuando no está aquí: consulta [Antigravity CLI](#antigravity-cli).

Una vez que has iniciado sesión, el botón dice **Cambiar de cuenta**: inicia el mismo proceso para otra cuenta (en Grok Build, un código nuevo). **Cerrar sesión** está en el menú **⋯** de la fila: cierra la sesión del programa en esta computadora, para todas las terminales y editores que lo usan, después de que confirmes.

Si empiezas una sesión de Grok Build sin haber iniciado sesión, la página de la nueva sesión dice «Grok Build no tiene la sesión iniciada. Inicia sesión y la sesión empezará.» y abre el inicio de sesión; cuando lo terminas, la sesión empieza. Cuando Grok Build cierra sesión a mitad de una sesión, un aviso sobre su cuadro de mensaje te pide que inicies sesión, y la sesión continúa cuando lo hayas hecho (consulta [Cuando una cuenta ha cerrado sesión](#when-an-account-is-signed-out)). Una clave de API de xAI en `XAI_API_KEY`, en el entorno de los agentes, funciona para Grok Build en lugar de una suscripción.

El recorrido de bienvenida (desde **Ayuda** en la barra de iconos) te pregunta qué agentes y modelos quieres usar (entre ellos Claude, ChatGPT, Grok y Google AI (Gemini)) y también te guía por estos inicios de sesión, en un solo paso.

## Añade una segunda cuenta (de trabajo y personal)

Puedes iniciar sesión con más de una cuenta de Claude Code, Codex o Grok Build, por ejemplo un plan de trabajo y uno personal. Hydor empieza cada sesión con la que tenga más uso disponible, o con la que elijas.

1. Abre [Configuración → Agentes → Cuentas](/settings?s=accounts&find=Accounts).
2. Haz clic en **Añadir una cuenta**, junto al título del grupo **Cuentas**.
3. Elige **Claude Code**, **Codex** o **Grok Build** (Antigravity CLI nunca se ofrece: solo tiene un inicio de sesión, consulta [Antigravity CLI](#antigravity-cli)), escribe un nombre (hasta 40 caracteres, como «Trabajo» o «Personal») y haz clic en **Añadir e iniciar sesión**.
4. Se abre el cuadro de diálogo de inicio de sesión para la cuenta nueva. Inicia sesión como se describió antes.

Cada cuenta añadida inicia sesión por separado y conserva su propio historial de sesiones. Tu configuración, instrucciones, habilidades y complementos se comparten con la cuenta propia del programa, así que los cambios se aplican a ambas. En Claude Code, una carpeta en la que confiaste con su cuenta propia también es de confianza con una cuenta añadida, así que las reglas de permisos de la propia carpeta se aplican en sus sesiones. Sus sesiones también reciben los servidores MCP que añadiste a Claude Code, para todo tu trabajo y para la carpeta; un servidor en el que inicias sesión en el navegador sigue necesitando ese inicio de sesión para cada cuenta. Dos cuentas del mismo agente no pueden tener el mismo nombre.

Una cuenta de Grok Build añadida tiene su propia carpeta con su inicio de sesión y el historial de sesiones propio de Grok. Comparte la configuración propia de Grok Build: su configuración, reglas (`AGENTS.md`), habilidades, complementos e inicios de sesión de MCP.

Cada cuenta añadida tiene su propia fila, con **Iniciar sesión** o **Cambiar de cuenta**; su menú **⋯** tiene **Cerrar sesión**, **Cambiar nombre** y **Quitar**:

- **Cambiar nombre** pide un nombre nuevo.
- **Cerrar sesión** cierra la sesión de la cuenta. Una sesión que se ejecuta con ella pasa a otra cuenta con tu siguiente mensaje (con **Cambiar de cuenta en un límite** activado), o no puede funcionar hasta que la cuenta vuelva a iniciar sesión.
- **Quitar** saca la cuenta de la app. Sus sesiones desaparecen de la lista, pero su historial permanece en el disco, a menos que también marques **Eliminar también su inicio de sesión y el historial de sus sesiones**. No puedes quitar una cuenta mientras haya sesiones ejecutándose con ella: deténlas primero.

La [página de Uso](/usage) muestra una tarjeta por cada cuenta añadida de Claude Code, Codex o Grok Build, con sus propios límites.

## Elige la cuenta con la que se ejecuta una sesión

Cuando el agente que elegiste tiene dos o más cuentas entre las que elegir, las **Opciones** de la página de inicio muestran una fila **Cuenta** (la cuenta propia de un programa que no tiene la sesión iniciada se omite una vez que has añadido otra). Haz clic en ella:

- **Automático** («La que tenga más uso disponible») es la primera fila y la predeterminada. Hydor empieza cada sesión con una cuenta con sesión iniciada que tenga uso disponible para su modelo, la menos usada primero. Las sesiones en curso cuentan un poco, así que las sesiones que empiezas a la vez se reparten entre tus cuentas. Primero van las cuentas con plan, luego los planes gratuitos, luego las cuentas sin límites de plan (que se facturan por uso). Nunca se usa una cuenta sin sesión iniciada, ni una cuyo plan rechazó el modelo. Cuando todas las cuentas están en su límite, la sesión empieza con la que se restablece primero (una sesión de Claude Code puede seguir con crédito de API en su lugar, ver más abajo).
- Cada cuenta tiene una línea bajo su nombre: cuánto de su uso se ha consumido («49% usado»), «En su límite · se restablece en 2 días», «Sin límites de plan» o «Sin iniciar sesión» (esa no se puede elegir). La cuenta propia de un programa se nombra con su correo, o «La cuenta propia de Claude Code» mientras no se conoce su correo; las demás tienen los nombres que les diste.
- **Administrar cuentas** abre Configuración → Agentes → Cuentas.

Elige una cuenta y las nuevas sesiones de ese agente empiezan con ella, mientras pueda aceptarlas; la página de inicio la recuerda, igual en todos los lugares. Cuando no tiene la sesión iniciada o se ha agotado, otra toma el relevo (con **Cambiar de cuenta en un límite** activado, más abajo). Con ese ajuste desactivado no hay **Automático**: una sesión empieza con la cuenta que elegiste, o si no con la primera que tenga la sesión iniciada, y se queda ahí.

Los subagentes de Hydor también están en Automático, y también el trabajo que empieza por sí solo, como las tareas programadas. Cuando elegiste una cuenta para una sesión, los subagentes de Hydor que ella empieza por su cuenta en su propio programa se ejecutan con esa.

Cuando su agente tiene dos o más cuentas, una sesión muestra el nombre de su cuenta, con un icono de persona, en la parte superior de la sesión. Si esa cuenta alcanza un límite de uso, el aviso de límite sobre el cuadro de mensaje trata de esa cuenta. En la página de inicio, el aviso aparece en Automático solo cuando todas las cuentas con sesión iniciada están en su límite, y trata de la que vuelve primero; las cuentas sin sesión iniciada no cuentan.

Para pasar una sesión a otra cuenta por ti mismo, haz clic en el chip **Cuenta** de la sesión y elige una (lista las cuentas, sin Automático). Esto funciona para sesiones de Claude Code, Codex y Grok Build, y surte efecto desde tu siguiente mensaje. El historial de Grok de una sesión de Grok Build se mueve con ella; si Grok no puede reabrirla con la otra cuenta, empieza de nuevo allí, con una nota.

## Usa todas tus cuentas: cambia en un límite

Con dos o más cuentas del mismo agente, la app las usa todas: las sesiones nuevas empiezan con una que aún tiene uso, y cuando una cuenta se queda sin uso, tu trabajo continúa con otra. Abre [Configuración → Agentes → Cuentas](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) y busca **Cambiar de cuenta en un límite**, en el grupo **En un límite de uso** bajo **Cuentas**, que aparece en cuanto añades cualquier cuenta, incluida la de Grok Build (su (i) dice que las sesiones nuevas empiezan con la cuenta que más uso tenga disponible, y que cuando la cuenta de una sesión se queda sin uso o cierra sesión, la sesión pasa a otra cuenta de ese agente que aún tenga uso y continúa). Está activado desde el principio, y funciona mientras no haya ningún navegador abierto. Desactívalo ahí si prefieres elegir la cuenta tú: entonces no hay **Automático**, y ninguna sesión cambia de cuenta por sí sola.

- Cuando un turno se detiene porque la cuenta de la sesión alcanzó su límite de uso, la app elige otra cuenta con sesión iniciada del mismo agente que aún tenga uso (la menos usada), mueve la sesión allí con todo su historial y envía «… reached its usage limit, so this session now runs on …. Continue where you left off.» Una nota breve en la parte inferior de la pantalla dice a qué cuenta se movió.
- Los subagentes que una sesión de Claude Code ejecuta en segundo plano también continúan. Los que aún están trabajando cuando llega el límite se detienen en su siguiente paso con su trabajo conservado, y la app los espera (dos minutos como máximo) antes de mover la sesión. El mensaje entonces los nombra, y el agente continúa cada uno donde se detuvo. Si solo los subagentes alcanzan un límite (uno solo para su modelo), la sesión se mueve cuando su turno ha terminado y ninguno de ellos sigue trabajando.
- Los subagentes de Hydor (las sesiones que un agente inicia para hacer parte de su trabajo) son sesiones propias, así que cada uno se mueve por sí solo cuando un límite detiene su turno. El agente que lo inició se entera de que continúa, no de que falló, y recibe su respuesta cuando termina.
- Cuentan todas las cuentas de un programa, la propia y las que añadiste. Las cuentas de Claude Code toman el relevo de las de Claude Code, las de Codex de las de Codex, las de Grok Build de las de Grok Build. Antigravity CLI no tiene otras cuentas a las que pasar, así que esto nunca se aplica a él (consulta [Antigravity CLI](#antigravity-cli)).
- Una cuenta de Grok Build está en su límite cuando se agota el uso de su plan para el periodo (una semana, por regla general) y no le quedan ni créditos prepagados ni pago por uso. La sesión entonces pasa a otra cuenta de Grok con sesión iniciada que aún tenga uso (la menos usada) y continúa con «… reached its usage limit, so this session now runs on …». Un límite de frecuencia breve (una ráfaga de solicitudes) no mueve nada: pasa por sí solo. El aviso de límite sobre el cuadro de mensaje también se muestra en las sesiones de Grok.
- Un objetivo que dirige la app es de la app, así que sigue adelante en la cuenta nueva. Un objetivo escrito como `/goal` en Codex se mueve con la sesión y sigue adelante.
- Lo que cuenta es el uso que queda para el modelo de la sesión. Un límite de un solo modelo, como un límite semanal de Fable, solo detiene las sesiones con ese modelo: una sesión con Sonnet u Opus aún pasa a una cuenta que solo agotó su parte de Fable. Una cuenta cuyo plan no incluye el modelo de la sesión se omite para ella (Claude Code dice que el modelo «requires usage credits», como ocurre con Fable en un plan Pro): la sesión pasa a una cuenta cuyo plan incluye el modelo, o espera a que la primera de ellas se restablezca, y la nota dice «El plan de … no incluye …».
- Si Claude Code detiene tu solicitud por un problema de facturación de la suscripción (no puede usar la suscripción de la cuenta, normalmente porque un pago está vencido), el turno se marca como fallido y esa cuenta se omite a partir de ese momento, también después de un reinicio: ninguna sesión se traslada a ella ni empieza en ella. Se vuelve a usar cuando su uso vuelve a mostrar los límites de su plan (después de que pagues o renueves), cuando un turno en ella se completa, o cuando vuelves a iniciar sesión en ella o la eliges para una sesión; si no, se vuelve a probar después de un día como máximo. Con **Cambiar de cuenta en un límite** activado, Hydor continúa tu última solicitud en otra cuenta con la sesión iniciada y una suscripción a Claude que muestra uso disponible para el modelo. Cuando ninguna tiene margen, la sesión continúa por sí sola en la primera cuenta que vuelva a estar disponible, con **Reanudar tras los límites de uso** activado, y su aviso indica cuándo; el agente que inició un subagente de Hydor recibe el aviso de que este continúa, no de que falló. Si Hydor no puede cambiar de cuenta, el error de facturación sigue visible en la sesión.
- Cuando todas las cuentas están en su límite, nada se mueve (a menos que **Usar crédito de API en un límite** esté activado, más abajo, para Claude Code). Con **Reanudar tras los límites de uso** activado, la sesión continúa cuando se restablece la primera cuenta, con esa cuenta. El aviso de límite en la página de inicio nombra entonces esa cuenta y cuándo se restablece (“Work se restablece primero, en 3 h 36 min”). Esto vale también para las sesiones de Grok Build. Más en [Uso, límites y costos](/guide/usage#continue-sessions-automatically-after-a-limit).
- Justo después de que se restablezca el límite de una cuenta, la app vuelve a leer su uso antes de decidir a dónde va una sesión en espera, así que la sesión se mueve allí de inmediato en lugar de pasar a la cuenta en cuyo límite sigue.
- Las sesiones que se mueven solas van de una en una: cuando una cuenta vuelve a tener uso mientras esperan varias sesiones, cada una se mueve solo cuando en el uso de esa cuenta ya se ve lo que gastó la anterior. Cuando las sesiones movidas allí han usado cerca de la mitad del margen que tenía la cuenta cuando llegó la primera, no admite más mientras trabajan, para que tengan espacio para seguir. Las demás esperan a la siguiente cuenta que vuelva, y su aviso dice por qué (“A Work 3 todavía le queda uso, reservado para las 4 sesiones que se movieron allí.”). Un mensaje que envías a una sesión en espera, o una sesión nueva que inicias, nunca se retiene por esto.
- Si una sesión no se puede mover, una nota breve en la parte inferior de la pantalla dice por qué, y la sesión se queda en su cuenta: con **Reanudar tras los límites de uso** activado, continúa cuando esa cuenta se restablece. Una copia del historial de la sesión que un movimiento anterior dejó en la otra cuenta no impide moverla: el historial reemplaza esa copia, y lo que la copia tenga de distinto va a la **Papelera** de la página Archivos.
- Una sesión nueva con una cuenta que elegiste y que está en su límite o sin sesión iniciada empieza en cambio con una que aún tiene uso (cuando ninguna tiene, con la cuenta que se restablece primero, para que su aviso indique cuándo continúa allí). Un mensaje que envías a una sesión cuya cuenta está en su límite o sin sesión iniciada mueve primero la sesión, para que el mensaje no sea rechazado; lo mismo hace una bifurcación. Con tu mensaje, el agente se entera de que ahora se ejecuta con una cuenta que aún tiene uso, así que no espera al restablecimiento de la cuenta anterior, y de cuáles de sus subagentes pueden continuar.
- Las sesiones abiertas en VS Code o en una terminal se quedan en su cuenta.
- Los restablecimientos de límites (créditos de restablecimiento de Codex, concesiones de restablecimiento de Claude) y el crédito de API siguen siendo solo para Claude Code y Codex.
- Las preguntas rápidas propias de la app a Claude Code o Codex (el modelo auxiliar en **Automático**, los pasos rápidos de modelo de una app, los mensajes de commit, las descripciones de pull request, las sugerencias de comandos) consultan primero tus cuentas con sesión iniciada que aún tienen uso, y pasan a la siguiente cuando una no puede responder. Cuando ni Claude Code ni Codex pueden responder, interviene uno de tus modelos Custom (consulta [Cuando una cuenta no tiene la sesión iniciada](#when-an-account-is-signed-out)).

## Cuando una cuenta ha cerrado sesión

Una cuenta de Claude Code, Codex o Grok Build puede quedarse sin sesión iniciada: su inicio de sesión terminó o fue revocado, y el programa dice "Not logged in · Please run /login" o "401 Unauthorized". Hydor lo lee del propio programa (su estado y su uso), así que lo sabe antes de que se rechace un mensaje. Una cuenta sin sesión iniciada se pasa por alto hasta que vuelva a iniciarse sesión, aquí o en una terminal (la app lo detecta en pocos minutos mientras está abierta). Un inicio de sesión revocado aún puede parecer activo para el programa: cuando es rechazado, la cuenta se pasa por alto durante 15 minutos y luego se vuelve a probar. La app lo resuelve por su cuenta siempre que puede, y te pide iniciar sesión de nuevo solo cuando nada más puede hacer el trabajo. (Para un Claude Code o Codex en el que nunca iniciaste sesión aquí, te pide iniciar sesión, sin “de nuevo”, y Hydor no empieza sus sesiones ni sus subagentes de Hydor: en su lugar, explica por qué.)

**Sesiones de Grok Build y Antigravity CLI.** Cuando una de ellas es rechazada por su inicio de sesión a mitad de un turno, la sesión se detiene, y un aviso sobre su cuadro de mensaje dice "<cuenta> tiene la sesión cerrada" con un botón **Iniciar sesión**; cuando inicias sesión, continúa por sí sola. Una sesión de Antigravity CLI solo lo hace cuando has terminado tú el inicio de sesión, en el diálogo del aviso o en Configuración; cuando Hydor solo detecta un inicio de sesión, el aviso desaparece y la sesión dice "Antigravity CLI vuelve a funcionar. Envía un mensaje para continuar.", porque Hydor no envía a Antigravity CLI ningún mensaje que no hayas enviado tú. Antigravity CLI no tiene otra cuenta a la que pasar, y su fila en Cuentas la muestra sin sesión iniciada; una sesión de Grok Build también puede pasar a otra cuenta con sesión iniciada con tu siguiente mensaje, con **Cambiar de cuenta en un límite** activado. Si empiezas una sesión mientras su cuenta no tiene la sesión iniciada, la página de la nueva sesión dice "Antigravity CLI no tiene la sesión iniciada. Inicia sesión y la sesión empezará." (o Grok Build) y abre el mismo inicio de sesión; cuando lo terminas, la sesión empieza. Si en cambio cierras el inicio de sesión, tu mensaje espera en el cuadro de la página de inicio.

- **Tus sesiones.** Cuando la cuenta de una sesión ha cerrado sesión, y [Cambiar de cuenta en un límite](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) está activado (lo está desde el principio), la sesión pasa, con todo su historial, a otra cuenta con sesión iniciada del mismo agente que aún tenga uso disponible. Un mensaje que envías, o una bifurcación, la mueve primero, para que no sea rechazado; tras un turno rechazado de Claude Code o Codex, la sesión se mueve y continúa allí. Una nota breve en la parte inferior de la pantalla dice "<sesión>: <cuenta> ha cerrado sesión, así que continúa en <otra cuenta>", y al agente se le dice "… ha cerrado sesión, así que esta sesión ahora se ejecuta en …. Continúa donde lo dejaste."
- **Cuando una sesión no puede pasar a otra cuenta.** Con **Cambiar de cuenta en un límite** desactivado, o cuando ninguna otra cuenta de ese agente tiene uso disponible, la sesión se detiene. Un aviso sobre su cuadro de mensaje dice "<cuenta> ha cerrado sesión" y "Esta sesión continuará cuando inicies sesión de nuevo.", con un botón **Iniciar sesión**. Cuando vuelves a iniciar sesión, aquí o en una terminal, la sesión continúa por sí sola, y al agente se le dice "Has vuelto a iniciar sesión. Continúa donde lo dejaste."
- **Trabajo en segundo plano.** Las tareas pequeñas del [modelo auxiliar](/settings?s=models&find=Helper%20model) en **Automático** (títulos de sesiones, notas de memoria, resumen de [tu perfil](/guide/memory#your-profile), los pasos rápidos de un modelo en una app, mensajes de commit, descripciones de pull request…) pasan por alto una cuenta sin sesión iniciada. Primero se consultan las cuentas con sesión iniciada de Claude Code, las que aún tienen uso antes que las que están en un límite, y después las de Codex de la misma manera. Un programa en el que no tienes la sesión iniciada no se arranca en absoluto. Cuando ni Claude Code ni Codex pueden responder (sin sesión iniciada, en un límite o no instalados), lo hace uno de tus modelos **Custom**: el que nombra el nivel **Rápido** de Custom en [Configuración → Agentes → Modelos → Niveles](/settings?s=models&find=Tiers) (después **Estándar**, y para los trabajos grandes poco frecuentes **Mejor**, luego **Máximo**), o si no el modelo más barato que hayas añadido (un modelo en esta computadora cuenta como gratuito). También cuentan los modelos de un plan de Grok vinculado, ya que responden mediante Grok Build, otro programa distinto de esos dos, así que con solo un plan de Grok vinculado este trabajo se ejecuta en él. Se prueban como máximo dos. Lo que cuesta cuenta igual que el uso de cualquier modelo Custom.
- **El aviso para iniciar sesión.** Solo cuando nada pudo hacer el trabajo y una cuenta había cerrado sesión, aparece una tarjeta en todas las páginas, abajo a la derecha (encima del cuadro de mensaje en un teléfono). Su título es "Vuelve a iniciar sesión en Claude Code" (o Codex, Grok Build o Antigravity CLI; "Inicia sesión en Claude Code" cuando nunca has iniciado sesión en él aquí), debajo "<cuenta> ha cerrado sesión." (el nombre o correo de la cuenta, o "la cuenta propia de Claude Code"), y por qué lo pide: "El trabajo en segundo plano lo necesita (resumir tu perfil), y ninguna otra cuenta ni modelo Custom pudo hacerlo." o, para una sesión que detuvo, "… continuará cuando inicies sesión." **Iniciar sesión** abre el mismo diálogo de inicio de sesión que [Configuración → Agentes → Cuentas](/settings?s=accounts). **Ahora no** oculta la tarjeta durante una hora; una sesión que se detiene por ello vuelve a mostrar la tarjeta, y el aviso en esa sesión permanece. Mientras una sesión que detuvo está en pantalla, pregunta el aviso sobre su cuadro de mensaje, y la tarjeta no lo tapa. Se muestran como máximo dos tarjetas a la vez, y luego "+N más" te lleva a Configuración → Agentes → Cuentas. Una tarjeta desaparece cuando la cuenta vuelve a tener la sesión iniciada, desde la tarjeta, desde Configuración o en una terminal (la app lo detecta en pocos minutos mientras está abierta). Un inicio de sesión de Antigravity CLI hecho en una terminal no se detecta así: usa **Iniciar sesión** en la tarjeta. También desaparece cuando el trabajo en segundo plano vuelve a hacerse de otra manera (otra cuenta o un modelo Custom responde). Cuando Claude Code y Codex han cerrado sesión, solo se pregunta por Claude Code, que responde primero.

Tu perfil también lo muestra: cuando el resumen falló porque una cuenta ha cerrado sesión, el motivo que aparece debajo lo indica ("Tu cuenta de Claude Code “Work” ha cerrado sesión, y ninguna otra cuenta ni modelo Custom pudo hacer esto: vuelve a iniciar sesión (Configuración → Agentes → Cuentas).", o "Claude Code ha cerrado sesión, y ninguna otra cuenta ni modelo Custom pudo hacer esto: …" para la cuenta propia del programa mientras no se conoce su correo) y aparece la tarjeta.

**Cuando Google te pide que verifiques la cuenta.** Google puede pedirlo antes de que Antigravity CLI vuelva a funcionar. Sus sesiones se siguen abriendo, pero a un mensaje solo se responde "Verification Required". Entonces Hydor lee una vez el uso de tu plan con Antigravity CLI, que es de donde sale la página de Google, y te lo pide en la sesión: un aviso sobre su cuadro de mensaje dice "Google te pide que verifiques esta cuenta antes de que Antigravity CLI vuelva a funcionar." y "Esta sesión continúa cuando lo hayas hecho.", con **Verifica tu cuenta**, que abre la página de Google, y **Comprobar de nuevo**. En las demás páginas, una tarjeta dice lo mismo, además con **Ahora no**. Cuando hayas verificado la cuenta, pulsa **Comprobar de nuevo** en el aviso: cuando Antigravity CLI vuelve a funcionar, el aviso desaparece y la sesión continúa de inmediato, y al agente se le dice "Account verified. Continue where you left off." Una comprobación en otro sitio (abrir la [página de Uso](/usage), su **Actualizar** o el **Comprobar de nuevo** de su tarjeta) solo quita el aviso, y la sesión dice "Antigravity CLI vuelve a funcionar. Envía un mensaje para continuar." Mientras Google siga pidiéndolo, una nota dice "Google sigue pidiéndote que verifiques esta cuenta". Iniciar sesión de nuevo, por ejemplo con otra cuenta, también quita el aviso, y la sesión continúa.

## Usar crédito de API cuando todas las cuentas están en su límite

Si tienes una clave de API de Anthropic (desde [console.anthropic.com](https://console.anthropic.com) → API keys), tus sesiones de Claude Code pueden seguir con ella cuando todas las cuentas de Claude Code están en su límite de uso, en lugar de detenerse. Cuesta dinero: Anthropic factura la sesión a precios de API mientras se ejecute así, y no queda cubierta por tu suscripción.

1. Abre [Configuración → Agentes → Cuentas](/settings?s=accounts&find=Use%20API%20credit%20at%20a%20limit). En la fila de una cuenta de Claude Code en **Cuentas** (la cuenta propia del programa, o una que añadiste), haz clic en **⋯** y luego en **Añadir clave de API…**.
2. Pega la clave en **Clave de API de Anthropic** y haz clic en **Guardar clave**. La app la comprueba con Anthropic y la guarda cifrada en esta computadora. La fila muestra entonces una etiqueta **Crédito de la API**. **Cambiar clave de API…** la reemplaza y **Quitar clave de API** la elimina.
3. Activa **Usar crédito de API en un límite**, en el grupo **En un límite de uso** (su (i) dice que cuando todas las cuentas de Claude Code están en su límite de uso, las sesiones siguen facturadas a la clave de API de Anthropic de una cuenta en lugar de detenerse, y que está desactivado hasta que lo actives). Aparece cuando Claude Code tiene la sesión iniciada o has añadido una cuenta de Claude Code.

Qué ocurre entonces:

- Cuando la cuenta de una sesión de Claude Code llega a su límite de uso, la app prueba primero lo que hace **Cambiar de cuenta en un límite**: otra cuenta con uso disponible. Solo cuando ninguna tiene uso disponible, y el ajuste está activado, la sesión sigue facturada a la clave de API.
- La sesión se queda en su propia cuenta, así que su historial no se mueve. Si esa cuenta no tiene clave, se usa la clave de otra cuenta de Claude Code.
- La sesión muestra una etiqueta **Crédito de la API** junto a su cuenta, arriba. Pasa el cursor por encima para ver el motivo.
- Cuando un plan vuelve a tener uso, la sesión vuelve a él después de que termine su siguiente turno: a su propia cuenta, o a otra con uso disponible. No tienes que hacer nada.
- Si la app no puede leer el uso de una cuenta, nunca pasa tu trabajo a la facturación de la API.
- Codex no se ve afectado: no tiene crédito de API.

## Añadir Gemini CLI, OpenCode y otros agentes ACP

Abre [Configuración → Agentes → Más agentes](/settings?s=agents&find=Agents%20that%20speak%20ACP).

- **Tus agentes** (aparecen junto a Claude Code y Codex cuando empiezas una sesión) muestra primero Custom y después los agentes que añadiste. Cada uno muestra una marca de verificación cuando su programa está instalado aquí, o una cruz y «no instalado».
- **Agentes que hablan ACP** (instala uno, inicia sesión una vez en su propia CLI y luego añádelo aquí) muestra los agentes conocidos que aún no has añadido: Gemini CLI, OpenCode, Qwen Code, Goose, Kimi CLI, Auggie, Grok Build, Antigravity CLI y otros. Los instalados aparecen primero. Una fila que dice «No instalado» indica cómo conseguirlo. La lista muestra los primeros que no están instalados; **Mostrar todo** muestra el resto.

Para añadir uno:

1. Haz clic en **Añadir** al final de su fila. El botón destaca cuando el programa ya está instalado.
2. Si la app sabe cómo instalarlo (Gemini CLI, OpenCode, Qwen Code, Auggie, Grok Build y los agentes que necesitan un adaptador ACP), lo instala ahora, en segundo plano. Goose, Kimi CLI y los demás los instalas tú, con el comando o la dirección que aparece en su fila. Antigravity CLI se instala cuando inicias sesión en él.
3. Inicia sesión una vez en el programa del propio agente: abre la [Terminal](/terminal), ejecuta su comando (por ejemplo `gemini`) y sigue su inicio de sesión. Si te lo saltas, una sesión te lo indica: «Gemini CLI no ha iniciado sesión. Ejecuta gemini una vez en una terminal e inicia sesión allí, y vuelve a intentarlo». Grok Build y Antigravity CLI son las excepciones: inician sesión en [Configuración → Agentes → Cuentas](/settings?s=accounts), y tras **Añadir** cualquiera de los dos, la nota al pie de la pantalla tiene un botón **Iniciar sesión** que lleva allí.

Gemini CLI es para una clave de la API de Gemini o una licencia de Gemini Code Assist Standard o Enterprise; su preajuste aquí lo inicia con `--acp`. Desde el 18 de junio de 2026 ya no atiende a Google AI Pro y Ultra (ni a Gemini Code Assist para particulares): usa Antigravity CLI para esos planes.

El agente aparece ahora en la lista **Se ejecuta en** de la página de inicio.

Para cambiar un agente añadido, haz clic en **Editar**. Para quitarlo, abre su menú **⋯**, elige **Quitar** y confirma: sus sesiones siguen en la lista, pero para continuarlas hay que volver a configurar el agente. Custom viene integrado: su fila dice «Integrado: modelos de OpenRouter, Ollama y vLLM, en Configuración → Modelos» y tiene un botón **Modelos** en lugar de Editar y Quitar.

### Grok Build

**Grok Build** es el agente de programación de xAI (el programa `grok`). Pulsa **Iniciar sesión** en su fila **Grok Build** en [Configuración → Agentes → Cuentas](/settings?s=accounts) y ya está (**Añadir** en su fila aquí también funciona): la app lo instala desde npm (`@xai-official/grok`) la primera vez que hace falta, o usa uno que ya esté aquí, incluido uno del instalador propio de xAI en `~/.grok/bin`. Después aparece en **Programas de agentes** y se mantiene actualizado junto con los demás. Hydor lo ejecuta mediante ACP, con las herramientas propias de la app, las tarjetas de aprobación y los modelos de Grok.

**Permisos.** Una sesión tiene **Preguntar**, **Aceptar ediciones** y **Omitir** en **Opciones**, como la de Claude Code (consulta [Qué significa cada modo de permisos](/guide/sessions#what-each-permissions-mode-means)).

Inicia sesión de forma distinta a los demás agentes ACP: no en la Terminal, sino en [Configuración → Agentes → Cuentas](/settings?s=accounts), donde su fila **Grok Build** está desde el principio (consulta [Iniciar sesión en Claude Code, Codex y Grok Build](#sign-claude-code-codex-and-grok-build-in)). Ahí también puedes añadir más cuentas de Grok.

### Antigravity CLI

**Antigravity CLI** es el agente de programación de Google para la terminal (el programa `agy`), y el que funciona con tu plan de Google AI. Desde el 18 de junio de 2026 Gemini CLI ya no atiende a Google AI Pro y Ultra (ni a Gemini Code Assist para particulares). Gemini CLI se mantiene para una clave de la API de Gemini o una licencia de Gemini Code Assist Standard o Enterprise.

**La instalación.** Google pide que otras apps no incluyan ni modifiquen el programa, y que se instale con el instalador del propio Google. Por eso la app viene sin él, y cuando `agy` no está en esta computadora, **Obtener enlace de inicio de sesión** en la fila **Antigravity CLI** de [Configuración → Agentes → Cuentas](/settings?s=accounts) ejecuta primero el instalador de Google, tal cual, en segundo plano: «Instalando primero Antigravity CLI con el instalador de Google: tarda un minuto o dos.» No hay nada que abrir ni escribir. Instala `agy` en `~/.local/bin` (en Windows, en `%LOCALAPPDATA%\agy\bin`), y si cierras el diálogo, sigue hasta terminar. Cuando no puede, el diálogo dice por qué y muestra el comando para que lo ejecutes tú; **Página de Google**, en el diálogo, cuenta más. Su fila en [Configuración → Agentes → Más agentes](/settings?s=agents&find=Agents%20that%20speak%20ACP) también muestra el comando. En macOS y Linux, es este:

```
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

En Windows, en PowerShell:

```
irm https://antigravity.google/cli/install.ps1 | iex
```

Se actualiza solo, por lo que no está entre los **Programas de agentes** que la app mantiene actualizados.

**Iniciar sesión.** [Configuración → Agentes → Cuentas](/settings?s=accounts) muestra una fila **Antigravity CLI** desde el principio, con un inicio de sesión propio (si ya iniciaste sesión en `agy` en una terminal, **Iniciar sesión** solo lo vincula, y un inicio de sesión terminado lo añade a los agentes con los que puedes empezar una sesión):

1. Haz clic en **Iniciar sesión** y luego en **Obtener enlace de inicio de sesión**. Si Antigravity CLI aún no está instalado, eso tarda primero un minuto o dos.
2. Haz clic en **1. Abre este enlace**: es la página de inicio de sesión de Google. Inicia sesión con tu cuenta de Google, una personal con Google AI Pro, Ultra, Plus o el plan gratuito de Antigravity. La página muestra entonces un código.
3. Pega el código en **2. Pega el código de la página** (o la dirección completa de la página a la que llegues) y haz clic en **Terminar el inicio de sesión**.

La fila muestra entonces el correo electrónico y el plan (Google AI Pro, por ejemplo) una vez que se haya abierto una sesión. **Cerrar sesión**, en el menú **⋯** de la fila, cierra la sesión de Antigravity CLI en esta computadora, para todos los programas que lo usan. En la app de terminal, `hydor accounts sign-in antigravity` hace el mismo inicio de sesión. Si empiezas una sesión mientras está sin iniciar sesión, la página de la nueva sesión ofrece iniciar sesión y empieza la sesión cuando lo terminas; si cierra sesión a mitad de una sesión, ahí mismo se te pide que la inicies de nuevo. Google también puede pedirte que verifiques la cuenta antes de que el programa vuelva a funcionar (consulta [Cuando una cuenta ha cerrado sesión](#when-an-account-is-signed-out)).

**Modelos y esfuerzo.** En la página de inicio y en una sesión, **Modelo** muestra los modelos propios de Antigravity CLI (modelos Gemini 4, modelos Claude y otros que ofrezca tu plan) y **Esfuerzo** (en **Opciones** en la página de inicio) los niveles de razonamiento del que elijas, como low, medium, high y xhigh. Los Orchestrators de Google (un modelo que planifica, emparejado con Hydrogen, que hace el trabajo) quedan fuera del menú: los [niveles](#tiers-a-model-for-each-kind-of-job) lo hacen con subagentes que puedes ver, abrir y detener. Una sesión que se ejecuta en uno lo conserva. **Permisos** tiene **Preguntar**, **Aceptar ediciones**, **Automático**, **Planificar** y **Omitir**, como los de Claude Code: en **Omitir** nunca pregunta (consulta [Qué significa cada modo de permisos](/guide/sessions#what-each-permissions-mode-means)). Sus tarjetas de aprobación funcionan como con otros agentes ACP, y las herramientas propias de la app (búsqueda, páginas, subagentes) se ejecutan sin preguntar, como en Claude Code y Codex. Antigravity CLI le muestra a su modelo solo una parte de una larga lista de herramientas, así que Hydor le da directamente las principales (entre ellas subagentes, búsqueda web, el navegador y el uso de la computadora) y una más, `call_tool`, que llega a todas las demás.

**Automático y subagentes.** **Modelo** se abre en **Automático**, como para Claude Code y Codex: una sesión que empiezas piensa con Mejor (Gemini 4 Neon con high al empezar), encarga las partes claras a subagentes de Hydor en Estándar (Gemini 4 Neon con medium) y Rápido (Gemini 4 Hydrogen con low) y puede pasarse sola a Máximo (Gemini 4 Carbon con high). Sus subagentes también se ejecutan en Antigravity CLI, con tu plan y en el modo de permisos de la propia sesión: te preguntan antes de ejecutar comandos cuando ella lo hace, y nunca en **Omitir**. Sus respuestas le llegan solas. Cuando el límite del plan la ha detenido, esperan en la cola sobre el cuadro de mensaje hasta que pulses **Reanudar**.

**Qué significan aquí los términos de Google.** Desde el 30 de noviembre de 2026, los [términos de Google](https://antigravity.google/terms) (punto 6) permiten ejecutar Antigravity CLI sin modificar dentro de la interfaz de otra app (mediante ACP, como hace Hydor), como subagente de otro agente y sin interfaz. No permiten su inicio de sesión en otro software, el programa como modelo en bruto detrás de otro agente, ni compartir o agrupar un plan entre personas: Google puede entonces suspender el acceso a Antigravity (puedes apelar, y la cuenta de Google no se ve afectada). Una vez configurado, la app dice bajo su fila: «Google permite Antigravity CLI en las sesiones de otras apps y como subagente. Hydor lo limita a las sesiones que empiezas y a sus subagentes, con un solo inicio de sesión: ni programaciones ni nada más que empiece por sí solo.» En Hydor eso significa:

- **Un solo inicio de sesión.** Google no admite cambiar entre cuentas, así que no puedes añadir más cuentas de Antigravity CLI: **Añadir una cuenta** no lo ofrece y **Cambiar de cuenta en un límite** nunca se aplica a él.
- **Sesiones que empiezas y sus subagentes.** Pueden empezar una la página de inicio, la app de terminal, una app de chat (Telegram y similares) y la voz en manos libres, y puede ser otro modelo de una partida de la [arena](/guide/research#compare-models-in-the-arena) que empieces. Una sesión de Antigravity CLI lidera subagentes propios; una sesión de otro programa le encarga una parte solo cuando se lo pides por su nombre («que Antigravity CLI revise esto»). Una programación, una ejecución de una [app](/guide/apps) o cualquier otra cosa que empiece sola se rechaza: «Antigravity CLI se ejecuta en las sesiones que empiezas y como subagente en ellas, no en el trabajo que arranca solo (programaciones, apps): Hydor limita tu plan de Google AI a lo que indican los términos de Google. Elige otro agente para esto».
- **Sin mensajes propios de la app, salvo para el trabajo de sus subagentes.** Lo que el agente de una sesión pidió allí se envía solo: el encargo y los mensajes que reciben sus subagentes, las respuestas que estos devuelven y el aviso de que han terminado las ejecuciones que inició en Experimentos, para que siga con lo que esperaba. Los términos de Google nombran como permitidas tanto las apps mediante ACP como los subagentes; antes de reescribirse, el personal de Google había calificado esas respuestas de fuera de límites en un plan personal ([su respuesta en GitHub](https://github.com/google-antigravity/antigravity-cli/issues/1993), 30 de noviembre de 2026). Si prefieres no tenerlas, desactiva **Liderar con subagentes** en [Configuración → Modelos → Niveles](/settings?s=models&find=Lead%20with%20subagents): sus sesiones trabajan entonces solas salvo que pidas subagentes. Lo demás que la app enviaría (la respuesta de una app, un recordatorio) aparece en la sesión como una nota: «No enviado: Hydor no empieza turnos propios en tu plan de Google AI, así que Antigravity CLI recibe solo los mensajes que tú envías, las respuestas de sus subagentes y el final de sus ejecuciones en Experimentos. Para pasárselo, envíalo tú:» seguido del texto. Lo que haces tú (responder a una tarjeta, guardar una clave, tu voz) sigue llegándole.
- **Continuar tras un límite.** El único turno que da por sí solo: una sesión que empezaste, detenida por el límite de su plan, continúa tras el restablecimiento, como la de cualquier agente, cuando **Reanudar tras los límites de uso** está activado (también un subagente en ella), o a la hora que fijes con **Reanudar al restablecer**. Consulta [Uso, límites y costes](/guide/usage#what-happens-when-you-hit-a-limit).
- **No se presta a otros modelos.** Sus modelos no se ofrecen en Custom ni al modelo auxiliar, porque los términos no permiten que su programa sirva como modelo en bruto detrás de otro agente.

Para el trabajo desatendido, como programaciones y apps, la vía es una clave de la API de Gemini con Gemini CLI.

Su uso aparece como una tarjeta en la [página de Uso](/usage), con el correo electrónico, el plan y un medidor para cada límite, que se lee cuando la miras: consulta [Leer los límites de un plan](/guide/usage#read-a-plans-limits).

### Añadir un agente propio

Cualquier programa que hable ACP puede ejecutarse aquí.

1. Haz clic en **Añadir uno propio**, junto al título de **Tus agentes**.
2. Rellena:
   - **Nombre**: cómo aparece en las listas, por ejemplo «Gemini CLI».
   - **Comando**: el programa que se inicia, por ejemplo `gemini`, o una ruta completa.
   - **Argumentos**: lo que lo inicia en modo ACP, por ejemplo `--acp`.
   - **Entorno (opcional, NOMBRE=valor por línea)**: ajustes que necesita el programa, como una variable con una clave de API.
3. Haz clic en **Guardar**.

El comando debe iniciar el agente en modo ACP, comunicándose por su entrada y salida estándar.

### Agentes que configuras en su propio programa

Algunos agentes de la lista son programas que configuras tú, y unas cuantas cosas difieren de los que instala la app por ti:

- Su fila en **Más agentes** muestra el comando o la dirección con los que instalarlos. La app no ejecuta por ti un script de la web (solo el instalador de Google, cuando inicias sesión en Antigravity CLI): instálalo tú, en la [Terminal](/terminal) o como indique la fila.
- Inicia sesión una vez en el programa del propio agente, también en la Terminal (por ejemplo, ejecuta su comando y sigue su inicio de sesión, o elige allí su modelo). A partir de entonces, la app lo inicia. Conserva sus propias sesiones y su memoria en su propia carpeta, y sus tarjetas de aprobación son las que él ofrece.
- Uno de ellos se conecta a un gateway propio: configúralo primero, con el comando de configuración del propio agente, y mantén el gateway en ejecución.
- Cuando un agente no habla ACP por sí mismo, necesita un adaptador ACP. La app instala el adaptador junto con el agente, ambos con npm en su propia carpeta, sin ejecutar sus scripts de instalación. Un agente que instalaste tú se usa cuando está en el PATH.
- Un agente que no acepta servidores MCP funciona solo con sus propias herramientas: las herramientas de la app (páginas, búsqueda…) no le llegan, y la sesión lo indica al empezar. Aun así recibe con el primer mensaje las pautas de la app, las notas de memoria y las habilidades.

### Qué pueden y qué no pueden hacer los agentes ACP aquí

La app abre una sesión en la carpeta que eliges, muestra los mensajes y los pasos del agente, y te pregunta siempre que el agente pide permiso. Algunas cosas funcionan de forma distinta a Claude Code y Codex:

- Los mensajes que envías mientras trabaja — y **Enviar ahora** en un mensaje en cola — se unen al turno en curso: Custom, Antigravity CLI, Grok Build y Hermes redirigen el turno sin cancelarlo, y los agentes que solo admiten una solicitud a la vez detienen el paso actual y continúan de inmediato con tu mensaje.
- Un agente que no puede reabrir sesiones anteriores empieza de cero cuando continúas una antigua, sin la conversación anterior. La sesión lo indica. Lo mismo ocurre cuando un agente podía reabrir una sesión antes pero ya no puede: continúa de cero, con una nota, en lugar de fallar.
- Las imágenes que adjuntas solo le llegan si acepta imágenes.
- Las bifurcaciones y los traspasos no están disponibles (Custom tiene bifurcaciones). Los objetivos sí: el bucle propio de la app los dirige para todos los agentes.
- Antigravity CLI se ejecuta solo en sesiones que empiezas y como subagente, con un único inicio de sesión (consulta [Antigravity CLI](#antigravity-cli)).
- Las herramientas de la app (páginas, búsqueda, memoria…) llegan a un agente como un servidor MCP: por dirección cuando el agente lo acepta, y si no, mediante un pequeño programa que la app inicia para él. Un agente que las nombra como las conoce la app (Grok Build y Antigravity CLI lo hacen) las usa sin preguntar. Un agente que no acepta ninguna funciona solo con sus propias herramientas, pero aun así recibe las pautas, las notas de memoria y las habilidades.

## Comprobar que tus agentes funcionan como Hydor espera

Los programas de agentes se actualizan a menudo, y una actualización puede quitar algo en lo que Hydor se apoya (preguntar antes de escribir un archivo, leer una imagen, retomar una sesión) o añadir algo que Hydor aún no usa. [Configuración → Agentes → Comprobar agentes](/settings?s=agentchecks) pasa cada programa de agente instalado aquí por las mismas comprobaciones breves y marca cada punto en el que uno difiere de lo que Hydor espera de él.

Cada programa pasa por estas comprobaciones en una copia de prueba de Hydor propia, donde no están ninguna de tus sesiones, proyectos ni la memoria, con su modelo más barato y con el menor esfuerzo. Custom se ejecuta con el modelo que elegiste para su nivel Quick cuando ese modelo viene de tu plan de Claude o de Codex. Sus modelos que necesitan una clave no se prueban, porque las comprobaciones nunca copian tus claves; la fila lo dice:

- **Inicia y responde**: inicia una sesión y responde a un mensaje corto.
- **Herramienta de Hydor**: usa una de las herramientas propias de Hydor e informa de lo que devolvió.
- **Pide aprobación**: pregunta antes de escribir un archivo y lo escribe cuando lo permites. Primero se pone la sesión en el modo que pregunta, y la comprobación espera a que la sesión lo confirme; si ese modo no se puede fijar, la comprobación no se intenta y no cuenta como un fallo. El mensaje le dice que pida aprobación cuando la necesite; un programa cuyo modelo ni pregunta ni escribe (se rinde) tampoco se prueba, y eso no es una diferencia con lo que Hydor espera.
- **Respeta un rechazo**: deja el archivo sin escribir cuando dices que no, y sigue adelante. Se ejecuta en el mismo modo.
- **Lee una imagen**: mira una imagen pequeña y dice de qué color es.
- **Se detiene a mitad de un turno**: detiene una respuesta larga cuando se lo pides y acepta el mensaje siguiente.
- **Se reanuda tras un reinicio**: después de reiniciar Hydor y el programa, sigue sabiendo lo que se le dijo. La comprobación espera primero a que la sesión vuelva a mostrar su conversación anterior y lee solo la respuesta a su propio mensaje.
- **Forks**: una copia de la conversación sabe lo que había antes. Si la copia no nombra primero la palabra clave, se le pregunta una vez más.
- **Informa del uso**: dice lo que gastaron sus turnos.
- **Cambia de modelo** y **Cambia de esfuerzo**: pasa a otro modelo, o a otro esfuerzo, en medio de una sesión y sigue respondiendo.

Cada una se juzga por lo que ocurrió, nunca por lo que el programa dice de sí mismo: el archivo está o no está, la respuesta nombra el color, la herramienta aparece en la conversación.

### Ver lo que cuesta una ejecución y lanzarla

1. Abre [Configuración → Agentes → Comprobar agentes](/settings?s=agentchecks). **Lo que cuesta esta ejecución, antes de que empiece** muestra cuántas llamadas al modelo hace la ejecución, los tokens que lee y escribe, a cuánto equivale aproximadamente a precios de API y lo máximo que puede tardar (una ejecución dura unos minutos). Los tokens leídos incluyen los que están en caché: cada llamada vuelve a leer las instrucciones propias del programa y las herramientas de Hydor, por eso la cifra es grande. Cuando un programa ya se comprobó antes, las cifras son lo que usó de verdad su última ejecución. Claude Code, Codex, Grok Build y Antigravity CLI usan sus planes, así que para ellos los dólares son lo que costarían los mismos tokens a precios de API.
2. Desmarca un programa para dejarlo fuera de la ejecución; las cifras se ajustan.
3. Haz clic en **Ejecutar las comprobaciones**. La página dice en qué programa y en qué comprobación va. **Detener** termina la ejecución y todos los programas que inició. Nada de la ejecución queda en tus sesiones ni en los historiales propios de los programas: Hydor deja las sesiones de una comprobación fuera de tu lista mientras se ejecuta, y las quita cuando termina o se detiene (salvo que conserves la carpeta de prueba con `--keep`). Antes espera a que cada programa de la ejecución haya terminado de verdad, porque un programa puede escribir su historial una vez más al irse; la ejecución dice cuántos archivos y carpetas quitó. Lo que dejó una ejecución interrumpida se quita al empezar la siguiente y un poco después de que arranque la aplicación.

### Leer el resultado

**Resultado** es una tabla con una fila por programa y una columna por comprobación: ✓ funciona, ✗ no funciona, – el programa no puede hacerlo (o Hydor no lo ofrece para ese programa) y · no se probó (una comprobación anterior que necesita no se superó). Una celda con un círculo difiere de lo que dice el código de Hydor sobre ese programa. Haz clic en una celda para ver qué ocurrió y qué dice Hydor. Las diferencias aparecen bajo la tabla, cada una de uno de tres tipos:

- **No funciona**: Hydor lo espera y no funcionó.
- **No está**: Hydor lo espera y el programa dice que no puede.
- **Funciona más allá de lo que Hydor ofrece**: funciona, aunque Hydor no lo ofrece para ese programa (un fork de Gemini CLI, por ejemplo).

Un programa que no está instalado, sin sesión iniciada o sin configurar lo dice en su fila. Después de la tabla, la página indica lo que gastó la ejecución. **Ejecuciones anteriores** conserva las últimas doce, cada una abierta como su tabla.

### Ejecutarlo cada semana

Activa **Comprobar cada semana** para que las comprobaciones se ejecuten solas el **Día y hora** que elijas. Con **Solo después de que se actualice un programa** activado, se omite una semana en la que ni Hydor ni ningún programa tienen una versión nueva. Cuando una ejecución semanal encuentra una diferencia que la anterior no tenía, o una que ha desaparecido, o un programa que se actualizó, deja una nota en tu [Bandeja de entrada](/inbox) que las enumera, y **Descartar** retira la nota. **Dejar fuera** omite los programas que no quieres probar. La ejecución semanal usa tus planes, por eso está desactivada hasta que la actives.

## De dónde vienen los modelos de Custom

Custom ejecuta los modelos de tus planes de Claude, ChatGPT y Grok, modelos en esta computadora y modelos en la nube, con las mismas herramientas, habilidades y servidores MCP que los demás agentes. Elige Custom en la página de inicio y luego el modelo. Vienen de tres lugares:

- **Tus suscripciones**: los modelos de tus planes de Claude, ChatGPT y Grok, mediante los inicios de sesión de Claude Code, Codex y Grok Build en esta computadora. No hay nada que configurar salvo el inicio de sesión: cuando Claude Code tiene la sesión iniciada, el menú **Modelo** de Custom ofrece Claude Opus, Fable, Sonnet y Haiku (siempre el más nuevo de cada uno), cuando Codex tiene la sesión iniciada con ChatGPT, ofrece los modelos que incluye tu plan de ChatGPT (por ejemplo GPT-6 Luna), y cuando Grok Build tiene la sesión iniciada en un plan de Grok, los modelos que Grok indica para él. Un programa sin ninguna cuenta con la sesión iniciada pierde sus modelos en el menú hasta que inicies sesión en una, y Codex con una clave de API en lugar de ChatGPT no presta ninguno, ni tampoco Grok Build con una clave de API de xAI. Usan el consumo de tu plan, no una clave de API ni dinero por token, así que una sesión de Custom con uno de ellos muestra $0 en esos pasos (Grok Build también hace una pequeña llamada para un título con cada paso, en tu plan). Los modelos de Grok no admiten imágenes: se les describen. Google no permite esto para los planes de Google AI: usa Antigravity CLI en una sesión. El menú **Esfuerzo** ofrece para cada uno los niveles de esfuerzo que su programa indica; mientras esté elegido **Predeterminado**, se usa el del propio programa. Primero se consulta a las cuentas del programa con la sesión iniciada y con uso disponible, como con otros trabajos puntuales: una cuenta en su límite de uso o con la sesión cerrada pasa el paso a tu siguiente cuenta (con **Cambiar de cuenta en un límite** activado). Los modelos de Claude Code y de Codex son los de todas sus cuentas con la sesión iniciada juntas. Una [sesión confidencial](/guide/sessions#keep-a-session-confidential) nunca los usa, porque se ejecutan en los servidores de Anthropic, de OpenAI o de xAI. Consulta [Custom](/guide/custom#what-custom-is-and-when-to-use-it) para saber cómo responden.
- **En esta computadora**: modelos instalados aquí (Ollama, vLLM) y endpoints de tu red.
- **En la nube**: OpenRouter, endpoints en otros lugares y los modelos en la nube de Ollama.

Puedes elegirlos en cualquier lugar donde se puedan elegir los modelos de Custom: la página de inicio, el menú de modelos de una sesión, los niveles de Custom, el modelo auxiliar y el modelo de un agente o de una app.

[Configuración → Agentes → Modelos](/settings?s=models) tiene todo lo que necesitan los modelos de Custom. La página tiene siete partes, de arriba abajo:

- **Modelo auxiliar**: el modelo para los trabajos pequeños de la app.
- **Niveles**: un modelo para cada tipo de trabajo (consulta [Niveles: un modelo para cada tipo de trabajo](#tiers-a-model-for-each-kind-of-job)).
- **Tus suscripciones**: una fila para Claude Code, otra para Codex y otra para Grok Build, con los modelos que prestan a Custom. Una fila dice «Sesión cerrada: inicia sesión de nuevo para usar estos modelos» con un enlace a **Cuentas**, «No instalado en esta computadora» o, para un Grok Build aún sin vincular, «Aún no vinculado: inicia sesión para usar sus modelos» con un botón **Cuentas**.
- **En esta máquina**: lo que tiene esta computadora y los modelos instalados aquí.
- **Añadir un modelo de Hugging Face**: busca, comprueba e instala modelos abiertos.
- **OpenRouter**: cientos de modelos con una sola clave, en tres grupos: tu clave, los modelos que añadiste y una búsqueda para añadir más.
- **Entornos de ejecución y endpoints**: Ollama, vLLM, otros servidores compatibles con OpenAI y un token de Hugging Face.

En el menú **Modelo** de Custom, los modelos se agrupan en **Tus suscripciones**, **En esta computadora** y **En la nube**, y cada fila indica por dónde llega: «Claude Code», «Codex», «Grok Build», «OpenRouter», «Ollama», «vLLM» o el nombre de un endpoint. Pasa el cursor sobre un modelo para ver dónde se ejecuta y cuánto lee de una vez, por ejemplo «OpenRouter · 128K de contexto» o «vLLM, en esta máquina · 32K de contexto · se inicia al usarse». Las listas se actualizan solas cada minuto.

## Elegir el modelo auxiliar

El modelo auxiliar hace pequeños trabajos junto a tus sesiones, fuera de cualquier conversación:

- poner nombre a cada sesión nueva a partir de tu petición (su título en la barra lateral);
- comprobar los pasos en el modo Auto de Custom y juzgar las comprobaciones de un objetivo que un revisor debe encontrar verdaderas (un revisor es un modelo que no hizo nada del trabajo y, en una sesión confidencial, es un modelo de esta computadora);
- ordenar la memoria una vez al día más o menos, aprender de las conversaciones desde entonces y poner título a las notas del índice con el que empiezan los agentes;
- responder una pregunta sobre una página web que el navegador tiene abierta;
- leer los filtros (sitios, fechas, tipos de páginas, idiomas) que las palabras de una búsqueda web indican, antes de que Naget Search busque (consulta [Cómo buscan los agentes en la web](/guide/web#how-agents-search-the-web));
- describir imágenes para un modelo de Custom que no puede verlas;
- escribir un mensaje de commit, la descripción de un pull request y su guía de lectura, un comando de terminal a partir de tus palabras, y el código de dibujos y gráficos;
- resumir una respuesta larga de un subagente de Hydor;
- redactar una app o una tarea programada a partir de una sesión;
- el modo de voz de manos libres.

Abre [Configuración → Agentes → Modelos](/settings?s=models&find=Helper%20model) y haz clic en el menú **Modelo** del grupo **Modelo auxiliar** (su (i) enumera los pequeños trabajos):

- **Automático** (el valor predeterminado): Claude Haiku mediante Claude Code, o Codex cuando Claude Code no puede responder. Solo se pregunta a los programas en los que tienes la sesión iniciada: uno en el que no la tienes nunca se arranca. Primero se consulta a las cuentas con la sesión iniciada y con uso disponible; una cuenta que llegó a su límite de uso pasa la pregunta a la siguiente (con **Cambiar de cuenta en un límite** activado), y una cuenta sin sesión iniciada se omite. Cuando ninguno de los dos programas puede responder, o no tienes la sesión iniciada en ninguno, lo hace uno de tus modelos de Custom (el que nombra el nivel **Rápido** de Custom, después **Estándar**, o si no el más barato que añadiste; los modelos de tus planes de Claude y ChatGPT se omiten aquí, porque pasan por esos mismos dos programas, pero los modelos de un plan de Grok vinculado cuentan, porque Grok Build es otro programa). Una pregunta larga va primero a un modelo que pueda leerla entera. Solo cuando nada pudo hacerlo una tarjeta te pide volver a iniciar sesión en un programa que usaste aquí (consulta [Cuando una cuenta tiene la sesión cerrada](#when-an-account-is-signed-out)); si nunca configuraste ninguno de los dos y no has añadido ningún modelo, el error dice que añadas uno en [Configuración → Modelos](/settings?s=models) o que configures Claude Code o Codex. Cuando nada responde, el error explica por qué en cada caso: “You've hit your weekly limit”, un modelo que tu plan de Codex no ofrece…
- Cualquiera de los modelos de Custom, agrupados como en el menú **Modelo** de Custom (**Tus suscripciones**, **En esta computadora** y **En la nube**), con lo que lo ofrece (Claude Code, Codex, OpenRouter, Ollama, vLLM o el nombre de un endpoint) y “ve imágenes” en los que pueden verlas. Un modelo de tu plan de Claude, ChatGPT o Grok también puede ser el auxiliar: responde mediante Claude Code, Codex o Grok Build con el uso de tu plan.

A través de Claude Code o Codex, Automático no puede mirar imágenes; cuando no tienes la sesión iniciada en ninguno de los dos, le pregunta a uno de tus modelos Custom que ve imágenes. Si usas Custom con un modelo que no ve imágenes, elige un modelo auxiliar que sí las vea, o Custom no podrá describir tus imágenes.

## Ver qué puede ejecutar esta computadora

La sección **En esta máquina** de [Configuración → Agentes → Modelos](/settings?s=models&find=On%20this%20machine) empieza con un resumen de esta computadora:

- **Gráficos**: las tarjetas gráficas (GPU) y su memoria; en una Mac con Apple silicon, su chip (“Apple M3 Max”, cuyos gráficos comparten la memoria de la computadora); o “No GPU” (los modelos se ejecutan entonces en el procesador).
- **Memoria y disco**: la memoria de la computadora, total y libre, y el espacio libre del disco con lo que ocupan los modelos instalados.
- **Se ejecuta con**: si **Ollama** y **vLLM** están instalados, con sus versiones, o un enlace para instalarlos.
- Con una tarjeta gráfica, qué tamaño de modelo cabe: “Fits about 30B parameters at 4-bit on one GPU” (en una Mac: “Fits about 40B parameters at 4-bit”). Los parámetros son una medida del tamaño de un modelo; 4 bits es una forma comprimida común que necesita aproximadamente una cuarta parte de la memoria.

Debajo:

- **Downloads in progress**, cada una con una barra de progreso, cuánto se ha completado y si es para Ollama o vLLM. **Cancelar** detiene una. Una descarga fallida o cancelada muestra el motivo, con **Descartar**.
- **Installed models** (los primeros, luego **Mostrar todo**), cada uno con su entorno de ejecución (Ollama o vLLM), tamaño, detalles (como su tamaño y compresión en los modelos de Ollama), “ve imágenes” cuando puede, y si se está ejecutando.
  - Un modelo de vLLM tiene **Inicio** y **Detener**. Se inicia solo cuando una sesión lo usa por primera vez (el primer inicio tarda un minuto o dos), en la tarjeta gráfica con más memoria libre (a 8 bits cuando no cabría así como está), o repartido entre 2, 4 u 8 de ellas cuando ninguna tarjeta tiene espacio suficiente (“running on GPUs 1, 2”); en una Mac, en su Apple silicon. Sigue ejecutándose, incluso cuando la app se reinicia, hasta que haces clic en **Detener**. Si no puede iniciarse, el motivo aparece debajo.
  - **Quitar**, en el menú **⋯** del modelo, elimina los archivos del modelo de esta computadora, después de que lo confirmes. Puedes instalarlo de nuevo más tarde.

Cuando todavía no hay ninguno: “No models here yet: add one from Hugging Face below.”

## Añadir un modelo de Hugging Face

Hugging Face es el sitio principal de modelos abiertos. El grupo [Añadir un modelo de Hugging Face](/settings?s=models&find=Add%20a%20model%20from%20Hugging%20Face) (sugeridos para esta computadora, o búsqueda en todo el sitio) sugiere algunos, busca en él y te dice, antes de descargar nada, cómo se ejecutaría cada modelo en esta computadora.

### Sugeridos para esta computadora

Antes de buscar, el grupo enumera los modelos que la app recomienda y que se ejecutan en esta computadora, según lo que esta tiene:

- **LFM3-VL 2B** (Liquid AI): pequeño y rápido, y lee imágenes. Se ejecuta en casi cualquier computadora.
- **Gemma 4 12B** (Google): un modelo versátil y capaz que lee imágenes, para una computadora con una buena tarjeta gráfica.
- **Flint** (Recursive): creado para agentes de programación, para una Mac con Apple silicon y 32 GB o más.
- **GLM-5.3 Flash** (Z.ai): entre los modelos abiertos más potentes, para un servidor con varias tarjetas gráficas grandes.

Cada uno muestra si se ejecuta bien o lento aquí, cómo se ejecutaría (“vLLM at 8-bit, on GPU 0”, “vLLM, split across 2 GPUs”, “vLLM, on Apple silicon”), su tamaño de descarga y **Instalar**. **Lo mejor aquí** marca el más potente que se ejecuta bien. Se ejecutan con vLLM de forma predeterminada; una computadora sin tarjeta gráfica NVIDIA ni Apple silicon recibe en su lugar la versión para Ollama del pequeño. Después aparece una advertencia cuando lo que los ejecuta aún no está configurado (“vLLM is not set up”, “Ollama is not running”): consulta [Conectar Ollama, vLLM u otro endpoint](#connect-ollama-vllm-or-another-endpoint). La fila **2 more for bigger computers** (o los que sean) muestra los demás, con lo que necesita cada uno. El recorrido de bienvenida sugiere los mismos.

### Buscar y filtrar

1. Escribe en **Busca en Hugging Face o pega org/nombre**: un nombre como `qwen3`, o el nombre completo de un modelo (`org/name`) o su dirección de huggingface.co. Antes de escribir, sugiere algunos nombres, o **ver los más descargados**.
2. Reduce la lista con los filtros (puedes combinarlos):
   - **Se ejecuta bien aquí**: solo los modelos que se ejecutarían bien en esta computadora.
   - **GGUF · Ollama**: modelos en formato GGUF, que Ollama ejecuta.
   - **vLLM**: modelos en formato safetensors, que vLLM ejecuta en una tarjeta gráfica.
   - **Ve imágenes**: modelos que además leen imágenes.
3. Cambia el orden con el menú de la derecha: **Más descargados**, **Tendencias**, **Más gustados** o **Más reciente**.

Obtienes hasta 40 modelos, los primeros ocho al principio y **Mostrar todo** para el resto. Un modelo que escribiste con su nombre completo aparece primero, aunque la búsqueda no lo enumere, y al pulsar Intro se comprueba de inmediato.

Cada fila muestra el creador y el nombre, su formato (**GGUF** o **vLLM**), **Imágenes** si ve imágenes, **Restringido** si su creador te pide aceptar primero unos términos, su tamaño en parámetros, las descargas de los últimos 30 días, los “me gusta” y cuándo cambió por última vez.

### El primer veredicto

Bajo cada modelo, una etiqueta de color da una primera estimación basada solo en su tamaño:

- **Runs well with vLLM** o **Runs well with Ollama**, con una velocidad aproximada (“about 40 tokens/s”; un token es un trozo de palabra): cabe en la memoria de tu tarjeta gráfica.
- **En el procesador, lento** o **En el procesador, muy lento**: solo cabe en la memoria de la computadora, así que se ejecuta en el procesador. Solo Ollama puede hacerlo.
- **Demasiado grande para esta computadora**: no cabe, o la descarga no cabe en el disco.
- **At 4-bit with Ollama: runs well…**: el modelo tal como está almacenado es demasiado grande, pero su versión comprimida a 4 bits se ejecutaría bien con Ollama.

Pasa el cursor sobre la etiqueta para ver las cifras que hay detrás.

### Comprobar antes de descargar

Haz clic en **Comprobar** en un modelo para ver exactamente cómo se ejecutaría aquí. El panel muestra su tamaño, cuánto lee de una vez (su contexto), si ve imágenes y, después:

- Para un modelo GGUF: “Runs with Ollama” y cada tamaño disponible (los archivos más pequeños sacrifican un poco de calidad a cambio de velocidad y memoria), del más pequeño al más grande. Cada línea da su veredicto, la memoria que necesita, aproximadamente qué tan rápido se ejecutaría y el tamaño de descarga, con un botón **Instalar**. Instalar aparece atenuado mientras Ollama no se esté ejecutando aquí, o para un tamaño que es demasiado grande.
- Para un modelo de vLLM: “Runs with vLLM, which starts it on a GPU when a session uses it”, las mismas cifras, notas sobre qué tarjeta gráfica usaría y un botón **Descargar**. Si vLLM no está instalado, o tu vLLM aún no puede ejecutar este tipo de modelo, lo indica, y cuando existe una versión GGUF ofrece **comprobar** para esa en su lugar.
- Para cualquier otra cosa: “No weights this app can run (safetensors for vLLM, GGUF for Ollama).”

Las cifras suponen una conversación de hasta unos 32.000 tokens, la longitud que se da a un modelo de esta computadora. **Cerrar** pliega el panel.

### Instalar y qué pasa después

Haz clic en **Instalar** (Ollama) o **Descargar** (vLLM). La descarga aparece en **En esta máquina** con su progreso. Cuando termina, el modelo aparece en el menú **Modelo** de Custom. Una descarga de vLLM que se interrumpió continúa donde se quedó cuando lo intentas de nuevo. Un modelo de vLLM demasiado grande para cualquier tarjeta gráfica se almacena a 8 bits (FP8) al iniciarse, lo que reduce a la mitad la memoria que ocupan sus pesos con poca pérdida (tarjetas de la serie RTX 30 de NVIDIA y A100 en adelante); si aun así no cabe, se reparte entre varias tarjetas, si juntas tienen espacio.

### Modelos restringidos y privados

Algunos creadores piden que aceptes primero sus términos; sus modelos muestran **Restringido**. Acepta los términos en la página del modelo en huggingface.co y luego añade un token de Hugging Face (consulta [Token de Hugging Face](#hugging-face-token)). Los modelos privados también necesitan el token.

## Usar modelos a través de OpenRouter

OpenRouter (openrouter.ai) te da cientos de modelos de muchos creadores con una sola clave, que se paga por uso.

### Añadir tu clave

1. Consigue una clave en openrouter.ai (el enlace de la sección lleva allí).
2. En [Configuración → Agentes → Modelos](/settings?s=models&find=OpenRouter), haz clic en **Añadir clave** en la fila **Tu clave de OpenRouter**, pégala en **Tu clave de OpenRouter: sk-or-…** en el diálogo y haz clic en **Guardar**.

La fila muestra entonces **Conectado a OpenRouter** con el principio y el final de tu clave. **Quitar clave**, en su menú **⋯**, olvida la clave. La clave se queda en el servidor y no se vuelve a mostrar nunca.

También puedes añadirla cuando se necesite por primera vez: un agente que va a crear una imagen, un dibujo, un video o un sonido sin ella te la pide en una tarjeta de la conversación ([Cuando un agente necesita la clave de OpenRouter](/guide/documents-voice#when-an-agent-needs-the-openrouter-key)), y las herramientas de IA de los editores la piden en su diálogo. En ambos casos se guarda aquí.

### Modelos sugeridos

Antes de buscar, **Sugeridos**, en el grupo **Añadir modelos de OpenRouter**, enumera cuatro modelos para Custom, cada uno con su motivo: **GPT-6 Luna** (Fast and cheap), **Grok 4.7** (Good, with fewer refusals), **GPT-6.1 Sol** (Better) y **Claude Opus 5.5** (Best overall). **Añadir** pone uno en los selectores. Para imágenes, música, voces y videos, las opciones de la app son Seedream 5.0 Pro (y Flash, más rápido y barato), Lyria 3 Pro, Seed Audio 1.0 y Seedance 2.5: consulta [Configuración → Capacidades → Imágenes, video y audio](/settings?s=images).

### Buscar en el catálogo

En el mismo grupo, escribe en **Buscar en OpenRouter: deepseek, qwen, claude…**, o haz clic en uno de los nombres sugeridos, o en **ver los más nuevos**. Filtros:

- **Llamadas a herramientas**: modelos que llaman a las herramientas de forma nativa, como mejor las usa Custom (Mejor coincidencia pone estos primero).
- **Ve imágenes**
- **Razonamiento**: modelos que piensan antes de responder.
- **Libre**

El menú de la derecha ordena los resultados: **Mejor coincidencia** (mientras buscas por nombre), **Más reciente**, **Más barato** o **Contexto más largo**. Obtienes hasta 50 modelos, los primeros ocho al principio y **Mostrar todo** para el resto.

Cada modelo muestra su creador, nombre y etiquetas: **Último** (siempre la versión más nueva del creador), **Nueva** (listada en las últimas tres semanas), **Libre**, **Razonamiento**, **Imágenes** y **Sin herramientas nativas** (Custom entonces describe sus herramientas en las instrucciones y lee sus llamadas a partir de su texto). Debajo: cuánto lee de una vez (“128K context”), su respuesta más larga (“16K out”), su precio por millón de tokens de entrada y salida, el mes en que se listó, una breve descripción y su nombre en OpenRouter.

### Añadir modelos a los selectores

Haz clic en **Añadir** en un modelo. Su fila dirá entonces **Añadido**, y el modelo aparece en el grupo **Tus modelos de OpenRouter** (“In the model pickers”) sobre la búsqueda y en el menú **Modelo** de Custom. Haz clic en la × de uno de ellos para quitarlo de los menús. Hasta que añadas al menos uno, OpenRouter no ofrece ningún modelo (“Add at least one model to use OpenRouter.”).

### Esfuerzo en los modelos de OpenRouter

Un modelo que razona ofrece, en el menú **Esfuerzo**, los niveles de esfuerzo que OpenRouter indica para él, entre **Ninguno** (sin razonamiento), **Minimalista**, **Bajo**, **Media**, **Alto**, **Xhigh** y **Máximo**. Custom pide un esfuerzo medio mientras está elegido **Predeterminado**, y el esfuerzo que elijas en los demás casos. Un modelo cuyos niveles no incluyen el medio conserva su propio valor predeterminado, y un modelo que no indica ninguno no tiene el ajuste **Esfuerzo** y se le pide un esfuerzo medio.

## Conectar Ollama, vLLM u otro endpoint

El grupo **Entornos de ejecución y endpoints** conecta los programas que ejecutan modelos. Ábrelo en [Configuración → Agentes → Modelos](/settings?s=models&find=Runtimes%20and%20endpoints).

### Ollama

Ollama es un programa gratuito que ejecuta modelos en tu computadora, en la tarjeta gráfica o en el procesador. Su fila dice «en ejecución» con su versión, o «no se está ejecutando en esta dirección» con un enlace **Instalar Ollama**. Su dirección es `http://127.0.0.1:11434` a menos que la cambies: escribe otra en el campo y junto a él aparece **Guardar**. Todos los modelos de ese Ollama aparecen en la lista de modelos de Custom, incluidos los que descargaste fuera de la app.

### vLLM

vLLM es un servidor rápido para modelos en tarjetas gráficas NVIDIA, y la forma en que se ejecutan aquí por defecto los modelos de Hugging Face. Un modelo demasiado grande para una sola tarjeta se ejecuta en él a 8 bits, o repartido entre 2, 4 u 8 tarjetas. En un Mac, vLLM se ejecuta en Apple silicon con su plugin Metal (vllm-metal). La app lo encuentra por sí sola en el PATH o en un entorno conda o venv, y muestra su versión y dónde está. Si dice «no encontrado (pip install vllm), o indica su comando», instálalo, o escribe la ruta completa de su comando `vllm` en el campo y haz clic en **Guardar** (aparece cuando escribes). Deja el campo vacío para que la app lo busque por sí sola.

### Otros endpoints compatibles con OpenAI

Muchos programas y servicios responden igual que la API de OpenAI: LM Studio, el servidor de llama.cpp, otros proveedores. Para añadir uno:

1. Haz clic en **Añadir endpoint**, junto al título del grupo.
2. En el cuadro de diálogo, escribe un **Nombre**, su dirección (por ejemplo `http://localhost:1234/v1`) y una **Clave (opcional)**.
3. Haz clic en **Añadir**.

El endpoint aparece como una fila con su dirección y cuántos modelos ofrece. Sus modelos aparecen en la lista de Custom como «modelo (nombre)». La × lo quita. Si añades otro endpoint con el mismo nombre, reemplaza al primero.

Haz clic en **Definir lo que puede hacer cada modelo**, debajo de la fila, para ver sus modelos, cada uno con dos opciones: **Ve imágenes** y **Esfuerzo de razonamiento**. Cada una puede ser **Automático**, **Sí** o **No**. Un modelo que razona tiene una tercera, **Niveles de esfuerzo**. Un modelo que ve imágenes recibe las capturas de pantalla y las imágenes como imágenes, mientras que uno que no las ve recibe una descripción de ellas (consulta [Imágenes para modelos que no ven](/guide/custom#images-for-models-that-dont-see)); un modelo que razona ofrece sus niveles en el menú **Esfuerzo** (Low, Medium y High, a menos que definas otros), y Custom envía el que elijas como `reasoning_effort`, el ajuste que aceptan los servidores compatibles con OpenAI (no se envía nada mientras esté elegido **Predeterminado**). **Automático** sigue lo que el endpoint dice del modelo, y el menú muestra qué es: los servidores que describen sus modelos (al estilo de OpenRouter, el de Mistral y otros) lo indican en su lista de modelos, y en el caso de una pasarela LiteLLM, Hydor además le pide la información de sus modelos, con la misma clave. Un endpoint que no dice nada cuenta como no: elige **Sí** para los modelos que sabes que ven imágenes o razonan. Lo que definas se conserva cuando vuelvas a añadir el endpoint.

Para cambiar los niveles de un modelo, haz clic en **Niveles de esfuerzo** a su lado. Marca los que acepta entre `none`, `minimal`, `low`, `medium`, `high`, `xhigh` y `max`, o escribe otro que acepte el endpoint en **Otro nivel** y haz clic en **Añadir** (una sola palabra; al menos un nivel queda marcado). **Usar low, medium y high** vuelve a poner los tres habituales. Qué niveles acepta un modelo lo decide su servidor: si rechaza uno, Custom envía la solicitud de nuevo sin él, y el modelo funciona con su propio valor predeterminado.

Una [sesión confidencial](/guide/sessions#keep-a-session-confidential) puede usar un endpoint cuya dirección sea esta computadora o tu red privada: `localhost`, `127.0.0.1`, `::1`, `10.…`, `192.168.…`, de `172.16.…` a `172.31.…`, o un nombre que termine en `.local`. Cualquier otra dirección cuenta como en línea, incluso si lleva a tu propio servidor: usa en su lugar su dirección privada. Lo mismo vale para la dirección de Ollama, y los modelos en la nube de Ollama (sus nombres terminan en «cloud») siempre cuentan como en línea.

### Token de Hugging Face

Un [token de Hugging Face](/settings?s=models&find=Hugging%20Face%20token) permite a la app descargar modelos con acceso restringido o privados (la fila dice «Solo para modelos restringidos o privados»). Crea uno en la configuración de tu cuenta de Hugging Face, haz clic en **Añadir token**, pégalo en el cuadro de diálogo (empieza por `hf_`) y haz clic en **Guardar**. La fila muestra entonces su inicio y su final, con **Quitar token** en su menú **⋯**.

## Pregunta a un agente

- "¿Qué programas de agentes están instalados aquí? Instala Gemini CLI."
- "¿Claude Code y Codex están actualizados? Actualízalos ahora."
- "Añade OpenCode a mis agentes."
- "¿Dónde vinculo mi suscripción de Grok a Hydor?"
- "Muéstrame cómo vincular mi plan Google AI Pro mediante Antigravity CLI."
- "¿Antigravity CLI está instalado aquí y tengo la sesión iniciada?"
- "¿Por qué una tarea programada no puede usar Antigravity CLI?"
- "Haz que Antigravity CLI revise este cambio."
- "¿Qué modelos significan Rápido, Estándar, Mejor y Máximo para Antigravity CLI y Grok Build?"
- "Añade una segunda cuenta de Grok para el trabajo y empieza mi próxima sesión con ella."
- “¿Cuál de mis cuentas de Claude tiene más uso disponible?”
- “Que Hydor vuelva a elegir la cuenta para mis nuevas sesiones de Claude Code.”
- "Empieza mi próxima sesión de Grok con esfuerzo xhigh."
- “Ofrece los niveles de esfuerzo low, high y xhigh para el modelo gpt de mi endpoint de pasarela.”
- "¿Cuánto me queda de mi plan de Grok esta semana?"
- "Usa todas mis cuentas de Grok: cuando una llegue a su límite, sigue con otra."
- "Añade Gemini CLI y Goose a mis agentes, y dime qué me falta por instalar."
- "Busca en Hugging Face un modelo que funcione bien en esta computadora y que vea imágenes, compruébalo e instala el mejor tamaño."
- "Añade el modelo más reciente de DeepSeek desde OpenRouter a mis modelos." (cuando tu clave de OpenRouter ya esté configurada)
- "Haz que el modelo auxiliar sea uno que vea imágenes."
- "Usa Sonnet de mi plan de Claude en una sesión de Custom y muéstrame cuánto cuesta."
- "¿Cuáles de mis planes prestan sus modelos a Custom? Haz que el modelo más reciente de mi plan de Grok sea el auxiliar."
- "Detén el modelo de vLLM que se está ejecutando, para liberar la tarjeta gráfica."
- "Usa todas mis cuentas de Claude: cuando una llegue a su límite, sigue con otra."
- "Cuando se agoten todas mis cuentas de Claude, sigue con mi crédito de la API."
- "¿Qué modelo usa cada nivel para Claude Code y Codex? Haz que Máximo signifique Opus para Claude Code."
- "¿Qué modelos usan los niveles de Custom y por qué Mejor está vacío?"
- "¿Por qué Hydor me pide iniciar sesión de nuevo en Claude Code?"
- "Mi cuenta de Claude Code tiene la sesión cerrada: ¿qué sesiones mías la están esperando y pueden seguir con otra cuenta?"
- "Claude Code se detuvo por un error de facturación. ¿Puede continuar esta sesión con otra de mis suscripciones a Claude?"
- "Pon mi sesión de Antigravity CLI en Omitir."
- "Comprueba que cada agente que tengo instalado sigue funcionando como Hydor espera, y dime antes lo que cuesta."
- "¿Qué programa de mis agentes difiere de lo que Hydor espera, según la última comprobación?"
- "Ejecuta las comprobaciones de agentes cada lunes a las 3 de la madrugada, solo cuando algo se haya actualizado."
- "Deja fuera a Goose de las comprobaciones de agentes."
