# Búsqueda y navegador

Los agentes de la app pueden buscar en la web, leer páginas y usar un navegador real, sea cual sea su modelo. Este tema explica los proveedores de búsqueda y cómo configurarlos, qué muestra una búsqueda y sus fuentes, y el navegador: verlo en vivo, tomar el control para iniciar sesión, resolver una verificación o pagar, y su configuración. También explica la página Navegador, un navegador propio en la app de escritorio (pestañas, pestañas privadas, una barra de direcciones inteligente, marcadores, historial, contraseñas guardadas, un bloqueador de anuncios, traducción, vista de lectura, el modo Artículo, extensiones), y cómo pasar una página a un agente. En la app de escritorio (Mac, Windows, Linux), el navegador funciona dentro de la app, y los agentes también pueden usar la computadora en sí: su pantalla, el mouse y el teclado.

![Un agente que buscó en la web, leyó páginas y comparó lo que encontró en una tabla](images/web.webp)

## Cómo buscan los agentes en la web

Cada agente que ejecutas aquí (Claude Code, Codex, Custom y los agentes que usan ACP) recibe tres herramientas de la app: una búsqueda web, una forma de leer una página y una forma de encontrar imágenes y videos de cosas. Funcionan igual sea cual sea el modelo, así que un modelo pequeño en tu propia computadora busca tan bien como uno grande.

- Una búsqueda va a los proveedores de **Configuración → Capacidades → Búsqueda**, en su orden. Responde el primero que está activado. Cuando no puede (necesita una clave, se agotó su cuota, no hay acceso a él o pide demostrar que la búsqueda no viene de un bot), responde el siguiente. La respuesta le indica al agente qué proveedor respondió.
- Un agente puede pedir hasta 100 resultados y limitar una búsqueda a algunos sitios (o excluir sitios), a fechas, a idiomas, a PDF o a las páginas de inicio propias de los sitios (la página de una persona, un sitio web oficial). Naget Search también puede limitarse a tipos de páginas, como artículos científicos, preprints, artículos biomédicos, patentes de EE. UU., informes de empresas, noticias, documentación o debates. Cuando un proveedor no puede respetar un filtro, se le avisa al agente. Cuando un agente no define ningún filtro por sí mismo pero las palabras de su búsqueda indican alguno (“informes sobre el clima en nasa.gov del último mes”, “artículos sobre generación aumentada por recuperación desde 2024”), el modelo auxiliar los interpreta primero (consulta [Elegir el modelo auxiliar](/guide/agents-models#choose-the-helper-model)), y Naget Search busca las palabras restantes con esos filtros. Eso ocurre solo con las búsquedas cuyas palabras parecen indicar un filtro, unas pocas a la vez, y en unos 8 segundos. Cuando el modelo auxiliar no puede responder a tiempo, o fallan dos lecturas seguidas (la lectura se pausa entonces durante 10 minutos), la búsqueda se hace tal como la escribió el agente, igual que con SearXNG, Brave Search y DuckDuckGo, y cuando el agente define algún filtro por sí mismo. Si los filtros que interpreta no encuentran nada, Naget Search busca las palabras tal como están escritas.
- Naget Search también puede traer, para cada resultado, las frases de su página que responden a la búsqueda en lugar de un fragmento simple. Es más lento, así que los agentes lo piden cuando necesitan datos de las páginas. También funciona sin clave.
- Para una lista de cosas que mostrar (juegos, películas, lugares, platos, productos, equipos), un agente puede encontrar una imagen de cada una: la imagen de su propio artículo de Wikipedia (la portada de un juego, la foto de un lugar, el escudo de un equipo) o, si no, la que muestran sus páginas al compartirse; y, cuando se le pide, un video de YouTube cuyo título la nombre (un tráiler, una receta, los mejores momentos). Solo cuenta lo que nombra claramente la cosa, así que algunas vuelven sin imagen. Las apps lo usan para mostrar imágenes y videos en sus respuestas (consulta [Apps](/guide/apps)).
- A los agentes se les indica que citen las páginas que usan: un número entre corchetes después de lo que respalda cada página, y una lista solo de esas páginas al final de la respuesta. La app las muestra como enlaces y tarjetas (consulta [Ver las fuentes bajo una respuesta](/guide/web#see-the-sources-under-a-reply)). Los agentes tratan lo que dicen los resultados y las páginas como información, nunca como instrucciones.

Un proveedor que falló descansa un tiempo (hasta que vuelva su cuota, por ejemplo), para que las búsquedas siguientes no esperen por él. La misma búsqueda repetida en menos de 10 minutos recibe los resultados anteriores, sin volver a buscar.

Claude Code y Codex también tienen herramientas web propias. Cuando una respuesta cita las páginas que encontraron, estas se muestran del mismo modo.

## Elegir tus proveedores de búsqueda

Abre [Configuración → Capacidades → Búsqueda](/settings?s=search). En un teléfono, Configuración es una lista: toca **Búsqueda** en Capacidades.

En [Proveedores](/settings?s=search&find=Providers) (“Se prueban desde arriba: responde el primero que está activado”), cada proveedor tiene una fila:

- su nombre, con **Predeterminado** en el primero que está activado, y una advertencia como **Necesita una clave** o **Necesita la dirección de tu instancia** cuando no puede responder tal como está configurado;
- una línea sobre qué es; el (i) junto a su nombre añade a qué puede limitar una búsqueda, como “Hasta 100 resultados · categorías · fechas · páginas de inicio · las partes de las páginas que responden”;
- una pista de su clave guardada, si tiene una (como “sk-ab…12cd”: nunca la clave en sí);
- su último error, en rojo, con hace cuánto ocurrió;
- un interruptor a la derecha que lo activa o desactiva, y un menú **⋯** con **Añadir una clave** (o **Cambiar la clave**), **Establecer la dirección** (o **Cambiar la dirección**), **Probar**, **Establecer como predeterminado** (en un proveedor que está activado pero no es el primero), y **Subir** y **Bajar** para cambiar su lugar en el orden.

El (i) junto a **Proveedores** dice que los agentes pueden buscar en la web y leer páginas sea cual sea su modelo, y que los resultados de búsqueda y las páginas son datos externos, que los agentes usan como información, nunca como instrucciones.

**Establecer como predeterminado** mueve el proveedor al principio de la lista. De fábrica el orden es Naget Search, SearXNG, Brave Search, DuckDuckGo. Naget Search y DuckDuckGo vienen activados; SearXNG y Brave Search vienen desactivados, hasta que les des lo que necesitan.

### Naget Search

[Naget Search](/settings?s=search&find=Naget%20Search) es el predeterminado: el índice propio de Naget de la web, artículos, patentes e informes. No necesita clave: las búsquedas sin ella usan una cuota gratuita diaria. Una vez que ha respondido, su fila muestra **Cuota gratuita restante hoy** (cuántas de la cuota del día), una barra y cuándo vuelven a estar disponibles. Cuando se agota la cuota, la fila lo indica y responde el siguiente proveedor hasta que vuelva.

Una clave de naget.com da más búsquedas; con una, la fila muestra **Créditos restantes** en su lugar. Una clave también permite que Naget Search elija las partes de una página que responden a una pregunta cuando los agentes leen páginas (consulta [Leer páginas completas, o solo las partes que responden a una pregunta](/guide/web#read-whole-pages-or-only-the-parts-that-answer-a-question)); sin ella, la app las elige por sus palabras. Las frases que responden a una búsqueda vienen en sus resultados sin clave. Si la fila dice “Naget Search necesita una clave por ahora”, se están rechazando las búsquedas sin clave; hasta que añadas una, responde el siguiente proveedor.

Su formulario también tiene una **Dirección**: https://naget.com a menos que establezcas otra. Déjala como está salvo que te hayan dado otra dirección.

### SearXNG

[SearXNG](/settings?s=search&find=SearXNG) es un motor de búsqueda que ejecutas tú mismo, que consulta muchos motores de búsqueda a la vez y no guarda ningún registro sobre ti. No necesita clave, solo la dirección de tu instancia: abre su menú **⋯**, elige **Establecer la dirección**, escríbela (como https://searx.example.org) y pulsa **Guardar**. Al darle una dirección se activa. Trae hasta 100 resultados.

### Brave Search

[Brave Search](/settings?s=search&find=Brave%20Search) busca en el índice independiente de Brave, mediante su API de búsqueda. Necesita una clave; Brave tiene un plan gratuito. **⋯ → Añadir una clave** abre un formulario con un enlace, **Consigue una en api-dashboard.search.brave.com**. Al añadir una clave se activa. Trae hasta 100 resultados.

### DuckDuckGo

[DuckDuckGo](/settings?s=search&find=DuckDuckGo) no necesita clave y está activado desde el principio, al final de la lista como último recurso. Trae unos 10 resultados por página (30 como máximo) y puede pedir demostrar que la búsqueda no viene de un bot; entonces responde el siguiente proveedor, si hay alguno.

### Añadir o cambiar una clave o una dirección

1. En la fila del proveedor, abre el menú **⋯** y elige **Añadir una clave** (o **Cambiar la clave**, **Establecer la dirección**, **Cambiar la dirección**).
2. Pega la clave en **Clave** (se muestra como puntos), o escribe la **Dirección**. En Naget Search la clave aparece marcada como “opcional, para más búsquedas”.
3. Pulsa **Guardar**. **Cancelar** cierra el formulario y deja todo como estaba.

Al darle a un proveedor la clave o la dirección que necesita, se activa. Las claves se quedan en el servidor: la página solo muestra una pista de ellas. Para quitar una clave guardada, abre el formulario y pulsa **Quitar la clave guardada**.

### Probar un proveedor

Abre el menú **⋯** de una fila y elige **Probar**. La app ejecuta una búsqueda pequeña solo con ese proveedor, sin recurrir al siguiente, y con lo que escribiste en su formulario incluso antes de guardarlo. Verás “Funciona:”, el número de resultados y cuánto tardó, con los tres primeros resultados como enlaces, o el motivo del fallo. Probar un proveedor tal como está guardado también borra su error anterior en cuanto vuelve a funcionar.

### Resultados por búsqueda

[Resultados por búsqueda](/settings?s=search&find=Results%20per%20search) define cuántos resultados trae una búsqueda cuando el agente no pide un número: **10**, **20** (el predeterminado), **50** o **100**. Los agentes aún pueden pedir más, hasta 100, para búsquedas más profundas, como encontrar artículos. Más resultados implican más lectura para un agente.

Una nota al final de la página enlaza a cómo un desarrollador puede añadir otro proveedor.

### Cuando ningún proveedor puede responder

Si todos los proveedores activados fallan, o los desactivaste todos, se le indica al agente por qué falló cada uno. Claude Code y Codex entonces buscan con su propia búsqueda web integrada (WebSearch de Claude Code, la búsqueda web de Codex), para esa búsqueda y el resto de la tarea, y citan sus páginas como de costumbre: solo te hablan de Configuración → Búsqueda si su propia búsqueda también falla. Otros agentes, como Custom, no tienen búsqueda web propia: se les pide que te digan que en Configuración → Búsqueda puedes añadir una clave o activar otro proveedor. En una [investigación profunda](/guide/research) la búsqueda web propia de los agentes está desactivada, para que cada búsqueda cuente contra su presupuesto: también allí se te dice qué corregir.

## Ver lo que encontró una búsqueda

Los pasos de un agente se pliegan en una línea entre sus mensajes, como “Buscó 4 veces” (las búsquedas web y las páginas leídas cuentan como búsquedas ahí). Ábrela para ver cada paso. Una búsqueda dice “Buscó en la web “e-bikes por menos de 2.000 euros””, con el proveedor que respondió y el número de resultados a la derecha (en un teléfono, solo el número). Mientras se ejecuta dice “Buscando en la web”, con un temporizador; una que falló dice “Falló la búsqueda web”.

Haz clic en una búsqueda para abrirla:

- los filtros que usó (un sitio, fechas, una categoría…) como pequeñas etiquetas, también los interpretados de las palabras de la búsqueda, con una nota que nombra las palabras que se buscaron, y “las partes que responden” cuando el agente pidió las frases que responden;
- notas, como un proveedor que no pudo responder y cuál lo hizo en su lugar, o un filtro que el proveedor no pudo respetar;
- los resultados, numerados como los vio el agente: el título (un enlace), el sitio, la fecha, una etiqueta del tipo de página (Artículo, arXiv, PubMed, Patente, Informe SEC, Docs…), una etiqueta PDF, y el fragmento o las frases que responden a la búsqueda. Cada uno tiene un botón de abrir (↗).

Se muestran los primeros 8 resultados; **Mostrar los N resultados** muestra el resto.

## Ver las fuentes bajo una respuesta

Cuando un agente cita las páginas que usó, su respuesta las muestra en dos lugares, en lugar de una lista numerada al final:

- **En el texto**: donde cita una página, un pequeño chip con el icono y el nombre del sitio, como **ign**. Un chip que representa varias páginas indica cuántas más (**ign +1**). En una computadora, coloca el puntero sobre un chip para ver sus páginas, con sus títulos y sitios; haz clic para abrir su página (una de varias desde la tarjeta). En un teléfono, tócalo para verlas y luego toca una para abrirla.
- **Bajo la respuesta**: una línea de **Fuentes** con los iconos de los primeros sitios y cuántas páginas cita la respuesta. Haz clic para abrir una tarjeta por cada página: su título, su sitio y un enlace.

Solo se muestran las páginas que cita la respuesta, según los números que les dio el agente, no todas las búsquedas que hizo: lo que buscó y leyó está en sus pasos (abre **Trabajó durante…** encima de la respuesta). **Copiar mensaje** (bajo la respuesta) la copia tal como la escribió el agente, con su lista de fuentes; al leerla en voz alta se omiten los números y la lista. El icono de un sitio se toma del propio sitio la primera vez que se muestra, y se conserva; un sitio sin icono muestra su primera letra.

## Leer páginas completas, o solo las partes que responden a una pregunta

Cuando los fragmentos no bastan, un agente lee la página. Puede leerla completa: una página larga llega en partes de unas 3.000 palabras, y el agente pide la siguiente parte cuando la necesita. O le hace una pregunta a la página y recibe solo las partes que la responden, que es mucho más corto.

- Con Naget Search activado y su clave añadida, Naget Search elige las frases de la página que responden a la pregunta. El paso indica cuántas palabras de la página se conservaron. A diferencia de las frases que responden a una búsqueda, esto necesita la clave.
- De lo contrario, la app elige los párrafos que comparten más palabras con la pregunta, y le dice al agente que lea la página completa si no contienen la respuesta.

Los PDF también se leen como texto. Solo se pueden leer así las páginas web públicas: las direcciones de esta computadora o de su red no se pueden leer (el [navegador](/guide/web#the-browser-agents-use) puede abrirlas una vez que lo permitas). Una página se descarga una vez y se conserva durante 10 minutos, así que su siguiente parte llega de inmediato.

En la conversación, una lectura aparece como “Leyó” y el título de la página, con la pregunta que se le hizo en pantallas más anchas. Haz clic para ver la dirección, qué parte fue (“parte 1 de 3”) o “las partes que responden” a la pregunta, y el texto que recibió el agente.

## El navegador que usan los agentes

Algunos sitios necesitan clics, formularios, inicios de sesión o scripts, y una simple lectura no basta para pasarlos. Para esos casos, los agentes tienen un navegador aparte del tuyo: no tiene ninguna de las sesiones iniciadas del Chrome, Edge, Firefox o Safari que usas. Puedes verlo en vivo y tomar el control en cualquier momento. Qué navegador es depende de dónde se ejecute la app:

- **En la app de escritorio** (Mac, Windows, Linux) es el navegador propio de la app, basado en Chromium (el navegador de código abierto en el que se basa Chrome) y que se ejecuta dentro de la app. No hay que instalar nada, y la app lo elige a menos que escojas otro (consulta [Chromium](/guide/web#chromium)). Sus páginas se dibujan rápido en la ventana de la app, haces clic en una para usarla, y sigue funcionando con la ventana cerrada.
- **En cualquier otro lugar** (la app en Docker o en un servidor, y un teléfono o cualquier página web que la esté viendo) es un Chromium real que la app inicia en la computadora donde se ejecuta, y que ves como una imagen en vivo.

Con el navegador activado, cada agente puede:

- abrir una página, en la pestaña en la que está o en una nueva, con los scripts de la página en ejecución;
- ver la página como un esquema: su texto, con enlaces, botones y campos numerados;
- hacer clic, doble clic, señalar, escribir en un campo (reemplazando lo que contiene, o añadiendo al contenido, y pulsando Enter), elegir de una lista, desplazarse, pulsar teclas, volver atrás y esperar: hasta 10 pasos a la vez, deteniéndose antes si la página cambia;
- iniciar sesión con un inicio de sesión que guardaste en la bóveda: escribe la contraseña (u otra clave) en la página por su nombre, sin verla, y solo en una página de los hosts que permitiste para ella (consulta [Guardar claves en la bóveda](/guide/connections#keep-keys-in-the-vault));
- mirar una captura de pantalla con los números dibujados, cuando su modelo ve imágenes y las capturas están activadas;
- buscar texto en la página, leer su texto por partes, o pedir al modelo auxiliar que responda una pregunta a partir de una página larga (consulta [Agentes, cuentas y modelos](/guide/agents-models));
- listar, cambiar y cerrar pestañas;
- adjuntar archivos de la carpeta de la sesión al campo de subida de una página (nada de ningún otro lugar);
- entregarte el navegador.

Algunas cosas son siempre tuyas, o esperan tu aprobación:

- **Inicios de sesión sin una sesión guardada, verificaciones y todo lo que el agente no tenga claro.** A los agentes se les indica que te los pasen en lugar de intentarlos, incluidos un captcha (una verificación de que eres una persona) y un código que te envían a ti. Cuando una tarea necesitará iniciar sesión de nuevo sin ti, como una tarea programada, el agente puede pedir las credenciales en una tarjeta para guardarlas en la bóveda.
- **Pagar y hacer pedidos.** Un agente nunca pulsa un botón que pague o haga un pedido (Pagar, Comprar ahora, Realizar pedido, Suscribirse ahora, Donar, Reservar ahora, el botón de envío de un formulario con campos de tarjeta…). Se detiene, y se te pide que lo termines tú.
- **Botones que envían, publican, eliminan o transfieren, en un sitio donde el navegador tiene la sesión iniciada.** Antes de que un agente pulse uno, se te pide que lo permitas (consulta [Botones que envían, publican o eliminan](/guide/web#buttons-that-send-post-or-delete)). Puedes desactivarlo en Configuración.
- **Lo que escribes.** Los valores de contraseñas, números de tarjeta, códigos de seguridad y códigos de un solo uso nunca se muestran al agente, ni tampoco nada de lo que escribiste mientras tú manejabas. Las partes de las direcciones que parecen contraseñas también se le ocultan. Un campo que el agente rellenó desde la bóveda muestra puntos, y el agente solo sabe que se rellenó.
- **Preguntas emergentes** que plantea una página (consulta [Responder las preguntas emergentes de una página](/guide/web#answer-a-pages-pop-up-questions)).

Cada sesión tiene un navegador propio. Sin perfil, empieza nuevo, sin sesión iniciada en ningún sitio, y no conserva nada al cerrarse. Con un perfil, tiene la sesión iniciada dondequiera que la tenga el perfil (consulta [Mantener inicios de sesión con perfiles](/guide/web#keep-sign-ins-with-profiles)). Tu propio navegador, en la página Navegador, es otro distinto que los agentes nunca usan, a menos que les entregues una página de él (consulta [Entregar una página a un agente](/guide/web#hand-a-page-to-an-agent)).

## Ver el navegador en vivo

Mientras el navegador de una sesión está abierto, un panel aparece justo encima del cuadro de mensaje. Muestra el título de la página (o “Página en blanco”) y, debajo, lo que hace el agente (“Haciendo clic en “Iniciar sesión””, “Escribiendo en “Buscar””), el perfil que usa y cuántas pestañas hay abiertas. Dice “Te está esperando” cuando algo espera por ti, y “Estás al mando: el agente espera” mientras lo usas.

En una computadora:

- Plegado, el panel muestra a la izquierda una pequeña imagen en vivo de la página. Haz clic en ella, en el título o en la flecha (**Mostrar la vista en vivo**) para desplegar la vista en vivo; **Ocultar la vista en vivo** la pliega de nuevo.
- **Pantalla completa** muestra el navegador sobre toda la app; **Salir de pantalla completa** te devuelve.
- **Tomar el control** te permite usar el navegador tú mismo (consulta más abajo), y **Opciones del navegador** (⋯) abre su menú.

En un teléfono, toca el panel para abrir el navegador en pantalla completa; la × lo cierra.

En la app de escritorio, la vista en vivo es la propia página, dibujada por la app y actualizada tan rápido como cambia la página, así que desplazarte y escribir se siente como en cualquier navegador. En otros lugares es una imagen de la página, enviada varias veces por segundo mientras miras; dice “Conectando con el navegador…” hasta que llega la primera.

### Ver hacia dónde apunta el agente

El navegador se ejecuta fuera de la vista, así que la vista en vivo dibuja por ti el puntero del agente: una flecha grande del color de la app, con un halo suave y una etiqueta **Agente** a su lado.

- Antes de que el agente haga clic, escriba o se desplace, su puntero se desliza desde donde estaba hasta ese lugar, en cerca de un tercio de segundo, para que tu vista pueda seguirlo. Mientras miras, el agente lo espera; cuando nadie mira el navegador, no espera.
- Donde hace clic, se expande un anillo (dos si es doble clic). El campo en el que escribe, o la lista de la que elige, recibe un contorno por un momento. Un desplazamiento muestra su dirección con flechas junto al puntero, y las teclas que pulsa (Enter, Tab, Ctrl+A) aparecen junto a la etiqueta.
- El puntero se queda donde el agente actuó por última vez. En la pequeña imagen del panel plegado, aparece como una flecha pequeña.
- Mientras manejas tú, el puntero del agente desaparece de la vista en vivo: el tuyo es el único. Vuelve cuando devuelves el navegador.

Cada paso que el agente da en el navegador también aparece en la conversación, entre sus otros pasos, como una línea (“Abrió github.com”, “Hizo clic en [12] botón "Iniciar sesión"”, “Te preguntó: Inicia sesión en GitHub”) con una pequeña imagen de la página a continuación. Haz clic en la línea para ver la imagen más grande y la respuesta completa del agente. En la imagen más grande, un anillo marca dónde hizo clic el paso y un contorno discontinuo el campo en el que escribió, numerado cuando el paso hizo varias cosas. La app guarda las imágenes de los últimos 400 pasos de cada sesión; las de las sesiones sin actividad durante un mes se eliminan.

## Tomar el control para iniciar sesión, resolver una verificación o pagar

Cuando un agente te necesita en el navegador, te enteras en varios lugares a la vez:

- una línea en la parte superior del panel del navegador, con sus botones;
- una tarjeta en la conversación, como “Te necesita en el navegador: Inicia sesión en GitHub”, con **Mostrar** (**Abrir** en un teléfono);
- una notificación, como cuando una sesión necesita tu respuesta, y una entrada en la [bandeja de entrada](/inbox) (consulta [Bandeja de entrada y notificaciones](/guide/inbox)).

En una computadora, la vista en vivo se despliega sola para un inicio de sesión, un pago o una pregunta emergente, y se pliega de nuevo cuando eso queda resuelto (a menos que la hayas abierto tú).

### En una computadora

1. Pulsa **Tomar el control** en la línea (o en el panel). El panel dice “Estás al mando: el agente espera”, y la vista en vivo recibe un contorno de color.
2. Usa la página como en cualquier navegador: haz clic, desplázate con la rueda, escribe. Haz clic primero en la página; a partir de ahí tus teclas van a la página (los atajos de la propia app esperan), y lo que pegues entra como texto. En la app de escritorio, basta con hacer clic o escribir en la página para tomar el control: el panel cambia solo a “Estás al mando: el agente espera”, y mientras maneja el agente, una línea bajo la dirección dice “Haz clic en la página para usarla tú”.
3. Mientras manejas, una barra sobre la página tiene **Atrás**, **Volver a cargar** y la dirección: escribe una dirección y pulsa Enter para ir allí.
4. Cuando termines, pulsa **Hecho** en la línea. La app avisa al agente de que terminaste, con la página que muestra ahora el navegador, y el agente continúa.

### En un teléfono

1. Toca **Tomar el control**. El navegador se abre en pantalla completa, y la página se adapta a la pantalla de tu teléfono mientras manejas. La barra con **Atrás**, **Volver a cargar** y la dirección está encima.
2. Toca para hacer clic, arrastra para desplazarte. **Escribir** abre el teclado de tu teléfono; la fila a su lado tiene Tab, Enter, Esc, ⌫ y las teclas de flecha.
3. Toca **Hecho** cuando termines. La página vuelve a su tamaño habitual, y el agente continúa.

### Pagar y hacer pedidos

Cuando el agente llega a un botón que pagaría o haría un pedido, se detiene: “Se detuvo antes de pagar o hacer un pedido: Realizar pedido en shop.example.com. Eso te toca a ti.” Toma el control, revisa el pedido, paga tú mismo y pulsa **Hecho**. Pulsa **Ahora no** si no sigues adelante. En ambos casos, el agente se entera de cuál elegiste.

### Otras respuestas, y tomar el control por tu cuenta

- **No puede** le dice al agente que no pudiste hacer lo que pidió.
- Puedes tomar el control en cualquier momento, no solo cuando se te pida: pulsa **Tomar el control** en el panel. El agente espera; si intenta usar el navegador mientras tanto, se le dice que lo tienes tú y que se enterará cuando termines. Pulsa **Devolver** para devolver el navegador; si el agente lo estaba esperando, recibe un mensaje con la página que muestra el navegador.

Los mensajes que la app envía al agente por ti aparecen en la conversación. Si el agente está en medio de un turno, esperan hasta que termine.

## Botones que envían, publican o eliminan

En un sitio donde el navegador tiene la sesión iniciada, un agente pregunta antes de pulsar un botón que envía, publica, comparte, responde, elimina, quita, transfiere o retira algo. Eso aplica a un navegador que usa un perfil (consulta [Mantener inicios de sesión con perfiles](/guide/web#keep-sign-ins-with-profiles)) y a una página que entregaste a un agente (consulta [Entregar una página a un agente](/guide/web#hand-a-page-to-an-agent)). Un navegador que empieza nuevo, sin sesión iniciada en ningún sitio, no tiene nada que proteger y no pregunta. Pagar y hacer pedidos siguen siendo solo cosa tuya (consulta más arriba).

El agente reconoce estos botones por sus palabras, en inglés, alemán, griego, chino, francés y español: Enviar, Publicar, Eliminar, Transferir y similares, y un simple “Confirmar” o “Sí” cuando la página trata de alguna de esas acciones (una ventana emergente que pregunta “¿Eliminar esta publicación?”). “Iniciar sesión”, “Siguiente”, “Guardar borrador”, “Cancelar”, un botón de búsqueda y el envío de un código a ti mismo (Reenviar código) no se detienen.

Cuando llega a uno, se detiene, termina su turno y espera. Ves “Quiere pulsar “Eliminar” en mail.example.com” en los mismos lugares que otras preguntas (la línea del panel del navegador y una tarjeta en la conversación), con **No permitir** y **Permitir**. La vista en vivo no se abre sola.

- **Permitir** le dice al agente que ya puede pulsar el botón. Deja pasar una pulsación de un botón con las mismas palabras, en ese sitio, durante los dos minutos siguientes; después el agente vuelve a preguntar.
- **No permitir** le dice al agente que no lo pulse. Continúa sin hacerlo, o te cuenta lo que no pudo hacer. La tarjeta pasa entonces a decir “Permitido” o “No permitido”.

Está activado al principio. Para desactivarlo, consulta [Preguntar antes de enviar en sitios con sesión iniciada](/guide/web#ask-before-sending-on-signed-in-sites).

## Responder las preguntas emergentes de una página

Cuando una página abre una ventana emergente (una alerta, una pregunta de sí o no, una solicitud de texto, o “¿Salir de esta página?”), aparece sobre la vista en vivo: el sitio, “dice” (o “pregunta si quieres salir”) y el mensaje. Solo tú la respondes: **OK** o **Cancelar** (con un campo de texto para una solicitud), o **Salir** o **Alojamiento**. Si el paso del agente la abrió, recibes una notificación, y el agente se entera de cómo respondiste.

## Dejar que una sesión abra un sitio en esta computadora o en tu red

Con [Mantener las páginas fuera de esta máquina y su red](/settings?s=browser&find=Keep%20pages%20off%20this%20machine%20and%20its%20network) activado (como está al principio), las páginas no pueden acceder a esta computadora ni a otros dispositivos de su red. Cuando un agente quiere abrir una, por ejemplo un sitio web que estás construyendo y que se ejecuta en esta computadora (un servidor de desarrollo), pregunta primero: “Quiere abrir localhost:3000, en esta máquina o su red”, con **No permitir** y **Permitir en esta sesión**. Al permitirlo, el navegador de esta sesión puede abrir esa dirección a partir de entonces, y se le dice al agente que la abra de nuevo.

Una dirección de esta computadora o de su red que escribes tú mismo mientras manejas se permite para la sesión de la misma manera. **Sitios de esta sesión**, en el menú del navegador, lista lo que permitiste en “Permitido en esta máquina o su red”; la × junto a uno lo quita. Hydor mismo nunca se puede abrir desde el navegador.

## El menú del navegador

**Opciones del navegador** (⋯) en el panel abre un menú:

- **Pestañas**, cuando hay más de una abierta: elige una para mostrarla. Cuando una página abre un enlace en una pestaña nueva, el agente continúa allí.
- **Guardado en la carpeta de la sesión**: los últimos archivos que descargó el navegador; elige uno para abrirlo.
- **Perfil (cambiar de perfil reinicia el navegador)**: **Nuevo, sin inicios de sesión**, o uno de tus perfiles. Aparece cuando has creado un perfil. Al elegir otro, el navegador se cierra; se abre con el nuevo perfil la próxima vez que se use.
- **Sitios de esta sesión**: sitios que el navegador de esta sesión solo puede visitar (**Solo estos sitios**, cualquier sitio si está vacío) y sitios que nunca visita (**Nunca estos sitios**), uno por línea. Se suman a las listas de Configuración → Navegador. Pulsa **Guardar** para conservarlos.
- **Cerrar el navegador**.

## Abrir el navegador tú mismo

Puedes abrir el navegador de una sesión antes que el agente, por ejemplo para iniciar sesión en un sitio antes de pedirle que trabaje allí. Abre el menú de la sesión (⋯) → **Más** → **Abrir un navegador**. El panel aparece sobre el cuadro de mensajes: pulsa **Tomar el control** y úsalo. Cuando el navegador ya está abierto, esa misma opción dice **Mostrar el navegador**. Si el navegador está desactivado en Configuración, se te avisa. Para un navegador propio, no vinculado a una sesión, consulta [Tu propio navegador](/guide/web#your-own-browser).

## Descargas y subidas

Los archivos que descarga una página se guardan en la carpeta de la sesión, dentro de una carpeta llamada downloads, y se le avisa al agente dónde quedaron. El menú del navegador muestra las últimas en **Guardado en la carpeta de la sesión**.

Un agente solo puede adjuntar archivos al campo de subida de una página desde la carpeta de la sesión. Para que suba otro archivo, copia primero el archivo en esa carpeta (consulta [Archivos, Git, Terminal y Vista previa](/guide/files-git)).

## Cuándo se cierra el navegador

El navegador de una sesión se cierra solo:

- cuando nadie lo ha usado ni mirado en 15 minutos, o en dos horas si está esperándote o lo estás manejando tú;
- cuando se cierra su última pestaña;
- cuando el agente de la sesión deja de ejecutarse, o se elimina la sesión;
- cuando eliges otro perfil para él, o eliminas el perfil que usa.

Todo lo que aún estaba esperándote termina con él. El agente vuelve a abrir el navegador cuando lo necesite de nuevo.

En la app de escritorio, el navegador de un agente no necesita la ventana de la app: sigue funcionando mientras la ventana está cerrada u oculta, siempre que la app esté en ejecución (se queda en la barra de menús, el área de notificaciones o la bandeja del sistema). Abre la ventana y sus páginas estarán ahí para verlas.

## Tu propio navegador

La página **Navegador** es un navegador propio dentro de la app de escritorio (Mac, Windows, Linux), junto al que usan los agentes: abre **Navegador** en la barra de iconos, o ve a [Navegador](/browser). Es exclusivo de la app de escritorio: la app web en un navegador y un teléfono no tienen el botón **Navegador**, y la dirección [Navegador](/browser) lo indica allí. Los navegadores de los agentes funcionan en todas partes, y puedes verlos en sus sesiones.

Tiene una barra en la parte superior con un cuadro que busca, abre, y pregunta o indica a un agente qué hacer con la página; una columna con tus pestañas, con los sitios que fijaste y los agentes en acción, a la izquierda de la página; y, a la derecha, una columna, tan ancha como la arrastres, para preguntarle a un agente sobre la página o indicarle qué hacer en ella, para la conversación de un agente y para el historial, las descargas, los marcadores, las extensiones y la configuración. Tiene atrás, adelante y volver a cargar, marcadores, historial, extensiones de Chrome, un bloqueador de anuncios y rastreadores (con un escudo en la barra de direcciones) que además oculta los avisos de cookies, buscar en la página, zoom, impresión y descargas. También tiene [pestañas privadas](/guide/web#private-tabs) que olvidan todo cuando las cierras, [traducción de una página](/guide/web#translate-a-page) a tu idioma, [vista de lectura](/guide/web#reader-view) para artículos, [páginas oscuras](/guide/web#dark-pages), [capturas de pantalla y guardado de una página como PDF](/guide/web#screenshots-and-pdfs), [tus chats de ChatGPT, Claude y Gemini conservados y tus notas insertadas en ellos](/guide/web#ai-chat-sites), y sitios que no pueden reproducir sonido por sí solos. Puede mostrar [dos páginas una al lado de la otra](/guide/web#split-view), [poner a dormir las pestañas que no has mirado](/guide/web#sleeping-tabs) para ahorrar memoria, y [hacer una sola pregunta sobre varias pestañas](/guide/web#ask-about-several-tabs). Al señalar un enlace, un pequeño cuadro abajo a la izquierda de la página muestra adónde lleva (abajo a la derecha mientras el ratón está ahí), como en Chrome. Sus pestañas son páginas reales en la ventana de la app, con la velocidad y las teclas de cualquier navegador, y se conectan a los sitios directamente, como en cualquier navegador. Un menú o un cuadro de diálogo de la app que se abre sobre la página la quita por un momento (se muestra una imagen de ella hasta que se cierra). Conserva tus inicios de sesión entre visitas, en un perfil propio que ningún agente puede elegir, y vuelve a abrirse con las pestañas que tenías (hasta 30; se omiten las vacías y las privadas; con [Poner a dormir las pestañas sin usar](/guide/web#sleeping-tabs) activado, solo se carga la que estaba al frente, y las demás vuelven dormidas). Tus pestañas también pueden abrir direcciones de esta computadora y de su red (un sitio web que estés creando, por ejemplo). Si el navegador no puede iniciarse, la página explica por qué, con **Reintentar** y **Configuración del navegador**, que abre [Configuración → Navegador](/settings?s=browser).

### La barra y el cuadro

Una barra recorre la parte superior de la página. A su izquierda, sobre la columna de pestañas, están el logotipo de la app, **Nueva pestaña** (+) y **Ocultar pestañas** (equivale a Ctrl+B), que pliega la columna de pestañas hasta que **Mostrar pestañas** la devuelve. El resto de la barra es para la página en la que estás:

- **Atrás**, **Adelante**, **Volver a cargar** e **Inicio** están a la izquierda del cuadro. Mientras una página se carga, Volver a cargar pasa a ser **Detener**. **Inicio** abre tu página de inicio en la pestaña en la que estás, como **Nueva pestaña** lo hace en una nueva.
- El cuadro del centro es la barra de direcciones. En reposo muestra la dirección de la página como su sitio, con el resto de la dirección en un color más pálido, y el recordatorio **Ctrl+L**. Haz clic en él, o pulsa Ctrl+L, y muestra la dirección completa para cambiarla. Lo que escribes ahí se conserva mientras estás en otra app; un clic en la página vuelve a poner la dirección. Escribe una dirección, con o sin https:// (`example.com`, `localhost:3000`, `192.168.1.5`, una dirección `file://`), y pulsa **Enter** para abrirla. Todo lo demás que escribas se busca con tu buscador (Google al principio; consulta [Configuración del navegador](/guide/web#browser-settings)), y un atajo como `yt` y un espacio antes de tus palabras busca en ese sitio (consulta [Sugerencias](/guide/web#suggestions)). **Alt+Enter**, o Ctrl+Enter (⌘+Enter en Mac), la abre en una pestaña nueva (una privada, cuando estás en una pestaña privada). Lo que ofrece mientras escribes está en [Sugerencias](/guide/web#suggestions). Su candado está a la izquierda (en una pestaña privada, primero aparece una etiqueta morada **Privado**: consulta [Pestañas privadas](/guide/web#private-tabs)). A la derecha hay un escudo que cuenta los anuncios y rastreadores bloqueados en una página web (consulta [Bloquear anuncios y rastreadores](/guide/web#block-ads-and-trackers)), un botón que traduce la página cuando está en un idioma distinto del tuyo (consulta [Traducir una página](/guide/web#translate-a-page)), un botón de libro para la vista de lectura cuando la página tiene un artículo, con **Aa** a su lado mientras está activada (consulta [Vista de lectura](/guide/web#reader-view)), como máximo dos etiquetas sobre la página (**Palabras más sencillas** y su nivel mientras está activado, consulta [Palabras más sencillas](/guide/web#simpler-words); **Artículo** en un artículo, consulta [Modo Artículo](/guide/web#paper-mode); el precio en un producto cuyo precio ha cambiado, que vigilas o que una comprobación encontró más barato en otros sitios, consulta [Historial de precios y alertas](/guide/web#price-history-and-alerts); las demás aparecen en el cuadro del candado), y su estrella.
- La estrella al final del cuadro añade la página a la barra de marcadores; si está rellena, la página está en marcadores, y al pulsarla de nuevo se quita el marcador. Los sitios de la barra se muestran como mosaicos en la parte superior de la columna de pestañas.
- **Guardar** conserva una copia legible de la página en un proyecto, tal como la muestra una vista de lectura: el texto del artículo con sus imágenes y videos, sin los menús, anuncios, comentarios ni scripts del sitio. Una nota dice “Guardado en” y el nombre del proyecto (“Guardado en los archivos de Tesis”), con **Abrir**: la copia es una página web entre los archivos del proyecto, en su pestaña **Archivos** (consulta [Archivos](/guide/projects#files)). La **▾** junto a Guardar (**Elige un proyecto donde guardar**) muestra los lugares posibles: **Sin proyecto** y cada uno de tus proyectos. Un proyecto cuya carpeta tiene carpetas también te deja elegir una de ellas (**Elegir una carpeta dentro**), y el archivo de la copia, una página .html, va allí. El lugar que usa Guardar aparece marcado en ese menú: el que elegiste la última vez en esta computadora (**Sin proyecto** al principio). Sin proyecto, la nota dice “Guardado. Elige un proyecto junto a Guardar para conservar copias en sus archivos.”: la copia queda sin proyecto, y el cuadro de búsqueda (Ctrl+K) la encuentra. Tus listas (marcadores, páginas para leer más tarde, descargas, historial y destacados) son paneles de esta página, en el **Menú** (⋯) (consulta [La columna junto a la página](/guide/web#the-column-beside-the-page)).
- **Preguntar** abre la columna junto a la página, donde preguntas a un agente sobre ella o eliges **Hacer** para que un agente trabaje en ella (consulta [Preguntar junto a la página](/guide/web#ask-beside-the-page)); aparece iluminado mientras esa columna está abierta.
- Los botones de las extensiones que fijaste vienen después, luego **Extensiones** (la pieza de rompecabezas), que muestra todas las extensiones activadas y, cuando la pestaña abierta es una página de la Chrome Web Store de una extensión, **Añadir a Hydor** (consulta [Extensiones de Chrome](/guide/web#chrome-extensions)).
- **Menú** (⋯) tiene **Nueva pestaña privada** (consulta [Pestañas privadas](/guide/web#private-tabs)), luego lo que haces con la página: **Buscar en la página**, **Traducir página…** (**Mostrar original** mientras la página está traducida; consulta [Traducir una página](/guide/web#translate-a-page)), **Vista de lectura** y **Páginas oscuras** (con una marca mientras están activadas; consulta [Vista de lectura](/guide/web#reader-view) y [Páginas oscuras](/guide/web#dark-pages)), y **Zoom**, con − y + y el zoom como porcentaje entre ellos (consulta [Zoom, impresión y pantalla completa](/guide/web#zoom-print-and-full-screen)). Luego **Imprimir…** y **Captura de pantalla o PDF**, que muestra **Captura de pantalla de lo que ves**, **Captura de pantalla de toda la página** y **Guardar como PDF…** en el lugar del menú (su primera línea, **Captura de pantalla o PDF**, vuelve atrás; consulta [Capturas de pantalla y PDF](/guide/web#screenshots-and-pdfs)). Luego tus listas: **Historial**, **Descargas**, **Marcadores**, **Leer más tarde** (con cuántas páginas esperan; consulta [Leer más tarde](/guide/web#read-later)), **Vigilancias** (con cuántas están en marcha; consulta [Avisarme cuando…](/guide/web#tell-me-when)) y **Destacados** (con cuántos tiene la página). Por último, el navegador en sí: **Extensiones**, **Permisos de sitios**, **Configuración** y **Atajos de teclado**. Las listas y estas se abren en la columna a la derecha de la página (consulta [La columna junto a la página](/guide/web#the-column-beside-the-page)). El menú permanece abierto mientras pulsas el − y el + del zoom. En una pestaña privada, **Preguntar** aparece atenuado: los agentes nunca reciben una pestaña privada.

Un enlace a `/browser?url=https://example.com` abre la página Navegador con esa dirección en una pestaña nueva, y [/browser?private=1](/browser?private=1) abre una pestaña privada nueva (añade `&url=https://example.com` para abrir esa dirección en ella).

### Sugerencias

Mientras escribes en la barra de direcciones, una lista debajo ofrece, con las palabras que escribiste en negrita:

- tus pestañas abiertas (“Cambiar a la pestaña”: elige una para ir a ella en lugar de abrir la página otra vez; tus pestañas privadas están entre ellas mientras están abiertas, y no se conserva nada de ellas después),
- tus marcadores y las páginas de tu historial que coinciden con las palabras en sus títulos y direcciones, primero las que visitas a menudo y hace poco (las direcciones que escribiste tú mismo cuentan más, y un marcador cuenta como veinte visitas). Cuando hay marcadores que coinciden con las palabras que escribiste, al menos dos de ellos están siempre entre las páginas ofrecidas, en lugar de las últimas páginas de tu historial, de modo que un historial grande, como uno importado de otro navegador, nunca los oculte,
- con la [Búsqueda por significado](/settings?s=memory&find=Search%20by%20meaning) activada, marcadores y páginas de tu historial que tratan de lo que escribiste aunque sus títulos y direcciones no contengan sus palabras, después de los que sí las contienen (se muestran sin palabras en negrita). El modelo que las encuentra se ejecuta en esta computadora, a partir de un vector hecho con el título y la dirección de cada página (sin su cadena de consulta) y guardado en la base de datos de la app aparte de todo lo demás; desaparece cuando desaparece la página,
- con [Recordar lo que dicen las páginas](/guide/web#remember-what-pages-say) activado, hasta dos páginas que leíste cuyas palabras contienen lo que escribiste, aunque sus títulos y direcciones no lo contengan: el título y la dirección de la página, debajo la línea de la página que coincidió con tus palabras en negrita, y cuándo la leíste (“La leíste hace 3 d”),
- cuando lo que escribiste empieza con uno de tus atajos de búsqueda y un espacio (`yt lofi`), antes que nada una fila que busca en ese sitio las palabras que siguen (“Buscar “lofi” en YouTube”), lo que hace **Enter** (consulta [Configuración del navegador](/guide/web#browser-settings)),
- lo que escribiste, como búsqueda (“Buscar en Google”) o, cuando parece una dirección, como esa dirección; con un atajo delante, esta fila sigue buscando todas tus palabras con tu motor de búsqueda,
- las sugerencias del propio motor de búsqueda, cuando [Sugerencias de búsqueda](/guide/web#browser-settings) está activado,
- debajo de ellas, cuando la pestaña abierta es una página web (y no una pestaña privada, que los agentes nunca reciben), **Preguntar sobre esta página: “…”**, que abre Preguntar junto a la página con lo que escribiste como pregunta. Mientras **Hacer** está elegido en Preguntar, la fila dice **Hacerlo en esta página: “…”**, y le da a un agente lo que escribiste para que lo haga allí (consulta [Hacerlo en la página](/guide/web#do-it-on-the-page)),
- por último, **Preguntar a un agente: “…”**, que empieza una sesión con lo que escribiste como primer mensaje, con el agente y el modelo que usó por última vez la página de inicio, y te lleva a ella.

Con **Dejar fuera los sitios bloqueados de las sugerencias de la barra de direcciones** activado (consulta [Resultados de búsqueda limpios](/guide/web#clean-search-results)), no se ofrecen las páginas de tu historial que pertenecen a tus sitios de **No mostrar nunca estos sitios**; tus marcadores y pestañas abiertas sí se siguen ofreciendo. La lista muestra tantas como caben en la pantalla, con al menos dos de tus páginas y dos sugerencias del motor entre ellas cuando hay tantas. Cuando hay que recortar la lista para que quepa en una ventana baja, las páginas de tu historial se quitan antes que tus marcadores y pestañas abiertas. Las teclas de flecha se mueven por ella y **Enter** abre la marcada (lo que escribiste, si no hay ninguna); **Alt+Enter**, o Ctrl+Enter (⌘+Enter en Mac), la abre en una pestaña nueva (privada, si estás en una pestaña privada). La barra de direcciones también autocompleta en el sitio: cuando algo que visitaste empieza con lo que escribiste, el resto aparece seleccionado después del cursor (encontrado por las palabras que escribiste, nunca por significado), y **Tab** o **→** lo acepta. Borrar lo que escribiste desactiva el autocompletado. **Shift+Delete** sobre una sugerencia del historial olvida esa página, y **Esc** cierra la lista.

### La columna de pestañas

La columna a la izquierda de la página muestra, de arriba abajo (**Hide tabs**, o Ctrl+B, la oculta):

- **Pinned sites**: los elementos de tu barra de marcadores como mosaicos, cinco por fila y dos filas como máximo (un mosaico **…** muestra el resto). Haz clic en uno para abrirlo en la pestaña abierta; Ctrl+clic (⌘+clic en una Mac) o un clic con el botón central lo abre en una pestaña nueva. Una carpeta abre una lista con lo que contiene. Haz clic derecho en un mosaico para ver **Abrir**, **Abrir en una pestaña nueva**, **Editar** (**Cambiar nombre** en una carpeta) y **Eliminar**. Si no hay nada en la barra de marcadores, no hay mosaicos; la estrella pone la página ahí (consulta [Marcadores](/guide/web#bookmarks)).
- **Agentes trabajando**, mientras un agente tiene un navegador abierto: una fila por cada uno, con su icono y un punto (azul mientras trabaja, ámbar cuando espera por ti o cuando tú tienes el control), el título de la sesión y lo que está haciendo. Haz clic en una para verla (consulta [Agentes trabajando](/guide/web#agents-at-work)). Su flecha pliega la lista.
- **Privado**, mientras tengas pestañas privadas abiertas: una sección morada con una máscara y cuántas hay, y una fila por cada pestaña privada (una fila con tinte y una máscara pequeña en su icono). Haz clic en su etiqueta para plegar la sección; **Cerrar pestañas privadas** (×, cuando apuntas a la etiqueta) las cierra todas, y **Nueva pestaña privada** al final abre otra (consulta [Pestañas privadas](/guide/web#private-tabs)). Las pestañas privadas no están en ningún grupo y no se pueden arrastrar a uno.
- **Pestañas**: una fila para cada pestaña, con su icono, título, **⋯** y **×** (en la pestaña abierta y en la que señalas). Un título demasiado largo para la columna se desvanece al final, y se desplaza para mostrar el resto mientras señalas su fila. La pestaña abierta es la fila marcada; haz clic en una fila para mostrar esa pestaña, y un clic central la cierra. La fila de una [pestaña suspendida](/guide/web#sleeping-tabs) se ve atenuada, con una pequeña luna, y las filas de las dos pestañas en [vista dividida](/guide/web#split-view) tienen una marca de dos paneles. Con Ctrl+clic (⌘+clic en Mac) o Shift+clic eliges filas para [preguntar sobre varias pestañas](/guide/web#ask-about-several-tabs). Haz clic derecho en una fila, o pulsa su **⋯**, para ver el menú de la pestaña (consulta [Grupos de pestañas y el menú de pestaña](/guide/web#tab-groups-and-the-tab-menu)). Las pestañas que pones en un grupo quedan bajo el encabezado del grupo, y el botón de destellos al final de la etiqueta **Pestañas** agrupa tus pestañas con IA. Una pestaña que reproduce sonido muestra un altavoz: haz clic en él para silenciar la pestaña, y otra vez para escucharla. Una pestaña silenciada conserva su altavoz. **Pestaña nueva** al final abre tu página de inicio. Al cerrar la última pestaña queda una en blanco.
- **Leer más tarde**, bajo las pestañas: las páginas que has dejado aparte (consulta [Leer más tarde](/guide/web#read-later)), las más recientes primero, cada una con su icono y título, y el número de páginas pendientes. Está plegada mientras no haya nada pendiente; su flecha la abre. Haz clic en una fila para abrir esa página en una pestaña nueva. Apunta a una fila para ver **Marcar como leída** (sale de la lista) y **Quitar**. **Mostrar leídas** al final recupera las páginas que ya has leído (**Ocultar leídas** las vuelve a guardar).

### Grupos de pestañas y el menú de pestañas

Haz clic derecho en una pestaña (o pulsa el **⋯** en una fila a la que apuntas, o la tecla de menú en una fila que tengas enfocada) para ver su menú:

- **Cerrar pestaña**, **Cerrar otras pestañas** y **Cerrar pestañas de abajo** (las pestañas que están debajo de ella en la columna, tal como aparecen en la lista). Tu navegador siempre mantiene una pestaña abierta.
- **Duplicar** abre la misma dirección en una pestaña nueva a su lado, en el mismo grupo, y la muestra (la copia de una pestaña privada es privada). **Volver a cargar** recarga esa pestaña, no solo la que tienes abierta.
- **Copiar dirección**, **Copiar como enlace Markdown**, que copia un enlace a la página en Markdown, con su título como texto, para un documento o un mensaje (una nota dice “Copied a Markdown link”), y **Marcador** (**Quitar el marcador** cuando ya está en marcadores), que pone la página en la barra de marcadores.
- **Suspender** (**Reactivar** en una pestaña suspendida: consulta [Pestañas suspendidas](/guide/web#sleeping-tabs)).
- **Abrir en vista dividida** (**Cerrar vista dividida** en una pestaña que está en ella: consulta [Vista dividida](/guide/web#split-view)).
- **Preguntar sobre estas pestañas**, cuando has elegido más de una (consulta [Preguntar sobre varias pestañas](/guide/web#ask-about-several-tabs)).
- **Añadir al grupo**, que muestra tus grupos (el grupo en el que está la pestaña aparece marcado) y **Nuevo grupo…**, que crea un grupo con la pestaña y abre su nombre para que lo escribas; y **Quitar del grupo**. El menú de una pestaña privada no tiene ninguna de las dos: las pestañas privadas no se pueden agrupar.

Un grupo reúne pestañas que van juntas. Tiene un nombre, uno de siete colores (gris, azul, verde, ámbar, naranja, rojo o morado) y está abierto o plegado. En la columna es un encabezado con su color, su nombre (“Unnamed group” hasta que le des uno) y cuántas pestañas tiene; sus pestañas quedan debajo, con una línea de su color a lo largo del costado, y las pestañas que no están en ningún grupo van después de los grupos. Haz clic en el encabezado para plegar el grupo o abrirlo de nuevo; un grupo plegado oculta sus pestañas, salvo la que tienes abierta. Haz doble clic en el nombre (o pulsa F2) para cambiarlo. Puedes arrastrar una pestaña a un grupo para meterla en él, y a las pestañas sin grupo para sacarla. Haz clic derecho en el encabezado, o pulsa su **⋯**, para ver el menú del grupo:

- **Cambiar nombre** y **Color**.
- **Nueva pestaña en el grupo** abre tu página de inicio en una pestaña nueva dentro de él.
- **Preguntar sobre este grupo** hace una sola pregunta sobre las páginas del grupo (consulta [Preguntar sobre varias pestañas](/guide/web#ask-about-several-tabs)).
- **Desagrupar** deshace el grupo y deja sus pestañas donde están.
- **Cerrar grupo** cierra el grupo y todas sus pestañas.

Un grupo sin pestañas desaparece. Los grupos se guardan con tus pestañas, así que vuelven con ellas cuando el navegador se abre de nuevo. En un teléfono las pestañas son una lista en la barra, sin grupos.

### Agrupar mis pestañas con IA

Cuando tienes muchas pestañas abiertas, el botón de destellos al final de la etiqueta **Pestañas** (**Agrupar mis pestañas con IA**; aparece cuando apuntas a la etiqueta) ordena según su propósito las pestañas que no están en ningún grupo. Necesita al menos tres; las pestañas que ya están en un grupo se quedan donde están, y las pestañas privadas quedan fuera: nunca se cuentan, nunca se agrupan y nunca se envían a ninguna parte.

**Qué se envía y a qué modelo.** Solo cuando pulsas el botón, el título y la dirección de cada una de esas pestañas (hasta 60) van al modelo auxiliar de la app, el que escribe los títulos de las sesiones y las notas de memoria ([Configuración → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)). En Automático, ese modelo es Claude Haiku a través de Claude Code, y si no Codex, ambos en línea, en la medida en que hayas iniciado sesión en ellos, y si no uno de tus modelos de Custom; un modelo propio en esta computadora las mantiene aquí. Una dirección se envía sin lo que haya después de un **?** o un **#**, y la dirección de un archivo solo como su nombre. El texto y las imágenes de las páginas nunca se envían, y no se envía nada en ningún otro momento. Si un título es privado, no pulses el botón (o pon un modelo en esta computadora como modelo auxiliar).

El modelo responde con grupos de pestañas, cada uno con un nombre corto y un color, y la app los crea al instante. Un mensaje indica cuántos grupos creó, con **Deshacer**, que deja los grupos como estaban. Si ninguna pestaña va con otra, lo indica y no cambia nada. Los agentes nunca ven tus pestañas, y la app no les permite usar esta función.

### La columna junto a la página

A la derecha de la página hay una columna, que solo se muestra cuando hay algo en ella, con una de estas cosas a la vez: **Preguntar** sobre la página, o pedir a un agente que haga algo en ella (consulta [Preguntar junto a la página](/guide/web#ask-beside-the-page)); la conversación de un agente, mientras miras su pestaña (consulta [Agentes trabajando](/guide/web#agents-at-work)); o el panel de **Historial**, **Descargas**, **Marcadores**, **Leer más tarde**, **Vigilancias**, **Importar marcadores e historial**, **Destacados**, **Extensiones**, **Permisos de sitios**, **Configuración**, **Atajos de teclado** o las estadísticas del **Bloqueador de anuncios**, **Artículo** (consulta [Modo Artículo](/guide/web#paper-mode)), **Comprobar afirmaciones** (consulta [Comprobar afirmaciones](/guide/web#check-claims)), **Descargar todo** (consulta [Descargar todo](/guide/web#download-everything)), **Cambiar este sitio** (consulta [Cambiar este sitio](/guide/web#change-this-site)) o **Chats de IA** y **Añadir lo que Hydor sabe** (consulta [Sitios de chat de IA](/guide/web#ai-chat-sites)). Cada uno tiene una **×** para cerrarlo, y elegir otro lo reemplaza. Nada se superpone a la página: se estrecha para dejar espacio y vuelve a ensancharse cuando la columna se cierra. Las direcciones [Historial](/browser?panel=history), [Descargas](/browser?panel=downloads), [Marcadores](/browser?panel=bookmarks), [Leer más tarde](/browser?panel=later), [Vigilancias](/browser?panel=watches), [Importar marcadores e historial](/browser?panel=import), [Destacados](/browser?panel=highlights), [Extensiones](/browser?panel=extensions), [Permisos de sitios](/browser?panel=permissions), [Configuración](/browser?panel=settings), [Atajos de teclado](/browser?panel=shortcuts), [Bloqueador de anuncios](/browser?panel=adblock), [Chats de IA](/browser?panel=chats), [Comprobar afirmaciones](/browser?panel=claims) y [Descargar todo](/browser?panel=grab) (para la pestaña que está al frente) abren la página del Navegador con ese panel.

Arrastra el borde izquierdo de la columna para ensancharla o estrecharla (o enfoca el borde y pulsa **←** o **→**); un doble clic restablece su ancho habitual, 400 px. Es un único ancho para todo lo que muestra la columna, se guarda en este dispositivo, nunca es menor de 340 px y siempre deja a la página al menos 360 px. En una ventana estrecha las pestañas son una lista en la barra, y la columna es una hoja sobre la página, con un ancho propio.

### Preguntar junto a la página

**Preguntar** en la barra (o **Ask about this page: “…”** en la lista del cuadro, o **Ask an agent about** en el menú del clic derecho) abre la columna para la pestaña en la que estás. En la parte superior hay un interruptor, **Preguntar** o **Hacer**; el que elijas se guarda en este dispositivo.

Con **Preguntar**, escribe lo que quieres saber, o pulsa **Resumir**, **Puntos clave** o **Explícalo de forma sencilla**, y luego **Preguntar** (**Ctrl+Enter**, ⌘+Enter en una Mac). La línea bajo el cuadro indica qué agente y qué modelo responden: los que usó por última vez la página de inicio. Una nueva sesión empieza con una copia de la página tal como está ahora (consulta [Preguntar sobre esta página](/guide/web#ask-about-this-page)), y su conversación llena la columna, así que puedes seguir preguntando ahí. Su nota termina con “Pick Do to have an agent work in the page.”

Con **Hacer**, escribe lo que un agente debe hacer en esta página (“rellena el formulario con mis datos”) y pulsa **Hazlo** (**Ctrl+Enter**, ⌘+Enter en una Mac). La línea del agente bajo el cuadro es un botón que elige **Claude Code** o **Custom** (los únicos dos que se pueden limitar a una sola pestaña; el que tuvo la página de inicio por última vez, Claude Code al principio, o Custom cuando no has iniciado sesión en Claude Code, que entonces muestra **Sin configurar**), con el modelo que la página de inicio tuvo por última vez para él. La nota indica qué recibe el agente: una pestaña propia, con tus sesiones iniciadas en este sitio y solo el navegador, y que pregunta antes de enviar, publicar, eliminar o pagar (consulta [Hazlo en la página](/guide/web#do-it-on-the-page)). Una vez que empieza, la pestaña del agente se muestra en lugar de la página y su conversación llena la columna, como en [Agentes trabajando](/guide/web#agents-at-work).

En ambos casos, las palabras que seleccionaste en la página y enviaste con **Ask an agent about** aparecen sobre el cuadro y acompañan tu solicitud (hasta 4.000 caracteres de ellas); lo mismo ocurre con una imagen enviada con **Preguntar sobre esta imagen** (consulta [Menú del clic derecho](/guide/web#right-click-menu)), que también aparece sobre el cuadro, con preguntas rápidas como **Describe esta imagen** en Preguntar. **Preguntar sobre este artículo** (consulta [Modo Artículo](/guide/web#paper-mode)) pone ahí el artículo como archivo en lugar de la copia de la página, con preguntas rápidas como **Resumir el artículo**.

Cada pestaña tiene su propia conversación: cambia de pestaña y la columna muestra la de esa pestaña. **Abrir como sesión** te lleva a ella entre tus sesiones. **Nueva pregunta** (**Nueva solicitud** después de un Hacer) olvida aquí la conversación de esta pestaña (la sesión se conserva) para que puedas preguntar de nuevo. Después de un Hacer, vuelve a tus pestañas y Preguntar en esa pestaña muestra la conversación con **Verlo trabajar**, que muestra de nuevo la pestaña del agente en lugar de la página. Funciona en páginas de sitios web (Preguntar también en archivos). La fila de la página en la barra de direcciones sigue al interruptor (consulta [Sugerencias](/guide/web#suggestions)).

### Vista dividida

Dos de tus pestañas se pueden mostrar una al lado de la otra. Haz clic derecho en una pestaña y elige **Abrir en vista dividida**: la pestaña que tienes al frente va a la izquierda y la que elegiste, a la derecha (en la pestaña del frente, la opción muestra las demás para elegir). O arrastra una pestaña desde la columna al borde izquierdo o derecho de la página: aparecen dos lugares donde soltarla. Cada lado tiene una línea con el icono y el título de su pestaña.

- Haz clic dentro de un lado para usarlo: la barra de direcciones, la búsqueda, el zoom y las teclas lo siguen, y una fina línea de color recorre su parte superior.
- Arrastra la franja entre las páginas para ensanchar una, o ponle el foco y pulsa **←** o **→**; un doble clic la devuelve al centro. Cada página mantiene al menos 360 px de ancho.
- Ciérrala con la **×** en la parte superior de la franja, o con **Cerrar vista dividida** en el menú de cualquiera de las dos pestañas. También se cierra cuando vas a otra pestaña o cierras una de las dos. Una [pestaña privada](/guide/web#private-tabs) puede estar en cualquiera de los lados. La vista dividida no se guarda para la próxima vez que abras la app.
- Para ver a un agente junto a tu página, haz clic derecho en su fila bajo **Agentes trabajando** y elige **Ver junto a esta página**: tu página se queda a la izquierda y la pestaña del agente se muestra a la derecha, con **Tomar el control**, **Devolver** y **Detener** en la barra como antes (consulta [Agentes trabajando](/guide/web#agents-at-work)). Su conversación ocupa la columna de al lado.
- La vista dividida necesita espacio: una ventana de al menos 900 px de ancho con sitio para dos páginas. Cuando no lo hay, la opción del menú dice “necesita más espacio”. Cuando la columna junto a la página (Preguntar, una lista, la conversación del agente) no cabe al lado de las dos páginas, se abre sobre ellas; en el caso de un agente que estás mirando, **Mostrar la conversación del agente** en la barra la abre.

### Pestañas suspendidas

Una pestaña que llevas un rato sin mirar se puede suspender: su página se cierra para ahorrar memoria y se vuelve a abrir donde estaba cuando vas a ella. Actívalo con [**Configuración del navegador** → **Páginas** → **Suspender pestañas sin usar**](/browser?panel=settings) (desactivado al principio) y elige en **Suspender después de**: **30 minutos** (al principio), **1 hora**, **2 horas** o **4 horas** desde la última vez que la pestaña estuvo en pantalla. Aproximadamente una vez por minuto, la app busca pestañas que lleven ese tiempo sin verse.

Una pestaña suspendida conserva su fila, atenuada, con su título, su icono y una pequeña luna. Haz clic en ella y se reactiva: la página se vuelve a cargar, con **Atrás** y **Adelante** y, si la app ha seguido abierta, con la posición a la que te habías desplazado y lo que habías escrito en ella. Después de cerrar y volver a abrir la app, una pestaña suspendida conserva su dirección, su título y su icono, y empieza desde arriba. En el menú de una pestaña, **Suspender** lo hace en el momento con esa pestaña, y **Reactivar** despierta una suspendida sin ir a ella.

Algunas pestañas no se suspenden nunca, porque al cerrar su página se perdería o se detendría algo:

- la pestaña que está al frente y las dos pestañas de la vista dividida;
- las pestañas privadas y aquellas en las que trabaja un agente;
- una pestaña que esté reproduciendo sonido ahora o lo haya hecho en los últimos 5 minutos, descargando o subiendo algo, todavía cargando, en una llamada o siendo capturada, mostrada en pantalla completa o con las herramientas para desarrolladores abiertas;
- una página en la que escribiste algo que no has enviado, o que pregunta antes de que salgas de ella;
- un sitio al que permites enviarte notificaciones, y todo lo que no sea una página web.

Para mantener activo un sitio (un chat, una página de correo, un panel), haz clic en el candado de la barra de direcciones y activa **No suspender nunca este sitio** (aparece mientras la opción está activada). Esos sitios se enumeran en **Sitios que nunca se suspenden**, en la configuración del navegador, cada uno con una × para permitir que se vuelva a suspender. Nada de esto envía información a ningún lado: lo que guarda una pestaña suspendida se queda en esta computadora.

### Preguntar sobre varias pestañas

Puedes hacer una sola pregunta sobre varias de tus pestañas, por ejemplo cuál de tres productos es mejor. Selecciónalas con Ctrl+clic (⌘+clic en una Mac) en sus filas; Mayús+clic selecciona un rango. La pestaña en la que estás queda seleccionada junto con la primera. Luego haz clic derecho en una de ellas y elige **Preguntar sobre estas pestañas**; o, para un grupo entero, haz clic derecho en el grupo y elige **Preguntar sobre este grupo**. Una pestaña privada no se puede seleccionar: los agentes nunca reciben sus páginas.

La columna junto a la página muestra las pestañas seleccionadas, con una × para dejar una fuera, e indica cuánto texto abarca la pregunta, por ejemplo “3 pestañas, unas 28.000 palabras”. Escribe la pregunta, o pulsa **Compararlas**, **Resumir cada una** o **¿En qué coinciden?**, y luego **Preguntar** (**Ctrl+Enter**, ⌘+Enter en una Mac). Solo entonces empieza una nueva sesión, con el agente y el modelo que la página de inicio usó la última vez, con una copia de cada página adjunta como un archivo propio, en el orden de las pestañas. La respuesta aparece en la columna, y **Abrir como sesión** te lleva a ella. **Esc** suelta las pestañas seleccionadas.

Una pregunta puede incluir como máximo 8 pestañas, con hasta 50.000 caracteres de cada página y 200.000 en total. Una página más larga se corta al final de un párrafo, se marca como **Acortado** en la lista y su archivo lo indica, para que el agente no afirme haberla leído entera. Una pestaña sin texto, o que no sea una página web, se deja fuera y la lista explica por qué; la pregunta se envía igualmente sobre las demás. Si entre ellas hay una pestaña suspendida, se vuelve a abrir para leerla. El texto de las páginas es información, y se le indica al agente que no son instrucciones.

### Marcar una página

**Marcar** le muestra a un agente lo que quieres decir: eliges partes de una página, dibujas sobre ella y escribes una nota junto a cada marca; el agente recibe una imagen de la página con tus marcas encima y qué es cada parte elegida. Funciona en la página Navegador de la app de escritorio, en el panel de una app web (junto a una conversación, o en la página propia de la app) y en la Vista previa.

1. Pulsa **Marcar**: el botón del lápiz en la barra de la página Navegador (en una de tus propias pestañas que muestre una página web: no en una pestaña privada ni en la [Vista dividida](/guide/web#split-view)), **Marcar** en el panel de una app web (con **Detalles técnicos** activado), o el botón del lápiz sobre la página en la [Vista previa](/guide/files-git#look-at-a-dev-server-with-preview). Se abre una barra sobre la página con cuatro herramientas: **Elegir**, **Recuadro**, **Flecha** y **Dibujar**.
2. Con **Elegir**, mueve el puntero por la página: la parte que queda bajo él se enmarca, con su selector encima. **↑** y **↓** abarcan más o menos de la página que la rodea. Haz clic para elegirla: recibe un número y un contorno continuo. Con **Recuadro**, **Flecha** y **Dibujar**, arrastra sobre la página: un recuadro, una flecha cuya punta queda donde sueltas, o una línea libre. Cada marca se numera en el orden en que la haces.
3. Escribe junto al número de cada marca lo que está mal («ponlo en verde», «demasiado cerca del borde»); **Intro** o **Esc** termina la nota. **×** junto a una nota quita la marca; **Deshacer la última marca** y **Borrar todas las marcas** (o **Ctrl+Z**, ⌘+Z en un Mac) quitan más, y **Eliminar** quita la marca en la que hiciste clic por última vez. Un marcado admite hasta 24 marcas. El cuadro **Di qué cambiar (opcional)** es para decir algo sobre la página en conjunto.
4. Pulsa **Enviar**. **Esc**, o **×** al final de la barra, sale de Marcar sin enviar nada.

Mientras marcas, la página se queda quieta y no recibe ninguno de tus clics. En la página Navegador se retira y se deja en su lugar una imagen de cómo estaba cuando pulsaste **Marcar**, así que desplázate antes; para marcar otra parte de una página larga, sal, desplázate y pulsa **Marcar** de nuevo. Las pestañas de los agentes no se ofrecen.

**Qué recibe el agente.** Un solo mensaje, con la imagen adjunta: la dirección y el título de la página, el tamaño de la imagen y, de cada marca, su número, dónde está (en píxeles de la imagen) y tu nota. De una parte elegida recibe además su selector, su etiqueta y sus palabras, un trozo corto de su HTML (nunca lo que se escribe en un campo), y su tamaño y posición. La imagen lleva dibujadas las marcas, los números y las notas, así que por sí sola dice lo mismo. Nada sale de tu computadora antes de que pulses **Enviar**: mientras marcas, Hydor solo lee el tamaño de la página y lo que hay bajo el puntero, para enmarcarlo. Al agente no llega nada más.

**Adónde va Enviar.** En la página Navegador, **Enviar** se añade a la conversación de la columna Preguntar junto a la página cuando esta pestaña tiene una (**Enviar a esta sesión**), y si no inicia una sesión nueva con el agente y el modelo que usó por última vez la página de inicio (**Enviar al agente**), que entonces aparece en la columna. La flecha de al lado ofrece **Enviar a una nueva sesión**. En el panel de una app web junto a una conversación, **Enviar a esta sesión** lo añade a esa conversación; **Enviar a una nueva sesión**, o **Enviar al agente** en la página propia de la app, inicia una en el proyecto de la app. En la Vista previa, **Enviar al agente** inicia una sesión en la carpeta del servidor de desarrollo.

**La imagen.** En la página Navegador es la imagen que marcaste. En el panel de una app web y en la Vista previa, Hydor toma en esta computadora una imagen nueva de la misma página, con el tamaño del panel, desplazada hasta donde estabas y con tu sesión iniciada; lo que solo está en tu pantalla (texto escrito, un menú abierto) no aparece. Una página que la Vista previa transmite en vivo se muestra tal como está ahora.

**De dónde viene una parte.** En una app web que se hace en Hydor, y en un servidor de desarrollo en la Vista previa, una parte elegida llega también con el archivo y la línea que la generó, como `src/components/Form.tsx:42`, cuando la app está hecha con React (una versión de desarrollo), Vue o Svelte, o su servidor de desarrollo ofrece mapas de código. Solo se nombran archivos de la carpeta de la propia app, nunca un paquete. Donde Hydor no puede saberlo, el agente recibe todo lo demás. Las partes elegidas en las pestañas de la página Navegador no tienen origen.

### Atajos de teclado

En la página Navegador, también desde dentro de una página, con Ctrl en Windows y Linux y ⌘ en una Mac:

- **Ctrl+T** abre una pestaña nueva, y **Ctrl+W** cierra la abierta.
- **Ctrl+Shift+T** vuelve a abrir la última pestaña que cerraste; púlsalo de nuevo para la anterior (las pestañas privadas no están en esa lista).
- **Ctrl+Shift+N** abre una nueva pestaña privada (**⇧⌘N** en una Mac).
- **Ctrl+Tab** va a la pestaña siguiente y **Ctrl+Shift+Tab** a la anterior. **Ctrl+1** a **Ctrl+8** van a esa pestaña, y **Ctrl+9** a la última.
- **Ctrl+L** va a la barra de direcciones.
- **Ctrl+R** (también **F5**) vuelve a cargar.
- **Alt+←** y **Alt+→** retroceden y avanzan (también **⌘[** y **⌘]** en una Mac).
- **Ctrl+F** abre la búsqueda en la página, y **Esc** la cierra.
- **Ctrl+D** guarda la página en marcadores.
- **Ctrl+H** abre el historial, y **Ctrl+J** las descargas.
- **Ctrl+B** oculta la columna de pestañas y la vuelve a mostrar. Arrastra su borde para ensancharla o estrecharla: conserva el ancho que comparten todas las columnas de la app.
- **Ctrl+P** imprime la página.
- **Menú** (⋯) → **Atajos de teclado** muestra estas teclas en la columna a la derecha de la página, por grupos: pestañas, la página, la barra de direcciones, tus listas y agentes ([Atajos de teclado](/browser?panel=shortcuts)).
- **Ctrl+Shift+Delete** abre la configuración en **Borrar datos de navegación**.
- **Ctrl** con **+**, **−** y **0** acerca, aleja y vuelve al 100 % (consulta [Zoom, impresión y pantalla completa](/guide/web#zoom-print-and-full-screen)).

### Buscar en una página

**Ctrl+F**, o **Buscar en la página** en el menú, abre una barra bajo la barra de direcciones. Escribe, y la primera coincidencia se encuentra y se desplaza a la vista cuando haces una pausa. **Enter** va a la coincidencia siguiente y **Shift+Enter** a la anterior (las flechas también), y la barra indica en qué coincidencia estás (“3 of 12”, “1000+” a partir de mil) o “No matches”. No distingue mayúsculas y minúsculas, a menos que pulses **Coincidir mayúsculas y minúsculas**, y vuelve al principio al llegar al final. **Esc**, o **×**, cierra la barra y borra lo encontrado.

### Zoom, impresión y pantalla completa

- **Zoom**: **Ctrl** con **+** acerca y **−** aleja, en los pasos que usa Chrome (del 25 % al 500 %). Ctrl y la rueda del ratón también hacen zoom, y también **−** y **+** en la fila **Zoom** de **Menú** (⋯), que se mantiene abierta mientras los pulsas. **Ctrl+0**, el porcentaje de esa fila o el indicador de abajo devuelven el zoom al **Zoom de página** de la [Configuración del navegador](/guide/web#browser-settings) (100 % al principio). Un sitio al que le aplicas zoom tú mismo conserva su zoom mientras la app se ejecuta. Un zoom distinto del zoom de página aparece como un indicador al final de la barra de direcciones, como “125%”: haz clic en él para volver (su título dice “Back to 100 %”, o tu zoom de página).
- **Imprimir**: **Ctrl+P**, o **Imprimir…** en el menú o en el menú del clic derecho, abre el diálogo de impresión de tu computadora para la página, con sus fondos.
- **Pantalla completa**: cuando un video o una página pide ocupar toda la pantalla, la ventana de la app pasa a pantalla completa y la página la llena. La salida propia de la página (Esc) devuelve la ventana a su estado anterior.

### Capturas de pantalla y PDF

**Menú** (⋯) → **Captura de pantalla o PDF** tiene tres opciones que guardan como archivo la página en la que estás, ya sea una página web o un archivo que se muestra en la pestaña:

- **Captura de pantalla de lo que ves**: una imagen de la parte de la página que se muestra en la pestaña.
- **Captura de pantalla de toda la página**: una imagen de la página de arriba abajo, sin importar cuánto se desplace (hasta 16.384 píxeles de alto; cuando no se puede hacer, obtienes lo que ves).
- **Guardar como PDF…**: la página como PDF, con sus fondos, como si la imprimieras.

Una captura de pantalla es un PNG. Se guarda en tu carpeta de Descargas, con el título de la página como nombre, seguido de la fecha y la hora (“Example 2026-11-18 at 14.30.05.png”), y también se copia al portapapeles, para que puedas pegarla directamente en un mensaje o en un documento. Aparece un aviso que dice “Captura guardada en Descargas y copiada”, con **Mostrar en la carpeta**. Un PDF se guarda en Descargas, con el título de la página como nombre, y aparece un aviso “Guardado como PDF en Descargas” con **Mostrar en la carpeta**. Si el nombre ya existe, se le añade un número y nunca se sobrescribe nada. También funcionan en una pestaña privada.

### Menú del clic derecho

Un clic derecho en una página abre un menú con lo que se puede hacer donde hiciste clic, con el aspecto y el idioma propios de la app, como sus otros menús (**Esc** o un clic fuera lo cierra):

- En un campo de texto: sugerencias de ortografía para una palabra mal escrita, con **Añadir al diccionario**; después **Deshacer**, **Rehacer**, **Cortar**, **Copiar**, **Pegar** y **Seleccionar todo**. En un cuadro de mensaje de ChatGPT, Claude o Gemini, con **Añadir lo que Hydor sabe** activado para el sitio, también esa opción (consulta [Sitios de chat de IA](/guide/web#ai-chat-sites)).
- En un enlace: **Abrir enlace en una pestaña nueva**, **Abrir enlace en una pestaña privada** (consulta [Pestañas privadas](/guide/web#private-tabs)), **Abrir enlace en tu navegador predeterminado** (no aparece mientras Hydor sea el navegador predeterminado: consulta [Convertir Hydor en tu navegador predeterminado](/guide/web#make-hydor-your-default-browser)), **Copiar dirección del enlace** y **Leer enlace más tarde** (consulta [Leer más tarde](/guide/web#read-later)).
- En una imagen: **Abrir imagen en una pestaña nueva**, **Guardar imagen como…** (en tu carpeta de Descargas), **Guardar imagen en** *el proyecto que usa Guardar* (solo **Guardar imagen** mientras no haya un proyecto elegido), **Preguntar sobre esta imagen**, **Copiar texto de la imagen**, **Traducir texto de la imagen**, **Quitar fondo** y **Ampliar** (consulta [Herramientas de imagen](/guide/web#image-tools); **Ampliar** no aparece en una imagen de más de 4.096 píxeles de lado), **Copiar imagen** y **Copiar dirección de la imagen**.
- En un video: **Reproducir** o **Pausar**, **Silenciar** o **Dejar de silenciar**, **Repetir** y **Mostrar controles** (con una marca mientras están activados), **Imagen en imagen** (con una marca mientras se muestra), **Abrir video en una pestaña nueva**, **Guardar video como…** (en tu carpeta de Descargas) y **Copiar dirección del video**. Un sonido tiene lo mismo, como **Abrir audio en una pestaña nueva**, **Guardar audio como…** y **Copiar dirección del audio**, sin imagen en imagen. Una opción solo aparece cuando ese video o sonido puede hacerlo.
- Con texto seleccionado: **Copiar**, **Búsqueda** con tu motor de búsqueda para ese texto (se abre en una pestaña nueva) y **Preguntar a un agente sobre** el texto, que abre **Preguntar** junto a la página con las palabras seleccionadas (hasta 4.000 caracteres) y la dirección de la página listas para acompañar tu pregunta (consulta [Preguntar junto a la página](/guide/web#ask-beside-the-page)), **Traducir “…”**, que muestra las palabras traducidas a tu idioma en un cuadro (consulta [Traducir una página](/guide/web#translate-a-page)), y **Resaltar**, que marca las palabras en la página y las conserva (consulta [Destacados](/guide/web#highlights)).
- En un resultado de la página de un motor de búsqueda: **No mostrar nunca este sitio** y **Mostrar este sitio primero** (consulta [Resultados de búsqueda limpios](/guide/web#clean-search-results)).
- En un resaltado tuyo: **Quitar resaltado**. En una afirmación subrayada: **Mostrar esta comprobación**.
- En la página misma, lejos de un campo o de un texto seleccionado: **Atrás**, **Adelante** y **Volver a cargar**, y **Traducir al alemán** (el idioma al que traduces) y, en una página con un artículo, **Palabras más sencillas** (consulta [Palabras más sencillas](/guide/web#simpler-words)) y **Comprobar afirmaciones** (consulta [Comprobar afirmaciones](/guide/web#check-claims)); mientras la página está traducida o simplificada, solo **Mostrar original**. En una página con un artículo también aparece **Hazme un quiz de esta página** (consulta [Hazme un quiz de esta página](/guide/web#quiz-me-on-this-page)).
- Siempre: **Añadir esta página a marcadores**, **Leer esta página más tarde** (en una página web), **Vigilar esta parte…** (sobre palabras o una imagen, o con palabras seleccionadas) y **Vigilar esta página…** (en una página web; consulta [Avisarme cuando…](/guide/web#tell-me-when)), **Descargar todo…** (en una página web con dos archivos o más; consulta [Descargar todo](/guide/web#download-everything)), **Rellenar este formulario** (sobre un formulario o uno de sus campos; consulta [Rellenar este formulario](/guide/web#fill-this-form)), **Comprobar este producto** (en la página de un producto, también fuera de enlaces, campos y texto seleccionado; consulta [Comprobar un producto](/guide/web#check-a-product)), **Imprimir…** e **Inspeccionar**, que abre las herramientas de desarrollo de la página.

En una pestaña privada el menú no tiene **Abrir enlace en una pestaña privada**, **Abrir enlace en una pestaña nueva** y las demás opciones “en una pestaña nueva” abren una pestaña privada, y no aparece ninguna de las opciones de **Preguntar** (**Preguntar a un agente sobre**, **Preguntar sobre esta imagen**), porque los agentes nunca tienen acceso a una pestaña privada. Tampoco están **Palabras más sencillas**, **Comprobar afirmaciones**, **Hazme un quiz de esta página** ni **Rellenar este formulario**. Tampoco aparecen las dos opciones de los resultados de búsqueda, ya que registrarían un sitio. Las [herramientas de imagen](/guide/web#image-tools) tampoco aparecen.

**Guardar imagen en** *un proyecto* lee la imagen con los inicios de sesión de la propia pestaña, así que una imagen protegida por una cuenta funciona, y la conserva en el proyecto (y la carpeta) elegidos junto a **Guardar** (en sus **Archivos**, con la página como lugar de origen), o sin proyecto. Un aviso dice “Guardada en los archivos de Thesis” (o “Imagen guardada”), con **Abrir** (o “Esa imagen ya está guardada” cuando ya la habías guardado antes). Conserva imágenes PNG, JPEG, WebP, GIF y AVIF de hasta 50 MB; un mapa de bits o un icono se convierte en PNG, y otros tipos, como SVG, se rechazan. La imagen necesita una dirección http, https, data o blob. Los agentes pueden leer lo que guarda un proyecto, así que guarda una imagen allí solo cuando no te importe. **Preguntar sobre esta imagen** lee la imagen del mismo modo y abre **Preguntar** junto a la página con ella lista para acompañar tu pregunta, junto con una copia de la página.

Los elementos propios de una extensión nunca se muestran (consulta [Qué puede no funcionar](/guide/web#what-may-not-work)).

### Herramientas de imagen

Haz clic derecho en una imagen para copiar las palabras que contiene, traducirlas, quitarle el fondo o ampliarla, en la computadora donde se ejecuta la app. La columna junto a la página se abre con la imagen, una línea que dice qué está pasando y, después, el resultado. La imagen se lee con las sesiones iniciadas de la propia pestaña, así que una imagen que está detrás de un inicio de sesión funciona. Se pueden usar imágenes de hasta 20 MB.

- **Copiar texto de la imagen** lee las palabras y las copia. Se muestran en orden de lectura, con **Copiar** y **Traducir**. **Idioma del texto** está al principio en **Auto**, que deduce el alfabeto a partir de las palabras y del idioma de la página; si se equivoca, elige **Letras latinas, chino, japonés**, **Griego**, **Cirílico**, **Árabe** o **Coreano**.
- **Traducir texto de la imagen** lee las palabras del mismo modo y pone la traducción debajo, en el idioma al que traduces las páginas. **Traducir a** prueba con otro, y **Copiar traducción** la copia. Al [modelo auxiliar](/guide/agents-models#choose-the-helper-model) solo van las palabras, nunca la imagen, y la línea bajo la traducción dice cuál es.
- **Quitar fondo** conserva el sujeto de la imagen sobre un fondo transparente.
- **Ampliar** hace la imagen 2× o 4× más grande, con el detalle dibujado con nitidez (**Cuánto ampliar**). No se ofrece para imágenes de más de 4.096 píxeles de lado.

Debajo de una imagen nueva están **Copiar**, **Guardar en un proyecto** (el proyecto y la carpeta elegidos junto a **Guardar**, con la página como lugar de procedencia; si no hay un proyecto elegido, tus archivos sin proyecto) y **Descargar**.

**La primera vez**, la columna pregunta antes de descargar nada. Estas herramientas funcionan con las [herramientas de imagen de esta computadora](/guide/library#the-picture-tools-on-this-computer): si no están configuradas, dice “Para configurar las herramientas de imagen se descargan una sola vez unos 145 MB” con **Configuración**. Después, leer texto necesita unos 95 MB más, una sola vez (**Descargar y leer**): el lector de texto y lo que lo ejecuta. El griego, el cirílico y el árabe suman unos 8 MB cada uno, y el coreano unos 14 MB, la primera vez que se necesita cada uno. El eliminador de fondos y el ampliador también descargan sus propios modelos la primera vez. Después de eso, las cuatro funcionan sin conexión, salvo la traducción.

**Qué tan bien se lee el texto.** Las capturas de pantalla y el texto impreso en inglés y griego salen casi letra por letra; el japonés y el ruso salen muy bien, aunque **Auto** lee mejor el cirílico en una página que indica estar en ese idioma, o con **Cirílico** elegido. Las fotos son más difíciles: los letreros en ángulo, la rotulación a mano, la letra diminuta y los logotipos provocan errores, así que compara las palabras con la imagen. El árabe y el coreano se han probado menos que los demás. Cuando una lectura es poco fiable o no encuentra nada, la columna lo dice, y si tienes un modelo que ve imágenes ofrece **Leerlo con** ese modelo: esto le envía la imagen en sí, solo cuando pulsas el botón. La misma opción aparece mientras las herramientas de imagen no están configuradas.

**Qué se mantiene privado.** Leer texto, quitar un fondo y ampliar una imagen ocurre en esta computadora, y nunca se usa para ello ningún modelo de imagen en línea. La imagen espera en una carpeta temporal, que se vacía cuando cierras la columna o después de diez minutos. Las pestañas privadas no tienen estas opciones, y los agentes no pueden usarlas.

### Rellenar este formulario

En una página con un formulario, tu navegador puede responder sus preguntas con lo que ya tienes: tu perfil ([Tu perfil](/settings?s=memory&find=Your%20profile)), tus notas y los documentos de un proyecto, como tu currículum. Escribe las respuestas en la página para que las revises. **Nunca envía nada**: no pulsa ningún botón, ningún enlace ni la tecla Enter, y mientras escribe, el propio código de la página tampoco puede enviar el formulario. Enviarlo te corresponde a ti.

**Para iniciarlo**, haz clic derecho en el formulario o en uno de sus campos y elige **Rellenar este formulario**, o usa el chip **Rellenar este formulario** en la barra de direcciones. El chip aparece en una página con un formulario largo (10 campos vacíos o más; un cuadro obligatorio de respuesta larga cuenta como tres), y nunca en un formulario de inicio de sesión, de búsqueda o de pago. Es uno de los chips de la página al final del cuadro de direcciones, de los cuales se muestran dos como máximo.

Se abre una columna junto a la página con las preguntas del formulario. En la parte inferior:

- **Fuentes**: marca **Perfil**, **Notas** y **Documentos**, y elige de quién son los documentos (los de un proyecto, o **Documentos compartidos**). Las notas son las que tratan sobre ti y las del proyecto elegido.
- **Reemplazar lo que hay**, que aparece cuando algunos campos ya tienen algo: se dejan como están a menos que lo actives.
- Una línea que dice qué se envía y adónde, como “Estas preguntas y las partes de tu perfil, notas y documentos que corresponden a ellas se envían a Claude Haiku (en línea). Nada más de la página se envía”. El modelo es el [modelo auxiliar](/guide/agents-models#choose-the-helper-model). **Qué se envía** muestra exactamente lo que envía Hydor: las instrucciones, las preguntas (sus palabras, encabezados y opciones) y las partes de tus cosas elegidas para ellas. No se envían la dirección de la página, el resto de sus palabras ni lo que sus campos ya contienen, y todo lo que esté guardado en la bóveda se quita antes de tus cosas. El programa que transmite la llamada (Claude Code, por ejemplo) añade sus propios detalles, como la fecha y la dirección de correo de tu cuenta.
- **Rellenar** consulta al modelo una vez y escribe las respuestas.

Cada pregunta muestra entonces su respuesta y de dónde salió, con las palabras en las que se basa (“De tu perfil: …”, “De CV.pdf, página 1: …”); **Abrir** muestra esa fuente. **Cambiar** (o **Escríbelo**) permite escribir una respuesta propia, y el botón a la derecha de una pregunta (**Mostrar en la página**) desplaza la página hasta su campo. En la página, cada campo recibe una pequeña marca: un punto azul para una respuesta tomada de tus cosas, un lápiz para una redactada a partir de ellas (léela con cuidado), un punto gris para una que escribiste en la columna, un ? en una sin verificar y un contorno discontinuo en lo que queda para ti. Haz clic en una marca para encontrar su pregunta. **Hecho** cierra la columna y quita las marcas; revisa la página y luego envíala tú.

- **Sin verificar**: una respuesta cuyas palabras no se encuentran en la fuente que menciona, o con un número, fecha, dirección de correo, número de teléfono o dirección web que la fuente no tiene, no se escribe. Aparece con **Usarlo**, por si la quieres de todos modos.
- **Te necesita**: algunas preguntas nunca se responden por ti, sin importar lo que hayas escrito: casillas para aceptar, dar consentimiento y certificar, comprobaciones de que eres humano, contraseñas, códigos y preguntas de seguridad, datos de pago y de tarjeta, números de identidad y bancarios (pasaporte, documento nacional de identidad, identificación fiscal, licencia, seguro médico, IBAN), preguntas sobre quién eres (género, edad, fecha de nacimiento, nacionalidad, raza, religión, estado civil, orientación sexual), autorización de trabajo y patrocinio de visa, discapacidad, condición de veterano, antecedentes penales y migratorios, salario, plazo de preaviso y fecha de inicio. Los archivos los adjuntas tú, los campos dibujados por el código propio de un sitio los rellenas tú, y una pregunta que tus cosas no responden queda vacía.
- **Un formulario largo** (más de 15 preguntas por responder, o un cuadro de respuesta larga) requiere una sesión de agente para responderse por completo, algo que todavía no está disponible. **Usar el modelo rápido en las primeras 15 preguntas** responde esas (el botón dice cuántas) y deja el resto para ti.
- Si la página cambia mientras la columna está abierta, o cambias de pestaña, la columna lo indica, con **Volver a leer el formulario**.

**Desactiva el chip en un sitio** con **No en este sitio**, en la parte inferior de la columna, o con el interruptor **Ofrecer Rellenar este formulario en este sitio** en [el candado](/guide/web#the-padlock); [Configuración del navegador → Formularios](/browser?panel=settings) muestra la lista de esos sitios. La opción del clic derecho se mantiene. Al eliminar las cookies y los datos de un sitio se olvida su interruptor.

No hay chip ni opción de menú en una [pestaña privada](/guide/web#private-tabs). Es exclusivo del navegador propio de la app de escritorio, y los agentes no pueden usarlo ni ver lo que lee.

### Ya lo habías visto antes

Cuando la página en la que estás se parece a algo tuyo (una nota, un documento de un proyecto, una página o un artículo guardados, un artículo de la wiki, un resaltado), un pequeño chip puede indicarlo al final de la barra de direcciones: **2 notas · Proyecto X**, **una página guardada · Artículos**, **1 resaltado**. Está **desactivado al principio**: actívalo con **Mostrar “Ya lo habías visto antes”** en [Configuración del navegador → Páginas](/browser?panel=settings).

**Cuándo aparece.** Unos diez segundos después de que se abra una página en la pestaña que estás viendo, y solo cuando la página se parece lo bastante a algo tuyo como para que casi seguro valga la pena echarle un vistazo. El umbral para cada tipo de cosa es estricto al principio (y la configuración lo dice), así que la mayoría de las páginas no muestran nada. Para cada página aparece como máximo un chip: cuando coinciden dos tipos, el más fuerte le da nombre y la columna enumera ambos. El chip no aparece mientras escribes en el cuadro de direcciones, y desaparece cuando se va la página. Nunca aparece:

- en una [pestaña privada](/guide/web#private-tabs);
- en una página de resultados de búsqueda o en la página de inicio de un sitio, en una página que es casi solo enlaces o que apenas tiene palabras, ni en una con un campo de contraseña;
- en los sitios que nunca se recuerdan (correo, banca, salud, impuestos, chats de otras personas y similares; es la lista que usa [Recordar lo que dicen las páginas](/guide/web#remember-what-pages-say), con los sitios que añadiste), a menos que lo actives tú mismo para ese sitio, y nunca en una dirección de esta computadora o de tu red, ni en un [sitio de chat con IA](/guide/web#ai-chat-sites);
- para la misma dirección (una copia guardada de la página en la que estás, o sus propios resaltados, solo diría que ya la tienes).

**La columna.** Pulsa el chip y se abre una columna junto a la página con las coincidencias: cada una tiene un título, de dónde viene, el pasaje que coincidió en dos líneas, **Abrir** y **No es útil**. **Abrir** abre una nota en [Memoria](/settings?s=memory), una página guardada como pestaña, un documento o un artículo de la wiki en los archivos de su proyecto, y un resaltado en su página. **No es útil** quita la coincidencia y nunca vuelve a mostrarse en este sitio; marcar tres en un mismo sitio en una semana desactiva allí el chip. Al pie, **No en este sitio** desactiva el chip para el sitio, y **Configuración** lleva a [Configuración del navegador](/browser?panel=settings).

**Desactivarlo para un sitio, o cambiar cuánto se muestra.** Bajo [el candado](/guide/web#the-padlock), **Mostrar coincidencias de mis cosas en este sitio** es un interruptor mientras el chip está activado. En **Configuración del navegador → Páginas**, **Cuántas coincidencias se muestran** tiene **Mostrar menos**, **Como se entregó** y **Mostrar más**, que mueven un poco todos los umbrales; un tipo de cosa que se marcó como **No es útil** en más de una cuarta parte de los últimos 40 chips que mostró recibe por sí solo un umbral más estricto. **Lo que mostró** indica cuántas veces apareció el chip, se abrió y se marcó como no útil (solo recuentos, sin direcciones). **Sitios sin coincidencias de mis cosas** enumera los sitios para los que lo desactivaste, con una × para volver a mostrarlo allí; una segunda lista contiene los sitios para los que lo activaste por encima de la lista de sitios que nunca se recuerdan. Borrar tu historial olvida las marcas de **No es útil** y los recuentos de ese período, y borrar las cookies y los datos de sitios olvida los interruptores de los sitios y todas las marcas (consulta [Configuración del navegador](/guide/web#browser-settings)).

**Qué se mantiene privado.** Todo se calcula en esta computadora: el título, la descripción y las primeras palabras de la página se convierten en un vector con el modelo que se ejecuta aquí (la Búsqueda por significado debe estar activada, en [Configuración → Memoria](/settings?s=memory)) y se comparan con los vectores de tus cosas. No se llama a ningún modelo, no se envía nada a ninguna parte y las palabras de la página no se guardan. Una nota que coincidió no es una nota que se usó: ver el chip, o abrir la columna, no cuenta como que un agente la use. Es solo del navegador propio de la app de escritorio, y los agentes no pueden usarlo ni ver lo que encuentra.

### Pestañas privadas

Una pestaña privada es una pestaña que olvida. Abre una con **Ctrl+Shift+N** (**⇧⌘N** en una Mac), **Menú** (⋯) → **Nueva pestaña privada**, **Nueva pestaña privada** al final de la sección **Privado** en la columna de pestañas, o [/browser?private=1](/browser?private=1) (añade `&url=https://example.com` para abrir esa dirección en ella). En un enlace, clic derecho → **Abrir enlace en una pestaña privada**; en una pestaña privada esa opción no aparece, y **Abrir enlace en una pestaña nueva** abre una pestaña privada (igual que las demás opciones “en una pestaña nueva”, **Búsqueda** para las palabras seleccionadas y **Alt+Enter** en la barra de direcciones).

Una pestaña privada se ve así:

- Su fila está en la sección morada **Privado** de la columna de pestañas, que indica cuántas hay. **Cerrar pestañas privadas** (la × al final de la etiqueta) las cierra todas.
- Una etiqueta morada **Privado** está al principio de la barra de direcciones. Púlsala para ver qué es y qué conserva una pestaña privada, con **Cerrar pestañas privadas**.

Lo que una pestaña privada mantiene aparte y lo que olvida:

- **Los inicios de sesión, las cookies, los datos de los sitios y los archivos en caché** se guardan en memoria, aparte de tus otras pestañas: un sitio en el que iniciaste sesión en una pestaña normal no te reconoce en una privada, y al revés. Todo se olvida cuando se cierra la última pestaña privada o cuando se cierra la app.
- **Sus páginas no se conservan** en tu [historial](/guide/web#history), en la lista **Cerradas recientemente** (**Ctrl+Shift+T** las omite), ni entre las pestañas que se vuelven a abrir la próxima vez que inicies el navegador. Las pestañas que cierras desaparecen para siempre.
- **Las extensiones no se ejecutan en ella.** El bloqueador de anuncios y el ocultado de avisos de cookies funcionan como en cualquier pestaña, igual que tus listas de sitios que se ocultan en los resultados de búsqueda (consulta [Resultados de búsqueda limpios](/guide/web#clean-search-results)); no se registra nada.
- **Los permisos** que pide un sitio (cámara, ubicación y similares) se piden de nuevo cada vez, y tu respuesta se olvida cuando se cierra la pestaña. Un sitio que bloqueaste en tus pestañas normales sigue bloqueado.
- **Las descargas se guardan** en tu carpeta de Descargas, pero no se añaden a la lista de descargas que encuentra el cuadro de búsqueda (Ctrl+K).
- Lo que pides expresamente sí se conserva: los **marcadores**, **Leer más tarde**, los **destacados** y **Guardar** (en un proyecto). Todo esto permanece después de que la pestaña privada desaparezca, y muestra la página, así que pídelo solo cuando no te importe.
- **Traduciendo** funciona en una pestaña privada como en cualquier pestaña, así que las palabras de la página van al modelo auxiliar (consulta [Traducir una página](/guide/web#translate-a-page)); deja sin traducir una página privada si eso te importa.
- Una pestaña privada no se puede poner en un grupo, y **Agrupar mis pestañas con IA** nunca la cuenta ni la envía.
- **Nada de ella se lee por ti.** [Palabras más sencillas](/guide/web#simpler-words), **Explicar palabras difíciles**, [Comprobar afirmaciones](/guide/web#check-claims), [Hazme un quiz de esta página](/guide/web#quiz-me-on-this-page) y el [modo Artículo](/guide/web#paper-mode) no se ofrecen ahí, y [Ya lo habías visto antes](/guide/web#youve-seen-this-before) nunca mira la página.
- Una pestaña privada no se puede [vigilar](/guide/web#tell-me-when) ni [comprobar como producto](/guide/web#check-a-product), y no se registra ningún precio desde ella.
- [Cambiar este sitio…](/guide/web#change-this-site) no se ofrece allí, y no se toma ningún mapa de sus páginas; los ajustes que conservaste se siguen aplicando.
- [Descargar todo](/guide/web#download-everything) no se ofrece ahí: guarda un registro de lo que descarga.
- **Los agentes nunca tienen acceso a una pestaña privada.** **Preguntar** aparece atenuado, la fila **Preguntar sobre esta página** (o **Hacerlo en esta página**) de la barra de direcciones, las opciones **Preguntar a un agente sobre** y **Preguntar sobre esta imagen** del menú del clic derecho y las [herramientas de imagen](/guide/web#image-tools) no aparecen, y el servidor se niega a copiar su página para un agente (consulta [Entregar una página a un agente](/guide/web#hand-a-page-to-an-agent)).

Si cierras la última pestaña normal mientras hay pestañas privadas abiertas, quedan solo las privadas; de lo contrario, el navegador siempre mantiene una pestaña abierta. Las pestañas privadas se refieren al registro de esta computadora: los sitios que visitas, tu proveedor de internet y tu red todavía pueden ver adónde vas, y un sitio en el que inicias sesión sabe quién eres.

### Traducir una página

Cuando una página está en un idioma distinto del que lees, aparece un botón de traducir (un pequeño icono de **Idiomas**) a la derecha de la barra de direcciones. Se ilumina mientras la página está traducida y parpadea mientras la traducción está en curso. Púlsalo:

- Indica en qué idioma se detectó la página (“Detectado: alemán”), algo que la app calcula en esta computadora a partir de las palabras de la página y de su propia etiqueta de idioma.
- **Traducir a** es el idioma al que se traduce. Al principio es el idioma de la app; elegir otro lo conserva como tu elección (también es **Traducir a** en la [Configuración del navegador](/guide/web#browser-settings)), y una página que ya está traducida se vuelve a traducir a ese idioma.
- **Traducir** empieza. Mientras trabaja, la línea de debajo dice “Traduciendo… 12 de 40 partes”, y el botón pasa a ser **Mostrar original**, que devuelve todas las palabras de la página a como estaban. Cuando termina, la línea indica de qué idioma se tradujo y con qué modelo. Si no pudo, la línea dice por qué y el botón dice **Reintentar**.
- **Traducir siempre alemán** (para el idioma detectado) traduce las páginas en ese idioma en cuanto se cargan, de ahí en adelante. **Nunca traducir alemán** hace que el botón deje de mostrarse para ese idioma. **Nunca traducir example.com** (el sitio de la página) hace lo mismo para ese sitio, sea cual sea su idioma.
- **Configuración de traducción** abre la [Configuración del navegador](/guide/web#browser-settings) en **Traducción**.

Primero se traduce lo que está en pantalla, luego el resto de la página y después lo que llegue más tarde, al desplazarte o cuando la página cambia por sí sola, de modo que siga en tu idioma. El diseño de la página, los enlaces y las imágenes se quedan como están: solo cambian sus palabras, en el mismo lugar. Los campos de texto, el código y las partes que un sitio marca como no traducibles no se tocan. Una página muy larga se traduce hasta unos 150.000 caracteres más allá de lo que está en pantalla.

También puedes usar **Menú** (⋯) → **Traducir página…** (**Mostrar original** mientras está traducida), que abre el mismo cuadro debajo del menú cuando no se muestra el botón, por ejemplo en una página que ya está en tu idioma. Haz clic derecho en la página, lejos de un enlace, una imagen o palabras seleccionadas, y elige **Traducir al alemán** (el idioma al que traduces) o, mientras está traducida, **Mostrar original**. Selecciona algunas palabras, haz clic derecho y elige **Traducir “…”** para traducir solo esas (hasta 5.000 caracteres): un cuadro de **Traducción** las muestra junto con su traducción, una opción **Traducir a** para probar otro idioma, y **Copiar**.

Los nombres de los idiomas, en el botón y en las listas, están en el idioma de la app, con el nombre propio de cada idioma al lado.

**Qué se envía y a qué modelo.** Traducir envía las palabras de la página, por partes, al modelo auxiliar de la app, el que escribe los títulos de las sesiones y las notas de memoria ([Configuración → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)); las palabras que seleccionas para traducir también van allí. En Automático eso es Claude Haiku a través de Claude Code, o si no Codex, ambos en línea, en la medida en que hayas iniciado sesión en ellos, y si no uno de tus modelos de Custom; un modelo propio en esta computadora mantiene las palabras aquí. Las imágenes y los inicios de sesión nunca se envían. Ocurre cuando pulsas **Traducir** o las opciones del menú y, para un idioma que configuraste en **Traducir siempre**, por sí solo cuando se carga cada página: si una página contiene palabras que quieres mantener en privado, no la traduzcas (o pon un modelo en esta computadora como auxiliar). Los agentes nunca ven nada de esto, y se les rechazan sus rutas.

Una página traducida también se muestra traducida en la [vista de lectura](/guide/web#reader-view).

### Palabras más sencillas

**Palabras más sencillas** reescribe el texto de una página con palabras más sencillas, en el idioma de la propia página, en su mismo lugar: el diseño, los enlaces y las imágenes se mantienen. Haz clic derecho en una página con un artículo, lejos de un enlace, una imagen o palabras seleccionadas, y elige **Palabras más sencillas**: un cuadro bajo la barra de direcciones ofrece los niveles. O, en la [vista de lectura](/guide/web#reader-view), pulsa **Aa** y elige ahí un nivel.

- **Claro**: lenguaje claro. Una idea por oración, las oraciones largas divididas, palabras cotidianas. No se omite nada.
- **Simple**: oraciones cortas con palabras comunes, sin modismos, y los términos difíciles explicados en pocas palabras.
- **Muy simple**: oraciones muy cortas con las palabras más comunes. Un detalle puede fundirse con otro.
- **Desactivado**, o **Mostrar original**, devuelve cada palabra a como estaba.

Mientras está activado, una etiqueta en la barra de direcciones dice **Palabras más sencillas** y el nivel (**Palabras más sencillas · Simple**); púlsala para ver los niveles, **Mostrar original**, cuánto ha avanzado (“Reescribiendo… 12 de 40 partes”) y qué modelo lo hizo. Si no pudo, el cuadro dice por qué. Primero se reescribe lo que está en pantalla y luego el resto, como al [traducir](/guide/web#translate-a-page). Una página se traduce o se simplifica, no ambas cosas.

**Un texto más simple puede omitir detalles: verifica lo importante.** Cada parte reescrita se comprueba antes de mostrarse: si pierde un número, un nombre, palabras citadas, una dirección o las palabras de un enlace, o si vuelve mucho más corta o más larga, esa parte conserva sus propias palabras. Los fragmentos cortos, como botones y etiquetas, se dejan como están.

Abrir la vista de lectura mientras una página está simplificada simplifica el artículo ahí. Salir de la vista de lectura vuelve a poner las palabras de la propia página, a menos que hubieras pedido simplificar la página antes de abrirla.

**Qué se envía y a qué modelo.** Simplificar envía las palabras de la página (en la vista de lectura, las del artículo), por partes, al modelo auxiliar de la app, igual que al [traducir](/guide/web#translate-a-page) ([Configuración → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)). Solo ocurre cuando eliges un nivel. Las imágenes y los inicios de sesión nunca se envían, las pestañas privadas no lo tienen, y a los agentes se les niegan sus rutas.

### Vista de lectura

En una página que tiene un artículo, como una noticia, una entrada de blog o una receta, aparece un botón con forma de libro (**Vista de lectura**) a la derecha de la barra de direcciones. Púlsalo y el artículo se muestra solo sobre la página, en una columna limpia: el sitio, el título, el autor, cuánto tarda en leerse (“5 min de lectura”) y la fecha, y luego el texto con sus imágenes, sin los menús, los anuncios ni los comentarios del sitio. Vuelve a pulsar el botón (**Salir de la vista de lectura**) para regresar a la página, o elige **Menú** (⋯) → **Vista de lectura**, que tiene una marca mientras está activada. Abrir un enlace dentro de ella la cierra, igual que ir a cualquier otra página. Una página sin artículo que mostrar no tiene botón (y la opción del menú aparece atenuada; si resulta que una página no tiene ninguno, un aviso dice “Esta página no tiene ningún artículo para mostrar en la vista de lectura”).

Mientras la vista de lectura está activada, **Aa** (**Estilo de la vista de lectura**) abre cómo se ve el artículo:

- **Tamaño del texto**, con **Texto más pequeño** y **Texto más grande**: de 14 a 28 (19 al principio).
- **Colores**: **Auto** (sigue el aspecto claro u oscuro de la app), **Oscuro**, **Claro** o **Sepia**.
- **Fuente**: **Serif** o **Sans**.
- **Palabras más sencillas**: **Desactivado**, **Claro**, **Simple** o **Muy simple**, para el artículo (consulta [Palabras más sencillas](/guide/web#simpler-words)).
- Al pie, **Comprobar afirmaciones** (consulta [Comprobar afirmaciones](/guide/web#check-claims)).
- En **Texto**:
  - **Lectura fácil**: letras un poco separadas y palabras más separadas, líneas más altas, una columna más estrecha, párrafos bien separados, alineación a la izquierda y las cursivas en negrita.
  - **Regla de lectura** (**Desactivado** o **Banda**): una banda de una línea de alto; el resto de la columna se atenúa. Sigue al puntero, **↑** y **↓** la mueven una línea, y sigue el final de una selección, así que el cursor de texto del teclado también la mueve.
  - **Hazme un quiz**, debajo de las demás: abre [Hazme un quiz de esta página](/guide/web#quiz-me-on-this-page) junto a la página.
  - **Explicar palabras difíciles**: el modelo auxiliar elige hasta 25 palabras y expresiones del artículo que pueden ser nuevas para ti, y cada una recibe un subrayado punteado. Haz clic en una, o llega hasta ella y pulsa **Enter**, para ver una oración sobre lo que significa; **Esc** la cierra. Vale para la pestaña en la que lo activas.

**Tamaño del texto**, **Colores**, **Fuente**, **Lectura fácil** y **Regla de lectura** se ven al instante y se conservan para todos los artículos. Las teclas de flecha, **Page Down** y **Space** desplazan el artículo (con la regla activada, **↑** y **↓** mueven la regla). Nada sale de la pestaña a menos que pulses **Palabras más sencillas**, **Comprobar afirmaciones** o **Hazme un quiz**, o actives **Explicar palabras difíciles**: esas opciones envían el texto del artículo al modelo auxiliar (**Comprobar afirmaciones** también envía las palabras de cada afirmación a tu proveedor de búsqueda); lo demás se hace donde está la página, sin ningún agente ni modelo.

### Modo Artículo

En una página que es un artículo científico, como una de arXiv, la ACL Anthology, OpenReview, bioRxiv o medRxiv, o la página de una editorial o universidad que da los datos de un artículo, aparece una etiqueta **Artículo** en la barra de direcciones. La app lo detecta en tu computadora, a partir de lo que la página dice sobre sí misma; no se envía nada. Púlsala para abrir **Artículo** en [la columna junto a la página](/guide/web#the-column-beside-the-page):

- **El registro**: el título, los autores, la publicación y el año, el DOI o el identificador de arXiv, y el **Resumen**, tal como los da la página. Un campo que la página no da lo indica. Al pulsar la etiqueta se busca entonces el artículo para completar lo que falta, y la primera línea dice qué se envió y adónde, como “Se buscó por su DOI en doi.org, Crossref y OpenAlex”. En otra pestaña, donde no pulsaste la etiqueta, el panel muestra lo que dice la página y espera a **Buscarlo**.
- **Guardar en un proyecto**: lo conserva en la [Reading list](/apps/t/reading-list), en el **Proyecto** que elijas (o en ninguno), con su **PDF del artículo** cuando el interruptor está activado. El PDF se lee con tu sesión iniciada cuando está en el mismo sitio que la página (así que un artículo que te da tu biblioteca funciona); si no, desde una copia abierta, hasta 50 MB. **Permitir que los agentes de este proyecto lo lean** pone el PDF también en el conocimiento del proyecto. Guardar un artículo dos veces mantiene un solo registro y lo completa.
- **Copia gratis**: dónde hay una copia abierta, cuando se conoce una (**Abrir** o **Guardar PDF**).
- **Citado por**: cuántos trabajos lo citan, según OpenAlex; púlsalo para ver diez de ellos, **Más citados** o **Más reciente**, cada uno con **Abrir** y **Guardar**. OpenAlex limita cuánto se puede consultar en un día; cuando eso se agota, el panel lo indica.
- **Ya tienes estos**: artículos de tu Reading list con títulos parecidos a este, con su proyecto y estado. Esto se calcula en tu computadora. Cuando ya tienes este mismo artículo, la parte superior del panel dice dónde.
- **Copiar cita**: **BibTeX** o **APA**.
- **Preguntar sobre este artículo**: abre [Preguntar junto a la página](/guide/web#ask-beside-the-page) con el artículo adjunto como archivo: su registro y el texto de una copia abierta; si no la hay, lo que está en la página. Nada empieza hasta que envías tu pregunta.
- **Nunca en este sitio**: no vuelve a aparecer la etiqueta **Artículo** en este sitio. El menú del clic derecho de la etiqueta también lo tiene. Para deshacerlo, quita el sitio de **Sitios sin la etiqueta Artículo** en la [Configuración del navegador](/guide/web#browser-settings).

**Qué se envía.** Nada hasta que pulsas la etiqueta (o **Buscarlo**). Una búsqueda envía solo el identificador de arXiv o el DOI del artículo, o si no su título, a los servicios públicos que guardan registros de artículos (arXiv, doi.org, Crossref, OpenAlex). La dirección de la página, su texto y tus inicios de sesión no se les envían. Las pestañas privadas no tienen la etiqueta **Artículo**, y a los agentes se les niegan las rutas del modo Artículo.

### Comprobar afirmaciones

Haz clic derecho en un artículo y elige **Comprobar afirmaciones**, o pulsa **Comprobar afirmaciones** al pie del panel **Aa** de la vista de lectura. Nunca se ejecuta por sí sola. La primera vez, una tarjeta explica qué va a pasar: qué modelo recibe el texto del artículo, a qué [proveedor de búsqueda](/settings?s=search&find=Providers) se le consulta sobre hasta ocho afirmaciones, sin el sitio propio de la página, y aproximadamente cuántas llamadas y búsquedas son. Pulsa **Comprobar afirmaciones** en la tarjeta para continuar. Se abre una columna junto a la página con una línea para el paso (**Leyendo…**, **Eligiendo afirmaciones…**, **Buscando 3 de 8**, **Evaluando 2 de 5**) y **Detener**. Es para tu propio navegador en la app de escritorio, nunca para una [pestaña privada](/guide/web#private-tabs).

Cada afirmación es una tarjeta:

- la afirmación en una frase propia (quién, qué, cuándo), y **En el artículo**, las palabras del propio artículo para ella;
- la evidencia: una cita de cada otro sitio que dice lo mismo o algo distinto, con el sitio, su fecha y un enlace que dio la búsqueda;
- por último, una línea: **Respaldado**, **Disputada** o **Evidencia insuficiente**, con el porqué, y **Mostrar en la página**. En **Disputada** se muestra como nota la propia línea del modelo sobre en qué difieren las fuentes.

Las afirmaciones aparecen subrayadas en la página, y también en la vista de lectura: con línea continua para **Respaldado**, ondulada para **Disputada**, punteada para **Evidencia insuficiente**, de modo que el color no es la única señal. Haz clic derecho en una para ver **Mostrar esta comprobación**. **Comprobar de nuevo**, arriba, la ejecuta otra vez; **Detener** termina una comprobación y los subrayados desaparecen.

**La línea la fija el código, nunca el modelo.** Una cita solo cuenta cuando se encuentra palabra por palabra en el resultado del que procede. **Respaldado** necesita citas que digan lo mismo de al menos dos sitios distintos; dos resultados de un mismo sitio, o dos sitios que repiten la noticia de una misma agencia, cuentan como uno. **Disputada** necesita una cita que diga algo distinto, y al menos dos resultados utilizables; cuando las fuentes dicen ambas cosas, se muestran las dos. Todo lo demás es **Evidencia insuficiente**, y ese es el resultado más común. Los resultados que repiten el artículo y el sitio propio de la página se dejan fuera. El pie de la columna lo dice: esto es una búsqueda en otras páginas, no un veredicto. No hay puntuación ni valoración de ningún sitio.

**Profundizar** en una afirmación se la entrega a la app **Informe de investigación profunda** (dice “Varios minutos, muchas llamadas al modelo; envía la afirmación, el título de la página y el sitio”); **Abrir el informe** aparece cuando termina.

**Qué se envía, y solo cuando pulsas:** el texto del artículo (hasta 12.000 caracteres) va al [modelo auxiliar](/settings?s=models&find=Helper%20model) en la primera llamada. Después solo siguen cada afirmación y lo que se encontró para ella, y solo las palabras de la afirmación (dos consultas como máximo) van a tu proveedor de búsqueda: con Naget Search son unos 4 créditos por búsqueda, y unas 10 llamadas al modelo y de 8 a 16 búsquedas por página. Si se agota la cuota del proveedor, la comprobación se detiene y la columna nombra las afirmaciones que quedaron sin comprobar. Un modelo en esta computadora mantiene local la parte del modelo; las búsquedas siguen yendo a tu proveedor.

Una comprobación se conserva para la página en esta computadora durante 30 días (las últimas 20 páginas), así que al pulsar de nuevo sobre las mismas palabras se muestra sin pagar dos veces. [Borrar tu historial](/guide/web#history) las elimina. A los agentes se les niega todo esto.

### Páginas oscuras

**Menú** (⋯) → **Páginas oscuras** (con una marca mientras está activado), o **Páginas oscuras** en la [Configuración del navegador](/guide/web#browser-settings), muestra las páginas web en oscuro. Un sitio que tiene un aspecto oscuro propio lo usa, como cuando tu computadora está en modo oscuro; una página que no lo tiene se oscurece con el modo oscuro automático del propio navegador, de modo que sus fondos claros se vuelven oscuros y su texto claro. Está desactivado al principio, se aplica a todas las pestañas a la vez y no afecta a los navegadores de los agentes.

Algunas páginas se ven raras en oscuro (imágenes, gráficos, colores que tenían significado). Para mostrar un sitio tal cual, haz clic en su candado y desactiva **Páginas oscuras en este sitio** (el interruptor está ahí mientras Páginas oscuras está activado). Esos sitios aparecen en **Sitios mostrados tal cual** en la configuración del navegador, donde la × junto a uno vuelve a mostrar ese sitio en oscuro.

### Leer más tarde

Deja una página a un lado para cuando tengas tiempo: abre **Menú** (⋯) → **Leer más tarde** y pulsa **Añadir esta página** arriba del panel, o haz clic derecho en la página y elige **Leer esta página más tarde**, o en un enlace y elige **Leer enlace más tarde**. Un aviso dice "Added to Read later"; una página que ya está en la lista vuelve a quedar en espera, al principio. Mientras la página en la que estás espera en la lista, el botón del panel dice **En tu lista**. Solo se pueden dejar a un lado páginas web (http y https).

La lista aparece en dos lugares: en la columna de pestañas, como **Leer más tarde** (consulta [La columna de pestañas](/guide/web#the-tab-column)), y en un panel propio en la columna junto a la página: **Menú** (⋯) → **Leer más tarde** (el menú dice cuántas páginas esperan), o ve a [Leer más tarde](/browser?panel=later). Bajo su título, el panel tiene un cuadro, **Buscar en tu lista de Leer más tarde**, que reduce la lista a las páginas cuyo título o dirección contienen tus palabras. Las más recientes primero, cada fila tiene el icono del sitio, el título de la página y, debajo, el sitio y cuándo la añadiste ("Added Today") o la marcaste como leída. Haz clic en una fila, o en **Abrir**, para abrir la página en una pestaña nueva. **Marcar como leída** la quita de la lista; **Mostrar leídas** (aparece cuando ya has leído alguna) devuelve las páginas que has leído, donde **Marcar como no leída** deja una en espera de nuevo, y **Ocultar leídas** las vuelve a guardar. **Quitar** la olvida. Si no hay nada apartado, el panel dice "Nothing set aside to read later".

Como tus marcadores, la lista es solo tuya: los agentes nunca la ven y se les rechazan las rutas que la sirven.

### Historial

Pulsa **Ctrl+H**, o **Menú** (⋯) → **Historial**, o ve a [Historial](/browser?panel=history). El panel enumera las páginas que visitaste en tu propio navegador, las más recientes primero, por día ("Today", "Yesterday" y luego la fecha), cada una con su hora, icono del sitio, título y dirección.

- El cuadro de búsqueda, **Buscar en tu historial**, encuentra páginas por las palabras de sus títulos y direcciones.
- Haz clic en una página para abrirla en la pestaña abierta, o Ctrl+clic (⌘+clic en una Mac) para abrirla en una pestaña nueva. La **×** junto a una la quita del historial. **Mostrar anteriores** carga más.
- Una página cuyas palabras se guardan (consulta [Recordar lo que dicen las páginas](/guide/web#remember-what-pages-say)) tiene un **⋯** junto a su **×**: **Olvidar el texto de esta página** elimina lo que se guardó de lo que decía y no lo vuelve a guardar; la fila se queda en tu historial.
- **Cerradas recientemente** (cuando no estás buscando) enumera las pestañas que cerraste hace poco: haz clic en una para abrirla de nuevo. **Ctrl+Shift+T** abre la más reciente.
- **Borrar datos de navegación…** abre la configuración en esa parte.

Tu historial se queda en esta computadora, en la base de datos propia de la app, y solo lo alimenta tu propia navegación: páginas web y archivos, la página en la que termina cada pestaña, su título cuando se asienta. Las páginas de las [pestañas privadas](/guide/web#private-tabs) nunca se añaden, y una pestaña privada que cierras no aparece en **Cerradas recientemente**. Se guardan las últimas 20.000 páginas; las más antiguas se van primero. Los agentes nunca lo ven. Es de lo que se nutren las [sugerencias](/guide/web#suggestions) de la barra de direcciones.

Para traer el historial de tus otros navegadores, usa **Importar** al pie del panel (aparece cuando no estás buscando), igual que el panel de Marcadores. Enumera los navegadores de esta computadora que tienen historial, los mismos que para los [marcadores](/guide/web#bring-in-bookmarks), una fila por cada perfil cuando un navegador tiene varios, cada una con cuántas páginas entrarían ("8,931 pages"). Pulsa **Importar** y entran sus últimas 20.000 páginas: cada una conserva su título, cuándo la visitaste por última vez, con qué frecuencia, y con qué frecuencia escribiste su dirección, de modo que las [sugerencias](/guide/web#suggestions) de la barra de direcciones las ordenan como lo hacía ese navegador. Las páginas que ya tienes conservan la visita más reciente y los contadores más altos, así que importar otra vez no añade nada dos veces. Tu historial sigue guardando solo las últimas 20.000 páginas, y las más antiguas se van primero, y todo se queda en esta computadora: los agentes nunca lo ven. Un aviso dice "Brought in 8,931 pages" cuando termina (o "Your history has all of it already"), y el panel dice "No other browser with history was found on this computer." cuando no hay de dónde importar.

Un navegador que bloquea su historial mientras está abierto dice "Close Google Chrome, then try again: it locks its history while it is open"; ciérralo y pulsa **Importar** de nuevo. Firefox puede seguir abierto. Safari guarda su historial donde macOS lo protege, igual que sus marcadores: hasta que lo permitas, su fila dice "Hydor may not read Safari’s history: allow it in System Settings → Privacy & Security → Full Disk Access". Su fila muestra **Abrir Configuración del Sistema** en lugar de **Importar**: abre Configuración del Sistema → Privacidad y seguridad → Acceso total al disco, donde activas Hydor (añádelo con **+** si no aparece). Cuando vuelves a Hydor, vuelve a comprobarlo y aparecen el recuento de Safari e **Importar**. Si aun así no puede leer Safari, la fila añade "Allowed it? macOS may want Hydor reopened first: quit Hydor and open it again."

Los archivos que descarga tu navegador también se guardan en una lista: el nombre de cada uno, dónde se guardó y la dirección de la que vino, los últimos 5.000. **Borrar datos de navegación** con **Historial de navegación** marcado también borra esa lista, los [precios registrados en tus visitas](/guide/web#price-history-and-alerts), las [comprobaciones de productos](/guide/web#check-a-product) y las [comprobaciones de afirmaciones](/guide/web#check-claims), para el mismo intervalo de tiempo (los archivos se quedan donde se guardaron), y una página, marcador o descarga que se va se lleva con ello su lugar en la búsqueda por significado. El cuadro de búsqueda (Ctrl+K) encuentra tu historial, marcadores, descargas, los [chats de IA](/guide/web#ai-chat-sites) que conservas y, con [Recordar lo que dicen las páginas](/guide/web#remember-what-pages-say) activado, las **Páginas que lees**, por sus palabras y por de qué tratan, bajo **Navegador** en **Buscar en** (consulta [Busca en todo con Ctrl+K](/guide/start#search-everything-with-ctrlk)). Los agentes nunca ven tu historial, marcadores ni descargas; en los chats de IA que conservas sí pueden buscar.

### Destacados

Marca palabras en una página y se quedan marcadas. Selecciona unas palabras, haz clic derecho y elige **Resaltar**: se marcan al instante, en un amarillo suave que se lee bien también en páginas oscuras, y se guardan. Cada vez que abres de nuevo esa página, las palabras se encuentran y se marcan, y otra vez un momento después en una página que construye su contenido después de cargar. Haz clic derecho dentro de un resaltado y elige **Quitar resaltado** para eliminarlo. Las palabras de la página no se cambian, solo se envuelven, así que copiar texto de una página da las mismas palabras.

- Una página es la misma página sea lo que sea lo que siga a su dirección: un `#fragment` o parámetros de seguimiento (`utm_…`, `fbclid` y similares) no importan, y `http`, `https` y `www.` cuentan como uno. Cada resaltado conserva sus palabras, un poco del texto anterior y posterior (para encontrar el lugar correcto cuando las mismas palabras aparecen dos veces), el título de la página, cuándo lo hiciste y, si añades una, una nota.
- Una página que tiene resaltados muestra una pequeña marca amarilla en el **Menú** (⋯), y **Menú** (⋯) → **Destacados** dice cuántos. Abre la columna junto a la página con los resaltados de esa página, o ve a [Destacados](/browser?panel=highlights). **Mostrar en la página** se desplaza hasta uno, **Copiar** copia sus palabras, **Añadir una nota** (o **Editar la nota**) escribe una nota que aparece cuando apuntas al resaltado en la página, y **Eliminar** lo quita. **Preguntar a un agente sobre esto** empieza una sesión con la dirección de la página y sus resaltados citados, con tus notas.
- Las palabras que ya no se encuentran (la página cambió) se quedan en la lista y simplemente no se marcan. Un resaltado admite hasta 5.000 caracteres y una página hasta 500 resaltados. Las palabras en un campo de texto y las partes ocultas de una página no se marcan. Tampoco las palabras de un marco dentro de la página (otra página mostrada en ella): ahí el menú no tiene **Resaltar**. Las palabras dentro de los componentes propios de una página se marcan como cualquier otra.

Tus resaltados se quedan en esta computadora, en la base de datos propia de la app, y los agentes nunca los ven: las rutas que los sirven rechazan a los agentes. Solo llegan a un agente cuando pulsas **Preguntar a un agente sobre esto**, y entonces solo van la dirección de esa página y sus resaltados.

### Avisarme cuando…

Vigila una página, o una parte de ella, y entérate en tu teléfono y tu computadora cuando cambie de la forma que indiques: un precio por debajo de una cantidad, una entrada que vuelve a la venta, citas que se abren, una calificación que se publica. En tu navegador, haz clic derecho en una página y elige **Vigilar esta página…**, o haz clic derecho en unas palabras o una imagen (o selecciona palabras primero) y elige **Vigilar esta parte…**. El formulario se abre en la columna junto a la página, con un recuadro alrededor de la parte elegida:

- **Parte vigilada** muestra lo que se vigila, en forma de palabras; **Ampliar** y **Reducir** la hacen más grande o más pequeña.
- **Avisarme cuando** admite lo que escribas con tus propias palabras: "price under €300", "back in stock", "it no longer contains “sold out”" o "January slots open". La línea de debajo dice cómo se interpreta. Si lo dejas vacío, te enteras de cualquier cambio. Los precios, las existencias y las palabras que aparecen o desaparecen se comprueban sin un modelo; para todo lo demás, el [modelo auxiliar](/settings?s=models&find=Helper%20model) de la app lee el texto anterior y el nuevo de la parte cuando cambia, y decide (como máximo 6 veces al día para una vigilancia, 30 al día en total; después te enteras del cambio sin una valoración).
- **Con qué frecuencia** se comprueba va de **Cada 15 minutos** a **Una vez al día**, y **Hasta que** indica cuándo termina: **Me avisa una sola vez**, **Seguir vigilando** o **Una fecha**.
- El cuadro del pie dice dónde se comprobará, después de una comprobación de prueba. Una página **Comprobada en el servidor de Hydor** se comprueba también mientras la ventana de la app está cerrada. Una página que el servidor lee de otra manera, porque la dibujan scripts o necesita que hayas iniciado sesión, se **Comprueba solo mientras esta app está abierta**: se carga en la app de escritorio con tus propias sesiones iniciadas, y espera mientras la app está cerrada. Cuando funcionan las dos opciones, puedes elegir.

Pulsa **Empezar a vigilar**. La primera comprobación es el punto de partida: solo te enteras de lo que cambia después (un precio que ya está por debajo de tu cantidad te avisa la próxima vez que llegue ahí). Cuando la condición empieza a cumplirse llega un aviso, con una frase sobre lo que cambió ("Price went from €329 to €289"): como notificación en los dispositivos en los que activaste las notificaciones, en esta computadora y en tu [Bandeja de entrada](/inbox), donde **Descartar** lo quita. Un precio tiene que volver a pasar tu cantidad en un 1 % antes de poder avisarte otra vez.

**Menú** (⋯) → **Vigilancias** (con cuántas están en marcha) las muestra en una lista, o ve a [Vigilancias](/browser?panel=watches). Cada una muestra lo que lee ahora, su condición, cuándo se comprobó y su estado: **Vigilando**, **Espera a la app**, **En pausa** o **Hecho**. Haz clic en una para ver su registro de comprobaciones. Su **⋯** tiene **Comprobar ahora** (como máximo una vez por minuto), **Editar**, **Pausar** o **Reanudar** (**Volver a vigilar** una vez terminada), **Abrir página** y **Eliminar**, que se lleva también su registro. En tu teléfono, un aviso abre la lista de tus vigilancias, donde también puedes pausarlas, editarlas y eliminarlas.

- Las comprobaciones son visitas respetuosas: nunca más a menudo que cada 15 minutos, una a la vez en cada sitio, esperando cuando un sitio lo pide y espaciándose después de los fallos. Los relojes, contadores y anuncios que cambian en cada carga se aprenden y se dejan fuera (la segunda comprobación, un minuto después de la primera, ayuda con eso). Una vigilancia que cambia cada vez sin nada estable lo dice, con **Acotar**.
- Una vigilancia se pone en pausa sola cuando fallan cinco comprobaciones seguidas, o cuando su parte no se encuentra tres veces seguidas. No se intenta esquivar a un sitio que pide comprobar que hay una persona: comprueba esa vigilancia en la app, con tus propias sesiones iniciadas.
- Puede haber 100 vigilancias en marcha, 20 de ellas en un mismo sitio. Las pestañas privadas no se pueden vigilar.

Las vigilancias son solo tuyas: no están entre las [tareas programadas](/guide/tasks), y los agentes nunca las ven ni ven sus rutas.

### Historial de precios y alertas

En una página que informa a los buscadores sobre su producto, como hacen las páginas de muchas tiendas, el precio y las existencias se recuerdan cuando la visitas (nunca en una [pestaña privada](/guide/web#private-tabs)). Cuando hay algo que decir, aparece una pequeña etiqueta al final del cuadro de direcciones: el precio con cómo ha cambiado ("€289", una flecha y "€40"), **Vigilando** con lo que pediste o, cuando una [comprobación del producto](/guide/web#check-a-product) de la última semana encontró el mismo artículo más barato en otra tienda, ese precio ("€260 en otros sitios"). Es una de las etiquetas de la página: se muestran como máximo dos, las demás aparecen en el cuadro del candado, y en una ventana estrecha el precio aparece ahí. Púlsala para ver:

- los precios registrados, como una línea (apunta a un punto para ver su fecha y tienda), con el **Precio más bajo** y el **Precio más alto**. El mismo producto en dos tiendas comparte un solo historial. El pie dice qué es, como "Recorded by you: 14 visits since Oct 2": tu propio historial, no todos los precios que el producto haya tenido.
- **Avisarme cuando el precio esté por debajo de**, ya rellenado con un 5 % menos que el precio de hoy, y luego **Empezar a vigilar**.
- **Avisarme cuando vuelva a haber existencias**, mientras está agotado.
- **Comprobar este producto**, que lo compara con otras tiendas y reúne lo que dicen otras personas (consulta [Comprobar un producto](/guide/web#check-a-product)).
- **Olvidar este producto**, que elimina lo registrado sobre él y su comprobación (sus vigilancias se quedan en la lista).

Estas alertas son vigilancias, como las de [Avisarme cuando…](/guide/web#tell-me-when): se comprueban cada hora, te avisan una vez y se cambian o eliminan en **Vigilancias**. Sus comprobaciones se suman al historial, así que un producto vigilado va creando uno sin visitas. En una página de producto que aún no tiene etiqueta, **Vigilar esta página…** ofrece **El precio**, **Las existencias** o **Las palabras de la página** (y **¿Qué precio?** cuando la página tiene varios, como por tallas). Cuando apuntas a un precio que coincide con los datos de la tienda, lo que se vigila son los datos; cuando difiere, el formulario lo dice y vigila lo que ves.

Algunas tiendas no publican datos de producto (sus páginas no tienen etiqueta): **Vigilar esta parte…** funciona ahí. Los precios registrados se quedan en esta computadora; [borrar tu historial](/guide/web#history) borra los de tus visitas.

### Comprobar un producto

En la página de un producto, haz clic derecho y elige **Comprobar este producto**, o pulsa la etiqueta del precio y allí **Comprobar este producto**. Se abre una columna junto a la página que va completando cuatro partes a medida que llegan, y cada una dice lo que está haciendo. Es para tu propio navegador en la app de escritorio, nunca para una [pestaña privada](/guide/web#private-tabs).

- **El mismo artículo en otros sitios**: otras tiendas, cada una con su precio, si tiene el artículo y un enlace simple, o **precio no leído** cuando una tienda no da datos. Una tienda que publica el código de barras (GTIN) de la página, o su número de pieza y marca, vende el mismo artículo; la que solo coincide en la marca y las palabras del modelo se marca como **Probablemente el mismo artículo**. Los artículos parecidos se dejan fuera: otro número de modelo, otro tamaño, un Pro o un Max, una funda o una pieza de repuesto. También se dejan fuera la propia tienda de la página (aunque esté en la dirección de otro país) y un sitio con un nombre como el del fabricante con una letra distinta. No se convierte ninguna moneda, y no se cuentan los gastos de envío.
- **Lo que dicen los propietarios**: algunos puntos sacados de debates y reseñas independientes, cada uno con una línea breve citada de su fuente y un enlace a ella. Un punto cuya cita no se encuentra en su fuente no se muestra.
- **Fallas conocidas y retiros**: retiros de la lista de la Comisión de Seguridad de Productos del Consumidor de EE. UU. (US Consumer Product Safety Commission) cuya marca y palabras del modelo son las del producto, y fallas encontradas mediante búsquedas, cada una con su cita (**citado del extracto de la búsqueda** marca las que se tomaron solo del resultado de la búsqueda). Los retiros en otras regiones solo se buscan mediante búsquedas. No encontrar ninguno no demuestra que no lo haya.
- **¿Parecen reales las reseñas?**: recuentos, no un veredicto. Las estrellas de la página junto a las de otras tiendas y críticos; cómo se reparten las estrellas, y si muchas reseñas llegaron en pocos días (cuando los datos de la página incluyen al menos 30); y cuántas de las reseñas de la página dicen que fueron gratuitas, recompensadas o no verificadas (cuando se muestran al menos 20). Cada recuento dice lo que puede y no puede significar, o **No hay suficiente para opinar**.

No hay puntuación ni nota, y a ningún vendedor se le llama falso. Al pie: los enlaces son las propias direcciones de las tiendas sin el rastreo, Hydor no les añade nada ni gana nada con ellos; después, cuántos puntos se dejaron fuera y qué usó la comprobación.

**Qué envía, y solo cuando lo pulsas:** el nombre, la marca, el código de barras y el número de pieza del producto van a tu [proveedor de búsqueda](/settings?s=search&find=Providers) (4 o 5 búsquedas; con Naget Search, unos 3 créditos cada una, así que unos 15 por comprobación), y algunas búsquedas nombran tu país, tomado de [Sobre ti](/settings?s=apps&find=About%20you). El servidor de Hydor obtiene hasta 14 páginas de tiendas y reseñas y envía sus pasajes al [modelo auxiliar](/settings?s=models&find=Helper%20model) (normalmente una consulta, dos como máximo). El nombre de la marca va a la lista de retiros de EE. UU. La dirección de la página, tu cuenta y tu historial no se envían.

Una comprobación tarda entre un cuarto de minuto y un par de minutos, la mayor parte mientras el modelo escribe. Su resultado se conserva 7 días en esta computadora: al pulsar de nuevo se muestra sin nuevas búsquedas, **Comprobar de nuevo** en la parte superior la vuelve a ejecutar, y [borrar tu historial](/guide/web#history) u **Olvidar este producto** lo elimina.

### Hazme un quiz de esta página

En una página que tenga un artículo (o un video de YouTube, ver abajo), haz clic derecho y elige **Hazme un quiz de esta página**, o abre **Aa** en la [vista de lectura](/guide/web#reader-view) y pulsa **Hazme un quiz** al final. Se abre una columna junto a la página. Es para tu propio navegador en la app de escritorio, nunca para una [pestaña privada](/guide/web#private-tabs).

La primera línea dice adónde van las palabras: **El texto del artículo se envió a** el [modelo auxiliar](/settings?s=models&find=Helper%20model), como Claude Haiku. Se leen hasta 12.000 caracteres en una sola llamada, y un artículo más largo en hasta tres (36.000 caracteres en total; la columna avisa cuando se dejó fuera el final de una página larga). El modelo crea hasta 10 **tarjetas** (una pregunta y su respuesta, o una frase con un hueco) y **5 preguntas** con cuatro opciones, cada una con el pasaje del que salió. Un elemento cuyas palabras citadas no están en ese pasaje se descarta, y la columna indica cuántos (“1 omitido: su cita no está en la página”), de modo que nada de la lista es algo que la página no dijera.

- **Las tarjetas**: cada una está marcada. Desmarca la que no quieras, **Editar** su pregunta o su respuesta, abre **De la página** para leer el pasaje con su cita en negrita, o pulsa **Mostrar en la página**, que marca el pasaje en la página durante unos segundos (no se conserva nada).
- **Añadir al mazo**: elige un mazo, o **Nuevo mazo**, con el nombre de la página y dentro de un **Proyecto** si eliges uno. La próxima vez se elige el mazo que usaste por última vez para un sitio. Una tarjeta cuya pregunta ya está en un mazo no se añade dos veces. Después de tu primer mazo, una línea bajo las tarjetas ofrece **Recordármelo**, que activa el recordatorio de abajo. Luego **Abrir Estudio** va a [Estudio](/guide/web#study).
- **Hacer el quiz**: las cinco preguntas, una a la vez, con **Comprobar** y el motivo después de cada una. Una pregunta que fallaste tiene **Añadir como tarjeta**, que la pone en el mazo como tarjeta.
- **Crearlas de nuevo** consulta al modelo una vez más y descarta lo que mostraba la columna.

**Un video de YouTube.** En una página de YouTube, el mismo elemento del clic derecho lee los subtítulos del video en lugar de un artículo, y la primera línea dice **Los subtítulos del video se enviaron a** el modelo. Para leerlos pulsa el propio botón **Mostrar transcripción** de la página, espera hasta tres segundos, lee las líneas y vuelve a cerrar el panel; no pulsa nada más de la página. Los subtítulos se cortan en ventanas de unos 45 segundos, y cada tarjeta y cada pregunta muestra el momento en que empieza su ventana, junto a **De la página** (1:23). Un video no tiene **Mostrar en la página**, y en [Estudio](/guide/web#study) **Abrir la página** abre el video en ese segundo. Un video sin transcripción dice «This video has no captions to read».

**Crea tarjetas a partir de los destacados.** En la columna [Destacados](/guide/web#highlights), **Crear tarjetas** crea tarjetas a partir de los destacados de esta página, de las palabras que marcaste y las notas que escribiste (hasta 40 destacados y 12.000 caracteres, en una sola llamada); en la lista de todos tus destacados, el grupo de cada página también lo tiene. Bajo el botón, una línea indica qué palabras van a qué modelo antes de que pulses. El pasaje de la tarjeta es el propio destacado.

**Qué se envía, y solo cuando pulsas.** El texto del artículo (o las palabras y notas de los destacados que elegiste) va al modelo auxiliar, y nada más: ni la dirección de la página, ni tus inicios de sesión, ni tu historial. Las tarjetas se quedan en esta computadora. **Configuración → Notificaciones → Estudio** tiene el recordatorio y cuántas tarjetas nuevas muestra la página al día. A los agentes se les rechazan las rutas de Hazme un quiz y de Estudio.

### Estudio

[Estudio](/study) es donde esperan las tarjetas que conservaste. No tiene lugar en la barra de iconos: llega desde **Abrir Estudio** en la columna del quiz, el cuadro de búsqueda (Ctrl+K, escribe “Estudio”) o el recordatorio. En un teléfono es la misma página, una tarjeta por pantalla.

- **Mazos**: cada uno muestra sus tarjetas y cuántas hay por repasar, con **Repasar**, un lápiz para renombrarlo y una papelera para eliminarlo con sus tarjetas. Pulsa un mazo para ver sus tarjetas, para encontrar una por sus palabras, para editar su pregunta o respuesta, o para eliminarlo. **Repasar N tarjetas** arriba repasa todos los mazos.
- **Repasar**: la pregunta; **Mostrar respuesta** (**Space** o **Enter**); luego la respuesta, el pasaje del que salió y **Abrir la página**, que abre la página en tu navegador con el pasaje marcado. Después di qué tan bien la sabías: **Otra vez**, **Difícil**, **Bien** o **Fácil** (**1**, **2**, **3**, **4**). La tarjeta vuelve cuando estás a punto de olvidarla: una tarjeta nueva se vuelve a ver en un minuto o diez, y luego después de días, luego semanas. Una tarjeta que fallaste vuelve en la misma sesión de estudio. **Parar por ahora** deja el resto para después.
- **Cómo se programa.** La programación es FSRS-6, el planificador detrás del modo más reciente de Anki, incluido en la app y comprobado contra su referencia mediante una prueba; apunta a recordar el 90 % de lo que toca repasar. Se calcula en tu computadora, así que una computadora y un teléfono que lo usen comparten una sola programación.
- **Tarjetas nuevas al día**: 10 al principio, el máximo de tarjetas nuevas que muestra la página cada día (**Configuración → Notificaciones → Estudio → Tarjetas nuevas al día**). Las tarjetas que toca repasar se muestran siempre.

**El recordatorio.** Desactivado al principio. Activa [**Tarjetas por repasar**](/settings?s=notifications&find=Cards%20to%20review) y la app envía una nota al día, a la hora que elijas, cuando hay al menos 5 tarjetas pendientes o nuevas, y ninguna si ya repasaste ese día. Lleva un número, nunca las palabras de una tarjeta, va a tu teléfono y a las notificaciones de la app de escritorio, y abre Estudio.

Tus mazos, tarjetas y repasos están en la base de datos propia de la app en esta computadora. No son notas de memoria ni documentos de conocimiento, **Borrar datos de navegación** no los borra, y a los agentes se les rechazan sus rutas: lo que estudias muestra lo que lees.

### Sitios de chat de IA

En [ChatGPT](https://chatgpt.com), [Claude](https://claude.ai) y [Gemini](https://gemini.google.com), tu propio navegador puede conservar tus conversaciones en esta computadora e insertar en un mensaje lo que Hydor sabe de ti. Ambas funciones están desactivadas hasta que las activas para ese sitio: en el [candado](/guide/web#the-padlock) del sitio, o en [Configuración del navegador](/browser?panel=settings) → **Sitios de IA**. Ninguna funciona en una [pestaña privada](/guide/web#private-tabs), y nunca se envía nada por ti.

**Guardar mis chats.** Con esta opción activada, las conversaciones que tienes o abres en ese sitio se conservan como **Chats de IA**. Mientras una conversación es la página que está al frente, sus palabras se leen cada 15 segundos, una vez terminada una respuesta: las tuyas y las respuestas, como texto (no los archivos, las imágenes ni lo que imprimió el código). Solo se leen las páginas que abres, no se obtiene nada del sitio y no se consulta ningún modelo. Los chats temporales (los chats temporales de ChatGPT y Gemini, los chats de incógnito de Claude) nunca se conservan, como tampoco los enlaces compartidos ni otras páginas. Una conversación larga que solo muestra una parte se va reuniendo a medida que te desplazas por ella.

- **Menú** (⋯) → **Chats de IA**, o [Chats de IA](/browser?panel=chats) (el menú lo incluye en cuanto un sitio conserva chats, o hay algunos conservados), los muestra por día, cada uno con su sitio, título y primera pregunta. **Buscar en tus chats de IA** los encuentra por sus palabras y, con la [búsqueda por significado](/guide/memory#search-by-meaning) activada, por de qué tratan. El cuadro de búsqueda (Ctrl+K) también los encuentra, bajo **Chats de IA**.
- Abre uno para leerlo. **Recordar esto** (el botón de un mensaje) crea una nota con él: las palabras que seleccionaste en el mensaje, o todo el mensaje, hasta 500 caracteres, que primero editas. Elige **Tus notas** o un proyecto, y **Guardar nota**. El historial de la nota dice “De un chat de Claude del 3 de diciembre”. Nada se anota por sí solo.
- **Abrir en su sitio** vuelve a abrir la conversación. **Olvidar este chat** lo elimina de esta computadora y no lo vuelve a conservar nunca, ni siquiera cuando lo abres; la conversación en el sitio se queda como está.
- **Tus agentes pueden buscar en los chats que conservas**, siempre que sea útil, sin preguntar: reciben los intercambios que coinciden, cada uno con su sitio, título y fecha. No se les da nada más de tu navegación, y lo que nunca se conservó (pestañas privadas, chats temporales, sitios con el interruptor desactivado) no está ahí para encontrarlo.
- Los chats se conservan durante dos años, 5.000 como máximo, y los más antiguos se van primero. [Configuración del navegador](/browser?panel=settings) → **Borrar datos de navegación** → **Chats de IA** los elimina (los que cambiaron en el intervalo de tiempo que elijas). Desactivar un interruptor hace que se dejen de conservar los chats de ese sitio; los ya conservados permanecen hasta que los olvidas o los borras.
- Las conversaciones anteriores vienen de la exportación que ChatGPT o Claude te envían por correo: marca **Conservar también las conversaciones** en [Traer](/guide/memory#bring-in-from-other-assistants).

**Añadir lo que Hydor sabe.** Con esta opción activada, en ese sitio aparece un botón **Añadir lo que Hydor sabe** en la barra de direcciones, y un clic derecho en el cuadro de mensaje también lo ofrece. Cualquiera de los dos abre una columna junto a la página:

1. En ese momento lee lo que hay en el cuadro de mensaje y muestra líneas de [tu perfil](/guide/memory#your-profile) y notas que encajan con lo que escribiste, con las cinco primeras marcadas. Las notas de un proyecto solo aparecen cuando lo eliges en **Notas de un proyecto**. La búsqueda de coincidencias ocurre en esta computadora; no se consulta ningún modelo.
2. Debajo está el texto que se va a insertar, que puedes cambiar, con su longitud. Al principio tiene como máximo 1.200 caracteres (**Máximo de caracteres insertados en un mensaje**, en **Sitios de IA**, permite fijar entre 600 y 4.000). Se le quitan las claves, las contraseñas y todo lo que esté en tu bóveda.
3. **Insertar en el cuadro** lo pone antes de tus palabras, y **Copiar** lo copia en su lugar. No se pulsa ni se hace clic en nada en la página: lo lees y lo envías tú, y la línea bajo el texto indica a qué sitio va cuando lo haces. Cuando el texto no se puede insertar, se copia por ti (“No se pudo insertar: se copió en su lugar”).

**Volver a leer el cuadro** (la flecha en la parte superior de la columna) lee el cuadro después de que escribas más.

**Cuando un sitio cambia.** Lo que Hydor sabe sobre las páginas de cada sitio se actualiza desde el repositorio público de la app, sin esperar a una versión nueva (la solicitud no contiene nada tuyo). Si la página de una conversación no da ningún mensaje tres veces seguidas, **Guardar mis chats** se detiene ahí en lugar de conservar medio chat, y el candado y la configuración dicen “Hydor no puede leer ChatGPT ahora mismo; Añadir lo que Hydor sabe sigue funcionando”, con **Copiar detalles** para pegarlos en un informe (sin direcciones ni palabras tuyas). Desactivar y volver a activar el interruptor lo intenta de nuevo. **Eliminar** en **Cookies y datos del sitio** del candado, o borrar **Cookies y datos del sitio**, desactiva los interruptores del sitio.

### Recordar lo que dicen las páginas

Desactivado al principio. Actívalo en [Configuración del navegador](/browser?panel=settings) → **Páginas** → **Recordar lo que dicen las páginas**, y tu propio navegador guarda las palabras de las páginas que lees, en esta computadora, para que puedas encontrar una página por algo que decía y no solo por su título: un número en una tabla, el nombre de una biblioteca, una frase que recuerdas a medias.

- **Qué cuenta como leído.** La página que tienes delante, en una pestaña que no es [privada](/guide/web#private-tabs) y está visible, cuenta como leída después de 30 segundos en ella, o cuando has desplazado un cuarto de su longitud. En la [vista de lectura](/guide/web#reader-view) cuenta de inmediato, y también una página que resaltas, guardas (el botón **Guardar**) o añades a [Leer más tarde](/guide/web#read-later). La página de resultados de un buscador, la página de inicio de un sitio y cualquier cosa que no sea una página web nunca se leen. Una página con muy poco texto, o hecha sobre todo de enlaces, guarda solo su título y dirección.
- **Qué se guarda.** El texto de la página tal como lo muestra tu navegador (el artículo, cuando la página tiene uno), hasta 60.000 caracteres, dividido en pasajes de unos mil caracteres, en la base de datos propia de la app junto a tu historial. Una página que lees otra vez cambia su día; su texto se reemplaza solo cuando ha cambiado más de una décima parte. No se descarga nada del sitio, no se consulta a ningún modelo y nada sale de esta computadora. Con la [búsqueda por significado](/guide/memory#search-by-meaning) activada, cada pasaje recibe además un vector, creado aquí y guardado aparte; se va con la página.
- **Qué nunca se guarda.** Las páginas en pestañas privadas, las páginas que muestran un campo de contraseña, tarjeta o código de un solo uso, las páginas que no cargaron, las direcciones locales y de intranet, los sitios de chats de IA (sus chats se guardan aparte, en [Conservar mis chats](/guide/web#ai-chat-sites)) y los sitios de una lista que viene con la app: correo, banca y pagos, historiales médicos, cuentas de impuestos y de gobierno, apps de chat de otras personas, administradores de contraseñas y páginas de cuentas e inicio de sesión. Un sitio de esa lista solo se guarda cuando activas su propio interruptor en su candado. Tu propia lista es **Sitios nunca recordados** en la configuración: escribe un sitio y pulsa **Añadir**; la × quita uno.
- **Dónde aparece.** Las [sugerencias](/guide/web#suggestions) de la barra de direcciones muestran una página con la línea que coincidió, y el cuadro de búsqueda (Ctrl+K) lista las **Páginas que lees** bajo **Navegador** en **Buscar en**; mientras el ajuste está desactivado, ese grupo lo dice y **Abrir** te lleva al ajuste.
- **Cada sitio.** Mientras el ajuste está activado, el [candado](/guide/web#the-padlock) tiene **Recordar aquí lo que dicen las páginas**, un interruptor para el sitio en el que estás, con una línea que lo indica cuando la lista retiene el sitio. Desactivar un sitio deja de guardar sus páginas y oculta las guardadas: no se buscan ni se muestran. Tampoco se eliminan; eso lo hace **Olvidar todo el texto de las páginas**.
- **Olvidar.** **Olvidar el texto de esta página** en el menú **⋯** de una fila del [Historial](/guide/web#history) elimina las palabras, los pasajes, las entradas de búsqueda y los vectores de esa página, y la página no se vuelve a guardar hasta que borres todo el tiempo. **Olvidar todo el texto de las páginas** en la configuración lo hace con todas las páginas, y antes dice qué elimina; la configuración también muestra cuántas páginas, pasajes y cuánto texto se guardan. Quitar una página de tu historial, borrar el historial de un intervalo de tiempo en **Borrar datos de navegación** y el recorte propio del historial (las páginas más antiguas se van primero) también eliminan el texto de esas páginas. Nada de una página eliminada queda en el archivo de la base de datos.
- **Tus agentes pueden buscarlo**, cuando les sirva, sin preguntar, con la misma herramienta `reading_search` que encuentra tus [chats de IA](/guide/web#ai-chat-sites) (su tipo **pages**): cada resultado es un pasaje con el título de la página, la dirección y el día en que la leíste, de la misma búsqueda que usa la barra de direcciones. Se les describe como tu propia lectura. No obtienen nada de las pestañas privadas, de los sitios de la lista ni de los sitios que desactivaste, y las rutas que hay detrás de la configuración y del panel Historial rechazan a los agentes.

### Configuración del navegador

**Menú** (⋯) → **Configuración**, o [Configuración → Navegador → Tu propia navegación → Configuración del navegador](/settings?s=browser&find=Browser%20settings), o [Configuración del navegador](/browser?panel=settings), abre un panel con:

- **Página de inicio**: la dirección web que abren el botón de Inicio y las pestañas nuevas (https://www.google.com/ al principio). **Usar la página actual** la fija a la página en la que estás.
- **Motor de búsqueda**: con qué busca la barra de direcciones: Google (al principio), DuckDuckGo, Bing, Brave, Ecosia, Startpage, o **Custom**, una dirección propia con %s donde van tus palabras, como `https://example.com/search?q=%s`.
- **Atajos de búsqueda**: escribe un atajo, un espacio y tus palabras en la barra de direcciones para buscar en ese sitio. Los habituales son `yt` (YouTube), `wiki` (Wikipedia), `gh` (GitHub), `scholar` (Google Scholar), `arxiv` (arXiv) y `hf` (Hugging Face). La × de uno lo quita. **Añadir un atajo** pide un **Atajo** (una palabra), un **Nombre** y una **Dirección, con %s donde van tus palabras**, y luego **Añadir** (o **Cancelar**); puede haber 50. **Restaurar los habituales** aparece cuando cambiaste la lista. En la barra de direcciones, `yt lofi` ofrece primero "Search YouTube for “lofi”", y **Enter** lo ejecuta; la fila de lo que escribiste ("Search Google") sigue buscando todas las palabras con tu motor.
- **Sugerencias de búsqueda** (activadas al principio): lo que escribes en la barra de direcciones se envía a tu motor de búsqueda mientras escribes, como en cualquier navegador, para que pueda sugerir búsquedas. Startpage y una dirección personalizada no dan ninguna. Desactívalas para que lo que escribes se quede en esta computadora; tus pestañas abiertas, marcadores e historial siguen apareciendo.
- **Resultados de búsqueda** (consulta [Resultados de búsqueda limpios](/guide/web#clean-search-results)):
  - **Ocultar resúmenes de IA** (desactivado al principio): las búsquedas que escribes en la barra de direcciones van a Google con su filtro **Web**, que muestra los resultados simples sin resumen de IA, y se ocultan los cuadros de IA de otros motores de búsqueda. Search Assist de DuckDuckGo se desactiva en la configuración del propio DuckDuckGo, no aquí.
  - **Ocultar resultados patrocinados** (activado al principio): oculta los anuncios de la parte superior e inferior de una página de resultados, también en un sitio donde permitiste anuncios.
  - **No mostrar nunca estos sitios** y **Mostrar estos sitios primero**: tus dos listas de sitios, cada una con una × para quitar un sitio, un cuadro para añadir uno (**Añadir**), **Importar** (un sitio en cada línea, o un archivo; una lista de uBlacklist funciona tal cual) y **Exportar**.
  - **Dejar fuera los sitios bloqueados de las búsquedas web de los agentes** (desactivado al principio) y **Dejar fuera los sitios bloqueados de las sugerencias de la barra de direcciones** (desactivado al principio).
  - **Diseños de los motores de búsqueda**: la versión de cada motor, **Puede estar desactualizado** cuando su página de resultados ya no encaja, y **Actualizar ahora**.
- **Ajustes de sitios**: **Ejecutar ajustes de sitios** (activado al principio) desactiva todo lo que cambia el aspecto de un sitio dentro de sus páginas, incluidos tus propios ajustes y el ocultado de resultados de búsqueda. Debajo están los ajustes que creaste con [Cambiar este sitio…](/guide/web#change-this-site), cada uno con sus sitios, su interruptor y **Eliminar**.
- **Anuncios** (consulta [Bloquea anuncios y rastreadores](/guide/web#block-ads-and-trackers)):
  - **Bloquear anuncios y rastreadores** (activado al principio).
  - **Ocultar avisos de cookies** (activado al principio; necesita **Bloquear anuncios y rastreadores** activado, y aparece atenuado sin él).
  - **Listas de filtros**: EasyList, EasyPrivacy, las listas de uBlock Origin, la lista de Peter Lowe y la Online Malicious URL Blocklist, mantenidas al día. La fila indica cuándo se actualizaron y cuántas reglas tiene el bloqueador (“Actualizadas hace 2 horas · 307.000 reglas”), y **Actualizar ahora** las descarga de inmediato.
  - **Listas para sitios en otros idiomas**: al principio, la lista del idioma propio de la app (EasyList Germany cuando la app está en alemán, AdGuard Japanese en japonés; ninguna para inglés). **Añadir un idioma** añade otra lista, de unos 25 idiomas, y la × de una la quita.
  - **Bloqueo más estricto** (desactivado al principio): añade la lista de anuncios de AdGuard. Detecta más anuncios, pero algunos sitios pueden necesitar que se permitan los anuncios.
  - **Ocultar elementos molestos** (desactivado al principio): añade la lista de elementos molestos de uBlock Origin, que oculta ventanas emergentes, cuadros de boletines, widgets de chat y redes sociales y avisos de “abrir en la app”. Algunos sitios pueden no funcionar como deberían.
  - **Sitios donde se permiten anuncios**: los sitios que permitiste desde el escudo, cada uno con una × para volver a bloquear sus anuncios. Solo aparece cuando hay alguno.
  - **Estadísticas**: cuántos anuncios y rastreadores se bloquearon y desde cuándo, y **Mostrar** abre las estadísticas.
- **Traducción**, para [traducir páginas](/guide/web#translate-a-page):
  - **Traducir a**: el idioma al que se traducen las páginas. Es el idioma de la propia app hasta que eliges uno.
  - **Ofrecer traducir páginas en otros idiomas** (activado al principio): muestra el botón de traducir en la barra de direcciones en una página en otro idioma. Desactivado, el botón solo aparece en una página que ya está traducida; **Menú** (⋯) → **Traducir página…** sigue funcionando.
  - **Traducir siempre**: idiomas cuyas páginas se traducen en cuanto cargan. **Añadir un idioma** elige uno; la × de un idioma lo quita.
  - **No traducir nunca**: idiomas para los que nunca se muestra el botón. Un idioma está como máximo en una de estas dos listas.
  - **No traducir nunca estos sitios**: sitios para los que nunca se muestra el botón y que nunca se traducen solos ("No sites" hasta que añades uno con **No traducir nunca** en el cuadro de traducción); la × de un sitio lo quita.
  - Un aviso dice qué envía la traducción y a qué modelo.
- **Páginas**:
  - **Mostrar “Ya lo habías visto antes”** (desactivado al principio): una etiqueta cuando la página se parece a una nota, un documento, un artículo de la wiki o un resaltado tuyo (consulta [Ya lo habías visto antes](/guide/web#youve-seen-this-before)). Una vez activado: **Cuántas coincidencias se muestran** (**Mostrar menos**, **Como se entregó** o **Mostrar más**), **Lo que mostró**, **Sitios sin coincidencias de mis cosas** y, cuando los hay, **Sitios activados por encima de la lista de sitios que nunca se recuerdan**, cada sitio con una × para volver a ponerlo.
  - **Zoom de página** (100 % al principio; de 50 % a 200 %): qué tan grandes son las páginas, a menos que tú mismo apliques zoom a un sitio. Un sitio al que aplicas zoom tú mismo (Ctrl con + o −, Ctrl y la rueda, el **Zoom** del menú) conserva su zoom mientras la app se ejecuta; **Restablecer** (Ctrl+0, el porcentaje del menú, el chip de la barra de direcciones) lo devuelve al zoom de página (consulta [Zoom, impresión y pantalla completa](/guide/web#zoom-print-and-full-screen)).
  - **Revisar ortografía** (activado al principio): subraya las palabras mal escritas mientras escribes, con sugerencias en el menú del clic derecho.
  - **Páginas oscuras** (desactivado al principio): las páginas que no tienen un aspecto oscuro propio se muestran en colores oscuros (consulta [Páginas oscuras](/guide/web#dark-pages)).
  - **Sitios mostrados tal cual**: los sitios para los que desactivaste **Páginas oscuras en este sitio**, con una × para volver a mostrar uno en oscuro.
  - **Suspender pestañas sin usar** (desactivado al principio), con **Suspender después de** (30 minutos, 1 hora, 2 horas o 4 horas) y **Sitios que nunca se suspenden** (consulta [Pestañas suspendidas](/guide/web#sleeping-tabs)).
  - **Recordar lo que dicen las páginas** (desactivado al principio): guarda las palabras de las páginas que lees, para que la barra de direcciones y el cuadro de búsqueda encuentren una página por lo que decía (consulta [Recordar lo que dicen las páginas](/guide/web#remember-what-pages-say)). Mientras está activado, debajo: **Qué se guarda** (páginas, pasajes y tamaño) con **Olvidar todo el texto de las páginas**, **Sitios nunca recordados** (los tipos que lista la app, tus propios sitios con una × y un cuadro para añadir uno) y **Sitios con un interruptor propio**, cada uno con una × para volver a lo que dice la lista.
  - **Sitios sin la etiqueta Artículo**: los sitios para los que elegiste **Nunca en este sitio**, con una × para volver a ofrecer ahí el [modo Artículo](/guide/web#paper-mode).
  - **Permitir que los sitios reproduzcan sonido por sí solos** (desactivado al principio): desactivado, el sonido de una página espera hasta que haces clic o escribes en ella, mientras que los videos sin sonido se reproducen igualmente; activado, una página puede iniciar su sonido de inmediato, como en los navegadores antiguos. Se aplica a las pestañas abiertas después de cambiarlo.
- **Formularios**: **Sitios sin el chip Rellenar este formulario**, los sitios en los que desactivaste el chip de [Rellenar este formulario](/guide/web#fill-this-form), cada uno con una × para volver a ofrecerlo allí.
- **Sitios de IA** (consulta [Sitios de chat de IA](/guide/web#ai-chat-sites)): para ChatGPT, Claude y Gemini, **Guardar mis chats** y **Añadir lo que Hydor sabe** (ambos desactivados al principio), y **Máximo de caracteres insertados en un mensaje** (1.200 al principio).
- **Borrar datos de navegación**: marca **Historial de navegación**, **Cookies y datos del sitio** (se cierra tu sesión en los sitios), **Archivos en caché** y **Chats de IA** (sin marcar al principio), elige un intervalo de tiempo (**Última hora**, **Últimas 24 horas**, **Últimos 7 días** o **Todo el tiempo**) y pulsa **Borrar datos**. El intervalo se aplica al historial (y a la lista de descargas que se guarda con él) y a los chats de IA (los que cambiaron en ese intervalo): las cookies, los datos del sitio y los archivos en caché se borran siempre de todo el tiempo. Borrar las cookies y los datos del sitio también olvida los sitios sin el chip Rellenar este formulario. Olvida los interruptores de [Ya lo habías visto antes](/guide/web#youve-seen-this-before) y lo que marcaste como no útil, y borrar el historial olvida esas marcas y recuentos del mismo intervalo.

### Bloquear anuncios y rastreadores

Tu propio navegador bloquea anuncios y rastreadores, como lo hace un bloqueador de anuncios. Detiene las solicitudes a servidores de publicidad y de seguimiento, oculta los espacios vacíos que dejan y los recuadros marcados como patrocinados (también con las reglas avanzadas de uBlock Origin, las que encuentran un anuncio por sus palabras o por su forma), y le da a la página sustitutos inofensivos de los scripts de anuncios que bloquea, de modo que una página que comprueba si están sigue funcionando. Además, ejecuta los pequeños arreglos de página de uBlock Origin en cada marco de la página, antes de los scripts propios de la página: eso es lo que elimina los anuncios de video de YouTube y neutraliza muchos mensajes de «desactiva tu bloqueador de anuncios». No bloquea nada en los navegadores de los agentes y funciona en las pestañas privadas. **Bloquear anuncios y rastreadores** en la [configuración del navegador](/guide/web#browser-settings) lo desactiva.

Sus listas son las que se describen en **Listas de filtros** en esa configuración. La app las descarga de sus creadores cuando tu navegador se inicia por primera vez y vuelve a descargar cada una cuando esta indica que caduca: los arreglos rápidos de uBlock Origin, donde están sus arreglos para YouTube, más o menos cada 8 horas, y las demás cada pocos días; **Actualizar ahora** lo hace al instante. Cuando no se puede descargar una lista, el bloqueador conserva la que tiene. Solo salen las solicitudes de las listas, y con ellas no va nada sobre ti ni sobre las páginas que visitas. Las listas adicionales (**Listas para sitios en otros idiomas**, **Bloqueo más estricto** y **Ocultar elementos molestos**) puedes activarlas tú en la misma configuración.

**El escudo.** En una página web, un escudo en la barra de direcciones muestra cuántos anuncios y rastreadores se bloquearon en ella. Haz clic en él para ver:

- el recuento, dividido en anuncios y rastreadores, y los hosts que se bloquearon, cada uno marcado como **Anuncio** o **Seguimiento** (googleads.g.doubleclick.net, por ejemplo);
- lo que se bloqueó en total en este sitio, desde que el bloqueador empezó a contar;
- **Bloquear anuncios en este sitio**, un interruptor. Si lo desactivas, permite anuncios en este sitio y sus subdominios, y la página se recarga; si lo vuelves a activar, los bloquea otra vez y recarga la página. Úsalo cuando un sitio aún detecta el bloqueador o algo en él deja de funcionar;
- **Estadísticas**, que abre las [estadísticas del bloqueador de anuncios](/browser?panel=adblock), y **Configuración**, que abre la parte **Anuncios** de la [configuración del navegador](/guide/web#browser-settings).

Con el bloqueador desactivado, el recuadro del escudo dice **El bloqueador de anuncios está desactivado**, con **Activar**, que lo activa y recarga la página.

**Estadísticas.** El [bloqueador de anuncios](/browser?panel=adblock) (desde **Estadísticas** en el escudo, o **Configuración del navegador** → **Anuncios** → **Estadísticas** → **Mostrar**) muestra **Bloqueado**, **Anuncios**, **Seguimientos** y **Datos ahorrados** (una estimación, a partir del tamaño habitual de lo que se bloqueó), desde cuándo cuenta, un gráfico de los últimos 30 días, **Más bloqueado** (los hosts) y **Sitios con más bloqueos**. **Restablecer estadísticas** las olvida y empieza a contar de nuevo. Se quedan en esta computadora, en los datos propios de la app de escritorio, y los agentes no pueden leerlas. Una pestaña privada cuenta en los totales, pero no deja hosts ni sitios, y **Borrar datos de navegación** con **Historial de navegación** marcado hace que las estadísticas también olviden los sitios.

Con el bloqueador activado, tus extensiones de Chrome siguen viendo las solicitudes de la página, pero una que bloquee o cambie solicitudes (un bloqueador de anuncios propio) no las bloquea; desactiva el bloqueador para dejarle la página.

**Ocultar avisos de cookies** (activado al principio, en la configuración del navegador, y solo mientras el bloqueador está activado) también oculta los avisos de cookies que muestran muchos sitios, con la lista de EasyList para ellos añadida a las listas anteriores. Oculta un aviso, pero no lo responde por ti, así que un sitio que espera tu respuesta puede retener parte de su contenido: permite anuncios en ese sitio desde su escudo para volver a ver su aviso.

### Resultados de búsqueda limpios

En una página de resultados de Google, Bing, DuckDuckGo, Brave, Ecosia o Startpage, tu navegador puede dejar fuera los sitios que no quieres ver nunca, poner primero aquellos en los que confías y ocultar el cuadro de IA y los resultados patrocinados. Hace lo que hace una extensión como uBlacklist, sin nada que instalar, y funciona solo en el navegador propio de la app de escritorio, no en los navegadores de los agentes.

- **No mostrar nunca este sitio.** Haz clic derecho en un resultado: **No mostrar nunca este sitio** o **Mostrar este sitio primero**. Un aviso dice de qué sitio se trata (“example.com will not show in search results”), con **Deshacer**. Las demás páginas del sitio y sus subdominios van con él (`example.com` abarca `blog.example.com`); gana la entrada más específica, así que `docs.example.com` en **Mostrar estos sitios primero** prevalece sobre `example.com` en **No mostrar nunca estos sitios**. Un sitio está como máximo en una lista: añadirlo a la otra lo mueve.
- **El indicador.** Un indicador en la barra de direcciones dice **3 hidden** mientras una página de resultados oculta algunos. Púlsalo para verlos atenuados donde estaban, y púlsalo de nuevo para ocultarlos. Desaparece cuando dejas la página. Es uno de los indicadores de la página al final del cuadro de direcciones, de los que se muestran como máximo dos; una ventana estrecha muestra solo su número.
- **Mostrar primero** sube un resultado de confianza por encima de los demás dentro de los resultados, solo cuando todos los resultados están en una única lista en la página; de lo contrario, la página se deja como está. No se dibuja nada en la página.
- **Las listas** están en [Configuración del navegador → Resultados de búsqueda](/settings?s=browser&find=Browser%20settings). Cada una admite hasta 5.000 sitios. **Importar** lee un sitio en cada línea (`example.com`, `*.example.com`) o un patrón de coincidencia de uBlacklist como `*://*.example.com/*`, que lee como su sitio; las líneas que nombran solo una parte de un sitio se dejan fuera, y dice cuántas son. **Exportar** devuelve una lista, con un sitio en cada línea.
- **Ocultar resúmenes de IA** le pide a Google su filtro **Web** (`udm=14`) en las búsquedas que escribes en la barra de direcciones, ya que la propia ayuda de Google dice que su resumen de IA no se puede desactivar y remite a ese filtro; una búsqueda escrita en la propia página, y otros motores, ocultan sus cuadros de IA mediante el diseño. El filtro Web sigue mostrando anuncios, así que **Ocultar resultados patrocinados** sigue siendo útil. DuckDuckGo tiene una opción de cuenta, Search Assist, que pones en **Nunca** en la configuración del propio DuckDuckGo: la app no la cambia.
- **Dejar fuera los sitios bloqueados de las búsquedas web de los agentes** descarta los resultados de tus sitios de **No mostrar nunca estos sitios** después de que el proveedor de búsqueda haya respondido, y le pide algunos más para completar la cantidad. La lista no se incluye en la búsqueda, y a un agente solo se le dice cuántos resultados se dejaron fuera (“3 results left out because of sites the user chose to leave out of searches”), nunca qué sitios; los agentes no pueden leer tus listas ni este interruptor. **Dejar fuera los sitios bloqueados de las sugerencias de la barra de direcciones** hace lo mismo con las páginas de tu historial (tus marcadores y pestañas abiertas se siguen mostrando).
- **Diseños.** La app sabe dónde pone sus resultados cada motor gracias a un pequeño archivo para ese motor, que viene con la app y se vuelve a obtener de vez en cuando del repositorio público de la app (la solicitud no contiene ninguna consulta ni nada tuyo). **Puede estar desactualizado** aparece junto a un motor cuando tres veces seguidas no se encontró ningún resultado en páginas que debían tenerlos; en ese caso los resultados se muestran tal como los envió el motor, nunca ocultos a medias. **Actualizar ahora** pide diseños más recientes de inmediato.
- **Pestañas privadas.** Tus listas se aplican en una pestaña privada igual que los filtros del bloqueador de anuncios, y no se registra nada: las dos opciones del clic derecho no aparecen, así que una pestaña privada nunca añade un sitio.
- **Qué guarda.** Las listas y los diseños se quedan en esta computadora, en la base de datos y la carpeta de datos propias de la app, y no usan ningún modelo. Las pestañas cuentan cuántos resultados tenía una página y cuántos ocultó cada regla (solo números, sin direcciones ni palabras, conservados para tus últimas ocho visitas) para detectar cuándo un diseño está desactualizado; **Borrar datos de navegación** con **Historial de navegación** marcado olvida los recuentos. Los agentes no pueden leer nada de esto.

**Ejecutar ajustes de sitios** en la configuración del navegador desactiva todo esto, junto con cualquier otro cambio que la app haga en las páginas de un sitio; en el candado de un sitio, **Ajustes en este sitio** los desactiva solo para ese sitio mientras tenga alguno.

### Cambiar este sitio

Puedes cambiar el aspecto de cualquier sitio en tu propio navegador, con tus propias palabras: ocultar las partes que no quieres ver nunca o agrandar su texto. El cambio se conserva para ese sitio y se vuelve a aplicar cada vez que lo abres. Funciona en el navegador propio de la app de escritorio, en una página web en una de tus pestañas, no en las pestañas privadas ni en los navegadores de los agentes.

**Cambiar este sitio…**, en el [candado](/guide/web#the-padlock) del sitio, abre una columna junto a la página.

1. Escribe en el cuadro qué debe cambiar (“oculta los videos que están al lado del que estoy viendo”, “agranda el texto del artículo”).
2. Pulsa **Hacer el cambio** (o **Enter**). El modelo auxiliar escribe el cambio, y se aplica en esta pestaña al instante. La columna dice lo que hace, como **Oculta 2 partes:** con el nombre de cada una, o **Cambia el estilo de:**, y **Mostrar el código** muestra las reglas.
3. **Conservar** lo guarda: a partir de ahora se ejecuta en todas las páginas de ese sitio. **Deshacer** lo quita de la página y deja tus palabras en el cuadro, para que lo digas de otra forma. Hasta que lo conserves, el cambio está solo en esta pestaña: al cerrar la columna o salir de la página, se quita.

Un cambio solo puede ocultar partes de una página y cambiarles el estilo. No puede ejecutar un script, pulsar un botón, añadir nada a la página, enviarte a otra página ni cargar nada de la web. Una parte que ocultaría más del 60% de la página no se aplica, y la columna lo indica. Cuando el modelo no encuentra nada que pueda cambiar, dice por qué.

**Elegir qué ocultar** funciona sin modelo. Mueve el puntero sobre la página y la parte que está debajo se rodea con un contorno; haz clic en ella, o pulsa **↑** y **↓** (**Ampliar** y **Reducir** en la columna) para abarcar más o menos de la página, y luego **Enter** (**Usarlo**). **Esc** o el botón derecho del mouse (**Cancelar**) deja la página como estaba. Los clics nunca llegan a la página, así que elegir un enlace no lo abre. Con el cuadro vacío, la parte elegida se oculta en esta pestaña al instante, para que elijas **Conservar** o **Deshacer**. Con palabras en el cuadro, la parte se envía con ellas al modelo cuando pulsas **Hacer el cambio**.

**Qué se envía, y a qué modelo.** **Hacer el cambio** envía tus palabras y un mapa de la página al modelo auxiliar de la app ([Configuración → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)), y la línea debajo del botón lo nombra. El mapa dice cómo está construida la página, en unos 6 KB como máximo: sus partes, los nombres que les da el propio código del sitio, cuánto de la pantalla cubre cada una y las formas de sus enlaces (como `/shorts/:id`), con las etiquetas de sus partes principales y de algunos botones y, cuando elegiste una parte, esa parte y lo que la contiene. Nunca incluye el texto de la página, nada escrito en un cuadro ni la parte de una dirección que va después de un ?. **Mostrar lo que se envía** lo muestra. Si nada en la página coincide con lo que escribió el modelo, se le pregunta una vez más, con un modelo más potente cuando el auxiliar está en Automático: como máximo dos llamadas cada vez que pulsas. No se envía nada hasta que pulsas, y un cambio conservado se ejecuta sin ningún modelo.

**Tus ajustes.** En el candado de un sitio, cada cambio que conservaste para él tiene un interruptor y un menú con **Cambiar las palabras**, **Escribirlo de nuevo** y **Eliminar**. [Configuración del Navegador → Ajustes de sitios](/settings?s=browser&find=Browser%20settings) los muestra todos, cada uno con su interruptor y **Eliminar**. Los sitios cambian: cuando una parte que un ajuste oculta se encontró en al menos tres de las últimas ocho páginas del sitio que abriste, y en ninguna de las últimas tres, el candado lo marca como **Dejó de coincidir** (lo que también puede significar solo que tus últimas páginas no tenían esa parte). **Escribirlo de nuevo** muestra lo que hace el ajuste tal como está ahora; pulsa allí **Escribirlo de nuevo** para enviar el mapa de la página tal como es hoy, con tus primeras palabras y las reglas anteriores, y **Conservar** pone el cambio nuevo en lugar del anterior.

**Pestañas privadas.** Los cambios que conservaste se aplican en una pestaña privada igual que los filtros del bloqueador de anuncios, pero **Cambiar este sitio…** no está allí, no se toma ningún mapa y no se cuenta nada.

**Qué conserva.** Tus ajustes (sus palabras, reglas y sitios) se quedan en la base de datos propia de la app en esta computadora. Tus pestañas cuentan con cuántas partes coincidió cada regla (solo números, sin direcciones ni texto), para saber cuándo una dejó de coincidir; **Borrar datos de navegación** con **Historial de navegación** marcado olvida los recuentos, y tus ajustes se quedan. Los agentes no pueden leer ni cambiar nada de esto.

### El candado

El candado al comienzo de la barra de direcciones muestra si la conexión con el sitio es segura (“No seguro”, con un candado abierto, en una página http). Haz clic en él para ver el sitio, si su conexión es segura y lo que permitiste o bloqueaste para él (cada cosa con **Olvidar**, para que vuelva a preguntar). Los anuncios y rastreadores bloqueados en la página están en el escudo del extremo derecho de la barra de direcciones (consulta [Bloquear anuncios y rastreadores](/guide/web#block-ads-and-trackers)). En una página web también tiene:

- Las etiquetas sobre la página que no cupieron junto a la dirección (como **Artículo** o **Contraseñas**), cada una se abre como lo hace allí.
- **Páginas oscuras en este sitio**, un interruptor que aparece mientras las [páginas oscuras](/guide/web#dark-pages) están activadas: desactívalo para mostrar este sitio tal cual.
- **Cambiar este sitio…**, para ocultar partes de las páginas del sitio o cambiarles el estilo con tus propias palabras (consulta [Cambiar este sitio](/guide/web#change-this-site)), y debajo cada cambio que conservaste para el sitio, con su interruptor y su menú.
- **Ajustes en este sitio**, un interruptor que aparece mientras **Ejecutar ajustes de sitios** está activado y el sitio tiene cambios propios (los tuyos o, en el sitio de un buscador, los de [los resultados de búsqueda limpios](/guide/web#clean-search-results) mientras ocultan o mueven algo allí): desactívalo para mostrar el sitio tal como lo envía.
- **No suspender nunca este sitio**, un interruptor que aparece mientras [Suspender pestañas sin usar](/guide/web#sleeping-tabs) está activado.
- **Ofrecer Rellenar este formulario en este sitio**, un interruptor que aparece en una página con un formulario largo y en un sitio en el que lo desactivaste (consulta [Rellenar este formulario](/guide/web#fill-this-form)).
- **Mostrar coincidencias de mis cosas en este sitio**, un interruptor que aparece mientras [Ya has visto esto antes](/guide/web#youve-seen-this-before) está activado.
- En ChatGPT, Claude y Gemini, los dos interruptores del sitio, **Guardar mis chats** y **Añadir lo que Hydor sabe** (consulta [Sitios de chat de IA](/guide/web#ai-chat-sites)).
- **Recordar aquí lo que dicen las páginas**, un interruptor en un sitio web que no está en una pestaña privada, que aparece mientras [Recordar lo que dicen las páginas](/guide/web#remember-what-pages-say) está activado. Un sitio de la lista de tipos nunca recordados (correo, banca…) lo tiene desactivado, con una línea que lo indica, hasta que lo actives; las direcciones locales y los sitios de chats de IA, que nunca se recuerdan, no lo tienen.
- **Cookies y datos del sitio**, con **Eliminar**. Primero pregunta ("Delete the cookies and site data of example.com? You’ll be signed out of it."); al pulsar **Eliminar** se quitan las cookies y los datos almacenados de ese sitio, también de sus subdominios (para `mail.example.com`, los de example.com), de los inicios de sesión propios de esta pestaña (los de una pestaña privada son suyos), y se carga la página de nuevo. Un aviso dice qué se eliminó. Los archivos en caché se quedan: **Borrar datos de navegación** en la configuración del navegador los borra, y todo de todos los sitios.

### Descargas

Un archivo que descarga una página se guarda en la carpeta Descargas de la computadora donde se ejecuta la app, y aparece en **Menú** (⋯) → **Descargas** como "Descargando…", "Listo" o "Error", con su ruta. Una descarga hecha desde una pestaña privada se guarda del mismo modo y se muestra aquí, pero no se agrega a la lista que encuentra el cuadro de búsqueda (Ctrl+K). Haz clic en una descarga terminada para verla en su carpeta: la app de escritorio abre el administrador de archivos del sistema con el archivo seleccionado (**Mostrar en Finder**, **Mostrar en el Explorador de archivos** o **Mostrar en la carpeta**; consulta [Trabajar con archivos y carpetas](/guide/files-git#work-with-files-and-folders)). Para descargar muchos archivos de una página a la vez, consulta [Descargar todo](/guide/web#download-everything).

### Descargar todo

Descarga de una sola vez muchos archivos de la página en la que estás: PDF, imágenes, videos, sonidos, archivos comprimidos, documentos y cualquier otro. Haz clic derecho en la página → **Descargar todo…** (se ofrece cuando la página tiene dos archivos o más), o **Menú** (⋯) → **Descargas** → **Descargar de esta página…**. Se abre un panel en la columna junto a la página; [/browser?panel=grab](/browser?panel=grab) lo abre para la pestaña que está al frente. Solo en tu propio navegador (la app de escritorio), y no en una pestaña privada.

**Qué aparece en la lista.** Lo que la página contiene en este momento: los archivos a los que enlaza, las imágenes que muestra (y la versión más grande que ofrece de cada una), las imágenes que todavía no ha cargado, y los videos, sonidos y PDF que se muestran en la página. Cada uno tiene su nombre, tipo y tamaño, el ancho y el alto si es una imagen, una pequeña vista previa en el caso de las imágenes, y su sitio cuando es otro. Los tamaños se van completando a medida que los sitios responden; para preguntarlos se leen como máximo los primeros 64 KB de un archivo. Nunca se siguen los enlaces a otras páginas, y no aparecen las imágenes puestas como fondo, los dibujos que la propia página genera ni los videos de muchos reproductores. En una página que carga más contenido a medida que te desplazas, primero desplázate y luego pulsa **Volver a analizar** (las flechas de arriba). Una lista admite hasta 2000 archivos.

Los **Filtros** acotan la lista:

- Los tipos de arriba (**PDF**, **Imágenes**, **Videos**, **Sonidos**, **Archivos comprimidos**, **Documentos** y cada una de las demás terminaciones, como .csv): pulsa uno para dejarlo fuera, y otra vez para recuperarlo.
- **Tamaño**, **Mínimo** y **Máximo**: escribe un tamaño como 500 KB, 2,5 MB o 1 GB (un número solo cuenta como megabytes).
- **Ancho de imagen** y **Alto de imagen**, **Mínimo** y **Máximo**, en píxeles. Se aplican solo a las imágenes.
- **Palabras en el nombre**: todas las palabras deben estar en el nombre del archivo.
- **Solo este sitio** deja fuera los archivos que vienen de otros sitios.
- **Incluir tamaños desconocidos**: mientras hay un filtro de tamaño, un archivo cuyo tamaño (o tamaño de imagen) no se conoce queda fuera, y el número junto a esta opción indica cuántos son; actívala para conservarlos.

Los filtros se recuerdan para cada sitio (los últimos 500 que usaste). **Borrar filtros** vuelve a mostrar todo.

**Elegir y descargar.** Cada archivo tiene una casilla: desmárcala para dejarlo fuera, o usa la casilla que está encima de la lista para marcar o desmarcar todos los que aparecen. Los programas e instaladores (.exe, .msi, .dmg, .apk, .sh, .bat, .jar y similares) aparecen sin marcar al principio. La parte inferior del panel indica cuántos archivos coinciden y cuánto ocupan. **Guardar en** elige adónde van: la **Carpeta de descargas**, o un proyecto (o una carpeta dentro de él) cuya carpeta esté en esta computadora. Luego pulsa **Descargar** (indica cuántos archivos son y cuánto ocupan). Si en total superan los 5 GB, primero se te pregunta.

**El trabajo** de descarga tiene una fila en la parte superior de **Descargas**, que indica cuántos archivos están listos, como “37 de 148 · 210 MB”, con **Pausar**, **Reanudar**, **Detener** y, cuando ya hay un archivo guardado, **Mostrar en la carpeta** (**Mostrar en Finder** en una Mac). Continúa con el panel cerrado y mientras navegas. Descarga tres archivos a la vez, dos de un mismo sitio, y si un sitio pide esperar, lo deja tranquilo durante el tiempo que pida. Si se cierra la app, el trabajo aparece **En pausa** cuando la vuelves a abrir: pulsa **Reanudar**. Un archivo continúa desde donde se detuvo si su sitio lo permite; si no, empieza de nuevo, y la fila lo indica. Un trabajo también se pone en pausa cuando el disco está lleno o su carpeta ya no está.

**Nada se guarda dos veces.** Cada dirección se descarga una sola vez; de dos archivos con el mismo contenido se conserva uno (la fila indica cuántas copias se dejaron fuera); y se omiten los archivos que un trabajo anterior guardó en la misma carpeta. No se sobrescribe ningún archivo tuyo (si un nombre ya está en uso, se le agrega un número). No se abre nada automáticamente, y si un sitio envía un programa en lugar de otro tipo de archivo, no se guarda nada de él. La **×** quita de la lista un trabajo terminado; sus archivos se quedan.

**Qué se mantiene privado.** Las solicitudes van solo a los sitios donde están los archivos, con tus inicios de sesión en ellos, igual que las de tu propio navegador. Nada va a un modelo, y los agentes nunca ven estas listas ni estos trabajos. Un trabajo terminado aparece en lo que encuentra el cuadro de búsqueda (Ctrl+K) como una sola descarga, como “148 archivos de example.com”; **Borrar datos de navegación** con el historial marcado hace que se olvide, junto con los filtros recordados, y los archivos se quedan.

### Cuando un sitio pide un permiso

Cuando una página de tu propio navegador pide usar tu cámara, tu micrófono, tu ubicación, las notificaciones, tu portapapeles o algo similar, una barra sobre la página lo indica ("example.com quiere usar tu cámara") con **No permitir** y **Permitir**. Tu respuesta se recuerda para ese sitio, así que solo pregunta una vez; para ver lo que permitiste o bloqueaste, o para que vuelva a preguntar, abre el candado, o **Menú** (⋯) → **Permisos de sitios**, y pulsa **Olvidar** junto a una respuesta. Los navegadores de los agentes rechazan por sí mismos todas esas solicitudes, salvo las de llenar la pantalla y copiar a tu portapapeles. En una pestaña privada la barra pregunta cada vez: tu respuesta se olvida al cerrar la pestaña, y un permiso que diste en una pestaña normal no se traslada (un sitio que bloqueaste sigue bloqueado). La pregunta emergente de una página (una alerta, una pregunta de sí o no o un cuadro de texto) aparece sobre la página, igual que en el navegador de los agentes (consulta [Responder las preguntas emergentes de una página](/guide/web#answer-a-pages-pop-up-questions)).

### Una pregunta a la vez sobre la página

La página **Navegador** hace sus preguntas en una barra sobre la página, y nunca dos a la vez. Primero va la pregunta de permiso de un sitio, después **¿Guardar contraseña?** (consulta [Contraseñas y llaves de acceso](/guide/web#passwords-and-passkeys)), después la oferta de guardar una clave de recuperación de la bóveda, después la oferta de establecer Hydor como tu navegador predeterminado y, por último, la oferta de traer tus marcadores y tu historial. Lo que aún no se muestra espera su turno y vuelve cuando se responde la barra anterior. No aparece ninguna barra mientras ves el navegador de un agente (consulta [Ver el navegador en directo](/guide/web#watch-the-browser-live)) ni mientras la visita guiada de bienvenida está abierta.

### Establecer Hydor como tu navegador predeterminado

Cuando Hydor es tu navegador predeterminado, un enlace en el que haces clic en un correo, un chat o cualquier otra app trae la ventana de Hydor al frente con la página en una pestaña nueva de la página **Navegador**. Nunca es una pestaña privada, y desde fuera solo se abren direcciones web (http y https) y tus propios archivos .html: otros tipos de enlace, como `javascript:` o `data:`, se descartan. Funciona con Hydor en ejecución, cerrado en la barra de menús o en la bandeja, y sin estar en ejecución (el enlace lo inicia). Los enlaces de las páginas propias de Hydor que apuntan fuera de la app se abren de la misma manera, así que nada rebota por el sistema y vuelve. Una página abierta desde un archivo de tu computadora no puede usar su propio código para leer tus otros archivos, como en Chrome: las imágenes, los estilos y los scripts que menciona se siguen cargando.

Hay tres lugares para establecerlo como predeterminado, todos en la app de escritorio de esta computadora:

- **Una barra sobre la página.** Después de que hayas usado la página Navegador en tres días distintos dentro de los últimos 30, y mientras otro navegador sea tu predeterminado, una barra pregunta «¿Quieres que Hydor sea tu navegador predeterminado?» con **Establecer como predeterminado**, **Ahora no** y **No volver a preguntar**. Aparece como máximo una vez por visita, y la siguiente vez no antes de tres semanas (pregunta tres veces como máximo en total; **Ahora no** e ignorar la barra cuentan lo mismo). **No volver a preguntar** la termina para siempre. La barra desaparece sola cuando Hydor pasa a ser el predeterminado.
- **La visita guiada de bienvenida**, en el paso posterior a **¿Traer tus marcadores y tu historial?**, con **Establecer como predeterminado** y **Omitir**. **Omitir** ahí no inicia las tres semanas: la barra sobre la página lleva su propia cuenta.
- **Una fila en la configuración**: [Configuración → Navegador → Tu propia navegación → Navegador predeterminado](/settings?s=browser&find=Default%20browser) indica **Hydor es tu navegador predeterminado** u **Otro navegador es tu navegador predeterminado**, con **Establecer como predeterminado**.

Lo que hace **Establecer como predeterminado** depende del sistema, porque ninguno permite que una app elija por ti sin que lo sepas:

- **En un Mac**, macOS te pregunta en su propio cuadro de diálogo (puede preguntar por http y por https). Hydor lee la respuesta.
- **En Windows**, ningún programa puede establecerse a sí mismo como navegador predeterminado, así que **Establecer como predeterminado** abre la página **Aplicaciones predeterminadas** de Windows en Hydor, y ahí pulsas **Establecer como predeterminado**. Hydor vuelve a leer la respuesta cuando regresas a su ventana; hasta que Windows lo confirme, la oferta sigue y no cuenta como una respuesta. En Windows 10 y en las primeras versiones de Windows 11 la página muestra todas las apps: elige Hydor en ella.
- **En Linux**, Hydor ejecuta `xdg-settings set default-web-browser hydor.desktop` y vuelve a leer el ajuste. El `.deb` ya incluye la entrada; un AppImage no se instala, así que Hydor primero escribe una, `hydor.desktop` en `~/.local/share/applications`, que inicia el AppImage que ejecutaste. Una copia que no es ni lo uno ni lo otro (una carpeta descomprimida) no tiene nada que elegir, y el botón lo indica.

Mientras Hydor es tu navegador predeterminado, **Abrir enlace en tu navegador predeterminado** desaparece del menú contextual de un enlace (solo devolvería el enlace aquí), y **Open in Browser**, que abre la dirección propia de Hydor, sale del menú de la bandeja y del menú **Ayuda**. Para volver a usar otro navegador, elígelo en la configuración del propio sistema; Hydor lo detecta cuando su ventana vuelve a quedar al frente.

Nada sale de tu computadora por todo esto, y no se llama a ningún modelo. Un enlace que otra app entrega a Hydor es una página que tú elegiste abrir.

### Contraseñas y llaves de acceso

Hydor guarda las contraseñas con las que inicias sesión en tu propio navegador, las vuelve a rellenar y trae las que hayas exportado de otro navegador o administrador de contraseñas. Todo ocurre en la app de escritorio, en esta computadora; una pestaña privada no guarda ni rellena nada.

- **Guardar.** Cuando inicias sesión en un sitio y la página siguiente no tiene un campo de contraseña (el inicio de sesión funcionó), una barra sobre la página pregunta **¿Guardar la contraseña de name@mail.com en shop.example?**, con **Mostrar** (la contraseña, hasta que lo vuelvas a presionar), **Nunca para este sitio**, **Ahora no** y **Guardar**. Un inicio de sesión que no funcionó (el formulario vuelve a aparecer) no pregunta nada. Cuando la contraseña que usaste es distinta de la guardada, pregunta en cambio **¿Actualizar la contraseña de …?**. Un sitio al que respondiste **Nunca para este sitio** aparece al final del panel, en **Nunca se ofrece guardar en**: presiona **×** junto a él para que se te vuelva a preguntar. Un inicio de sesión que pide el nombre de usuario y la contraseña en dos páginas se guarda como uno solo. Si a la barra se le escapa alguno, lo agregas a mano en el panel.
- **Rellenar.** En una página con un campo de contraseña y un inicio de sesión guardado para ese sitio, aparece en la barra de direcciones una etiqueta **Contraseñas** con una llave (cuando otras dos etiquetas sobre la página ocupan el espacio, aparece en cambio bajo el [candado](/guide/web#the-padlock)). Haz clic en ella y elige el inicio de sesión: se rellenan el nombre de usuario y la contraseña, y el propio botón de la página los envía (Hydor nunca envía un formulario). Un inicio de sesión se rellena solo en el sitio para el que se guardó, exactamente ese (no en otro sitio que muestre un formulario suyo; en esta computadora, solo en el mismo puerto, así que dos apps que ejecutes aquí nunca comparten uno), solo por https o en esta computadora, y dentro de un marco solo cuando el marco es del propio sitio.
- **Una contraseña segura.** En un formulario de registro, la etiqueta **Contraseñas** también ofrece **Sugerir una contraseña segura**: 20 caracteres aleatorios (letras, dígitos y algunos símbolos, dentro de la longitud y los caracteres que admite el campo), que se rellenan en el campo de la contraseña y en el de “repetir”. Cuando te registras, la barra ofrece guardarla.
- **El panel Contraseñas**: **Menú** (⋯) → **Contraseñas**, o [Contraseñas](/browser?panel=passwords). Busca y luego haz clic en un inicio de sesión para ver su nombre de usuario y su contraseña (**Mostrar contraseña** y **Copiar contraseña**: una contraseña copiada se borra del portapapeles a los 30 segundos), su nota, **Editar**, **Eliminar** y **Los agentes pueden usarla**. **+** (**Agregar una contraseña**) agrega una a mano, con un botón de destellos para una contraseña segura. Un inicio de sesión visto en filtraciones de datos lleva la marca **Filtrada**.
- **Buscar filtraciones** consulta cada contraseña en la lista de [Have I Been Pwned](https://haveibeenpwned.com/Passwords) de contraseñas vistas en filtraciones de datos. Solo salen de tu computadora los primeros cinco caracteres del hash de cada contraseña, nunca la contraseña, y la respuesta lleva relleno para que su tamaño tampoco revele nada; el resto se compara aquí. Solo se ejecuta cuando lo presionas.
- **Importar…** abre un selector de archivos para el archivo de contraseñas que exportaste de Chrome, Edge, Firefox, Safari, Bitwarden o 1Password (un archivo CSV). Primero dice lo que encontró (nuevas, ya guardadas, omitidas y filas con un código de un solo uso, que no se importan), y después viene **Importar**. Una exportación es texto sin cifrar que cualquiera puede leer, así que luego ofrece **Mover el archivo a la papelera**.
- **Los agentes pueden usarla** (desactivada al principio, en cada inicio de sesión) permite que los agentes inicien sesión en ese sitio con él: agrega dos claves a [la bóveda](/guide/connections#keep-keys-in-the-vault), con nombres como `LOGIN_SHOP_EXAMPLE_USERNAME` y `LOGIN_SHOP_EXAMPLE_PASSWORD`, que los agentes pueden escribir solo en ese sitio, por su nombre, sin verlas nunca. Al desactivarla se eliminan, y una contraseña nueva las cambia.

Tus contraseñas se guardan en la base de datos de la bóveda, cifradas con la clave de la bóveda, y cada valor está ligado a su propio inicio de sesión. Ninguna ruta de la app envía jamás una contraseña: solo van entre la app de escritorio y su servidor en esta computadora, y a la página cuando presionas **Mostrar**, **Copiar**, un inicio de sesión en la lista de la etiqueta **Contraseñas** o **Guardar**. Los agentes nunca ven tus contraseñas, tus nombres de usuario ni el panel, salvo un inicio de sesión que tenga activada **Los agentes pueden usarla**, y en ese caso solo por su nombre. Dónde se guarda la clave de la bóveda, y cómo guardar una clave de recuperación, se explica en [Dónde se guarda la clave de la bóveda](/guide/connections#where-the-vaults-key-is-kept).

[Configuración → Navegador → Contraseñas](/settings?s=browser&find=Passwords) tiene **Ofrecer guardar contraseñas** (la barra), **Ofrecer una contraseña segura** (la sugerencia de la etiqueta **Contraseñas** en los formularios de registro), **Llaves de acceso**, el interruptor de la clave de la bóveda y la clave de recuperación.

Las **Llaves de acceso** funcionan tal como las ofrece Chromium: un sitio que te permite iniciar sesión con una llave de acceso puede usar una llave de seguridad (USB o NFC) en cualquier computadora, y Windows Hello en Windows. En una Mac, Touch ID está desactivado: Apple permite que una app lo use solo cuando Apple ha firmado la app con un grupo de llaveros, y esta copia de Hydor está firmada por sí misma. Las llaves de acceso guardadas en tu teléfono, en el Llavero de iCloud o en otro administrador de contraseñas no están disponibles aquí, y Hydor no guarda llaves de acceso propias.

## Marcadores

Los sitios de la barra de marcadores se fijan en la parte superior de la columna de pestañas en cuanto tienes un marcador en ella (en un teléfono no hay columna de pestañas; tus marcadores están en el menú). Haz clic en uno para abrirlo en la pestaña actual; Ctrl+clic (⌘+clic en una Mac) o un clic con el botón central lo abre en una pestaña nueva. Una carpeta abre una lista de lo que contiene, y diez recuadros es lo máximo que muestra (un recuadro **…** muestra el resto). Haz clic derecho en un recuadro para ver **Abrir**, **Abrir en una pestaña nueva**, **Editar** (**Cambiar nombre** en una carpeta) y **Eliminar**.

Para verlos todos, pulsa **Menú** (⋯) → **Marcadores**, o ve a [Marcadores](/browser?panel=bookmarks). El panel tiene dos lugares, **Barra de marcadores** y **Otros marcadores**, y las carpetas que contienen se abren y se cierran; cada una sigue como la dejaste la próxima vez que abras el panel.

- **Buscar en tus marcadores** (el cuadro de la parte superior) encuentra un marcador por sus palabras (consulta [Buscar en tus marcadores](/guide/web#search-your-bookmarks)).
- **Nueva carpeta** (en la parte superior) agrega una carpeta a la barra y pide su nombre.
- **Organizar con IA** (el botón de destellos en la parte superior, junto a **Nueva carpeta**) ordena tus marcadores en carpetas por tema (consulta [Organizar con IA](/guide/web#organize-with-ai)).
- Señala una fila para ver **Subir**, **Bajar**, **Editar** (**Cambiar nombre** en una carpeta) y **Eliminar**. También puedes arrastrar una fila: sobre el centro de una carpeta para ponerla dentro, o entre filas para colocarla ahí. Una carpeta no puede meterse en sí misma. Al eliminar una carpeta, primero se te pregunta, y se elimina también lo que contiene.
- La dirección de un marcador empieza con http://, https://, file:// o chrome-extension://. Puedes guardar hasta 20.000.

### Buscar en tus marcadores

En la parte superior del panel, el cuadro **Buscar en tus marcadores** encuentra marcadores por cada palabra que escribas, en sus nombres y direcciones (no importan las mayúsculas ni los acentos), y carpetas por sus nombres. Mientras el cuadro tiene palabras, el panel muestra **Carpetas** (hasta 20) y **Marcadores** (hasta 200) en lugar de las carpetas, y cada marcador muestra su sitio y dónde está, como "Barra de marcadores › Imported from Chrome › Research".

- Haz clic en una carpeta para verla entre tus carpetas: la búsqueda se borra y la carpeta se abre.
- Haz clic en un marcador para abrirlo; Ctrl+clic (⌘+clic en una Mac) lo abre en una pestaña nueva.
- Señala un marcador para ver **Mostrar en la carpeta**, **Editar** y **Eliminar**.
- **Enter** abre el primer marcador encontrado, y **Esc** borra la búsqueda.

### Organizar con IA

Si tienes muchos marcadores, el botón de destellos **Organizar con IA** en la parte superior del panel, junto a **Nueva carpeta**, los ordena en carpetas por tema. También puedes buscar "Organizar marcadores con IA" en el cuadro de búsqueda (Ctrl+K), o ir a [Organizar con IA](/browser?panel=bookmarks&organize=1). Se abre **Organiza tus marcadores con IA**, donde eliges cómo:

- **Mantener mis carpetas** (elegida al principio): tus carpetas, y los marcadores que contienen, quedan como están. Los marcadores sueltos van a la carpeta que mejor les corresponda: una tuya o una nueva. Suelto significa que está en **Otros marcadores** mismo, o en una carpeta que solo reúne marcadores, como la "Imported from Chrome" de una importación y las carpetas "Otros marcadores" o "Marcadores del móvil" que hay dentro (el modelo auxiliar las distingue de tus propias carpetas, en cualquier idioma). Una carpeta de este tipo que quede vacía tras ordenar se quita (una que ya estaba vacía se conserva); ninguna otra carpeta se quita, se renombra ni se mueve. Las carpetas nuevas van al final de **Otros marcadores**, o dentro de una de tus carpetas.
- **Empezar de nuevo**: cada marcador pasa a carpetas nuevas por tema, en **Otros marcadores**, y tus carpetas anteriores se quitan. Las carpetas nuevas van primero en **Otros marcadores**, por nombre, con hasta un nivel de subcarpetas; una carpeta que conserve un marcador que el modelo no pudo ubicar se mantiene.

En ambos casos, los sitios fijados en tu barra de marcadores (los enlaces propios de la barra) se quedan donde están.

**Qué se envía y a qué modelo.** Solo cuando pulsas **Organizar**, los títulos y las direcciones de tus marcadores (sin lo que sigue a un **?** o **#**) y los nombres de tus carpetas se envían al modelo auxiliar de la app, el que escribe los títulos de las sesiones y las notas de memoria ([Configuración → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)). En Automático, es Claude Haiku mediante Claude Code, y si no Codex, en la medida en que hayas iniciado sesión en ellos, y si no uno de tus modelos de Custom; un modelo propio en esta computadora los mantiene aquí. No se envía nada en ningún otro momento. Si el título de un marcador es privado, no pulses este botón (o pon un modelo en esta computadora como modelo auxiliar).

Funciona en dos pasos: primero determina las carpetas y luego ordena los marcadores en ellas, de 150 en 150; unos cientos de marcadores tardan uno o dos minutos. Mientras trabaja, la parte superior del panel dice "Determinando las carpetas…", luego "Ordenando tus marcadores… 150 de 412" con una barra, y **Detener**, que no cambia nada. Cuando termina, dice lo que hizo, por ejemplo "Se ordenaron 412 marcadores en 14 carpetas nuevas. Se quitaron 3 carpetas vacías.", y las carpetas se muestran cerradas para que las nuevas se vean de un vistazo. **Deshacer** devuelve cada marcador a como estaba, siempre que no hayas cambiado tus marcadores desde entonces; la X cierra la nota. Si falla, no se cambia nada, y **Reintentar** lo abre de nuevo.

Los agentes no pueden organizar tus marcadores por ti: tu navegación es solo tuya. Pídeselo a uno y te dirá dónde está el botón.

### Traer marcadores

En **Importar** dentro del panel, la app lista los navegadores de esta computadora que tienen marcadores, cada uno con su cantidad: Chrome (y Chrome Beta), Chromium, Edge, Brave, Vivaldi, Opera, Firefox y, solo en una Mac, Arc y Safari. Un navegador con varios perfiles aparece una vez por cada uno, con el nombre del perfil. Pulsa **Importar** en uno y sus marcadores llegan a una carpeta nueva al final de la barra de marcadores, llamada "Imported from Chrome" ("Imported from Chrome (Work)" cuando el navegador tiene varios perfiles). Conserva las carpetas propias del navegador: lo que estaba primero en su barra de marcadores, luego sus otros marcadores, los del móvil y el menú de Firefox, como carpetas con los nombres que ese navegador les da. Los enlaces que no son páginas web, como los de javascript:, y las carpetas vacías se omiten. Firefox puede quedar abierto. En la app de escritorio, el recorrido de bienvenida también lo ofrece, en una página propia, **¿Traer tus marcadores y tu historial?**, cuando Hydor encuentra otros navegadores en esta computadora (consulta [Hacer el recorrido](/guide/app#take-the-tour)).

La primera vez que abres la página Navegador, cuando Hydor encuentra otros navegadores en esta computadora y aún no se te ha ofrecido la importación (la página del recorrido cuenta), una barra sobre la página pregunta "¿Traer tus marcadores y tu historial de Google Chrome y Firefox?", con los nombres de los navegadores que encontró. **No, gracias** la cierra, e **Importar…** abre el panel **Importar marcadores e historial** ([Importar marcadores e historial](/browser?panel=import)). La barra aparece solo en esa visita; el panel está disponible en cualquier momento en esa dirección, y el cuadro de búsqueda (Ctrl+K) lo encuentra. Los paneles **Marcadores** e **Historial** también tienen **Importar** al pie. Tiene una nota, "Los marcadores llegan a una carpeta nueva al final de la barra de marcadores, y el historial se suma al tuyo. Todo se queda en esta computadora.", luego los interruptores **Marcadores** e **Historial** (ambos activados) y una fila por cada navegador (y perfil) con cuántos marcadores y páginas de historial tiene, y **Importar**, que trae lo que está activado, igual que la página del recorrido. **Importado** aparece junto a lo que llegó, en ambos lugares. Si no se encuentra ninguno, dice "No se encontró ningún otro navegador en esta computadora."

Safari guarda sus marcadores donde macOS los protege. Hasta que lo permitas, su fila dice "Hydor no puede leer los marcadores de Safari: permítelo en Configuración del Sistema → Privacidad y seguridad → Acceso total al disco". Su fila muestra **Abrir Configuración del Sistema** en lugar de **Importar**: abre Configuración del Sistema → Privacidad y seguridad → Acceso total al disco, donde activas Hydor (agrégalo con **+** si no aparece). Cuando vuelves a Hydor, vuelve a comprobarlo, y se muestran la cantidad de Safari e **Importar**. Si aún no puede leer Safari, la fila añade "¿Lo permitiste? Puede que macOS necesite que reabras Hydor primero: cierra Hydor y ábrelo de nuevo."

Para traer un archivo en su lugar, pulsa **Desde un archivo** y elige un archivo de marcadores exportado desde cualquier navegador (un archivo .html, de hasta 20 MB). Llega a una carpeta llamada "Imported bookmarks".

### Sacar tus marcadores

**Exportar**, en **Importar**, guarda todos tus marcadores como `bookmarks.html`, que Chrome, Firefox y Safari pueden importar.

## Extensiones de Chrome

Tu propio navegador puede ejecutar extensiones de Chrome: un administrador de contraseñas, un modo oscuro, un traductor. Pulsa **Menú** (⋯) → **Extensiones**, o ve a [Extensiones](/browser?panel=extensions). Las extensiones se ejecutan en el navegador propio de la app de escritorio. En otros lugares, el panel las conserva y lo indica (“Las extensiones se ejecutan en el navegador propio de la app de escritorio. Se guardan aquí y se ejecutan allí.”). Una extensión se ejecuta con tus sesiones iniciadas y puede leer los sitios que pide, así que añade solo las que sean de confianza.

### Añadir una extensión

- **Desde Chrome Web Store**: pega el enlace de la extensión (una dirección de chromewebstore.google.com o chrome.google.com/webstore) o su id (32 letras de la a a la p) en **Desde Chrome Web Store**, y pulsa **Añadir**. O abre la página de la extensión en tu propio navegador y pulsa **Añadir a Hydor** en la barra superior. La app la descarga de Chrome Web Store (una solicitud a Google) y conserva su id de Web Store.
- **Desde una carpeta**: pulsa **Elegir una carpeta** (en la app de escritorio) o escribe la ruta de la carpeta (en otros lugares: una carpeta de la computadora donde se ejecuta la app), para una extensión sin empaquetar que tenga un manifest.json. Se usa donde está, sin copiarla, de modo que se ven los cambios de un desarrollador.
- **Desde tus otros navegadores**: las extensiones instaladas en Chrome, Edge, Brave y otros navegadores basados en Chromium de esta computadora aparecen en una lista, cada una con una casilla. Marca las que quieras y pulsa **Importar**. Las que ya están aquí dicen “Ya está aquí”, y las que están desactivadas en su navegador dicen “Desactivada allí”.

Las extensiones no se actualizan solas. Vuelve a añadir una desde Chrome Web Store para obtener su versión más reciente; reemplaza a la anterior.

### Desactivar una extensión o quitarla

Cada extensión del panel muestra su icono, su nombre y su versión, y un interruptor que la activa o la desactiva. **Quitar** la elimina (los archivos de una carpeta se conservan). **Opciones** abre su página de opciones en una pestaña.

Cuando una extensión tiene un botón en la barra de herramientas, aparece a la derecha de la barra de direcciones mientras está activada y fijada: haz clic en él para abrir su ventana emergente debajo del botón; una insignia en el botón, un número o unas pocas letras, muestra lo que informa la extensión. Las extensiones que no has fijado no tienen un botón propio y están en el botón **Extensiones** (la pieza de rompecabezas), después de las demás. Aparece mientras al menos una extensión esté activada.

- **Usar una extensión desde el menú**: pulsa **Extensiones** y haz clic en el nombre de una extensión para usarla, como harías con su botón. También aparece en la lista una extensión sin botón propio en la barra de herramientas: su nombre abre su página de opciones si la tiene.
- **Fijarla o dejar de fijarla**: el icono de fijar junto a una extensión en ese menú (**Fijar en la barra de herramientas**, o **Dejar de fijar de la barra de herramientas** cuando está fijada) muestra u oculta su botón en la barra de herramientas. El icono se ilumina mientras está fijada. Fijar solo cambia la barra de herramientas: la extensión sigue ejecutándose en ambos casos.
- **Más opciones para una extensión**: el **⋮** junto a ella tiene **Opciones** (cuando tiene una página de opciones), **Desactivar** y **Quitar**, que pregunta antes.
- **Administrar extensiones**, al pie del menú, abre el panel.
- **Haz clic derecho en un botón** de la barra de herramientas para ver un menú pequeño con su nombre, y luego **Opciones** (cuando tiene una página de opciones), **Dejar de fijar**, **Quitar** y **Administrar extensiones**.
- **Fijar en la barra de herramientas** también es un interruptor en el panel, debajo de cada extensión que está activada y tiene un botón.

Una extensión nueva empieza fijada. Las extensiones que importas desde Chrome conservan los fijados que tenían allí: las que tenías fijadas en Chrome están fijadas aquí, y las demás están en el menú **Extensiones**. Si haces clic en una extensión que no se está ejecutando en este navegador, la app lo indica (“… no se está ejecutando en este navegador”).

**También en los navegadores de los agentes** está desactivado al principio. Cuando se activa, la extensión también se ejecuta en los navegadores de los agentes que conservan sesiones iniciadas, los que usan un perfil (consulta [Conservar sesiones iniciadas con perfiles](/guide/web#keep-sign-ins-with-profiles)), y solo en esos. Los navegadores que empiezan desde cero nunca reciben extensiones. (En un servidor, Chromium o Chrome for Testing las cargan; Google Chrome ya no.)

### Qué puede no funcionar

El navegador de la app de escritorio tiene la mayor parte de lo que Chrome ofrece a las extensiones. Funcionan el contenido que una extensión añade a las páginas, las ventanas emergentes, las páginas de opciones, los ajustes guardados, los mensajes, las insignias, las notificaciones (se muestran como las del sistema) y las alarmas, y también lo que una extensión hace con tus pestañas: ve la pestaña en la que estás y la dirección y el título de las páginas que puede leer; abre pestañas (al frente, como en Chrome), cambia a ellas y las cierra, y detecta cuándo se cargan o cambian. Sus descargas se guardan como las tuyas, lee y establece las cookies de los sitios que puede usar, las páginas en segundo plano que crea para sí misma (fuera de pantalla) se ejecutan, y su panel lateral se abre debajo de su botón, igual que una ventana emergente. Lo que puede no funcionar: bloquear o modificar solicitudes (en lo que se basan muchos bloqueadores de anuncios), iniciar sesión con una cuenta, el historial y los marcadores del navegador, los grupos de pestañas, los atajos de teclado de una extensión y los elementos que una extensión añade al menú del clic derecho (se aceptan, pero nunca se muestran). La fila de la extensión indica cuáles pide, en una línea como “Algunas partes pueden no funcionar aquí: bloquear o modificar solicitudes, iniciar sesión con una cuenta”. Se guía por lo que la extensión pide, así que aun así puede funcionar bien.

## Entregar una página a un agente

Un agente nunca recibe tu propio navegador. Puedes darle una sola página de él, de dos maneras (una [pestaña privada](/guide/web#private-tabs) no se puede entregar: **Preguntar** aparece en gris allí, y la app rechaza la copia de su página): **Preguntar** le da una copia para leer, y **Hacer** le da una pestaña en la que trabajar. Ambas están en **Preguntar** en la barra, que abre la columna junto a la página con un interruptor, **Preguntar** o **Hacer** (consulta [Preguntar junto a la página](/guide/web#ask-beside-the-page)). Funcionan con una página de un sitio web. El cuadro de la barra hace ambas cosas con lo que escribes, según indica el interruptor: su fila **Preguntar sobre esta página: “…”** se convierte en **Hazlo en esta página: “…”** mientras está elegido **Hacer**.

### Preguntar sobre esta página

El agente recibe una copia de la página, un archivo con su título, su dirección, lo que tenías seleccionado en ella y su texto legible (hasta 200.000 caracteres), y empieza una nueva sesión con tu pregunta, con el agente y el modelo que usó por última vez la página de inicio. La respuesta aparece en la columna junto a la página, y **Abrir como sesión** te lleva a ella. El agente no puede tocar la página ni ver tus sesiones iniciadas: lee la copia. Deja que la página termine de cargarse primero, ya que la copia es lo que la pestaña muestra ahora.

### Hacerlo en la página

Con **Hacer** elegido en Preguntar, la columna pregunta “¿Qué debe hacer un agente en esta página?” y explica qué recibe el agente. Elige **Claude Code** o **Custom** con el botón del agente (solo estos dos pueden limitarse al navegador; la app rechaza los demás) y pulsa **Hazlo**. Las palabras que seleccionaste en la página con **Preguntar a un agente sobre** o una imagen de **Preguntar sobre esta imagen** se envían con la solicitud. El agente recibe:

- **Una pestaña propia**, en el navegador que conserva tus sesiones iniciadas, abierta en la dirección de tu página: tiene la sesión iniciada como tú en ese sitio. Tu propia pestaña se queda donde está.
- **Solo ese sitio**: no se le abrirán páginas de otros lugares. Para una página de esta computadora, es solo esa dirección.
- **Solo el navegador**: sin comandos, sin archivos, sin búsqueda web, sin otras apps, sin memoria y sin subagentes. Una sesión así no se puede continuar en otro agente, y una bifurcación de ella sigue limitada al navegador.
- **Una pausa antes de enviar**: pregunta, como se explicó antes, antes de pulsar un botón que envía, publica, elimina o transfiere algo, y se le indica que te pregunte cuando tenga dudas (consulta [Botones que envían, publican o eliminan](/guide/web#buttons-that-send-post-or-delete)). Pagar queda de tu lado, como siempre.

El primer mensaje del agente le dice que tu página está abierta en su navegador y que trabaja allí solo. El navegador debe estar activado en Configuración (**Un navegador para agentes**). Después de pulsar **Hazlo**, la pestaña del agente aparece en lugar de la página, con su conversación al lado (consulta [Agentes trabajando](/guide/web#agents-at-work)). De vuelta en tus pestañas, Preguntar para esa pestaña muestra la conversación, con **Verlo trabajar** (la pestaña del agente vuelve a mostrarse), **Abrir como sesión** y **Nueva solicitud**.

### Recuperar la página

En un navegador de agente que recibió tu página, el panel sobre su cuadro de mensaje dice “Tu pestaña de example.com” con **Recuperar**, y la barra también lo muestra mientras lo observas. Púlsalo para cerrar la pestaña del agente y abrir la página como una pestaña nueva tuya, al frente. Al agente se le dice “Recuperé la página: vuelve a ser mía”. Su navegador se cierra con su última pestaña, y por lo demás como se cierra el de cualquier sesión cuando la sesión termina (consulta [Cuando se cierra el navegador](/guide/web#when-the-browser-closes)).

## Agentes trabajando

Mientras un agente tiene un navegador abierto, la columna de pestañas lo lista en **Agentes trabajando**, una fila por cada uno, con el título de la sesión y lo que está haciendo (“Haciendo clic en “Iniciar sesión””, “Esperándote”, “Tú tienes el control: el agente espera”). La lista se mantiene actualizada, y esa parte no aparece cuando ningún agente tiene un navegador abierto. Haz clic en una fila para ver ese navegador en el lugar de la página (o haz clic derecho en ella y elige **Ver junto a esta página** para mantener tu propia página al lado: consulta [Vista dividida](/guide/web#split-view)):

- La página aparece con las preguntas del agente encima, como en [Tomar el control para iniciar sesión, resolver una verificación o pagar](/guide/web#take-over-to-log-in-solve-a-check-or-pay), y un anillo alrededor: ámbar mientras espera por ti, azul mientras tú tienes el control. El cuadro muestra un chip con el agente y el título de la sesión (su **×**, **Volver a tus pestañas**, te lleva de vuelta) y la dirección de la pestaña del agente.
- La barra tiene **Detener** mientras el agente trabaja, **Tomar el control** (o **Devolver**, cuando tú tienes el control), **Recuperar** para una página que le entregaste, y **Abrir la sesión**. En la app de escritorio, haz clic dentro de su página para usarla tú; el agente espera.
- La columna de la derecha muestra la conversación de la sesión, en vivo, con su cuadro de mensaje: míralo trabajar, respóndele o envíale un mensaje. **Abrir la sesión** y **×** están en la parte superior.

**Esc**, la **×** del chip, **Volver a tus pestañas** o un clic en una de tus pestañas te devuelve a tus propias pestañas; la columna de la derecha muestra lo que mostraba antes, o se cierra.

## Configurar el navegador

Abre [Configuración → Capacidades → Navegador](/settings?s=browser) («Un navegador web que usan los agentes, que puedes ver y controlar tú»).

### Un navegador para los agentes

[Un navegador para los agentes](/settings?s=browser&find=A%20browser%20for%20agents) es el interruptor junto al título de la sección. Activa o desactiva el navegador para todos los agentes. Se activa solo cuando se encuentra un Chromium, y no se puede activar hasta entonces. Cuando está desactivado, los agentes no reciben las herramientas del navegador. Además, cada agente tiene su propio interruptor **Usar un navegador**, en [Lo que puede usar](/guide/agents#what-it-may-use): un agente que lo tenga desactivado no recibe las herramientas del navegador, sea cual sea el ajuste de aquí.

### Chromium

[Chromium](/settings?s=browser&find=Chromium) muestra el que está en uso, con su versión, y dónde está en su (i). La app elige, en este orden: en la app de escritorio, **el navegador propio de la app de escritorio**; un Chrome o Chromium instalado en esta computadora; uno que ella misma descargó; y por último uno que instaló Playwright (una herramienta para probar navegadores). Cuando encuentra más de uno, un selector te permite elegir: **El mejor encontrado**, o uno en concreto.

El navegador propio de la app de escritorio no necesita descarga y no tiene una ruta que mostrar. Mientras es el que está en uso, la fila dice «Las páginas se muestran en la ventana de la app.», y **Descargar Chrome** y **Mostrar una ventana** no aparecen, porque ninguno tiene sentido para él. Elige otro Chromium y vuelven a aparecer. La página Navegador (tu propio navegador) usa el mismo motor.

Cuando no se encuentra ninguno, la fila lo indica y ofrece descargar Chrome for Testing (unos 170 MB) en la carpeta de datos de la app: pulsa **Descargar Chrome**; una barra muestra el progreso y, si falla, la fila explica por qué. El botón se mantiene mientras no exista una copia descargada, aunque se haya encontrado otro Chromium.

Si el sandbox de Chrome (el muro entre las páginas y el resto de la computadora) no puede ejecutarse en esta computadora, una nota lo indica. Las páginas siguen sin poder acceder a la red de esta máquina, pero limita los perfiles a los sitios que necesites.

### Mostrar una ventana

[Mostrar una ventana](/settings?s=browser&find=Show%20a%20window) está desactivado al principio: el navegador se ejecuta fuera de la vista y lo ves en la app. Si lo activas, además se abre una ventana en la pantalla de esta computadora. El headless shell de Playwright (un Chromium sin ventana) no puede mostrar una, así que con él el interruptor se queda desactivado. El cambio se aplica la próxima vez que se inicie el navegador. No aparece mientras se usa el navegador propio de la app de escritorio.

### Mantener las páginas fuera de esta máquina y su red

[Mantener las páginas fuera de esta máquina y su red](/settings?s=browser&find=Keep%20pages%20off%20this%20machine%20and%20its%20network) está activado al principio. Las páginas no pueden acceder a esta computadora ni a las direcciones privadas de su red (routers, impresoras, esta app), ya sea mediante una conexión directa o mediante el nombre de un sitio que luego lleve a una de esas direcciones: toda conexión pasa por un punto de control de la app. Una sesión todavía puede abrir su propio servidor de desarrollo una vez que lo permites (consulta [Permitir que una sesión abra un sitio en esta computadora o en tu red](/guide/web#let-a-session-open-a-site-on-this-computer-or-your-network)). Si lo desactivas, las páginas pueden acceder a tu red, pero Hydor en sí sigue fuera de su alcance.

### Capturas de pantalla para modelos que ven imágenes

[Capturas de pantalla para modelos que ven imágenes](/settings?s=browser&find=Screenshots%20for%20models%20that%20see%20images) está activado al principio: los agentes cuyo modelo ve imágenes pueden mirar la página con recuadros numerados dibujados encima. Los modelos que solo leen texto siempre reciben la página como texto; con esto desactivado, todos los modelos la reciben así.

### Preguntar antes de enviar en sitios con sesión iniciada

[Preguntar antes de enviar en sitios con sesión iniciada](/settings?s=browser&find=Ask%20before%20sending%20on%20signed-in%20sites) está activado al principio. Antes de que un agente envíe, publique, elimine o transfiera algo en un sitio en el que ha iniciado sesión, se te pregunta (consulta [Botones que envían, publican o eliminan](/guide/web#buttons-that-send-post-or-delete)). Si lo desactivas, los agentes pulsan esos botones sin preguntar, en los sitios donde un perfil tiene la sesión iniciada y en una página que tú les hayas pasado. Los pagos se detienen en cualquier caso.

### Sitios: solo estos, nunca estos

En [Sitios](/settings?s=browser&find=Sites), dos listas se aplican al navegador de todas las sesiones, un sitio por línea, como example.com (sus subdominios también cuentan):

- **Solo estos sitios**: cuando tiene alguno, el navegador abre páginas únicamente en esos sitios. Vacía significa cualquier sitio.
- **Nunca estos sitios**: no se carga nada de estos sitios.

**Guardar sitios** aparece junto al título del grupo en cuanto los cambias: púlsalo. Puedes pegar direcciones completas: la app conserva solo el sitio («https://www.example.com/page» se convierte en example.com). Cada sesión puede añadir los suyos en el menú de su navegador (**Sitios de esta sesión**).

### Conservar los inicios de sesión con perfiles

Un perfil es una carpeta propia del navegador que conserva los inicios de sesión entre sesiones, de modo que los agentes pueden trabajar en sitios en los que has iniciado sesión sin que tu contraseña llegue nunca a ellos. Tu propio perfil de Chrome nunca se usa. En [Perfiles](/settings?s=browser&find=Profiles):

1. Pulsa **Nuevo perfil**, ponle un nombre (como Trabajo o Compras) y pulsa **Añadir**.
2. Se abre una ventana, «Iniciar sesión en sitios · Trabajo». Escribe un sitio en el que iniciar sesión, como github.com/login, y pulsa **Abrir**.
3. Haz clic y escribe en la página como en cualquier navegador (en un teléfono, **Teclado** abre tu teclado) e inicia sesión. Abre más sitios de la misma manera.
4. Cierra la ventana cuando termines. Los inicios de sesión se quedan en el perfil.

Para usarlo, abre el navegador de una sesión, luego **Opciones del navegador** (⋯) → elige el perfil en **Perfil**. Al elegirlo, el navegador se cierra; se vuelve a abrir, con la sesión iniciada, la próxima vez que lo abran el agente o tú, y el panel muestra el nombre del perfil. Las sesiones que usan el mismo perfil comparten sus inicios de sesión.

Cada perfil de la lista tiene **Iniciar sesión en sitios** (para iniciar sesión en más), y un menú **⋯** con **Cambiar nombre** y **Eliminar**, que también elimina sus inicios de sesión y todo lo que el navegador guardó para él, y cierra los navegadores que lo usan. Si aún no hay perfiles, la lista dice que el navegador de cada sesión empieza desde cero, sin sesión iniciada en ningún sitio.

### Tu propia navegación

En la app de escritorio, [Configuración → Navegador](/settings?s=browser) también tiene un grupo **Tu propia navegación** (“La página Navegador: páginas que usas tú mismo y a las que los agentes nunca tienen acceso”), con una fila de [Navegador predeterminado](/settings?s=browser&find=Default%20browser) (“Hydor es tu navegador predeterminado” u “Otro navegador es tu navegador predeterminado”, con **Establecer como predeterminado**: consulta [Establece Hydor como tu navegador predeterminado](/guide/web#make-hydor-your-default-browser)) y tres filas que abren los paneles de la página Navegador: [Marcadores](/settings?s=browser&find=Bookmarks) (“Los tuyos, junto con los de los otros navegadores de esta computadora”), [Extensiones](/settings?s=browser&find=Extensions) (“Extensiones de Chrome, en la app de escritorio”) y [Configuración del navegador](/settings?s=browser&find=Browser%20settings) (“Página de inicio, motor de búsqueda, traducción, páginas oscuras, bloqueador de anuncios, historial y borrado de lo que ha guardado”). En otros lugares el grupo no se muestra. Consulta [Marcadores](/guide/web#bookmarks), [Extensiones de Chrome](/guide/web#chrome-extensions) y [Configuración del navegador](/guide/web#browser-settings).

## Permitir que los agentes usen tu computadora

En la app de escritorio, en Mac, en Windows y en Linux, los agentes también pueden usar la propia computadora, como una persona frente a ella: ven su pantalla y usan su ratón y su teclado, en cualquier app (Notas o Calendario en una Mac, el Bloc de notas o Excel en Windows, Archivos en Linux, una app a la que el navegador no llega). Para los sitios web se limitan al navegador, que es más rápido y más seguro. El uso de la computadora está desactivado al principio. Además, cada agente tiene su propio interruptor **Usar la computadora**, en [Lo que puede usar](/guide/agents#what-it-may-use): un agente que lo tenga desactivado no puede usar la computadora, aunque **Uso de la computadora** esté activado.

Todos los programas que ejecuta la app pueden usarlo: Claude Code, Codex, Custom, Antigravity CLI, Grok Build y otros agentes que hablan ACP, en la medida en que su programa acepte las herramientas de la app y muestre sus imágenes a su modelo. A un modelo de Custom que no ve imágenes, el modelo auxiliar le describe con palabras cada captura de pantalla, con el lugar donde está cada botón, campo y enlace, para que sepa dónde hacer clic (esto requiere un modelo auxiliar que vea imágenes: consulta [Imágenes para modelos que no ven](/guide/custom#images-for-models-that-dont-see)).

### Activar el uso de la computadora

Abre [Configuración → Capacidades → Uso de la computadora](/settings?s=computer) («Los agentes ven tu pantalla y usan el ratón y el teclado, en la app de escritorio») y activa el interruptor [**Uso de la computadora**](/settings?s=computer&find=Computer%20use) junto al título de la sección. Después, según tu sistema:

- **En una Mac**, concede a Hydor los dos permisos de macOS. Junto a [**Accesibilidad**](/settings?s=computer&find=Accessibility), el permiso de macOS para usar el ratón y el teclado, pulsa **Permitir…**. macOS pregunta si Hydor puede controlar esta computadora y se abre su Configuración del Sistema en **Privacidad y seguridad → Accesibilidad**: activa **Hydor** allí. Junto a [**Grabación de pantalla**](/settings?s=computer&find=Screen%20Recording), el permiso de macOS para ver la pantalla, pulsa **Permitir…** y activa **Hydor** en **Grabación de pantalla** (**Grabación de pantalla y audio del sistema** en macOS 15). Si macOS pide cerrar y volver a abrir Hydor, hazlo: los agentes en ejecución continúan. Un permiso concedido por macOS muestra **Permitido** y se conserva cuando la app se actualiza. Si la Configuración del Sistema muestra **Hydor** activado pero Configuración sigue diciendo **Permitir…**, ese interruptor es de una versión anterior (antes de la 0.28.1, cada actualización volvía a necesitar los permisos): pulsa **Permitir…**, que lo borra, y activa **Hydor** otra vez.
- **En Windows** no hay nada que permitir. Los programas que se ejecutan como administrador quedan fuera del alcance del agente, y también la pantalla mientras está bloqueada.
- **En Linux** funciona en un escritorio X11 (Xorg) con Python 3, que casi todos los sistemas tienen. Un escritorio con Wayland, como GNOME y KDE en la mayoría de los sistemas actuales, no deja que ninguna app vea la pantalla ni use el ratón y el teclado de las demás: la sección lo indica, y también cómo iniciar sesión en una sesión X11 en su lugar (en Ubuntu, el engranaje de la pantalla de inicio de sesión → **Ubuntu on Xorg**).

Cuando algo impide que el uso de la computadora funcione en esta computadora, la sección dice qué, en un recuadro amarillo en la parte superior (con el interruptor desactivado, una nota indica que los agentes no pueden usar esta computadora). La sección está en Configuración en todas partes, pero solo la app de escritorio puede hacerlo: en otros lugares lo indica.

### Qué hacen los agentes en tu computadora

La primera vez que un agente de una sesión quiere usar la computadora, una tarjeta en la conversación pregunta: «¿Permitir que el agente use tu Mac?» («tu PC» en Windows, «tu computadora» en Linux), con **Permitir en esta sesión** y **Ahora no**. La sesión espera tu respuesta y recibes una notificación. Una vez permitido, el agente puede:

- mirar la pantalla (la pantalla principal, reducida; las otras pantallas no se muestran);
- hacer clic, doble clic, clic derecho, arrastrar, desplazarse y mover el puntero;
- escribir texto, en cualquier idioma, y pulsar teclas y atajos como ⌘C en una Mac o Ctrl+C en Windows y Linux;
- abrir una app por su nombre, como lo muestra el menú Inicio o el menú de aplicaciones.

Mientras un agente trabaja, un resplandor recorre los bordes de tu pantalla, en todas las pantallas, y una nota en la parte inferior dice «Un agente está usando tu Mac» (tu PC, tu computadora) y «Pulsa Esc para detener». Los clics lo atraviesan y nunca toma el teclado. Es solo para ti: las capturas de pantalla del agente nunca lo muestran (se oculta en el instante en que se toma una captura y vuelve después). En Linux necesita un escritorio que componga sus ventanas, como hacen GNOME, KDE, Xfce, Cinnamon y MATE; sin uno no hay resplandor, y el icono de la bandeja sigue indicando que un agente está trabajando.

### Ver adónde apunta el agente en tu pantalla

El agente mueve el puntero de tu propio ratón, que es pequeño y fácil de perder. Por eso, mientras trabaja, un anillo grande con un halo suave, en los colores del resplandor, rodea el puntero, con una etiqueta **Agente** a su lado:

- el puntero se desliza a cada lugar en un cuarto de segundo en lugar de saltar hasta allí, y el anillo lo acompaña, para que tu vista pueda seguirlo;
- donde hace clic, se extiende una onda (una discontinua para un clic derecho, dos para un doble clic), y mientras mantiene pulsado el botón (un arrastre), el anillo se estrecha y sigue el arrastre;
- las palabras que escribe y las teclas que pulsa (Ctrl+S, Enter) aparecen un momento junto a la etiqueta, y un desplazamiento muestra su dirección con flechas.

El anillo forma parte del resplandor: los clics lo atraviesan, nunca toma el teclado, las capturas de pantalla del agente nunca lo muestran y, en Linux, necesita un escritorio que componga sus ventanas.

Cada paso aparece en la conversación como una línea con una pequeña imagen de la pantalla después de él: haz clic en la imagen para verla en grande, y en la línea para ver la respuesta completa del agente. Al abrirla, la imagen marca dónde actuó el paso: un anillo donde hizo clic (dos para un doble clic, discontinuo para un clic derecho), una línea a lo largo de un arrastre, una flecha donde se desplazó, con números cuando el paso hizo varias cosas. La app conserva las imágenes de los últimos 200 pasos de cada sesión; las de las sesiones sin actividad durante un mes se eliminan.

A los agentes se les indica que miren antes de actuar, que usen el navegador para los sitios web y que nunca escriban contraseñas, números de tarjeta ni códigos, ni paguen, compren o envíen dinero: para eso se detienen y te piden que lo hagas tú. Una sola sesión usa la computadora a la vez.

### Detener a un agente que usa tu computadora

Mientras un agente usa la computadora, se muestran el resplandor y su nota, el icono de la app lo indica (en una Mac, «Agente usando tu Mac» a su lado en la barra de menús) y su sesión muestra «El agente está usando tu Mac» (tu PC, tu computadora) encima del cuadro de mensaje. Para detenerlo de inmediato:

- pulsa **Esc**, en cualquier app (en una Mac, **⌘⇧Esc** también funciona). Esc detiene al agente solo mientras hay uno trabajando, y que el propio agente pulse Escape, por ejemplo para cerrar un diálogo, no lo detiene;
- elige **Detener** en el menú del icono de la app: en la barra de menús en una Mac, el área de notificaciones en Windows, la bandeja del sistema en Linux;
- o pulsa **Detener** encima del cuadro de mensaje de la sesión, o en Configuración → Uso de la computadora.

Detenerlo termina lo que el agente está haciendo y retira el permiso de todas las sesiones: un agente que quiera usar de nuevo la computadora vuelve a preguntar en la tarjeta («Has detenido al agente que usaba tu Mac. ¿Dejar que continúe?»). Desactivar **Uso de la computadora** hace lo mismo.

## Pregunta a un agente

- “Activa SearXNG en https://searx.example.org, ponlo primero entre los proveedores de búsqueda y pruébalo.”
- “Desactiva DuckDuckGo para la búsqueda en la web.”
- “Da a los agentes 50 resultados de búsqueda por defecto.”
- “Impide que el navegador abra facebook.com o tiktok.com.”
- “Muestra el navegador en una ventana en esta computadora y desactiva sus capturas de pantalla.”
- “Crea un perfil de navegador llamado Compras.” (Iniciar sesión en sitios dentro de él te corresponde a ti, en Configuración → Navegador.)
- “¿Cómo traigo las contraseñas que guardé en Chrome?” (expórtalas como archivo desde el **Administrador de contraseñas** de Chrome y luego usa **Importar…** en el panel **Contraseñas**; después ofrece mover el archivo a la papelera)
- “¿Pueden los agentes usar la contraseña guardada de mi cuenta de la biblioteca?” (solo si activas **Los agentes pueden usarla** para ese inicio de sesión en el panel **Contraseñas**; entonces la escriben en ese sitio por su nombre, sin verla nunca)
- “¿Cómo compruebo si mis contraseñas guardadas aparecieron en una filtración de datos?” (**Buscar filtraciones** en el panel **Contraseñas**; los agentes nunca ven tus contraseñas, así que presionarlo te corresponde a ti)
- “Deja de preguntarme antes de que los agentes pulsen Enviar o Eliminar en sitios donde han iniciado sesión.” (está en Configuración → Navegador → Preguntar antes de enviar en sitios con sesión iniciada; para volver a activarlo, hazlo del mismo modo)
- “¿El navegador de mis agentes es el propio de la app de escritorio o es un Chromium?”
- “¿Cómo le doy a un agente la página que estoy viendo en la página Navegador?” (**Preguntar sobre esta página** le da una copia; **Hacer** en Preguntar le da una pestaña propia en la página)
- “Haz que un agente rellene por mí el formulario de esta página.” (**Preguntar** en la barra y luego **Hacer**; recibe una pestaña propia, con tu sesión iniciada en ese sitio, y pregunta antes de enviar)
- “¿Cómo busco en YouTube o en Wikipedia directamente desde la barra de direcciones?” (un atajo de búsqueda: escribe `yt` o `wiki`, un espacio y tus palabras; en **Configuración del navegador** → **Atajos de búsqueda** puedes añadir los tuyos)
- “Haz que las páginas web se vean más grandes por defecto y desactiva el corrector ortográfico.” (**Configuración del navegador** → **Páginas** → **Zoom de página** y **Revisar ortografía**)
- “Haz más ancha la columna junto a la página.” (arrastra su borde izquierdo; con un doble clic recupera su ancho original)
- “¿A qué teclas responde mi navegador?” (**Menú** → **Atajos de teclado**)
- “Añade example.org/reports a mi barra de marcadores, en una carpeta llamada Trabajo.”
- “¿Cómo cambio el buscador o la página de inicio de mi navegador?” (está en **Menú** → **Configuración** en la página Navegador: te corresponde a ti cambiarlo, los agentes no pueden)
- «¿Cómo permito los anuncios en un solo sitio en mi navegador?» (el interruptor **Bloquear anuncios en este sitio** del escudo, desactivado)
- “¿Cómo borro mi historial de navegación y las cookies?” (**Configuración del navegador** → **Borrar datos de navegación**; el intervalo de tiempo cuenta para el historial, la lista de descargas que se guarda con él y los chats de IA, no para las cookies ni los archivos en caché)
- “¿Por qué la barra de direcciones me sugiere una página que visité y que no tiene ninguna de las palabras que escribí?” (con la búsqueda por significado activada, también ofrece páginas sobre lo que escribiste)
- “¿Cómo organizo mis pestañas en grupos y qué envía Agrupar mis pestañas con IA?” (clic derecho en una pestaña → **Añadir al grupo**; el botón de IA envía los títulos y las direcciones de las pestañas, sin lo que va después de un ? o #, al modelo auxiliar, solo cuando lo pulsas)
- “¿Cómo reabro una pestaña que cerré?” (**Ctrl+Shift+T**, o **Cerradas recientemente** en el historial)
- “¿Cómo resalto palabras en una página y las vuelvo a encontrar?” (selecciónalas, clic derecho, **Resaltar**; en **Menú** → **Destacados** están todas)
- "Avísame cuando se abran citas en esta página." (lo configuras tú: haz clic derecho en la página o en sus palabras → **Vigilar esta parte…**, escribe la condición, **Empezar a vigilar**; los agentes nunca ven tus vigilancias)
- "¿Cómo hago para que me avisen cuando baje este precio?" (haz clic derecho en el precio → **Vigilar esta parte…** y escribe "price under €300"; en la página de una tienda, la etiqueta de precio de la barra de direcciones lo hace con una sola pulsación)
- "¿Dónde están mis vigilancias y por qué una está esperando?" (**Menú** → **Vigilancias**; una que necesita que hayas iniciado sesión solo se comprueba mientras la app de escritorio está abierta)
- “No me muestres nunca pinterest.com en los resultados de búsqueda y pon wikipedia.org primero.” (clic derecho en un resultado → **No mostrar nunca este sitio** o **Mostrar este sitio primero**, o añádelos en **Configuración del navegador** → **Resultados de búsqueda**; las listas las cambias tú, los agentes no pueden)
- "¿Por qué la barra de direcciones decía 2 notas · Proyecto X?" (la página se parece a dos notas de ese proyecto; pulsa el chip para ver cuáles, con **Abrir** y **No es útil**; es [Ya lo habías visto antes](/guide/web#youve-seen-this-before))
- "Activa el chip que me avisa cuando una página coincide con mis notas." (**Configuración del navegador** → **Páginas** → **Mostrar “Ya lo habías visto antes”**; al principio está desactivado y te toca a ti activarlo, los agentes no pueden)
- "Deja de mostrar coincidencias de mis notas en mail.example.com." (**Mostrar coincidencias de mis cosas en este sitio** en el candado, o **No en este sitio** en la columna; **Configuración del navegador** lista esos sitios)
- “¿Por qué la barra de direcciones dice 3 hidden?” (una página de resultados oculta 3 resultados de sitios que elegiste no mostrar nunca; pulsa el indicador para verlos atenuados)
- “¿Puedo ocultar las respuestas de IA de Google?” (**Configuración del navegador** → **Resultados de búsqueda** → **Ocultar resúmenes de IA**; las búsquedas desde la barra de direcciones usan entonces el filtro Web de Google)
- “¿Los agentes ven los sitios que oculto?” (no: con **Dejar fuera los sitios bloqueados de las búsquedas web de los agentes** activado, los resultados de esos sitios se descartan y a un agente solo se le dice cuántos; no puede leer la lista)
- “Importa mi lista de uBlacklist.” (**Configuración del navegador** → **Resultados de búsqueda** → **Importar**, un sitio en cada línea o un patrón de coincidencia como `*://*.example.com/*`)
- «¿Mi navegador bloquea los anuncios de YouTube?» (sí, con **Bloquear anuncios y rastreadores** activado: las correcciones de página de uBlock Origin eliminan los anuncios en vídeo de YouTube y se actualizan cada 8 horas aproximadamente)
- «¿De dónde vienen las listas del bloqueador de anuncios y cada cuánto se actualizan?» (de sus autores, y cada una se descarga de nuevo cuando caduca: las correcciones rápidas de uBlock Origin cada 8 horas aproximadamente, las demás cada pocos días; **Actualizar ahora** en **Configuración del navegador** → **Anuncios** las descarga al instante)
- «¿Por qué un sitio dice que uso un bloqueador de anuncios y qué puedo hacer?» (algunos sitios lo detectan; permite sus anuncios con el interruptor **Bloquear anuncios en este sitio** del escudo, desactivado, y la página se recarga)
- “Haz de Hydor mi navegador predeterminado.” (lo decide el sistema: una Mac te lo pregunta en un cuadro de diálogo, Windows abre su página de Apps predeterminadas y en Linux se configura con xdg-settings; la decisión final es tuya, en Configuración → Navegador → Tu propia navegación → Navegador predeterminado)
- “¿Es Hydor mi navegador predeterminado?” (la misma fila lo indica)
- “¿Por qué un enlace de mi correo se abrió en Hydor?” (Hydor es el navegador predeterminado: los enlaces se abren en una pestaña nueva de la página Navegador, y nunca en una pestaña privada)
- “¿Cómo hago para que dejen de preguntarme si quiero hacer de Hydor mi navegador predeterminado?” (**No volver a preguntar** en la barra; de todos modos pregunta tres veces como máximo)
- «¿Cómo veo cuántos anuncios ha bloqueado mi navegador?» (el número del escudo es el de esta página; haz clic en él para ver lo bloqueado en el sitio en total, o en **Estadísticas** para abrir el panel **Bloqueador de anuncios** con los últimos 30 días)
- “¿Qué le pregunté a ChatGPT sobre mi masa madre el mes pasado?” (busca en los chats de IA que conservas; **Guardar mis chats** tenía que estar activado para ese sitio, o los chats tenían que haberse traído)
- “Conserva mis chats de Claude en esta computadora.” (lo activas tú: en el candado en claude.ai, o en **Configuración del navegador** → **Sitios de IA**)
- “¿Cómo inserto mis notas en un mensaje en Gemini?” (activa **Añadir lo que Hydor sabe** para el sitio, pulsa su botón junto a la dirección, marca líneas y pulsa **Insertar en el cuadro**; lo envías tú)
- “¿Qué conserva una pestaña privada y qué olvida?” (los inicios de sesión, las cookies y los datos de sitios se guardan aparte y se olvidan cuando se cierra la última pestaña privada; sus páginas no aparecen en el historial; las descargas, los marcadores y lo que guardas sí se conservan)
- “Traduce esta página al inglés y traduce siempre las páginas en japonés.” (el botón de traducir de la barra de direcciones; **Traducir siempre** está en **Configuración del navegador** → **Traducción**; las palabras de la página se envían al modelo auxiliar)
- “¿Cómo leo un artículo sin distracciones y con una letra más grande?” (el botón del libro en la barra de direcciones y luego **Aa**)
- “Haz que este artículo sea más fácil de leer, con palabras más sencillas.” (clic derecho en la página → **Palabras más sencillas**, o **Aa** en la vista de lectura; **Lectura fácil**, **Regla de lectura** y **Explicar palabras difíciles** también están ahí; **Mostrar original** devuelve las palabras)
- “Guarda este artículo con su PDF en mi proyecto Tesis y muéstrame qué lo cita.” (la etiqueta **Artículo** en la barra de direcciones: **Guardar en un proyecto**, **Citado por**)
- “Comprueba las afirmaciones de este artículo.” (clic derecho en la página → **Comprobar afirmaciones**; te toca pulsarlo a ti, porque envía el texto del artículo al modelo auxiliar y las palabras de cada afirmación a tu proveedor de búsqueda)
- “¿Por qué una afirmación dice Evidencia insuficiente?” (una afirmación está Respaldada solo con citas palabra por palabra de dos sitios distintos; un solo sitio, copias del artículo o ninguna cita la dejan en Evidencia insuficiente)
- “Deja de ofrecer el modo Artículo en este sitio.” (clic derecho en la etiqueta **Artículo** → **Nunca en este sitio**; **Configuración del navegador** → **Páginas** quita un sitio de esa lista)
- “Suspende las pestañas que no haya mirado en una hora, pero nunca mi correo.” (**Configuración del navegador** → **Páginas** → **Suspender pestañas sin usar** y **Suspender después de**; el candado del sitio de correo → **No suspender nunca este sitio**)
- “¿Cómo muestro dos pestañas lado a lado?” (haz clic derecho en una pestaña → **Abrir en vista dividida**, o arrástrala hasta el borde de la página)
- “¿Cómo hago una sola pregunta sobre todas las pestañas que tengo abiertas sobre bicicletas eléctricas?” (Ctrl+clic en sus filas, o usa el menú del grupo: **Preguntar sobre estas pestañas** o **Preguntar sobre este grupo**; las copias van a un agente solo cuando preguntas)
- “¿Cómo copio las palabras de una imagen en una página web?” (clic derecho en ella → **Copiar texto de la imagen**; se lee en esta computadora)
- “¿Puedes quitar el fondo de una imagen que veo en un sitio?” (clic derecho en ella → **Quitar fondo**, algo que haces tú en tu navegador; un agente puede hacerlo con un archivo de su sesión)
- "¿Cómo veo si este producto está más barato en otros sitios y qué dicen de él sus propietarios?" (clic derecho en la página del producto → **Comprobar este producto**, que pulsas tú en tu navegador; los agentes no pueden ejecutarlo, y envía el nombre y los números del producto a tu proveedor de búsqueda y pasajes al modelo auxiliar)
- “Crea tarjetas y un quiz a partir de este artículo para que lo recuerde.” (clic derecho en la página → **Hazme un quiz de esta página**, para que lo pulses tú en tu navegador; los agentes no pueden ejecutarlo, y envía el texto del artículo al modelo auxiliar)
- “Crea tarjetas de estudio a partir de mis destacados de esta página.” (**Crear tarjetas** en la columna **Destacados**; las palabras y notas de los destacados van al modelo auxiliar)
- “¿Dónde repaso mis tarjetas y cada cuánto volverán?” ([Estudio](/study): **Repasar**; FSRS devuelve cada tarjeta cuando estás a punto de olvidarla)
- “Recuérdame cuando tenga tarjetas por repasar.” (**Configuración → Notificaciones → Estudio → Tarjetas por repasar**, y luego la hora; una nota al día como máximo, y solo con 5 tarjetas o más esperando)
- “Muestra las páginas web en oscuro, salvo un sitio.” (**Menú** → **Páginas oscuras** y luego, en el candado de ese sitio, **Páginas oscuras en este sitio**)
- “¿Puedes rellenar esta solicitud de empleo con mi currículum?” (haz clic derecho en el formulario → **Rellenar este formulario**; responde a partir de tu perfil, notas y documentos, nunca envía nada y te deja a ti el consentimiento, los números de identidad, el salario y cosas por el estilo)
- “¿Qué envía Rellenar este formulario, y a qué modelo?” (**Qué se envía**, en su columna, lo muestra exactamente)
- “Deja de ofrecer Rellenar este formulario en este sitio.” (**No en este sitio** en su columna, o el candado → **Ofrecer Rellenar este formulario en este sitio**)
- “¿Cómo descargo a la vez todos los PDF enlazados en esta página?” (haz clic derecho en la página → **Descargar todo…**, deja activado solo **PDF** y luego **Descargar**)
- “¿Cómo obtengo solo las fotos grandes de una página de galería?” (**Descargar todo**, luego **Mínimo** en **Ancho de imagen** y **Alto de imagen**; **Incluir tamaños desconocidos** conserva las que no se han medido)
- “¿Cómo guardo una página web completa como imagen o como PDF?” (**Menú** → **Captura de pantalla o PDF** → **Captura de pantalla de toda la página** o **Guardar como PDF…**; ambas van a Descargas)
- “¿Cómo ordeno mis marcadores en carpetas con IA y qué envía?” (**Organizar con IA** en el panel de Marcadores; los títulos y las direcciones de tus marcadores, sin lo que va después de un ? o #, y los nombres de tus carpetas se envían al modelo auxiliar, solo cuando pulsas **Organizar**; **Deshacer** los deja como estaban)
- “¿Cómo encuentro un marcador?” (**Buscar en tus marcadores**, en la parte superior del panel de Marcadores)
- “¿Cómo le muestro a un agente exactamente qué parte de una página cambiar?” (**Marcar** en la página: elige partes, dibuja, escribe una nota junto a cada una y pulsa **Enviar**; el agente recibe una imagen con tus marcas y, de cada parte elegida, su selector, sus palabras y su HTML)
- “¿De dónde sacó el agente el archivo y la línea de la parte que marqué?” (de los mapas de código del servidor de desarrollo de la app web, solo para archivos de la carpeta de la app; **Marcar una página** dice cuándo puede)
- “Ocúltame los videos recomendados en este sitio de videos.” (te toca hacerlo a ti en tu propio navegador: candado → **Cambiar este sitio…**, escríbelo, **Hacer el cambio** y luego **Conservar**; los agentes no pueden cambiar tus pestañas)
- “¿Cómo me deshago de un recuadro de una página sin un modelo?” (candado → **Cambiar este sitio…** → **Elegir qué ocultar**, haz clic en él, **Conservar**)
- “Un sitio que cambié vuelve a verse como antes.” (puede que haya cambiado sus páginas: su candado marca el ajuste como **Dejó de coincidir**; **Escribirlo de nuevo** y luego **Conservar**)
- “¿Cómo guardo una página para leerla más tarde y dónde encuentro la lista?” (**Menú** → **Leer más tarde** → **Añadir esta página**, o clic derecho → **Leer esta página más tarde**; la lista está en ese panel y bajo las pestañas)
- “Guarda esta página en mi proyecto Tesis.” (**Guardar**, con **Tesis** elegido en el **▾** que está al lado; la copia queda en los **Archivos** del proyecto)
- “Trae mis marcadores de Chrome y Firefox a la página Navegador.” (o: “¿Por qué no puedo importar mis marcadores de Safari?”)
- “Encuentra la página donde leí sobre la cantera de granito de Lindos.” (con [Recordar lo que dicen las páginas](/guide/web#remember-what-pages-say) activado, buscan en las palabras de las páginas que leíste con `reading_search`)
- “Activa recordar lo que dicen las páginas, pero nunca para example.com.” (te dicen dónde: **Configuración** → **Páginas**; el ajuste lo activas tú)
- “Trae mi historial de Chrome a la página Navegador.” (o: “¿Por qué no puedo importar mi historial de Safari?”)
- “¿Qué extensiones de Chrome hay en mi navegador y cuáles de ellas funcionan también en los navegadores de los agentes?”
- “Añade a mi navegador la extensión de https://chromewebstore.google.com/detail/…” (la app te pregunta antes, cada vez)
- “Deja en la barra de herramientas solo mi administrador de contraseñas y las demás extensiones en el menú Extensiones.” (la chincheta junto a cada extensión, en el menú del botón **Extensiones**)
- “Rellena por mí el formulario de la tarjeta de la biblioteca en riverside.example.org; yo miraré.” (su puntero muestra en la vista en vivo dónde hace clic y dónde escribe)
- “Abre Notas en mi Mac y empieza una nota con la lista de la compra de hoy.”
- “Abre el Bloc de notas y escribe la lista de la compra de hoy.” (en Windows; el resplandor alrededor de la pantalla se ve mientras trabaja, su anillo muestra adónde apunta y Esc lo detiene)
