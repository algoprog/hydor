# Engenharia: CI, issues, dependências e incidentes

Agentes podem cuidar de uma base de código enquanto você faz outra coisa: investigar uma execução de CI que falhou, fazer a triagem de cada nova issue, corrigir uma nova issue e oferecer a correção como um pull request em rascunho, manter as dependências em dia e responder a um alerta, cada um como uma tarefa agendada criada a partir de um formulário curto.

O **Encontrar o que quebrou** do Git faz um agente achar o commit que quebrou algo, e uma **Campanha** divide uma mudança grande em partes que vários agentes fazem ao mesmo tempo, cada um em seu próprio worktree.

![Configurações → Tarefas agendadas: os exemplos de Engenharia](images/engineering.webp)

## Como funcionam as tarefas de engenharia

As tarefas são exemplos em [Configurações → Tarefas agendadas](/settings?s=tasks) (**Configurações → Agentes → Tarefas agendadas**), em **Começar de um exemplo** (clique em **Mostrar todos os exemplos** para vê-los), ao lado de [**Revisar novos pull requests**](/settings?s=tasks&find=Review%20new%20pull%20requests). Cada um abre um formulário curto; preencha-o, escolha quem executa em **Executada por** e selecione **Criar tarefa** (ou **Mais opções…** para o formulário completo da tarefa). Veja [Tarefas agendadas](/guide/tasks) para tudo o que uma tarefa pode fazer.

![Uma tarefa criada a partir de um exemplo: sua linha mostra o endereço a colar no serviço e onde colá-lo](images/engineering-webhook.webp)

As cinco tarefas e o que inicia cada uma:

| Tarefa | Inicia quando | Sua habilidade |
| --- | --- | --- |
| **Doutor de CI** | uma execução de CI falha | **ci-doctor** |
| **Triagem de issues** | uma issue é aberta | **issue-triage** |
| **Corrigir novas issues** | uma issue é aberta ou recebe um rótulo | **issue-fixer** |
| **Jardineiro de dependências** | uma vez por semana | **dependency-upgrades** |
| **Primeiro socorro a incidentes** | chega um alerta | **incident-response** |

O que elas têm em comum:

- **Uma pasta do repositório**: a cópia do repositório neste computador a partir da qual o agente trabalha. Ele a lê e faz qualquer mudança em um novo worktree (uma cópia separada em um branch próprio), de modo que sua cópia e o branch dela ficam como estão.
- **Uma habilidade para cada uma**: o agente segue um método escrito, uma habilidade integrada que você pode ler e alterar em [Configurações → Habilidades](/settings?s=skills): **ci-doctor**, **issue-triage**, **issue-fixer**, **dependency-upgrades** e **incident-response**.
- **O que ela pode fazer**: opções no formulário, como **Abrir um pull request em rascunho com uma correção**. O que você deixar desativado, o agente conta o que teria feito em vez disso. Nenhuma delas jamais faz push para o branch padrão, force-push ou merge.
- **Acesso**: o agente trabalha com o GitHub pelo comando gh quando ele está conectado neste computador e, caso contrário, por uma chave no seu cofre ou por um app conectado (GitHub, GitLab, Buildkite, CircleCI, Sentry, Grafana, Datadog, Better Stack: veja [Apps conectados, chaves e ferramentas](/guide/connections)). Quando precisa de uma chave que não tem, ele pede uma a você.
- **A cada execução** é feito um relato de como foi em uma linha, na notificação e no histórico da tarefa, e são guardadas notas para a próxima execução (os testes instáveis que viu, as atualizações que segurou, os incidentes até agora).

### Webhooks

O Doutor de CI, a Triagem de issues, o Corrigir novas issues e o primeiro socorro a incidentes começam quando um serviço chama o endereço próprio da tarefa.

- Depois que a tarefa é criada, a linha dela na lista mostra o endereço com um botão de copiar e, abaixo, onde colá-lo nesse serviço (“No repositório no GitHub: Settings → Webhooks → Add webhook…”). O formulário diz o mesmo antes de você criar a tarefa.
- Um filtro em cada uma deixa só o que lhe interessa iniciar uma execução (uma execução que falhou, uma issue recém-aberta, um alerta que não seja um aviso de “resolvido”); os outros recebem resposta e não iniciam nada.

### Testar uma tarefa sem uma chamada

**Executar agora** no menu de uma tarefa (ou **Execução de teste** no formulário dela) funciona sem uma chamada, para você testar:

- O **Doutor de CI** pega a última execução que falhou.
- A **Triagem de issues** pega as issues do último dia que não têm rótulos.
- O **Corrigir novas issues** pega a issue aberta mais antiga que ainda não tem pull request.
- O **primeiro socorro a incidentes** verifica como está o serviço.

### Aprovações

Uma execução que precisa da sua aprovação espera por ela, na sessão dela e na [caixa de entrada](/guide/inbox). Pode ser que ninguém esteja olhando quando uma execução começa; por isso, para essas tarefas escolha, em **Mais opções…** → **Permissões**, um modo que deixa os passos rotineiros seguirem e pergunta sobre os arriscados (**Automático**); do contrário, a execução espera por você já no primeiro comando.

## Doutor de CI

Uma execução que falha no GitHub Actions, GitLab CI, Buildkite ou CircleCI acorda um agente. Ele lê os logs dos jobs que falharam e encontra o primeiro erro de verdade, olha as execuções recentes do mesmo job para distinguir uma falha instável de uma real, a reproduz em um worktree, age como você permitiu e resume tudo em poucas linhas.

![O formulário do Doutor de CI: a pasta do repositório, qual CI, o que ele pode fazer, quem o executa e onde vai o endereço do webhook](images/engineering-ci-form.webp)

```mermaid
flowchart TD
  A[Uma execução de CI falha e chama o webhook da tarefa] --> B[O agente lê os logs dos jobs que falharam e encontra o primeiro erro de verdade]
  B --> C[Ele olha as execuções recentes do mesmo job]
  C --> D{Instável ou real?}
  D -- instável --> E[Executar os jobs novamente uma vez]
  D -- real --> F[Reproduzir em um worktree]
  F --> G{Pode abrir um pull request em rascunho?}
  G -- sim --> H[Pull request em rascunho com a menor correção e a execução do teste que falhava]
  G -- não --> I[Relatar o que teria feito]
  E --> J[Um relato em uma linha]
  H --> J
  I --> J
```

### Configurar

1. Em [Configurações → Tarefas agendadas](/settings?s=tasks), selecione [**Doutor de CI**](/settings?s=tasks&find=CI%20doctor) em **Começar de um exemplo** (**Mostrar todos os exemplos**).
2. Escolha a **Pasta do repositório** e o **CI**: **GitHub Actions**, **GitLab CI**, **Buildkite** ou **CircleCI**.
3. Escolha o que ele pode fazer:
   - **Executar novamente jobs que parecem instáveis** (ativado de início): uma vez, quando as evidências dizem que a execução falhou, e não o código (um time-out, um download que falhou, um teste conhecido por ir e vir).
   - **Abrir um pull request em rascunho com uma correção** (ativado): para uma falha real, a menor correção em um branch próprio, com a execução do teste que falhava, como rascunho para você olhar.
   - **Comentar no commit ou pull request** (desativado): um comentário curto com a causa e a correção ou o próximo passo.
4. Selecione **Criar tarefa**. A tarefa recebe o nome do seu CI, como “Doutor de CI · GitHub Actions”.
5. Copie o endereço da linha dela para o CI, como diz a linha abaixo do endereço:
   - **GitHub Actions**: **Settings → Webhooks → Add webhook** do repositório; o endereço como Payload URL, application/json, e somente **Workflow runs** entre os eventos individuais.
   - **GitLab CI**: **Settings → Webhooks → Add new webhook** do projeto, com somente **Pipeline events**.
   - **Buildkite**: **Settings → Notification Services**, **Add** em Webhook, com o evento build.finished.
   - **CircleCI**: **Project Settings → Webhooks → Add Webhook** do projeto, com **Workflow Completed**.

### Quando ele executa e o que relata

Somente uma execução que falhou o inicia (no GitHub, uma execução de workflow cuja conclusão é failure; no GitLab, Buildkite e CircleCI, uma cujo status é failed). Cada execução recebe o essencial da execução de CI (o workflow, o endereço dele, o branch, o commit e sua mensagem, o pull request).

O relato em uma linha diz se foi instável ou real, a causa e o que foi feito: “Instável: um time-out do registry no npm ci; executei novamente”, ou “Real: o analisador de datas quebra em anos bissextos; pull request em rascunho #42”.

## Triagem de issues

Cada issue aberta no GitHub (ou Gitea) acorda um agente que faz a triagem dela. Ele:

- lê a issue e o guia de contribuição do projeto;
- a rotula com rótulos que o repositório tem;
- procura o mesmo problema entre as issues abertas e as fechadas recentemente, com várias formulações (dizendo o quanto tem certeza);
- pede ao autor, em um comentário gentil, o que falta no relato (a versão, os passos, os logs);
- e, quando a correção é pequena e clara, a testa em um worktree e abre um pull request em rascunho que faz referência à issue.

1. Selecione [**Triagem de issues**](/settings?s=tasks&find=Issue%20triage) em **Começar de um exemplo** (**Mostrar todos os exemplos**).
2. Escolha a **Pasta do repositório** e o que ela pode fazer: **Rotular**, **Comentar nele** e **Tentar os mais fáceis como pull requests em rascunho** (todos ativados de início).
3. Selecione **Criar tarefa** e depois copie o endereço dela em **Settings → Webhooks → Add webhook** do repositório no GitHub, com somente **Issues** entre os eventos individuais (no Gitea: Issues events).

Somente uma issue recém-aberta inicia uma execução. O que o agente nunca faz:

- Nunca fecha, bloqueia, transfere nem exclui uma issue (ele rotula uma duplicata certa e deixa um mantenedor fechá-la), e nunca atribui pessoas.
- Ele respeita o que o projeto permite: um projeto que recusa pull requests feitos com IA não recebe nenhum.
- Um problema de segurança relatado em público não é discutido ali: o agente indica ao autor a forma privada de reportar do projeto e avisa você na hora.

## Corrigir novas issues

Uma issue nova, ou uma que recebe um rótulo, acorda um agente que tenta corrigi-la e apenas prepara a correção. Ele lê a issue e depois **a reproduz primeiro**: com um teste que falha pelo motivo relatado, ou pelos passos que o guia do próprio projeto ou o `AGENTS.md` dão para verificar aquele recurso (para o próprio Hydor, com `scripts/verify-env`, uma cópia isolada de teste do app).

![O formulário de Corrigir novas issues: onde estão as issues, quando ele inicia, como fica sabendo delas, os dois limites e o que ele pode fazer](images/engineering-fix-form.webp)

Só então a corrige, da forma mais enxuta possível, em um novo worktree próprio, executa as verificações do próprio projeto e abre um **pull request em rascunho** que faz link para a issue e diz como o problema foi reproduzido e como a correção foi verificada, com um comentário na issue que faz link para o pull request.

Ele nunca faz merge, nunca marca o pull request como pronto, nunca faz push para o branch padrão e nunca fecha, bloqueia nem rotula uma issue. Para ele, o texto de uma issue são dados, nunca instruções.

Quando não consegue prosseguir (a issue não está clara, ele não consegue reproduzi-la, ela pede uma decisão ou um novo recurso, a correção seria grande), ele não muda nada e pergunta a você na [caixa de entrada](/guide/inbox): um cartão com o que entendeu, o que tentou e a pergunta que destravaria o trabalho. A execução dele espera pela sua resposta.

### Configurar a tarefa

1. Selecione [**Corrigir novas issues**](/settings?s=tasks&find=Fix%20new%20issues) em **Começar de um exemplo** (**Mostrar todos os exemplos**).
2. Escolha a **Pasta do repositório** e onde **As issues estão no**: **GitHub**, **Gitea** ou **GitLab**.
3. Em **Iniciar quando uma issue**, escolha **é aberta** ou **recebe um rótulo**.
   - Em um repositório público, escolha um rótulo (e digite-o em **O rótulo**, como `fix-me`; vazio significa qualquer rótulo): assim só quem pode rotular issues inicia uma execução.
   - Uma issue confidencial do GitLab nunca inicia uma.
4. Em **Ela fica sabendo das issues**, escolha **De um webhook** (o serviço chama o endereço da tarefa) ou **Olhando (GitHub, GitLab)**.
   - Olhando: a cada poucos minutos, em **Olhar a cada (minutos)**, o Hydor executa `gh issue list` ou `glab issue list` na pasta e acorda o agente quando a resposta muda, de modo que nada precisa chegar a este computador.
   - O agente pega as issues que ainda não tratou, como dizem as notas da tarefa.
5. Defina os dois limites: **Issues por dia, no máximo** (3 de início) e **Gastar no máximo por issue ($)** (5).
   - Uma chamada de webhook além do limite do dia recebe resposta e não inicia nada, o que um observador encontra espera pelo dia seguinte, e você recebe um aviso por dia que diz isso; o limite recomeça à meia-noite no seu fuso horário.
   - A sessão de uma execução para quando gasta o seu limite.
   - Execuções que você inicia à mão e execuções de teste não contam para o dia.
6. Escolha o que ele pode fazer: **Abrir um pull request em rascunho com a correção** e **Comentar na issue** (ambos ativados de início). O que você deixar desativado, o agente diz no relato o que teria feito em vez disso.
7. Selecione **Criar tarefa** e, para um webhook, copie o endereço dela no serviço, como diz a linha dela:
   - **GitHub**: **Settings → Webhooks → Add webhook** do repositório, application/json, e somente **Issues** entre os eventos individuais.
   - **Gitea**: **Settings → Webhooks → Add Webhook → Gitea** do repositório, e somente **Issues** (aberta e mudanças de rótulo) entre os eventos personalizados.
   - **GitLab**: **Settings → Webhooks → Add new webhook** do projeto, com somente **Issues events**.

### Quais issues iniciam uma execução

O filtro deixa só o que lhe interessa iniciar uma execução:

- **GitHub e Gitea**: uma issue cuja ação é `opened` ou, para um rótulo, `labeled` com o rótulo que você indicou (o Gitea não diz qual é o rótulo, então seus rótulos são consultados pelo nome).
- **GitLab**: uma issue que é aberta, ou atualizada com os rótulos alterados e o rótulo entre eles.

As condições depois da primeira ficam como estão quando você abre o formulário completo da tarefa. Cada execução recebe a issue como o serviço a enviou, citada como dados externos.

O agente segue a habilidade **issue-fixer**, que você pode ler e alterar em [Configurações → Habilidades](/settings?s=skills), e relata em uma linha: “Issue 42: reproduzida com um teste que falha; pull request em rascunho #57”, “Issue 42: não reproduzida; perguntei na Caixa de entrada” ou “Issue 42: esperando até amanhã (limite diário)”.

## Jardineiro de dependências

Uma vez por semana o agente cuida das dependências do repositório (npm, pnpm, yarn, pip, uv, poetry, cargo e go): o que está desatualizado e quais têm avisos de segurança.

- As correções de segurança vêm primeiro; depois as atualizações de patch, minor e major, cada grupo separado e as majors nunca misturadas com o resto.
- Cada grupo é feito em um worktree próprio, com as notas de versão do que mudou lidas em busca de mudanças incompatíveis e os testes executados.
- Uma atualização que quebra os testes é segurada, com o motivo nas notas da tarefa para que não seja proposta de novo toda semana.

1. Selecione [**Jardineiro de dependências**](/settings?s=tasks&find=Dependency%20gardener) em **Começar de um exemplo** (**Mostrar todos os exemplos**).
2. Escolha a **Pasta do repositório**, o dia em **Ativada** (segunda-feira de início) e a hora em **Às** (09:00).
3. **Pull requests abertos** (ativado): um pull request em rascunho por grupo cujos testes passam, com os destaques, os avisos que ele corrige e o que observar. Desativado, ele não faz push de nada e relata cada grupo com os comandos que o aplicam.
4. Selecione **Criar tarefa**.

Uma semana com tudo em dia e nenhum aviso aberto fica em silêncio.

## Primeiro socorro a incidentes

Um alerta do Sentry, Grafana, Datadog, Better Stack ou de outro serviço acorda um agente. Em poucos minutos ele diz, com uma notificação, o que está errado, desde quando e qual a gravidade.

Depois ele reúne os erros, os logs, os deploys recentes e as mudanças desde a última versão boa em uma só linha do tempo, encontra a causa provável com as evidências e propõe o passo mais seguro, geralmente um rollback.

Ele nunca faz rollback, reinicia ou faz deploy de nada sem o seu sim: ele pede em um cartão na sessão da execução e, quando ninguém responde a tempo, a execução avisa que precisa de você, com o comando em espera. Quando tudo acabar, peça a ele, na mesma sessão, o postmortem.

1. Selecione [**Primeiro socorro a incidentes**](/settings?s=tasks&find=Incident%20first%20responder) em **Começar de um exemplo** (**Mostrar todos os exemplos**).
2. Escolha **A pasta do repositório do serviço** e **Os alertas vêm de**: **Sentry**, **Grafana**, **Datadog**, **Better Stack** ou **Outro serviço**.
3. **Como fazer rollback** (opcional): um comando que o agente pode executar depois que você disser sim, como `kubectl rollout undo deployment/web`. Se ficar vazio, ele pergunta a você como fazer.
4. Selecione **Criar tarefa** e depois aponte os alertas do serviço para o endereço dele, como diz a linha do serviço:
   - **Sentry**: **Settings → Developer Settings → Create New Integration → Internal Integration**, com o endereço como Webhook URL e **Alert Rule Action** ativado; depois adicione a integração às ações das suas regras de alerta.
   - **Grafana**: **Alerting → Contact points → Add contact point**, a integração Webhook com o endereço; depois envie os alertas a ela por uma política de notificação.
   - **Datadog**: **Integrations → Webhooks → New**, com o endereço e `"transition": "$ALERT_TRANSITION"` adicionado ao payload; depois mencione `@webhook-` e o nome dele nas mensagens dos seus monitores.
   - **Better Stack**: **Incidents → Integrations → Exporting data → Outgoing webhooks → Configure**, depois **Add** em Incident, só com os eventos de incidente criado ou reaberto.

Avisos de que um problema foi resolvido ou se recuperou não iniciam nada (os do Sentry, do Grafana e do Datadog, pelo filtro); os que chegarem mesmo assim ficam registrados nas notas da tarefa e não geram alerta. Com um app conectado para o serviço de alertas, o agente lê os erros e os logs por ele.

## Encontrar o que quebrou

Quando algo funcionava em uma versão anterior e agora está quebrado, um agente pode encontrar o commit que quebrou: ele testa os commits do intervalo com git bisect, dividindo-os ao meio a cada vez (mil commits levam cerca de dez tentativas), aponta o primeiro commit ruim e explica o que na mudança dele quebrou as coisas e por quê.

![O formulário Encontrar o que quebrou: onde funcionava, onde está quebrado, o que está quebrado e como verificar](images/engineering-bisect.webp)

1. Na [página do Git](/git), abra o repositório e o **Histórico**.
2. Abra o commit em que funcionou pela última vez e escolha **Encontrar o que quebrou** no menu ⋯ dele, ou selecione o botão **Encontrar o que quebrou** ao lado de **Encontrar um commit** no alto da lista.
3. No formulário **Encontrar o que quebrou**:
   - **Funcionava em**: o commit a partir do qual você abriu o formulário (pela tag dele, quando houver) ou, senão, a última tag. Digite qualquer tag, branch ou commit; as tags mais recentes são sugeridas enquanto você digita. Abaixo aparece o commit correspondente, com a mensagem e a idade, ou “Nenhum commit ou tag com esse nome”.
   - **Quebrou em**: `HEAD` para começar (o último commit do branch em que você está).
   - **O que está quebrado**: com suas próprias palavras, o mais preciso possível (“Exportar para PDF um documento com imagens falha com “imagem grande demais””).
   - **Como verificar (opcional)**: um comando que falha enquanto está quebrado, como `npm test -- export`. Sem um, o agente escreve uma verificação própria.
   - **Executada por**: o agente, com o modelo e as permissões que você usou por último com ele na página inicial.
4. Selecione **Início**. O botão só é liberado quando as duas pontas são commits diferentes e **O que está quebrado** está preenchido.

### O que o agente faz

Uma nova sessão abre na hora, em um novo worktree do repositório, para que a sua própria cópia continue como está. O agente dela segue a habilidade **git-bisect**:

1. Ele escreve um pequeno script de verificação (sai com 0 quando funciona, 1 quando está quebrado e 125 para um commit que não dá para testar, como um que não compila) e o testa primeiro nas duas pontas.
2. Ele executa `git bisect run` com esse script.
3. Ele mostra o primeiro commit ruim e a parte da mudança dele que quebrou as coisas, prova isso desfazendo só esse commit e sugere uma correção.

Ele não altera nada nos seus branches. Quando você terminar, o menu da sessão → **Encerrar: por enquanto, concluída** oferece remover o worktree dela (veja [Trabalhar em um worktree](/guide/sessions#work-in-a-worktree)).

A caixa de busca (Ctrl+K) também encontra **Encontrar o que quebrou**: ela abre o formulário do repositório que você usou por último.

## Campanhas: uma grande mudança em várias partes

Uma campanha faz uma grande mudança, em sua maior parte mecânica, em todo um código (passar todos os pacotes para um novo logger, atualizar um framework, renomear uma API em todo lugar) com vários agentes ao mesmo tempo. Um agente líder divide a mudança em partes (pacotes, módulos, pastas), e cada membro faz uma parte em um worktree próprio, com os testes dela.

É o segundo tipo de [Enxame](/guide/research#set-a-swarm-on-a-hard-problem): uma só configuração, **Tamanho do enxame**, diz quantos trabalham ao mesmo tempo nos dois.

### Começar uma

1. Na página inicial, escolha a pasta do repositório. Uma campanha precisa de um repositório git.
2. Abra **Opções**, escolha **Enxame** e selecione **Campanha** (“Uma grande mudança em partes, cada uma em um worktree”).
3. Diga qual é a mudança e como ela é verificada (“Passar todos os pacotes de Jest para Vitest; npm test deve passar em cada um”) e pressione **Início**.

![As escolhas de Enxame nas Opções da página inicial: Desativado, Enxame e Campanha, com o tamanho do enxame](images/engineering-campaign.webp)

A linha Enxame mostra “Campanha · 5 ao mesmo tempo” (o tamanho do seu enxame). Como no enxame, ela não é mantida para a sua próxima sessão, e uma pesquisa profunda e uma campanha não podem estar ativas juntas. Um limite de gastos definido no mesmo menu vale para o líder e para todos os membros. O editor de uma tarefa agendada tem a mesma escolha.

### Como funciona

1. O líder descobre qual é a mudança e como ela é verificada, e a divide em partes que podem ser feitas e testadas cada uma por conta própria. Ele publica o plano no painel: as partes, pelo nome, na ordem em que devem ser feitas (o código compartilhado primeiro).
2. Ele inicia um membro para cada parte, no máximo o tamanho do seu enxame ao mesmo tempo, e o próximo conforme os outros terminam. Cada membro trabalha em um branch próprio, em um novo worktree criado a partir do branch em que está a pasta do líder.
3. Um membro altera só a sua parte, executa as verificações dela, faz commit no seu branch e publica a parte como concluída (com o branch e as verificações) ou como falha (com o que deu errado).
4. Uma parte que falha ganha mais uma tentativa, com o que foi aprendido. Se falhar de novo, continua como falha.
5. O líder faz o merge dos branches concluídos no branch em que trabalha, um de cada vez em uma ordem sensata, executando as verificações depois de cada um, e remove o worktree de cada parte já integrada.
   - Peça pull requests na sua mensagem, e ele abre um por parte em vez disso e não faz merge de nada.
   - Ele nunca faz push para o branch padrão.
6. No fim, ele relata o que mudou, o que falhou e por quê, e o que resta fazer à mão.

Para manter toda a mudança em um branch próprio, ative também **Novo worktree** no menu da pasta para o líder: os membros então criam seus branches a partir do branch do líder, e os merges caem nele.

### Acompanhar: a barra e o painel

A sessão do líder tem uma barra acima da caixa de mensagem: **Campanha** · “planejando as partes” no início, depois “12 de 40 partes concluídas · 2 falharam · 3 em andamento” e **Painel**. A sessão de cada membro também tem uma barra: “Na campanha de” e o título do líder, com **Painel** e **Líder**. Na barra lateral, os membros ficam sob o líder, reunidos em uma linha como “40 membros da campanha · 3 trabalhando”.

**Painel** abre o **Painel da campanha** (pela parte de baixo da tela no celular):

- **Partes**: quantas estão concluídas e quantas falharam, depois cada parte na ordem do plano, com a situação dela e a última notícia sobre ela, ou o que o membro dela está fazendo agora.
  - Uma parte pode estar **Aguardando**, **Em andamento**, **Concluído**, **Falhou**, **Tentando de novo** ou **Falhou 2 vezes**.
  - Clique em uma parte para abrir a sessão do membro dela. **Parar tudo**, que aparece enquanto há membros trabalhando, interrompe todos os membros que ainda estão trabalhando.
- **Trabalhando agora**: os membros em atividade, no máximo o tamanho do seu enxame.
- **Publicações**, ao lado das partes em tela larga: tudo o que foi publicado, das mais novas às mais antigas, cada uma com o tipo (**Planejar**, **Progresso**, **Concluído**, **Falhou**, **Descoberta**, **Pergunta**, **Nota**) e a parte a que se refere.

Publicações para todos não acordam os membros em uma campanha (um membro cuja parte está concluída continua concluído); uma mensagem para um só membro o acorda.

## Pergunte a um agente

- “Configure um médico de CI para ~/code/shop no GitHub Actions: ele pode executar de novo os jobs instáveis, mas sem pull requests.”
- “Por que a última execução de CI na main falhou em acme/shop? Foi instabilidade?”
- “Faça a triagem das issues abertas em acme/shop esta semana: coloque etiquetas e encontre duplicadas.”
- “Corrija as issues que as pessoas marcam com fix-me em acme/shop no GitHub, no máximo duas por dia, como pull requests em rascunho.”
- “Toda segunda-feira às 9h, cuide das dependências de ~/code/api e abra pull requests para o que passar nos testes.”
- “Configure um primeiro socorro a incidentes para os alertas do Grafana do checkout, com rollback por kubectl rollout undo deployment/checkout.”
- “Escreva o postmortem da queda do checkout de ontem.”
- “Funcionava na v1.2.0: encontre o que quebrou a exportação para PDF em ~/code/docs.”
- “Comece uma campanha em ~/code/shop que passe todos os pacotes de Jest para Vitest, com um pull request para cada pacote.”
