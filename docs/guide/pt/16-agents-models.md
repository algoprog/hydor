# Agentes, contas e modelos

O Hydor executa vários agentes de IA: Claude Code, Codex, Custom (o agente do próprio app, para qualquer modelo) e outros agentes que falam ACP, como Gemini CLI, OpenCode, Qwen Code, Goose, Grok Build ou Antigravity CLI (o agente do Google para o seu plano Google AI). Este tópico explica como eles se diferenciam, como os programas deles são instalados e se mantêm atualizados, como entrar neles (inclusive com mais de uma conta) e de onde vêm os modelos do Custom: OpenRouter, Ollama, modelos do Hugging Face executados neste computador ou qualquer endpoint compatível com OpenAI.

![Escolha do agente na página inicial: Claude Code, Codex ou Custom](images/agents-models.webp)

## Qual agente devo usar?

Um agente é o programa que faz o trabalho em uma sessão: ele lê sua mensagem, usa ferramentas (arquivos, comandos, a web) e responde. O modelo é a IA por trás dele. Todos os agentes daqui recebem a mesma ajuda do app (busca na web, o Navegador, a Memória, as Habilidades, suas conexões), mas diferem na origem dos modelos.

- **Claude Code** (Anthropic). Funciona com o seu plano Claude ou cobra de uma conta de API da Anthropic. Os modelos dele são da Anthropic (Opus, Sonnet, Haiku). Tem limites de uso próprios, que a [página Uso](/usage) mostra.
- **Codex** (OpenAI). Funciona com o seu plano ChatGPT. Os modelos dele são da OpenAI. Também tem limites de uso, mostrados na página Uso. O Codex vem com o app.
- **Custom**, o agente do próprio app. Ele executa os modelos dos seus planos Claude, ChatGPT e Grok (pelos logins do Claude Code, do Codex e do Grok Build) e qualquer modelo que você adicionar em [Configurações → Agentes → Modelos](/settings?s=models): modelos pelo OpenRouter, modelos neste computador (com Ollama ou vLLM) ou qualquer endpoint compatível com OpenAI. Use-o para modelos abertos, modelos mais baratos ou modelos que nunca saem do seu computador. Veja [Custom, o agente do próprio app](/guide/custom).
- **Agentes que falam ACP**: Gemini CLI, OpenCode, Qwen Code, Goose, Kimi CLI, Auggie, Grok Build (o agente de programação da xAI, com os modelos Grok), Antigravity CLI (o agente de programação do Google, com o seu plano Google AI) e outros, ou um comando seu. ACP (Agent Client Protocol) é uma forma comum de um app conversar com um programa de agente. Cada um entra uma vez e usa os próprios modelos: a maioria no próprio programa, Grok Build e Antigravity CLI em [Configurações → Agentes → Contas](/settings?s=accounts), onde aparecem listados desde o início: **Entrar** configura os dois. Desde 18 de junho de 2026, o Gemini CLI não atende mais os planos Google AI Pro e Ultra (nem o Gemini Code Assist para indivíduos): para esses planos, o agente de terminal do Google é o Antigravity CLI (veja [Antigravity CLI](#antigravity-cli)). O Gemini CLI continua valendo para uma chave de API do Gemini ou uma licença Gemini Code Assist Standard ou Enterprise.

O que cada um pode fazer no app:

- Objetivos (o app mantém o agente trabalhando, rodada após rodada, até que as verificações combinadas com você se cumpram; veja [Objetivos](/guide/goals)): todos os agentes, Claude Code, Codex, Custom e os outros agentes ACP. Um `/goal` digitado em um chat do Claude Code ou do Codex é o objetivo próprio, mais simples, desse programa. Forks (uma cópia da sessão a partir de uma resposta anterior): Claude Code, Codex e Custom. Os outros agentes ACP não.
- **Continuar em…** (passar a conversa para outro agente): de qualquer agente para qualquer outro (Claude Code, Codex, Custom, Antigravity CLI, Grok Build ou outro agente adicionado), direto no seletor **Modelo** da sessão ou no menu dela (⋯).
- Esforço (quanto o modelo pensa): Claude Code, Codex, Grok Build e Antigravity CLI, e qualquer outro agente ACP cujos modelos ofereçam isso.
- Mais de uma conta e troca de conta ao atingir um limite: Claude Code, Codex e Grok Build. Limites de uso do plano mostrados na página Uso: esses três e o Antigravity CLI, cujos limites são lidos quando você olha (ele tem um só login e funciona apenas em sessões que você mesmo começa e como subagente: veja [Antigravity CLI](#antigravity-cli)).
- Níveis, **Automático** e um agente principal que lidera subagentes em níveis mais baratos: Claude Code, Codex, Custom, Grok Build e Antigravity CLI (veja [Níveis: um modelo para cada tipo de trabalho](#tiers-a-model-for-each-kind-of-job)). Uma sessão de outro agente ACP mantém o próprio modelo.
- Redefinição de limites e crédito de API ao atingir um limite: somente Claude Code e Codex.

## Escolher o agente e o modelo de uma nova sessão

Na página inicial (`/`), a linha abaixo da caixa de mensagem diz quem faz o trabalho.

1. Clique em **Executa em**. A lista mostra **Claude Code** (“Anthropic · plano Claude ou chave de API”), **Codex** (“OpenAI · plano ChatGPT ou chave de API”), **Custom** (“Qualquer modelo: OpenRouter, Ollama, vLLM”) e todos os agentes que você adicionou em Configurações → Mais agentes (“Agente ACP · ” e o comando dele; o Grok Build diz “xAI · plano Grok ou chave de API” e o Antigravity CLI “Google · plano Google AI (Gemini)”). Na parte de baixo, **Vincular uma assinatura** abre Configurações → Contas, **Modelos do Custom** abre Configurações → Modelos, e **Adicionar ou gerenciar agentes** abre Configurações → Mais agentes.
2. Clique em **Modelo** e escolha um. **Automático**, no topo e já selecionado no início, deixa os níveis escolherem: Melhor e, se o problema se mostrar difícil demais, Máximo (veja [Níveis: um modelo para cada tipo de trabalho](#tiers-a-model-for-each-kind-of-job)). Abaixo dele, a lista mostra apenas os modelos do próprio agente. O padrão do agente aparece marcado como “padrão”. Versões mais antigas de um modelo ficam atrás de uma linha como “2 modelos mais antigos”; clique nela para vê-las. Quando há mais de oito modelos, uma caixa **Buscar modelos** aparece no topo: digite algumas letras e pressione Enter para escolher a primeira correspondência. Quando o agente não iniciou como o app pediu para obter os modelos, o menu avisa, com as palavras do próprio agente sobre o motivo, e **Tentar de novo** pergunta outra vez.
3. Em **Opções** você encontra **Esforço** (para agentes e modelos que o oferecem: Padrão, Baixo, Médio, Alto e assim por diante; para o Grok Build, veja [Esforço no Grok Build](#effort-for-grok-build)) e **Permissões** (o que o agente pode fazer sem perguntar a você). Shift+Tab na caixa de mensagem também alterna as permissões.

A página inicial lembra o que você escolheu para cada lugar em que trabalha (cada projeto, cada pasta e **Nova pasta de tarefa**), em todos os dispositivos: o modelo, o esforço e as permissões de cada programa voltam ali como você os deixou (veja [O que a página inicial lembra](/guide/sessions#what-the-start-page-remembers)).

Um agente ACP diferente do Custom mostra as opções **Modelo** e **Permissões** só depois da primeira sessão: elas listam o que o agente ofereceu na última vez em que foi executado. O Grok Build e o Antigravity CLI são as exceções: os modelos deles (com os esforços que cada um aceita) e os modos de permissão aparecem assim que eles são configurados, porque o app pede os modelos aos programas deles e conhece os modos.

Com **Opções** → **Confidencial** ativado, **Executa em** fica em **Custom** e **Modelo** lista apenas os modelos deste computador ou da sua rede privada, com o melhor deles escolhido primeiro: veja [Manter uma sessão confidencial](/guide/sessions#keep-a-session-confidential).

No celular, cada um desses menus abre como uma folha a partir da parte de baixo da tela.

## Trocar de modelo no meio de uma sessão

Em uma sessão, o modelo, o esforço e as permissões ficam abaixo da caixa de mensagem. Eles formam um único botão com texto como “Opus 5.5 · Alto · Planejar”: clique nele para ver **Modelo**, **Esforço** e **Permissões**.

Escolha outro modelo e a sessão continua com ele:

- O Claude Code troca na hora.
- O Codex usa o novo modelo a partir do próximo turno.
- O Custom usa o novo modelo a partir do próximo passo, até no meio de um turno.
- Outro agente ACP troca se oferecer uma escolha de modelos.

O **Esforço** da sessão funciona do mesmo jeito. Escolha um e o agente em execução o usa a partir do próximo turno. Se o modelo para o qual você trocou não aceitar o esforço que você tinha, o seletor mostra o padrão desse modelo, e o modelo executa com ele.

O menu de modelos abre nos modelos do próprio agente da sessão, os de todas as contas dele com login juntas, já que um plano pode ter um modelo que outro não tem; em uma sessão confidencial, lista apenas os deste computador ou da sua rede privada. Em qualquer outra sessão (exceto uma apenas de navegador), as abas no topo do menu **Modelo** — e a caixa **Buscar modelos** — deixam você escolher um modelo de outro programa também (**Claude Code**, **Codex**, **Custom**, **Antigravity CLI**, **Grok Build** ou qualquer outro agente adicionado), assim como no menu da sessão (⋯) → **Continuar em**. Escolher um modelo de outro programa prepara a passagem: sua próxima mensagem continua a conversa com esse programa na mesma sessão; Claude Code e Codex só aparecem quando você entrou neles. Uma sessão parada é retomada com o último modelo que usou, a menos que você escolha outro antes de enviar.

## Esforço no Grok Build

Os modelos do Grok aceitam um esforço de raciocínio, a mesma escolha que o Claude Code e o Codex oferecem:

- Grok 4.6 (e modelos mais novos que oferecem o mesmo): **xhigh**, **alto**, **médio** ou **baixo**. **Alto** é o padrão.
- Grok 4.5: **alto**, **médio** ou **baixo**.

Na página inicial, escolha **Grok Build** em **Executa em** e depois **Opções** → **Esforço**: a lista mostra os esforços do modelo escolhido, com **Padrão**. Eles aparecem assim que o Grok Build é adicionado, mesmo antes da primeira sessão. Uma sessão do Grok Build em execução muda o esforço no próprio seletor de **Esforço** (o botão abaixo da caixa de mensagem), e uma execução de [app](/guide/apps) também aceita um. Quando você troca uma sessão para um modelo que não aceita o esforço que você tinha (xhigh no Grok 4.5), o seletor mostra o padrão desse modelo, e é com ele que o modelo executa.

Isso não vale só para o Grok: qualquer outro agente que fale ACP e cujos modelos ofereçam esforços recebe a mesma escolha de **Esforço**.

## Níveis: um modelo para cada tipo de trabalho

Os agentes escolhem modelos por nível, e não por nome: **Rápido** para tarefas pequenas e muito claras cujo resultado pode ser verificado, **Padrão** para tarefas claras de tamanho médio, **Melhor** para o agente principal da sessão, que planeja, lidera os subagentes e confere o trabalho deles, e **Máximo** para os problemas mais difíceis. A maior parte de um trabalho é feita de partes claras que um modelo mais barato resolve bem, então uma sessão custa menos assim sem que o resultado piore: o modelo mais forte da sala ainda planeja o trabalho e o confere.

Na página inicial, **Modelo** abre em **Automático**: a sessão começa em Melhor (o mesmo **Automático** inicia as sessões de uma [tarefa agendada](/guide/tasks#model-effort-permissions-and-other-options), e um [app](/guide/apps) pode pensar com um nível em vez de um modelo por nome). O agente principal passa as partes claras a subagentes em Padrão e Rápido e pode subir para Máximo quando um problema se mostra mais difícil do que o Melhor consegue resolver (uma correção que falhou duas vezes, uma causa que ele não encontra, uma prova); uma linha na conversa avisa, com o motivo. Um pedido não vai para o Máximo só pela forma como foi escrito: o Melhor resolve a maior parte do que parece difícil, por menos. Escolha um modelo por nome e a sessão pensa com ele; os subagentes dela continuam recebendo níveis. Um agente seu pode pensar com um único nível (veja [Com o que um agente pensa: níveis](/guide/agents#what-an-agent-thinks-with-tiers)).

[Configurações → Agentes → Modelos → Níveis](/settings?s=models&find=Tiers) diz o que cada nível significa para cada programa: uma linha para cada nível, com um seletor ao lado do título do grupo para escolher o programa (**Claude Code**, **Codex** ou **Custom**, e **Grok Build** e **Antigravity CLI** quando estiverem entre os seus agentes; com mais de três, o seletor fica com a primeira linha do grupo só para ele) e, em cada linha, um modelo e, para todos os programas menos o Custom, um esforço. O (i) de um nível diz mais sobre ele. No início, para o Claude Code, Rápido é Haiku, Padrão é Sonnet, Melhor é Opus e Máximo é o Fable mais novo; para o Codex, Rápido é Luna, Padrão é Terra, Melhor é Sol e Máximo é Astra (em um plano sem um deles, o mais próximo que ele oferece, com mais esforço para o nível mais alto quando dois compartilham um modelo); para o Grok Build, os quatro níveis são o Grok mais novo, com esforço low, medium, high e xhigh até onde ele aceitar (um modelo mini, quando o plano tem um, é Rápido; um chamado Fast nunca é escolhido, porque é o mesmo modelo pelo dobro do preço); para o Antigravity CLI, Rápido é o Gemini 4 Hydrogen com low, Padrão é o Gemini 4 Neon com medium, Melhor é o Gemini 4 Neon com high e Máximo é o Gemini 4 Carbon com high (em um plano sem um deles, o mais próximo que ele oferece, com mais esforço para o nível mais alto quando dois compartilham um modelo, e só com o Hydrogen, os quatro com mais esforço cada um); os níveis do Custom se preenchem sozinhos: um nível que você deixa quieto recebe o modelo mais novo do seu tipo entre os modelos que o Custom tem. Do seu plano Claude, isso é Haiku para Rápido, Sonnet para Padrão, Opus para Melhor e o Fable mais novo para Máximo; senão, do seu plano ChatGPT, Luna, Terra, Sol e Astra; senão, dos modelos do seu plano Grok (o Grok mais novo e, para Rápido, um mini quando houver); senão, dos modelos que você adicionou que não estão neste computador (OpenRouter, um endpoint) cujos nomes indiquem uma dessas famílias. Um modelo neste computador nunca é escolhido por você, porque o nome dele não diz quão forte ele é, e um modelo pequeno (Haiku, Luna) nunca vira Melhor: com apenas modelos pequenos ou locais, os níveis ficam vazios até você escolher, e uma sessão do Custom então mantém o modelo que escolheu. Quando o Melhor passa a ter um modelo, a página inicial oferece **Automático** para o Custom, e as sessões dele lideram subagentes (subagentes do Hydor, como em toda sessão). Na aba **Custom** você pode indicar qualquer modelo dele para um nível (veja [De onde vêm os modelos do Custom](#where-customs-models-come-from)). Um Claude Code ou Codex em que você não entrou fica esmaecido no seletor, com uma linha que diz que ele está **Não configurado** e um botão **Configurar**; a seção abre no primeiro programa que você pode usar. Os níveis salvos para ele permanecem como estão, para quando você entrar. Um nível que você deixa quieto acompanha o modelo mais novo do seu tipo no programa dele. **Voltar aos padrões**, no menu **⋯** ao lado do título, restaura tudo, inclusive as escolhas do Custom.

Dois seletores no grupo **Níveis nas sessões**, abaixo dos níveis, dizem como as sessões os usam:

- **Liderar com subagentes** (ativado no início): o agente principal de uma sessão é orientado a planejar, passar as partes claras a subagentes em níveis mais baratos e conferir o trabalho deles, e um subagente pedido sem nível recebe Padrão. Desativado, os agentes trabalham sozinhos, a menos que escolham de outro jeito, e a página inicial e o formulário de tarefa não têm Automático.
- **Máximo para problemas difíceis** (ativado no início): um agente principal em Automático pode subir para Máximo quando um problema se mostra difícil demais para o Melhor. Desativado, as sessões em Automático ficam em Melhor.

## Os programas de agentes se instalam e se atualizam sozinhos

Claude Code, Codex, Gemini CLI, Grok Build e os outros são programas neste computador. Você não precisa instalá-los à mão. O Antigravity CLI vem do instalador do próprio Google, que o login executa (veja [Antigravity CLI](#antigravity-cli)). Ele se atualiza sozinho.

Abra [Configurações → Agentes → Contas](/settings?s=accounts&find=Agent%20programs) e veja o grupo **Programas de agentes**. Ele lista Claude Code, Codex, Gemini CLI, OpenCode, Qwen Code, Auggie, Grok Build e os agentes que precisam de um adaptador ACP, cada um com a versão que as sessões executam e de onde ela vem:

- **instalação própria**: você mesmo o instalou (no caso do Grok Build, também com o instalador da própria xAI, que o coloca em `~/.grok/bin`).
- **instalado pelo app**: o app o instalou na própria pasta.
- **vem com o app**: o Codex acompanha o app.
- **Não está aqui: instala sozinho no primeiro uso**: ausente. Clique em **Instalar** para obtê-lo agora.

Uma linha também diz “… saiu” quando há uma versão mais nova. A linha do Codex acrescenta “o seu no terminal: …” quando você também tem um Codex próprio: as sessões executam o do app, e um terminal executa o seu.

Um programa ausente também se instala sozinho na primeira vez em que é necessário: o Claude Code quando você entra nele ou começa uma sessão do Claude Code, um agente ACP quando você o adiciona em Configurações → Agentes → Mais agentes ou começa uma sessão com ele, e o Grok Build quando você pressiona **Entrar** para ele. O app os instala com npm na própria pasta, então você não precisa de direitos de administrador.

Goose, Kimi CLI e alguns outros agentes não estão nessa lista: instale-os você mesmo (Configurações → Agentes → Mais agentes mostra onde obtê-los). O Antigravity CLI também não está: **Entrar** em Contas o instala. Um agente que precisa de um adaptador ACP se instala em duas partes, o adaptador e o próprio agente; a lista mostra uma linha para os dois.

## Manter os programas de agentes atualizados

Com [**Atualizar automaticamente**](/settings?s=accounts&find=Update%20automatically) ativado, a última linha de **Programas de agentes** (ele vem ativado, a menos que você o desative), o app atualiza cada programa de agentes para a versão mais recente uma vez por dia. A primeira execução acontece cerca de dez minutos depois que o app inicia.

- As cópias que o app instalou são atualizadas com npm, na pasta do próprio app. O Codex passa a usar uma cópia mais nova do que a que veio com o app.
- As instalações feitas por você são atualizadas pelo atualizador delas: `claude update` para o Claude Code, `codex update` para o Codex (o que o seu terminal executa), `opencode upgrade` para o OpenCode, `grok update` para o Grok Build.
- Gemini CLI, Qwen Code, Auggie, Grok Build ou um agente com adaptador ACP que você instalou com `npm install -g` são atualizados com npm, quando o seu usuário pode gravar nessa pasta. O que foi instalado de outra forma fica para você atualizar do jeito que o instalou.
- O Claude Code segue o próprio canal de versões: o estável quando as configurações dele dizem `"autoUpdatesChannel": "stable"`, senão o mais recente.
- Se você desativou as atualizações do próprio Claude Code com `DISABLE_AUTOUPDATER=1` (a imagem do Docker faz isso), o app também não atualiza o seu Claude Code por conta própria. **Atualizar agora** continua atualizando.

O app só mantém uma versão nova depois que ela funciona do jeito que as sessões a usam. O Claude Code precisa responder quando uma sessão começa e listar os modelos dele, o Codex precisa iniciar o servidor do app e listar os modelos dele, e os demais precisam iniciar e informar a versão. Nada disso exige login nem usa o seu plano. Cada um tem um minuto para responder, e só conta o tempo em que o computador está ativo, então um Mac que entra em repouso no meio da verificação não gasta o minuto. Um programa que demora a responder na primeira vez (o Mac examina um programa novo antes de executá-lo pela primeira vez) é iniciado de novo com mais dois minutos, e só falha se também não responder nesse prazo. Uma versão que falha é desfeita:

- Uma cópia que o app instalou, ou uma das suas que ele atualizou com npm, volta para a versão anterior.
- Para o seu próprio Claude Code, as sessões continuam executando a versão anterior, que o instalador do Claude Code mantém ao lado da nova. O comando `claude` em um terminal continua na nova. A linha mostra “… did not work here”.
- Uma versão que falhou não é tentada de novo automaticamente, mas a seguinte é, e **Atualizar agora** a tenta de novo.

Abaixo dessa linha, aparece quando o app verificou pela última vez, como “Up to date · checked 2h ago”, com **Verificar agora** para verificar de novo. Quando há versões mais novas, ele avisa, com **Atualizar agora** para instalar todas de uma vez (não há um botão por programa); enquanto trabalha, mostra qual programa está atualizando. As linhas abaixo dizem o que a última atualização mudou, como “Claude Code 2.1.308 → 2.1.316”, ou por que uma versão não pôde ser instalada.

As sessões em andamento continuam com a versão com que começaram; as novas sessões usam a nova. Com **Atualizar automaticamente** desativado, o app ainda verifica uma vez por dia e mostra o que foi lançado, mas não instala nada até você clicar em **Atualizar agora**.

## Entrar no Claude Code, no Codex e no Grok Build

O Claude Code e o Codex precisam de login para funcionar, e o Grok Build e o Antigravity CLI também: eles aparecem listados aqui desde o início, então não é preciso adicioná-los antes em Mais agentes (veja [Adicionar o Gemini CLI, o OpenCode e outros agentes ACP](#add-gemini-cli-opencode-and-other-acp-agents)). Abra [Configurações → Agentes → Contas](/settings?s=accounts) (no celular, as Configurações são uma lista de seções: toque em **Contas** em Agentes; o título no topo leva você de volta). O grupo **Contas** (o (i) dele diz que cada linha é o login de um agente, que as sessões dele usam, que entrar em um o inclui nos agentes com os quais você pode começar uma sessão, e que você pode adicionar outra assinatura, uma de trabalho e uma pessoal, por exemplo: cada sessão começa em uma que ainda tenha uso disponível, ou na que você escolher) lista Claude Code, Codex, Grok Build e Antigravity CLI nessa ordem, cada um com todas as suas contas: a própria (aquela em que o programa em um terminal está com login) e as que você adicionou. Todas são iguais; as que têm login aparecem primeiro. Cada uma mostra o e-mail, o plano e o método de login, ou, em vermelho, “Sem login” ou o que deu errado; um Grok Build ou Antigravity CLI que ainda não foi vinculado diz “xAI · plano Grok ou chave de API” ou “Google · plano Google AI (Gemini)”, com um botão **Entrar**. A conta própria de um programa que está sem login enquanto outra conta dele tem login diz discretamente “Sem entrar e sem necessidade: as sessões usam suas outras contas”.

Para entrar:

1. Clique em **Entrar** ao lado do agente.
2. Escolha como:
   - Claude Code: **Assinatura do Claude** (o seu plano do Claude) ou **Console (cobrança por API)** (uma conta de API da Anthropic).
   - Codex: **Código do dispositivo** ou **Redirecionamento do navegador**.
   - Grok Build: não há o que escolher, ele sempre entra com um código.
3. Clique em **Obter link de login**.
4. Siga os passos que a caixa de diálogo mostra:
   - Claude Code: abra o link (**Abrir página de login**), aprove o acesso no navegador, depois cole o código que a página mostra em **Cole o código da página** e clique em **Concluir login**.
   - Codex, Código do dispositivo: abra o link em qualquer dispositivo, entre no ChatGPT e digite o código de uso único mostrado na caixa de diálogo. A caixa de diálogo percebe sozinha quando você termina.
   - Codex, Redirecionamento do navegador: depois que você entra, o navegador tenta abrir uma página “localhost” e falha. Copie o endereço dessa página, cole em **Cole o endereço localhost do seu navegador** e clique em **Concluir login**.
   - Grok Build: você recebe um link e um código de uso único. Abra o link em qualquer dispositivo, entre com a sua conta do Grok e confirme o código (**2. Confirme este código**). Nada é colado de volta: a caixa de diálogo percebe sozinha quando você termina. Quando o Grok Build não está neste computador, a caixa de diálogo diz primeiro “Instalando o Grok Build primeiro: isso leva um ou dois minutos.”

Quando dá certo, você vê “Claude Code is signed in” (ou Codex, ou Grok Build). Se falhar, a caixa de diálogo diz o motivo; clique em **Tentar de novo**. Quando você já entrou no Grok Build ou no Antigravity CLI por um terminal, **Entrar** apenas os vincula (“Already signed in”). Um login concluído adiciona o agente aos que você pode usar para começar uma sessão.

O Antigravity CLI, o agente do Google para o seu plano Google AI, tem uma linha **Antigravity CLI** própria no mesmo grupo. O login dele funciona do mesmo jeito, com um código para colar de volta, e instala primeiro o programa do Google quando ele não está aqui: veja [Antigravity CLI](#antigravity-cli).

Depois de entrar, o botão passa a ser **Trocar de conta**: ele inicia o mesmo login para outra conta (para o Grok Build, um novo código). **Sair** fica no menu **⋯** da linha: ele desconecta o programa neste computador, para todos os terminais e editores que o usam, depois que você confirma.

Se você começar uma sessão do Grok Build sem estar conectado, a página da nova sessão diz “O Grok Build não está conectado. Entre na conta e a sessão começa.” e abre o login; assim que você o conclui, a sessão começa. Quando o Grok Build é desconectado no meio de uma sessão, um aviso acima da caixa de mensagem pede que você entre, e a sessão continua depois disso (veja [Quando uma conta está desconectada](#when-an-account-is-signed-out)). Uma chave de API da xAI em `XAI_API_KEY`, no ambiente dos agentes, funciona no Grok Build no lugar de uma assinatura.

O tour de boas-vindas (em **Ajuda** na barra de ícones) pergunta quais agentes e modelos você quer usar (Claude, ChatGPT, Grok e Google AI (Gemini), entre eles) e também guia você por esses logins, em uma única etapa.

## Adicionar uma segunda conta (trabalho e pessoal)

Você pode entrar com mais de uma conta do Claude Code, do Codex ou do Grok Build, por exemplo um plano de trabalho e um plano pessoal. O Hydor começa cada sessão na que tiver mais uso disponível, ou na que você escolher.

1. Abra [Configurações → Agentes → Contas](/settings?s=accounts&find=Accounts).
2. Clique em **Adicionar uma conta**, ao lado do título do grupo **Contas**.
3. Escolha **Claude Code**, **Codex** ou **Grok Build** (o Antigravity CLI nunca é oferecido: ele tem um único login, veja [Antigravity CLI](#antigravity-cli)), digite um nome (até 40 caracteres, como “Trabalho” ou “Pessoal”) e clique em **Adicionar e entrar**.
4. A caixa de diálogo de login abre para a nova conta. Entre como descrito acima.

Cada conta adicionada entra por conta própria e mantém o próprio histórico de sessões. Suas configurações, instruções, habilidades e plugins são compartilhados com a conta própria do programa, então as mudanças valem para as duas. No Claude Code, uma pasta em que você confiou com a conta própria dele também é confiável com uma conta adicionada, então as regras de permissão da própria pasta valem nas sessões dela. As sessões dela também recebem os servidores MCP que você adicionou ao Claude Code, para todo o seu trabalho e para a pasta; um servidor em que você entra no navegador ainda exige esse login para cada conta. Duas contas do mesmo agente não podem ter o mesmo nome.

Uma conta adicionada do Grok Build tem uma pasta própria com o login dela e o histórico de sessões do próprio Grok. Ela compartilha as configurações do próprio Grok Build: a config, as regras (`AGENTS.md`), as habilidades, os plugins e os logins de MCP.

Cada conta adicionada tem a própria linha, com **Entrar** ou **Trocar de conta**; o menu **⋯** dela tem **Sair**, **Renomear** e **Remover**:

- **Renomear** pede um novo nome.
- **Sair** faz a conta sair. Uma sessão que roda com ela passa para outra conta na sua próxima mensagem (com **Trocar de conta no limite** ativado), ou não consegue funcionar até a conta entrar de novo.
- **Remover** tira a conta do app. As sessões dela saem da lista, mas o histórico fica no disco, a menos que você também marque **Excluir também o login e o histórico das sessões dela**. Você não pode remover uma conta enquanto há sessões em execução com ela: pare-as primeiro.

A [página Uso](/usage) mostra um cartão para cada conta adicionada do Claude Code, do Codex ou do Grok Build, com os limites dela.

## Escolher a conta com que uma sessão roda

Quando o agente escolhido tem duas ou mais contas para escolher, as **Opções** da página inicial mostram uma linha **Conta** (a conta própria de um programa que está sem login fica de fora depois que você adiciona outra). Clique nela:

- **Automático** (“A que tiver mais uso disponível”) é a primeira linha e o padrão. O Hydor começa cada sessão em uma conta com login que ainda tenha uso disponível para o modelo, a menos usada primeiro. As sessões em andamento contam um pouco, então as sessões que você começa juntas se distribuem entre as suas contas. Primeiro vêm as contas com plano, depois os planos gratuitos, depois as contas sem limites de plano (cobradas por uso). Uma conta sem login nunca é usada, nem uma cujo plano recusou o modelo. Quando todas as contas estão no limite, a sessão começa na que reinicia primeiro (uma sessão do Claude Code pode continuar com crédito de API, veja abaixo).
- Cada conta tem uma linha sob o nome: quanto do uso foi consumido (“49% usado”), “No limite · reinicia em 2 dias”, “Sem limites de plano” ou “Sem login” (essa você não pode escolher). A conta própria de um programa é identificada pelo e-mail, ou por “Conta própria do Claude Code” enquanto o e-mail não é conhecido; as outras têm os nomes que você deu.
- **Gerenciar contas** abre Configurações → Agentes → Contas.

Escolha uma conta e as novas sessões desse agente começam nela, desde que ela possa recebê-las; a página inicial lembra a escolha, igual em todos os lugares. Quando ela está sem login ou esgotada, outra assume (com **Trocar de conta no limite** ativado, abaixo). Com essa configuração desativada não há **Automático**: a sessão começa na conta que você escolheu, ou então na primeira que tem login, e fica nela.

Os subagentes do Hydor também ficam em Automático, assim como o trabalho que começa sozinho, como as tarefas agendadas. Quando você escolheu uma conta para uma sessão, os subagentes do Hydor que ela inicia por conta própria no programa dela rodam nessa conta.

Quando o agente dela tem duas ou mais contas, uma sessão mostra o nome da conta, com um ícone de pessoa, no topo da sessão. Se essa conta atingir um limite de uso, o aviso de limite acima da caixa de mensagem é sobre essa conta. Na página inicial, em Automático o aviso só aparece quando todas as contas com login estão no limite, e é sobre a que volta primeiro; contas sem login não contam.

Para mover uma sessão para outra conta por conta própria, clique no chip **Conta** da própria sessão e escolha uma (ele lista as contas, sem Automático). Isso funciona para sessões do Claude Code, do Codex e do Grok Build, e vale a partir da sua próxima mensagem. O histórico do Grok de uma sessão do Grok Build vai junto; se o Grok não conseguir reabri-lo com a outra conta, a sessão recomeça do zero ali, com uma nota.

## Usar todas as suas contas: trocar no limite

Com duas ou mais contas do mesmo agente, o app usa todas elas: as novas sessões começam em uma com uso restante e, quando uma conta fica sem uso, o seu trabalho continua com outra. Abra [Configurações → Agentes → Contas](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) e encontre **Trocar de conta no limite**, no grupo **No limite de uso** em **Contas**, que aparece assim que você adiciona qualquer conta, inclusive a do Grok Build (o (i) dele diz que as novas sessões começam na conta que tiver mais uso restante, e que, quando a conta de uma sessão fica sem uso ou desconectada, a sessão passa para outra conta daquele agente com uso restante e continua). Ele vem ativado desde o início, e funciona mesmo sem nenhum navegador aberto. Desative-o ali se preferir escolher a conta você mesmo: então não existe **Automático**, e nenhuma sessão troca de conta sozinha.

- Quando um turno para porque a conta da sessão atingiu o limite de uso, o app escolhe outra conta conectada do mesmo agente que ainda tenha uso (a menos usada), move a sessão para lá com todo o histórico e envia “… reached its usage limit, so this session now runs on …. Continue where you left off.” Uma nota curta na parte de baixo da tela diz para qual conta ela foi movida.
- Os subagentes que uma sessão do Claude Code executa em segundo plano também continuam. Os que ainda estão trabalhando quando o limite é atingido param no próximo passo, com o trabalho mantido, e o app espera por eles (dois minutos no máximo) antes de mover a sessão. A mensagem então cita os subagentes, e o agente continua cada um de onde parou. Se apenas os subagentes atingirem um limite (um só para o modelo deles), a sessão é movida quando o turno dela terminar e nenhum deles estiver mais trabalhando.
- Os subagentes do Hydor (as sessões que um agente inicia para fazer parte do trabalho) são sessões independentes, então cada um se move sozinho quando um limite interrompe o turno dele. O agente que o iniciou fica sabendo que ele continua, não que falhou, e recebe a resposta quando ele termina.
- Contam todas as contas de um programa, a própria dele e as que você adicionou. Contas do Claude Code substituem contas do Claude Code, as do Codex substituem as do Codex, as do Grok Build substituem as do Grok Build. O Antigravity CLI não tem outras contas para onde ir, então isso nunca se aplica a ele (veja [Antigravity CLI](#antigravity-cli)).
- Uma conta do Grok Build está no limite quando o uso do plano no período (uma semana, em geral) se esgota e ela não tem mais créditos pré-pagos nem pay as you go. A sessão então passa para outra conta do Grok conectada com uso restante (a menos usada) e continua com “… reached its usage limit, so this session now runs on …”. Um limite de taxa curto (uma rajada de solicitações) não move nada: ele passa sozinho. O aviso de limite acima da caixa de mensagem também aparece nas sessões do Grok.
- Um objetivo conduzido pelo app é do app, então ele continua na nova conta. Um objetivo digitado como `/goal` no Codex acompanha a sessão e continua.
- O que conta é o uso que resta para o modelo da sessão. Um limite de um só modelo, como um limite semanal do Fable, segura apenas as sessões com esse modelo: uma sessão com Sonnet ou Opus ainda passa para uma conta que esgotou só a sua parte do Fable. Uma conta cujo plano não inclui o modelo da sessão é deixada de lado para ela (o Claude Code diz que o modelo "requires usage credits", como acontece com o Fable num plano Pro): a sessão passa para uma conta cujo plano inclui o modelo, ou espera até a primeira delas ser redefinida, e a nota diz "O plano de … não inclui …".
- Se o Claude Code interromper seu pedido por um problema na cobrança da assinatura (ele não consegue usar a assinatura da conta, em geral porque um pagamento está atrasado), o turno é marcado como falha, e essa conta passa a ser ignorada a partir daí, também após uma reinicialização: nenhuma sessão muda para ela nem começa nela. Ela volta a ser usada quando o uso dela mostrar de novo os limites do plano (depois que você pagar ou renovar), quando um turno nela for concluído, ou quando você entrar nela de novo ou escolhê-la para uma sessão; caso contrário, ela é testada de novo após um dia, no máximo. Com **Trocar de conta no limite** ativado, o Hydor retoma seu último pedido em outra conta conectada cuja assinatura do Claude mostra cota disponível para o modelo. Quando nenhuma tem cota disponível, a sessão continua por conta própria na primeira conta que voltar, com **Retomar após limites de uso** ativado, e o aviso dela informa quando; o agente que começou um subagente do Hydor recebe a informação de que ele continua, e não de que falhou. Se o Hydor não puder trocar de conta, o erro de cobrança continua visível na sessão.
- Quando todas as contas estão no limite, nada é movido (a menos que **Usar crédito de API no limite** esteja ativado, abaixo, para o Claude Code). Com **Retomar após limites de uso** ativado, a sessão continua quando a primeira conta é redefinida, com essa conta. O aviso de limite na página inicial então nomeia essa conta e quando ela é redefinida (“Work é redefinido primeiro, em 3 h 36 min”). Isso vale também para as sessões do Grok Build. Mais em [Uso, limites e custos](/guide/usage#continue-sessions-automatically-after-a-limit).
- Logo depois que o limite de uma conta é redefinido, o app lê o uso dela de novo antes de decidir para onde vai uma sessão em espera; a sessão passa para lá na hora, em vez de ser enviada à conta em cujo limite ainda está.
- As sessões que se movem sozinhas vão uma de cada vez: quando uma conta volta a ter uso enquanto várias sessões esperam, cada uma só passa depois que o uso dessa conta mostra o que a anterior gastou. Depois que as sessões movidas para lá usarem cerca de metade do espaço que a conta tinha quando chegou a primeira, ela não recebe mais nenhuma enquanto elas trabalham, para que tenham espaço para continuar. As outras esperam a próxima conta voltar, e o aviso delas diz o motivo (“Work 3 ainda tem uso disponível, reservado para as 4 sessões que foram para lá.”). Uma mensagem que você envia a uma sessão em espera, ou uma nova sessão que você inicia, nunca é retida por isso.
- Se uma sessão não puder ser movida, uma nota curta na parte de baixo da tela diz por quê, e a sessão fica na conta dela: com **Retomar após limites de uso** ativado, ela continua quando essa conta é redefinida. Uma cópia do histórico da sessão que uma mudança anterior deixou na outra conta não impede a mudança: o histórico substitui essa cópia, e o que for diferente na cópia vai para a **Lixeira** da página Arquivos.
- Uma nova sessão em uma conta que você escolheu e que está no limite ou desconectada começa em uma com uso restante (quando nenhuma tem mais, na conta que é redefinida primeiro, para que o aviso diga quando a sessão continua lá). Uma mensagem que você envia a uma sessão cuja conta está no limite ou desconectada move a sessão primeiro, para que a mensagem não seja recusada; um fork também faz isso. Com a sua mensagem, o agente fica sabendo que agora roda em uma conta com uso restante, então não espera a redefinição da conta antiga, e quais dos subagentes dele podem continuar.
- Sessões abertas no VS Code ou em um terminal ficam na conta delas.
- As redefinições de limite (créditos de redefinição do Codex, concessões de redefinição do Claude) e o crédito de API continuam valendo apenas para o Claude Code e o Codex.
- As perguntas rápidas do próprio app ao Claude Code ou ao Codex (o modelo auxiliar em **Automático**, os passos rápidos de modelo de um app, as mensagens de commit, as descrições de pull request, as sugestões de comando) consultam primeiro as suas contas conectadas com uso restante e passam para a próxima quando uma não consegue responder. Quando nem o Claude Code nem o Codex conseguem responder, um dos seus modelos Custom entra em ação (veja [Quando uma conta está desconectada](#when-an-account-is-signed-out)).

## Quando uma conta está desconectada

Uma conta do Claude Code, do Codex ou do Grok Build pode ser desconectada: a sessão de login terminou ou foi revogada, e o programa diz "Not logged in · Please run /login" ou "401 Unauthorized". O Hydor lê isso do próprio programa (o status e o uso dele), então sabe antes que uma mensagem seja recusada. Uma conta desconectada é ignorada até entrar de novo, aqui ou em um terminal (o app percebe em poucos minutos enquanto está aberto). Um login revogado ainda pode parecer ativo para o programa: quando é recusado, a conta é ignorada por 15 minutos e depois tentada de novo. O app contorna o problema sempre que pode e só pede que você entre de novo quando nada mais resolve. (Para um Claude Code ou Codex em que você nunca entrou aqui, ele pede que você entre, sem o “de novo”, e o Hydor não começa as sessões dele nem os subagentes do Hydor que o usam: em vez disso, diz o motivo.)

**Sessões do Grok Build e do Antigravity CLI.** Quando uma delas é recusada por causa do login no meio de uma vez, a sessão para, e um aviso acima da caixa de mensagem diz "<conta> saiu da conta" com um botão **Entrar**; depois que você entra, ela continua sozinha. Uma sessão do Antigravity CLI só faz isso quando foi você quem concluiu o login, na janela do pedido ou nas Configurações; quando o Hydor só percebe um login, o pedido some e a sessão diz "O Antigravity CLI voltou a funcionar. Envie uma mensagem para continuar.", porque o Hydor não envia ao Antigravity CLI nenhuma mensagem que você não enviou. O Antigravity CLI não tem outra conta para a qual trocar, e a linha dele em Contas mostra que ele está desconectado; uma sessão do Grok Build também pode passar para outra conta conectada com a sua próxima mensagem, com **Trocar de conta no limite** ativado. Se você começar uma sessão enquanto a conta está desconectada, a página da nova sessão diz "O Antigravity CLI não está conectado. Entre na conta e a sessão começa." (ou Grok Build) e abre o mesmo login; assim que você o conclui, a sessão começa. Se, em vez disso, você fechar o login, sua mensagem fica esperando na caixa da página inicial.

- **Suas sessões.** Quando a conta de uma sessão está desconectada, e [Trocar de conta no limite](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) está ativado (ele vem ativado desde o início), a sessão passa, com todo o seu histórico, para outra conta conectada do mesmo agente que ainda tenha uso disponível. Uma mensagem que você envia, ou um fork, move a sessão primeiro, para que ela não seja recusada; depois de uma vez do Claude Code ou do Codex que foi recusada, a sessão passa para a outra conta e continua lá. Uma nota curta na parte de baixo da tela diz "<sessão>: <conta> está desconectada, então continua em <outra conta>", e o agente recebe a mensagem "… is signed out, so this session now runs on …. Continue where you left off."
- **Quando uma sessão não pode se mover.** Com **Trocar de conta no limite** desativado, ou quando nenhuma outra conta desse agente tem uso disponível, a sessão para. Um aviso acima da caixa de mensagem diz "<conta> está desconectada" e "Esta sessão continua quando você entrar de novo.", com um botão **Entrar**. Depois que você entrar de novo, aqui ou em um terminal, a sessão continua sozinha, e o agente recebe a mensagem "Signed in again. Continue where you left off."
- **Trabalho em segundo plano.** As tarefas pequenas do [modelo auxiliar](/settings?s=models&find=Helper%20model) em **Automático** (títulos de sessões, notas de memória, resumo do [seu perfil](/guide/memory#your-profile), etapas rápidas de modelo de um app, mensagens de commit, descrições de pull request…) ignoram uma conta desconectada. As contas conectadas do Claude Code são consultadas primeiro, as com uso restante antes das que estão no limite, e depois as do Codex da mesma forma. Um programa no qual você não está conectado nem sequer é iniciado. Quando nem o Claude Code nem o Codex podem responder (desconectados, no limite ou não instalados), um dos seus modelos **Custom** faz o trabalho: o que o nível **Rápido** do Custom indica em [Configurações → Agentes → Modelos → Níveis](/settings?s=models&find=Tiers) (depois **Padrão** e, para os raros trabalhos maiores, **Melhor** e, em seguida, **Máximo**), ou então o modelo mais barato que você adicionou (um modelo neste computador conta como gratuito). Os modelos de um plano Grok vinculado também contam, pois respondem pelo Grok Build, outro programa além desses dois; assim, com apenas um plano Grok vinculado, esse trabalho roda nele. No máximo dois são tentados. O custo conta como o uso de qualquer modelo Custom.
- **O pedido para entrar.** Somente quando nada pôde fazer o trabalho e uma conta estava desconectada, aparece um cartão em todas as páginas, no canto inferior direito (acima da caixa de mensagem no celular). O título dele é "Entre de novo no Claude Code" (ou no Codex, no Grok Build ou no Antigravity CLI; "Entre no Claude Code" quando você nunca entrou nele aqui), e abaixo dele "<conta> está desconectada." (o nome ou e-mail da conta, ou "a conta do próprio Claude Code"), com o motivo do pedido: "O trabalho em segundo plano precisa dela (resumo do seu perfil), e nenhuma outra conta ou modelo Custom pôde fazê-lo." ou, no caso de uma sessão que ele parou, "… continua quando você entrar." **Entrar** abre a mesma janela de login de [Configurações → Agentes → Contas](/settings?s=accounts). **Agora não** esconde o cartão por uma hora; uma sessão que para por causa disso mostra o cartão de novo, e o aviso nessa sessão permanece. Enquanto uma sessão que ele parou está na tela, quem pede é o aviso acima da caixa de mensagem dela, e o cartão sai da frente. No máximo dois cartões aparecem ao mesmo tempo; depois, "+N mais" leva você a Configurações → Agentes → Contas. Um cartão some quando a conta entra de novo, pelo cartão, pelas Configurações ou em um terminal (o app percebe em poucos minutos enquanto está aberto). Um login do Antigravity CLI feito em um terminal não é percebido assim: use **Entrar** no cartão. Ele também some quando o trabalho em segundo plano volta a ser feito de outro jeito (outra conta ou um modelo Custom responde). Quando o Claude Code e o Codex estão ambos desconectados, só se pergunta sobre o Claude Code, que responde primeiro.

O seu perfil também mostra isso: quando o resumo falhou porque uma conta está desconectada, o motivo abaixo dele diz isso ("Sua conta “Work” do Claude Code está desconectada, e nenhuma outra conta ou modelo Custom pôde fazer isso: entre de novo (Configurações → Agentes → Contas).", ou "O Claude Code está desconectado, e nenhuma outra conta ou modelo Custom pôde fazer isso: …" para a conta do próprio programa enquanto o e-mail dela não é conhecido) e o cartão aparece.

**Quando o Google pede que você verifique a conta.** O Google pode exigir isso para que o Antigravity CLI volte a funcionar. As sessões dele continuam abrindo, mas uma mensagem recebe de volta só "Verification Required". Então o Hydor lê uma vez o uso do seu plano com o Antigravity CLI, que é de onde vem a página do Google, e pede isso a você na sessão: um aviso acima da caixa de mensagem diz "O Google pede que você verifique esta conta para que o Antigravity CLI volte a funcionar." e "Esta sessão continua depois que você fizer isso.", com **Verificar sua conta**, que abre a página do Google, e **Verificar de novo**. Nas outras páginas, um cartão diz o mesmo, também com **Agora não**. Depois de verificar a conta, aperte **Verificar de novo** no pedido: quando o Antigravity CLI volta a funcionar, o pedido some e a sessão continua na hora, e o agente recebe a mensagem "Account verified. Continue where you left off." Uma verificação em outro lugar (abrir a [página Uso](/usage), o **Atualizar** dela ou o **Verificar de novo** do cartão de lá) só tira o pedido, e a sessão diz "O Antigravity CLI voltou a funcionar. Envie uma mensagem para continuar." Enquanto o Google ainda pedir, uma nota diz "O Google ainda pede que você verifique esta conta". Entrar de novo, com outra conta por exemplo, também tira o pedido, e a sessão continua.

## Usar crédito de API quando todas as contas estão no limite

Se você tem uma chave de API da Anthropic (em [console.anthropic.com](https://console.anthropic.com) → API keys), suas sessões do Claude Code podem continuar com ela quando todas as contas do Claude Code estão no limite de uso, em vez de parar. Isso custa dinheiro: a sessão é cobrada pela Anthropic pelos preços da API enquanto funcionar assim, sem cobertura da sua assinatura.

1. Abra [Configurações → Agentes → Contas](/settings?s=accounts&find=Use%20API%20credit%20at%20a%20limit). Na linha de uma conta do Claude Code em **Contas** (a conta do próprio programa ou uma que você adicionou), clique em **⋯** e depois em **Adicionar chave de API…**.
2. Cole a chave em **Chave de API da Anthropic** e clique em **Salvar chave**. O app a verifica com a Anthropic e a mantém criptografada neste computador. A linha passa a mostrar uma etiqueta **Crédito da API**. **Alterar chave de API…** a substitui e **Remover chave de API** a exclui.
3. Ative **Usar crédito de API no limite**, no grupo **No limite de uso** (o (i) dele diz que, quando todas as contas do Claude Code estão no limite de uso, as sessões continuam cobradas na chave de API da Anthropic de uma conta em vez de parar, e que ele fica desativado até você ativá-lo). Ele aparece depois que o Claude Code está conectado ou que você adicionou uma conta do Claude Code.

O que acontece então:

- Quando a conta de uma sessão do Claude Code atinge o limite de uso, o app primeiro tenta o que **Trocar de conta no limite** faz: outra conta com uso disponível. Somente quando nenhuma tem uso disponível, e a configuração está ativada, a sessão continua cobrada na chave de API.
- A sessão permanece na própria conta, então o histórico dela não se move. Se essa conta não tem chave, usa-se a chave de outra conta do Claude Code.
- A sessão mostra uma etiqueta **Crédito da API** ao lado da conta, no topo. Passe o mouse sobre ela para ver o motivo.
- Quando um plano volta a ter uso, a sessão volta para ele depois que o próximo turno terminar: para a própria conta ou para outra com uso disponível. Você não precisa fazer nada.
- Se o app não consegue ler o uso de uma conta, ele nunca move seu trabalho para a cobrança da API.
- O Codex não é afetado: ele não tem crédito de API.

## Adicionar Gemini CLI, OpenCode e outros agentes ACP

Abra [Configurações → Agentes → Mais agentes](/settings?s=agents&find=Agents%20that%20speak%20ACP).

- **Seus agentes** (eles aparecem ao lado do Claude Code e do Codex quando você começa uma sessão) lista primeiro o Custom e depois os agentes que você adicionou. Cada um mostra um visto quando o programa está instalado aqui, ou um X e “não instalado”.
- **Agentes que falam ACP** (instale um, entre uma vez na CLI dele e depois adicione aqui) lista os conhecidos que você ainda não adicionou: Gemini CLI, OpenCode, Qwen Code, Goose, Kimi CLI, Auggie, Grok Build, Antigravity CLI e outros. Os instalados aparecem primeiro. Uma linha que diz “Não instalado” explica como obter o agente. A lista mostra os primeiros que não estão instalados; **Mostrar tudo** mostra o restante.

Para adicionar um:

1. Clique em **Adicionar** no fim da linha dele. O botão fica em destaque quando o programa já está instalado.
2. Se o app sabe como instalá-lo (Gemini CLI, OpenCode, Qwen Code, Auggie, Grok Build e os agentes que precisam de um adaptador ACP), ele o instala agora, em segundo plano. Goose, Kimi CLI e os outros você mesmo instala, com o comando ou o endereço que aparece na linha deles. O Antigravity CLI é instalado quando você entra nele.
3. Entre uma vez no programa do próprio agente: abra o [Terminal](/terminal), execute o comando dele (por exemplo `gemini`) e siga o processo de login. Se você pular esta etapa, uma sessão avisa: “Gemini CLI is not signed in. Run gemini once in a terminal and sign in there, then try again.” Grok Build e Antigravity CLI são as exceções: eles entram em [Configurações → Agentes → Contas](/settings?s=accounts), e depois de **Adicionar** qualquer um dos dois, a nota na parte de baixo da tela tem um botão **Entrar** que leva até lá.

O Gemini CLI serve para uma chave de API do Gemini ou uma licença Gemini Code Assist Standard ou Enterprise; a predefinição dele aqui o inicia com `--acp`. Desde 18 de junho de 2026 ele não atende mais o Google AI Pro e o Ultra (nem o Gemini Code Assist para indivíduos): use o Antigravity CLI para esses planos.

O agente agora aparece na lista **Executa em** da página inicial.

Para alterar um agente adicionado, clique em **Editar**. Para tirá-lo, abra o menu **⋯** dele, escolha **Remover** e confirme: as sessões dele continuam na lista, mas, para continuá-las, é preciso configurar o agente de novo. O Custom é nativo: a linha dele diz “Nativo: modelos do OpenRouter, Ollama e vLLM, em Configurações → Modelos” e tem um botão **Modelos** em vez de Editar e Remover.

### Grok Build

O **Grok Build** é o agente de programação da xAI (o programa `grok`). Clique em **Entrar** na linha **Grok Build** em [Configurações → Agentes → Contas](/settings?s=accounts), e pronto (**Adicionar** na linha dele aqui também funciona): o app o instala pelo npm (`@xai-official/grok`) na primeira vez que for preciso, ou usa um que já esteja aqui, inclusive um do instalador da própria xAI em `~/.grok/bin`. Depois ele aparece em **Programas de agentes** e é mantido atualizado junto com os outros. O Hydor o executa por ACP, com as ferramentas do próprio app, os cartões de aprovação e os modelos do Grok.

**Permissões.** Uma sessão tem **Perguntar**, **Aceitar edições** e **Ignorar** em **Opções**, como a do Claude Code (veja [O que significa cada modo de permissão](/guide/sessions#what-each-permissions-mode-means)).

Ele entra de um jeito diferente dos outros agentes ACP: não no Terminal, mas em [Configurações → Agentes → Contas](/settings?s=accounts), onde a linha **Grok Build** já está desde o início (veja [Entrar no Claude Code, no Codex e no Grok Build](#sign-claude-code-codex-and-grok-build-in)). Você também pode adicionar mais contas do Grok ali.

### Antigravity CLI

O **Antigravity CLI** é o agente de programação do Google para o terminal (o programa `agy`), e o que funciona com o seu plano Google AI. Desde 18 de junho de 2026, o Gemini CLI não atende mais o Google AI Pro e o Ultra (nem o Gemini Code Assist para indivíduos). O Gemini CLI continua valendo para uma chave de API do Gemini ou uma licença Gemini Code Assist Standard ou Enterprise.

**A instalação.** O Google pede que outros apps não incluam nem alterem o programa, e que ele seja instalado com o instalador do próprio Google. Por isso o app vem sem ele, e quando o `agy` não está neste computador, **Obter link de login** na linha **Antigravity CLI** em [Configurações → Agentes → Contas](/settings?s=accounts) executa primeiro o instalador do Google, do jeito que ele é, em segundo plano: “Instalando o Antigravity CLI primeiro, com o instalador do Google: isso leva um ou dois minutos.” Não há nada para abrir nem digitar. Ele coloca o `agy` em `~/.local/bin` (no Windows, em `%LOCALAPPDATA%\agy\bin`), e fechar a janela deixa que ele termine. Quando não consegue, a janela diz o motivo e mostra o comando para você executar; **Página do Google**, na janela, diz mais. A linha dele em [Configurações → Agentes → Mais agentes](/settings?s=agents&find=Agents%20that%20speak%20ACP) também mostra o comando. No macOS e no Linux, é este:

```
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

No Windows, no PowerShell:

```
irm https://antigravity.google/cli/install.ps1 | iex
```

Ele se atualiza sozinho, por isso não está entre os **Programas de agentes** que o app mantém atualizados.

**Entrar.** [Configurações → Agentes → Contas](/settings?s=accounts) mostra desde o início uma linha **Antigravity CLI**, com um login próprio (quando você já entrou no `agy` em um terminal, **Entrar** apenas o vincula, e um login concluído o adiciona aos agentes com que você pode começar uma sessão):

1. Clique em **Entrar** e depois em **Obter link de login**. Se o Antigravity CLI ainda não estiver instalado, isso leva primeiro um ou dois minutos.
2. Clique em **1. Abra este link**: é a página de login do Google. Entre com a sua conta Google, uma conta pessoal com Google AI Pro, Ultra, Plus ou o plano gratuito do Antigravity. A página então mostra um código.
3. Cole o código em **2. Cole o código da página** (ou o endereço completo da página em que você chegar) e clique em **Concluir login**.

A linha então mostra o e-mail e o plano (Google AI Pro, por exemplo) depois que uma sessão for aberta. **Sair**, no menu **⋯** da linha, desconecta o Antigravity CLI neste computador, para todos os programas que o usam. No app de terminal, `hydor accounts sign-in antigravity` faz o mesmo login. Se você começar uma sessão enquanto ele estiver desconectado, a página da nova sessão oferece o login e começa a sessão assim que você o conclui; se ele for desconectado no meio de uma sessão, ela pede ali mesmo que você entre. O Google também pode pedir que você verifique a conta para que o programa volte a funcionar (veja [Quando uma conta está desconectada](#when-an-account-is-signed-out)).

**Modelos e esforço.** Na página inicial e em uma sessão, **Modelo** lista os modelos do próprio Antigravity CLI (modelos Gemini 4, modelos Claude e outros que o seu plano oferece) e **Esforço** (em **Opções** na página inicial) os níveis de raciocínio do que você escolheu, como low, medium, high e xhigh. Os Orchestrators do Google (um modelo que planeja, combinado com o Hydrogen, que faz o trabalho) ficam de fora do menu: os [níveis](#tiers-a-model-for-each-kind-of-job) fazem isso com subagentes que você pode ver, abrir e parar. Uma sessão que roda em um deles o mantém. **Permissões** tem **Perguntar**, **Aceitar edições**, **Automático**, **Planejar** e **Ignorar**, como no Claude Code: em **Ignorar** ele nunca pergunta (veja [O que significa cada modo de permissão](/guide/sessions#what-each-permissions-mode-means)). Os cartões de aprovação dele funcionam como nos outros agentes ACP, e as ferramentas do próprio app (busca, páginas, subagentes) rodam sem perguntar, como no Claude Code e no Codex. O Antigravity CLI mostra ao modelo dele apenas uma parte de uma longa lista de ferramentas, então o Hydor dá a ele diretamente as principais (subagentes, busca na web, o navegador e o uso do computador entre elas) e mais uma, `call_tool`, que alcança todas as outras.

**Automático e subagentes.** **Modelo** abre em **Automático**, como no Claude Code e no Codex: uma sessão que você começa pensa com o Melhor (Gemini 4 Neon com high, no início), passa partes bem definidas a subagentes do Hydor em Padrão (Gemini 4 Neon com medium) e Rápido (Gemini 4 Hydrogen com low) e pode ir sozinha para o Máximo (Gemini 4 Carbon com high). Os subagentes dela também rodam no Antigravity CLI, com o seu plano e no modo de permissão da própria sessão: perguntam a você antes de comandos quando ela pergunta, e nunca em **Ignorar**. As respostas deles voltam a ela sozinhas. Quando o limite do plano a parou, eles esperam na fila acima da caixa de mensagem até você clicar em **Retomar**.

**O que os termos do Google significam aqui.** Desde 30 de novembro de 2026, os [termos do Google](https://antigravity.google/terms) (ponto 6) permitem executar o Antigravity CLI sem modificações dentro da interface de outro app (por ACP, como o Hydor faz), como subagente de outro agente e sem interface. Eles não permitem o login dele em outros softwares, o programa como um modelo bruto por trás de outro agente, nem compartilhar ou reunir um plano entre pessoas: o Google pode então suspender o acesso ao Antigravity (você pode recorrer, e a conta Google não é afetada). Depois de configurado, o app diz embaixo da linha dele: “O Google permite o Antigravity CLI em sessões de outros apps e como subagente. O Hydor o limita a sessões que você inicia e a seus subagentes, com um único login: sem agendamentos, nada mais que comece sozinho.” No Hydor, isso quer dizer:

- **Apenas um login.** O Google não permite alternar entre contas, então você não pode adicionar mais contas do Antigravity CLI: **Adicionar uma conta** não o oferece, e **Trocar de conta no limite** nunca se aplica a ele.
- **Sessões que você começa e seus subagentes.** A página inicial, o app de terminal, um app de chat (Telegram e similares) e a voz em modo mãos livres podem começar uma, e ele pode ser outro modelo de uma partida da [arena](/guide/research#compare-models-in-the-arena) que você começa. Uma sessão do Antigravity CLI lidera subagentes próprios; uma sessão em outro programa só passa uma parte a ele quando você pede pelo nome (“deixe o Antigravity CLI revisar isto”). Um agendamento, uma execução de [app](/guide/apps) ou qualquer outra coisa que comece sozinha é recusada: “O Antigravity CLI funciona em sessões que você inicia e como subagente nelas, não em trabalhos que começam sozinhos (agendamentos, apps): o Hydor limita seu plano Google AI ao que os termos do Google permitem. Escolha outro agente para isso.”
- **Nenhuma mensagem do próprio app, exceto para o trabalho dos subagentes dele.** O que o agente de uma sessão pediu ali é enviado sozinho: o briefing e as mensagens que os subagentes recebem, as respostas que eles devolvem e o aviso de que as execuções que ele iniciou em Experimentos terminaram, para que ele continue o que esperava. Os termos do Google citam como permitidos tanto os apps por ACP quanto os subagentes; antes de serem reescritos, a equipe do Google havia dito que tais respostas estavam fora dos limites em um plano pessoal ([a resposta deles no GitHub](https://github.com/google-antigravity/antigravity-cli/issues/1993), 30 de novembro de 2026). Se você preferir não tê-las, desative **Liderar com subagentes** em [Configurações → Modelos → Níveis](/settings?s=models&find=Lead%20with%20subagents): as sessões dele passam a trabalhar sozinhas, a menos que você peça subagentes. O que mais o app enviaria (a resposta de um app, um lembrete) aparece na sessão como uma nota: “Não enviado: o Hydor não inicia turnos por conta própria no seu plano Google AI, então o Antigravity CLI recebe apenas as mensagens que você envia, as respostas dos subagentes dele e o fim das execuções dele em Experimentos. Para repassar, envie você mesmo:” seguida do texto. O que você mesmo faz (responder a um cartão, salvar uma chave, a sua voz) continua chegando a ele.
- **Continuar após um limite.** O único turno que ele dá por conta própria: uma sessão que você começou, interrompida pelo limite do plano, continua após a renovação, como a de todo agente quando **Retomar após limites de uso** está ativado (um subagente nele também), ou no horário que você definir com **Retomar na renovação**. Veja [Uso, limites e custos](/guide/usage#what-happens-when-you-hit-a-limit).
- **Não emprestado a outros modelos.** Os modelos dele não são oferecidos no Custom nem ao modelo auxiliar, porque os termos não permitem que o programa dele sirva de modelo bruto por trás de outro agente.

Para trabalho sem supervisão, como agendamentos e apps, o caminho é uma chave de API do Gemini com o Gemini CLI.

O uso dele aparece como um cartão na [página Uso](/usage), com o e-mail, o plano e um medidor para cada limite, lidos quando você olha: veja [Ler os limites de um plano](/guide/usage#read-a-plans-limits).

### Adicionar um agente seu

Qualquer programa que fale ACP pode ser executado aqui.

1. Clique em **Adicionar o seu**, ao lado do título de **Seus agentes**.
2. Preencha:
   - **Nome**: como ele aparece nas listas, por exemplo “Gemini CLI”.
   - **Command**: o programa a iniciar, por exemplo `gemini`, ou um caminho completo.
   - **Argumentos**: o que o inicia em modo ACP, por exemplo `--acp`.
   - **Ambiente (opcional, NOME=valor por linha)**: configurações de que o programa precisa, como uma variável de chave de API.
3. Clique em **Salvar**.

O comando precisa iniciar o agente em modo ACP, comunicando-se pela entrada e saída padrão.

### Agentes que você configura no próprio programa

Alguns agentes da lista são programas que você mesmo configura, e algumas coisas diferem dos que o app instala para você:

- A linha deles em **Mais agentes** mostra o comando ou o endereço para instalá-los. O app não executa um script da web para você (só o instalador do Google, quando você entra no Antigravity CLI): instale você mesmo, no [Terminal](/terminal) ou do jeito que a linha indicar.
- Entre uma vez no programa do próprio agente, também no Terminal (por exemplo, execute o comando dele e siga o login, ou escolha o modelo dele ali). A partir daí o app o inicia. Ele guarda as próprias sessões e a própria memória na pasta dele, e os cartões de aprovação são os que ele oferece.
- Um deles se conecta a um gateway próprio: configure-o antes, com o comando de configuração do próprio agente, e mantenha o gateway em execução.
- Quando um agente não fala ACP por conta própria, ele precisa de um adaptador ACP. O app instala o adaptador junto com o agente, ambos com o npm na pasta própria dele, sem executar os scripts de instalação. Um agente que você mesmo instalou é usado quando está no PATH.
- Um agente que não aceita servidores MCP funciona apenas com as próprias ferramentas: as ferramentas do app (páginas, busca…) não chegam a ele, e a sessão avisa isso quando começa. Ele ainda recebe as diretrizes do app, as notas de memória e as habilidades junto com a primeira mensagem.

### O que os agentes ACP podem e não podem fazer aqui

O app abre uma sessão na pasta que você escolher, mostra as mensagens e os passos do agente e pergunta a você sempre que o agente pede permissão. Algumas coisas funcionam de forma diferente do Claude Code e do Codex:

- As mensagens que você envia enquanto ele trabalha — e **Enviar agora** em uma mensagem na fila — entram no turno em andamento: Custom, Antigravity CLI, Grok Build e Hermes direcionam o turno sem cancelá-lo, e os agentes que só aceitam uma solicitação por vez interrompem a etapa atual e continuam imediatamente com sua mensagem.
- Um agente que não consegue reabrir sessões anteriores começa do zero quando você continua uma sessão antiga, sem a conversa anterior. A sessão avisa isso. O mesmo acontece quando um agente conseguia reabrir uma sessão antes, mas não consegue mais: ele continua do zero, com uma nota, em vez de falhar.
- As imagens que você anexa só chegam a ele se ele aceitar imagens.
- Forks e transferências não estão disponíveis (o Custom tem forks). Objetivos estão: o ciclo do próprio app os conduz para todos os agentes.
- O Antigravity CLI funciona apenas em sessões que você começa e como subagente, com um único login (veja [Antigravity CLI](#antigravity-cli)).
- As ferramentas do app (páginas, busca, memória…) chegam a um agente como um servidor MCP: por endereço quando o agente aceita isso; caso contrário, por um pequeno programa que o app inicia para ele. Um agente que as nomeia como o app as conhece (o Grok Build e o Antigravity CLI fazem isso) as usa sem perguntar. Um agente que não aceita nenhum dos dois funciona apenas com as próprias ferramentas, mas ainda recebe as diretrizes, as notas de memória e as habilidades.

## Verificar se os seus agentes funcionam como o Hydor espera

Os programas de agentes se atualizam com frequência, e uma atualização pode tirar algo em que o Hydor se apoia (perguntar antes de gravar um arquivo, ler uma imagem, retomar uma sessão) ou acrescentar algo que o Hydor ainda não usa. [Configurações → Agentes → Verificar agentes](/settings?s=agentchecks) passa cada programa de agente instalado aqui pelas mesmas verificações curtas e marca cada ponto em que um difere do que o Hydor espera dele.

Cada programa passa por essas verificações em uma cópia de teste do Hydor só dele, onde não há nenhuma das suas sessões, projetos nem a memória, com o modelo mais barato e no menor esforço. O Custom roda no modelo que você escolheu para o nível Quick dele quando esse modelo vem do seu plano do Claude ou do Codex. Os modelos dele que precisam de chave não são testados, porque as verificações nunca copiam suas chaves; a linha diz isso:

- **Inicia e responde**: inicia uma sessão e responde a uma mensagem curta.
- **Ferramenta do Hydor**: usa uma das ferramentas do próprio Hydor e informa o que ela devolveu.
- **Pede aprovação**: pergunta antes de gravar um arquivo e o grava quando você permite. A sessão é colocada primeiro no modo que pergunta, e a verificação espera a sessão confirmar; se esse modo não puder ser definido, a verificação não é tentada e não conta como falha. A mensagem diz a ele que peça aprovação quando precisar; um programa cujo modelo nem pergunta nem escreve (desiste) também não é testado, e isso não é uma diferença do que o Hydor espera.
- **Respeita uma recusa**: deixa o arquivo sem gravar quando você diz não, e segue em frente. Ela roda no mesmo modo.
- **Lê uma imagem**: olha uma imagem pequena e diz a cor dela.
- **Para no meio do turno**: interrompe uma resposta longa quando pedido e aceita a mensagem seguinte.
- **Retoma após reiniciar**: depois que o Hydor e o programa reiniciam, ainda sabe o que lhe foi dito. A verificação espera primeiro que a sessão volte a mostrar a conversa anterior e lê só a resposta à sua própria mensagem.
- **Forks**: uma cópia da conversa sabe o que veio antes. Se a cópia não disser primeiro a palavra-código, ela é perguntada mais uma vez.
- **Informa o uso**: diz o que os turnos dele consumiram.
- **Troca o modelo** e **Troca o esforço**: passa para outro modelo, ou outro esforço, no meio de uma sessão e continua respondendo.

Cada uma é julgada pelo que aconteceu, nunca pelo que o programa diz de si mesmo: o arquivo existe ou não, a resposta nomeia a cor, a ferramenta aparece na conversa.

### Ver quanto uma execução custa e depois executá-la

1. Abra [Configurações → Agentes → Verificar agentes](/settings?s=agentchecks). **Quanto esta execução custa, antes de começar** mostra quantas chamadas ao modelo a execução faz, os tokens que ela lê e escreve, quanto isso dá aproximadamente a preços de API e o máximo que ela pode demorar (uma execução leva alguns minutos). Os tokens lidos incluem os do cache: cada chamada lê de novo as instruções do próprio programa e as ferramentas do Hydor, por isso o número é grande. Quando um programa já foi verificado antes, os números são o que a última execução dele realmente usou. Claude Code, Codex, Grok Build e Antigravity CLI usam os planos deles, então para eles os dólares são o que os mesmos tokens custariam a preços de API.
2. Desmarque um programa para deixá-lo fora da execução; os números se ajustam.
3. Clique em **Executar as verificações**. A página diz em qual programa e em qual verificação ela está. **Parar** encerra a execução e todos os programas que ela iniciou. Nada da execução fica nas suas sessões nem nos históricos próprios dos programas: o Hydor deixa as sessões de uma verificação fora da sua lista enquanto ela roda, e as remove quando ela termina ou é parada (a menos que você guarde a pasta de teste com `--keep`). Antes, ele espera até que cada programa da execução tenha realmente terminado, pois um programa pode gravar o histórico mais uma vez ao sair; a execução diz quantos arquivos e pastas removeu. O que uma execução interrompida deixou é removido quando a próxima começa e um pouco depois de o aplicativo iniciar.

### Ler o resultado

**Resultado** é uma tabela com uma linha por programa e uma coluna por verificação: ✓ funciona, ✗ não funciona, – o programa não consegue fazer isso (ou o Hydor não o oferece para esse programa) e · não tentado (uma verificação anterior de que ela depende não passou). Uma célula com um círculo difere do que o código do Hydor diz sobre esse programa. Clique em uma célula para ver o que aconteceu e o que o Hydor diz. As diferenças são listadas abaixo da tabela, cada uma de um de três tipos:

- **Não funciona**: o Hydor espera isso, e não funcionou.
- **Ausente**: o Hydor espera isso, e o programa diz que não consegue.
- **Funciona além do que o Hydor oferece**: funciona, embora o Hydor não o ofereça para esse programa (um fork do Gemini CLI, por exemplo).

Um programa que não está instalado, conectado ou configurado diz isso na sua linha. Depois da tabela, a página diz o que a execução consumiu. **Execuções anteriores** guarda as últimas doze, cada uma aberta como a sua tabela.

### Executar toda semana

Ative **Verificar toda semana** para que as verificações rodem sozinhas no **Dia e hora** que você escolher. Com **Somente depois que um programa for atualizado** ligado, uma semana em que nem o Hydor nem um programa tem versão nova é ignorada. Quando uma execução semanal encontra uma diferença que a anterior não tinha, ou uma que sumiu, ou um programa que se atualizou, ela deixa na sua [Caixa de entrada](/inbox) uma nota que as lista, e **Dispensar** tira a nota. **Deixar de fora** pula os programas que você não quer testar. A execução semanal usa os seus planos, por isso fica desligada até você ligá-la.

## De onde vêm os modelos do Custom

O Custom executa os modelos dos seus planos do Claude, do ChatGPT e do Grok, modelos neste computador e modelos na nuvem, com as mesmas ferramentas, habilidades e servidores MCP dos outros agentes. Escolha o Custom na página inicial e depois o modelo. Eles vêm de três lugares:

- **Suas assinaturas**: os modelos dos seus planos Claude, ChatGPT e Grok, por meio dos logins do Claude Code, do Codex e do Grok Build neste computador. Não há nada para configurar além do login: quando você entrou no Claude Code, o menu **Modelo** do Custom oferece Claude Opus, Fable, Sonnet e Haiku (sempre o mais novo de cada), quando você entrou no Codex com o ChatGPT, ele oferece os modelos que o seu plano ChatGPT lista (por exemplo, GPT-6 Luna), e quando você entrou no Grok Build com um plano do Grok, os modelos que o Grok lista para ele. Um programa sem nenhuma conta conectada perde os modelos dele no menu até você entrar com uma, e o Codex conectado com uma chave de API em vez do ChatGPT não empresta nenhum, nem o Grok Build com uma chave de API da xAI. Eles usam a cota do seu plano, não uma chave de API nem dinheiro por token, então uma sessão do Custom com um deles mostra $0 nesses passos (o Grok Build também faz uma pequena chamada para um título a cada passo, no seu plano). Os modelos do Grok não recebem imagens: elas são descritas para eles. O Google não permite isso para os planos Google AI: use o Antigravity CLI em uma sessão. O menu **Esforço** oferece para cada um os níveis de esforço que o programa dele lista; enquanto **Padrão** estiver escolhido, vale o do próprio programa. As contas conectadas do programa que ainda têm uso disponível são consultadas primeiro, como em outros trabalhos avulsos: uma conta que atingiu o limite de uso ou está desconectada passa o passo para a sua próxima conta (com **Trocar de conta no limite** ativado). Os modelos do Claude Code e do Codex são os de todas as contas conectadas deles juntas. Uma [sessão confidencial](/guide/sessions#keep-a-session-confidential) nunca os usa, porque eles são executados nos servidores da Anthropic, da OpenAI ou da xAI. Veja em [Custom](/guide/custom#what-custom-is-and-when-to-use-it) como eles respondem.
- **Neste computador**: modelos instalados aqui (Ollama, vLLM) e endpoints na sua rede.
- **Na nuvem**: OpenRouter, endpoints em outros lugares e os modelos na nuvem do Ollama.

Você pode escolhê-los em qualquer lugar onde se possa escolher os modelos do Custom: a página inicial, o menu de modelo de uma sessão, os níveis do Custom, o modelo auxiliar e o modelo de um agente ou app.

[Configurações → Agentes → Modelos](/settings?s=models) tem tudo o que os modelos do Custom precisam. A página tem sete partes, de cima para baixo:

- **Modelo auxiliar**: o modelo para os pequenos trabalhos do app.
- **Níveis**: um modelo para cada tipo de trabalho (veja [Níveis: um modelo para cada tipo de trabalho](#tiers-a-model-for-each-kind-of-job)).
- **Suas assinaturas**: uma linha para o Claude Code, outra para o Codex e outra para o Grok Build, com os modelos que cada um empresta ao Custom. Uma linha diz “Sessão encerrada: entre de novo para usar estes modelos”, com um link para **Contas**, “Não instalado neste computador” ou, para um Grok Build ainda não vinculado, “Ainda não vinculado: entre para usar os modelos dele”, com um botão **Contas**.
- **Nesta máquina**: o que este computador tem e os modelos instalados aqui.
- **Adicionar um modelo do Hugging Face**: pesquise, verifique e instale modelos abertos.
- **OpenRouter**: centenas de modelos com uma única chave, em três grupos: a sua chave, os modelos que você adicionou e uma busca para adicionar mais.
- **Runtimes e endpoints**: Ollama, vLLM, outros servidores compatíveis com OpenAI e um token do Hugging Face.

No menu **Modelo** do Custom, os modelos ficam agrupados em **Suas assinaturas**, **Neste computador** e **Na nuvem**, e cada linha diz por onde ele passa: “Claude Code”, “Codex”, “Grok Build”, “OpenRouter”, “Ollama”, “vLLM” ou o nome de um endpoint. Passe o mouse sobre um modelo para ver onde ele é executado e quanto ele lê de uma vez, por exemplo “OpenRouter · 128K context” ou “vLLM, on this machine · 32K context · starts when used”. As listas se atualizam sozinhas a cada minuto.

## Escolher o modelo auxiliar

O modelo auxiliar faz pequenas tarefas ao lado das suas sessões, fora de qualquer conversa:

- dar um nome a cada nova sessão a partir do seu pedido (o título dela na barra lateral);
- verificar etapas no modo Auto do Custom e julgar as verificações de um objetivo que um revisor precisa considerar verdadeiras (um revisor é um modelo que não fez nenhum do trabalho e, em uma sessão confidencial, é um modelo neste computador);
- organizar a Memória cerca de uma vez por dia, aprendendo com as conversas desde então, e dar títulos às notas do índice com que os agentes começam;
- responder a uma pergunta sobre uma página da web que o navegador tem aberta;
- ler os filtros (sites, datas, tipos de páginas, idiomas) que as palavras de uma busca na web indicam, antes de o Naget Search pesquisar (veja [Como os agentes pesquisam na web](/guide/web#how-agents-search-the-web));
- descrever imagens para um modelo do Custom que não consegue vê-las;
- escrever uma mensagem de commit, a descrição de um pull request e seu guia de leitura, um comando de terminal a partir das suas palavras e o código de desenhos e gráficos;
- resumir uma resposta longa de um subagente do Hydor;
- redigir um app ou uma tarefa agendada a partir de uma sessão;
- o modo de voz Mãos livres.

Abra [Configurações → Agentes → Modelos](/settings?s=models&find=Helper%20model) e clique no menu **Modelo** no grupo **Modelo auxiliar** (o (i) dele lista as pequenas tarefas):

- **Automático** (o padrão): o Claude Haiku pelo Claude Code, ou o Codex quando o Claude Code não consegue responder. Só são consultados os programas nos quais você está conectado: um no qual você não está conectado nunca é iniciado. As contas conectadas que ainda têm uso disponível são consultadas primeiro; uma conta que atingiu o limite de uso passa a pergunta para a próxima (com **Trocar de conta no limite** ativado), e uma conta desconectada é ignorada. Quando nenhum dos dois programas consegue responder, ou você não está conectado a nenhum deles, um dos seus modelos do Custom faz a tarefa (o que o nível **Rápido** do Custom indica, depois **Padrão**, ou, se não houver, o mais barato que você adicionou; os modelos dos seus planos Claude e ChatGPT são ignorados aqui, pois passam pelos mesmos dois programas, mas os modelos de um plano Grok vinculado contam, já que o Grok Build é outro programa). Uma pergunta longa vai primeiro para um modelo que consiga lê-la inteira. Só quando nada conseguiu fazê-la um cartão pede que você entre novamente em um programa que você usou aqui (veja [Quando uma conta está desconectada](#when-an-account-is-signed-out)); se você nunca configurou nenhum dos dois e não adicionou nenhum modelo, o erro diz para adicionar um em [Configurações → Modelos](/settings?s=models) ou configurar o Claude Code ou o Codex. Quando nada responde, o erro diz o motivo de cada um: “You've hit your weekly limit”, um modelo que o seu plano do Codex não oferece…
- Qualquer um dos modelos do Custom, agrupados como no menu **Modelo** do Custom (**Suas assinaturas**, **Neste computador** e **Na nuvem**), com o caminho por onde ele vem (Claude Code, Codex, OpenRouter, Ollama, vLLM ou o nome de um endpoint) e “vê imagens” para os que enxergam. Um modelo do seu plano do Claude, do ChatGPT ou do Grok também pode ser o auxiliar: ele responde pelo Claude Code, pelo Codex ou pelo Grok Build, usando o uso do seu plano.

Pelo Claude Code ou pelo Codex, o Automático não consegue olhar imagens; quando você não está conectado a nenhum dos dois, ele consulta um dos seus modelos do Custom que veja imagens. Se você usa o Custom com um modelo que não vê imagens, escolha um modelo auxiliar que veja imagens, ou o Custom não poderá ter suas imagens descritas.

## Ver o que este computador consegue executar

A seção **Nesta máquina** em [Configurações → Agentes → Modelos](/settings?s=models&find=On%20this%20machine) começa com um resumo deste computador:

- **Gráficos**: as placas de vídeo (GPUs) e a memória delas; em um Mac com Apple silicon, o chip dele (“Apple M3 Max”, cujos gráficos compartilham a memória do computador); ou “No GPU” (os modelos então rodam no processador).
- **Memória e disco**: a memória do computador, total e livre, e o espaço livre do disco com quanto os modelos instalados ocupam.
- **Roda com**: se o **Ollama** e o **vLLM** estão instalados, com as versões, ou um link para instalá-los.
- Com uma placa de vídeo, o tamanho de modelo que cabe: “Fits about 30B parameters at 4-bit on one GPU” (em um Mac: “Fits about 40B parameters at 4-bit”). Parâmetros são uma medida do tamanho de um modelo; 4 bits é uma forma comprimida comum que precisa de cerca de um quarto da memória.

Abaixo dele:

- **Downloads in progress**, cada um com uma barra de progresso, quanto já foi feito e se é para o Ollama ou o vLLM. **Cancelar** interrompe um. Um que falhou ou foi cancelado mostra o motivo, com **Dispensar**.
- **Installed models** (os primeiros, depois **Mostrar tudo**), cada um com seu runtime (Ollama ou vLLM), tamanho, detalhes (como o tamanho e a compressão, para modelos do Ollama), “vê imagens” quando é o caso e se está em execução.
  - Um modelo do vLLM tem **Início** e **Parar**. Ele começa sozinho quando uma sessão o usa pela primeira vez (a primeira inicialização leva um ou dois minutos), na placa de vídeo com mais memória livre (em 8 bits quando não coubesse nela como está), ou dividido entre 2, 4 ou 8 delas quando nenhuma placa sozinha tem espaço para ele (“running on GPUs 1, 2”); em um Mac, no Apple silicon dele. Ele continua em execução, mesmo quando o app reinicia, até você clicar em **Parar**. Se não conseguir iniciar, o motivo aparece abaixo dele.
  - **Remover**, no menu **⋯** do modelo, exclui os arquivos do modelo deste computador, depois que você confirma. Você pode instalá-lo de novo mais tarde.

Quando ainda não há nenhum: “No models here yet: add one from Hugging Face below.”

## Adicionar um modelo do Hugging Face

O Hugging Face é o principal site de modelos abertos. O grupo [Add a model from Hugging Face](/settings?s=models&find=Add%20a%20model%20from%20Hugging%20Face) (sugeridos para este computador, ou pesquisa em todo o site) sugere alguns, pesquisa nele e diz a você, antes de qualquer download, como cada modelo rodaria neste computador.

### Sugeridos para este computador

Antes de você pesquisar, o grupo lista os modelos que o app recomenda e que rodam neste computador, de acordo com o que ele tem:

- **LFM3-VL 2B** (Liquid AI): pequeno e rápido, e lê imagens. Roda em quase qualquer computador.
- **Gemma 4 12B** (Google): um modelo versátil e capaz que lê imagens, para um computador com uma boa placa de vídeo.
- **Flint** (Recursive): feito para agentes de programação, para um Mac com Apple silicon e 32 GB ou mais.
- **GLM-5.3 Flash** (Z.ai): entre os modelos abertos mais fortes, para um servidor com várias placas de vídeo grandes.

Cada um mostra se roda bem ou devagar aqui, como rodaria (“vLLM at 8-bit, on GPU 0”, “vLLM, split across 2 GPUs”, “vLLM, on Apple silicon”), seu tamanho de download e **Instalar**. **Melhor aqui** marca o mais forte que roda bem. Eles rodam com o vLLM por padrão; um computador sem placa de vídeo NVIDIA nem Apple silicon recebe, em vez disso, a versão do menor deles para o Ollama. Um aviso aparece quando o que os executa ainda não está configurado (“vLLM is not set up”, “Ollama is not running”): veja [Conectar o Ollama, o vLLM ou outro endpoint](#connect-ollama-vllm-or-another-endpoint). A linha **2 more for bigger computers** (ou quantos forem) mostra os outros, com o que cada um precisa. O tour de boas-vindas sugere os mesmos.

### Pesquisar e filtrar

1. Digite em **Pesquise no Hugging Face ou cole org/nome**: um nome como `qwen3`, ou o nome completo de um modelo (`org/name`) ou o endereço dele em huggingface.co. Antes de você digitar, ele sugere alguns nomes, ou **ver os mais baixados**.
2. Restrinja a lista com os filtros (você pode combiná-los):
   - **Roda bem aqui**: apenas modelos que rodariam bem neste computador.
   - **GGUF · Ollama**: modelos na forma GGUF, que o Ollama executa.
   - **vLLM**: modelos na forma safetensors, que o vLLM executa em uma placa de vídeo.
   - **Vê imagens**: modelos que também leem imagens.
3. Mude a ordem com o menu à direita: **Mais baixados**, **Em alta**, **Mais curtidos** ou **Mais recentes**.

Você recebe até 40 modelos, os oito primeiros no início e **Mostrar tudo** para o resto. Um modelo que você nomeou por completo aparece primeiro, mesmo quando a pesquisa não o lista, e pressionar Enter o verifica de imediato.

Cada linha mostra o autor e o nome, a forma (**GGUF** ou **vLLM**), **Imagens** se ele vê imagens, **Restrito** se o autor pede que você aceite termos primeiro, o tamanho em parâmetros, downloads nos últimos 30 dias, curtidas e quando mudou pela última vez.

### O primeiro veredito

Abaixo de cada modelo, um rótulo colorido dá um primeiro palpite só a partir do tamanho:

- **Runs well with vLLM** ou **Runs well with Ollama**, com uma velocidade aproximada (“about 40 tokens/s”; um token é um pedaço de palavra): ele cabe na memória da sua placa de vídeo.
- **No processador, devagar** ou **No processador, muito devagar**: ele só cabe na memória do computador, então roda no processador. Só o Ollama consegue fazer isso.
- **Grande demais para este computador**: ele não cabe, ou o download não cabe no disco.
- **At 4-bit with Ollama: runs well…**: o modelo como está armazenado é grande demais, mas a versão comprimida de 4 bits rodaria bem com o Ollama.

Passe o mouse sobre o rótulo para ver os números por trás dele.

### Verificar antes de baixar

Clique em **Verificar** em um modelo para ver exatamente como ele rodaria aqui. O painel mostra o tamanho dele, quanto ele lê de uma vez (o contexto), se ele vê imagens e, depois:

- Para um modelo GGUF: “Runs with Ollama” e cada tamanho disponível (arquivos menores trocam um pouco de qualidade por velocidade e memória), do menor para o maior. Cada linha mostra o veredito, a memória de que precisa, a velocidade aproximada e o tamanho do download, com um botão **Instalar**. Instalar fica desativado enquanto o Ollama não estiver em execução aqui, ou para um tamanho grande demais.
- Para um modelo do vLLM: “Runs with vLLM, which starts it on a GPU when a session uses it”, os mesmos números, observações sobre qual placa de vídeo ele usaria e um botão **Baixar**. Se o vLLM não estiver instalado, ou se o seu vLLM ainda não conseguir executar esse tipo de modelo, isso é informado e, quando existe uma versão GGUF, ele oferece **verificar** para essa.
- Para qualquer outro: “No weights this app can run (safetensors for vLLM, GGUF for Ollama).”

Os números supõem uma conversa de até cerca de 32.000 tokens, o tamanho dado a um modelo neste computador. **Fechar** recolhe o painel.

### Instalar e o que acontece depois

Clique em **Instalar** (Ollama) ou **Baixar** (vLLM). O download aparece em **Nesta máquina** com o progresso. Quando termina, o modelo aparece no menu **Modelo** do Custom. Um download do vLLM que foi interrompido continua de onde parou quando você tenta de novo. Um modelo do vLLM grande demais para qualquer placa de vídeo é armazenado em 8 bits (FP8) ao iniciar, o que reduz pela metade a memória que seus pesos ocupam, com pouca perda (placas da série RTX 30 da NVIDIA e A100 em diante); se ainda assim não couber, ele é dividido entre várias placas, se juntas tiverem espaço.

### Modelos restritos e privados

Alguns autores pedem que você aceite os termos deles primeiro; os modelos deles mostram **Restrito**. Aceite os termos na página do modelo em huggingface.co e depois adicione um token do Hugging Face (veja [Token do Hugging Face](#hugging-face-token)). Modelos privados também precisam do token.

## Usar modelos pelo OpenRouter

O OpenRouter (openrouter.ai) dá a você centenas de modelos de muitos autores por uma única chave, pagos por uso.

### Adicionar sua chave

1. Obtenha uma chave em openrouter.ai (os links da seção levam até lá).
2. Em [Configurações → Agentes → Modelos](/settings?s=models&find=OpenRouter), clique em **Adicionar chave** na linha **Sua chave do OpenRouter**, cole-a em **Sua chave do OpenRouter: sk-or-…** na caixa de diálogo e clique em **Salvar**.

A linha então mostra **Conectado ao OpenRouter** com o início e o fim da sua chave. **Remover chave**, no menu **⋯** dela, faz o app esquecer a chave. A chave fica no servidor e nunca é mostrada de novo.

Você também pode adicioná-la quando ela for necessária pela primeira vez: um agente que vai criar uma imagem, um desenho, um vídeo ou um som sem ela pede a chave em um cartão na conversa ([Quando um agente precisa da chave do OpenRouter](/guide/documents-voice#when-an-agent-needs-the-openrouter-key)), e as ferramentas de IA dos editores pedem na caixa de diálogo delas. De qualquer modo, ela fica guardada aqui.

### Modelos sugeridos

Antes de você pesquisar, **Sugeridos**, no grupo **Adicionar modelos do OpenRouter**, lista quatro modelos para o Custom, cada um com o motivo: **GPT-6 Luna** (Fast and cheap), **Grok 4.7** (Good, with fewer refusals), **GPT-6.1 Sol** (Better) e **Claude Opus 5.5** (Best overall). **Adicionar** coloca um nos seletores. Para imagens, músicas, vozes e vídeos, as escolhas do app são Seedream 5.0 Pro (e Flash, mais rápido e mais barato), Lyria 3 Pro, Seed Audio 1.0 e Seedance 2.5: veja [Configurações → Recursos → Imagens, vídeo e áudio](/settings?s=images).

### Pesquisar no catálogo

No mesmo grupo, digite em **Pesquisar no OpenRouter: deepseek, qwen, claude…**, ou clique em um dos nomes sugeridos, ou em **ver os mais recentes**. Filtros:

- **Chamadas de ferramentas**: modelos que chamam ferramentas de forma nativa, do jeito que o Custom as usa melhor (Melhor correspondência coloca esses primeiro).
- **Vê imagens**
- **Raciocínio**: modelos que pensam antes de responder.
- **Livre**

O menu à direita ordena os resultados: **Melhor correspondência** (enquanto você pesquisa por nome), **Mais recentes**, **Mais barato** ou **Maior contexto**. Você recebe até 50 modelos, os oito primeiros no início e **Mostrar tudo** para o resto.

Cada modelo mostra o autor, o nome e os rótulos: **Mais recente** (sempre a versão mais nova do autor), **Nova** (listada nas últimas três semanas), **Livre**, **Raciocínio**, **Imagens** e **Sem ferramentas nativas** (o Custom então descreve as ferramentas dele nas instruções e lê as chamadas a partir do texto). Abaixo: quanto ele lê de uma vez (“128K context”), a resposta mais longa (“16K out”), o preço por milhão de tokens de entrada e saída, o mês em que foi listado, uma breve descrição e o nome dele no OpenRouter.

### Adicionar modelos aos seletores

Clique em **Adicionar** em um modelo. A linha dele então diz **Adicionado**, e o modelo aparece no grupo **Seus modelos do OpenRouter** (“In the model pickers”) acima da pesquisa e no menu **Modelo** do Custom. Clique no × em um deles para tirá-lo dos menus. Até você adicionar pelo menos um, o OpenRouter não oferece nenhum modelo (“Add at least one model to use OpenRouter.”).

### Esforço nos modelos do OpenRouter

Um modelo que raciocina oferece, no menu **Esforço**, os níveis de esforço que o OpenRouter lista para ele, entre **Nenhum** (sem raciocínio), **Minimalista**, **Baixo**, **Médio**, **Alto**, **Xhigh** e **Máximo**. O Custom pede o esforço médio enquanto **Padrão** está selecionado e, caso contrário, o esforço que você escolher. Um modelo cujos níveis não incluem o médio mantém o próprio padrão, e um modelo que não lista nenhum não tem a configuração **Esforço** e recebe o pedido de esforço médio.

## Conectar o Ollama, o vLLM ou outro endpoint

O grupo **Runtimes e endpoints** conecta os programas que executam modelos. Abra-o em [Configurações → Agentes → Modelos](/settings?s=models&find=Runtimes%20and%20endpoints).

### Ollama

O Ollama é um programa gratuito que executa modelos no seu computador, na placa de vídeo ou no processador. A linha dele mostra "em execução" com a versão, ou "não está em execução neste endereço" com um link **Instalar o Ollama**. O endereço dele é `http://127.0.0.1:11434`, a menos que você o mude: digite outro no campo, e **Salvar** aparece ao lado. Todos os modelos desse Ollama aparecem na lista de modelos do Custom, inclusive os que você baixou fora do app.

### vLLM

O vLLM é um servidor rápido para modelos em placas de vídeo NVIDIA, e é a forma como os modelos do Hugging Face são executados aqui por padrão. Um modelo grande demais para uma placa roda nele em 8 bits, ou dividido entre 2, 4 ou 8 placas. No Mac, o vLLM roda em chips Apple silicon com o plugin Metal (vllm-metal). O app o encontra sozinho no PATH ou em um ambiente conda ou venv, e mostra a versão e onde ele está. Se aparecer "não encontrado (pip install vllm), ou informe o comando dele", instale-o, ou digite o caminho completo do comando `vllm` no campo e clique em **Salvar** (o botão aparece quando você digita). Deixe o campo vazio para o app procurar sozinho.

### Outros endpoints compatíveis com a OpenAI

Muitos programas e serviços respondem da mesma forma que a API da OpenAI: LM Studio, o servidor do llama.cpp, outros provedores. Para adicionar um:

1. Clique em **Adicionar endpoint**, ao lado do título do grupo.
2. Na janela, digite um **Nome**, o endereço dele (como `http://localhost:1234/v1`) e uma **Chave (opcional)**.
3. Clique em **Adicionar**.

O endpoint aparece como uma linha com o endereço e a quantidade de modelos que oferece. Os modelos dele aparecem na lista do Custom como "modelo (nome)". O × o remove. Adicionar outro endpoint com o mesmo nome substitui o primeiro.

Clique em **Definir o que cada modelo pode fazer**, abaixo da linha, para ver os modelos, cada um com duas opções: **Vê imagens** e **Esforço de raciocínio**. Cada uma pode ser **Automático**, **Sim** ou **Não**. Um modelo que raciocina tem uma terceira, **Níveis de esforço**. Um modelo que vê imagens recebe capturas de tela e imagens como imagens, enquanto um modelo que não vê recebe uma descrição delas (veja [Imagens para modelos que não enxergam](/guide/custom#images-for-models-that-dont-see)); um modelo que raciocina oferece seus níveis no menu **Esforço** (Low, Medium e High, a menos que você defina outros), e o Custom envia o que você escolher como `reasoning_effort`, a configuração que os servidores compatíveis com a OpenAI aceitam (nada é enviado enquanto **Padrão** estiver selecionado). **Automático** segue o que o endpoint informa sobre o modelo, e o menu mostra o que é: os servidores que descrevem seus modelos (no estilo do OpenRouter, da Mistral e de outros) informam isso junto com a lista de modelos, e, no caso de um gateway LiteLLM, o Hydor também consulta as informações dos modelos, com a mesma chave. Um endpoint que não informa nada conta como não: defina **Sim** para os modelos que você sabe que veem imagens ou raciocinam. O que você definir é mantido quando você adicionar o endpoint novamente.

Para alterar os níveis de um modelo, clique em **Níveis de esforço** ao lado dele. Marque os que ele aceita entre `none`, `minimal`, `low`, `medium`, `high`, `xhigh` e `max`, ou digite em **Outro nível** outro que o endpoint aceite e clique em **Adicionar** (uma só palavra; pelo menos um nível continua marcado). **Usar low, medium e high** restaura os três habituais. Quem define quais níveis um modelo aceita é o servidor dele: se ele recusar um, o Custom envia a solicitação de novo sem o nível, e o modelo é executado com o padrão dele.

Uma [sessão confidencial](/guide/sessions#keep-a-session-confidential) pode usar um endpoint cujo endereço seja este computador ou a sua rede privada: `localhost`, `127.0.0.1`, `::1`, `10.…`, `192.168.…`, `172.16.…` a `172.31.…`, ou um nome terminado em `.local`. Qualquer outro endereço conta como online, mesmo que leve ao seu próprio servidor: use o endereço privado dele. O mesmo vale para o endereço do Ollama, e os modelos em nuvem do Ollama (cujos nomes terminam em "cloud") sempre contam como online.

### Token do Hugging Face

Um [token do Hugging Face](/settings?s=models&find=Hugging%20Face%20token) permite que o app baixe modelos com acesso restrito ou privados (a linha diz "Somente para modelos restritos ou privados"). Crie um nas configurações da sua conta do Hugging Face, clique em **Adicionar token**, cole-o na janela (ele começa com `hf_`) e clique em **Salvar**. A linha então mostra o início e o fim dele, com **Remover token** no menu **⋯**.

## Pergunte a um agente

- "Quais programas de agentes estão instalados aqui? Instale o Gemini CLI."
- "O Claude Code e o Codex estão atualizados? Atualize os dois agora."
- "Adicione o OpenCode aos meus agentes."
- "Onde eu vinculo a minha assinatura do Grok ao Hydor?"
- "Mostre como vincular o meu plano Google AI Pro pelo Antigravity CLI."
- "O Antigravity CLI está instalado aqui, e eu já entrei nele?"
- "Por que uma tarefa agendada não pode usar o Antigravity CLI?"
- "Deixe o Antigravity CLI revisar esta alteração."
- "Quais modelos Rápido, Padrão, Melhor e Máximo significam para o Antigravity CLI e o Grok Build?"
- "Adicione uma segunda conta do Grok para o trabalho e comece a minha próxima sessão nela."
- "Qual das minhas contas Claude tem mais uso disponível?"
- "Deixe o Hydor escolher de novo a conta das minhas novas sessões do Claude Code."
- "Comece a minha próxima sessão do Grok com esforço xhigh."
- "Ofereça os níveis de esforço low, high e xhigh para o modelo gpt do meu endpoint de gateway."
- "Quanto do meu plano do Grok ainda resta nesta semana?"
- "Use todas as minhas contas do Grok: quando uma atingir o limite, continue com outra."
- "Adicione o Gemini CLI e o Goose aos meus agentes e diga o que ainda preciso instalar."
- "Encontre no Hugging Face um modelo que rode bem neste computador e veja imagens, verifique-o e instale o melhor tamanho."
- "Adicione o modelo DeepSeek mais recente do OpenRouter aos meus modelos." (depois de configurar a sua chave do OpenRouter)
- "Faça do modelo auxiliar um que veja imagens."
- "Use o Sonnet do meu plano Claude em uma sessão do Custom e mostre quanto isso custa."
- "Quais dos meus planos emprestam os modelos deles ao Custom? Torne o modelo mais novo do meu plano Grok o auxiliar."
- "Pare o modelo vLLM que está em execução, para liberar a placa de vídeo."
- "Use todas as minhas contas do Claude: quando uma atingir o limite, continue com outra."
- "Quando todas as minhas contas do Claude acabarem, continue com o meu crédito da API."
- "Qual modelo cada nível usa no Claude Code e no Codex? Faça o Máximo significar Opus no Claude Code."
- "Quais modelos os níveis do Custom usam, e por que o Melhor está vazio?"
- "Por que o Hydor pede que eu entre no Claude Code de novo?"
- "A minha conta do Claude Code foi desconectada: quais das minhas sessões estão esperando por ela, e elas podem continuar com outra conta?"
- "O Claude Code parou por um erro de cobrança. Esta sessão pode continuar com outra das minhas assinaturas do Claude?"
- "Coloque minha sessão do Antigravity CLI em Ignorar."
- "Verifique se todos os agentes que instalei ainda funcionam como o Hydor espera e me diga antes quanto custa."
- "Qual dos meus programas de agentes difere do que o Hydor espera, segundo a última verificação?"
- "Execute as verificações dos agentes toda segunda-feira às 3 da manhã, só quando algo tiver sido atualizado."
- "Deixe o Goose de fora das verificações dos agentes."
