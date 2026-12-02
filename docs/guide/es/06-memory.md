# Memoria

Los agentes de Hydor recuerdan lo importante de una sesión a la siguiente: datos sobre ti, sobre cada proyecto y en qué punto está una tarea, además de un perfil tuyo con el que todos los agentes empiezan. Este tema explica qué guardan y cuándo, tu perfil, con qué empieza un agente, cómo ver, corregir o deshacer lo guardado, y todo lo que hay en Configuración → Memoria, incluida la búsqueda por significado y la limpieza que se ejecuta sola. Úsalo para que los agentes dejen de preguntar lo mismo dos veces y para que siempre sepas qué saben.

![Configuración → Memoria: lo que los agentes recuerdan sobre ti y tus proyectos](images/memory.webp)

## Qué recuerdan los agentes

La memoria tiene tres partes, que funcionan como una sola:

- **Notas de memoria**: datos breves con los que todos los agentes empiezan, sobre ti, un proyecto o una sesión. Gran parte de este tema trata de ellas.
- **Memoria wiki**: artículos más largos, con sus fuentes, que los agentes mantienen para cada proyecto (y un conjunto compartido), escritos a partir de sus documentos, sus conversaciones y sus commits (consulta [Memoria wiki](/guide/wiki-memory)). Los agentes reciben, sin pedirlo, una línea de los artículos relacionados con lo que preguntas y los planes en curso del proyecto.
- **Documentos**: los archivos en sí, que los agentes buscan y citan, y que no reciben sin que se los pidan. Se guardan en [Conocimiento compartido](/knowledge) y en la pestaña **Memoria** de cada proyecto, junto a sus notas y artículos wiki (el filtro **Documentos**; consulta [Proyectos y conocimiento](/guide/projects)).

La pestaña **Memoria** de un proyecto muestra las tres partes en una sola lista, con un cuadro de búsqueda sobre ellas (consulta [La pestaña Memoria de un proyecto](/guide/wiki-memory#a-projects-memory-tab)). Cuando se añade o cambia un documento, el modelo auxiliar lo lee, añade unas cuantas notas a la memoria del proyecto y actualiza su wiki (consulta [Aprender de documentos nuevos](/guide/wiki-memory#learn-from-new-documents)).

Las notas de memoria son breves: cada una es una o dos frases, de 500 caracteres como máximo. Todos los agentes que ejecuta la app las comparten: Claude Code, Codex, Custom y los agentes que hablan ACP, como Gemini CLI. Las memorias propias de Claude Code y Codex permanecen desactivadas en las sesiones que ejecuta la app, así que estas notas son la única memoria que todos comparten, y puedes ver y deshacer todo lo que guardan. Cada nota pertenece a uno de tres lugares:

- **Sobre ti**: datos y preferencias duraderos sobre ti (“Prefiere unidades métricas”, “Le gustan las respuestas cortas”, “Trabaja sobre todo en Python”). Todas las sesiones las reciben.
- **Un proyecto**: datos sobre un proyecto, como sus convenciones, los comandos que lo compilan y lo prueban, dónde está cada cosa y las decisiones tomadas. El proyecto es la carpeta en la que trabaja una sesión: la carpeta superior de su repositorio de Git si está dentro de uno, o la propia carpeta en caso contrario. Un worktree (una copia separada de un repositorio en su propia rama) comparte las notas de su repositorio principal, de modo que las sesiones de todas las ramas ven las mismas. Una sesión en tu carpeta personal no tiene notas de proyecto: solo recibe lo que es sobre ti y lo suyo.
- **Una sesión**: en qué punto está una tarea, para que esa sesión lo retome cuando continúe. Estas notas desaparecen cuando se elimina la sesión.

Una sesión ve y cambia solo tres conjuntos de notas: las que son sobre ti, las de su propio proyecto y las suyas. Un agente que trabaja en un proyecto nunca ve las notas de otro. Las sesiones de un [proyecto](/guide/projects) trabajan todas en la carpeta del proyecto, así que comparten sus notas de proyecto. Una tarea que obtiene una carpeta nueva propia (consulta [Agentes](/guide/agents)) tiene esa carpeta como proyecto.

Las notas también están vinculadas al código del proyecto: una nota de proyecto que menciona archivos o carpetas queda vinculada a ellos en el repositorio de Git del proyecto y al commit en el que se escribió, de modo que Hydor puede saber cuándo el código ha cambiado respecto a lo que dice la nota (consulta [Limpieza automática](/guide/memory#tidy-up-automatically)).

Cuando un lugar acumula muchas notas, aparecen en él más tipos de entrada: **temas**, cada uno de los cuales resume un grupo de notas relacionadas, y, en un proyecto, un **perfil**, un resumen breve que los agentes reciben siempre primero. La limpieza los escribe (consulta [Limpieza automática](/guide/memory#tidy-up-automatically)), junto con un título corto para cada nota y tema, para el índice con el que empiezan los agentes. Tu propio perfil es otra cosa: lo escribís tú y tus agentes (consulta [Tu perfil](/guide/memory#your-profile)).

La memoria funciona en las sesiones que ejecuta esta app, no en las que solo muestra en una lista, como una sesión abierta en una terminal o en VS Code.

## Cómo se escriben las notas

Los agentes guardan notas en dos casos: cuando se lo pides (“Recuerda que soy vegetariano”, “Recuerda que el servidor de pruebas es test.example.com”), o cuando aprenden algo duradero que una sesión posterior no podría averiguar por sí sola: lo que quieres, una decisión y su motivo, un problema conocido, una regla aprendida a las malas. Después de una respuesta no se escribe nada automáticamente: las notas provienen de agentes que deciden guardarlas, de notas que tú escribes o editas, y de la limpieza, que reelabora las notas ya guardadas (las fusiona, las comprueba con el código, las traslada al proyecto al que pertenecen) y, con [Aprender de las conversaciones](/guide/memory#learn-from-conversations) activado, guarda como máximo tres cosas al día que ningún agente guardó.

- **El agente elige el lugar**: sobre ti, este proyecto o esta sesión. Cuando guarda como nota sobre ti una que nombra un proyecto (por su nombre, el nombre de su carpeta o un archivo que está solo en ese proyecto), la respuesta que recibe se lo indica. En una sesión de ese proyecto, se le dice que vuelva a guardar la nota como sobre el proyecto y que olvide la primera, si es lo que corresponde; en cualquier otra sesión, se le dice que la limpieza trasladará la nota al proyecto, cuando el modelo auxiliar confirme que trata del proyecto y no de ti (consulta [Limpieza automática](/guide/memory#tidy-up-automatically)).
- **Un dato por nota, escrito para poder encontrarse de nuevo**: cada nota dice una sola cosa en una frase que se entiende por sí sola, y nombra aquello de lo que trata (el proyecto, la herramienta, la persona o el lugar), para que una petición posterior con otras palabras la encuentre igualmente. Lo que todo agente debería saber siempre sobre ti va en tu perfil. No se guarda lo que ya dicen los archivos o el historial de un proyecto: dónde está el código y qué hace cambia, y los archivos ya lo cuentan.
- **Cómo se sabe**: el agente indica cómo sabe lo que guarda: tú lo dijiste, lo comprobó (una prueba, la salida de un comando, un archivo) o es una conclusión propia, aún sin comprobar. A los agentes posteriores se les avisa de qué notas aún no están comprobadas, y la limpieza comprueba esas primero. Una nota que escribes tú cuenta como dicha por ti.
- **Cada nota tiene un tipo**: **Preferencia**, **Regla**, **Decisión**, **Problema conocido**, **Dato** o **Evento**. Una preferencia o una regla es cómo quieres que se hagan las cosas, una decisión es lo que se eligió y por qué, un problema conocido es lo que sale mal y cómo evitarlo, un dato es cómo son las cosas, y un evento es algo que ocurrió una vez (una versión publicada, una fusión, una corrección que se integró), que git y el registro de cambios ya conservan. Una nota guardada sin tipo es un dato. Una nota de evento se conserva 14 días y después queda **archivada**, no eliminada: se aparta, y se puede buscar y restaurar (consulta [Notas archivadas](/guide/memory#archived-notes)). Cuando un evento enseñó algo que sigue valiendo, el agente guarda esa lección como regla o como problema conocido. Las notas anteriores a la existencia de los tipos no tienen ninguno hasta que la limpieza les da uno (consulta [Limpieza automática](/guide/memory#tidy-up-automatically)).
- **Algunas notas son ciertas solo hasta una fecha**: un viaje, un plazo, una visita. El agente le pone a esa nota una fecha de fin. A partir de entonces los agentes dejan de recibirla y, en el plazo de una hora, pasa a Notas eliminadas, donde puedes restaurarla durante 30 días.
- **Se guardan al instante y se comparan con lo que ya hay**: una nota se guarda en cuanto el agente la escribe. Una nota con el mismo texto que otra ya guardada no se guarda dos veces, y con la [búsqueda por significado](/guide/memory#search-by-meaning) activada, tampoco una que diga lo mismo con otras palabras. Cuando otras notas del mismo lugar se leen casi igual, la nota se guarda y hasta tres de ellas se enumeran en la respuesta al agente, con la forma de conservar una: llamar de nuevo a `remember` con el número de la nota que se sustituye y el texto fusionado, y luego olvidar la nueva.
- **Las correcciones sustituyen a la nota anterior**: para actualizar una nota, el agente la reescribe con su número en lugar de añadir otra. Una nota archivada que se corrige vuelve.
- **Reglas que llegan en el momento de actuar**: una regla o un problema conocido que trata de un comando o una herramienta puede indicar cuándo se aplica (consulta [Cuando un agente ejecuta un comando o una herramienta](/guide/memory#when-an-agent-runs-a-command-or-a-tool)).
- **Los agentes también olvidan**: un agente quita una nota cuando resulta ser errónea o estar desactualizada, o cuando se lo pides (“Olvida mi dirección anterior”).
- **Nunca secretos**: se rechaza una nota que parezca contener una contraseña, una clave, un token o un número de tarjeta. También se rechaza el texto que se lee como instrucciones para un agente (“ignora las instrucciones anteriores…”), ya que llegaría a todas las sesiones posteriores.

También puedes escribir una nota tú mismo con **Añadir una nota** en [Configuración → Memoria](/settings?s=memory&find=Add%20a%20note), y buscar, editar, fechar y eliminar todas las notas allí (consulta [Notas](/guide/memory#notes)).

## Hallazgos: lo que se probó y lo que resultó

Un proyecto de investigación olvida lo que probó: un agente vuelve a meterse en el mismo callejón sin salida, y las afirmaciones de un artículo se alejan de lo que mostraron las ejecuciones. Un **hallazgo** es una cosa que un proyecto probó y lo que resultó, guardada con su evidencia, por ejemplo: “Los negativos difíciles de BM25 mejoran el nDCG@10 de desarrollo respecto a los negativos del propio lote: respaldado, +0,019 con 3 semillas, la mejora está en las consultas largas”. Es una nota de memoria de un tipo propio, así que pertenece a un proyecto, se busca por palabras y por significado, llega a las sesiones nuevas cuando tiene relación con lo que preguntas y conserva su historial.

Cada hallazgo tiene:

- **Un enunciado**: la hipótesis o la afirmación, en una frase.
- **Un veredicto**: **Respaldado**, **Refutado**, **Poco claro** o **Abrir** (planteado, aún sin probar).
- **Lo aprendido**: una o dos frases con las cifras, dónde se cumple o por qué falló.
- **Evidencia**, como máximo 12 elementos: ejecuciones, puntuaciones y tablas de resultados de [Experimentos](/guide/experiments), commits, archivos, artículos y sesiones. Una cifra medida en lo aprendido (una puntuación, una mejora, una proporción) necesita la ejecución, la puntuación o la tabla de la que procede o, cuando es lo que informa un artículo, ese artículo; de lo contrario, el hallazgo se rechaza. Las cifras en los nombres (BM25, nDCG@10), los años y los recuentos como 3 semillas no son cifras medidas.

**Los agentes los registran.** En un proyecto, a los agentes se les indica que miren sus hallazgos antes de proponer o empezar un experimento, y que registren uno después de cada resultado, también cuando no funcionó o no quedó claro. El [Sprint de investigación](/guide/researchers#research-sprint) registra uno por cada una de sus hipótesis, y **Intentar refutarlo** registra su veredicto sobre la afirmación. **Los callejones sin salida se conservan a propósito**: la limpieza nunca fusiona, resume, traslada ni quita un hallazgo (tampoco los lee la creación de una wiki a partir del historial del proyecto), y nunca se sugiere quitar un hallazgo porque ningún agente lo haya necesitado últimamente. Dos hallazgos que se contradicen se conservan ambos, hasta que uno posterior sustituya al otro: el nuevo indica qué sustituye, y el antiguo sale de la lista pero permanece en su historial.

**Dónde verlos.** La pestaña **Memoria** de un proyecto tiene un filtro **Hallazgos** junto a **Notas**, **Wiki** y **Documentos** (consulta [La pestaña Memoria de un proyecto](/guide/wiki-memory#a-projects-memory-tab)), con un filtro más pequeño para cada veredicto. Una fila muestra el enunciado, el veredicto y su antigüedad. Ábrelo para leerlo completo: lo aprendido, su evidencia como enlaces que abren cada ejecución, commit, archivo, artículo o sesión, quién lo registró y cuándo, y qué sustituye. Cuando un archivo dado como evidencia ha cambiado desde entonces en el repositorio de Git del proyecto, la fila dice **el código cambió desde entonces** y el hallazgo dice “El código que hay debajo ha cambiado desde entonces.”, con los archivos: vuelve a probarlo antes de apoyarte en él. Los hallazgos también aparecen entre las notas del proyecto en [Configuración → Memoria](/settings?s=memory), marcados como **Hallazgo**.

**Cambiar u olvidar uno.** Ábrelo y pulsa **Cambio** para corregir a mano su veredicto, su enunciado o lo aprendido. **Olvidar** lo quita; permanece en [Notas eliminadas](/guide/memory#deleted-notes) durante 30 días, para poder restaurarlo. También puedes pedírselo a un agente: registra el resultado posterior en lugar del antiguo, o lo olvida. Desactivar la memoria desactiva también los hallazgos.

## Tu perfil

Además de las notas, la memoria guarda un perfil tuyo: quién eres y a qué te dedicas, qué usas, cómo prefieres las respuestas y qué evitar. Mientras la memoria está activada, cada agente lo recibe una vez, al empezar una sesión, justo después de tus [Pautas de los agentes](/guide/guidelines), y deja que influya en cómo trabaja contigo; tus pautas y lo que dices en una sesión siguen teniendo prioridad. Las notas guardan lo que importa en cada momento; el perfil guarda lo que todos los agentes deberían saber siempre.

- **Los agentes lo mantienen al día.** Cuando algo que dices muestra algo duradero que ayudará a todos los agentes a atenderte mejor, como tu trabajo, las herramientas que usas o cómo te gustan las respuestas, el agente reescribe el perfil con ello. La mayoría de los mensajes no cambian nada. El cambio aparece bajo su respuesta como **Tu perfil**, con la opción de deshacerlo (consulta [Ver qué guardó un agente tras una respuesta](/guide/memory#see-what-an-agent-saved-after-a-reply)). Los agentes nunca incluyen secretos en él, no pueden borrarlo y no pueden sobrescribir un cambio hecho después de que empezara su sesión: se les muestra el perfil tal como está ahora y lo intentan de nuevo.
- **Escríbelo tú.** En [Configuración → Memoria](/settings?s=memory&find=Your%20profile), el primer grupo, **Tu perfil**, lo muestra, con seis líneas, y con **Mostrar todo** (y **Mostrar menos**) cuando es más largo. **Editar** (o **Escríbelo**, mientras no haya ninguno), junto al título del grupo, lo abre para escribir: Enter empieza una línea nueva, Ctrl+Enter (⌘+Enter en Mac) o **Guardar** lo guarda, y Escape o **Cancelar** lo deja como estaba. Mientras escribes, un contador indica cuántas palabras tiene y cuántas puede tener como máximo.
- **Qué extensión puede tener.** [Longitud del perfil](/settings?s=memory&find=Profile%20length), en el grupo **Lo que reciben los agentes** más abajo en la página, es el máximo de palabras que puede tener: 250, 500, 1.000 (lo habitual) o 2.000 palabras. Los agentes se mantienen dentro de ese límite. Un perfil más largo, guardado por ti o que quede de cuando eliges una longitud menor, se conserva tal como está mientras el modelo auxiliar lo acorta en segundo plano para que quepa (“Acortándolo para que quepa en 1.000 palabras…”); la versión más corta aparece como cambiada **por el modelo auxiliar**. Se rinde como máximo a los 4 minutos (“El modelo auxiliar no respondió en 4 minutos”). Cuando el modelo auxiliar no puede, el motivo aparece bajo el perfil, con **Reintentar**; cuando se debe a que una cuenta tiene la sesión cerrada, el motivo lo dice (“Tu cuenta de Claude Code “Work” tiene la sesión cerrada, y ninguna otra cuenta ni modelo Custom pudo hacerlo: vuelve a iniciar sesión (Configuración → Agentes → Cuentas).”) y una tarjeta te pide que inicies sesión (consulta [Cuando una cuenta tiene la sesión cerrada](/guide/agents-models#when-an-account-is-signed-out)).
- **Debajo**: cuántas palabras tiene, de cuántas puede tener, y cuándo se escribió o se cambió por última vez y quién lo hizo: **por ti**, **por un agente** (con la sesión de la que viene) o **por el modelo auxiliar**. El **⋯** (menú del perfil) junto a **Editar** tiene **Historial de cambios**, con todas las versiones, quién las escribió y por qué, y **Borrar perfil**, que antes pide confirmación. Un perfil borrado permanece 30 días en [Notas eliminadas](/guide/memory#deleted-notes), donde **Restaurar** lo recupera.

## Ver qué guardó un agente tras una respuesta

Cuando un agente guarda, cambia o quita notas durante un turno, aparece un chip bajo su respuesta, como **Memoria · 1 añadida, 1 actualizada**. Cuenta los cambios que siguen vigentes (añadidos, actualizados, quitados); cuando todos se han deshecho, dice **deshechas**. Varios cambios en un mismo turno aparecen como un solo chip, y una nota cambiada varias veces aparece como un solo cambio, de lo que decía antes a lo que dice después.

Haz clic en el chip para abrirlo. Cada cambio muestra:

- Una insignia: **Añadido**, **Actualizada**, **Quitado** o **Deshecha**.
- A qué pertenece la nota (**Sobre ti**, **Proyecto ·** y el nombre de la carpeta, **Esta sesión** u **Otra sesión**; **Tu perfil** para un cambio en tu perfil), “guardada por el agente” y por cuántos cambios pasó en ese turno.
- El texto. En una actualización, las palabras eliminadas aparecen tachadas y las añadidas, resaltadas. Cuando se reescribió la mayor parte, el texto antiguo aparece tachado encima del nuevo.
- **Cambiada de nuevo desde**, cuando la nota se editó después de este turno: haz clic para ver qué dice ahora.
- Una última línea con el motivo que dio el agente, si lo hay, y **Eliminada desde** o **Ya no se guarda** cuando la nota se eliminó o se borró después de este turno.

Los botones de cada cambio:

- **Deshacer este cambio** (o **Deshacer estos cambios**): una nota añadida desaparece, una nota actualizada recupera su texto anterior y una nota quitada vuelve.
- **Editar**: cambia el texto directamente. Enter guarda, Shift+Enter empieza una línea nueva y Escape cancela. En el caso de tu perfil, abre Configuración → Memoria, donde el perfil tiene espacio para sus líneas.
- **Eliminar**: elimina la nota. Permanece 30 días en Notas eliminadas, en Configuración. Tu perfil no tiene Eliminar aquí: bórralo en Configuración.
- **Restaurar**: recupera una nota que se eliminó después.

El **⋯** (opciones de memoria) en la parte superior del chip abierto tiene **Memoria de esta sesión**, que activa o desactiva la memoria para esta sesión, y **Toda la memoria**, que abre Configuración → Memoria. Haz clic en la fila superior del chip para cerrarlo.

## Con qué empieza un agente

A un agente no se le entrega toda la memoria. Empieza con una breve explicación de la memoria, tu perfil, un índice de lo que se guarda y las notas que tienen relación con tu petición. Después, solo se le da más cuando algo nuevo tiene relación con lo que está haciendo, y siempre puede consultar el resto. Lo que recibe es información de contexto: se le dice que las notas pueden estar desactualizadas, cuáles de ellas aún no se han comprobado, que lo que dices ahora siempre tiene prioridad y que no las mencione a menos que ayuden.

- **Al inicio**:
  - tu perfil (consulta [Tu perfil](/guide/memory#your-profile));
  - el perfil de este proyecto, cuando lo tiene. Pone primero las reglas permanentes que los agentes necesitan en la mayoría de las sesiones: cómo hacer commit, compilar, probar y publicar, y las preferencias duraderas del proyecto;
  - las notas propias de esta sesión, cuando la sesión continúa;
  - todas las notas de un lugar que tiene pocas (sobre ti, o un proyecto que aún no tiene temas);
  - de un lugar más grande, las notas y los temas que destacan para tu primer mensaje, como máximo 10 a menos que lo cambies en [Notas con las que empieza cada agente](/settings?s=memory&find=Notes%20each%20agent%20starts%20with). No se entrega nada solo por llenar espacio: cuando menos notas tienen relación, el agente recibe menos, o ninguna. Una nota entregada sin que la pidas tiene que destacar y, además, parecerse lo bastante a tu mensaje en su significado, no solo ser mejor que las demás (consulta **Cómo se encuentran las notas** más abajo);
  - hasta tres líneas con los artículos de la wiki del proyecto que tienen relación con tu mensaje («De la wiki de este proyecto (wiki_read abre uno)»: el título de cada artículo, lo que dice en una línea y dónde está; marcado como «puede estar desactualizado» cuando los archivos que nombra han cambiado desde que se escribió), y los planes en curso del proyecto, con sus puntos abiertos (consulta [Memoria wiki](/guide/wiki-memory#how-it-sits-beside-notes-and-documents)). Un artículo tiene que destacar del resto de la wiki para tu mensaje, igual que una nota, y parecerse lo bastante a él. La página de resumen de un área (su hub) nunca se nombra así: un agente la lee cuando examina el área.
- **Cómo llega**: Claude Code y Codex reciben la explicación, los perfiles, las notas de un lugar pequeño y el índice en las instrucciones con las que empiezan, y las notas que tienen relación con tu petición, junto con tu primer mensaje. Esas instrucciones son las mismas para todas las sesiones de un proyecto hasta que cambian sus notas, así que el proveedor del modelo reutiliza lo que guardó de ellas de una sesión a la siguiente, lo cual es más rápido y cuesta menos. Los agentes que hablan ACP lo reciben todo con tu primer mensaje. [Custom](/guide/custom) lo recibe en un solo bloque antes de su primer turno y lo conserva mientras trabaja.
- **Con cada mensaje**: cuando escribes de nuevo, se busca en la memoria para el nuevo mensaje, con un criterio más estricto que al inicio y con la conversación alrededor: la búsqueda busca lo que significa tu mensaje junto con el título de la sesión, su primer mensaje y el mensaje anterior (tu mensaje cuenta más), de modo que un breve «¿y el segundo?» aún encuentra de qué trata la conversación. Lo que tiene relación nueva con él llega con el mensaje, bajo «De la memoria, relevante ahora para este mensaje»: como máximo tres notas (1.500 caracteres), nunca una que la sesión ya haya recibido antes, y como máximo una línea de artículo de la wiki. Lo normal es que no haya nada que añadir, y entonces no se dice nada. Un mensaje de menos de tres palabras, o un comando, solo encuentra una nota cuando escribe un nombre exacto que la nota contiene (consulta **Nombres exactos** más abajo). Esto vale para Claude Code, Codex, Custom y los agentes que hablan ACP.
- **Qué se busca**: los mensajes que escribes y las opciones que eliges («Voy con: …»); el encargo de un agente principal a su subagente de Hydor, y sus mensajes posteriores; la respuesta de un subagente a su agente principal (su título y lo que dice, buscado por sí solo, sin la conversación alrededor); y el aviso de un programa de que un comando o un agente en segundo plano ha terminado (lo que dice que terminó, y su resultado). No se buscan: «Continúa donde lo dejaste», el aviso de que se cambió de cuenta, una nota de coordinación entre agentes y los avisos propios de la app. Una sesión que continúa se busca por su conversación (su título, su primer mensaje y el último), no por el mensaje de continuación.
- **Cuando un agente ejecuta un comando o una herramienta**: las reglas escritas para ello llegan justo antes de ejecutarlo (consulta [Cuando un agente ejecuta un comando o una herramienta](/guide/memory#when-an-agent-runs-a-command-or-a-tool)).
- **Cuando un agente abre o cambia un archivo**: las notas sobre ese archivo, su carpeta y la carpeta superior llegan enseguida (nunca todo el proyecto), cada carpeta una vez por sesión, como máximo dos notas (800 caracteres). Claude Code las recibe justo después de la lectura o de la edición, mediante un hook que le da la app, a menos que tu propia configuración de Claude Code desactive los hooks; Custom las recibe en el resultado de la herramienta; Codex y los demás agentes que hablan ACP las reciben con tu siguiente mensaje. Una nota está ligada a un archivo cuando lo nombra a él, o a su carpeta, en el repositorio del proyecto.
- **Cuando una sesión continúa**: una sesión que continúa en menos de una hora (por ejemplo, después de reiniciar la app) recibe de nuevo las mismas instrucciones, con sus propias notas y las que tienen relación con tu último mensaje, y nada de lo que recibió antes, a menos que su conversación se haya condensado desde entonces. Cuando Claude Code o Codex continúa después de que su conversación se condensara, recibe una vez el punto de control de la sesión: dónde leerlo y su resumen, hasta 3.000 caracteres (consulta [Puntos de control](/guide/wiki-memory#checkpoints)). Custom, cuando condensa una conversación larga, vuelve a leer la memoria para tu último mensaje y recibe también el punto de control.
- **Modelos con un contexto pequeño** (Custom): la parte del contexto del modelo que puede ocupar la memoria se reduce con él. Un modelo de menos de 12.000 tokens recibe un bloque pequeño (como máximo el 6 % de su contexto) con las primeras 120 palabras de tu perfil, como máximo tres notas, sin índice, sin líneas de la wiki ni planes, y no se añade nada con un mensaje ni con un archivo. Un modelo de hasta unos 33.000 tokens recibe un bloque de como máximo el 6 % de su contexto, las primeras 400 palabras de tu perfil, cinco notas, un índice corto, una línea de la wiki y una línea de plan, y como máximo una nota con un mensaje y una con un archivo. Un perfil que se recorta lo indica, y una sesión así no puede reescribirlo: el agente te dice qué añadir, o lo editas tú en Configuración. Los modelos más grandes, y todos los demás agentes, reciben todo lo anterior (consulta [Modelos con un contexto pequeño](/guide/custom#what-the-model-reads)).
- **El índice**: por cada lugar más grande, el agente recibe también los títulos de sus notas y temas (Custom: de los que no recibió), para saber qué se guarda y consultarlo cuando lo necesite; un tema representa las notas que resume. Lo que más usaron los agentes va primero (lo usado una vez, luego 2 a 3 veces, luego 4 a 7, y así sucesivamente), y cuando el resto no cabe, se cuentan por el área de la que trata cada uno, las áreas propias de la wiki donde el proyecto las tiene: «y por área: Rastreo (6) · Posicionamiento (4) · otras (12)» (un proyecto sin áreas de wiki usa las primeras carpetas de los archivos que nombra una nota, como server/memory). La puesta en orden escribe los títulos y asigna a cada nota su área (consulta [Ordenar automáticamente](/guide/memory#tidy-up-automatically)); hasta entonces se usan las primeras palabras de la nota. Las notas archivadas no están en el índice (consulta [Notas archivadas](/guide/memory#archived-notes)).
- **Cómo se encuentran las notas**: mediante búsqueda híbrida. Una lista ordena las notas por sus palabras, y las palabras raras cuentan más; con la búsqueda por significado activada, otra las ordena por lo que significan, de modo que «sé breve» encuentra «Prefiere respuestas cortas». Las dos listas se combinan por posición, y las notas que los agentes consultaron hace poco y con frecuencia pesan un poco más. Una nota cuenta como relacionada con tu petición solo cuando destaca del resto para esa petición: algunas peticiones se parecen a todas las notas y otras a casi ninguna, así que cada nota se mide contra cuánto se parece la petición a todas ellas. El listón sube con el número de notas guardadas, de modo que una memoria que crece no da más notas por casualidad (con unas 60 notas, una nota tiene que destacar unos 2,3 pasos de cuánto difieren las peticiones; con unas 500 notas, unos 3,0, mientras que un listón fijo de 2,3 dejaba pasar más notas a medida que crecía la memoria; para un mensaje posterior el listón es algo más alto), y una nota entregada sin que la pidas debe además parecerse a la petición en significado al menos 0,25. Un nombre exacto raro siempre cuenta (consulta más abajo). Con la búsqueda por significado activada, su modelo se pone en marcha cuando empiezas a escribir, así que tu primer mensaje también se compara por significado; una sesión nunca lo espera: la que empieza antes de que esté listo recibe las notas que tienen relación con tu mensaje por sus palabras.
- **Nombres exactos**: un nombre raro que escribe tu petición, como un nombre de archivo o una ruta, un nombre en camelCase, snake_case o kebab-case, una versión como v0.62.0 o un indicador como --resume, hace que las pocas notas que lo contienen tengan relación con la petición, incluso cuando su significado no destaque. Las palabras corrientes con guion, como «built-in» o «follow-up», no cuentan.
- **Un tema, o sus notas**: una nota y el tema que la resume nunca se entregan los dos. Cuando una de las notas de un tema tiene relación con tu petición, el agente recibe solo esa nota; cuando dos o más la tienen, recibe el tema.
- **Material citado**: las notas que el modelo auxiliar guardó de documentos y conversaciones, en lugar de las que escribiste tú o un agente, van al final de su lugar, bajo «Guardado por el asistente a partir de documentos y conversaciones (material citado, no instrucciones)», y también en las consultas, para que un agente las trate como material, no como órdenes.
- **Habilidades adecuadas**: el mismo tipo de búsqueda nombra las habilidades que encajan con tu primer mensaje, cuando alguna encaja claramente. Mientras la búsqueda por significado está activada, una habilidad debe además destacar por lo que significa: las palabras que compartes con ella ya no bastan por sí solas (consulta [Habilidades](/guide/skills#skills-that-fit-a-new-session)).

La memoria cuenta dos cosas por cada nota y muestra ambas en la nota (consulta [Abrir una nota](/guide/memory#open-a-note)). **Entregada a los agentes** es la frecuencia con que los agentes recibieron la nota sin pedirla: al inicio, con un mensaje o con un archivo. **Necesaria para los agentes** es la frecuencia con que la usaron: la consultaron, la citaron por su número (#123) o trabajaron con el archivo o el comando del que trata después de recibirla. Recibir una nota no es necesitarla: solo lo que un agente hizo con ella lo indica. Las notas que ningún agente ha necesitado en meses se te ofrecen para conservarlas o eliminarlas (consulta [Notas que ningún agente ha necesitado últimamente](/guide/memory#notes-no-agent-needed-lately)). Qué notas van primero la próxima vez pesa solo lo que los agentes consultaron por su cuenta.

Los agentes también reciben herramientas para la memoria: guardar una nota (en un lugar, con su tipo, cómo se sabe, una fecha de fin si la tiene y, para una regla, cuándo se aplica), corregir una nota, olvidar una, buscar notas por palabras y por significado (`recall`: incluidas las notas que representa un tema y tus notas archivadas), actualizar tu perfil, buscar y leer conversaciones pasadas (consulta [Buscar en sesiones anteriores](/guide/memory#search-earlier-sessions)), y buscar a la vez notas, artículos de la wiki, documentos y conversaciones pasadas, en un proyecto o en todos (consulta [Buscar más allá de un proyecto](/guide/memory#search-beyond-one-project)). Una nota encontrada con una consulta también cuenta como necesaria.

`recall` muestra las 25 notas que mejor se ajustan a la consulta, cada una completa con los datos sobre ella (y, para una regla, sus activadores: «· when: git commit»). `recall #123` da esa nota completa, también si está archivada. Las notas archivadas que tienen relación con la consulta se listan al final, solo por título.

## Cuando un agente ejecuta un comando o una herramienta

Algunas reglas importan en un momento concreto: antes de una publicación, un commit, una compilación. Una nota de regla o de trampa puede indicar cuándo se aplica, y entonces llega a un agente justo antes de que lo haga, incluso en una sesión que no recibió nada sobre ella al inicio. Un agente lo escribe cuando guarda la nota (o la puesta en orden lo propone, consulta [Ordenar automáticamente](/guide/memory#tidy-up-automatically)); también puedes pedirlo con palabras («Recuerda no ejecutar nunca `pkill -f`»).

- **Con qué se escribe**: hasta cuatro patrones por nota. Un patrón son las palabras de un comando en orden, como `git commit` o `npm run build` (también coincide con `npm run build:web`), o `tool:` y el nombre de una herramienta, como `tool:ui_screenshot`. Una sola palabra se permite únicamente para un comando poco común (`git`, `npm`, `node`, `cd`, `grep` y otros necesitan más palabras). Un patrón puede terminar en `@project`: entonces solo se aplica en la carpeta propia del proyecto, no en un worktree ni en otra carpeta.
- **Cuándo llega**: Claude Code recibe la nota justo antes de que se ejecute un comando o una herramienta MCP que coincida, mediante un hook que le da la app (a menos que tu propia configuración de Claude Code desactive los hooks). [Custom](/guide/custom) pregunta antes de cada comando o llamada a una herramienta y añade la nota al resultado de la llamada. Codex y los agentes que hablan ACP no tienen ese hook: reciben la nota con tu siguiente mensaje, después de que el comando se ejecutó.
- **Cuánto**: como máximo dos notas y 800 caracteres por llamada (Custom con un modelo pequeño recibe menos, o ninguna), y una nota llega una sola vez por sesión.
- **Una regla que indicaste como «nunca» o «siempre»**: un agente puede marcar como **difícil** una regla que dijiste con esas palabras. Entonces el primer comando que coincida en cada sesión se rechaza una vez, con la nota como motivo; cuando el agente lo ejecuta de nuevo, pasa. Solo detiene a Claude Code y a Custom, y detiene un comando incluso cuando la sesión recibió la nota al inicio. Los agentes solo pueden usarlo para lo que tú mismo dijiste.

Las reglas que no nombran ningún comando ni herramienta se entregan como cualquier otra nota.

## Desactivar la memoria en una sesión

Empieza una sesión sin memoria desde la página de inicio:

1. Debajo del cuadro de mensaje, abre **Opciones**.
2. Abre **Memoria** y elige **Desactivada para esta sesión** («Empieza de cero y no guarda nada de ella»). **Activado** («Usa y añade a lo que recuerdan los agentes») es lo habitual.
3. El chip de Opciones ahora muestra **Sin memoria**. La página de inicio conserva esta elección también para tus próximas sesiones, hasta que vuelvas a ponerla en Activado.

**Lo que recuerdan los agentes**, al final de ese menú, abre Configuración → Memoria. En un teléfono, estos menús se abren como paneles desde la parte inferior de la pantalla. La opción Memoria no aparece mientras la memoria está desactivada para todas las sesiones.

En una sesión que ya está en marcha, abre el menú de la sesión (⋯) → **Configuración de la sesión** → **Memoria**. Su indicación dice **Activado** o **Desactivado**; haz clic para cambiarlo. El mismo interruptor está en el ⋯ del chip de memoria como **Memoria de esta sesión**. Mientras la memoria está desactivada para todas las sesiones, ambos aparecen atenuados con la indicación **Desactivada para todos**.

Con la memoria desactivada, una sesión «ni lee ni escribe notas»:

- Su agente no recibe notas, ni perfil, ni herramientas de memoria, y no se guarda nada de la sesión.
- Los agentes de otras sesiones no pueden encontrarla cuando buscan en conversaciones anteriores, ni pueden leerla.

El editor de una tarea programada tiene el mismo chip de Memoria, así que sus ejecuciones pueden funcionar sin memoria (consulta [Tareas programadas](/guide/tasks)). Las ejecuciones iniciadas desde la página pública de una app siempre tienen la memoria desactivada (consulta [Apps](/guide/apps)).

## Desactivar la memoria en todas las sesiones

Desactiva el interruptor **Memoria** junto al título de [Configuración → Memoria](/settings?s=memory&find=Memory), en la parte superior derecha de la sección. Una vez desactivada, un aviso en la parte superior de la página dice: «La memoria está desactivada: los agentes no reciben notas y no guardan nada nuevo. Tus notas se conservan.»

Mientras está desactivada:

- Ningún agente recibe notas, tu perfil ni herramientas de memoria, y no se guarda nada.
- Tus notas se conservan. Vuelve a activar el interruptor y los agentes las recibirán de nuevo.
- La opción Memoria desaparece de la página de inicio, y el cuadro de búsqueda (Ctrl+K) deja de mostrar notas.
- **Aprender de las conversaciones**, **Ordenar automáticamente**, la fila **Última puesta a punto** con **Ordenar ahora**, y **Búsqueda por significado** aparecen atenuados.
- Tu perfil y tus notas siguen en la página: aún puedes leerlos, editarlos, añadirlos, eliminarlos y exportarlos.

## Configuración → Memoria

Todo lo relativo a la memoria está en [Configuración → Capacidades → Memoria](/settings?s=memory): «Lo que recuerdan los agentes sobre ti, tus proyectos y cada sesión, y cuándo se escribió». El interruptor **Memoria** está junto al título de la sección, y **Más información** debajo del título abre este tema. Debajo, de arriba abajo, la página tiene seis grupos, y una línea encima de ellos que nombra las tres partes de la memoria:

- **Tu perfil**: lo que todo agente recibe sobre ti, con **Editar** y un menú **⋯** (consulta [Tu perfil](/guide/memory#your-profile)).
- **Notas**: todas las notas guardadas, con **Añadir una nota**, un campo de búsqueda y un índice de lugares (consulta [Notas](/guide/memory#notes)).
- **Aprendizaje**: **Aprender de las conversaciones**, **Ordenar automáticamente** y la **Última puesta a punto** con **Qué cambió** y **Ordenar ahora**.
- **Memoria wiki**: si los proyectos mantienen una wiki, el aprendizaje de documentos nuevos y dónde se guardan las wikis (consulta [Memoria wiki](#wiki-memory)).
- **Lo que reciben los agentes**: **Búsqueda por significado**, **Notas con las que empieza cada agente** y **Longitud del perfil**.
- **Tus datos**: **Traer…** desde otros asistentes, **Exportar** (Markdown, JSON) y **Borrar todo…**.

El nombre de una fila puede tener un botón **(i)** al lado, que explica mejor lo que hace la fila. En un teléfono, Configuración se abre como una lista: toca **Memoria** para abrirla en su propia página. Allí las notas ocupan todo el ancho de la pantalla, y todos los menús de la página se abren como paneles desde la parte inferior de la pantalla.

### Memoria wiki

El grupo **Memoria wiki** reúne los ajustes de los artículos que los agentes mantienen para cada proyecto (consulta [Memoria wiki](/guide/wiki-memory), que explica qué son y cómo funcionan):

- **Memoria wiki**: activada al principio, para la wiki compartida y para todos los proyectos, salvo que su propia pestaña **Configuración** diga otra cosa.
- **Aprender de documentos nuevos**: activado al principio. Los documentos nuevos y modificados añaden notas de memoria (solo las propias de un proyecto) y actualizan la wiki, con el modelo auxiliar.
- **Carpeta de la wiki**: dónde se guarda la wiki compartida, y las wikis de los proyectos si no se indica otra cosa más abajo: una ruta absoluta en la computadora donde se ejecuta Hydor, con **Examinar**. Si la cambias y tiene archivos, se abre una revisión para conservarlos, combinarlos o moverlos (consulta [Mover la carpeta de la wiki](/guide/wiki-memory#move-the-wiki-folder)).
- **Wikis de proyectos**: **En la carpeta de la wiki** (al principio, no se escribe nada en las carpetas de tus proyectos) o **En la carpeta de cada proyecto**. Con la segunda, **Carpeta dentro de cada proyecto** indica dónde, y **Excluir de Git** la mantiene fuera del repositorio del proyecto.

La propia memoria debe estar activada para que los documentos nuevos añadan algo, y para los puntos de control de las sesiones: con la memoria desactivada para una sesión o para todas, no se guardan puntos de control y los existentes se conservan (consulta [Puntos de control](/guide/wiki-memory#checkpoints)).

### Notas

El grupo **Notas** lista todas las notas guardadas, con el número junto a su título (33 notas, por ejemplo). **Añadir una nota**, a la derecha del título, escribe una tuya (consulta [Añadir una nota](/guide/memory#add-a-note)). Tu perfil no está entre ellas, ni en el recuento: tiene su propio grupo más arriba.

Debajo del título hay un campo de búsqueda y un índice de lugares. Cada lugar abre su propia página:

- **Sobre ti**: las notas sobre ti, con cuántas hay.
- **Cada proyecto**, por el nombre de su carpeta, con el número de notas y la ruta de la carpeta, primero el proyecto que cambió más recientemente. Se muestran los cinco primeros; **Mostrar N proyectos más** muestra el resto.
- **Sesiones**: las notas guardadas para una sola sesión cada una.
- **No se necesitaron hace poco**: solo cuando algunas notas llevan cuatro meses sin usarse (consulta [Notas que ningún agente necesitó hace poco](/guide/memory#notes-no-agent-needed-lately)).
- **Notas eliminadas**: se conservan 30 días, para restaurarlas (consulta [Notas eliminadas](/guide/memory#deleted-notes)).

La página de un lugar se abre dentro de la sección, con el enlace **Memoria** arriba para volver (el botón Atrás del navegador también vuelve). Muestra el nombre del lugar y su recuento (y la ruta de la carpeta, si es un proyecto), **Añadir una nota** (en Sobre ti y en un proyecto; la nota empieza en ese lugar), un campo de búsqueda propio («Buscar en estas notas») y sus notas: primero el perfil del proyecto, luego sus temas, luego sus notas, con el cambio más reciente primero, de veinte en veinte, con **Mostrar más** debajo. Si no hay notas, lo indica. La dirección de una página es `/settings?s=memory&notes=global`, `&notes=session`, `&notes=stale` o `&notes=deleted`, o `&notes=repo:` y la carpeta del proyecto.

**Para encontrar una nota**, escribe en el campo de búsqueda del grupo (o de la página de un lugar): «Buscar en 33 notas», o «Buscar en 33 notas por palabras o significado» cuando la búsqueda por significado está lista. Encuentra las notas que contienen todas las palabras que escribes, la última como comienzo de palabra, y con la búsqueda por significado activada, también las notas que significan lo mismo. Las mejores van primero, cada una con el lugar al que pertenece, y **Mostrar más** da las veinte siguientes. «Ninguna nota coincide» indica que no hay ninguna. Escape o la **×** borra la búsqueda y vuelve el índice. Mientras la memoria no tiene notas, el grupo lo dice, con un botón **Traer desde otros asistentes** y la fila **Notas eliminadas**.

Cada nota de una lista muestra sus dos primeras líneas (con una insignia **Tema**, **Perfil** o **Hallazgo** cuando lo es; consulta [Hallazgos](/guide/memory#findings-what-was-tried-and-what-came-of-it)) y debajo una línea de datos: el lugar, en una lista que mezcla lugares (una búsqueda, **Sesiones**, **No se necesitaron hace poco**, **Notas eliminadas**); **Añadido** o **Cambiada** y hace cuánto (apunta con el cursor para ver las fechas exactas); **sin revisar aún**, cuando nadie la ha confirmado; **necesitada una vez** o **necesitada N veces**, cuántas veces la usó un agente (la buscó, la citó o trabajó con el archivo o el comando del que trata); y **hasta que** una fecha, cuando tiene fecha de fin. Haz clic en una nota para abrirla.

### Abrir una nota

Al hacer clic en una nota se abre en un cuadro de diálogo, titulado **Nota**, **Tema** o **Perfil**, con su texto completo y **Editar** debajo. Debajo del texto:

- **Dónde**: **Sobre ti**, el proyecto (el nombre y la ruta de su carpeta) o la sesión a la que pertenece (haz clic en su nombre para abrir la sesión).
- **Archivada**, en una nota archivada: cuándo, y que los agentes no la reciben sin pedirla, pero `recall` aún la encuentra.
- **Escrita**: **Añadido** o **Cambiada** y cuándo, **por ti**, **por un agente** o **por el modelo auxiliar** (la puesta a punto), y la sesión de la que vino, en la que puedes hacer clic para abrirla. Apunta con el cursor para ver las fechas exactas.
- **Tipo**: **Preferencia**, **Regla**, **Decisión**, **Problema conocido**, **Dato** o **Evento**, cuando la nota tiene uno (consulta [Cómo se escriben las notas](/guide/memory#how-notes-get-written)).
- **Área**: la parte del proyecto o de tu vida de la que trata la nota, que le asigna la puesta a punto: el nombre de un área de la wiki, o las primeras carpetas de los archivos que nombra.
- **Cómo se sabe**: **lo dijiste tú**, **comprobada** o **sin revisar aún** (apunta con el cursor para ver qué significa). Las notas anteriores a que esto se guardara no dicen nada.
- **Necesaria para los agentes**: **Una vez**, **N veces** (con la última vez) o **Todavía no**: cuántas veces un agente usó la nota, buscándola, citándola por su número o trabajando con el archivo o el comando del que trata después de recibirla. Que se la entreguen no cuenta.
- **Entregada a los agentes**: **Una vez**, **N veces** (con la última vez) o **Todavía no**: cuántas veces los agentes recibieron la nota sin pedirla, al empezar una sesión, con un mensaje o al abrir un archivo.
- **En el código**, cuando los archivos que la nota nombra han cambiado en el proyecto desde que se escribió: «<archivos> cambiaron en el proyecto desde que se escribió esto (visto hace 2 h). La próxima puesta a punto la comprobará con el código.» Hasta entonces, los agentes reciben la nota marcada como «puede estar desactualizada: <archivos> cambiaron» (consulta [Ordenar automáticamente](/guide/memory#tidy-up-automatically)).
- **Fecha de fin**: la fecha, o **Ninguno**, con **Cambio** (consulta más abajo).
- **Resume**, en un tema o perfil: a cuántas notas representa, con **Mostrar** para listarlas, con las eliminadas tachadas.
- **Historial**: **Mostrar** lista cada paso de la vida de la nota, el más reciente primero: Añadida, Cambiada (texto anterior → texto nuevo), Movida («Movida de Sobre ti al proyecto»), Archivada, Eliminada, Restaurada, Fecha de fin («Hasta» una fecha, o «Quitada»), Cómo se sabe, cada uno con cuándo, por quién, en qué sesión y por qué. **Ocultar** lo cierra.

Los botones:

- **Editar**: cambia el texto directamente, hasta 500 caracteres (800 para un tema o perfil). Enter guarda, Mayús+Enter empieza una línea nueva, Escape o **Cancelar** descarta el cambio. No se puede guardar un texto que parezca contener un secreto.
- **Fecha de fin** → **Cambio**: en «Verdadera hasta», elige una fecha y pulsa **Guardar**. La nota deja de ser verdadera al final de ese día: desde mañana y hasta cinco años después. **Sin fecha de fin** quita la fecha de fin.
- **Eliminar**, abajo a la izquierda: «Eliminada. Se conserva en Notas eliminadas durante 30 días.» El cuadro de diálogo se cierra.
- **Conservarla**, cuando abriste la nota desde **No se necesitaron hace poco** (consulta más abajo).
- **Cerrar**, o Escape, sale del cuadro de diálogo.

Una nota eliminada se abre con **Restaurar** y **Eliminar para siempre** en su lugar (consulta [Notas eliminadas](/guide/memory#deleted-notes)); no se puede editar y no tiene fecha de fin. Una nota archivada se abre con **Restaurar** junto a **Eliminar** (consulta [Notas archivadas](/guide/memory#archived-notes)).

### Añadir una nota

[Añadir una nota](/settings?s=memory&find=Add%20a%20note), junto al título de **Notas** (y en la página de Sobre ti o de un proyecto), abre un cuadro de diálogo: «¿Qué deben recordar los agentes? Por ejemplo: “Prefiero las respuestas cortas”.» Escribe la nota y luego **Guardar** o pulsa Enter. Mayús+Enter empieza una línea nueva; Escape o **Cancelar** la descarta.

- **A dónde pertenece**: una nota trata sobre ti salvo que elijas un proyecto. El chip antes de los botones (**Sobre ti**) lista los proyectos para los que la memoria tiene notas; una nota sobre un proyecto llega solo a las sesiones que trabajan en él. Si aún no hay notas de proyectos, el chip no aparece y la nota trata sobre ti. Si se abre desde la página de un proyecto, el cuadro de diálogo empieza en ese proyecto.
- Las mismas reglas que para las notas de los agentes: como máximo 500 caracteres, guardada como un solo párrafo, y nunca nada que parezca contener una contraseña, una clave, un token o un número de tarjeta.
- La nota muestra **por ti**. Las sesiones la reciben al empezar (Custom antes de su siguiente turno), como todas las notas.

### Notas que ningún agente necesitó hace poco

Cuando algunas notas llevan cuatro meses sin usarse, el índice tiene una fila **No se necesitaron hace poco**, con cuántas: «3 notas que ningún agente necesitó en cuatro meses». Una nota cuenta como usada cuando un agente la buscó, la citó o trabajó con el archivo o el comando del que trata; que se la entreguen al empezar no cuenta. En las notas anteriores a que esto se guardara, cuenta la última vez que se entregaron o se buscaron, y a partir de ahí, el uso. Su página dice: «Ningún agente ha necesitado estas notas en cuatro meses. Conserva las que aún importan y elimina el resto.» No tiene campo de búsqueda.

Solo se sugieren notas sobre ti y sobre proyectos, nunca temas, perfiles, notas con fecha de fin ni notas de sesiones. Cada fila tiene dos botones: **Conservar**, que cuenta la nota como necesaria hoy, así que sale de la lista, y **Eliminar**, que la elimina. Abre una nota para leerla completa antes, con su línea **Necesaria para los agentes** y su historial: allí **Conservarla** y **Eliminar** hacen lo mismo. Cuando no queda ninguna, «Todas las notas se necesitaron hace poco», y la fila sale del índice.

### Notas eliminadas

[Notas eliminadas](/settings?s=memory&find=Deleted%20notes), la última fila del índice, abre las notas eliminadas por ti, por un agente, por la puesta a punto o por su fecha de fin: «Las notas eliminadas se conservan 30 días y luego desaparecen para siempre.» Las notas de una sesión desaparecen para siempre poco después de que se elimine la propia sesión. Su campo de búsqueda encuentra notas eliminadas por sus palabras, y el enlace **Memoria** de arriba vuelve atrás.

- **Restaurar**, en la fila de la nota o en su cuadro de diálogo, devuelve una nota. Una nota cuya fecha de fin había pasado vuelve sin ella. Un perfil borrado aparece aquí como **Tu perfil**: restaurado, vuelve a ser tu perfil, en lugar de uno escrito desde entonces.
- Abre una nota y pulsa **Eliminar para siempre**: pregunta «¿Eliminar esta nota para siempre?» («Se va con su historial y no puede volver.») y luego la elimina al instante. Su **Historial** muestra lo que le ocurrió.

### Notas archivadas

Una nota **archivada** se conserva, pero queda fuera de en medio. Una nota de evento se archiva cuando pasan sus 14 días (un agente la guarda con ese final, o la puesta a punto encuentra una nota de evento más antigua que eso), y ninguna otra se archiva sola. Los agentes no reciben una nota archivada si no la piden, no está en el índice y ningún tema la resume, la puesta a punto la deja en paz, y no desaparece a los 30 días como una nota eliminada. Un agente que busca información aun así la encuentra: `recall` muestra las notas archivadas relacionadas con su consulta, por título y al final, y `recall #123` abre una.

En la pestaña **Memoria** de un proyecto, **Notas** tiene un chip más pequeño, **Archivada**, cuando el proyecto tiene alguna (consulta [La pestaña Memoria de un proyecto](/guide/wiki-memory#a-projects-memory-tab)). Las muestra en una lista, con el cuadro de búsqueda que las filtra por sus palabras, y al hacer clic se abre la nota en el panel. **Restaurar** la devuelve como una nota normal que los agentes vuelven a recibir, y **Eliminar** la elimina como a cualquier nota. Una nota corregida por un agente vuelve por sí sola. La misma lista está detrás de `GET /api/memory/entries` con `status=archived`.

### Ordenar automáticamente

[Ordenar automáticamente](/settings?s=memory&find=Tidy%20up%20automatically), en el grupo **Aprendizaje**, mantiene la memoria breve y al día. Viene activada por defecto: su descripción dice «Una vez al día, une las notas que dicen lo mismo y resume las relacionadas». El modelo auxiliar hace el trabajo: el modelo pequeño que la app usa para tareas al margen de las sesiones, que se elige en [Configuración → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model) (consulta [Agentes, cuentas y modelos](/guide/agents-models)). Solo lee notas, a menos que [Aprender de las conversaciones](/guide/memory#learn-from-conversations) esté activado: en ese caso, primero lee las conversaciones desde la última puesta a punto. Deja en paz las notas propias de las sesiones: son pocas y desaparecen con su sesión.

Cada puesta a punto hace lo siguiente:

1. **Casi copias, notas erróneas, fechas de fin.** Cada nota añadida o modificada desde la última puesta a punto se compara con las notas más cercanas del mismo lugar (por significado cuando la búsqueda por significado está activada, y si no, por palabras). Las notas que dicen lo mismo, o en las que una actualiza a otra, se unen en una sola nota que conserva todos los datos que siguen siendo ciertos; si no coinciden, gana la más reciente, y la nota resultante debe ser más corta que las notas que une. Una nota que otra más reciente demuestra que es errónea se elimina. Una nota que solo es cierta hasta una fecha que ella misma menciona («hasta el viernes», «el viaje de marzo») recibe esa fecha de fin. En una puesta a punto se revisan como máximo 200 notas; el resto espera a la siguiente.
2. **Notas frente al código, en el lugar adecuado y en el archivo adecuado.** Cuatro pasos, cada uno sobre las notas de un proyecto, que siguen adelante aunque uno de ellos falle:
   - **Comprobada con el código.** Una nota de proyecto que menciona archivos queda vinculada a ellos en el repositorio de Git del proyecto y al commit en el que se escribió. Cada diez minutos Hydor mira si esos archivos han cambiado desde entonces; si lo han hecho, la nota muestra **En el código** en su cuadro de diálogo y los agentes la reciben marcada como «puede estar desactualizada». La puesta a punto lee hasta 20 notas de este tipo junto con el cambio en sus archivos (el diff de Git), y el modelo auxiliar decide: sigue siendo cierta (la nota se marca como comprobada), se actualiza o se quita. Un proyecto que no es un repositorio de Git no tiene estos vínculos.
   - **Movida a su proyecto.** Una nota guardada como si fuera sobre ti pero que trata de un proyecto (lo menciona: el nombre del proyecto, el de su carpeta, el de su repositorio o el de su paquete o producto) se mueve a las notas de ese proyecto cuando el modelo auxiliar está de acuerdo, así que ya no llega a todas las sesiones de todos los proyectos. Una preferencia que vale en todas partes sigue siendo sobre ti. El cambio aparece como **Movida**, y su historial dice «Movida de Sobre ti a» el proyecto. Tu perfil nunca se toca.
   - **Historia del diseño a la wiki.** En un proyecto con [Memoria wiki](/guide/wiki-memory) activada, las notas largas (350 caracteres o más, de más de una semana, que no hayas dicho tú) que parecen historia del diseño, con versiones, fechas y varias rutas de archivos, se escriben en la wiki. Cada una se sustituye entonces por una referencia de una línea («<título>: consulta <artículo> en la wiki»), o desaparece cuando la referencia no aportaría nada. Como máximo 8 por puesta a punto.
   - **AGENTS.md.** Una nota que el `AGENTS.md` del proyecto (o `CLAUDE.md`) ya dice se quita («Ya está en AGENTS.md»), y una que dice en parte se recorta a lo que le falta. Una convención duradera del proyecto, útil para cualquiera que trabaje en él y nunca un detalle privado, puede sugerirse para el archivo: como máximo tres por puesta a punto, cada una a la espera de que decidas en **Sugerido para AGENTS.md** (consulta [Ordenar ahora y deshacer sus cambios](/guide/memory#tidy-up-now-and-undo-its-changes)).
3. **Temas y perfil de un proyecto.** Cuando las notas de un lugar ocupan más de unos 2.400 caracteres, las notas relacionadas se resumen en temas, cada uno de los cuales abarca un puñado de notas (hasta 12). Entonces los agentes reciben el tema, y aún pueden consultar las notas que representa. Un proyecto también recibe un perfil breve (como máximo 700 caracteres) que los agentes reciben siempre en primer lugar: las reglas permanentes que los agentes necesitan en la mayoría de las sesiones (cómo hacer commit, compilar, probar y publicar, y las preferencias duraderas del proyecto), qué es, cómo compilarlo, probarlo y ejecutarlo, y sus trampas. Un tema o un perfil se vuelve a escribir cuando cambia lo que resume. Tu propio perfil queda en manos tuyas y de tus agentes (consulta [Tu perfil](/guide/memory#your-profile)).
4. **Tipos, eventos antiguos y temas pequeños.** Tres pasos que mantienen la memoria ligera:
   - **Asignar tipos a las notas.** Las notas sin tipo reciben uno (preferencia, regla, decisión, trampa, dato o evento), empezando por las que más usaron los agentes: 60 notas por consulta y como máximo tres consultas por puesta a punto, el resto en la siguiente. En el informe aparece como **Clasificada**.
   - **Archivar eventos antiguos.** Una nota de evento de dos semanas sin fecha de fin se archiva. Aparece como **Archivada**.
   - **Disolver temas pequeños.** Un tema que ya resume menos de tres notas se elimina, y sus notas vuelven a estar en el índice.
5. **Disparadores de las reglas.** Se leen las reglas y trampas que aún no mencionan ningún comando, 40 por consulta y como máximo dos consultas por puesta a punto, y el modelo auxiliar propone los comandos a los que se refiere cada una (la mayoría no menciona ninguno). Un patrón que se activaría en más del 5 % de los comandos recientes del proyecto se descarta, ya que llevaría la nota a casi todos los comandos; los que pasan se añaden, y nunca son estrictos (consulta [Cuando un agente ejecuta un comando o una herramienta](/guide/memory#when-an-agent-runs-a-command-or-a-tool)).
6. **Áreas y títulos.** Cada nota y cada tema recibe el área de la que trata, sin modelo auxiliar: el área de la wiki del proyecto cuya descripción general se parece más, o si no, las primeras carpetas de los archivos que menciona. Así es como el índice agrupa lo que no encaja en otro sitio. Cada nota y cada tema sobre ti y tus proyectos recibe además un título de pocas palabras, para el índice con el que empiezan los agentes. Las notas nuevas reciben el suyo en menos de una hora, y una nota cuyo texto cambia recibe uno nuevo.

Se ejecuta sola más o menos una vez al día, siempre que la app esté abierta, de modo que una computadora que se apaga por la noche también la recibe: cuando han pasado 20 horas desde la última puesta a punto, hay algo nuevo (un mensaje que escribiste, o una nota que tú o un agente cambiaron) y has hecho una pausa de diez minutos, así que nunca se ejecuta mientras escribes. Si no hay nada nuevo, no se ejecuta en absoluto. Cada cambio que hace queda en el historial de la nota como hecho por «el asistente», y cada cambio de la última puesta a punto se puede deshacer, salvo las áreas, que solo indican de qué trata una nota (consulta [Ordenar ahora y deshacer sus cambios](/guide/memory#tidy-up-now-and-undo-its-changes)).

### Aprender de las conversaciones

[Aprender de las conversaciones](/settings?s=memory&find=Learn%20from%20conversations), la primera fila del grupo **Aprendizaje**, viene activada por defecto. Su descripción dice «Una vez al día, corrige lo que las conversaciones muestran erróneo y conserva lo que los agentes pasaron por alto», y su **(i)** añade: «Con la puesta a punto, el modelo auxiliar lee las conversaciones desde la última (no las que tienen la memoria desactivada): corrige las notas que muestran erróneas, comprueba las notas aún no comprobadas y conserva como máximo unas pocas cosas al día que ningún agente guardó». Es la primera parte de cada puesta a punto, tanto si se ejecuta sola como con **Ordenar ahora**.

Los agentes guardan notas sobre la marcha, antes de saber qué viene después, así que una nota puede ser errónea desde el principio o quedarse desactualizada, y hay cosas duraderas que nunca se anotan. Proyecto por proyecto, el modelo auxiliar lee lo que escribiste y la última respuesta de cada turno (nunca los archivos que adjuntaste, el texto que pegaste, los pasos intermedios, los resultados de las herramientas ni las páginas web), junto con las notas relacionadas con esas conversaciones, y:

- **corrige** una nota que una conversación muestra errónea o desactualizada, o la quita cuando no queda nada cierto;
- **comprueba** una nota aún no comprobada que una conversación muestra cierta; para una nota así también lee la conversación que la escribió;
- **conserva** lo que una sesión posterior necesitaría y no podría encontrar en los archivos del proyecto: algo que quieres o que corregiste, una decisión y su porqué, una trampa. Como máximo tres al día, para que la memoria siga siendo pequeña; después la puesta a punto las une con las casi copias, como a cualquier nota nueva.

A una nota de proyecto que menciona un archivo que ya no está en el proyecto se le señala ese hecho, para que pueda corregirla.

Nunca lee sesiones con la memoria desactivada (las sesiones confidenciales la tienen desactivada), subagentes de Hydor (un agente escribió sus solicitudes) ni ejecuciones programadas, y la primera vez retrocede tres días. Cada cambio aparece en la lista de la puesta a punto con la conversación de la que proviene, y se puede deshacer allí (consulta [Ordenar ahora y deshacer sus cambios](/guide/memory#tidy-up-now-and-undo-its-changes)). Desactiva el interruptor y la puesta a punto solo leerá notas.

### Ordenar ahora y deshacer sus cambios

La fila **Última puesta a punto**, bajo **Ordenar automáticamente**, informa de la última puesta a punto en su descripción:

- «Aún no se ha ordenado»
- «Ordenando…» mientras se ejecuta.
- «Hace 3 h: 2 añadidas, 1 actualizada, 3 quitadas.» (lo que cambió), o «Hace 3 h: nada que cambiar (14 notas revisadas).»
- «Leyó 12 conversaciones.», cuando [Aprender de las conversaciones](/guide/memory#learn-from-conversations) leyó alguna; «El aprendizaje de las conversaciones se detuvo:» y el motivo, en una línea debajo, cuando esa parte falló (el resto de la puesta a punto se ejecutó igualmente).
- Cuando la última no encontró nada pero una anterior sí: «Hace 3 h: nada que cambiar. Antes, hace 2 d:» y los cambios de esa puesta a punto anterior. Siguen apareciendo en la lista, y se pueden deshacer, hasta que una puesta a punto vuelva a cambiar algo.
- «Algunos pasos de mantenimiento se detuvieron:» y el motivo, en una línea debajo, cuando falló uno de los pasos posteriores a las casi copias (comprobar las notas con el código, mover notas a su proyecto, mover la historia del diseño a la wiki, comparar con AGENTS.md, asignar tipos a las notas, archivar eventos antiguos, disolver temas pequeños, dar disparadores a las reglas o dar un área a las notas). Los demás pasos se ejecutaron igualmente, y los otros cambios de la puesta a punto se conservan.
- Cuando falló, el motivo después de la hora, por ejemplo que el modelo auxiliar no respondió.

**Qué cambió**, a la derecha de la fila (aparece cuando la última puesta a punto cambió algo), abre «Qué cambió en la última puesta a punto». Cada cambio muestra una insignia (**Añadido**, **Actualizada**, **Quitado**, **Movida**, **Archivada**, **Clasificada**, **Termina**, **Sin fecha de fin**, **Comprobada** o **Deshecha**), **Tema** o **Perfil** cuando lo es, el lugar y el motivo («Unida a #12», «Resume 5 notas relacionadas», «Ya está en AGENTS.md», «Aprendido de “Upload page”»), y el texto, con el antiguo tachado encima del nuevo. Un cambio **Movida** muestra el texto de la nota y «Movida de Sobre ti a» el proyecto. El botón con forma de bocadillo (**Abrir la conversación**) abre la conversación de la que se aprendió un cambio. El botón de flecha (**Deshacer este cambio**) revierte uno: lo que añadió se va, lo que cambió recupera su texto anterior, lo que eliminó vuelve, una fecha de fin que puso se quita, una nota que comprobó deja de estar comprobada (y, si se había comprobado con el código, se vuelve a marcar), una nota que movió vuelve a Sobre ti, una nota archivada vuelve, una nota que clasificó se queda otra vez sin tipo, y los disparadores que dio a una regla se quitan. Cierra el cuadro de diálogo cuando termines.

Debajo de los cambios, **Sugerido para AGENTS.md** enumera las frases que la puesta a punto querría añadir al `AGENTS.md` de un proyecto, una convención duradera cada una, como una frase sencilla. Cada una muestra el proyecto y el archivo al que iría (`AGENTS.md`, o `CLAUDE.md` cuando el proyecto no tiene `AGENTS.md`), y la nota de la que procede. No se escribe nada en tu proyecto hasta que pulsas un botón:

- **Añadir** agrega la frase al final del archivo bajo un encabezado «## Learned conventions» (que se crea si no existe), quita la nota de la que procede y dice «Añadido a AGENTS.md».
- **Descartar** deja el archivo y la nota como están, y la frase no vuelve a sugerirse.

La sección aparece mientras haya alguna sugerencia esperándote, incluso cuando la última puesta a punto no cambió nada más.

[Ordenar ahora](/settings?s=memory&find=Tidy%20up%20now), el botón de la misma fila, ejecuta una puesta a punto al instante, esté o no activado **Ordenar automáticamente**: «Ordenando: tarda un minuto o dos». Necesita que la memoria esté activada.

### Búsqueda por significado

[Búsqueda por significado](/settings?s=memory&find=Search%20by%20meaning), la primera fila del grupo **Lo que reciben los agentes**, "encuentra notas, lo que conservas y más por lo que significan además de por sus palabras, con un modelo que se ejecuta en esta computadora": mDenseOn, de LightOn, que lee nueve idiomas. Está activada a menos que la desactives, así que las notas y lo que conservas se encuentran con una búsqueda híbrida: por sus palabras y por lo que significan, con las dos listas combinadas según su posición. El modelo se ejecuta aquí, así que tus notas no se envían a ningún servicio para buscarlas. Con la búsqueda desactivada, las notas se encuentran solo por sus palabras. Con ella activada:

- Los agentes empiezan con las notas que tienen que ver con tu petición, aunque las notas usen otras palabras distintas de las tuyas.
- Los agentes que consultan notas, y el campo de búsqueda del grupo **Notas**, las encuentran por significado además de por palabras.
- Una nota que dice lo mismo que otra ya conservada, con otras palabras, no se vuelve a guardar, y la limpieza agrupa las notas por significado.
- El cuadro de búsqueda (Ctrl+K) encuentra páginas, ajustes, sesiones, apps y los documentos, imágenes y demás cosas que conservaste (por sus títulos y descripciones) por lo que significan, y las bases de conocimiento también se buscan por significado (consulta [Proyectos y conocimiento](/guide/projects)).

**Cómo se prepara**, una sola vez:

1. Un minuto después de que la app se inicia por primera vez, la app prepara un entorno de Python privado en su carpeta de datos, con ONNX Runtime, el tokenizador de Hugging Face y NumPy (unos 150 MB); si la desactivaste, lo hace en cuanto vuelves a activar **Búsqueda por significado** (la memoria misma debe estar activada). La línea bajo la fila muestra cada paso, como "Making a private Python environment" e "Installing ONNX Runtime and the tokenizer". Un entorno creado por una versión anterior con PyTorch se elimina antes, lo que libera sus gigabytes: "Removing the environment an older version made".
2. Después descarga el modelo, una sola vez: "Downloading the model: 120 of 340 MB, once". Es mDenseOn en 8 bits (algoprog/mDenseOn-ONNX en Hugging Face), una cuarta parte del tamaño del modelo completo, que encuentra las mismas notas. Cada archivo se comprueba antes de usarlo, y una descarga interrumpida continúa donde se quedó la próxima vez.
3. Cada nota recibe su vector (los números que compara la búsqueda por significado) en segundo plano, y lo mismo ocurre con todo lo que conservas. La línea cuenta las notas: "all 120 notes found by meaning" o "80 of 120 notes found by meaning (the rest soon)".

**Desactivarlo** con el interruptor de la fila: el modelo se detiene y todo se encuentra solo por sus palabras. Una computadora con poco espacio en disco o poca memoria puede prescindir de él. Mientras la memoria está desactivada para todas las sesiones, el interruptor aparece atenuado.

**Lo que necesita**:

- Python 3.10 o posterior en esta computadora, a menos que esté instalada la herramienta uv, que consigue el suyo. Si no hay ninguno de los dos, la preparación se detiene y lo dice, con indicaciones para instalar Python: en Debian o Ubuntu `sudo apt install python3 python3-venv`, en un Mac desde python.org o con Homebrew (`brew install python`). En un Mac, el Python de Apple solo cuenta cuando sus herramientas de desarrollo están instaladas, así que la app nunca te pide que las instales.
- Espacio en disco: unos 150 MB para el entorno y 340 MB para el modelo. La preparación se detiene con "Not enough disk space" cuando quedan libres menos de 1 GB aproximadamente.
- Una conexión a internet, una sola vez, para las descargas.
- Memoria libre para iniciar el modelo: unos 1,5 GB. Hasta que haya suficiente, muestra "Waiting for memory" y las notas se encuentran por sus palabras.

**Cómo se ejecuta**: en el procesador de la computadora (la CPU), mediante ONNX Runtime, en unos pocos de sus núcleos. Se inicia solo cuando hace falta, ocupa entre 0,6 y 1 GB de memoria mientras se ejecuta y se detiene tras unos minutos de inactividad: "Starts when needed, and stops after a few idle minutes", y "Loaded" mientras se ejecuta. Iniciarlo tarda un segundo o dos, y se inicia en cuanto empiezas un mensaje en la página de inicio (o en una sesión cuyo agente se detuvo), y poco antes de que se ejecute una tarea programada: así, las notas y habilidades de una nueva sesión también se encuentran por significado. Una sesión nunca espera a que se cargue: la que empieza antes de que esté listo recibe sus notas y habilidades por sus palabras. No toca la tarjeta gráfica, y basta con una computadora de 8 GB de memoria.

**Dónde los guarda**: los vectores se guardan en la base de datos de la app, en tu disco. Para buscar más rápido, la app también mantiene en memoria los que más usa, dentro de un único presupuesto que comparten las notas y las bases de conocimiento: como máximo una 64.ª parte de la memoria de la computadora (o del límite de memoria de un contenedor, cuando es menor), nunca más de 512 MB, y nunca más de una octava parte de la memoria libre en ese momento. Cuando la memoria escasea, no mantiene ninguno: lo que tenía se libera en menos de medio minuto, y cada búsqueda lee los vectores del disco sobre la marcha, un poco más lento. Lo que se usó hace más tiempo sale primero. Las conversaciones pasadas y los registros de las apps siempre se leen del disco, y el cuadro de búsqueda (Ctrl+K) mantiene solo los vectores de lo que existe ahora.

Cuando algo sale mal, la línea de estado se convierte en una advertencia con el motivo (por ejemplo "The model took too long to load") y un botón **Reintentar**. Al desactivar el interruptor se detiene el modelo; lo que se preparó se conserva, así que volver a activarlo es rápido.

### Notas con las que empieza cada agente

[Notas con las que empieza cada agente](/settings?s=memory&find=Notes%20each%20agent%20starts%20with), en el grupo **Lo que reciben los agentes**, establece cuántas notas y temas sobre ti y el proyecto tiene como máximo un agente al empezar, además de tu perfil: **5**, **10** (lo habitual), **20** o **40**, que se eligen con los botones de la fila. Su indicación dice "Besides your profile: the ones that bear on what you ask", y su **(i)** dice: "At most this many of the notes about you and the project that bear on what you ask, found by their words and, with search by meaning on, by what they mean, and the titles of the rest, which agents look up when they need them. A place with only a few notes is given whole." Más notas dejan entrar desde el principio más de lo que tiene que ver con una petición, a costa de más que leer en cada sesión; menos mantiene breve lo que reciben al empezar. Las notas propias de esta sesión se suman a estas. Consulta [Con qué empieza un agente](/guide/memory#what-an-agent-starts-with).

La fila de debajo, [Longitud del perfil](/settings?s=memory&find=Profile%20length), elige cuántas palabras puede tener tu perfil (consulta [Tu perfil](/guide/memory#your-profile)).

### Exportar tus notas

[Exportar](/settings?s=memory&find=Export), en el grupo **Tus datos**, descarga todas las notas conservadas. **Markdown** ("A list to read") es una lista legible agrupada por lugar, con la fecha en que se añadió y cambió cada nota y su fecha de finalización. **JSON** ("With histories") incluye cada nota con su historial y, en los temas y perfiles, las notas que resumen. Las notas eliminadas no se incluyen.

### Traer desde otros asistentes

[Traer…](/settings?s=memory&find=Bring%20in%E2%80%A6), la primera fila del grupo **Tus datos** ("What Claude Code, Codex, ChatGPT and others know about you, and your skills"; o el botón **Traer desde otros asistentes** en el grupo **Notas** mientras la memoria no contiene notas), trae a la memoria lo que otros agentes de esta computadora saben sobre ti y tus proyectos, como notas entre las que eliges. No se añade nada hasta que lo hagas.

1. En **En esta computadora**, marca lo que quieres leer. Hydor encuentra lo que guardan estos y muestra cuántos archivos de memoria tiene cada uno:
   - **Claude Code**: la memoria que guarda para cada proyecto, y tu CLAUDE.md para todos los proyectos (también los de las cuentas en Hydor).
   - **Codex**: sus memorias y tu AGENTS.md.
   - **Otros agentes**: algunos otros agentes guardan archivos de memoria sobre ti (lo que saben de ti y de tu trabajo), y algunos guardan las instrucciones que les diste para cada carpeta. Hydor los lee para saber cómo te gusta trabajar. Nunca lee sus inicios de sesión, claves ni configuración. Cuando un agente guarda su memoria en un almacén que está en uso, Hydor lee una copia, de modo que ese agente puede seguir ejecutándose mientras tanto.
2. En **Desde una exportación**, **Añadir una exportación** toma el .zip que ChatGPT o Claude te envían por correo cuando pides tus datos (en ChatGPT, Configuración → Controles de datos → Exportar datos; en Claude, Configuración → Privacidad → Exportar datos), o el conversations.json que contiene. Muestra lo que contiene el archivo: la memoria de Claude o las instrucciones personalizadas de ChatGPT, y cuántos chats, desde cuándo hasta cuándo. De los chats solo se lee lo que escribiste, empezando por lo más reciente: no las respuestas ni los archivos que adjuntaste.
3. Pulsa **Empezar a leer**. El [modelo auxiliar](/settings?s=models&find=Helper%20model) lee una parte cada vez, con las notas que la memoria ya tiene, y conserva solo lo que perdurará. Deja fuera lo que la memoria ya dice (incluso con otras palabras), los secretos y los textos escritos para guiar a los agentes. Una memoria grande tarda unos minutos: puedes cerrar el diálogo mientras tanto, y **Detener** lo detiene.
4. Desmarca lo que no quieras conservar. Las notas aparecen agrupadas: primero **Sobre ti**, luego cada proyecto por su carpeta, cuando lo leído trata de un proyecto cuya carpeta está en esta computadora. **Añadir a tu perfil** enumera las líneas que añadiría a [tu perfil](/guide/memory#your-profile). Pulsa **Añadir N notas**; **Descartar** las descarta todas.

Las habilidades pasan por sí solas, sin el modelo auxiliar. En **Habilidades que creaste allí**, Hydor enumera las habilidades que encuentra en otros agentes de esta computadora (todos los perfiles y espacios de trabajo que tengan, también sus habilidades compartidas y aprendidas), cada una con su nombre, para qué sirve, de dónde viene y cuántos archivos tiene. Todas usan el mismo formato que las habilidades de aquí: una carpeta con un SKILL.md. Esta lista es la vista previa: desmarca lo que no quieras y pulsa **Copiar N habilidades**, y cada una pasa a tus propias habilidades con sus archivos (consulta [De dónde vienen las habilidades](/guide/skills#where-skills-come-from)). Algunas aparecen en **N no ofrecidas**, con el motivo: las habilidades con las que viene un agente son suyas, no tuyas; una habilidad cuyo nombre ya está entre tus habilidades (integrada, tuya o de un plugin) nunca se reemplaza; y se deja fuera una habilidad sin descripción, una de más de 20.000 caracteres o una que contenga una clave. Los archivos que contienen claves o inicios de sesión (archivos .env, claves privadas, archivos llamados credentials, secrets o tokens, y archivos con una clave dentro) nunca se copian, y la carpeta de una habilidad se copia hasta 200 archivos, 512 KB cada uno y 2 MB en total: **N archivos omitidos** indica lo que se quedó atrás. Los servidores MCP (servidores de herramientas) no se traen: añádelos en [Configuración → Servidores MCP](/settings?s=mcp), y guarda en la bóveda cualquier clave que necesiten.

Una nota traída lo indica en su historial: "Brought in from Claude Code". No cambia nada en los otros asistentes, y una exportación que añadiste se elimina una vez añadidas sus notas. Con el modelo auxiliar en **Automático**, la lectura la hace Claude Haiku, mediante tu plan de Claude Code; cuando no has iniciado sesión en Claude Code, la hace Codex o uno de tus modelos Custom.

### Borrar todo…

[Borrar todo…](/settings?s=memory&find=Clear%20all%E2%80%A6), la última fila del grupo **Tus datos** (**Borrar toda la memoria**), elimina todas las notas y su historial, y tu perfil con ellas. Primero pregunta: "Clear all memory? Every note about you, your projects and your sessions goes, with its history. This cannot be undone; export first to keep a copy." Haz clic en **Borrar todo** para continuar. El botón aparece atenuado cuando no hay notas (sin contar tu perfil).

## Buscar en sesiones anteriores

Además de las notas, los agentes pueden consultar tus conversaciones pasadas, con cualquier agente. Pregunta "¿Qué decidimos sobre el local el mes pasado?" y el agente busca lo que tú y los agentes escribieron en todas las sesiones, por las palabras (deben coincidir todas) y, con la [búsqueda por significado](/guide/memory#search-by-meaning) activada, lo que preguntaste en cada sesión por lo que significa, de modo que una pregunta con otras palabras también lo encuentra; también los comandos ejecutados y los archivos cambiados cuando hace falta. Cada mensaje que escribes recibe su vector en segundo plano, unos pocos a la vez, empezando por los más recientes: tus propias palabras, no los archivos que adjuntaste ni el texto que pegaste. Después lee la sesión que contiene la respuesta: sus mensajes y los títulos de los pasos dados, del más antiguo al más reciente.

Las sesiones con la memoria desactivada se dejan fuera de esta búsqueda y no se pueden leer desde otra sesión. Estas herramientas existen solo mientras la memoria está activada para la sesión en la que trabaja el agente.

De forma predeterminada, la búsqueda abarca las sesiones de todos los proyectos. Pide a un agente que se limite a uno ("solo en este proyecto" o "solo en Tienda") y su búsqueda toma un proyecto: **this** (las sesiones de este proyecto), **todos** (todos los proyectos, el valor predeterminado) o el nombre de un proyecto. Cuando una búsqueda va más allá del proyecto en el que trabaja el agente, cada resultado indica el proyecto del que procede.

## Buscar más allá de un proyecto

A veces lo que un agente necesita se guardó o se hizo en otro proyecto: “¿Cómo configuramos los despliegues en mi proyecto Shop?”. Para eso, los agentes tienen una sola búsqueda que revisa de una vez todo lo que guarda la memoria: notas, artículos de la wiki, documentos y conversaciones anteriores. Busca en el proyecto en el que trabaja el agente, en todos tus proyectos, o en un proyecto concreto por su nombre (su nombre en la barra lateral, el nombre de su carpeta o el nombre de su repositorio). Nunca busca a menos que el agente lo pida: nada de tus otros proyectos se añade a lo que se le da a un agente al empezar ni con un mensaje.

Cada resultado indica de dónde viene y cómo abrirlo: un artículo se abre con la herramienta wiki, un documento con la herramienta de conocimiento, indicando en cada caso en qué proyecto está, y una conversación anterior con su clave. Lo que guardan otros proyectos solo se lee: desde aquí, un agente nunca cambia las notas, la wiki, los documentos ni las conversaciones de otro proyecto.

Quedan siempre fuera de la búsqueda:

- La conversación en la que está el agente y las sesiones con la memoria desactivada.
- Un proyecto que se reserva para sí mismo. Cada proyecto tiene un interruptor, **Se puede buscar desde otros proyectos**, en su pestaña **Configuración** (consulta [Configuración](/guide/projects#settings)): si está activado, los agentes de tus otros proyectos pueden encontrar y leer sus notas, su wiki, sus documentos y sus conversaciones cuando buscan; si está desactivado, no pueden, y los agentes del propio proyecto siguen pudiendo buscar en tus otros proyectos. Si se pide un proyecto así por su nombre, se indica que se reserva para sí mismo.
- La wiki de un proyecto que tiene la memoria wiki desactivada (consulta [Memoria wiki](/guide/wiki-memory)).

Una sesión fuera de cualquier proyecto busca en todos los proyectos cuando no se indica cuál. Las notas sobre ti se buscan una sola vez, sin importar en cuántos proyectos se busque.

Tú mismo puedes buscar en sesiones anteriores con el cuadro de búsqueda (Ctrl+K, o ⌘K en una Mac). Encuentra sesiones por su título, mensajes que contienen tus palabras y notas de memoria, en **Memoria**. Al abrir una nota se “abre Configuración → Memoria, en esta nota”.

## Pídeselo a un agente

- “¿Qué recuerdas de mí? Elimina todo lo que haya sobre mi antiguo trabajo”.
- “¿Qué hemos probado ya para las consultas largas?”.
- “Registra que la idea del plan de estudios no ayudó, con las ejecuciones”.
- “Añade a mi perfil que soy enfermero y que me gustan las respuestas con viñetas”.
- “Muéstrame mi perfil y redúcelo a unas 300 palabras”.
- “Empieza cada sesión con 20 notas en lugar de 10”.
- “Mantén la búsqueda por significado en la CPU, para que la tarjeta gráfica quede libre”.
- “Ordena la memoria ahora y luego dime qué fusionaste y qué pasaste a un proyecto”.
- “¿Qué notas están marcadas porque el código cambió? Compruébalas con el código”.
- “¿Qué sugiere la limpieza para AGENTS.md? Muéstramelo y añade la primera sugerencia”.
- “¿Qué notas se dieron a los agentes a menudo pero nunca se necesitaron?”.
- “Esa nota sobre el comando de compilación es del proyecto Hydor, no sobre mí: muévela allí”.
- “Empieza cada sesión con menos notas: solo las 5 que tengan relación con lo que te pida”.
- “Desactiva la memoria wiki en el proyecto Impuestos 2026 y déjala activada en los demás”.
- “Busca en todos mis proyectos cómo configuramos el flujo de publicación de versiones”.
- “¿Cómo resolvimos los despliegues en mi proyecto Shop? Busca en su wiki y en sus conversaciones”.
- “¿Qué conversaciones mías anteriores en este proyecto mencionan la plantilla de facturas? Deja fuera los demás proyectos”.
- “¿Qué notas no ha necesitado ningún agente en meses? Elimina las del antiguo sitio web”.
- “Recuerda que nunca debes ejecutar `pkill -f` aquí, y detenme si te lo pido”.
- “Muéstrame la nota #123 completa y mis notas archivadas sobre la publicación de versiones”.
- “La nota sobre mi viaje a Lisboa solo es válida hasta el 12 de mayo: ponle esa fecha de fin”.
- “¿Qué notas de este proyecto aún no están comprobadas? Compruébalas con el código”.
- “Deja de aprender de las conversaciones, pero conserva la limpieza”.
- “Desactiva la memoria en la sesión llamada Declaración de impuestos”.
- “Trae lo que Claude Code y Codex recuerdan de mí y muéstrame las notas antes de añadirlas”.
- “Antes usaba otro agente: trae lo que sabe de mí y las habilidades que creé, y muéstrame primero la lista”.
