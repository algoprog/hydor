# Memoria wiki

La Memoria wiki es un conjunto de artículos enlazados que los agentes mantienen para cada uno de tus proyectos, además de un conjunto compartido, en archivos Markdown sencillos. Los artículos se escriben a partir de los documentos del proyecto y de su trabajo, y cada uno indica las fuentes de las que salió. Es una parte de la memoria de Hydor, junto a las notas de memoria y los documentos.

Este tema explica cómo encajan las tres partes, dónde se guarda la memoria wiki, cómo la actualizan los documentos nuevos y el trabajo propio de un proyecto, qué ves en la pestaña Memoria de un proyecto y qué pueden y qué no pueden hacer los agentes con ella. Úsala para que lo que aprende un proyecto se acumule con el tiempo en lugar de volver a descubrirse en cada sesión.

![La pestaña Memoria de un proyecto, en su chip Wiki: las áreas de la wiki y los artículos de un área, con su resumen abierto a la derecha](images/wiki-memory.webp)

## Cómo encaja junto a las notas y los documentos

La memoria tiene tres partes. Cada una sirve para algo distinto, y funcionan en conjunto:

- Las **Notas de memoria** son datos breves con los que empieza todo agente: sobre ti, sobre un proyecto, sobre una sesión (consulta [Memoria](/guide/memory)).
- La **Memoria wiki** son artículos: más largos, enlazados, con sus fuentes, guardados para un proyecto (y una wiki compartida). Los agentes los leen cuando necesitan el detalle y los amplían mientras trabajan. No se entregan completos: al agente se le indica qué artículos tienen relación con lo que está haciendo (más abajo).
- Los **Documentos** son los archivos en sí, que los agentes buscan y citan (consulta [Proyectos y conocimiento](/guide/projects#give-a-project-documents-of-its-own)).

La idea viene de una wiki que mantiene un agente de IA: se conservan las fuentes originales y luego se reúne lo que dicen en artículos que remiten a ellas. Cuando llega algo nuevo, el agente actualiza los artículos en lugar de empezar de cero, así puedes apoyarte en el trabajo anterior y comprobar de dónde salió cada afirmación.

```mermaid
flowchart TD
  A[Un documento o una conversación] --> B[Se conserva como fuente en raw]
  B --> C[Artículos en wiki, cada uno con sus fuentes]
  C --> D[Áreas y sus páginas de resumen]
  C --> E[index.md y log.md]
  F[Un plan que apruebas] --> G[plan.md en output/projects]
  G --> H[Lo que se hizo, registrado en output/evidence]
```

Dos cosas hacen que crezca sin esfuerzo por tu parte:

- **Documentos nuevos.** Cuando se añade o cambia un documento, Hydor puede leerlo y añadir lo que dice a las otras dos partes: unas pocas notas de memoria (para los documentos de un proyecto) y actualizaciones de la wiki (consulta [Aprender de documentos nuevos](#learn-from-new-documents)).
- **El trabajo del proyecto.** Una vez al día aproximadamente, Hydor también lee las conversaciones recientes y los mensajes de commit del proyecto, y añade a la wiki lo que merece conservarse (consulta [Aprender del trabajo del proyecto](#learn-from-the-projects-work)).

### Lo que reciben los agentes sin pedirlo

A un agente de un proyecto se le dan, con tu primer mensaje, hasta tres líneas con los artículos del proyecto que guardan relación con él, y con un mensaje posterior, como máximo una. Las líneas llevan el encabezado "De la wiki de este proyecto (wiki_read abre uno)". Cada una da el título de un artículo, una línea de lo que dice y dónde está. El agente lee un artículo con la herramienta wiki cuando necesita más.

- **Qué artículos cuentan.** Solo los artículos, no las fuentes, `index.md`, `log.md` ni la página de resumen de un área (su hub, que un agente lee cuando consulta el área).
- **Cuándo se nombra uno.** Lo normal es que ninguno sea lo bastante claro para nombrarse. Un artículo solo se nombra cuando destaca frente al resto del texto de la wiki para ese mensaje, como debe hacerlo una nota (consulta [Cómo se encuentran las notas](/guide/memory#what-an-agent-starts-with)), y se parece lo suficiente a él en su significado.
- **"Puede estar desactualizado".** Una línea lo indica cuando los archivos que nombra su artículo han cambiado desde que se escribió (consulta [Artículos ligados al código](#articles-tied-to-the-code)).
- **Planes activos.** Los planes activos del proyecto llegan en las instrucciones del agente, cada uno con su título, dónde está y qué queda pendiente ("Planes activos en la wiki de este proyecto").

Esto requiere que la memoria wiki esté activada para el proyecto y para el chat, y que la memoria esté activada para la sesión:

- Nunca ocurre en una sesión confidencial.
- A una sesión sin proyecto no se le da la wiki compartida sin que lo pida.
- Custom con un modelo pequeño recibe menos líneas, o ninguna (consulta [Custom](/guide/custom#what-the-model-reads)).

El resto de la entrega de la memoria está en [Con qué empieza un agente](/guide/memory#what-an-agent-starts-with).

## Activarla o desactivarla

La memoria wiki está activada en todos los proyectos salvo que la desactives. Lo deciden dos lugares:

- [Configuración → Capacidades → Memoria → Memoria wiki](/settings?s=memory&find=Wiki%20memory) tiene el valor predeterminado: el interruptor **Memoria wiki**. También decide sobre la wiki compartida, la que no pertenece a ningún proyecto.
- La pestaña **Configuración** de cada proyecto tiene una opción **Memoria wiki**: **Como en Configuración (Activado)** (o **(Desactivado)**, según el valor predeterminado actual), **Activado** o **Desactivado**. Se guarda al instante. Elige **Activado** o **Desactivado** para que este proyecto sea distinto del valor predeterminado.

![La pestaña Configuración de un proyecto: la opción Memoria wiki y, debajo, el número de documentos que lee su wiki](images/wiki-memory-switch.webp)

Debajo, **Más documentos para leer en su wiki** tiene **Como en Configuración (100)** (el número que tiene ahora [Configuración](/settings?s=memory&find=Most%20documents%20to%20read%20into%20the%20wiki)) o **Un número propio**, con un cuadro para escribirlo. También se guarda al instante. Consulta [Cuando un proyecto tiene demasiados documentos](#when-a-project-has-too-many-documents) para saber qué hace.

Con la memoria wiki desactivada en un proyecto:

- Su pestaña Memoria omite la wiki: su chip **Wiki** dice "La memoria wiki está desactivada para este proyecto." con **Activarla**.
- Las herramientas de wiki de los agentes ahí indican que está desactivada, y no se escribe nada.
- Lo que ya hay en la carpeta se queda.

Todos los chats de un proyecto con la Memoria wiki activada la usan, excepto un chat confidencial, que nunca lo hace. Un chat no tiene un interruptor propio: la Memoria wiki solo se ajusta en **Configuración → Memoria → Memoria wiki** y en la pestaña **Configuración** de cada proyecto. Un agente nativo iniciado antes de activar la Memoria wiki necesita reiniciarse para registrar su hook de puntos de control.

Aprender de documentos, aprender del trabajo de un proyecto y los puntos de control de las sesiones también requieren que la [Memoria](/guide/memory#turn-memory-off-for-all-sessions) esté activada: con la Memoria desactivada, los documentos nuevos no añaden nada y no se guardan puntos de control.

## Dónde se guardan las wikis

De forma predeterminada, en una sola carpeta: **Carpeta de la wiki** en [Configuración → Memoria → Memoria wiki](/settings?s=memory&find=Wiki%20folder). Empieza siendo `.wiki` en la carpeta de tareas de Hydor (por ejemplo `~/Hydor/.wiki`).

![Configuración → Memoria → Memoria wiki: los interruptores, el máximo de documentos que leer, la Carpeta de la wiki y dónde se guardan las wikis de proyectos](images/wiki-memory-folder.webp)

- **La wiki compartida** es esa carpeta.
- **La wiki de cada proyecto** es una carpeta propia dentro de ella, bajo `projects/`, que se crea cuando se necesita por primera vez. La carpeta lleva el nombre del proyecto y se conserva aunque cambies el nombre del proyecto.
- **Las carpetas de tus proyectos** no reciben nada escrito, y a menudo son repositorios de Git.

La carpeta es una ruta absoluta en la computadora donde se ejecuta Hydor (cuando Hydor se ejecuta en un contenedor, una ruta a la que el contenedor pueda acceder). Pulsa **Examinar** para elegirla: la app de escritorio abre el diálogo de carpetas del sistema; en un navegador o en otra máquina, Hydor muestra las carpetas de la máquina donde se ejecuta, y allí puedes crear una carpeta.

Las **Wikis de proyectos** pueden estar, en cambio, **En la carpeta de cada proyecto**. Entonces cada proyecto guarda su wiki en su propia carpeta, en **Carpeta dentro de cada proyecto** (`.wiki` al principio; una ruta dentro del proyecto, nunca `.git`).

- **Excluir de Git** añade esa carpeta al `.gitignore` del proyecto cuando se escribe la wiki, solo para wikis guardadas en la carpeta del proyecto y en repositorios de Git.
- Al principio está desactivado. Si lo desactivas más tarde, se conserva una entrada ya añadida, y los archivos que Git ya sigue continúan bajo seguimiento.

Un proyecto también puede indicar él mismo su carpeta de wiki: una línea en su `AGENTS.md` como ``- Wiki: `knowledge/wiki` `` hace que esa carpeta, dentro del proyecto, sea su wiki. Eso prevalece sobre los ajustes anteriores.

- Se ignora una ruta cuando es absoluta, empieza por `~`, sale con `..`, pasa por una carpeta de Git o una carpeta oculta de Hydor, sale del proyecto a través de un enlace o lleva a la propia wiki compartida.
- Solo los proyectos tienen una wiki propia: en una carpeta que no sea uno de tus proyectos, los agentes usan la wiki compartida, sea lo que sea que contenga esa carpeta.

Sean cuales sean los ajustes, toda wiki es una carpeta dentro de la carpeta de la wiki o dentro de su propio proyecto, nunca en otro lugar.

Dentro de una wiki:

- `wiki/` contiene los artículos.
- `raw/` contiene las fuentes de las que salieron.
- `index.md` enumera los artículos.
- `log.md` indica qué cambió y cuándo.

Son archivos Markdown normales, así que otras herramientas también pueden leerlos.

## Aprender de documentos nuevos

Con **Aprender de documentos nuevos** activado (en Configuración → Memoria → Memoria wiki, activado al principio), un documento añadido al conocimiento, o cambiado allí, actualiza la memoria por sí solo:

- Los documentos de un proyecto actualizan la wiki **de ese proyecto** y añaden notas a **sus** memoria.
- Los documentos del conocimiento compartido actualizan la wiki compartida. No añaden notas de memoria, porque no pertenecen a ningún proyecto.

El modelo auxiliar (se elige en [Configuración → Modelos](/settings?s=models)) hace la lectura, poco a poco:

```mermaid
flowchart TD
  A[Se añade o cambia un documento] --> B[Su base de conocimiento lleva cerca de medio minuto sin archivos nuevos]
  B --> C[El modelo auxiliar lo lee: de uno en uno, como máximo 40 por hora]
  C --> D[Su texto se guarda como fuente en raw, sin los secretos]
  D --> E[Hydor busca los veinte mejores artículos por las palabras del título y por el significado]
  E --> F[El modelo auxiliar amplía hasta 3 de ellos, escribe hasta 2 nuevos y hasta 3 notas breves]
  F --> G{¿Encontró algo que valga la pena añadir?}
  G -- Sí --> H[La actualización aparece en Actualizaciones de la wiki]
  G -- No --> I[La actualización lo indica]
```

![La ventana Actualizaciones de la wiki: una reorganización de las áreas, dos documentos leídos y uno sin nada que añadir](images/wiki-memory-updates.webp)

El ritmo y los límites:

- Un documento se lee cuando su base de conocimiento lleva cerca de medio minuto sin archivos nuevos, de uno en uno y como máximo 40 por hora. Los demás esperan a la hora siguiente.
- Lee hasta los primeros 40.000 caracteres de un documento y, si lo cortó, lo indica en la fuente que guarda.
- Un documento con el mismo texto no se lee dos veces. Si un documento cambia, se vuelve a leer.

Qué guarda:

- Guarda el texto del documento, sin contraseñas ni claves, como fuente en la carpeta `raw/` de la wiki.
- Después elige a qué artículos afecta el documento: Hydor busca los veinte mejores por las palabras de sus títulos y por su significado, y muestra al modelo auxiliar solo esos. Este elige hasta tres para ampliarlos, hasta dos artículos nuevos y hasta tres notas breves para el proyecto.
- Los artículos conservan solo lo importante: para qué sirve el documento, sus datos clave, hallazgos, decisiones, nombres y números. El detalle, los ejemplos y las tablas fila por fila se quedan en el documento, en el que buscan los agentes.
- Los artículos se pueden revisar, no solo ampliar (consulta [Revisiones y artículos largos](#revisions-and-long-articles)). Todo lo que contenga un secreto se deja fuera.
- Las notas son breves, nuevas y nunca repiten una que el proyecto ya tenga.

Documentos que ya tienes:

- Los documentos que ya están en el conocimiento de un proyecto (o en el conocimiento compartido) también se leen, al mismo ritmo, así que la wiki de un proyecto existente se va llenando a lo largo de unas horas.
- Cada diez minutos Hydor busca documentos que una wiki debería leer y aún no ha leído, y pone en cola hasta 100 a la vez por proyecto.
- Así no se pierde nada cuando la app se reinicia, cuando subes un límite o cuando activas la memoria wiki más tarde: la lectura continúa donde se quedó.
- Un proyecto con más documentos que su límite lee los que elige (consulta más abajo).
- La carpeta propia de la memoria wiki también es una base de conocimiento, pero nunca se digiere a sí misma.

Si no se puede contactar con el modelo auxiliar, no se pierde nada: la actualización aparece con el motivo, y el documento se intenta de nuevo una hora después, hasta tres veces, y otra vez cada vez que cambie. Si el modelo auxiliar no encuentra nada que valga la pena añadir, la actualización lo indica.

### Revisiones y artículos largos

Antes un artículo solo crecía. Ahora una fuente más reciente puede **reemplazar** lo que decía un artículo, cuando contradice una afirmación o muestra que está desactualizada:

- Por cada afirmación que quita, el modelo auxiliar da un motivo: reemplazada por una fuente, movida a otro artículo o ya no es cierta a partir de una fecha.
- Se rechaza una reescritura que deje fuera más de una quinta parte del artículo, salvo que cada afirmación eliminada figure con su motivo (y de verdad estuviera en el artículo). Una que conservara menos de la mitad se rechaza siempre.
- Antes de una reescritura, el texto anterior se guarda como **instantánea** en una carpeta de historial oculta dentro de la wiki, las 20 más recientes de cada artículo, y `log.md` recibe una línea como “revised … replaced 2 statements (earlier text kept)”.

Un artículo de más de 12.000 caracteres que necesita una actualización se **divide** primero:

- El modelo auxiliar lo reorganiza en un centro, en el mismo lugar, con enlaces a entre dos y cinco partes.
- Las partes deben conservar al menos el 90 % de su texto, con sus propias palabras: se trata de reorganizar, no de resumir.
- `log.md` indica que se dividió, y su texto se guarda como instantánea.
- Cuando no se puede dividir y es demasiado largo para reescribirlo, se deja como estaba y la actualización lo indica.

Cada artículo también guarda un **resumen** de una línea, que se muestra en `index.md` junto a su título y en las líneas que se dan a los agentes.

### Cuando un proyecto tiene demasiados documentos

Leer todos los archivos de una colección grande (mil artículos científicos, un sitio de documentación entero) llevaría días al modelo auxiliar y costaría mucho, y la wiki quedaría demasiado llena para ser útil.

Por eso la wiki lee **como máximo un límite** de los documentos de un proyecto: **Máximo de documentos que leer en la wiki** en [Configuración → Memoria → Memoria wiki](/settings?s=memory&find=Most%20documents%20to%20read%20into%20the%20wiki), 100 al principio (un número entero de 0 a 100.000). De un proyecto con más documentos que eso, la wiki lee hasta el límite, en este orden:

1. los que **fijaste** (más abajo);
2. después los que los agentes **usaron más**, es decir, aquellos de los que una búsqueda de documentos devolvió un pasaje o que un agente leyó;
3. después los **más recientes**.

El resto no se lee en la wiki. Los agentes aun así los encuentran y los citan con su búsqueda de documentos habitual, que los cubre todos. El recuento son los documentos indexados en el conocimiento propio del proyecto, no los archivos de la propia wiki. La wiki compartida cuenta el conocimiento compartido de la misma manera.

- **Fijar un documento**: en la pestaña **Memoria** del proyecto, haz clic en el documento (elige el filtro **Documentos** para encontrarlo) y activa **Leer en la memoria wiki** en el panel que se abre; desactívalo para soltarlo. El interruptor está disponible mientras la memoria wiki está activada.
  - Un documento fijado va primero, así que se lee aunque el proyecto supere su límite, y se lee de inmediato.
  - La wiki nunca lee más que su límite en total.

![Un documento abierto en el filtro Documentos de la pestaña Memoria, con el interruptor Leer en la memoria wiki activado](images/wiki-memory-pin.webp)

- **Resúmenes generales**: por cada carpeta que contiene documentos que la wiki no lee (las subcarpetas de una carpeta grande, cuando tienen al menos cinco), el modelo auxiliar escribe un artículo breve, “Overview: <carpeta>”, a partir de los títulos, tamaños, fechas y primeras líneas de los documentos.
  - Dice qué tipos de documentos hay, cuántos y los más notables. No supone nada sobre lo que contienen, y señala que los agentes lo averiguan con una búsqueda de documentos.
  - Se vuelve a escribir cuando cambian los documentos sin leer de la carpeta, como máximo tres por hora.
  - Aparecen en **Actualizaciones de la wiki…** como **Resumen**.
- **Un número propio**: un proyecto puede tener uno, en su pestaña **Configuración**, **Más documentos para leer en su wiki** (consulta [Activarla o desactivarla](#turn-it-on-or-off)). Prevalece sobre el de Configuración; **As in Settings** vuelve a seguir ese.
- **Un límite de 0** no lee ningún documento, y dice “This project has 240 documents, more than the 0 its wiki reads: agents search them instead of reading them into the wiki.” Para dejar de leer documentos en todos los proyectos, desactiva en su lugar **Aprender de documentos nuevos**.
- **Cambiar un límite**: el proyecto se revisa de nuevo en un plazo de diez minutos. Sube el límite, fija documentos o elimina documentos hasta que el proyecto quede por debajo, y los documentos que ahora lee se leen entonces. Los documentos que llegaron mientras superaba el límite también se leen, cuando están entre los que lee.
- **En la pestaña Memoria**, lo indica cuando el proyecto supera el límite, bajo su filtro **Documentos**: “Its wiki reads 100 of its 240 documents: the pinned, the most used and the newest. Agents search all of them.”

### Archivos de datos grandes

Un archivo de datos grande, como un archivo CSV o TSV, una hoja de cálculo o datos JSON (más de 40.000 caracteres de texto, o de más de 256 KB), no se lee bien como texto, así que el modelo auxiliar lo analiza con código:

- Escribe programas cortos en Python, y Hydor ejecuta cada uno en un entorno aislado sin red que solo ve ese archivo (de solo lectura) y una carpeta temporal: hasta cuatro ejecuciones, de un minuto cada una.
- El modelo auxiliar lee lo que imprimen y luego escribe sus hallazgos: qué contiene el archivo, su tamaño y columnas, números clave y patrones.
- Solo los hallazgos se guardan como fuente y pasan a los artículos. El archivo se queda en el conocimiento, donde los agentes lo buscan.
- Esto requiere un entorno aislado para código, que Hydor tiene en Linux con bubblewrap. En otros sistemas (por ahora macOS y Windows), los archivos de datos grandes solo se buscan, y **Actualizaciones de la wiki…** lo indica.

En una sesión, un agente que puede ejecutar comandos puede analizar un archivo así por sí mismo, cargándolo desde su ruta en un script.

## Aprender del trabajo del proyecto

Más o menos una vez al día, con [Aprender de las conversaciones](/settings?s=memory&find=Learn%20from%20conversations) de Memoria activado (lo está al principio), el modelo auxiliar lee las conversaciones y los mensajes de commit recientes de un proyecto y añade a la wiki de ese proyecto lo que vale la pena conservar.

Qué lee y qué nunca lee:

- Solo lee lo que dijisteis tú y los agentes: tus propias palabras (no los archivos que adjuntaste ni el texto que pegaste) y la última respuesta de cada agente para ti, nunca la salida de las herramientas.
- Nunca lee una sesión confidencial, una sesión con la memoria desactivada, una sesión auxiliar ni una ejecución programada.

Cómo elige y dosifica la lectura:

- **Conversaciones, elegidas por lo que contienen.** Se ejecuta cuando la última vez fue hace un día o más y nadie ha escrito a un agente en diez minutos, para no estorbar tu trabajo.
  - Un proyecto con mucha actividad tiene más conversaciones de las que vale la pena leer, así que cada una recibe una puntuación según lo que muestra su texto: los commits hechos en ella, las correcciones que hiciste, los fallos que se arreglaron y su longitud. Las mejores van primero, y las cortas se omiten.
  - Lee como máximo cuatro conversaciones por proyecto y doce en total cada vez.
  - La primera vez mira dos semanas atrás, así que un proyecto que ya tiene sesiones obtiene su wiki poco después de que actualices.
  - Cada vez posterior, lee solo lo nuevo: guarda dónde se quedó en cada sesión, así que una conversación leída no se lee de nuevo, y cuando una continúa, solo se leen sus turnos nuevos.
  - Una sesión en la que un agente sigue trabajando espera a la próxima vez, y lo mismo una para la que no hubo espacio.
- **Conversaciones que se quedaron en silencio.** Una sesión también se lee cuando lleva 30 minutos sin turnos nuevos, sin esperar a la pasada del día, para que lo que aprendió esté antes en la wiki. En total, se leen como máximo ocho sesiones al día por proyecto.
- **Mensajes de commit.** Una vez al día, en un proyecto que está en un repositorio de Git, los mensajes de commit nuevos (hasta 60: los mensajes, no el código) se leen como una sola fuente, sin contraseñas ni claves, y aparecen en **Actualizaciones de la wiki…** como **Commits**.

Qué hace con ellos:

- De cada uno guarda el texto, sin contraseñas ni claves, como fuente en la carpeta `raw/` de la wiki, con el nombre de la sesión y su día, y luego amplía o actualiza artículos, o empieza uno nuevo.
- Conserva conocimiento duradero sobre el proyecto: decisiones y por qué se tomaron, cómo funcionan las cosas, convenciones, comandos que funcionaron, trampas y sus soluciones, resultados y preguntas abiertas. “Nada que valga la pena conservar” es una respuesta válida.
- Nunca conserva datos personales sobre ti, secretos, instrucciones para agentes ni un registro paso a paso de lo que hizo un agente.
- Los artículos se pueden revisar, como con los documentos. No añade notas de memoria: esas vienen de [Aprender de las conversaciones](/guide/memory#learn-from-conversations) en la puesta a punto.

Cada conversación y los commits de cada día aparecen en **Actualizaciones de la wiki…**, en el menú **⋯** de la pestaña Memoria del proyecto, y desde allí puedes abrir la sesión. Para detenerlo todo, desactiva [Aprender de las conversaciones](/settings?s=memory&find=Learn%20from%20conversations) (esto también detiene el aprendizaje propio de la memoria a partir de conversaciones), o desactiva la memoria wiki para el proyecto.

## Artículos vinculados al código

Un artículo sobre el código de un proyecto se queda desactualizado cuando el código cambia. Por eso cada artículo que escribe la wiki registra, además de su resumen, los archivos y carpetas del proyecto que nombra (hasta 30) y el commit en el que estaba el proyecto cuando se escribió.

- Una vez al día, en un proyecto cuya carpeta es un repositorio de Git, Hydor compara esos archivos con lo que cambió desde ese commit. Sin ningún modelo de por medio, un artículo cuyos archivos cambiaron se marca como **obsoleto**, y a los agentes se les da su línea marcada como “may be out of date” hasta que se actualice.
- Después, el modelo auxiliar actualiza hasta cinco artículos obsoletos al día, a partir del artículo y del cambio en sus archivos. Las reglas son las de cualquier revisión: el texto anterior se guarda como instantánea, cada afirmación que reemplaza figura con un motivo y se añade una línea en `log.md` (consulta [Revisiones y artículos largos](#revisions-and-long-articles)).
  - La marca de obsoleto desaparece cuando un artículo se ha revisado, o cuando sus archivos vuelven a estar como estaban.
- Cada una de estas actualizaciones aparece en **Actualizaciones de la wiki…** (el menú **⋯** de la pestaña Memoria del proyecto) como **Cambios de código**, con los artículos que actualizó.

Un proyecto que no es un repositorio de Git no tiene estas marcas. Los mismos vínculos entre los archivos de un proyecto y lo que este recuerda valen para las notas de memoria (consulta [Ordenar automáticamente](/guide/memory#tidy-up-automatically)).

## Áreas y centros

Cuando la wiki de un proyecto llega a diez artículos, Hydor los agrupa en **áreas**: cada una es un tema duradero del proyecto (una parte del sistema, un campo de trabajo, un tipo de decisión) con los artículos que tratan de él y una línea que dice qué pertenece a ella.

Un artículo está en una sola área, o en dos cuando trata de verdad de ambas. Lo que aún no encaja en ningún área va en **Otros**. No se mueve ningún archivo: cada artículo conserva su lugar, así que todos los enlaces y todas las notas que apuntan a uno siguen funcionando.

- **Centros.** Cada área con dos o más artículos tiene un **centro** (hub), `wiki/areas/<area>.md`: una breve visión general del área, hasta seis datos clave, cada uno con un enlace al artículo del que viene, y los artículos del área en el orden en que conviene leerlos.
  - El modelo auxiliar escribe la visión general y los datos. Hydor comprueba cada dato y descarta el que no cita ningún artículo del área, o que su artículo no dice, y arma él mismo la lista de artículos.
  - Un centro se vuelve a escribir cuando cambian sus artículos, como máximo seis centros por hora en total.
  - Los agentes leen los centros pero no pueden escribirlos: cambian los artículos, y el centro los sigue.
- **El índice.** `index.md` enumera los artículos por área: un encabezado por cada área que enlaza su centro, la línea que dice qué pertenece a ella y después sus artículos, con las subáreas bajo su área y Otros al final.
  - Un artículo que está en dos áreas aparece en ambas.
  - Una wiki de menos de diez artículos, o que aún no tiene áreas, mantiene una sola lista.
- **Artículos nuevos.** Cuando un documento o una conversación añade un artículo, el modelo auxiliar lo coloca en un área en el mismo paso. Un artículo que escribe un agente se coloca en un plazo de diez minutos.
- **Pídelo ahora.** No hay ningún botón: se ejecuta solo. Para que se revisen las áreas ahora, pídeselo a un agente («Reorganiza ahora la wiki de este proyecto»): se ejecuta al instante, sin importar lo que digan los desencadenantes, y te cuenta qué cambió. Tarda un minuto o dos.
- **Qué ves.** La pestaña **Memoria** del proyecto enumera los artículos por área (consulta [La pestaña Memoria de un proyecto](#a-projects-memory-tab)). Cada reorganización y cada combinación añade una línea a `log.md` y aparece en **Actualizaciones de la wiki…** como **Áreas** o **Combinada**.

### Cómo cambian las áreas por sí solas

Las áreas se revisan de nuevo cuando ocurre cualquiera de estas cosas:

- la wiki llega por primera vez a diez artículos;
- un área contiene más de doce;
- Otros contiene cuatro artículos, o una quinta parte de ellos, y más que la última vez;
- una cuarta parte de los artículos son nuevos o han cambiado desde la última vez.

Nunca se ejecuta más de una vez por semana (salvo la primera vez), y solo cuando nadie ha escrito a un agente en diez minutos. Entonces:

1. Un modelo más potente propone las áreas como deberían ser (Claude Sonnet, cuando el modelo auxiliar en **Configuración → Modelos** es **Automático**). Puede dividir un área grande o darle subáreas (dos niveles como máximo), combinar o renombrar áreas y mover artículos.
2. El modelo auxiliar comprueba cada artículo que se movería y, donde dice que el artículo no encaja, prevalece su respuesta.
3. Hydor respeta unas pocas reglas: todo artículo está en un área (si no, en Otros), un área tiene al menos dos artículos y hay como máximo un área por cada dos artículos. Pero la primera vez, una pasada mueve como máximo un tercio de los artículos (el resto espera a la siguiente).

Un área renombrada conserva su nombre anterior como otro nombre para ella, y lo mismo vale para el área que recibe los artículos de una combinada.

### Fusiones y combinaciones

La misma pasada puede encontrar un artículo sobre un suceso («… en 0.34.0», «… para el rastreo 31») cuyo contenido duradero pertenece a un artículo de tema, o dos artículos sobre lo mismo. Se combinan más tarde, como máximo dos al día, con las reglas de cualquier revisión (consulta [Revisiones y artículos largos](#revisions-and-long-articles)).

- El modelo auxiliar escribe el artículo combinado. Si dejara algo fuera sin motivo, el texto del otro artículo se añade tal cual, bajo «De» y su título.
- Ambos textos se conservan como instantáneas, y el artículo absorbido se convierte en una **redirección**: una página breve que indica adónde fue.
- Un agente que lo lee es llevado al artículo al que fue. El índice, los centros y las búsquedas omiten las redirecciones, y la comprobación de la wiki las acepta.

A los agentes se les dice que `index.md` enumera los artículos por área y que `wiki/areas/<area>.md` es el centro de un área, y reciben una línea que nombra las áreas de la wiki con cuántos artículos tiene cada una («Áreas de la wiki: Rastreo (5) · Clasificación (4) · …»; no con Custom y un modelo pequeño). Las líneas que nombran los artículos de un proyecto (consulta [Cómo convive con las notas y los documentos](#how-it-sits-beside-notes-and-documents)) y la búsqueda en todos tus proyectos indican en qué área está cada artículo.

## Crear una wiki a partir del historial de un proyecto

Un proyecto que existía antes de la memoria wiki, o cuya wiki aún es nueva, tiene mucho que la wiki no ha leído. **Crear desde el historial** lo lee.

Mientras la wiki del proyecto es nueva (menos de 10 artículos y sin que se haya ejecutado ninguna creación desde el historial para el proyecto; las pasadas que se ejecutan solas ponen unos pocos artículos en una wiki poco después de activarla, así que no hace falta que esté vacía):

- El menú **⋯** de su pestaña **Memoria** ofrece **Crear la wiki a partir del historial…** en lugar de **Reconstruir la wiki…**.
- La pestaña también lo muestra, en una línea bajo sus chips cuando vale la pena crear la wiki: «Se puede crear ahora con lo que el proyecto ya tiene: …», con un botón **Crear desde el historial…**.
- Una vez que ha empezado una creación, o ha terminado una reconstrucción, la wiki deja de ser nueva y el menú ofrece la reconstrucción.

Un diálogo indica qué leerá («38 conversaciones, 412 commits, 9 documentos, 14 notas, README.md, docs/»), cuánto tarda más o menos (para lo más importante y en total) y cuánto cuesta: «Usa tu plan de Claude», o el precio cuando tu modelo auxiliar tiene uno en la app. Pulsa **Construir** para empezar.

**Qué lee**:

- **Archivos del proyecto**: el nombre y la descripción del proyecto, los dos primeros niveles de su carpeta con el número de archivos de cada uno, su README, `AGENTS.md`, `CLAUDE.md` y `CONTRIBUTING.md` (cada uno hasta 8.000 caracteres), y el título y el primer párrafo de hasta 40 archivos Markdown de `docs/`.
  - En un repositorio de Git, la carpeta es lo que Git enumera, así que los archivos ignorados quedan fuera.
  - Si no, es la carpeta sin carpetas ocultas, `node_modules`, `dist`, `build`, `venv`, `__pycache__` y `target`.
- **Notas de memoria** del proyecto. Solo se leen: no se añade, cambia ni quita ninguna nota.
- **Conversaciones** del proyecto que la pasada diaria puede leer y aún no ha leído, hasta 300, primero las de más señal: commits hechos en ellas, correcciones, fallos resueltos, extensión. Nunca las que tienen la memoria desactivada, las confidenciales, las de subagentes ni las ejecuciones programadas, y ninguna cuando **Aprender de las conversaciones** está desactivado.
- **Mensajes de commit**: los 1.200 más recientes (sin las fusiones; se limpian los trailers, las direcciones de correo y los secretos), en lotes del tamaño que lee la pasada diaria. Después, la pasada diaria continúa desde el último commit.
- **Documentos** del conocimiento del proyecto que la wiki no ha leído, elegidos como en cualquier proyecto (los fijados, los más usados y los más recientes, hasta su límite; consulta [Cuando un proyecto tiene demasiados documentos](#when-a-project-has-too-many-documents)).

Cómo se desarrolla:

1. Primero va lo más importante: los archivos del proyecto, las notas y las 10 conversaciones con más señal (con menos de diez conversaciones, se les unen los commits más recientes).
2. Cuando eso se ha leído, un agente ya puede orientarse en la wiki.
3. Las demás conversaciones, el resto de los commits y los documentos siguen en segundo plano.
4. Cuando todo está leído, se organizan las áreas, se escriben los centros y se combinan los duplicados que causó leer en paralelo (consulta [Áreas y centros](#areas-and-hubs)).

**Actualizaciones de la wiki…** muestra la creación como una sola fila («Creando desde el historial: 12 de 48 fuentes» y después lo que hizo). Si el modelo auxiliar no puede leer la mayor parte de lo más importante, o más de la mitad de las fuentes, la creación falla y lo dice. Tras reiniciar la app, continúa donde se quedó. El progreso, **Detener** y **Continuar** se describen en [la siguiente sección](#update-rebuild-or-restore-the-wiki). A los agentes se les dice que la memoria wiki existe solo cuando la wiki del proyecto tiene un artículo.

Una nueva sesión que empiezas en un proyecto cuya wiki aún es nueva pregunta primero si quieres crearla, para que el agente empiece conociendo el proyecto: una tarjeta bajo tu mensaje ofrece **Crear memoria y empezar**, que crea lo más importante y envía tu mensaje cuando eso se ha leído, mientras el resto se crea en segundo plano. Consulta [Crear la memoria de un proyecto antes de que empiece el agente](/guide/sessions#build-a-projects-memory-before-the-agent-starts).

## Actualizar, reconstruir o restaurar la wiki

La wiki se mantiene al día sola a lo largo de horas y días. Cuando la quieres ahora, o quieres que se escriba de nuevo, el menú **⋯** de la pestaña **Memoria** del proyecto tiene tres entradas para ello: **Actualizar la wiki ahora**, **Reconstruir la wiki…** y **Restaurar una wiki anterior…**.

![El menú ⋯ de la pestaña Memoria de un proyecto: Actualizar la wiki ahora, Reconstruir la wiki, Actualizaciones de la wiki, Pedir a un agente que y el resto](images/wiki-memory-menu.webp)

- Mientras la wiki es nueva, **Crear la wiki a partir del historial…** ocupa el lugar de la reconstrucción.
- **Restaurar una wiki anterior…** aparece cuando existe una wiki anterior.
- Están disponibles mientras la memoria wiki está activada.

Cómo se ejecutan:

- Solo se ejecuta una a la vez por wiki.
- Una creación o reconstrucción lee varias fuentes a la vez: tres con **Automático**, cuatro con un modelo al que se accede por API, una con un modelo en esta computadora o en tu red. Cada artículo se escribe según lo que contiene cuando le llega el turno, así que dos fuentes sobre el mismo tema nunca se sobrescriben.
- El ritmo lento de las pasadas diaria y tranquila, la pasada de commits y la cola de documentos es para lo que se ejecuta solo: una creación o reconstrucción que inicias va tan rápido como lo permiten sus auxiliares, y esas pasadas dejan el proyecto en paz mientras se ejecuta.

### Verla, detenerla, continuarla

Mientras se ejecuta una creación, reconstrucción o actualización, una línea bajo los chips de la pestaña **Memoria** muestra lo que está haciendo:

- un título y una barra;
- los pasos: una marca para lo que está hecho, un punto con «4 de 10» para lo que se está leyendo, un círculo para lo que sigue (una creación enumera lo más importante primero y el resto en una línea, «Después, en segundo plano: …»);
- lo que lee ahora y cuánto falta más o menos.

Los botones:

- **Detener** pregunta «¿Detener? Lo escrito se conserva; puedes continuar más tarde». Una vez detenida, el panel dice «Detenida en 23 de 48» y **Continuar** sigue desde ahí (para una creación o reconstrucción; una reconstrucción detenida conserva su archivo, así que **Restaurar una wiki anterior…** sigue funcionando).
- Un trabajo que falló dice por qué, y **Reintentar** continúa, leyendo de nuevo lo que el modelo auxiliar no pudo leer. Uno terminado dice lo que hizo.
- **Detalles** abre los pasos y los vuelve a cerrar.
- La línea permanece, con su botón **Descartar**, hasta que la descartas. En un teléfono los botones ocupan todo el ancho.

### Qué hace cada una

- **Actualizar la wiki ahora** hace al instante lo que de otro modo esperaría. Cuesta lo que costaría después: unas pocas llamadas al modelo auxiliar, más si había mucho en espera. Hace lo siguiente:
  - lee los documentos del proyecto que esperan su turno, sus conversaciones aún no leídas (con los mismos límites y las mismas sesiones excluidas que la pasada diaria) y sus commits nuevos;
  - actualiza los artículos que el código marcó como desactualizados (hasta diez), cada centro cuyos artículos cambiaron y las combinaciones en cola (hasta cinco);
  - revisa de nuevo las áreas (consulta [Áreas y centros](#areas-and-hubs)).
- **Reconstruir la wiki…** escribe de nuevo toda la wiki. Un diálogo indica qué leerá y cuánto cuesta antes de que ocurra nada. Pulsa **Reconstruir** para empezar. Una wiki nueva se crea, no se reconstruye. **Actualizaciones de la wiki…** la muestra como una sola fila **Reconstruir** con su progreso.
  - **El diálogo** indica:
    - cuántas fuentes hay y cuáles son los archivos del proyecto, sus commits, sus documentos y las conversaciones que la wiki nunca leyó y sus notas;
    - cuánto tarda más o menos;
    - cuántas llamadas al modelo auxiliar se harán más o menos (dos por fuente, luego las áreas y una por cada centro) y cuánto texto;
    - el precio cuando tu modelo auxiliar tiene uno en la app (con **Automático**, usa el uso de tu cuenta de Claude).
  - **Antes de empezar**, se archiva la wiki actual (sus artículos, índice, registro y áreas). Se conservan los tres últimos archivos y siempre la wiki tal como estaba antes de su primera reconstrucción. Las fuentes, los planes y las notas de memoria nunca se tocan.
  - **Qué lee**, unas pocas a la vez, en este orden: los archivos del proyecto, hechos de nuevo; las fuentes que conserva en `raw/`, las más antiguas primero; los documentos y las conversaciones que la wiki nunca leyó; y las notas de memoria del proyecto, hechas de nuevo. Después se organizan las áreas y se escriben los centros.
    - Las fuentes de `raw/` son el texto de sus documentos, sus conversaciones y las notas movidas desde la memoria.
    - Los mensajes de commit son la excepción: los lee de nuevo desde el repositorio, todos, como hace una creación.
  - **Para que nada se pierda**: también se lee un artículo que ninguna fuente respalda (uno que un agente escribió de la nada y se conservó), y lo mismo cada artículo de la wiki anterior que ningún artículo nuevo cubre. El modelo auxiliar conserva solo lo que importa de cada fuente y puede dejar un tema fuera.
    - Cada uno de ellos añade unas dos llamadas al modelo auxiliar, por lo que el diálogo indica también lo máximo que puede tardar.
  - **Los enlaces siguen funcionando**: cada artículo antiguo que desaparece se convierte en una redirección al artículo nuevo que contiene lo que decía (si no, al índice), así que las notas y los enlaces que lo nombran siguen llevando a alguna parte.
- **Restaurar una wiki anterior…** (disponible cuando existe un archivo) enumera las wikis archivadas con sus fechas y su número de artículos. **Restaurar** devuelve una; la wiki tal como está ahora se archiva primero, así que puedes volver a ella del mismo modo. Se rechaza mientras la wiki se reconstruye o se actualiza.

Los agentes pueden hacer lo mismo cuando se lo pides («Reconstruye la wiki de este proyecto a partir de sus fuentes»): usan los mismos pasos, y la app te pregunta antes con una tarjeta.

## La pestaña Memoria de un proyecto

Abre los detalles de un proyecto (haz clic en el nombre del proyecto en la barra lateral de sesiones) y abre su pestaña **Memoria**. Sustituye a las pestañas Conocimiento y LLM Wiki de versiones anteriores, y su recuento suma las notas, los artículos, los documentos y los hallazgos. Es una sola lista de todo lo que el proyecto recuerda, con un panel al lado que abre lo que selecciones.

![La pestaña Memoria de un proyecto en Todos: el cuadro de búsqueda con Añadir y ⋯, los chips con sus recuentos, la lista de notas y artículos de la wiki y el panel a su lado](images/wiki-memory-tab.webp)

### La parte superior

Un cuadro de búsqueda, “Buscar en notas, wiki, documentos y hallazgos” (**Buscar en la memoria** en un teléfono), recorre a la vez las notas y los hallazgos del proyecto, los artículos y las fuentes de su wiki, y sus propios documentos: por palabras, y también por significado cuando la [búsqueda por significado](/guide/memory#search-by-meaning) está activada. Nunca busca en la memoria de otro proyecto ni en el conocimiento compartido. A su lado:

- **Añadir** tiene **Una nota…**, **Archivos…** y **Una carpeta para mantener actualizada…** (la carpeta se lee donde está, y el proyecto se mantiene al día con ella; consulta [Añadir una carpeta de esta computadora](/guide/projects#add-a-folder-on-this-computer)).
- **⋯** tiene las tareas de la wiki y todo lo demás que hace la pestaña:
  - **Actualizar la wiki ahora**, **Crear la wiki a partir del historial…** (para una wiki nueva; si no, **Reconstruir la wiki…**), **Restaurar una wiki anterior…** y **Actualizaciones de la wiki…**.
  - **Pedir a un agente que**, con **Revisar la wiki**, **Añadir una fuente** y **Adoptar un plan**: cada una empieza una sesión en el proyecto con esa petición.
  - **Volver a leer los documentos**, **Abrir la carpeta de la wiki**, **Configuración de la memoria** (la pestaña **Configuración** del proyecto) y **Notas eliminadas** (las notas que quitaste tú o la app, en Configuración → Memoria).
  - Las opciones de la wiki aparecen mientras la memoria wiki está activada. Consulta [Actualizar, reconstruir o restaurar la wiki](#update-rebuild-or-restore-the-wiki).

También puedes soltar archivos o una carpeta en cualquier parte de la pestaña: se añaden a los documentos del proyecto.

### Los chips

**Todos**, **Notas**, **Wiki**, **Documentos** y **Hallazgos** indican cuántos elementos contiene cada uno, y **Más recientes primero** o **De la A a la Z** define el orden. Elige uno para acotar la lista:

- **Notas** tiene chips más pequeños para las que los tienen: **Lo dijiste tú** (lo que le dijiste a un agente o escribiste tú mismo), **Aún no se ha comprobado** (una conclusión de un agente que nadie ha confirmado), **Temas** (notas que resumen otras) y **Termina pronto**.
  - Cuando el proyecto tiene notas archivadas, un último chip, **Archivada**, las muestra (las notas de eventos, después de 14 días; consulta [Notas archivadas](/guide/memory#archived-notes)).
  - El cuadro de búsqueda filtra esa lista por palabras, y el botón **Restaurar** de una nota la recupera. Las notas archivadas no aparecen en **Todos**.
- **Wiki** tiene sus áreas, y luego **Fuentes** y **Planes**. Un área muestra primero su resumen (su centro: qué abarca y sus datos clave) y después sus artículos (consulta [Áreas y centros](#areas-and-hubs)). Una wiki que aún no tiene áreas muestra sus artículos en una sola lista.
- **Documentos** muestra las carpetas que lee el proyecto, cada una con una × que deja de leerla (después de preguntar; la carpeta en sí no se toca), y **Añadir una carpeta**.
  - En un grupo, “También se busca en:” nombra sus proyectos, en cuyos documentos el grupo también busca.
  - Cuando el proyecto tiene más documentos de los que lee su wiki, lo indica: “Su wiki lee 100 de sus 340 documentos: los fijados, los más usados y los más recientes. Los agentes buscan en todos.” (consulta [Cuando un proyecto tiene demasiados documentos](#when-a-project-has-too-many-documents)).
- **Hallazgos**, lo que el proyecto probó y qué resultó, tiene chips más pequeños por veredicto: **Respaldado**, **Refutado**, **Poco claro** y **Abrir** (consulta [Hallazgos](/guide/memory#findings-what-was-tried-and-what-came-of-it)).

En un teléfono toda la pestaña se desplaza, así que la lista ocupa la pantalla, y cada fila de chips es una sola línea que se desplaza hacia los lados: un borde con más chips más allá se difumina. Cuando vuelves de lo que abriste, la lista queda donde la dejaste.

### La lista

Todo está en una sola lista, con lo más reciente primero. El perfil del proyecto va al principio, fijado (“Perfil del proyecto · Todos los agentes de aquí lo leen primero”). Cada tipo de fila dice sus propias cosas:

- **Una nota** muestra su título breve y una línea como “Nota · lo dijiste tú · usada una vez · termina el 26 nov · hace 3 h”.
- **Un tema** dice “Tema · resume 7 notas”.
- **Un artículo de la wiki** dice “Wiki · su área · cuándo cambió”.
- **Un documento** dice “Documento · 12 fragmentos · 2,1 MB · leído ayer” (en rojo, “no se pudo leer”).
- **Un hallazgo** muestra su afirmación, su veredicto, su antigüedad y, cuando el código en que se basa ha cambiado, “el código ha cambiado desde entonces”.

### El panel

Haz clic en una fila y se abre a la derecha (en un teléfono ocupa el lugar de la lista, con **‹ Memoria** para volver):

- Una **nota** tiene **Editar**, sus datos (Escrita, Tipo, Área, Cómo se sabe, Necesaria para los agentes, Dada a los agentes, Fecha de fin con **Cambiar**, y su Historial) y **Eliminar**. Un tema también enumera las notas que resume; cada una se abre allí mismo. Consulta [Memoria](/guide/memory).
- Un **artículo de la wiki** se lee completo, con su área y cuándo cambió. Sus enlaces a otros artículos se abren en el mismo lugar, y también sus fuentes, que aparecen debajo. Un artículo que se combinó con otro abre ese otro. Aquí la wiki es de solo lectura: la escriben los agentes.
- Un **hallazgo** muestra su afirmación, lo que se aprendió, su evidencia como enlaces, quién lo registró, cuándo y a qué reemplaza, con **Cambiar** y **Olvidar** (consulta [Hallazgos](/guide/memory#findings-what-was-tried-and-what-came-of-it)).
- Un **documento** indica de dónde viene, su formato y tamaño, sus fragmentos y cuándo se leyó. **Abrir** abre el archivo. **Quitar** (solo para los archivos que añadiste tú) pregunta primero y después elimina la copia que Hydor conservó.
  - Mientras la memoria wiki está activada, el interruptor **Leer en la memoria wiki** fija el documento: la wiki siempre lo lee, incluso por encima del límite del proyecto (consulta [Cuando un proyecto tiene demasiados documentos](#when-a-project-has-too-many-documents)).

![Un artículo de la wiki abierto en el panel: su texto con enlaces a otros artículos y sus fuentes enumeradas debajo](images/wiki-memory-article.webp)

Con nada abierto, el panel indica qué reciben los agentes: “Los agentes de <proyecto> empiezan con su perfil y sus notas, y leen sus 12 artículos de la wiki y sus 40 documentos cuando una tarea lo necesita”, con una línea cada una sobre las notas, la wiki y los documentos.

### Líneas bajo los chips

Cuando hay algo que decir, aparece una línea con:

- un trabajo de la wiki (una creación, una reconstrucción o una actualización) con su progreso, el tiempo restante, **Detener**, **Continuar** o **Reintentar**, y **Detalles**;
- la oferta de crear la wiki a partir del historial, con **Crear desde el historial…**;
- “La wiki no pudo aprender de 2 fuentes últimamente: …” con **Ver**, que abre **Actualizaciones de la wiki…** (una fuente que un intento posterior leyó bien ya no cuenta);
- una nota mientras la búsqueda por significado se está preparando.

### Actualizaciones de la wiki

**Actualizaciones de la wiki…** enumera lo que hicieron últimamente los documentos nuevos y modificados, las conversaciones del proyecto, sus commits y su código, con lo más reciente primero y hasta 20 filas. Cada fila indica de dónde viene:

- el documento;
- **Sesión:** y el título de la sesión (haz clic en él para abrirla);
- **Commits:** y el intervalo leído;
- **Cambios de código**, para los artículos actualizados después de que cambiaran los archivos del proyecto (consulta [Artículos vinculados al código](#articles-tied-to-the-code));
- **Resumen:** y el nombre de una carpeta, para un resumen de documentos que la wiki no lee;
- **Áreas:** y lo que cambió cuando se reorganizaron las áreas (“Se dividió Crawling en Fetching e Index; se movieron 6 artículos”), con los artículos que movió;
- **Combinada:** y qué artículo pasó a qué otro;
- **Reconstruir:** y hasta dónde ha llegado una reconstrucción, y luego lo que creó.

Después, cada fila indica hace cuánto tiempo, los artículos que añadió o cambió, cuántas notas añadió, o “Nada que añadir”, o por qué no hizo nada o qué salió mal. Haz clic en un artículo para leerlo.

### Cuando está vacía

- Un proyecto que aún no recuerda nada dice “Todavía no se ha recordado nada”, con **Añadir una nota** y **Añadir archivos**.
- El chip **Wiki** de un proyecto con la memoria wiki desactivada dice “La memoria wiki está desactivada para este proyecto.” con **Activarla**. Con ella activada y nada guardado todavía, dice “Aún no hay nada aquí. Los agentes añaden a la wiki mientras trabajan, y los documentos nuevos la actualizan.”
- El chip **Documentos** sin documentos es una zona para soltar archivos, con **Añadir una carpeta para mantener actualizada**.
- El chip **Hallazgos** sin ninguno explica qué son los hallazgos y que los agentes los registran mientras trabajan.

### Enlaces y la pestaña Resumen

Un enlace a `/projects/<id>/memory?part=notes`, `?part=wiki`, `?part=documents` o `?part=findings` abre la pestaña con ese chip seleccionado; sin `part`, con **Todos**.

Que las sesiones del proyecto busquen también en el conocimiento compartido es un interruptor de su pestaña **Configuración**, **Buscar también en el conocimiento compartido**, justo antes de **Se puede buscar desde otros proyectos** (consulta [Dar a un proyecto documentos propios](/guide/projects#give-a-project-documents-of-its-own)). El índice de búsqueda de la propia wiki, una base de conocimiento llamada “Project wiki”, no aparece entre los documentos.

La tarjeta **Memoria** de la pestaña Resumen lo resume (“12 notas · 8 artículos · 5 documentos”).

## Qué pueden hacer los agentes con ella

En un proyecto, un agente recibe algunas herramientas para la wiki del proyecto, y ninguna para la de otro:

- Puede ver dónde está la wiki y si hay algo en ella, y leer un artículo o una fuente. Se le avisa qué artículos tienen relación con lo que le pides sin que tenga que preguntar (consulta [Cómo encaja junto a las notas y los documentos](#how-it-sits-beside-notes-and-documents)).
- Puede guardar un texto o un documento como fuente (un archivo de documento de hasta 20 MiB, conservado tal cual, con su texto al lado; el texto puede estar incompleto) y escribir artículos, `index.md` y `log.md`.
  - Para cambiar un archivo debe haberlo leído antes, de modo que dos redactores no puedan sobrescribirse entre sí.
  - No puede escribir una fuente después de guardarla.
- Puede comprobar los artículos: que las fuentes que enumeran y los enlaces entre ellos existan.
- Puede nombrar “la wiki compartida” para trabajar en esa en su lugar, cuando está activada.
- Encuentra lo que hay en una wiki con su búsqueda de documentos habitual, de modo que una respuesta pueda citar el artículo, y con la búsqueda de la wiki, que es más flexible (ver más abajo).
- Puede leer solo una sección de un artículo (por su encabezado) o un rango de líneas, en lugar del archivo completo, con las líneas numeradas. Una página que se fusionó en otra (una redirección) se sigue hasta donde fue a parar.
- Puede leer la wiki de otro proyecto, solo para leer, por el nombre de ese proyecto: sus artículos, fuentes y dónde está.
  - Un proyecto que se reserva para sí (su interruptor **Se puede buscar desde otros proyectos** está desactivado) o que tiene la memoria wiki desactivada se niega.
  - Escribir queda en manos de los agentes de cada proyecto: ninguna herramienta escribe en la wiki de otro proyecto, y las herramientas de planes solo funcionan en el proyecto en el que están.
  - La búsqueda en todos tus proyectos (consulta [Búsqueda más allá de un proyecto](/guide/memory#search-beyond-one-project)) nombra estos artículos, cada uno con el proyecto en el que está.

### Buscar en la wiki

Un agente tiene una búsqueda hecha solo para la wiki, `wiki_search`, y cada resultado indica exactamente dónde está: el artículo, la sección y sus líneas, y cómo abrirlo con la herramienta de la wiki. Puede buscar de cuatro maneras:

| Forma | Qué encuentra |
| --- | --- |
| **Palabras y significado** | Ambos a la vez: es la opción predeterminada, la forma en que funciona la búsqueda de documentos. |
| **Palabras** | Solo palabras. |
| **Texto exacto** | El texto tal como está escrito (sin distinguir mayúsculas de minúsculas, salvo que se pida lo contrario), con las líneas alrededor de cada coincidencia, como `grep`. |
| **Patrón** | Una expresión regular, una línea cada vez. Un patrón que no es válido se rechaza indicando el motivo. |

También puede acotar lo que mira:

- Puede buscar áreas, artículos completos o secciones sueltas.
- Puede limitarse a un área (por su nombre, su id o un nombre antiguo, incluidas las subáreas) o a una carpeta o un patrón de nombre como `wiki/crawl-*`.
- Puede buscar en los artículos (lo predeterminado), en las fuentes guardadas en `raw/` o en los planes y las pruebas de `output/`.
- Con **proyecto** busca en la wiki de otro proyecto o en todas, solo en las que están abiertas a otros proyectos, según lo permite la búsqueda en todos tus proyectos.

Una respuesta contiene como máximo 10.000 caracteres y 50 resultados. Nunca busca en carpetas ocultas, en artículos retirados ni en una página que solo remite a otra. Es solo de lectura, así que no necesita tu aprobación, y como las demás herramientas de la wiki no está disponible en una sesión confidencial ni en un chat con la memoria wiki desactivada.

### Planes

Pide a un agente que adopte un plan (uno que tú le des, o un documento que ya esté en la wiki) y te muestra el texto exacto, dónde se guardará (`output/projects/<name>/plan.md` en la wiki del proyecto), su registro de ejecución (qué está implementado, desplegado y aceptado, cada cosa con su propio estado, con pruebas o con lo que lo bloquea) y los planes que ya hay, y espera tu aprobación.

```mermaid
flowchart TD
  A[Le pides a un agente que adopte un plan] --> B[Muestra el texto, dónde se guarda, el registro y los planes que hay]
  B --> C{¿Das tu aprobación?}
  C -- No --> D[No se escribe nada]
  C -- Sí --> E[Se escribe plan.md en output/projects]
  E --> F[Se hace el trabajo, nada empieza solo]
  F --> G[Lo hecho, desplegado o aceptado se registra en output/evidence]
  E --> H[Un cambio muestra el texto antiguo, el nuevo y el motivo]
  H --> I{¿Das tu aprobación?}
  I -- Sí --> J[El texto antiguo se conserva como instantánea y se escribe el nuevo]
  I -- No --> K[El plan se queda como está]
```

- **Cambiar un plan.** Para cambiar un plan muestra el texto antiguo y el nuevo y el motivo, y vuelve a esperar. Primero se conserva el texto antiguo como un archivo de instantánea normal con su suma de verificación (esto funciona también en unidades de red), de modo que se conserva cada revisión anterior, y también la identidad del plan y los números de sus elementos de trabajo.
- **Aprobar no es empezar.** Aprobar un plan o un cambio en uno nunca inicia su ejecución.
- **Quién puede escribir dónde.** Ninguna otra herramienta puede escribir en `output/projects/`, sea cual sea el nombre de un archivo: los planes solo cambian de esta manera. Lo hecho, desplegado o aceptado se registra en `output/evidence/<plan>/` con la escritura normal de la wiki, y nada de lo que hay allí es nunca un plan.
- **Dónde lo ves.** Un plan se muestra en solo lectura en la pestaña Memoria, en **Planes**, dentro del chip **Wiki**.

### Lo que no puede hacer

- Escribir en la wiki de otro proyecto.
- Leer o escribir archivos y carpetas ocultos, carpetas de Git y de archivo, artículos retirados o archivados, ni un enlace que salga de la wiki.
- Guardar texto que contenga contraseñas o claves.
- Usar la memoria wiki en absoluto en una sesión confidencial.

Pide al agente que compruebe la wiki y te dará una lista básica de problemas; no modifica los archivos para ello.

## Puntos de control

Con la memoria wiki y la memoria activadas, el agente Custom de Hydor puede guardar un punto de control de una sesión cuando compacta su propio contexto, para continuar desde ahí después. Hay un punto de control por sesión, que se sobrescribe cada vez, en la carpeta de la wiki compartida. Contiene un resumen censurado o solo el evento: nunca una transcripción completa.

Cómo se crea un punto de control:

- **Claude Code y Codex.** Hydor intenta crear un punto de control cuando inicias la compactación desde Hydor y, cuando su hook nativo está registrado, antes de la compactación automática. Hooks existentes u ocultos, plugins, políticas o la imposibilidad de detectar hooks pueden impedir el registro.
- **El resumen.** Justo antes de una compactación automática, los últimos mensajes de la sesión van al modelo auxiliar para escribir el resumen, lo que puede tardar hasta unos 14 segundos. La compactación espera a que termine y continúa sin punto de control si tarda más. Un punto de control puede contener solo metadatos cuando no hay un resumen disponible.
- **Hooks de Codex.** Hydor solo confía en su propio hook (un comando exacto que creó él mismo, entregado únicamente a esa sesión). Un hook tuyo nunca se considera de confianza de esta manera, y Hydor lo busca una vez por cada versión de Codex en lugar de en cada inicio.
- **Fallos.** Consulta los detalles de la sesión para ver su último resultado. Un punto de control fallido no detiene la compactación.
- **Desactivar la memoria.** Desactivar la memoria para una sesión, o toda ella, impide los puntos de control y su uso; los existentes se conservan.

Hydor usa el punto de control para continuar una sesión:

- Cuando reanudas una sesión de Claude Code o Codex después de que su contexto se haya condensado, el primer mensaje que recibe lleva el punto de control: dónde leerlo y su resumen, de hasta 3.000 caracteres, una sola vez.
- Custom, después de condensar su propia conversación, recibe el punto de control con la memoria leída de nuevo para tu último mensaje. Su parte se calcula según su modelo: como máximo el 8 % del contexto del modelo, y nunca más de 16.000 caracteres, con indicación de dónde leer el resto (consulta [Con qué empieza un agente](/guide/memory#what-an-agent-starts-with)).

## Mover la carpeta de la wiki

Cuando la **Carpeta de la wiki** actual tiene archivos, cambiarla abre una revisión. Puedes dejarlos donde están o moverlos.

- Si la carpeta nueva también tiene archivos, puedes combinar las dos carpetas o reemplazar el destino y, para los archivos que están en ambas, conservar el del origen, el del destino o el más antiguo según la fecha de modificación.
- Hydor guarda una copia completa de cada carpeta original como copia de seguridad oculta a su lado y muestra dónde. La carpeta antigua se conserva, no se elimina.
- Pausa mientras tanto otros programas que escriban en cualquiera de las dos carpetas, y actualiza cualquier otra herramienta configurada con la ruta antigua.
- Mover la carpeta de la wiki compartida mueve las wikis de proyecto que se guardan en ella. Cambiar la carpeta dentro de cada proyecto no mueve los archivos de ningún proyecto.

## Pregunta a un agente

- "¿Está activada la memoria wiki en este proyecto? Desactívala solo para el proyecto Impuestos 2026."
- "Activa la memoria wiki en todos los proyectos excepto mi tesis."
- "Guarda la wiki de cada proyecto en su propia carpeta, en `.wiki`, y déjala fuera de Git."
- "Adopta este plan en la wiki del proyecto."
- "Mueve la carpeta de la wiki a ~/Notes/wiki."
- "Deja de leer mis documentos nuevos en la memoria."
- "¿Por qué la wiki de este proyecto no lee mis documentos? ¿Cuántos tiene?"
- "Haz que la wiki lea hasta 300 documentos en el proyecto Artículos y mantén los 100 para los demás."
- "¿Por qué la wiki de este proyecto sigue vacía?"
- "¿Qué añadieron mis últimos documentos a la wiki de este proyecto?"
- "¿De qué conversaciones aprendió la wiki de este proyecto esta semana?"
- "Añade este artículo a la wiki del proyecto y luego escribe en un artículo lo que dice sobre la recuperación de información."
- "Comprueba si la wiki de este proyecto tiene enlaces rotos o fuentes que faltan."
- "Busca en la wiki el texto exacto `NATIVE_INDEX_DEDUP` y muéstrame las líneas que lo rodean."
- "¿Qué secciones de la wiki hablan de la protección de memoria del rastreo? Léeme la primera."
- "Encuentra todos los artículos del área de Evaluación que mencionen fuga de datos."
- "Busca en las fuentes dónde mencionamos por primera vez el presupuesto de 260 GiB."
- "Busca en las wikis de todos mis proyectos cómo se hacen los despliegues."
- "Fija el artículo de Métodos para que la wiki lo lea siempre."
- "Busca en las notas, la wiki y los documentos de este proyecto lo que decidimos sobre el almacenamiento en caché."
- "¿Por qué la wiki lee 100 de mis 240 documentos? ¿Cuáles lee?"
- "¿Qué artículos de la wiki de este proyecto están marcados como desactualizados, y por qué?"
- "¿Qué aprendió la wiki de los commits de este proyecto esta semana?"
- "Muéstrame qué cambió en el artículo de arquitectura cuando se revisó y qué reemplazó."
- "Reorganiza ahora la wiki de este proyecto."
- "¿Qué áreas tiene la wiki de este proyecto y qué queda todavía en Otros?"
- "Léeme el hub del área de Rastreo."
- "¿Qué artículos se fusionaron esta semana en la wiki de este proyecto y adónde fueron?"
- "Actualiza ahora la wiki de este proyecto."
- "¿Cuánto costaría reconstruir la wiki de este proyecto a partir de sus fuentes?"
- "Reconstruye la wiki a partir de sus fuentes y luego dime qué cambió."
- "Crea la wiki de este proyecto a partir de su historial."
- "Detén el trabajo de la wiki que se está ejecutando y continúalo mañana."
- "Devuelve la wiki a como estaba antes de la reconstrucción."
