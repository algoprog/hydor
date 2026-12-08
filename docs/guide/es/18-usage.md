# Uso, límites y costos

Claude Code, Codex, Grok Build y Antigravity CLI (con tu plan de Google AI) funcionan con planes que tienen límites de uso, y cada llamada a un modelo tiene un precio. Este tema muestra dónde ver cuánto has usado de cada plan y cuándo se restablece, qué pasa al llegar a un límite (y cómo hacer que las sesiones continúen solas), qué hicieron los agentes a lo largo del tiempo y cómo la app estima los costos, incluidos los precios que defines tú.

![Uso: cuánto has usado de cada plan y cuándo se restablece](images/usage.webp)

## Abrir la página de Uso

Abre **Uso** en la barra de iconos (en un teléfono, abre primero la barra lateral). Una barra delgada bajo el icono de Uso muestra de un vistazo cuánto te queda en todas tus suscripciones de pago de Claude Code, Codex, Grok Build y Antigravity CLI.

- Cada suscripción se cuenta por el límite al que está más cerca. Si solo tienes suscripciones gratuitas, cuenta esas, y si no tienes ninguna, no se muestra.
- Se pone en rojo cuando no queda nada.
- Pasa el cursor por encima para ver lo que le queda a cada suscripción. Antigravity CLI cuenta según su última lectura.

La [página de Uso](/usage) tiene tres pestañas:

- **Límites** (`/usage`): cuánto queda de cada plan y cuándo se restablece.
- **Actividad** (`/stats`): líneas cambiadas, tokens y sesiones a lo largo del tiempo.
- **Arena** (`/arena`): qué modelos ganan en tus propias tareas.

### Cada cuánto se leen los números

La app lee tu uso al abrir la página y cada cinco minutos mientras la app está abierta. En la pestaña **Límites**, **Actualizar** lo vuelve a leer ahora. Entre una lectura y otra, cada tarjeta también muestra lo último que las sesiones de esa cuenta supieron del proveedor, así que un límite que una sesión acaba de alcanzar aparece de inmediato en su tarjeta.

- **Grok Build**: su uso se lee de su agente con unos minutos de diferencia, y **Actualizar** también lo lee al instante.
- **Antigravity CLI**: se lee al abrir la pestaña **Límites** (de nuevo tras dos minutos), con **Actualizar** y justo después de iniciar sesión, nunca según un reloj: Google pide a las apps que no lean sus planes por su cuenta. Su tarjeta indica hace cuánto fue, y un límite cuyo restablecimiento ya pasó se muestra como sin usar.
- **Dos o más cuentas de un agente**: la app también las lee al iniciarse, y cuando una sesión empieza o recibe un mensaje y los números están desactualizados.

## Leer los límites de un plan

La pestaña **Límites** tiene una tarjeta para Claude Code, una para Codex, una para Grok Build y una para Antigravity CLI (una vez configurados: con la sesión iniciada en Cuentas, o añadidos en [Configuración → Agentes → Más agentes](/settings?s=agents)), y una por cada cuenta que añadiste en [Configuración → Agentes → Cuentas](/settings?s=accounts).

![La pestaña Límites: las tarjetas de Claude Code y Codex, cada una con sus límites, barras y horas de restablecimiento, y el uso adicional, los restablecimientos de límite, las superficies y los tokens diarios](images/usage-limits.webp)

La cuenta propia de un programa no tiene tarjeta mientras tiene la sesión cerrada y el programa tiene una cuenta añadida: las sesiones usan esa. En una pantalla ancha las tarjetas se colocan de dos en dos por fila; en un teléfono, una debajo de otra.

Cada tarjeta muestra el correo y el plan de la cuenta, hace cuánto se leyeron los números y una fila por límite (una ventana de tiempo con un tope de uso). Cada fila indica el porcentaje usado, una barra, el porcentaje restante y cuándo se restablece («se restablece en 2 h 15 min»; pasa el cursor para ver la hora exacta). Aparece una señal de advertencia al llegar al 90 % o más.

Las filas cambian según el agente:

- **Claude Code**: **Current session (5 h)**, **Weekly · all models** y límites semanales para un solo modelo, como **Weekly · Sonnet only**.
- **Codex**: **5-hour window**, **Semanal** o ventanas de otras duraciones. Cuando Codex tiene varios límites, cada fila empieza con el nombre del límite.
- **Grok Build**: cuánto del uso del plan ha consumido el período, **Semanal** por lo general (o **Mensual** o **Diario**, según el período de tu plan), con la fecha de restablecimiento.
  - Los números son los propios de Grok. La tarjeta también indica el plan (SuperGrok Heavy, por ejemplo).
  - La cuenta propia de Grok Build tiene su tarjeta, y cada cuenta de Grok que añadiste tiene la suya.
- **Antigravity CLI**: **5 hours · Gemini models** y **Weekly · Gemini models**, y los mismos dos para **Claude and GPT models**, que tienen límites propios en los planes de Google.
  - Sus planes Google AI Pro y Ultra se renuevan cada cinco horas hasta un límite semanal; Free y Plus tienen un límite semanal.
  - Los números son los de Google, obtenidos del comando `/usage` de Antigravity CLI, que no ejecuta ningún turno y no consume nada del plan.
  - La tarjeta también indica el plan (Google AI Pro, por ejemplo) una vez que se ha abierto una sesión.

### Más en una tarjeta

Según el plan, la tarjeta también muestra:

- **Uso adicional** (Claude): si el uso de pago más allá de los límites del plan está activado y cuánto de su límite mensual se ha gastado.
- **Créditos** (Codex, Grok Build, Antigravity CLI): tu saldo de créditos, o «Ilimitado».
  - En Grok Build es su saldo prepagado en dólares; en Antigravity CLI, los créditos de Google AI que quedan.
- **Pago por uso** (Grok Build): cuando el plan lo tiene activado, lo que gastaste este mes frente a su tope («$12.00 de $50.00 este mes»).
- **Restablecimientos de límite**: restablecimientos que puedes usar ahora (consulta [Usar un restablecimiento de límite](#use-a-limit-reset)).
- **Esta semana por superficie** (Claude): cómo se reparte el uso de esta semana entre los lugares donde usas Claude.
- **Tokens por día** (Codex): un gráfico de los últimos 30 días, con tu total acumulado. Un token es un fragmento de palabra; los modelos cuentan en tokens lo que leen y escriben.

### Cuando algo falla

La tarjeta lo indica:

- «No has iniciado sesión.» con **Inicia sesión en Configuración**, cuando la cuenta tiene la sesión cerrada.
- «No se informan límites de uso para este plan».
- Un error con **Revisa el inicio de sesión en Configuración**.
- «Se muestran los últimos números conocidos: …» cuando la última lectura falló.
- Para Antigravity CLI, «Google te pide verificar esta cuenta antes de que Antigravity CLI vuelva a funcionar.» con **Verifica tu cuenta**, que abre la página de Google para verificarla, y **Comprobar de nuevo**, que vuelve a leer el plan una vez que lo has hecho.

## Qué pasa al llegar a un límite

Cuando se agota el uso de un plan, el turno del agente se detiene. Un aviso indica de quién es el límite alcanzado, cuál es y cuándo se restablece.

En Grok Build eso significa que se agotó el límite de su plan sin que queden créditos prepagados ni pago por uso (el aviso dice «Límite semanal», o «Límite de gasto» cuando lo que se agotó es ese tope). Un límite de frecuencia corto (una ráfaga de solicitudes) no cuenta, y pasa solo.

![El aviso en la página de inicio: Has alcanzado el límite de uso de Claude Code, cuál es, cuándo se restablece y Usar un restablecimiento](images/usage-limit-hit.webp)

Lo que dice el aviso depende de tus cuentas de ese agente (las cuentas con la sesión cerrada no cuentan):

| Tus cuentas | Lo que dice el aviso |
| --- | --- |
| Una cuenta con sesión iniciada | «Has alcanzado el límite de uso de Claude Code» (o de Codex, Grok Build o Antigravity CLI) |
| Varias, ninguna tiene uso disponible | «Todas tus cuentas de Claude Code han alcanzado su límite de uso» |
| Varias, otra aún tiene algo | La cuenta por su nombre o correo: «Work ha alcanzado su límite de uso» |

El aviso aparece:

- en la página de inicio, sobre el cuadro de mensaje, para el agente (y la cuenta) que elegiste; en **Automático**, solo cuando todas las cuentas con sesión iniciada están en su límite, y sobre la que se recupera primero;
- en una sesión, sobre el cuadro de mensaje;
- en la tarjeta de ese plan en la página de Uso.

El aviso ofrece lo que puedes hacer:

- **Reanudar al restablecer** (en una sesión, mientras **Reanudar tras los límites de uso** está desactivado): la sesión continúa sola un minuto después de que se restablezca el límite, con el mensaje «Continúa donde lo dejaste.» Entonces el aviso dice «Esta sesión continúa sola cuando se restablezca», con **Cancelar**.
- **Usar un restablecimiento**, cuando la cuenta tiene un restablecimiento de límite que puedes usar ahora («2 restablecimientos disponibles»).

Cuando el uso ya volvió pero una sesión aún debe continuar, el aviso dice «Continúa sola en …», con **Cancelar**.

### Antigravity CLI en su límite

Antigravity CLI indica su límite de la misma manera. Cuando se agota su cuota («Individual quota reached… Resets in 2h39m52s»), el turno se detiene, y el aviso dice que alcanzó su límite de uso y cuándo se restablece.

- Como los demás, continúa solo después del restablecimiento cuando **Reanudar tras los límites de uso** está activado, o a la hora que fijes con **Reanudar al restablecer**.
- Tiene un único inicio de sesión, así que **Cambiar de cuenta en un límite** nunca lo cambia.
- El aviso también te dice cuándo los créditos de Google AI se están agotando («AI credits»).

### Qué intenta la app, en orden

Cuál de estas cosas ocurre depende de los ajustes de la siguiente sección:

```mermaid
flowchart TD
  A[Un plan se queda sin uso] --> B[El turno se detiene y aparece un aviso]
  B --> C{¿Otra cuenta del agente tiene uso disponible?}
  C -- sí, y Cambiar de cuenta en un límite está activado --> D[La sesión continúa con esa cuenta]
  C -- no --> E{¿Claude Code con Usar crédito de API en un límite activado?}
  E -- sí --> F[La sesión continúa, facturada a tu clave de API]
  E -- no --> G{¿Reanudar tras los límites de uso activado, o se pulsó Reanudar al restablecer?}
  G -- sí --> H[La sesión continúa un minuto después del restablecimiento]
  G -- no --> I[La sesión te espera: Usar un restablecimiento, o envía un mensaje]
```

## Continuar sesiones automáticamente tras un límite

Para que toda sesión que alcance un límite continúe sola, abre [Configuración → App → General](/settings?s=general&find=Resume%20after%20usage%20limits) y activa **Reanudar tras los límites de uso** (cuando un turno se detiene porque se agotó el uso de un plan, la sesión continúa sola un minuto después de que se restablezca el límite). Está desactivado hasta que lo actives. Funciona aunque no haya ningún navegador abierto, y se aplica a todos los agentes con un plan: Claude Code, Codex, Grok Build y Antigravity CLI.

Con la opción activada, una sesión no muestra ninguna advertencia cuando un límite la detiene. Una línea sobre el cuadro de mensaje indica de quién es el límite alcanzado (como hace el aviso), cuál y «Continúa sola en …», con **Usar un restablecimiento** cuando la cuenta tiene uno, y **Cancelar**.

![Una sesión detenida por el límite: de quién es el límite, cuál, y Continúa sola en 1 h 32 min, con Usar un restablecimiento y Cancelar](images/usage-resume.webp)

### Cómo funcionan los tiempos

Esto se aplica tanto con el interruptor como con **Reanudar al restablecer**.

- **Cuándo continúa.** La sesión debe continuar un minuto después de que se restablezca el límite, según lo último que informó el proveedor.
  - La app lee el uso de vez en cuando mientras una sesión espera, con más frecuencia a medida que se acerca el restablecimiento, y cambia la hora si el proveedor mueve el restablecimiento.
- **Si el límite se levanta antes** (usaste un restablecimiento o iniciaste sesión con otra cuenta), la sesión continúa de inmediato.
  - Si ya se había continuado así en los últimos 15 minutos y volvió a alcanzar el límite, lo intenta de nuevo cuando pasen esos 15 minutos (o en el restablecimiento, si llega antes), y el aviso indica cuándo.
  - Usar un restablecimiento de límite la continúa al instante.
- **Solo se continúa un turno que el límite realmente detuvo**, no uno que terminó justo cuando el uso del plan llegó al 100 %.
- **Una continuación planificada se descarta** cuando la sesión sigue sin ella: envías un mensaje, pulsas **Detener** o un turno se completa con normalidad.
  - Un turno que el agente inicia por su cuenta mientras espera (cuando una tarea en segundo plano o un subagente propio se detiene en el mismo límite) no la descarta.
  - Una sesión que detuviste con **Detener** nunca se continúa sola, aunque el error del límite haya llegado primero, hasta que le envíes un mensaje.
- **Cancelar** en el aviso detiene una continuación planificada.

### Continuar con otra cuenta en su lugar

Con más de una cuenta para el agente (Claude Code, Codex o Grok Build), [**Cambiar de cuenta en un límite**](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) continúa la sesión de inmediato con otra cuenta, y solo espera cuando todas las cuentas están en su límite (consulta [Agentes, cuentas y modelos](/guide/agents-models#use-all-your-accounts-switch-at-a-limit)).

Para Claude Code, [**Usar crédito de API en un límite**](/settings?s=accounts&find=Use%20API%20credit%20at%20a%20limit) puede continuarla entonces, facturada a una clave de API de Anthropic que hayas guardado, en vez de esperar (consulta [Usar crédito de API cuando todas las cuentas están en su límite](/guide/agents-models#use-api-credit-when-every-account-is-at-its-limit)).

## Usar un restablecimiento de límite

Algunos planes te dan restablecimientos de límite: créditos de restablecimiento de Codex y concesiones de restablecimiento de Claude (Grok Build no tiene). Usar uno borra ahora los límites de uso del plan en lugar de esperar a que se restablezcan.

Cada tarjeta los lista en **Restablecimientos de límite**, con cuántos tienes. Cada restablecimiento muestra:

- su nombre (y cuántos usos le quedan);
- «Caduca en …» (en color de advertencia cuando falta menos de un día) o «No caduca»;
- notas como «Funciona una vez que alcanzas un límite» o «Aún no se puede usar».

Un restablecimiento que otro límite retiene indica cuál, y cuándo se levanta: «Bloqueado mientras tu límite semanal esté agotado (se podrá usar en …)». Algunos restablecimientos de Claude borran solo una parte de tu asignación, así que no se pueden usar mientras tu límite semanal esté agotado; pasan a ser utilizables cuando este se restablece. Cuando no hay ninguno: «No hay restablecimientos de límite ahora», con la fecha del siguiente, si el plan la indica.

La app revisa los restablecimientos de una cuenta de Claude cada diez minutos aproximadamente, ya que Anthropic rechaza las consultas más frecuentes, y entre una revisión y otra muestra la última lista leída, incluso después de reiniciar la app. Por eso un restablecimiento puede tardar unos minutos en aparecer como utilizable. Uno que usas sale de la lista de inmediato.

1. Haz clic en **Usar** junto a un restablecimiento, o en **Usar un restablecimiento** en un aviso de límite (toma el primer restablecimiento de la lista que funcione ahora).
2. Lee la confirmación. Indica qué restablecimiento usa, cuándo caduca y cuántos quedarán. Si no estás en un límite, te lo advierte («Ahora mismo no estás en un límite»).
3. Haz clic en **Usar restablecimiento**.

![La pregunta antes de usar un restablecimiento: ¿Usar un restablecimiento de límite de Claude Code?, qué restablecimiento usa, cuándo caduca y cuántos quedarán](images/usage-reset.webp)

La app te dice cómo fue, por ejemplo «Los límites de uso de Codex se han restablecido.», «Claude no está en un límite de uso ahora mismo, así que no se restableció nada.», «Los restablecimientos están en enfriamiento. Inténtalo más tarde.» o «Ese restablecimiento ya se usó.» Cuando funciona, una sesión que espera el límite continúa de inmediato.

Los restablecimientos de Claude requieren Claude Code con la sesión iniciada con una suscripción de Claude (no con facturación de API).

## Ver qué hicieron los agentes a lo largo del tiempo

La pestaña **Actividad** (`/stats`) cuenta lo que hicieron los agentes, a partir de las sesiones que la app conoce en esta computadora.

![La pestaña Actividad: los selectores de período y de agente, los recuadros con sus totales y el primer gráfico](images/usage-activity.webp)

### La parte superior de la página

- **Diario**, **Semanal**, **Mensual** o **Anual**: el período que cuentan los números, y una barra por día, semana, mes o año en los gráficos. La página recuerda tu elección.
- **Todos**, o un agente: **Claude**, **Codex**, **Custom**, y cualquier otro agente que haya hecho algo aquí (Gemini CLI, OpenCode…).
- La etiqueta de un modelo, cuando elegiste un solo modelo en **Por modelo** más abajo: la página cuenta entonces ese modelo solo. Haz clic en la etiqueta (su **✕**) para ver todos los modelos de nuevo.
- La etiqueta de un proyecto, cuando muestras un proyecto solo (con **Mostrar solo este proyecto** en **Por proyecto** más abajo, o **Verlo en Actividad** en la página de un proyecto): la página cuenta entonces solo las sesiones de ese proyecto. Haz clic en la etiqueta (su **✕**) para ver todos los proyectos de nuevo.
- **Gráficos** o **Tabla**.

La línea que está junto a ellos indica el rango que cubren los gráficos y la tabla (los últimos 30 días, las últimas 26 semanas, los últimos 12 meses o desde que empieza tu historial, o todos los años) y tu zona horaria. Los días, las semanas y los meses siguen tu zona horaria, y la semana empieza el lunes.

### Los recuadros

Debajo está el período en curso, **Hoy**, **Esta semana**, **Este mes** o **Este año**, con sus fechas. Los recuadros muestran sus totales:

- **Líneas añadidas** y **Líneas eliminadas**
- **Tokens de entrada** (lo que leyeron los modelos: nuevo y en caché) y **Tokens de salida** (lo que escribieron)
- **Velocidad de salida**: tokens por segundo, mientras se escribían las respuestas
- **Costo de API (est.)**: lo que costarían los mismos tokens a través de la API
- **Mensajes** (con el número de turnos), **Sesiones**, **Comandos** (con el número de llamadas a herramientas) y **Ediciones de archivos**

La pequeña flecha de un recuadro compara con el período anterior, hasta el mismo punto: un miércoles a las 15:00, esta semana con la semana pasada desde el lunes hasta el miércoles a las 15:00; hoy con ayer hasta la misma hora. La línea junto al nombre del período lo indica («comparado con la semana pasada hasta el mismo día y hora»). Es neutral: más no es mejor ni peor.

### Gráficos y tabla

**Gráficos** muestra las líneas modificadas (las añadidas hacia arriba, las eliminadas hacia abajo), los tokens de entrada (nuevos y en caché), los tokens de salida, la velocidad de salida, y gráficos pequeños para mensajes, sesiones, comandos y ediciones de archivos, con una barra por día, semana, mes o año a lo largo del rango; la última barra es el período en curso. **Tabla** muestra los mismos números por período, del más reciente al más antiguo, con el total de todo el rango.

### Por agente, por proyecto, por modelo

Más abajo, en ambas vistas, otra vez el período en curso, tal como lo cuentan los recuadros:

- **Por agente**: cada agente por su nombre (Claude Code, Codex, Custom, Gemini CLI y los demás que hicieron algo), con sesiones, mensajes, líneas, entrada y salida.
- **Por proyecto**: las sesiones, líneas, entrada, salida y costo de API de cada proyecto, primero el más costoso, y **Fuera de un proyecto** al final, para las sesiones que no están en ninguno.
  - Una sesión cuenta para el proyecto en el que está, y un subagente para el de su líder.
  - Haz clic en un proyecto para ver debajo sus modelos, cada uno con sus sesiones, entrada, salida y costo de API. **Mostrar solo este proyecto**, debajo de ellos, hace que toda la página cuente solo ese proyecto (**Mostrar solo estas sesiones** para las sesiones que no están en ningún proyecto).
  - Con más de doce proyectos, **Mostrar todo** muestra el resto.
- **Por modelo**: las sesiones, mensajes, entrada, entrada en caché, salida y costo de API de cada modelo.
  - Incluye los modelos de Custom (OpenRouter, Ollama, vLLM…) igual que los de Claude y Codex, y los de Grok Build y Antigravity CLI, que informan de lo que usó cada turno al terminar.
  - Haz clic en un modelo para ver toda la página solo para él.
  - Un modelo sin precio conocido muestra **establecer un precio**. Pasa el cursor sobre un modelo para ver su precio por millón de tokens y de dónde viene («tu precio» o «tabla de precios pública»).

En un teléfono los recuadros se colocan de dos en dos por fila, y se omiten algunas columnas de la tabla.

### Hoy en la página de inicio

La página de inicio resume el día de hoy en una línea bajo el cuadro de mensajes en cuanto los agentes hicieron algo hoy: «Hoy · 7 sesiones · 12 ediciones de archivos · $0,84», sin mostrar la parte que vale cero. El dinero es el **Costo de API (est.)** del día: con un plan (Claude Code, Codex) pagas en su lugar la cuota de tu plan, como dice su texto al pasar el cursor.

Pasa el cursor sobre la línea para ver las líneas añadidas y eliminadas, los tokens de entrada y salida, y los mensajes; haz clic en ella para abrir Actividad.

## Cómo se estiman los costos

Los planes de Claude y ChatGPT son de tarifa fija, así que la app muestra lo que costaría el mismo trabajo a los precios de la API (los precios de pago por uso). Esto te dice cuánto provecho sacas de un plan, y cuánto costaría un modelo a través de la API.

La misma estimación aparece en varios lugares:

- en la línea de cada turno terminado de una sesión («≈ $0,12», con sus partes en **Tiempo y costo**);
- en la línea **Hoy** de la página de inicio (con un plan, ambas lo indican al pasar el cursor);
- en cada proyecto: en su tarjeta de la página Proyectos, para sus últimas cuatro semanas, y en la tarjeta **Uso** de su Resumen (consulta [Resumen](/guide/projects#overview)).

Cómo se calculan los precios:

- Los precios vienen de una tabla de precios pública (la de LiteLLM), que la app descarga como máximo una vez al día y conserva para cuando no tiene conexión.
- Los precios que fijas tú tienen prioridad sobre la tabla.
- Los tokens de cada sesión se valoran al precio de su modelo; una sesión que cambió de modelo se valora al último que usó.
- La entrada en caché (texto que el modelo ya leyó antes, servido desde su caché) se valora al precio de caché, o al precio de entrada cuando no hay uno.
- Los modelos sin precio conocido (solo el nombre de una familia, como «opus», o un modelo que la tabla no incluye) no suman nada en los totales, y muestran **establecer un precio** en Por modelo.

Los modelos de OpenRouter usan precios obtenidos automáticamente de OpenRouter, incluidos los precios de entrada en caché. No necesitas introducirlos. Si OpenRouter no tiene un precio disponible, **Por modelo** muestra un guion en lugar de pedirte que lo establezcas.

Los límites de gasto usan los mismos precios, pero toman la cifra propia del agente cuando la informa: el costo de Claude Code, o lo que OpenRouter dice que costó cada llamada de Custom. Un modelo en esta computadora no cuesta nada ahí.

## Establecer tu propio precio para un modelo

1. En la pestaña **Actividad**, haz clic en **Precios de los modelos** en la parte superior de **Por modelo**, o en **establecer un precio** junto a un modelo.
2. El cuadro de diálogo **Precios de los modelos** muestra los modelos a la vista, y los que valoraste antes. Cada uno tiene **Entrada**, **En caché** y **Salida**, en dólares por millón de tokens. Los campos vacíos usan el precio de la tabla pública, que se muestra en gris.
3. Escribe tus precios. Se necesitan tanto la entrada como la salida; el de caché es opcional (entonces cuesta el precio de entrada).
4. Para valorar un modelo que no aparece en la lista, escribe su ID en **Otro ID de modelo** y haz clic en **Añadir**.
5. Haz clic en **Guardar precios**.

![El cuadro de diálogo Precios de los modelos: un modelo con sus precios de Entrada, En caché y Salida en dólares por millón de tokens, Otro ID de modelo y Guardar precios](images/usage-prices.webp)

El icono de papelera de una fila (**Usar el precio de la tabla**) borra tu precio para ese modelo. Para contar un modelo de esta computadora como gratuito, ponle 0 de entrada y de salida.

## Todas las sesiones se conservan

La app conserva todas las sesiones y sus números, haga lo que haga el programa propio del agente. Claude Code elimina sus conversaciones después de 30 días si no se le indica otra cosa, así que la app le indica que las conserve (en cada cuenta de Claude Code cuya configuración no diga cuánto tiempo).

La app también conserva su propio enlace a cada archivo de conversación de Claude Code y Codex: una conversación que el programa del agente (o cualquier persona) elimina vuelve, y aparece en la lista y se puede abrir como antes. El enlace es el mismo archivo con un segundo nombre, así que no ocupa espacio extra en el disco.

Lo que se va es lo que nadie usa: las sesiones inactivas durante un año se eliminan, a menos que lo cambies en [Configuración → General → Eliminar sesiones inactivas](/settings?s=general&find=Delete%20inactive%20sessions) (consulta [Eliminar sesiones inactivas](/guide/app#delete-inactive-sessions)). Sus números se quedan en Actividad.

Las conversaciones que Claude Code eliminó antes de esto, cuando la app no las conservaba, no pueden volver; el historial de Actividad empieza donde la app las contó por primera vez.

## Limitar lo que gasta una sesión

Un límite de gasto detiene una sesión cuando ha gastado una cantidad fijada a precios de API, sea cual sea el plan con el que pagues. Los subagentes que inicia también cuentan.

- **Para una sesión nueva**: en la página de inicio, **Opciones** → **Límite de gasto**. Elige $1, $5, $10 o $25, o escribe una cantidad y haz clic en **Fijar**. **Sin tope** lo quita.
- **Para una sesión en curso**: el menú de la sesión (⋯) → **Configuración de la sesión** → **Límite de gasto**. El cuadro de diálogo muestra lo que ha gastado hasta ahora. Escribe un límite (desde $0,01) y haz clic en **Fijar el límite** o **Cambiar**; **Quitar el límite** lo elimina.

![El cuadro de diálogo Límite de gasto de una sesión: lo que ha gastado hasta ahora, el límite con atajos de $1,00 a $25,00 y los puntos de control de Preguntarme en](images/usage-cap.webp)

Mientras hay un límite fijado, una barra sobre el cuadro de mensajes muestra «$1,20 de $5,00», con **Cambiar**. Cuando se alcanza el límite, el agente se detiene justo después de la llamada al modelo que lo alcanzó, una nota bajo el turno dice «Detenida en el límite de gasto», y los mensajes nuevos esperan hasta que subas el límite (**Subir el límite…**) o lo quites. Consulta [Sesiones](/guide/sessions) para más información.

### Preguntarme en los puntos de control

Un límite que solo detiene al final es una herramienta poco precisa, así que una sesión con límite también te pregunta por el camino. El cuadro de diálogo **Límite de gasto** de la sesión tiene **Preguntarme en**: los puntos en los que el turno se pausa y pregunta, por defecto al 50% y al 80% del límite.

- Haz clic en un punto para quitarlo, o añade uno propio: una proporción («30%») o una cantidad («$2,50»).
- Puedes tener hasta ocho, o ninguno si no quieres que te pregunten.
- **Guardar puntos de control** los conserva.

Cuando la sesión pasa un punto de control, se pausa (también sus subagentes de Hydor en ejecución) y una tarjeta nombra la sesión y dice «Gastados $3,00 de $5,00», con cuatro respuestas:

- **Seguir**: el agente continúa desde donde se detuvo.
- **Subir el límite a $10,00**: duplica el límite y luego continúa.
- **Pasar a Estándar (…)**: pasa la sesión al siguiente [nivel](/guide/agents-models#tiers-a-model-for-each-kind-of-job) más barato y continúa. Se omite cuando no hay ninguno, o cuando el agente conserva su propio modelo.
- **Detener**: la sesión queda detenida, y los mensajes nuevos esperan hasta que subas el límite o lo quites.

```mermaid
flowchart TD
  A[La sesión pasa un punto de control] --> B[El turno se pausa y una tarjeta pregunta]
  B --> C[Seguir]
  B --> D[Subir el límite al doble]
  B --> E[Pasar al siguiente nivel más barato]
  B --> F[Detener]
  C --> G[El agente continúa]
  D --> G
  E --> G
  F --> H[La sesión queda detenida hasta que subas o quites el límite]
```

Responde en la tarjeta de la conversación, en la [Bandeja de entrada](/guide/inbox), en los botones de la notificación, o en una app de chat que hayas vinculado (Telegram, Discord y Slack muestran los cuatro botones; la notificación push de un teléfono muestra **Seguir** y **Detener**, y el resto esperan en la app). Un mensaje que envías a la sesión cuenta como **Seguir**, y la tarjeta desaparece.

Cada punto de control pregunta una sola vez. Si un salto pasa dos puntos de control, recibes una sola tarjeta. Si más adelante cambias el límite o los puntos de control, los que ya quedaron por detrás de lo gastado no vuelven a preguntar. La barra sobre el cuadro de mensajes muestra los puntos de control como marcas, y «En pausa: preguntando» mientras espera una tarjeta.

Las sesiones que se ejecutan solas (subagentes de Hydor, tareas programadas, apps) no tienen puntos de control a menos que los fijes, porque no habría nadie para responder; se detienen en el propio límite, como antes.

### Una parte de la ventana de tu plan

Con un plan (Claude, ChatGPT, Grok o Google) un punto de control también puede ser una parte de la ventana de uso del plan: escribe «w30» y la sesión pregunta una vez que haya usado el 30% de, por ejemplo, tu ventana de 5 horas.

- El cuadro de diálogo indica cuánto de ella ha usado esta sesión, y en cuánto está la ventana completa.
- Hydor cuenta el aumento mientras la sesión trabaja, pero la ventana es un solo número para toda tu cuenta, así que otras sesiones que se ejecutan al mismo tiempo se suman a él.
- Cuando no se puede leer el uso del plan, el punto de control aparece como no medido y nunca pregunta.

## Presupuestos diarios y mensuales

Un presupuesto es un límite para todas tus sesiones: [Configuración → Uso → Presupuestos](/settings?s=usage) tiene un **Presupuesto diario** (que empieza de nuevo a medianoche) y un **Presupuesto mensual** (que empieza de nuevo el día uno del mes), ambos en la zona horaria de tu computadora y a precios de API, contando todas las sesiones y subagentes. Deja uno vacío para no tener presupuesto.

![Configuración → Uso → Presupuestos: el presupuesto diario y mensual con lo gastado hasta ahora, los puntos de control y lo que ocurre al llegar al límite](images/usage-budgets.webp)

Cada presupuesto tiene:

- **Puntos de control** (**Puntos de control diarios**, **Puntos de control mensuales**): proporciones o cantidades del presupuesto, por defecto 50% y 80%. Un punto de control pone una tarjeta en la [Bandeja de entrada](/guide/inbox) y envía una notificación; nunca detiene un turno que está en ejecución.
  - Las respuestas de la tarjeta son **Seguir**, **Subir el presupuesto de hoy a …** (solo para este período: lo duplica), **Pasar las sesiones a modelos Rápido** (o el nivel que elegiste) y **Detener los turnos nuevos**.
- **Al llegar al límite diario** / **Al llegar al límite mensual**: lo que ocurre cuando se agota el presupuesto.
  - **Detener los turnos nuevos**: los turnos que ya se están ejecutando terminan; los mensajes nuevos esperan hasta que acabe el período, o hasta que subas el presupuesto.
  - **Preguntar**: una tarjeta en la Bandeja de entrada pregunta qué hacer, y los mensajes nuevos esperan tu respuesta.
  - **Pasar a un modelo más barato**: cada sesión continúa, en su siguiente mensaje, con un nivel más barato. **Modelo más barato para el límite diario** (y **…límite mensual**) elige el nivel: Rápido por defecto.
- La página muestra lo que se ha gastado hasta ahora en el período, y lo que queda.

**Seguir** permite que todas las sesiones continúen durante el resto del período. Cuando empieza un nuevo día o mes, el gasto se cuenta desde cero y el presupuesto vuelve a estar abierto. Cambiar la cantidad, los puntos de control o la acción de un presupuesto también lo abre de nuevo para el período en curso.

## La pestaña Arena

La pestaña **Arena** (`/arena`) muestra qué modelos ganan en tus propias tareas. En la página de inicio, **Opciones** → **Arena** envía tu prompt también a uno o dos modelos más; tú te quedas con la mejor respuesta.

La pestaña clasifica los modelos según una puntuación (una puntuación Elo, que empieza en 1000) sobre los enfrentamientos que decidiste, con la frecuencia con la que se conservó cada uno y su porcentaje de victorias, y muestra una lista de los enfrentamientos recientes, decididos o aún abiertos. Consulta [Investigación profunda, segundas opiniones y varios agentes](/guide/research).

## ¿Puedo reiniciar los números?

No hay ningún botón para borrar Activity. Si eliminas tú mismo una sesión (su menú → **Eliminar sesión**), sus números también desaparecen de Activity; las sesiones eliminadas por inactividad conservan los suyos. Los límites de la pestaña Limits son los de tus propios planes: se reinician según el calendario del proveedor, o con un [reinicio de límite](#use-a-limit-reset).

## Pregúntale a un agente

- "¿Cuánto me queda de mi plan de Claude esta semana y cuándo se reinicia?"
- "¿Cuánto me queda de mi plan de Grok esta semana?"
- "¿Cuánto me queda de mi plan de Antigravity CLI y cuándo se reinicia?"
- "Activa la reanudación de sesiones después de los límites de uso."
- "Continúa mi sesión 'Refactor auth' cuando se reinicie el límite de Codex."
- "¿Cuánto habría costado el trabajo del mes pasado a precios de API, por modelo?"
- "¿Cuánto costó cada uno de mis proyectos a precios de API este mes y con qué modelos?"
- "¿Cómo va esta semana en comparación con la semana pasada hasta ahora?"
- "¿Por qué la línea Today de mi página de inicio muestra 3,10 $ si tengo un plan?"
- "Cuenta mis modelos de Ollama como gratuitos en las estimaciones de costo."
- "¿Cuánto hizo Custom este mes y con qué modelos?"
- "Elimina las sesiones tras dos años de inactividad en lugar de uno."
- "Muéstrame mi uso y mis costos de OpenRouter sin tener que introducir los precios de los modelos."
- "Pon un límite de gasto de 5 $ a esta sesión y avísame al 30 %, al 60 % y al 90 %."
- "Pregúntame cuando esta sesión haya usado el 30 % de mi ventana de 5 horas de Claude."
- "Establece un presupuesto diario de 20 $ para todas mis sesiones y pásalas a Rápido cuando se agote."
- "Establece un presupuesto mensual de 300 $ que me avise al 50 % y al 80 %."
- "¿Cuánto del presupuesto de hoy he gastado?"
