# Habilidades

Habilidades são métodos escritos que os agentes carregam quando uma tarefa pede um: como pesquisar uma questão, rastrear um bug, planejar um projeto, criar um documento do Word ou arrumar tudo depois de uma tarefa. Todas as habilidades que os agentes podem usar estão em uma única página, [Configurações → Habilidades](/settings?s=skills): as que vêm com o app, as suas, as que seus plugins trazem, as próprias do Claude Code e do Codex, e as dos seus projetos.

Os interruptores dessa página valem para todas as sessões; um projeto pode ativar ou desativar qualquer habilidade de forma contrária nas suas próprias sessões. Este tópico cobre tudo isso, as habilidades que os agentes aprendem com a sua aprovação e as palavras-chave que acionam uma habilidade para o Custom.

![Configurações → Habilidades: todas as habilidades que os agentes podem usar, agrupadas pela finalidade](images/skills.webp)

## O que é uma habilidade

Uma habilidade é um guia curto que um agente segue para um tipo de trabalho. Cada uma é uma pasta com um arquivo chamado SKILL.md dentro: um nome, uma linha sobre quando usar, depois os passos, as verificações e os erros a evitar. Algumas habilidades também trazem arquivos próprios: exemplos, modelos ou pequenos scripts que os passos usam.

Os agentes não leem todas as habilidades o tempo todo. No início de uma sessão, o agente vê apenas o nome de cada habilidade e a linha “quando usar”. Quando uma tarefa se encaixa em uma delas, ele carrega essa habilidade e a segue. Uma saudação, uma pergunta rápida ou uma mudança pequena e clara não precisa de nenhuma.

## De onde vêm as habilidades

A página Habilidades mostra habilidades de cinco origens, cada uma indicada na sua linha:

- **Integrado**: as habilidades que vêm com o app (mais de sessenta). Elas são atualizadas junto com o app.
- **Seus**: habilidades que você escreveu nesta página, aprovou quando um agente as sugeriu, copiou de outros agentes neste computador (veja [Traga de outros assistentes](/guide/memory#bring-in-from-other-assistants)) ou colocou você mesmo na sua pasta de habilidades.
- **De plugins**: as habilidades dos [plugins](/guide/plugins) que você ativou. Elas vão e vêm com o plugin.
- **Claude Code e Codex**: as habilidades próprias desses agentes, nas pastas deles. Só o próprio agente e o [Custom](/guide/custom) as recebem.
- **Em projetos**: as habilidades próprias de um projeto, que só as sessões dele recebem. Você as altera na aba **Habilidades** do projeto: veja [Dê habilidades próprias a um projeto](/guide/projects#give-a-project-skills-of-its-own).

As três primeiras formam a biblioteca de habilidades, que todo agente iniciado pelo app recebe. Um agente também pode indicar habilidades preferidas: quando uma delas se encaixa na tarefa, ele a carrega antes de começar. Veja [Agentes](/guide/agents).

## Quais agentes recebem quais habilidades

Toda sessão iniciada pelo app recebe a biblioteca de habilidades:

- O **Claude Code** a recebe como um plugin chamado “hydor”, então suas habilidades aparecem com esse nome na frente: hydor:research, hydor:writing e assim por diante.
- O **Codex** a recebe como uma pasta extra de habilidades.
- O **Custom**, o agente próprio do app, recebe suas habilidades pelo nome, em grupos, e também pode procurar uma pelo tipo de trabalho. Veja [Custom](/guide/custom).
- **Outros agentes** (Gemini CLI, OpenCode e os demais) recebem a lista de habilidades, cada uma com o arquivo a ser lido quando ela se encaixa.

Sessões iniciadas fora do app, em um terminal ou no VS Code, não enxergam a biblioteca. Nada dela é gravado nas configurações do seu Claude Code ou do Codex.

Uma sessão em um projeto recebe as habilidades próprias do projeto junto com as da biblioteca, cada uma conforme o projeto a configura (veja [Ative ou desative uma habilidade para este projeto](/guide/projects#turn-a-skill-on-or-off-for-this-project)).

Quando duas habilidades têm o mesmo nome, uma delas ocupa o lugar da outra:

```mermaid
flowchart TD
  A[Duas habilidades têm o mesmo nome] --> B{Uma é do próprio projeto?}
  B -- sim --> P[A habilidade do projeto é usada nas sessões desse projeto]
  B -- não --> C{Uma é sua?}
  C -- sim --> Y[Sua habilidade ocupa o lugar da integrada]
  C -- não --> D{Uma é de um plugin e a biblioteca tem o nome?}
  D -- sim --> L[A habilidade do plugin fica de fora e a página do plugin diz qual habilidade os agentes recebem]
  D -- não --> O[As duas são listadas]
```

O Custom lê habilidades de várias pastas, nesta ordem:

1. As habilidades próprias do projeto (nas pastas `.claude/skills` e `.agents/skills` dele).
2. As habilidades próprias do Claude Code e do Codex na sua pasta pessoal.
3. A biblioteca.

Quando duas habilidades têm o mesmo nome, vale a primeira encontrada. Assim, uma habilidade que você escreve para o Claude Code ou para o Codex chega também ao Custom, enquanto o [interruptor](#turn-a-skill-on-or-off) dela estiver ativado.

O Custom aceita até 200 habilidades, no máximo 40 delas do projeto e suas. Suas instruções as citam por grupo (as do projeto, as suas e depois os grupos da biblioteca, como Programação ou Documentos) em vez de listar cada uma.

## Veja quando um agente usa uma habilidade

Quando um agente carrega uma habilidade, uma pequena etiqueta aparece na conversa: **Usando habilidade research**, com um indicador de carregamento enquanto o agente a lê. Isso vale para o Claude Code, o Codex e o Custom.

![A etiqueta “Usando habilidade spreadsheets” em uma conversa, acima da resposta do agente](images/skills-using.webp)

Clique na etiqueta para ler a habilidade: o que ela diz, quando se aplica e seu histórico. Se a habilidade não faz parte da biblioteca do app, a janela avisa: ela vem da pasta de habilidades do próprio agente ou do projeto. Em um projeto, a etiqueta abre a habilidade própria do projeto quando foi ela que o agente usou: o selo da janela mostra o nome do projeto, e **Habilidades do projeto** abre a aba Habilidades dele.

Quando suas próprias palavras acionaram uma habilidade em uma sessão do Custom, a etiqueta diz quais palavras foram: “acionada por “research” na sua mensagem”. Veja [Acione habilidades por palavras-chave](#bring-skills-in-by-keywords).

Cada vez que um agente carrega uma habilidade, conta como um uso. A linha de uma habilidade da biblioteca mostra quantas vezes ela foi usada e quando foi a última vez.

## Abra a página Habilidades

Vá em **Configurações → Agentes → Habilidades** ([abrir](/settings?s=skills)). No celular, abra Configurações e toque em **Habilidades** em Agentes.

![O topo da página Habilidades: Nova habilidade e o menu ⋯, uma habilidade sugerida por um agente, a caixa de busca com seus filtros e o primeiro grupo de habilidades](images/skills-page.webp)

De cima para baixo, a página tem:

- ao lado do título da página, **Nova habilidade** e o menu **⋯**: **Sugerir habilidades adequadas**, **Acionar habilidades por palavras-chave**, **Sua pasta de habilidades** (abre em Arquivos), **Ganhe mais com plugins** (abre [Configurações → Plugins](/settings?s=plugins)) e **Como os agentes recebem habilidades**;
- um grupo com as habilidades que os agentes sugeriram, quando há alguma (veja [Aprove, edite ou dispense uma habilidade proposta](#approve-edit-or-dismiss-a-proposed-skill)); o (i) dele diz que nada é salvo até você aprovar;
- uma caixa de busca e uma linha de filtros: **Todos**, **Integrado**, **Seus**, **De plugins**, **Claude Code e Codex** e **Em projetos**. Só aparecem os que têm habilidades;
- as habilidades, em grupos pela finalidade (o título de cada grupo diz quantas ele contém, e um grupo longo mostra as oito primeiras com **Mostrar tudo**):
  - **Jeitos de trabalhar**, **Escrita**, **Documentos**, **Pesquisa e web**, **Planejamento e decisões**, **Dados e números**, **Design e imagens**, **Programação**, **Modelos de IA** e **Este app**;
  - depois **Próprias do Claude Code**, **Próprias do Codex** e um grupo para cada projeto com habilidades próprias;
- no fim, as suas habilidades que você removeu, para restaurar.

Cada habilidade é uma linha: seu nome (clique nele para abrir a habilidade), para que serve em uma linha, seu interruptor e um (i) que diz de onde ela vem e quantas vezes foi usada. As habilidades próprias do Claude Code e do Codex são listadas como cada pasta as tem: as suas e as que vêm com os agentes. As habilidades da pasta de um projeto (em `.claude/skills`) ficam na aba **Habilidades** desse projeto.

## Encontre uma habilidade

Digite na caixa de busca: ela procura nos nomes das habilidades, na finalidade delas e no nome do plugin ou do projeto. Pressione Esc, ou o x, para limpar. Escolha um filtro para ver só habilidades de um tipo.

Você também pode encontrar uma habilidade pela caixa de busca do app (Ctrl+K, ⌘K no Mac): digite o nome dela ou para que serve. As habilidades aparecem em **Habilidades**, e escolher uma abre esta página nela.

## Ative ou desative uma habilidade

Toda habilidade da biblioteca e do Claude Code e do Codex tem um interruptor no fim da linha. Uma habilidade desativada continua onde está, mas os agentes deixam de recebê-la; o nome fica acinzentado e um selo diz **Desativada**. Ative de novo com o mesmo interruptor. Você também pode alterá-lo na janela da habilidade.

- Uma habilidade da biblioteca (integrada, sua ou de um plugin) desativada fica de fora para todos os agentes, em todos os projetos que não a ativam por conta própria.
- O Claude Code guarda a própria escolha nas configurações dele, pelo nome da habilidade; o Codex a guarda na configuração dele.
- O Custom também segue esses interruptores. Ele lê as pastas dos dois agentes e só tem uma habilidade de lá enquanto ela estiver ativada para o agente dono da pasta: Claude Code para `.claude/skills`, Codex para `.codex/skills` e `.agents/skills`.
  - Uma habilidade desativada não está na lista dele, não é citada como adequada e não é acionada por palavras-chave.
  - O interruptor de um projeto vale primeiro.
  - Uma sessão do Custom já em andamento mantém a lista até o agente iniciar de novo.
  - Um interruptor alterado no próprio Codex, e não aqui, é percebido em segundo plano, então a primeira sessão iniciada depois da mudança pode ainda não refleti-la.

Os interruptores daqui valem para todas as sessões. Um projeto pode ativar ou desativar qualquer habilidade de forma contrária nas suas próprias sessões, na aba **Habilidades** dele: veja [Ative ou desative uma habilidade para este projeto](/guide/projects#turn-a-skill-on-or-off-for-this-project). Nesse caso, a linha da habilidade aqui avisa: “Desativada em Tese” ou “Ativada em 2 projetos”.

As habilidades próprias de um projeto não têm interruptor aqui: altere-as na aba **Habilidades** do projeto.

## Leia uma habilidade e seu histórico

Clique no nome de uma habilidade, ou em uma etiqueta **Usando habilidade** em uma conversa, e a janela dela se abre.

![A janela de uma habilidade: de onde ela vem, seu interruptor, quando usar, as palavras que a acionam para o Custom e suas instruções](images/skills-window.webp)

Ela mostra:

- de onde vem, seu grupo e quantas vezes os agentes a usaram;
- seu interruptor: **Os agentes recebem** ou **Desativada: os agentes não a recebem**;
- os projetos que a configuram de forma contrária nas suas sessões, cada um com **Ativada** ou **Desativada**: clique em um para abrir a aba Habilidades dele;
- quando usar e suas palavras-chave, se tiver (“O Custom a aciona quando você diz” e as palavras);
- as instruções, como os agentes as leem;
- **Histórico**, quando há alterações: cada alteração, da mais recente para a mais antiga, **Salvo**, **Alterado**, **Removido** ou **Restaurado**, há quanto tempo e quantas linhas foram adicionadas e removidas. Clique em uma alteração para vê-la linha a linha;
- no fim, onde fica o arquivo dela: clique para mostrá-lo em Arquivos; no app para computador, um botão ao lado (**Mostrar no Finder**, **Mostrar no Explorador de Arquivos** ou **Mostrar na pasta**) o mostra no gerenciador de arquivos do sistema.

Os botões no fim dependem da habilidade:

- Integrada: **Fazer minha própria versão** (veja [Altere uma habilidade integrada](#change-a-built-in-skill)).
- Sua: **Variação** e **Remover**.
- De um plugin: **Seu plugin** (abre o plugin) e **Fazer minha própria versão**.
- Do Claude Code ou do Codex: **Variação** (ou **Abrir**, para habilidades que você não pode excluir), que abre o SKILL.md dela em um editor, e **Excluir**.
- De um projeto: **Habilidades do projeto**.

No celular, a janela abre como uma folha vinda da parte de baixo da tela. **Fechar** a encerra.

## As habilidades integradas

O app vem com estas habilidades, nos grupos em que a página as mostra. Abra qualquer uma para lê-la inteira.

| Grupo | Habilidades |
| --- | --- |
| **Jeitos de trabalhar** | clarify-first, clean-up, decisions-log, evidence-before-done, troubleshooting |
| **Escrita** | writing, summaries, creative-writing, email, plain-language, translation, social-media, seo, release-notes |
| **Documentos** | pdf, presentations, spreadsheets, word-documents |
| **Pesquisa e web** | research, spin-check, papers, peer-review, reproduce-paper, break-the-result, lean-proofs, explore-conjecture, proof-check, figures-for-papers, blocked-pages, web-scraping, maps-and-places, watch-and-alert |
| **Planejamento e decisões** | decision-brief, project-plan, meetings, weekly-review, brainstorming, study-coach, job-interviews, solo-business |
| **Dados e números** | data-analysis, dashboards, notebooks, financial-model, sql-and-databases |
| **Design e imagens** | image-prompts, diagrams, infographics, ui-mockups, brand-kit, youtube-thumbnails |
| **Programação** | debugging-code, test-first, code-review, refactoring, codebase-tour, git-rescue, github, api-requests, frontend-polish, web-accessibility, web-app-qa, docker, servers, security-check, performance, mcp-servers, ci-doctor, issue-triage, issue-fixer, dependency-upgrades, incident-response, git-bisect |
| **Modelos de IA** | hugging-face, fine-tuning, model-evaluation, local-models |
| **Este app** | everyday-help, app-builder, skill-authoring, plugin-authoring |

O que cada uma faz:

**Jeitos de trabalhar**

- **clarify-first**: para um pedido grande ou aberto (um site, uma viagem, uma reforma, uma palestra, um plano de negócios). Antes de construir qualquer coisa, o agente:
  - primeiro lê o que já existe, faz uma pergunta de cada vez e diz por quê;
  - repete o que entendeu e oferece duas ou três maneiras de fazer;
  - escreve um resumo curto para você aprovar.
- **clean-up**: no fim de uma tarefa. O agente:
  - lista o que criou pelo caminho e remove o que não é mais necessário (arquivos de rascunho, dados de teste, pastas temporárias, branches já mesclados ou abandonados, worktrees, processos que ele iniciou);
  - nunca remove o que não foi ele que criou e pergunta antes sobre qualquer coisa grande ou compartilhada;
  - diz em uma linha o que removeu e o que deixou.
  - Enquanto **Limpar depois de uma tarefa** estiver ativado em [Configurações → Seus agentes](/settings?s=assistants&find=Clean%20up%20after%20a%20task) (está, a menos que você desative), todo agente é instruído a fazer isso no fim de uma tarefa.
- **decisions-log**: para trabalho sem você por perto (um objetivo, uma tarefa agendada, “não precisa me esperar”). O agente resolve sozinho as dúvidas comuns, anota cada decisão com o motivo e o que custa se estiver errada, e segue em frente.
  - Ele só para antes de passos que não podem ser desfeitos (enviar, pagar, excluir, publicar), de qualquer coisa que envolva senhas ou acessos, ou de qualquer coisa fora do trabalho.
  - A mensagem final lista todas as decisões que ele tomou.
- **evidence-before-done**: antes de o agente dizer que algo está pronto, corrigido, salvo, enviado ou verdadeiro. Ele aponta a verificação que provaria isso, executa, lê o resultado e relata a afirmação com a evidência, ou diz claramente o que não conseguiu verificar.
- **troubleshooting**: para qualquer coisa que não funciona como deveria (um erro, um aparelho, uma rede doméstica, uma fórmula, uma receita). O agente faz o problema acontecer de propósito, reúne fatos, testa uma ideia de cada vez, corrige a causa e mostra que foi corrigido.

**Escrita**

- **writing**: para qualquer coisa que as pessoas vão ler (um relatório, um artigo, uma carta, um discurso). O agente define quem vai ler e para quê, faz um esboço antes de redigir e revisa em etapas separadas.
- **summaries**: para um resumo, uma resposta ou uma reflexão de poucas frases, como um artigo resumido para uma aula. O agente respeita a extensão pedida, diz o que a fonte mostra e por quê, e liga o texto à disciplina por meio de um caso da fonte, em vez de definições.
- **creative-writing**: histórias, romances, memórias, poemas e roteiros: encontrar a história, planejar, redigir sem travar, destravar, revisar em ordem, receber comentários e ser publicado (cartas de apresentação, sinopses, agentes literários, autopublicação e as armadilhas a evitar), mantendo a voz do escritor como dele.
- **email**: organiza uma caixa de entrada (o que precisa de resposta, o que pode esperar, o que arquivar) e escreve os e-mails que exigem cuidado: respostas, cobranças, pedidos de desculpas, recusas ou um “não”, na extensão e no tom certos.
- **plain-language**: reescreve um texto existente para que fique claro e humano, sem jargão, enrolação ou frases rígidas com cara de IA, no nível de leitura certo e mantendo o que ele diz.
- **translation**: traduz documentos, mensagens, páginas, textos de apps e legendas com fidelidade e naturalidade, com um glossário de termos e nomes, números e datas para o lugar de destino, e uma conferência do resultado.
- **social-media**: planeja e escreve posts para cada plataforma (LinkedIn, X, Instagram, Mastodon, Bluesky…), adapta uma mensagem para várias e mantém um calendário de conteúdo.
- **seo**: fazer um site, uma loja ou um blog serem encontrados em mecanismos de busca e em respostas de IA: uma verificação das páginas, dos títulos e das descrições, da indexação, dos dados estruturados e dos rastreadores de IA, e uma medição honesta, sem prometer posições.
- **release-notes**: escreve notas de versão e entradas de changelog a partir de commits e pull requests, pensando em quem vai lê-las, e escolhe o número da próxima versão.

**Documentos**

- **pdf**: cria PDFs (relatórios, faturas, certificados, folhetos, formulários), junta, divide, gira, preenche ou carimba, converte arquivos do Office em PDF e lê PDFs, inclusive páginas digitalizadas.
- **presentations**: cria ou altera slides (.pptx) com um visual único do início ao fim, gráficos, tabelas e notas do apresentador, confere-os como imagens antes de entregar e lê arquivos .pptx, .ppt e .odp.
- **spreadsheets**: cria ou altera pastas de trabalho (.xlsx) com fórmulas, formatos de número e gráficos, verifica se há erros nas fórmulas e lê arquivos .xlsx, .xls, .ods e .csv.
- **word-documents**: cria ou altera documentos do Word (.docx) com títulos, listas e tabelas de verdade, confere as páginas antes de entregar e lê arquivos .docx, .doc e .odt.

**Pesquisa e web**

- **research**: planeja as buscas de que uma pergunta precisa, busca primeiro de forma ampla e depois específica (artigos, patentes, notícias, documentos oficiais), confere cada afirmação importante com duas fontes independentes ou uma fonte primária, e responde com citações, dizendo o que não conseguiu confirmar.
- **spin-check**: se um anúncio, um post viral, uma proposta ou uma afirmação é verdadeiro, enganoso ou golpe: afirmação por afirmação, cada uma conferida na fonte que pode resolver a questão, com os truques de persuasão apontados e um veredito para cada uma.
- **papers**: trabalha de perto com artigos acadêmicos: quem cita um deles, um texto completo legal, leitura e resumo, uma tabela comparando estudos, avaliação da qualidade de um estudo e como citá-lo corretamente.
- **peer-review**: revisa um artigo (seu rascunho antes de enviar ou um que lhe pediram para revisar) no formulário e nas notas do próprio evento, com os pontos fracos que derrubam artigos conferidos um a um, e responde a revisões: uma contestação ou uma resposta aos revisores, ponto a ponto dentro do limite, sem nunca prometer resultados que não tem.
- **reproduce-paper**: reproduz os resultados de um artigo: o número exato a igualar, o código e a configuração dele, um ambiente limpo, os dados e os checkpoints, uma execução pequena antes da de verdade (as longas em [Experimentos](/guide/experiments)), os números comparados em condições iguais e cada mudança anotada em um relatório.
- **break-the-result**: confere um resultado antes de ele valer, como um ganho sobre uma linha de base. O agente:
  - enuncia a afirmação com exatidão e lista o que mais poderia explicá-la (seeds de sorte, uma comparação desigual, um vazamento, um erro na métrica, um ganho em poucos exemplos);
  - executa controles em Experimentos e não conserta nada;
  - diz se o resultado se sustenta, se se sustenta em parte ou se não se sustenta.
  - **Tentar derrubar**, onde você compara execuções em Experimentos, inicia esse processo.
- **lean-proofs**: prova com o verificador de provas Lean (veja [Provas: conferindo com Lean](/guide/researchers#proofs-checking-them-with-lean)).
  - O enunciado vem primeiro: escrito em Lean, testado com valores pequenos quando possível, dito de volta a você em matemática simples com cada diferença em relação ao que você pediu, e combinado com você antes de qualquer coisa ser provada.
  - Quando você já disse como ele deve ser, o agente compara com isso, segue em frente e avisa sobre qualquer diferença.
  - O enunciado combinado é fixado e a prova é conferida contra o que foi fixado.
  - Ela é provada em passos pequenos e verificados, sem lacunas e sem novas hipóteses.
  - O veredito é relatado como ele é e guardado como uma descoberta em um projeto que guarda descobertas.
  - Uma cadeia de lemas é mantida em um painel, cada enunciado combinado antes.
- **explore-conjecture**: descobre se um palpite ou um padrão em matemática vale o seu tempo (veja [Provas: conferindo com Lean](/guide/researchers#proofs-checking-them-with-lean)). O agente:
  - o enuncia com exatidão, procura primeiro um contraexemplo, em aritmética exata, e calcula os casos pequenos;
  - procura os números (sequências de números inteiros na OEIS) e verifica se isso já foi feito;
  - diz se é falso, conhecido ou aberto, até onde consegue saber.
- **proof-check**: confere uma prova escrita em palavras (de um artigo, de um aluno ou do próprio agente): cada passo justificado ou marcado como lacuna, as falhas mais comuns procuradas, casos pequenos testados e um veredito: ela se sustenta, se sustenta quando estas lacunas forem preenchidas, ou falha neste passo.
- **figures-for-papers**: deixa os gráficos de um artigo prontos para impressão: com a largura da coluna do modelo do evento, na fonte do artigo, em cores que leitores daltônicos distinguem, como PDFs vetoriais com as fontes incorporadas (nenhuma Type 3), tudo com um único arquivo de estilo.
- **blocked-pages**: quando uma página não carrega ou não pode ser lida (um erro, um paywall, um aviso de cookies ou verificação de robô, uma página que precisa de JavaScript), tenta em ordem os outros caminhos até o conteúdo, e nunca contorna o que você não tem direito de acessar.
- **web-scraping**: coleta dados estruturados de sites (listagens, tabelas, preços, um catálogo) em CSV ou JSON, com educação e de forma confiável, e confere o resultado.
- **maps-and-places**: lugares sem serviços de mapas pagos: as coordenadas de um endereço, o que há por perto, distâncias, rotas e tempos de viagem, fusos horários, horários de funcionamento e um mapa em uma página.
- **watch-and-alert**: fica de olho em algo ao longo de dias ou semanas (um preço, um produto que voltou ao estoque, notícias sobre uma empresa, uma página que mudou, uma nova versão) com uma tarefa agendada, e avisa você só quando importa.

**Planejamento e decisões**

- **decision-brief**: ajuda você a escolher: as opções (inclusive não fazer nada, quando isso é real), o que importa e o quanto, as compensações e os riscos, e uma recomendação clara, em uma página.
- **project-plan**: planeja um projeto de qualquer tipo (um evento, uma mudança, um lançamento, uma reforma): marcos, tarefas com responsáveis e datas, o que depende do quê, riscos e um cronograma para manter atualizado.
- **meetings**: se vale a pena fazer a reunião, uma pauta escrita como perguntas, quem convidar, como conduzi-la, conversas individuais e o acompanhamento depois, e a preparação para uma reunião que outra pessoa conduz.
- **weekly-review**: uma revisão semanal para recomeçar: o que está em aberto e prometido, o que travou, e as prioridades e o tempo da próxima semana.
- **brainstorming**: muitas ideias com métodos nomeados (inversão, restrições, analogias, a pior ideia…), depois a seleção delas e a escolha de algumas para testar.
- **study-coach**: aprender um assunto ou uma habilidade: o que você já sabe, um plano, explicações no seu nível, perguntas para praticar e flashcards para revisar depois.
- **job-interviews**: preparação para uma entrevista de emprego: o que a vaga exige, um banco de exemplos verdadeiros, entrevistas simuladas uma pergunta de cada vez com retorno honesto, perguntas difíceis e uma análise de como uma entrevista foi; também para quem entrevista.
- **solo-business**: um negócio seu (trabalho autônomo, um serviço, um produto, um negócio paralelo): o que você precisa dele, uma oferta testada com clientes que pagam antes de construir muito, preços que remuneram o seu tempo, e quando mudar de rumo ou parar.

**Dados e números**

- **data-analysis**: responde a perguntas a partir de dados (um CSV, uma planilha do Excel, uma exportação): confere e limpa os dados, faz os cálculos de um jeito que pode ser verificado e diz em que a resposta se apoia.
- **dashboards**: o gráfico certo para a pergunta, e painéis para voltar a consultar como uma página guardada, com os dados guardados ou buscados ao vivo.
- **notebooks**: notebooks Jupyter que se leem bem e podem ser executados de novo: uma célula de texto antes de cada seção, células pequenas, um ambiente para executá-los (criado ao lado do notebook quando nenhum serve), uma execução completa desde o início antes da entrega e um cartão que o abre na página de notebooks do app.
- **financial-model**: os números de um negócio em uma planilha (receita, custos, fluxo de caixa, ponto de equilíbrio, cenários), com as premissas em uma aba própria e fórmulas que dá para acompanhar.
- **sql-and-databases**: SQL correto e seguro, mudanças de esquema e migrações seguras com dados em produção, índices e um backup antes de qualquer coisa arriscada.

**Design e imagens**

- **image-prompts**: criar imagens (e vídeos curtos) com os modelos de imagem do app: o que descrever, tamanhos, texto nas imagens, manter o mesmo personagem ou estilo em várias imagens e editar uma.
- **diagrams**: fluxogramas, linhas do tempo, organogramas, mapas mentais e diagramas de arquitetura que as pessoas conseguem ler, mostrados na conversa ou guardados como uma página.
- **infographics**: explicações visuais de uma página (um infográfico, um pôster comparando opções, um gráfico de processo ou de linha do tempo): primeiro a mensagem e os fatos com fonte, depois a estrutura que combina com eles, um estilo e, por fim, a exportação real conferida no tamanho em que as pessoas vão vê-la.
- **ui-mockups**: antes de uma tela ou página ser construída, dois ou três protótipos rápidos e bem diferentes, mostrados na conversa para comparar e escolher.
- **brand-kit**: uma marca para um pequeno negócio, clube ou projeto: para quem é, sua voz, cores com o contraste conferido, fontes gratuitas, ideias de logotipo, e um cartão e um manual da marca, aplicados em perfis e cartões.
- **youtube-thumbnails**: uma miniatura e um título que fazem uma promessa honesta: três ideias diferentes, legíveis mesmo bem pequenas, vistas ao lado de outros vídeos e testadas com o Testar e comparar do YouTube.

**Programação**

- **debugging-code**: a causa raiz de um bug: primeiro um teste que falha, o stack trace, ir fechando o cerco (logs, um depurador, git bisect), a correção e um teste que a mantém corrigida.
- **test-first**: testes antes do código, para comportamentos novos e correções de bugs, no nível certo, com o que simular e o que não simular.
- **code-review**: revisar uma alteração, ou o próprio trabalho do agente antes de entregá-lo: primeiro a correção, depois segurança, testes e clareza, cada ponto encontrado com onde, por quê e uma correção.
- **refactoring**: mudar a estrutura do código sem mudar o que ele faz, em passos pequenos e com os testes passando.
- **codebase-tour**: achar o caminho em um código desconhecido: como compilar, executar e testar, suas partes e onde ficam as coisas, com uma visão geral curta e um diagrama.
- **git-rescue**: sair de apuros com o Git com segurança: desfazer commits, encontrar trabalho perdido, resolver conflitos, um segredo enviado por engano em um commit, sempre com um backup antes.
- **github**: pull requests, revisões, verificações e seus logs, issues e releases no GitHub, com o comando gh ou a API dele.
- **api-requests**: chamar e depurar APIs web: logins com as suas chaves salvas, respostas de erro, páginas de resultados, limites de requisições e novas tentativas.
- **frontend-polish**: fazer uma página web parecer e funcionar como algo acabado: layout, espaçamento, tipografia, cor e contraste, todos os estados, celulares, o teclado, conferido em capturas de tela reais.
- **web-accessibility**: sites e apps web que todos conseguem usar (teclado, leitores de tela, zoom, contraste, legendas, formulários e caixas de diálogo), conferidos com ferramentas e à mão, e relatados com honestidade.
- **web-app-qa**: testar um app web como um usuário exigente, no navegador, e escrever os bugs encontrados com passos e evidências.
- **docker**: Dockerfiles e arquivos compose, criar e depurar contêineres, e limpar com cuidado.
- **servers**: cuidar de um servidor ou de outro computador por SSH (atualizações, um serviço que falha, disco cheio, usuários e chaves, o firewall, backups), sempre com um jeito de voltar a entrar antes de mexer no acesso, uma máquina primeiro e uma conferência depois de cada mudança.
- **security-check**: uma revisão de segurança prática: segredos, injeções, quem pode fazer o quê, pacotes desatualizados, cada problema relatado conforme a gravidade.
- **performance**: deixar o software mais rápido medindo primeiro, encontrando o maior custo, corrigindo e medindo de novo.
- **mcp-servers**: criar um servidor MCP para que os agentes ganhem novas ferramentas, projetar bem as ferramentas dele, testá-lo e adicioná-lo a um agente.
- **ci-doctor**: uma execução de CI que falhou (GitHub Actions, GitLab CI, Buildkite, CircleCI): o primeiro erro de verdade nos logs, instável ou real conforme as evidências, reproduzido em um worktree, depois executado de novo uma vez, corrigido em um pull request em rascunho ou relatado, conforme o permitido.
- **issue-triage**: uma nova issue etiquetada com as próprias etiquetas do projeto, duplicatas encontradas em várias formulações (e com que grau de certeza), um pedido gentil pelo que falta no relato, e uma pequena correção tentada como pull request em rascunho.
- **issue-fixer**: uma issue corrigida em vez de apenas triada (veja [Corrigir novas issues](/guide/engineering#fix-new-issues)).
  - Ela é reproduzida primeiro: um teste que falha ou os passos do próprio projeto; para o próprio Hydor, uma cópia isolada de rascunho a partir de `scripts/verify-env`.
  - É corrigida da menor forma possível em um worktree, e as verificações do projeto são executadas.
  - Depois, um pull request em rascunho que liga a issue e diz como ela foi reproduzida e conferida, e um comentário na issue.
  - Nunca é mesclada, com uma pergunta na Caixa de entrada quando a issue não está clara, dentro de um limite diário.
- **dependency-upgrades**: o que está desatualizado e quais dependências têm alertas de segurança, atualizadas por risco (correções de segurança, patch, minor, majors à parte) em worktrees com os testes executados e as notas de versão lidas, um pull request por grupo.
- **incident-response**: um alerta ou uma queda: você é avisado na hora, depois vem uma linha do tempo de erros, deploys e mudanças, a causa provável com a evidência, um rollback proposto e perguntado antes, e um postmortem sem culpados depois.
- **git-bisect**: encontrar o commit que quebrou algo com um script de verificação e git bisect run em um worktree próprio, e por que ele quebrou as coisas (veja [Descobrir o que quebrou](/guide/engineering#find-what-broke-it)).

**Modelos de IA**

- **hugging-face**: publicar e usar modelos e conjuntos de dados no Hugging Face Hub: uploads, cartões de modelo e de conjunto de dados, repositórios com acesso restrito, conferência de um upload.
- **fine-tuning**: se vale a pena fazer o ajuste fino de um modelo de linguagem e como: os dados de treinamento, LoRA e QLoRA, configurações, a memória necessária e uma avaliação honesta.
- **model-evaluation**: avaliar modelos com justiça: os conjuntos de teste e as medidas certos, benchmarks, um modelo como juiz com cuidado e o grau de certeza dos resultados.
- **local-models**: executar modelos abertos no seu próprio computador: qual modelo e tamanho cabem, a memória de que precisam, quantização, e Ollama, llama.cpp ou vLLM.

**Este app**

- **everyday-help**: para o “o que você pode fazer por mim?”: uma conversa curta sobre os seus dias, uma pergunta de cada vez, depois uma ou duas ideias combinadas com o que o app realmente faz, e uma coisinha configurada se você disser que sim.
- **app-builder**: para criar ou alterar um dos seus apps. O agente define o que entra e o que sai, escolhe o passo mais barato para cada parte, dá ao app exemplos com verificações e os testa antes de entregar, dizendo quanto custa uma execução.
- **skill-authoring**: escrever uma boa habilidade: quando vale a pena ter uma, a linha sobre quando usá-la, sua estrutura e verificações, e como melhorá-la depois do uso.
- **plugin-authoring**: criar, empacotar e compartilhar um plugin (veja [Plugins](/guide/plugins)): o que vai nele, o formato, a conferência e como adicioná-lo.

As habilidades de documentos (pdf, presentations, spreadsheets, word-documents) criam arquivos com pequenos scripts em Python:

- O **Python 3** precisa estar neste computador. Se faltar, o agente diz qual comando o instala.
- **A primeira vez** que uma delas é necessária, as bibliotecas que ela usa são baixadas para uma pasta privada dentro da pasta de dados do app (cerca de 30 MB, uma única vez); nada é instalado para o sistema inteiro.
- **Conferir as páginas** como imagens antes de entregar um arquivo usa o LibreOffice e o Poppler, quando este computador os tem.

Veja [Documentos, imagens, vídeos e voz](/guide/documents-voice).

As habilidades integradas não podem ser removidas, mas você pode desativar qualquer uma delas ou alterar uma: a sua versão toma o lugar dela.

## Escrever uma habilidade própria

**Nova habilidade** abre um formulário com alguns campos: um nome, uma linha sobre quando usar e o método em si.

![O formulário Nova habilidade: Nome, Quando usar, Instruções, Grupo, Palavras que a acionam e Quem recebe](images/skills-new.webp)

1. Clique em **Nova habilidade** ([abrir](/settings?s=skills&find=New%20skill)).
2. Digite um **Nome**: curto, com hifens. “Conferência de notas fiscais” é salvo como conferencia-de-notas-fiscais.
3. Em **Quando usar**, escreva uma linha, como “Use ao conferir a nota fiscal de um fornecedor antes de pagá-la”. Os agentes veem essa linha em todas as sessões e só leem o restante quando ela combina com o que estão fazendo.
4. Em **Instruções**, escreva o método: os passos em ordem, as verificações, os erros a evitar. Markdown funciona.
5. Se quiser, escolha o **Grupo** e as **Palavras que a acionam**: palavras de um pedido que trazem a habilidade para a vez do Custom por conta própria, separadas por vírgulas (veja [Acionar habilidades por palavras-chave](#bring-skills-in-by-keywords)).
6. Em **Quem recebe**, mantenha **Todos os agentes**, ou escolha **Claude Code** ou **Codex** para uma habilidade que só esse agente recebe.
7. Clique em **Adicionar habilidade**.

Onde ela é salva depende de **Quem recebe**:

- Uma habilidade para todos os agentes é salva na sua pasta de habilidades (na pasta de dados do app, `~/.hydor/skills`, a menos que sua instalação guarde os dados em outro lugar) e aparece em **Seus**.
- Uma habilidade do Claude Code vai para `~/.claude/skills` e uma do Codex para `~/.agents/skills`, que cada um lê em todas as pastas.
- Se já existir uma habilidade com esse nome, o app avisa e não salva nada.

Uma habilidade só para um projeto é escrita na aba **Habilidades** desse projeto: veja [Dar habilidades próprias a um projeto](/guide/projects#give-a-project-skills-of-its-own).

Para alterar uma das suas, abra-a e clique em **Variação**: os mesmos campos, salvos com **Salvar**. Cada alteração fica guardada no histórico. As suas habilidades também podem ser mantidas iguais em outra máquina (veja [Manter habilidades, plugins e conexões em sincronia](/guide/devices#keep-skills-plugins-and-connections-in-step)). Você também pode colocar habilidades na sua pasta de habilidades por conta própria: uma pasta por habilidade, com nome em letras minúsculas, dígitos e hifens, e o arquivo SKILL.md dentro. Elas aparecem em **Seus**.

## Alterar uma habilidade integrada

Abra a habilidade e clique em **Fazer minha própria versão**. Os mesmos campos se abrem com o texto dela; mude o que quiser e clique em **Salvar**. Sua versão começa como uma cópia da pasta inteira da habilidade integrada (com seus exemplos e scripts), já com a sua alteração.

A partir daí, os agentes usam a sua versão no lugar da integrada, mesmo depois de o app atualizar a habilidade integrada. Ela aparece em **Seus** como “Sua versão de uma habilidade integrada”. Para voltar à habilidade integrada, remova a sua versão (veja [Remover uma habilidade e trazê-la de volta](#remove-a-skill-and-bring-it-back)).

Quando você aprova uma melhoria que um agente propõe para uma habilidade integrada, ela é salva como a sua versão da mesma forma: o cartão avisa isso antes de você aprovar.

## Remover uma habilidade e trazê-la de volta

1. Abra uma das suas habilidades e clique em **Remover**.
2. Confirme com **Remover**.

Os agentes deixam de recebê-la. Se era a sua versão de uma habilidade integrada, os agentes voltam à integrada. O texto continua no histórico da habilidade, então você pode trazê-la de volta: as habilidades que você removeu aparecem listadas no fim da página, depois de **Removida:**. Clique em um nome ali (passe o mouse sobre ele para ver quando foi removida) e a habilidade volta como estava.

Habilidades do próprio Claude Code e do Codex: **Excluir** na janela deles remove do disco a pasta da habilidade, com todos os arquivos dentro, depois que você confirma. Isso serve para as suas próprias habilidades e, na aba Habilidades de um projeto, para as do Claude Code também as da pasta do projeto. Habilidades integradas, de administrador e de plugins desses agentes não podem ser excluídas: desative-as. Uma habilidade excluída não pode ser trazida de volta pelo app.

## Aprovar, editar ou dispensar uma habilidade proposta

Depois de uma tarefa que deu trabalho de verdade, um agente pode propor guardar o método dele como habilidade: uma correção encontrada após várias tentativas, um fluxo que você precisou explicar, um processo cujos passos são fáceis de errar. Ele também pode propor uma melhoria para uma habilidade que seguiu, quando percebeu um passo faltando, errado ou confuso. Os agentes são instruídos a não propor fatos isolados, seus dados pessoais nem nada secreto.

Nada é salvo até você aprovar. Enquanto isso, o agente continua o trabalho, e sua resposta chega a ele como uma mensagem.

```mermaid
flowchart TD
  A[O agente propõe uma habilidade] --> B[Um cartão aparece na conversa, em Configurações e na caixa de entrada]
  B --> C{O que você faz?}
  C -- Aprovar --> D[Salva na sua biblioteca de habilidades ou nas habilidades do projeto]
  C -- Editar antes --> E[Salvar e aprovar o seu texto editado]
  E --> D
  C -- Dispensar --> F[Nada é salvo e o agente fica sabendo o motivo]
  D --> G[O agente recebe a sua resposta]
  F --> G
```

### O que o cartão mostra

A proposta aparece como um cartão na conversa, fora dos passos recolhidos, enquanto o agente continua. No topo, ele pergunta **Manter isto como habilidade?**, **Melhorar esta habilidade?** ou **Melhorar esta habilidade integrada?**, com o nome da habilidade e uma etiqueta: **Aguardando você**, **Salvo**, **Dispensada** ou **Substituída**.

![O cartão de uma habilidade proposta: por que vale a pena guardá-la, quando se aplica, o texto e os botões Aprovar, Editar e Dispensar](images/skills-proposal.webp)

Abaixo disso:

- **Por quê**: o que aconteceu nesta tarefa que faz a habilidade valer a pena, nas palavras do agente.
- **Quando se aplica**: a linha que os agentes leem para decidir quando usá-la. Em uma melhoria que a altera, a linha antiga aparece riscada.
- As palavras-chave dela para o Custom, se tiver: “O Custom a aciona quando você diz” e as palavras.
- Avisos, se houver (veja [Avisos no cartão](#warnings-on-the-card)).
- O texto, com uma chave para alternar entre **Texto** (para uma habilidade nova) ou **Alterações** (para uma melhoria, linha por linha) e **Habilidade** (o guia como ele será lido), e quantas linhas acrescenta e remove.
- Em um projeto, **Manter para**: **Todas as sessões** ou o nome do projeto (veja [Habilidades que os agentes propõem em um projeto](/guide/projects#skills-agents-propose-in-a-project)).

### Aprovar

Clique em **Aprovar**. A habilidade é salva na sua biblioteca, e o cartão informa que ela está na sua biblioteca de habilidades: todos os agentes podem usá-la. Um link **Suas habilidades** leva você a [Configurações → Habilidades](/settings?s=skills).

Se você escolher o nome do projeto em **Manter para**, ela é salva nas habilidades do projeto: o cartão informa isso, e **As habilidades do projeto** leva você até lá.

O Custom a recebe na próxima vez que responder; o Claude Code e o Codex, nas próximas sessões.

### Editar antes

1. Clique em **Editar…**. Uma janela se abre com a habilidade inteira em forma de texto.
2. Mude o que quiser. As linhas do topo (entre as linhas `---`) contêm o nome, que deve permanecer, e a linha sobre quando usar. Tudo abaixo delas é o guia que os agentes seguem.
3. Clique em **Salvar e aprovar**.

O cartão então informa que você a editou antes de salvar e mostra a versão salva. O app verifica o texto editado como verifica o do agente: ele precisa de uma linha sobre quando usar, passos de verdade e nenhum segredo.

### Dispensar

1. Clique em **Dispensar…**.
2. Se quiser, diga ao agente o motivo na caixa que se abre.
3. Clique em **Dispensar** (ou em **Cancelar** para voltar).

Nada é salvo. O agente fica sabendo que você dispensou a proposta, com a sua observação, e é instruído a não propô-la de novo a menos que você peça.

### Avisos no cartão

Habilidades são arquivos que todos os agentes leem, por isso o app verifica cada proposta antes de você vê-la:

- **Um segredo a bloqueia.** Uma proposta com algo que parece uma senha, uma chave ou um token (uma chave de API, uma chave privada, uma senha escrita por extenso ou dentro de um endereço) nunca chega até você como cartão. O agente é instruído a retirá-lo e a dizer, em vez disso, onde o segredo é guardado.
- **Texto que tenta direcionar os agentes é destacado.** O cartão mostra **Veja estas linhas antes de aprovar**, com o número da linha e o texto, quando uma linha que a proposta acrescenta:
  - manda os agentes ignorarem suas instruções, tenta trocar quem o agente é ou manda os agentes esconderem algo de você;
  - tenta contornar aprovações ou envia chaves ou arquivos privados para algum lugar;
  - executa um script direto da internet ou altera configurações do agente ou arquivos de inicialização;
  - exclui ou sobrescreve arquivos bem fora de um projeto;
  - esconde instruções em um comentário HTML ou tem caracteres que você não consegue ver.

Aprovar uma proposta com avisos pede confirmação mais uma vez: **Salvar com estes avisos?** Clique em **Salvar** só se as linhas destacadas forem o que você quer que os agentes sigam.

### Responder pelas Configurações ou pela caixa de entrada

Uma proposta aguarda em três lugares, e uma resposta dada em qualquer um deles aparece em todos, em todos os dispositivos:

- o cartão na própria conversa;
- o grupo no topo de [Configurações → Habilidades](/settings?s=skills), “Um agente sugere uma habilidade” (ou quantas ele sugere). Cada linha diz **Nova habilidade:** ou **Alterar para** e o nome, há quanto tempo, de qual conversa veio (clique para abri-la) e “tem avisos” quando houver. **Revisão** abre o mesmo cartão em uma janela;
- a [caixa de entrada](/inbox), como “Sugere uma nova habilidade: …” ou “Sugere uma alteração na habilidade …”. **Abrir** leva você à conversa dela, onde está o cartão. Veja [Caixa de entrada e notificações](/guide/inbox).

### Limites

- Uma proposta tem no máximo 20.000 caracteres. Guias mais longos são recusados, e o agente é instruído a manter os passos principais.
- Uma habilidade nova precisa de um nome que não esteja em uso. O nome são palavras curtas em minúsculas com hifens, como release-notes.
- No máximo cinco propostas de uma mesma conversa aguardam você ao mesmo tempo.
- Quando o agente propõe a mesma habilidade de novo antes de você responder, a proposta mais nova toma o lugar da mais antiga, que passa a mostrar **Substituída**.
- Se uma habilidade com esse nome foi salva, ou se a habilidade mudou, depois que a proposta foi feita, a aprovação falha com uma mensagem. Dispense a proposta e peça ao agente de novo.
- Os agentes só podem melhorar habilidades da biblioteca do app e as habilidades próprias de um projeto. As habilidades do próprio Claude Code e do Codex não são alteradas assim: altere-as em [Configurações → Habilidades](/settings?s=skills).
- Propostas respondidas permanecem em seus cartões nas conversas antigas por seis meses.

## Habilidades adequadas para uma nova sessão

Quando uma sessão começa com uma mensagem, o agente também fica sabendo quais habilidades combinam com essa mensagem, se alguma combinar claramente: até três, cada uma com a sua finalidade. O agente carrega a que combina antes de começar, ou segue em frente quando nenhuma combina. Ele fica sabendo disso uma vez, com a sua primeira mensagem, e não a cada mensagem (o Custom, nas instruções com que trabalha).

Cada agente é instruído sobre como carregar uma:

- **Claude Code**: com a sua ferramenta Skill.
- **Codex e outros agentes**: lendo o SKILL.md dela.
- **Custom**: com a sua ferramenta de habilidades, que também pode encontrar uma habilidade pelo tipo de trabalho, em poucas palavras.

As habilidades são encontradas do mesmo modo que a memória encontra notas (veja [Com o que um agente começa](/guide/memory#what-an-agent-starts-with)):

- **Pelas palavras**: o nome da habilidade pesa mais, depois as palavras-chave e a finalidade.
- **Pelo significado**, com a busca por significado ativada em [Configurações → Memória](/settings?s=memory&find=Search%20by%20meaning): um pedido com outras palavras, ou em outro idioma, ainda encontra a sua habilidade.

Só contam as correspondências claras:

- Pelas palavras, pelo menos duas das suas e bem à frente das demais.
- Pelo significado, só a habilidade mais próxima, quando é parecida o bastante e se destaca das outras habilidades, como acontece com uma nota.
- Enquanto a busca por significado está ativada, palavras em comum com uma habilidade não bastam sozinhas: ela também precisa se destacar pelo significado.
- Palavras comuns de um pedido, como “ajuda”, “preciso” ou “depois”, não contam para uma correspondência.
- Conversa fiada, respostas curtas e pedidos que nenhuma habilidade atende não recebem nenhuma.

Isso fica no menu **⋯** de [Configurações → Habilidades](/settings?s=skills&find=Suggest%20skills%20that%20fit): **Sugerir habilidades adequadas**, marcado enquanto está ativado. Fica ativado, a menos que você o desative. Não vale para uma sessão que continua, nem para as execuções de um app.

## Acionar habilidades por palavras-chave

Alguns modelos raramente carregam uma habilidade por conta própria. Para eles, o Custom pode acionar uma habilidade quando a sua mensagem usa as palavras-chave dela: o texto da habilidade vai junto com a sua mensagem, e o agente o segue onde couber.

Ela fica no menu **⋯** de [Configurações → Habilidades](/settings?s=skills&find=Bring%20skills%20in%20by%20keywords): **Acionar habilidades por palavras-chave**, marcada enquanto está ativada. Ela vem ativada, a menos que você a desative. Afeta apenas o Custom; o Claude Code e o Codex carregam as habilidades por conta própria. Com ela desativada, o Custom continua vendo a lista de habilidades e carrega uma quando a tarefa pede.

Quando as palavras-chave acionam uma habilidade, aparece uma etiqueta na conversa, abaixo da sua mensagem: **Using skill pesquisa research**, “acionada por “research” na sua mensagem”. Clique nela para ler a habilidade.

### Como as palavras-chave correspondem

```mermaid
flowchart TD
  A[Você envia uma mensagem] --> B{Quatro palavras ou mais?}
  B -- não --> N[Nenhuma habilidade é acionada]
  B -- sim --> C{Ela usa palavras-chave de uma habilidade?}
  C -- não --> N
  C -- sim --> D[Até duas habilidades entram, primeiro as com mais palavras-chave]
  D --> E[Elas ficam para essa mensagem e as duas seguintes]
```

- Uma palavra-chave corresponde a palavras inteiras, em maiúsculas ou minúsculas: “research” não corresponde a “researchers”.
- Uma palavra-chave terminada em * também corresponde a palavras mais longas: “renovat*” corresponde a renovate e renovation; “debug*” corresponde a debugging.
- Mensagens com menos de quatro palavras não acionam nada, então “ok, go on” nunca carrega uma habilidade.
- No máximo duas habilidades são acionadas por vez: vêm primeiro as que têm mais palavras-chave na sua mensagem.
- Uma habilidade acionada fica para essa mensagem e as duas seguintes, para que um processo como perguntar antes ou pesquisar possa continuar por várias interações. As habilidades de uma mensagem mais nova tomam o lugar das mais antigas.
- Uma habilidade longa é cortada para caber no que o modelo aceita; o agente é instruído a carregar o restante por conta própria.

As habilidades integradas que têm palavras-chave incluem:

- **app-builder**: “make a template”, “make an app”, “automate”…
- **clarify-first**: “plan a trip”, “business plan”, “renovat*”…
- **clean-up**: “clean up after”, “leftover files”…
- **decisions-log**: “while I'm away”, “overnight”…
- **evidence-before-done**: “double-check”, “verify”…
- **research**: “research”, “find sources”, “literature review”…
- **troubleshooting**: “not working”, “keeps crashing”, “debug*”…
- **writing**: “draft a”, “proofread”, “cover letter”…

A maioria das outras também tem algumas, e as habilidades de documentos não têm nenhuma: o Custom as carrega quando a tarefa pede. Você vê as palavras-chave de uma habilidade quando a abre.

### Dar palavras-chave a uma habilidade

As palavras-chave de uma habilidade são uma lista nas linhas do topo do SKILL.md dela, por exemplo `triggers: [weekly report, status update, standup]`. Um agente pode propor até 12 palavras-chave com uma nova habilidade, cada uma com 3 a 40 caracteres. O Custom também usa as palavras-chave das habilidades das suas próprias pastas e das de um projeto, já que ele as lê também.

## Habilidades próprias do Claude Code e do Codex

O Claude Code e o Codex também leem habilidades de pastas próprias: as suas, que eles leem em todas as pastas, e as de um projeto, que eles leem apenas nele. Elas aparecem na página Habilidades em **Próprias do Claude Code** e **Próprias do Codex** (o filtro **Claude Code e Codex** mostra só elas). Cada linha diz de onde a habilidade vem:

- **esta pasta**: as habilidades próprias da pasta de um projeto, na aba Habilidades desse projeto.
- **este repositório**: habilidades do Codex que vêm com o repositório.
- **todas as pastas**: as suas habilidades, para todas as pastas.
- **um plugin**: habilidades que vêm com um dos plugins do próprio agente (veja [Plugins próprios do Claude Code e do Codex](/guide/plugins#claude-codes-and-codexs-own-plugins)).
- **integradas a ele**: habilidades que vêm com o Codex.
- **definida por um administrador**: habilidades que um administrador configurou para o Codex.

Para o Claude Code, Configurações → Habilidades lista as suas habilidades (em `~/.claude/skills`); para o Codex, o que o próprio Codex informa para cada pasta. A aba **Habilidades** de um projeto lista também as da pasta do projeto, com chaves que valem só para esse projeto. Quando alguma não pôde ser lida (o Codex não responde, um arquivo de habilidade que ele não consegue ler), uma linha abaixo da lista avisa.

Escreva uma com **Nova habilidade**, escolhendo **Claude Code** ou **Codex** em **Quem recebe** (veja [Escrever uma habilidade própria](#write-a-skill-of-your-own)). Abra uma para ler; **Variação** abre o SKILL.md dela em um editor: altere, clique em **Salvar** e depois em **Concluído**. **Abrir a pasta em Arquivos** mostra a pasta da habilidade, com os outros arquivos que houver nela.

## Peça a um agente

- “Quais habilidades da Biblioteca os agentes usaram, e quantas vezes?”
- “Mostre as propostas de habilidades que estão esperando por mim e o que cada uma mudaria.”
- “Desative a habilidade de e-mail para todos os agentes.”
- “Escreva uma habilidade para todos os agentes sobre como conferimos faturas, a partir destes três exemplos.”
- “Faça a minha própria versão da habilidade de pesquisa que sempre cita os números das páginas.”
- “Remova a minha habilidade invoice-checks” ou “Traga de volta a habilidade que removi ontem.”
- “Copie as habilidades que criei em outros agentes para as minhas próprias habilidades, e liste-as para mim antes.”
- “Desative o acionamento de habilidades por palavras-chave para o Custom.”
- “Pare de sugerir habilidades no início de novas sessões.”
- “No meu projeto Site da loja, desative a habilidade de deploy do Claude Code e ative a habilidade do docker só lá.”
