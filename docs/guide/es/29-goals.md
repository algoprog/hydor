# Objetivos

Un objetivo mantiene a un agente trabajando, ronda tras ronda, hasta que se cumplen las comprobaciones que has acordado. Tú y el agente acuerdan primero qué significa “terminado” en una lista corta de comprobaciones. Después, la propia app ejecuta esas comprobaciones tras cada ronda y decide si la ronda acercó el trabajo al objetivo. Por eso, que el agente diga “terminado” no cambia nada: solo las comprobaciones pueden dar por concluido un objetivo.

Funciona con todos los agentes (Claude Code, Codex, Custom y los demás agentes que añadas), porque lo impulsa el propio bucle de la app.

![Una sesión con un objetivo en marcha: su barra sobre el cuadro de mensaje, con las comprobaciones, una regla tuya, el dinero y el tiempo usados, y la lista de rondas conservadas y deshechas](images/goals.webp)

## Establecer un objetivo

Estableces un objetivo desde el menú de una sesión o desde la página de inicio, y después el agente redacta las comprobaciones para que las acuerdes.

![El diálogo Establecer un objetivo: el objetivo con palabras, Cuánto te pregunta y Redactar las comprobaciones](images/goals-set.webp)

En una sesión:

1. Abre el menú de la sesión (⋯) → **Establecer un objetivo**.
2. Di qué es verdad cuando el trabajo está terminado (“npm test pasa y la página de subida admite archivos de 2 GB”).
3. Elige **Cuánto te pregunta**.
4. Pulsa **Redactar las comprobaciones** (o Ctrl+Enter).

O empieza una sesión con él: en la página de inicio abre **Opciones** → **Objetivo** → **Hasta terminar**, y tu primer mensaje será el objetivo.

No se puede establecer un objetivo en:

- una sesión que inició otra sesión (un subagente de Hydor: su menú no tiene **Establecer un objetivo**);
- una sesión que se ejecuta en VS Code o en una terminal (continúala primero en la app);
- una sesión en modo Planificar, donde el agente no cambia nada;
- una sesión que dirige una campaña, una investigación profunda o un combate de arena (“Esta sesión dirige una campaña: un objetivo funciona con un enjambre, todavía no con una campaña.”, y lo mismo para las demás);
- una sesión que tiene un `/goal` propio de su programa (bórralo antes con `/goal clear`).

Si una sesión que empiezas con **Objetivo** no puede tenerlo, continúa como una sesión normal y un aviso explica por qué (“No se estableció el objetivo: …”).

Una sesión tiene un solo objetivo a la vez, y un objetivo cuesta muchos turnos: los límites que acuerdas más abajo lo mantienen bajo control. Un objetivo se detiene por sí solo cuando su sesión se archiva, o cuando se reemplaza con **Editar desde aquí**.

Una marca de diana en la barra lateral muestra qué sesiones tienen un objetivo; señálala para ver la ronda y cuántas comprobaciones se cumplen, y el chip de Opciones de la propia sesión dice “Modo objetivo”. La primera vez que activas un objetivo desde la página de inicio, una nota breve explica qué hace y cuánto cuesta.

## Acordar qué significa “terminado”

El agente lee el proyecto y propone las comprobaciones, las rutas que no puede cambiar y los límites. Los ves en una tarjeta, **¿Esto es lo que significa “terminado”?**, sobre el cuadro de mensaje.

![La tarjeta ¿Esto es lo que significa “terminado”?: las comprobaciones bajo Terminado cuando, lo que está a salvo, los límites, e Inicio, Cambiar… y Ahora no](images/goals-checks.webp)

**Terminado cuando** enumera las comprobaciones; cada una tiene una etiqueta con su tipo. Debajo, **A salvo** y **Límites** indican lo que el agente no puede cambiar y hasta dónde puede llegar.

### Los tipos de comprobación

| Tipo | Qué es | Cuándo se cumple |
| --- | --- | --- |
| **Comando** | Un comando que debe pasar (“npm test”). | El comando termina sin error. |
| **Medido** | Un comando que imprime un número, con una meta: como mínimo o como máximo (“p95 de búsqueda por debajo de 200 ms”). | El número alcanza la meta. |
| **Puntuación** | La evaluación del proyecto en [Experimentos](/experiments) puntúa el trabajo a su manera sellada. | La puntuación supera la línea base de la evaluación en la mejora que acuerdes. |
| **Revisor** | Una frase que un revisor debe considerar verdadera. | El revisor dice que se cumple, con su razón. |
| **Tú** | Algo que solo tú puedes confirmar. | Tú lo confirmas, cuando todo lo demás se cumple. |

**Medido**: una ronda puede quedar un poco por detrás del mejor valor hasta ahora (una décima) y aun así contar.

**Revisor**: el revisor es un modelo que no hizo nada del trabajo. Sirve para lo que ningún comando puede demostrar, como “la página de configuración tiene un modo oscuro”.

- Lee lo que cambió, los archivos o la salida que nombra la comprobación (una carpeta nombrada ahí muestra sus archivos), y dice si la frase se cumple, con su razón.
- Si no puede decidirlo sin ver un archivo, dice cuál, la app se lo muestra y le pregunta una vez más. Un archivo que git ignora nunca se muestra así.

**Tú**: la comprobación espera a que la confirmes cuando todo lo demás se cumple.

### Una comprobación de puntuación

Una comprobación de **Puntuación** usa la evaluación de un proyecto, así que tiene reglas propias.

- **La mejora**: la puntuación debe superar la línea base de la evaluación al menos en la mejora que acuerdes (“mejor que la línea base al menos en 0,02”). Una mejora de 0 significa cualquier mejora que sea mayor que el ruido de sus semillas.
- **Lo que necesita la evaluación**: debe poder puntuar la carpeta de la sesión (su propia carpeta, una carpeta dentro de ella o un worktree del mismo repositorio) y tener una línea base, que solo tú mides, en la página de la evaluación.
- **Cuando pulsas Inicio**:
  - la meta se fija a partir de la línea base de ese momento;
  - los archivos que protege la evaluación se suman a las rutas que el agente no puede cambiar.
- **No se ejecuta nada antes de Inicio**, sean cuales sean los permisos de la sesión (sus ejecuciones pueden usar una GPU). Hasta entonces la tarjeta muestra “Se puntúa cuando empieces · línea base 0,412”, y la primera puntuación, tomada justo después de **Inicio**, es el punto de partida.
- **Qué cuenta**: la media de la puntuación. Con tres semillas o más en ambos lados, una mejora dentro del ruido no se cumple (“0,431 frente a 0,412: dentro del ruido de 3 semillas”). Una puntuación que se rechaza porque los archivos de la evaluación cambiaron, o que falla, no se cumple.
- **Si la evaluación cambia mientras el objetivo está en marcha**: si se vuelve a sellar o recibe otra línea base, sus puntuaciones ya no se pueden comparar con la acordada. El objetivo se detiene ahí y te pregunta, y **Seguir con la evaluación tal como está ahora** vuelve a fijar la comprobación a partir de la evaluación tal como está entonces.
- **Elegir una**: **Cambiar…** y **Añadir una comprobación** → **Una puntuación** ofrecen las evaluaciones de la carpeta, con un enlace a una evaluación cuya línea base aún no está medida.
- **La prueba final**: el objetivo nunca ejecuta la prueba final de una evaluación. Cuando se alcanza el objetivo, su informe dice que la evaluación tiene una y enlaza a su página, donde puedes ejecutarla.

### A salvo y límites

**A salvo** muestra las rutas que el agente no puede cambiar (las pruebas, los datos de prueba, los scripts propios de las comprobaciones) y dónde trabaja.

**Límites** son el máximo de rondas, de dinero (a precios de la API) y de tiempo que puede usar:

- las rondas vienen de [Rondas que puede ejecutar un objetivo](/settings?s=goals&find=Rounds%20a%20goal%20may%20run) (30 si no lo cambias);
- el dinero y el tiempo están abiertos hasta que los fijes.

En **Cuánto te pregunta** aún puedes cambiar con qué frecuencia pregunta. Si el gasto de la sesión no tiene precio (un modelo sin él), la tarjeta dice que el límite de dinero no puede detenerla, y las rondas y el tiempo sí.

### Medido antes de la primera ronda

La app mide cómo están las cosas antes de cualquier ronda, así que la tarjeta dice “medido hace 3 min · se cumplen 3 de 5”. Lo hace justo después de la propuesta solo cuando se dan ambas condiciones:

- los permisos de la sesión ya permiten al agente ejecutar comandos sin preguntar (**Omitir** de Claude Code, Antigravity CLI y Grok Build, y **Acceso total** de Codex y de Custom);
- la sesión no es confidencial.

En caso contrario no se ejecuta nada todavía, la tarjeta dice “aún no medido” y “Las comprobaciones se ejecutan por primera vez cuando pulses Inicio”: los comandos son la propuesta del agente, y los aceptas tú primero. Una comprobación que no pudo ejecutarse cuenta como no cumplida; la tarjeta lo indica y el botón dice **Empezar de todos modos**.

### Dónde se ejecutan las comprobaciones

Las comprobaciones se ejecutan como lo harían los comandos de la propia sesión, nunca con más libertad, con el entorno que reciben los agentes.

| Sesión | Dónde se ejecutan las comprobaciones |
| --- | --- |
| Confidencial | Siempre dentro del sandbox de la app, sin red. En una computadora sin sandbox no pueden ejecutarse en absoluto (“No hay sandbox en esta computadora para ejecutarlo”). |
| Custom, en modo Automático con el sandbox activado | En el sandbox, limitado a la carpeta. |
| Codex, por debajo de **Acceso total** | En el sandbox, limitado a la carpeta y sin red, salvo que la política de sandbox de Codex lo permita. |
| Cualquier otra | Directamente. |

### Empezar, cambiar o detener

- **Inicio**: acepta las comprobaciones. Si ya se cumplen todas, el objetivo se alcanza de inmediato; si no, empieza la ronda 1.
- **Cambiar…**: convierte las filas en campos. Quita una comprobación, edita su etiqueta, comando, valor objetivo o frase, **Añadir una comprobación** de un tipo, edita las rutas protegidas (una por línea) y los límites, y después **Inicio**. **Cancelar cambios** devuelve la tarjeta a como estaba.
- **Ahora no**: detiene el objetivo.

Si el agente no propone nada tras habérselo pedido dos veces, la app propone una comprobación por él: un revisor que lee el cambio frente a tu objetivo.

## Rondas: conservadas o deshechas

En una ronda el agente recibe en qué trabajar:

- en qué punto está cada comprobación y qué hizo la última ronda;
- qué se probó ya y se deshizo desde el punto donde empieza;
- qué le pediste y qué no debe cambiar;
- que una comprobación que se cumple por un resultado falsificado vale menos que un “todavía no” honesto.

Trabaja como lo haría con cualquier mensaje, con los permisos que tiene la sesión, y termina su turno después de decirle a la app qué hizo y qué queda. Tus propios mensajes siguen yendo primero: son turnos normales dentro de la ronda.

```mermaid
flowchart TD
  A[Tú estableces el objetivo] --> B[El agente propone las comprobaciones]
  B --> C[Aceptas con Inicio]
  C --> D[Una ronda: el agente trabaja]
  D --> E[La app ejecuta todas las comprobaciones]
  E --> F{¿Más cerca y sin que nada se rompa?}
  F -- sí --> G[Ronda conservada]
  F -- no --> H[Ronda deshecha]
  G --> I{¿Se cumplen todas las comprobaciones?}
  H --> I
  I -- no --> J{¿Se alcanzó un límite?}
  J -- no --> D
  J -- sí --> L[Detenido en su límite]
  I -- sí --> K[Comprobación final: los comandos otra vez y después un revisor lee el cambio]
  K -- la supera --> M[Objetivo alcanzado]
  K -- falla --> D
```

### Cuándo se ejecutan las comprobaciones

Cuando termina el turno (y nada de lo que el agente inició, como un subagente de Hydor, sigue trabajando), la app ejecuta todas las comprobaciones.

- **Un comando que sigue en ejecución**, como un servidor de desarrollo, se espera 10 minutos después de que termine el turno, y luego las comprobaciones se ejecutan de todos modos. Un comando que dejó en ejecución uno de sus subagentes de Hydor se espera de la misma manera.
- **Una puntuación** se ejecuta después de los comandos y los números, a través de la cola de Experimentos, donde puede esperar una GPU y tardar horas: la barra lo indica (“puntuando: esperando en la cola”, “puntuando: 2 de 3 ejecuciones completadas”).
  - Espera como máximo 6 horas, salvo que la comprobación diga otra cosa (48 como máximo), y nunca más allá del límite de tiempo del objetivo: cuando este se agota mientras se espera una puntuación, el objetivo se detiene en su límite.
  - Si la app se reinicia a mitad, espera la misma puntuación otra vez en lugar de empezar otra.
- **Lo que cambiaste en los archivos entre rondas** nunca se juzga como parte de la ronda, y nunca se deshace con ella.

### Conservada o deshecha

Una ronda queda **Conservada** cuando las cosas se acercaron y nada se rompió. Queda **Deshecha** cuando:

- cambió una ruta que no puede cambiar;
- rompió una regla tuya (consulta [Dirígelo cuando quieras](#steer-it-whenever-you-want));
- una comprobación que se cumplía dejó de cumplirse;
- un número medido quedó muy por detrás de su mejor valor; o
- nada se acercó.

Una ronda deshecha devuelve los archivos a como estaban cuando empezó (la mejor ronda hasta ahora, que la lista marca como **Lo mejor hasta ahora**, salvo que hayas cambiado algo entre rondas).

Esto requiere una sesión que trabaje en un worktree (**Nuevo worktree** en la página de inicio); la tarjeta te dice cuál tienes: “Trabaja en una rama propia” o “Trabaja en tu carpeta, donde una ronda no se puede deshacer”. En tu propia carpeta, una ronda peor se marca como **Se deja como está** y a la siguiente ronda se le dice qué empeoró, para que lo corrija.

### Cuándo se restauran los archivos

La app restaura los archivos por sí sola solo cuando nadie más trabajó en la carpeta desde que empezó la ronda (otra sesión en la misma carpeta, un fork por ejemplo) y esta sesión ha estado en calma desde que terminó la ronda.

```mermaid
flowchart TD
  A[Se juzga que una ronda está deshecha] --> B{¿La sesión trabaja en un worktree?}
  B -- no --> C[Marcada como Se deja como está, y a la siguiente ronda se le dice qué empeoró]
  B -- sí --> D{¿Otra sesión trabajó en la carpeta o se hizo un commit?}
  D -- sí --> E[No se deshace: marcada como Se deja como está con el motivo, y el objetivo continúa]
  D -- no --> F{¿La sesión estuvo en calma desde que terminó la ronda?}
  F -- no --> G[La ronda se comprueba otra vez cuando la sesión esté en calma]
  F -- sí --> H[Todo lo que hay en la carpeta se guarda como archivos propios de la ronda]
  H --> I[Los archivos se restauran a la mejor ronda]
  I -- no terminó --> J[El objetivo se pausa una vez y lo dice]
```

- **Antes de restaurar los archivos**, guarda todo lo que hay en la carpeta, incluidos la salida de las propias comprobaciones y cualquier edición tuya, como archivos propios de la ronda, así que **Conservar de todos modos…** en esa ronda lo recupera todo.
- **Si otra sesión trabajó en la carpeta, o se hizo un commit**, la ronda **no se deshace**: se queda, marcada como **Se deja como está** con el motivo (“No se deshizo: otra sesión (“…”), el objetivo continúa y a la siguiente ronda se le dice que los archivos no se restauraron.
- **Si fue un mensaje tuyo el que llegó mientras se ejecutaban las comprobaciones**, la ronda simplemente se comprueba otra vez cuando la sesión esté en calma. Después de tres veces el objetivo se pausa: “La ronda 4 no se pudo comprobar: la sesión siguió trabajando en la carpeta mientras se ejecutaban sus comprobaciones. Reanuda para comprobarla de nuevo.”
- **Si la restauración de los archivos no termina** (falla, o la app se reinicia a mitad), la app nunca lo intenta dos veces. El objetivo se pausa una vez y dice:
  - “Restablecer los archivos de la ronda 4 no terminó, así que los archivos pueden estar restablecidos solo en parte.”
  - “Todo lo que había en la carpeta está guardado: **Conservar de todos modos…** en la ronda 4 lo recupera. Reanudar continúa desde los archivos tal como están.”
- **Un archivo que eliminó una ronda conservada** sigue eliminado después de una restauración posterior.

### La barra y la lista de rondas

Una barra sobre el cuadro de mensajes muestra:

- el objetivo y lo que está haciendo (“round 7 of 12 · working”, “ejecutando las comprobaciones”, “preguntándote”, “paused”);
- una etiqueta para cada comprobación: una marca de verificación cuando se cumple, “0.73 / 0.80” con un pequeño medidor para un número, un punto hueco para una que todavía no se cumple, una marca ámbar para una que no pudo ejecutarse;
- el dinero y el tiempo frente a sus límites;
- **Rondas · 3 conservadas · 2 deshechas**.

Esta última abre la lista de rondas: qué hizo cada una, qué cambió (“Relevance 0.61 → 0.68”), si quedó **Conservada** o **Deshecha**, cuánto costó y cuánto tardó. Abre una ronda para ver lo que informó el agente, el resultado de cada comprobación y por qué terminó como terminó. Los mensajes que el bucle envía al agente aparecen en la conversación como una sola fila discreta, “Goal · round 5 of 12”; haz clic en ella para leer el mensaje.

### El mapa de rondas

Las mismas rondas se pueden ver como un **Mapa**: cambia entre **Lista** y **Mapa** en la parte superior de la tarjeta (cada sesión recuerda tu elección en ese dispositivo).

![El Mapa de rondas: las rondas conservadas como una sola línea desde Inicio, una ronda deshecha colgando debajo y el objetivo en el extremo derecho con cuántas comprobaciones se cumplen](images/goals-map.webp)

- Se lee de izquierda a derecha por número de ronda: **Inicio**, las rondas conservadas unidas en una sola línea y cada ronda que se deshizo (o se dejó como está) colgando debajo de la ronda de la que partió, sobre una línea discontinua.
- **Otro camino desde aquí** aparece como una segunda línea que sale de la ronda anterior.
- La ronda en curso y **Lo mejor hasta ahora** están marcadas, y en el extremo derecho está el objetivo con cuántas comprobaciones se cumplen.
- Cada recuadro dice qué intentó la ronda, con el número que más cambió o el motivo por el que no se conservó.
- Toca una ronda para ver debajo del mapa lo que abre su fila en la lista, incluida tu opinión sobre ella.
- Un mapa largo se desplaza hacia los lados dentro de la tarjeta y empieza en la última ronda.

### El plan también muestra las rondas

El [plan](/guide/sessions#the-plan) de la sesión, sobre la conversación, también muestra las rondas: cada ronda terminada es un paso (**Hecho**, o **Fallido** si se deshizo), y la ronda en curso está **Funcionando**, o **Te necesita** mientras el objetivo te espera. El objetivo gestiona esos pasos, así que no puedes editarlos.

### Una comprobación que no puede ejecutarse

Una comprobación que se cumplía y ahora no puede ejecutarse (un revisor que no responde, un tiempo de espera agotado, una herramienta que falta) no ha dejado de cumplirse: se ejecuta una vez más, y si aun así no puede, el objetivo se pausa (““Las pruebas pasan” no se pudo ejecutar: … Reanuda para comprobar la ronda de nuevo”) y la ronda no queda ni conservada ni deshecha. Si el revisor no puede leer tus reglas, la ronda continúa y su fila dice “Tus reglas no se pudieron comprobar en esta ronda”.

### La comprobación final

Cuando se cumplen todas las comprobaciones, la app no se fía de inmediato. Hace dos cosas antes de dar el objetivo por alcanzado:

1. Ejecuta los comandos y los números una segunda vez. No vuelve a ejecutar una puntuación: sus seeds ya dan cuenta del ruido, así que cuenta la puntuación de esos mismos archivos.
2. Un revisor lee todo el cambio (y los archivos que nombran las comprobaciones o que pidieron sus revisores) para ver que no se debilitó ni se omitió ninguna prueba, que no se escribió ninguna respuesta en el código, que el propio código modificado no imprimió ni escribió ningún número y que el objetivo realmente se cumple.

Solo entonces se alcanza el objetivo. Si eso falla, a la siguiente ronda se le dice lo que encontró la comprobación final, y a partir de entonces una ronda se conserva cuando nada se rompió y los archivos cambiaron, y se deshace como “No change” cuando no cambiaron. Una comprobación **Tú** te pregunta entonces: **Se cumple** o **Todavía no**, con una nota, y “Todavía no” funciona igual.

## Cuánto te pregunta

**Cuánto te pregunta** tiene tres opciones, en la página de inicio, en el cuadro **Establecer un objetivo**, en la tarjeta y en el chip de la barra:

| Ajuste | La etiqueta dice | Te pregunta |
| --- | --- | --- |
| **Por su cuenta** | “Trabaja por su cuenta” | Solo cuando no puede continuar sin ti (algo que solo tú puedes dar, o una comprobación que solo tú puedes confirmar). |
| **En los puntos de inflexión** (el predeterminado) | “Pregunta en los puntos de inflexión” | Cuando está a punto de cambiar su enfoque, lo que hace tras dos rondas seguidas sin progreso. |
| **Cada ronda** | “Pregunta cada ronda” | Después de cada ronda muestra lo que encontró y su elección para la siguiente. |

Cuando pregunta, una tarjeta de pregunta muestra de dos a cuatro caminos para continuar, cada uno con su porqué, lo que debería aportar, lo que cuesta y **Su elección** en el del propio agente.

![Una tarjeta de pregunta: tres caminos para continuar, cada uno con su porqué, lo que debería aportar y lo que cuesta, Su elección marcada, y Ir por aquí](images/goals-ask.webp)

- Marca un camino, o varios, y se siguen uno tras otro, en el orden en que los marcaste.
- **Otra cosa: indica cuál** admite un camino propio, y **Una nota para el agente (opcional)** pasa a la siguiente ronda.
- El botón principal dice **Ir por aquí**, o **Follow these 2, in this order**; **Solo su elección** toma la elección del agente.
- Las teclas 1 a 4 marcan un camino.

Si no respondes, continúa con su elección pasados 10 minutos (un número entero de minutos, de 0 a 1.440, donde 0 espera), o espera por ti: **Si no respondes** ofrece ambas opciones. La tarjeta cuenta atrás (“continúa con su elección en 9 min”) y **Esperar por mí** detiene el reloj. Una comprobación que solo tú puedes confirmar, o algo que solo tú puedes dar, siempre espera por ti.

Con qué empieza un objetivo nuevo (sus rondas, cuánto te pregunta y los minutos hasta que sigue con su elección) se fija para todos los objetivos nuevos en [Configuración → Capacidades → Objetivos](/settings?s=goals); aquí lo cambias para un solo objetivo.

## Dirígelo cuando quieras

Puedes dirigir un objetivo en cualquier momento.

- **Escribe al agente** como siempre: tu mensaje va primero, y la ronda sigue desde ahí.
- **Pausar** y **Reanudar** en la barra: consulta [Pausar, reanudar y detener](#pause-resume-and-stop).
- **Añadir una regla…** en el menú ⋯ de la barra fija algo para todas las rondas a partir de ahora (“Sin dependencias nuevas”). El revisor comprueba cada ronda contra tus reglas; una ronda que rompe una se deshace. Las reglas aparecen en **De ti**, cada una con una × para quitarla.
- **Cambiar las comprobaciones…** en el mismo menú edita las comprobaciones, las rutas y los límites mientras se ejecuta: consulta [Cambiar las comprobaciones mientras se ejecuta](#change-the-checks-while-it-runs).
- **Tu decisión** sobre una ronda, cuando la sesión trabaja en un worktree y el objetivo no está en mitad de una ronda (pausa el objetivo o espera): consulta [Tu decisión sobre una ronda](#your-say-on-a-round).

### Pausar, reanudar y detener

Una ronda que se está ejecutando se termina y se comprueba primero, como cualquier ronda. La barra dice «pausando tras esta ronda», y **Reanudar** ahí anula la pausa. Después el objetivo espera y no se envía nada más hasta que lo reanudes. Ese es el momento para tu decisión sobre una ronda (más abajo).

- **Mientras se espera una puntuación**, **Pausar** no la espera: sus ejecuciones se detienen al instante, el objetivo se pausa con la ronda sin comprobar y **Reanudar** la puntúa de nuevo. **Detener** también detiene las ejecuciones de una puntuación.
- **Para detener al agente al instante**, detenlo en la sesión: el objetivo se pausa con esa ronda sin comprobar y **Reanudar** comprueba lo que hizo.
  - Los subagentes de Hydor que inició se detienen con él.
  - Un informe que uno aún tenía en camino espera en la cola de la sesión y llega al agente cuando reanudas el objetivo.
- **Detener** termina el objetivo (consulta [Cuándo se detiene y cómo darle más](#when-it-stops-and-giving-it-more)).

### Cambiar las comprobaciones mientras se ejecuta

**Cambiar las comprobaciones…** edita las comprobaciones, las rutas y los límites mientras el objetivo se ejecuta. Una comprobación que añades o cambias se mide de nuevo.

- **Una comprobación que cambias solo en su meta** (o en su unidad, su slack, su límite de tiempo o su nombre) conserva sus valores: se juzga de nuevo con la nueva meta, no se mide de nuevo.
- **Un cambio en los límites** cuenta al instante.
- **Un cambio en las comprobaciones o en las rutas mientras una ronda se ejecuta** espera hasta que esa ronda haya sido juzgada con las comprobaciones con las que empezó (la barra dice «Tu cambio en las comprobaciones surte efecto después de esta ronda.»). En otro caso, surte efecto con la siguiente ronda.

### Tu decisión sobre una ronda

Puedes anular una ronda cuando la sesión trabaja en un worktree y el objetivo no está en mitad de una ronda (pausa el objetivo o espera):

- **Conservar de todos modos…** en una ronda que se deshizo o se dejó como está conserva sus archivos y la convierte en la mejor. Para cada comprobación medida que no se cumple, puedes mantener la meta o cambiarla a lo que alcanzó la ronda, y dar un motivo.
- **Deshacer** en una ronda conservada devuelve los archivos a la ronda que se conservó antes, y lo que intentó no se vuelve a intentar.
- **Otro camino desde aquí** conserva los archivos de la ronda y hace que la siguiente ronda tome otro camino a partir de ahí; si quieres, indica qué probar en su lugar.

Se rechaza, con una frase que dice qué lo impide, en estos casos:

- **El agente de esta sesión está trabajando**: «El agente de esta sesión está trabajando: espera a que termine su turno e inténtalo de nuevo.»
- **Otra sesión está trabajando en la carpeta.**
- **Se hizo un commit en la carpeta** desde la última vez que el objetivo dejó los archivos (muévelo primero a una rama propia).
- **Se cambiaron archivos fuera del objetivo** desde la última vez que los dejó. El mensaje nombra esos archivos (hasta cinco) y da los comandos, que se ejecutan en la carpeta superior del worktree, que apartan tus cambios en esos archivos en un stash y devuelven la versión del propio objetivo, de modo que tus cambios nunca se pierden:
  - `git stash push --include-untracked -- <files>`, y luego `git restore --source=<checkpoint> --worktree -- <files>`;
  - para más de diez archivos, lo mismo para toda la carpeta.

Un objetivo pausado mientras se ejecutaba una ronda conserva en la carpeta el trabajo sin comprobar de esa ronda: el mensaje lo indica y **Reanudar** hace que la app compruebe primero esa ronda.

## Un objetivo para un enjambre

Una sesión que dirige un [enjambre](/guide/research#set-a-swarm-on-a-hard-problem) también puede tener un objetivo. Cualquiera de estas vías sirve:

- activa **Gol** y **Enjambre** en **Opciones** en la página de inicio;
- establece un objetivo en una sesión que ya dirige un enjambre;
- activa su enjambre mientras el objetivo se ejecuta.

Una campaña, una investigación profunda y la arena no van con un objetivo.

- **Una ronda es el trabajo de todo el enjambre.** La app envía el mensaje de la ronda al responsable, que pone a sus miembros a trabajar en lo que aún no se cumple: un ángulo o una comprobación cada uno. Todos trabajan en la carpeta del responsable.
- **Una ronda termina cuando todos han acabado**: el turno del líder ha terminado, ningún miembro sigue trabajando y no hay nada en camino entre ellos.
  - Hasta entonces la barra dice «esperando a 2 miembros».
  - Luego la app ejecuta las comprobaciones en la carpeta del líder, como con un solo agente, y la ronda se conserva o se deshace. Una ronda deshecha se lleva consigo los cambios de los miembros.
- **Los miembros permanecen entre rondas** y recuerdan su trabajo: el responsable les da su siguiente paso, inicia uno nuevo para un ángulo nuevo y detiene al que ya agotó su ángulo. La fila de una ronda dice cuántos miembros trabajaron en ella.
- **Los límites son del equipo.** El dinero cuenta lo que gastan el líder y cada miembro, y el tiempo es el tiempo que el equipo está trabajando.
  - Un límite alcanzado en mitad de una ronda detiene tanto a los miembros como al líder.
  - Lo que un miembro informa después de la detención espera en la cola del líder en lugar de despertarlo, y le llega cuando el objetivo continúa.
- **Pausar** espera a la ronda como siempre, lo que aquí significa esperar a cada miembro. **Detener todo** en el tablero del enjambre detiene al responsable y a sus miembros a la vez, y el objetivo se pausa (“Detuviste el enjambre. «Reanudar» comprueba lo que hizo.”).
- Solo el responsable te hace una pregunta; un miembro que tenga algo que preguntar lo publica en el tablero.

Una ronda de un enjambre cuesta lo que gastan todos sus miembros: varias veces una ronda de un solo agente. Ponle al objetivo un límite de dinero que se ajuste.

## Cuándo se detiene, y darle más

Un objetivo se detiene solo cuando se alcanza, cuando pulsas **Detener** o en un límite (sus rondas, su dinero o su tiempo). Un objetivo que se alcanzó o que detuviste queda terminado.

### Cuándo se pausa

También se pausa, y te dice por qué, cuando:

- detienes al agente o un turno falla;
- la app no puede guardar los archivos, o no terminó de devolver los archivos de una ronda (como arriba);
- una comprobación no se puede ejecutar, o una ronda no se pudo comprobar porque la sesión siguió trabajando;
- su mensaje no se puede enviar;
- un reinicio de la app interrumpe el turno del agente por segunda vez (la primera vez la app vuelve a enviar el mensaje de la ronda, y lo indica);
- la app se reinició justo cuando salía un mensaje del bucle (tras dos minutos sin que empiece nada, la app envía el mensaje otra vez una vez, luego se pausa y lo indica);
- el agente se detuvo en el límite de uso de su plan y la app no lo continuará por sí sola.

Cuando la cola de la sesión está en espera, el objetivo te pide que pulses **Reanudar** allí. Tras un reinicio de la app, el objetivo mira de inmediato en qué punto está, sin esperar.

### El informe

Cuando un objetivo termina, una tarjeta muestra el informe.

![El informe de un objetivo que se alcanzó: Meta alcanzada, sus rondas, dinero y tiempo, un resumen y cada comprobación al inicio, ahora y lo que necesita](images/goals-report.webp)

- **Meta alcanzada**, **Se detuvo en su límite** o **Detenido por ti**, con las rondas, el dinero y el tiempo.
- Un resumen.
- Una tabla de cada comprobación al inicio, ahora y lo que necesita. Una comprobación que añadiste o cambiaste mientras el objetivo se ejecutaba muestra «—» al inicio, con la ronda después de la cual se midió por primera vez como título.
- El motivo de la revisión final.
- **Ver los cambios** abre los cambios de la sesión. **Descartar** quita el informe para que puedas establecer un nuevo objetivo.

### Darle más

Un objetivo que se detuvo en un límite muestra **Darle más…**: aumenta lo que se agotó (rondas, dinero o tiempo) y pulsa **Continuar**; sigue desde donde están los archivos, como después de cualquier ronda.

- Mientras espera en un límite, aún puedes añadir o quitar una regla y cambiar cuánto pregunta: cuentan cuando continúe.
- Si aún se alcanza un límite, el diálogo dice lo que el objetivo ha usado («Ha ejecutado 4 rondas: dale más que eso.», y lo mismo con el dinero y el tiempo) y no cambia nada.

Tras un límite no se devuelve nada: una ronda que un límite de dinero o de tiempo detuvo a medias se queda en la carpeta tal como la dejó el agente.

- Se registra como una ronda propia (**Se deja como está**, «Detenida en el límite a medias») con sus archivos.
- El informe dice «La ronda 4 se detuvo a medias y su trabajo sigue en la carpeta. **Conservar de todos modos…** en la ronda 3 devuelve los archivos a la mejor ronda.»
- **Darle más…** continúa desde los archivos tal como están.
- Los subagentes de Hydor que inició el agente se detienen con él.
  - Uno que aún trabajaba cuando se guardaron los archivos de la ronda se nombra en el informe («El subagente “Cache” aún trabajaba cuando se guardaron los archivos de la ronda 4: lo que escriba después está en la carpeta pero no en la ronda.»).
  - Lo que informan después de la detención espera en la cola de la sesión hasta que le des más al objetivo.

### Avisos

Mientras un objetivo está trabajando recibes un aviso cuando:

- las comprobaciones están listas para ti, o una comprobación no se pudo ejecutar;
- te pregunta algo o te necesita;
- se pausa;
- se detiene en un límite;
- se alcanza («Objetivo alcanzado: …»).

Recibes estos avisos en lugar de un «Terminado» por ronda. Mientras espera por ti, los avisos de «Terminado» no se retienen. Consulta [Qué dice cada notificación](/guide/inbox#what-each-notification-says).

## Un /goal escrito en Claude Code o Codex

Escribir `/goal` seguido de una condición en un chat de Claude Code o Codex es el objetivo propio, más simple, de ese programa: el programa sigue hasta que juzga que el objetivo se cumple (Claude Code comprueba después de cada turno; Codex lo decide por sí mismo). No tiene comprobaciones acordadas, rondas ni deshacer, y aparece en la barra pequeña más antigua sobre el cuadro de mensaje con **Pausar** y **Reanudar** (Codex) y **Borrar**.

- El menú de la sesión **Establecer un objetivo** es el objetivo propio de la app y funciona con todos los agentes.
- En una sesión Custom o de otro agente, `/goal` es texto normal.
- Una sesión no puede tener ambos: **Establecer un objetivo** se rechaza mientras el objetivo propio del programa está activo, y un `/goal` escrito mientras el objetivo de la app se ejecuta va al programa como cualquier mensaje, y nada lo advierte.

## Pregunta a un agente

- “Dale a la sesión ‘Fix upload’ el objetivo: npm test pasa y las subidas de 2 GB funcionan, y propón las comprobaciones por mí.”
- “¿Por qué se deshizo la ronda 4 del objetivo de ‘Fix upload’ y qué intentó?”
- “Pregunta menos en el objetivo de ‘Fix upload’: cámbialo a Por su cuenta y añade una regla: sin dependencias nuevas.”
- “El objetivo de ‘Fix upload’ se detuvo en su límite: dale 10 rondas más.”
- “Dale a cada objetivo nuevo como máximo 15 rondas y haz que espere mi respuesta en lugar de seguir con su propia elección.”
- “Establece un objetivo: superar la línea base de mi evaluación en 1 punto de nDCG@10, en un máximo de 10 rondas.”
