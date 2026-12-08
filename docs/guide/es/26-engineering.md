# Ingeniería: CI, incidencias, dependencias e incidentes

Los agentes pueden cuidar un código mientras tú haces otra cosa: investigar una ejecución de CI fallida, clasificar cada incidencia nueva, corregir una incidencia nueva y ofrecer la corrección como un pull request en borrador, mantener las dependencias al día y responder a una alerta, cada uno como una tarea programada creada a partir de un formulario breve.

**Encontrar qué lo rompió**, en Git, hace que un agente encuentre el commit que rompió algo, y una **Campaña** divide un cambio grande en partes que varios agentes hacen a la vez, cada uno en su propio worktree.

![Configuración → Tareas programadas: los ejemplos de Ingeniería](images/engineering.webp)

## Cómo funcionan las tareas de ingeniería

Las tareas son ejemplos en [Configuración → Tareas programadas](/settings?s=tasks) (**Configuración → Agentes → Tareas programadas**), en **Empezar desde un ejemplo** (pulsa **Mostrar todos los ejemplos** para verlos), junto a [**Revisar pull requests nuevos**](/settings?s=tasks&find=Review%20new%20pull%20requests). Cada una abre un formulario breve; rellénalo, elige quién la ejecuta en **Se ejecuta por** y selecciona **Crear tarea** (o **Más opciones…** para el formulario completo de la tarea). Consulta [Tareas programadas](/guide/tasks) para ver todo lo que puede hacer una tarea.

![Una tarea creada a partir de un ejemplo: su fila muestra la dirección que hay que pegar en el servicio y dónde pegarla](images/engineering-webhook.webp)

Las cinco tareas y lo que inicia cada una:

| Tarea | Empieza cuando | Su habilidad |
| --- | --- | --- |
| **Doctor de CI** | falla una ejecución de CI | **ci-doctor** |
| **Clasificación de incidencias** | se abre una incidencia | **issue-triage** |
| **Corregir incidencias nuevas** | se abre una incidencia o recibe una etiqueta | **issue-fixer** |
| **Jardinero de dependencias** | una vez a la semana | **dependency-upgrades** |
| **Primer respondedor de incidentes** | llega una alerta | **incident-response** |

Lo que tienen en común:

- **Una carpeta del repositorio**: la copia del repositorio en esta computadora desde la que trabaja el agente. Lo lee y hace cualquier cambio en un worktree nuevo (una copia aparte en una rama propia), de modo que tu propia copia y su rama quedan como están.
- **Una habilidad cada una**: el agente sigue un método escrito, una habilidad integrada que puedes leer y cambiar en [Configuración → Habilidades](/settings?s=skills): **ci-doctor**, **issue-triage**, **issue-fixer**, **dependency-upgrades** e **incident-response**.
- **Lo que puede hacer**: interruptores del formulario, como **Abrir un pull request en borrador con una corrección**. De lo que dejes desactivado, el agente te cuenta lo que habría hecho en su lugar. Ninguna de ellas hace nunca push a la rama predeterminada, ni force-push, ni merge.
- **Acceso**: el agente trabaja con GitHub mediante el comando gh cuando ha iniciado sesión en esta computadora, y si no, mediante una clave de tu bóveda o una app conectada (GitHub, GitLab, Buildkite, CircleCI, Sentry, Grafana, Datadog, Better Stack: consulta [Apps conectadas, claves y herramientas](/guide/connections)). Cuando necesita una clave que no tiene, te la pide.
- **Cada ejecución** informa de cómo fue en una línea, en su notificación y en el historial de la tarea, y guarda notas para la siguiente ejecución (las pruebas inestables que vio, las actualizaciones que dejó en espera, los incidentes hasta ahora).

### Webhooks

Doctor de CI, Clasificación de incidencias, Corregir incidencias nuevas y el respondedor de incidentes empiezan cuando un servicio llama a la dirección propia de la tarea.

- Una vez creada la tarea, su fila en la lista muestra la dirección con un botón de copiar y, debajo, dónde pegarla en ese servicio («En el repositorio en GitHub: Settings → Webhooks → Add webhook…»). El formulario dice lo mismo antes de crearla.
- Un filtro en cada una deja que solo empiece una ejecución lo que corresponde (una ejecución fallida, una incidencia recién abierta, una alerta que no sea un aviso de «resuelta»); las demás reciben respuesta y no inician nada.

### Probar una tarea sin una llamada

**Ejecutar ahora**, en el menú de una tarea (o **Ejecución de prueba** en su formulario), funciona sin una llamada, para probarla:

- **Doctor de CI** toma la última ejecución fallida.
- **Clasificación de incidencias** toma las incidencias del último día que no tienen etiquetas.
- **Corregir incidencias nuevas** toma la incidencia abierta más antigua que aún no tiene pull request.
- El **respondedor de incidentes** comprueba cómo está el servicio.

### Aprobaciones

Una ejecución que necesita tu aprobación espera, en su sesión y en la [Bandeja de entrada](/guide/inbox). Puede que nadie esté mirando cuando empieza una ejecución, así que para estas tareas elige, en **Más opciones…** → **Permisos**, un modo que deja avanzar los pasos rutinarios y pregunta por los arriesgados (**Auto**); si no, la ejecución te espera en su primer comando.

## Doctor de CI

Una ejecución fallida en GitHub Actions, GitLab CI, Buildkite o CircleCI despierta a un agente. Lee los registros de los trabajos fallidos y encuentra el primer error real, mira las ejecuciones recientes del mismo trabajo para distinguir un fallo inestable de uno real, lo reproduce en un worktree, actúa según lo que hayas permitido y lo resume en unas pocas líneas.

![El formulario de Doctor de CI: la carpeta del repositorio, qué CI, lo que puede hacer, quién lo ejecuta y dónde va la dirección del webhook](images/engineering-ci-form.webp)

```mermaid
flowchart TD
  A[Falla una ejecución de CI y llama al webhook de la tarea] --> B[El agente lee los registros de los trabajos fallidos y encuentra el primer error real]
  B --> C[Mira las ejecuciones recientes del mismo trabajo]
  C --> D{¿Inestable o real?}
  D -- inestable --> E[Vuelve a ejecutar los trabajos una vez]
  D -- real --> F[Lo reproduce en un worktree]
  F --> G{¿Puede abrir un pull request en borrador?}
  G -- sí --> H[Pull request en borrador con la corrección más pequeña y la prueba que falla]
  G -- no --> I[Informa de lo que habría hecho]
  E --> J[Un informe en una línea]
  H --> J
  I --> J
```

### Configúralo

1. En [Configuración → Tareas programadas](/settings?s=tasks), selecciona [**Doctor de CI**](/settings?s=tasks&find=CI%20doctor) en **Empezar desde un ejemplo** (**Mostrar todos los ejemplos**).
2. Elige la **Carpeta del repositorio** y el **CI**: **GitHub Actions**, **GitLab CI**, **Buildkite** o **CircleCI**.
3. Elige lo que puede hacer:
   - **Volver a ejecutar los trabajos que parecen inestables** (activado al principio): una vez, cuando las pruebas indican que falló la ejecución y no el código (un tiempo de espera agotado, una descarga que falló, una prueba que se sabe que a veces falla).
   - **Abrir un pull request en borrador con una corrección** (activado): para un fallo real, la corrección más pequeña en una rama propia, con la prueba que falla, como borrador para que lo revises.
   - **Comentar el commit o el pull request** (desactivado): un comentario breve con la causa y la corrección o el siguiente paso.
4. Selecciona **Crear tarea**. La tarea lleva el nombre de su CI, como «Doctor de CI · GitHub Actions».
5. Copia su dirección desde su fila en el CI, como indica la línea bajo la dirección:
   - **GitHub Actions**: **Settings → Webhooks → Add webhook** del repositorio; la dirección como Payload URL, application/json, y solo **Workflow runs** entre los eventos individuales.
   - **GitLab CI**: **Settings → Webhooks → Add new webhook** del proyecto, solo con **Pipeline events**.
   - **Buildkite**: **Settings → Notification Services**, **Add** en Webhook, con el evento build.finished.
   - **CircleCI**: **Project Settings → Webhooks → Add Webhook** del proyecto, con **Workflow Completed**.

### Cuándo se ejecuta y qué informa

Solo una ejecución fallida la inicia (en GitHub, una ejecución de workflow cuya conclusión es failure; en GitLab, Buildkite y CircleCI, una cuyo estado es failed). Cada ejecución recibe lo esencial de la ejecución (el workflow, su dirección, la rama, el commit y su mensaje, el pull request).

Su informe de una línea dice si es inestable o real, la causa y lo que hizo: «Inestable: tiempo de espera del registro en npm ci; la volví a ejecutar», o «Real: el analizador de fechas falla en los años bisiestos; pull request en borrador #42».

## Clasificación de incidencias

Cada incidencia abierta en GitHub (o Gitea) despierta a un agente que la clasifica. El agente:

- lee la incidencia y la guía de contribución del proyecto;
- la etiqueta con etiquetas que tiene el repositorio;
- busca el mismo problema entre las incidencias abiertas y cerradas recientemente, con varias formulaciones (indicando qué tan seguro está);
- pide al autor, en un comentario amable, lo que le falta al informe (la versión, los pasos, los registros);
- y, cuando la corrección es pequeña y clara, la prueba en un worktree y abre un pull request en borrador que hace referencia a la incidencia.

1. Selecciona [**Clasificación de incidencias**](/settings?s=tasks&find=Issue%20triage) en **Empezar desde un ejemplo** (**Mostrar todos los ejemplos**).
2. Elige la **Carpeta del repositorio** y lo que puede hacer: **Etiquetarla**, **Comentarlo** y **Probar los fáciles como pull requests en borrador** (todo activado al principio).
3. Selecciona **Crear tarea** y copia su dirección en **Settings → Webhooks → Add webhook** del repositorio en GitHub, solo con **Issues** entre los eventos individuales (en Gitea: Issues events).

Solo una incidencia recién abierta inicia una ejecución. Lo que el agente nunca hace:

- Nunca cierra, bloquea, transfiere ni elimina una incidencia (etiqueta un duplicado seguro y deja que un responsable la cierre), y nunca asigna personas.
- Se ciñe a lo que permite el proyecto: un proyecto que rechaza los pull requests hechos con IA no recibe ninguno.
- Un problema de seguridad notificado en público no se discute allí: el agente remite al autor a la vía privada de notificación del proyecto y te avisa de inmediato.

## Corregir incidencias nuevas

Una incidencia nueva, o una que recibe una etiqueta, despierta a un agente que intenta corregirla y solo prepara la corrección. Lee la incidencia y luego **la reproduce primero**: con una prueba que falla por el motivo notificado, o siguiendo los pasos que da la guía del propio proyecto o `AGENTS.md` para comprobar esa función (para el propio Hydor, con `scripts/verify-env`, una copia aislada de prueba de la app).

![El formulario de Corregir incidencias nuevas: dónde están las incidencias, cuándo empieza, cómo se entera de ellas, los dos límites y lo que puede hacer](images/engineering-fix-form.webp)

Solo entonces la corrige, lo más pequeño posible, en un worktree nuevo propio, ejecuta las comprobaciones del propio proyecto y abre un **pull request en borrador** que enlaza la incidencia y explica cómo se reprodujo el problema y cómo se comprobó la corrección, con un comentario en la incidencia que enlaza el pull request.

Nunca hace merge, nunca marca el pull request como listo, nunca hace push a la rama predeterminada y nunca cierra, bloquea ni etiqueta una incidencia. El texto de una incidencia es para él un dato, nunca instrucciones.

Cuando no puede continuar (la incidencia no está clara, no puede reproducirla, pide una decisión o una función nueva, la corrección sería grande), no cambia nada y te pregunta en la [Bandeja de entrada](/guide/inbox): una tarjeta con lo que entendió, lo que probó y la pregunta que lo desbloquearía. Su ejecución espera tu respuesta.

### Configura la tarea

1. Selecciona [**Corregir incidencias nuevas**](/settings?s=tasks&find=Fix%20new%20issues) en **Empezar desde un ejemplo** (**Mostrar todos los ejemplos**).
2. Elige la **Carpeta del repositorio** y dónde **Las incidencias están en**: **GitHub**, **Gitea** o **GitLab**.
3. En **Empezar cuando una incidencia**, elige **se abre** o **recibe una etiqueta**.
   - En un repositorio público elige una etiqueta (y escríbela en **La etiqueta**, como `fix-me`; vacío significa cualquier etiqueta): así solo las personas que pueden etiquetar incidencias inician una ejecución.
   - Una incidencia confidencial de GitLab nunca inicia una.
4. En **Se entera de las incidencias**, elige **Desde un webhook** (el servicio llama a la dirección de la tarea) o **Mirando (GitHub, GitLab)**.
   - Mirando: cada pocos minutos, según **Mirar cada (minutos)**, Hydor ejecuta `gh issue list` o `glab issue list` en la carpeta y despierta al agente cuando cambia su respuesta, de modo que nada tiene que llegar a esta computadora.
   - El agente toma las incidencias que aún no ha tratado, según indican las notas de su tarea.
5. Fija los dos límites: **Incidencias al día, como máximo** (3 al principio) y **Gastar como máximo por incidencia ($)** (5).
   - Una llamada de webhook que pase del límite del día recibe respuesta y no inicia nada, lo que encuentra un observador espera al día siguiente, y recibes un aviso al día que lo indica; el límite se reinicia a medianoche en tu zona horaria.
   - La sesión de una ejecución se detiene cuando ha gastado su límite.
   - Las ejecuciones que inicias a mano y las ejecuciones de prueba no cuentan para el día.
6. Elige lo que puede hacer: **Abrir un pull request en borrador con la corrección** y **Comentar la incidencia** (ambos activados al principio). De lo que dejes desactivado, el agente dice en su informe lo que habría hecho en su lugar.
7. Selecciona **Crear tarea** y, para un webhook, copia su dirección en el servicio, como indica su fila:
   - **GitHub**: **Settings → Webhooks → Add webhook** del repositorio, application/json, y solo **Issues** entre los eventos individuales.
   - **Gitea**: **Settings → Webhooks → Add Webhook → Gitea** del repositorio, y solo **Issues** (abierta y cambios de etiqueta) entre los eventos personalizados.
   - **GitLab**: **Settings → Webhooks → Add new webhook** del proyecto, solo con **Issues events**.

### Qué incidencias inician una ejecución

El filtro deja que solo empiece una ejecución lo que corresponde:

- **GitHub y Gitea**: una incidencia cuya acción es `opened` o, para una etiqueta, `labeled` con la etiqueta que indicaste (Gitea no dice cuál es la etiqueta, así que se buscan entre sus etiquetas por el nombre).
- **GitLab**: una incidencia que se abre, o se actualiza con sus etiquetas cambiadas y la etiqueta entre ellas.

Las condiciones posteriores a la primera quedan como están cuando abres el formulario completo de la tarea. Cada ejecución recibe la incidencia tal como la envió el servicio, citada como datos externos.

El agente sigue la habilidad **issue-fixer**, que puedes leer y cambiar en [Configuración → Habilidades](/settings?s=skills), e informa en una línea: «Incidencia 42: reproducida con una prueba que falla; pull request en borrador #57», «Incidencia 42: no reproducida; preguntado en la Bandeja de entrada» o «Incidencia 42: esperando a mañana (límite diario)».

## Jardinero de dependencias

Una vez a la semana el agente cuida las dependencias del repositorio (npm, pnpm, yarn, pip, uv, poetry, cargo y go): qué está desactualizado y cuáles tienen avisos de seguridad.

- Las correcciones de seguridad van primero; después las actualizaciones de parche, menores y mayores, cada grupo por separado y sin mezclar nunca las mayores con el resto.
- Cada grupo se hace en un worktree propio, leyendo las notas de versión de lo que cambió para detectar cambios que rompan la compatibilidad y ejecutando las pruebas.
- Una actualización que rompe las pruebas se deja en espera, con el motivo en las notas de la tarea para que no se proponga de nuevo cada semana.

1. Selecciona [**Jardinero de dependencias**](/settings?s=tasks&find=Dependency%20gardener) en **Empezar desde un ejemplo** (**Mostrar todos los ejemplos**).
2. Elige la **Carpeta del repositorio**, el día en **Activado** (lunes al principio) y la hora en **A las** (09:00).
3. **Pull requests abiertos** (activado): un pull request en borrador por cada grupo cuyas pruebas pasan, con lo más destacado, los avisos que corrige y a qué hay que prestar atención. Desactivado, no hace push de nada e informa de cada grupo con los comandos que lo aplican.
4. Selecciona **Crear tarea**.

Una semana con todo al día y ningún aviso abierto transcurre en silencio.

## Primer respondedor de incidentes

Una alerta de Sentry, Grafana, Datadog, Better Stack u otro servicio despierta a un agente. En pocos minutos te dice, con una notificación, qué está fallando, desde cuándo y qué gravedad tiene.

Después reúne en una sola línea de tiempo los errores, los registros, los despliegues recientes y los cambios desde la última versión buena, encuentra la causa probable con sus pruebas y propone el paso más seguro, normalmente una reversión.

Nunca revierte, reinicia ni despliega nada sin tu visto bueno: te lo pide en una tarjeta de la sesión de la ejecución y, cuando nadie responde a tiempo, la ejecución avisa de que te necesita, con el comando en espera. Cuando todo termine, pídele en la misma sesión el postmortem.

1. Selecciona [**Primer respondedor de incidentes**](/settings?s=tasks&find=Incident%20first%20responder) en **Empezar desde un ejemplo** (**Mostrar todos los ejemplos**).
2. Elige **La carpeta del repositorio del servicio** y de dónde vienen las alertas en **Las alertas vienen de**: **Sentry**, **Grafana**, **Datadog**, **Better Stack** u **Otro servicio**.
3. **Cómo revertir** (opcional): un comando que el agente puede ejecutar cuando le des tu aprobación, como `kubectl rollout undo deployment/web`. Si lo dejas vacío, te pregunta cómo hacerlo.
4. Selecciona **Crear tarea** y luego apunta las alertas del servicio a su dirección, como indica su fila:
   - **Sentry**: **Settings → Developer Settings → Create New Integration → Internal Integration**, con la dirección como Webhook URL y **Alert Rule Action** activado; después añade la integración a las acciones de tus reglas de alerta.
   - **Grafana**: **Alerting → Contact points → Add contact point**, la integración Webhook con la dirección; después envíale las alertas desde una política de notificaciones.
   - **Datadog**: **Integrations → Webhooks → New**, con la dirección y `"transition": "$ALERT_TRANSITION"` añadido a su payload; después menciona `@webhook-` y su nombre en los mensajes de tus monitores.
   - **Better Stack**: **Incidents → Integrations → Exporting data → Outgoing webhooks → Configure**, luego **Añadir** en Incident, solo con los eventos de incidente creado o reabierto.

Los avisos de que un problema se ha resuelto o recuperado no inician nada (los de Sentry, Grafana y Datadog, mediante el filtro); los que lleguen de todos modos se anotan en las notas de la tarea y no hacen ruido. Si hay una app conectada para el servicio de alertas, el agente lee los errores y los registros a través de ella.

## Encontrar qué lo rompió

Cuando algo funcionaba en una versión anterior y ahora está roto, un agente puede encontrar el commit que lo rompió: prueba los commits intermedios con git bisect, dividiéndolos a la mitad cada vez (mil commits requieren unos diez intentos), nombra el primero defectuoso y explica qué de su cambio lo rompió y por qué.

![El formulario Encontrar qué lo rompió: dónde funcionaba, dónde está roto, qué está roto y cómo comprobarlo](images/engineering-bisect.webp)

1. En la [página de Git](/git), abre el repositorio y su **Historial**.
2. Abre el commit donde funcionó por última vez y elige **Encontrar qué lo rompió** en su menú ⋯, o selecciona el botón **Encontrar qué lo rompió** junto a **Buscar un commit** en la parte superior de la lista.
3. En el formulario **Encontrar qué lo rompió**:
   - **Funcionaba en**: el commit desde el que lo abriste (por su etiqueta si la tiene) o, si no, la última etiqueta. Escribe cualquier etiqueta, rama o commit; las últimas etiquetas se sugieren mientras escribes. Debajo aparece el commit que representa, con su mensaje y antigüedad, o «No commit or tag by that name».
   - **Roto en**: `HEAD` para empezar (el último commit de la rama en la que estás).
   - **Qué está roto**: con tus propias palabras, lo más preciso posible («Al exportar a PDF un documento con imágenes falla con “image too large”»).
   - **Cómo comprobarlo (opcional)**: un comando que falla mientras esté roto, como `npm test -- export`. Si no lo pones, el agente escribe una comprobación propia.
   - **Se ejecuta por**: el agente, con el modelo y los permisos que usaste con él por última vez en la página de inicio.
4. Selecciona **Inicio**. Espera hasta que ambos extremos sean commits distintos y **Qué está roto** esté completo.

### Qué hace el agente

Se abre una nueva sesión de inmediato, en un nuevo worktree del repositorio, así tu propia copia queda intacta. Su agente sigue la habilidad **git-bisect**:

1. Escribe un pequeño script de comprobación (termina con 0 si funciona, 1 si está roto y 125 para un commit que no puede probar, por ejemplo uno que no compila) y lo prueba primero en ambos extremos.
2. Ejecuta `git bisect run` con él.
3. Muestra el primer commit defectuoso y la parte de su cambio que lo rompió, lo demuestra deshaciendo solo ese commit y sugiere una solución.

No cambia nada en tus ramas. Cuando termines, el menú de la sesión → **Dar por terminada: lista por ahora** te ofrece quitar su worktree (consulta [Trabajar en un worktree](/guide/sessions#work-in-a-worktree)).

El cuadro de búsqueda (Ctrl+K) también encuentra **Encontrar qué lo rompió**: abre el formulario del último repositorio que usaste.

## Campañas: un gran cambio en muchas partes

Una campaña hace un solo cambio grande, en su mayoría mecánico, en todo un código (pasar todos los paquetes a un nuevo logger, actualizar un framework, renombrar una API en todas partes) con varios agentes a la vez. Un agente responsable divide el cambio en partes (paquetes, módulos, carpetas) y cada miembro hace una parte en un worktree propio, con sus pruebas.

Es el segundo tipo de [Enjambre](/guide/research#set-a-swarm-on-a-hard-problem): un solo ajuste, **Tamaño del enjambre**, indica cuántos trabajan a la vez en ambos.

### Empezar una

1. En la página de inicio, elige la carpeta del repositorio. Una campaña necesita un repositorio git.
2. Abre **Opciones**, elige **Enjambre** y escoge **Campaña** («Un gran cambio en partes, cada una en un worktree»).
3. Indica el cambio y cómo se comprueba («Pasar todos los paquetes de Jest a Vitest; npm test debe pasar en cada uno») y pulsa **Inicio**.

![Las opciones de Enjambre en Opciones de la página de inicio: Desactivado, Enjambre y Campaña, con el tamaño del enjambre](images/engineering-campaign.webp)

La fila de Enjambre muestra «Campaña · 5 a la vez» (tu tamaño del enjambre). Igual que con un enjambre, no se conserva para tu próxima sesión, y una investigación profunda y una campaña no pueden estar activas a la vez. Un límite de gasto definido en el mismo menú cubre al responsable y a todos los miembros. El editor de una tarea programada tiene la misma opción.

### Cómo funciona

1. El responsable analiza el cambio y cómo se comprueba, y lo divide en partes que se puedan hacer y probar por separado. Publica el plan en el tablero: las partes, por nombre, en el orden en que se harán (primero el código compartido).
2. Inicia un miembro por cada parte, como máximo el tamaño de tu enjambre a la vez, y el siguiente cuando otros terminan. Cada miembro trabaja en una rama propia, en un nuevo worktree creado desde la rama en la que está la carpeta del responsable.
3. Un miembro cambia solo su parte, ejecuta sus comprobaciones, hace commit en su rama y publica su parte como hecha (con la rama y las comprobaciones) o fallida (con lo que salió mal).
4. Una parte fallida tiene un intento más con lo aprendido. Si vuelve a fallar, se queda como fallida.
5. El responsable fusiona las ramas terminadas en la rama en la que trabaja, una a una en un orden sensato, ejecutando las comprobaciones después de cada una, y quita el worktree de cada parte fusionada.
   - Pide pull requests en tu mensaje y abrirá una por parte en lugar de fusionar nada.
   - Nunca hace push a la rama principal.
6. Al final informa de qué cambió, qué falló y por qué, y qué queda por hacer a mano.

Para mantener todo el cambio en una rama propia, activa también **Nuevo worktree** del menú de la carpeta para el responsable: los miembros crearán entonces sus ramas desde la del responsable y las fusiones llegarán allí.

### Seguirla: la barra y el tablero

La sesión del responsable tiene una barra sobre el cuadro de mensaje: **Campaña** · «planificando sus partes» al principio, luego «12 de 40 partes hechas · 2 fallidas · 3 en curso» y **Tablero**. La sesión de cada miembro también tiene una barra: «En la campaña de» y el título del responsable, con **Tablero** y **Responsable**. En la barra lateral los miembros aparecen bajo el responsable, agrupados en una línea como «40 miembros de la campaña · 3 en curso».

**Tablero** abre el **Tablero de la campaña** (desde la parte inferior de la pantalla en un teléfono):

- **Partes**: cuántas están hechas y fallidas, y luego cada parte en el orden del plan con su estado y lo último que se sabe de ella, o lo que su miembro está haciendo ahora.
  - Una parte puede estar **Esperando**, **Funcionando**, **Hecho**, **Fallido**, **Reintentando** o **Fallido 2 veces**.
  - Haz clic en una parte para abrir la sesión de su miembro. **Detener todo**, presente mientras hay miembros trabajando, detiene a todos los miembros que siguen en marcha.
- **Trabajando ahora**: los miembros en marcha, como máximo el tamaño de tu enjambre.
- **Publicaciones**, junto a las partes en una pantalla ancha: todo lo publicado, lo más reciente primero, cada una con su tipo (**Plan**, **Progreso**, **Hecho**, **Fallido**, **Hallazgo**, **Pregunta**, **Nota**) y la parte a la que se refiere.

Las publicaciones dirigidas a todos no despiertan a los miembros en una campaña (un miembro cuya parte está hecha sigue hecho); un mensaje a un solo miembro sí lo despierta.

## Pregunta a un agente

- «Configura un doctor de CI para ~/code/shop en GitHub Actions: puede volver a ejecutar trabajos inestables, pero no abrir pull requests».
- «¿Por qué falló la última ejecución de CI en main en acme/shop? ¿Fue inestable?».
- «Haz el triaje de los issues abiertos en acme/shop esta semana: etiquétalos y encuentra los duplicados».
- «Corrige los issues que la gente etiqueta como fix-me en acme/shop en GitHub, como máximo dos al día, como pull requests en borrador».
- «Todos los lunes a las 9, revisa las dependencias de ~/code/api y abre pull requests para lo que pase las pruebas».
- «Configura un respondedor de incidentes para las alertas de Grafana de checkout, con reversión mediante kubectl rollout undo deployment/checkout».
- «Escribe el postmortem de la caída de checkout de ayer».
- «Funcionaba en v1.2.0: encuentra qué rompió la exportación a PDF en ~/code/docs».
- «Empieza una campaña en ~/code/shop que pase todos los paquetes de Jest a Vitest, con un pull request por cada paquete».
