# Caixa de entrada e notificações

Os agentes trabalham por conta própria, mas de vez em quando precisam de você: uma aprovação, uma resposta, um formulário, uma chave ou o seu OK antes de algo ser enviado. Este tópico trata da Caixa de entrada, que reúne tudo o que está esperando por você, de todas as sessões e máquinas, para você responder em um só lugar; da Caixa de saída, com as chamadas aguardando o seu OK; e das notificações que avisam quando uma sessão termina, falha ou precisa de você, no app, no computador ou no celular com o app fechado. Ela também pode mostrar a você, a cada dia, algumas **Sugestões** opcionais sobre o que fazer a seguir, tiradas do seu próprio trabalho.

![A Caixa de entrada: o que espera por você, de todas as sessões](images/inbox.webp)

## Abrir a Caixa de entrada

A Caixa de entrada é o bloco **Caixa de entrada** na barra de ícones, com o ícone de bandeja, logo abaixo de **Experimentos**, com **Pesquisa** abaixo dela (eles ficam ali mesmo quando você arrasta os outros blocos). Um número no canto dela indica quantas coisas esperam por você. No celular, abra primeiro a barra lateral com **Menu** (≡): o botão fica no alto da gaveta. Você também pode digitar "caixa de entrada" na caixa de pesquisa (Ctrl+K, ⌘K no Mac). [Abrir a Caixa de entrada](/inbox).

O cabeçalho diz quantas coisas esperam por você ("3 esperando por você"). As mais novas ficam no topo. A lista é atualizada sozinha conforme as sessões começam e deixam de esperar, e verifica de novo a cada poucos segundos enquanto você a observa.

Quando nada está esperando, aparece "Nada está esperando por você".

A página inicial também mostra o que espera por você, primeiro em **Enquanto você estava fora**, abaixo da caixa de mensagem, com o que terminou e o que rodou sozinho desde a sua última visita (veja [Enquanto você estava fora](/guide/start#while-you-were-away)).

## O que aparece na Caixa de entrada

Tudo pelo que um agente está esperando você, de todas as sessões desta máquina, incluindo as sessões iniciadas por tarefas agendadas e por apps, e de suas outras máquinas:

- **Aprovações**: um comando que o agente quer executar, um arquivo que ele quer alterar, uma ferramenta que ele quer usar.
- **Pontos de controle de gastos**: “Gasto: US$ 3,00 de US$ 5,00 em …”, de uma sessão que parou em um dos pontos de controle do seu limite, e um cartão para o seu orçamento diário ou mensal (“Gasto: US$ 10,00 do orçamento diário de US$ 20,00”, “O orçamento diário de US$ 20,00 acabou”). Veja [Uso, limites e custos](/guide/usage#ask-me-at-checkpoints).
- **Perguntas** que o agente faz a você e **planos** aguardando a sua aprovação.
- **Formulários** que um serviço pede para você preencher no meio do trabalho ("O Notion pede que você preencha um formulário"), ou uma página que ele pede para você abrir.
- **Um navegador que precisa de você**: "Precisa de você no navegador: …" (para fazer login ou passar por uma verificação), "Parou antes de pagar ou fazer um pedido: …" ou "Quer abrir …, nesta máquina ou na rede dela".
- **Uma chave que um agente pediu**: "Pede uma chave: OPENWEATHER_KEY", com o motivo de precisar dela.
- **Uma habilidade que um agente sugere**: "Sugere uma nova habilidade: …" ou "Sugere uma mudança na habilidade …", com o motivo.
- **Uma sessão esperando por você em outro lugar**: "Esperando por você no VS Code" (ou em um terminal), para sessões que rodam fora do app.
- **A pergunta de um app**: uma execução de um dos seus apps esperando em uma etapa **Perguntar a uma pessoa**.
- **A verificação semanal dos agentes**: "Agent checks: a new difference", com o que difere da execução anterior e os programas que se atualizaram. Ela fica até você tirá-la com **Dispensar**. Veja [Verificar se os seus agentes funcionam como o Hydor espera](/guide/agents-models#check-that-your-agents-work-as-hydor-expects).
- **Um comentário de alguém com quem você compartilhou um projeto ou algo**: "Maria comentou em “Tese, capítulo 3”", com o que a pessoa escreveu, até você ou um agente responder ou o comentário ser resolvido. **Abrir** abre o documento, a imagem, o vídeo ou o som.
- **Chamadas retidas na Caixa de saída**: um agente chamou uma ferramenta de uma conta conectada que você definiu como **Perguntar antes**, como uma que envia um e-mail. Elas vêm primeiro, em **Caixa de saída**.
- **Um monitoramento da sua própria navegação que disparou**: uma página sobre a qual você pediu para [ser avisado](/guide/web#tell-me-when) mudou do jeito que você disse ("Price went from €329 to €289"). **Abrir** mostra o monitoramento; **Dispensar** retira a linha. Os agentes que leem a sua caixa de entrada não veem esses itens.

Cada item mostra em qual sessão ele espera (com o ícone do agente) e há quanto tempo espera.

## Responder a aprovações, perguntas e formulários na própria Caixa de entrada

Aprovações, perguntas e formulários aparecem no mesmo cartão que você vê na sessão, então você pode responder sem abri-la. Acima de cada cartão fica o nome da sessão; clique nele para abrir a sessão. A linha de cima do cartão diz o que está sendo pedido e há quanto tempo espera.

- **Uma aprovação** mostra o que o agente quer fazer: o comando, a alteração em um arquivo (como um diff) ou a entrada da ferramenta. Clique em um dos botões: **Permitir**, uma opção de "sempre" quando o agente a oferece (como **Permitir todas as edições nesta sessão** ou **Permitir nesta sessão**) ou **Recusar**. Ao clicar em **Recusar…**, abre-se primeiro uma caixa, "Opcional: diga ao agente o que fazer em vez disso"; escreva algo ao agente se quiser e clique em **Recusar**.
- **Um ponto de controle de gastos** mostra o que foi gasto e quatro botões: **Continuar**, **Aumentar o limite para …**, **Mudar para …** (o próximo modelo mais barato) e **Parar**. O cartão de um orçamento diário ou mensal tem os mesmos quatro, escritos para o orçamento (**Aumentar o orçamento de hoje para …**, **Mover as sessões para modelos mais baratos**, **Parar novas interações**).
- **Um plano** (do Claude Code) mostra o plano com **Aprovar, aceitar edições automaticamente**, **Aprovar, perguntar antes de editar** e **Continuar planejando**.
- **Uma pergunta** mostra as opções: escolha uma (ou várias, quando permitido) ou digite a sua em **Outro — digite sua própria resposta**; você pode anexar um arquivo a uma resposta. Depois clique em **Enviar respostas** ou em **Pular**.
- **Um formulário de um serviço** mostra a mensagem do serviço e os campos dele. Preencha-os e clique em **Enviar**, em **Recusar** ou em **Agora não**. Um formulário sem nada para preencher pergunta **Permitir** em vez de **Enviar**. Quando o serviço pede que você abra uma página, **Abrir** a abre em uma nova aba.

Depois de respondido, o item sai da Caixa de entrada e o agente continua. O significado de cada opção está explicado em [Aprovar ou recusar o que o agente quer fazer](/guide/sessions#approve-or-deny-what-the-agent-wants-to-do) e [Responder a perguntas e aprovar planos](/guide/sessions#answer-questions-and-approve-plans).

## A Caixa de saída: chamadas aguardando o seu OK

Quando um agente chama uma ferramenta de uma conta conectada que você definiu como **Perguntar antes** ([Apps conectados, chaves e ferramentas](/guide/connections#ask-first-calls-that-wait-for-your-ok)), a chamada não é feita. Ela espera no topo da Caixa de entrada, em **Caixa de saída**, um cartão por chamada, até você enviá-la ou descartá-la. O agente não ficou esperando por você: ele foi avisado na hora de que a chamada aguarda o seu OK.

Cada cartão mostra:

- a conta e a ferramenta ("Gmail · send_email") e há quanto tempo espera;
- **Aguardando sua aprovação**, o ícone do agente e a sessão de onde veio (clique no nome da sessão para abri-la), e a tarefa agendada, quando a chamada foi feita pela execução de uma tarefa;
- o que a ferramenta faz, nas palavras do serviço;
- a chamada como um formulário que você pode alterar. Um e-mail mostra **Para**, **Cc**, **Assunto** e **Corpo**; uma mensagem de chat mostra para onde vai e o **Texto**; uma publicação mostra o **Texto**. Outras ferramentas mostram os próprios campos, com um * vermelho nos que a ferramenta exige. Vários endereços vão em um só campo, separados por vírgulas.

Depois:

- **Enviar** faz a chamada com o que o formulário contém agora. O Hydor a faz por conta própria, mesmo que o agente já tenha terminado há muito tempo. O cartão sai da Caixa de entrada e um aviso diz que foi enviada.
- **Descartar** joga a chamada fora: ela nunca é feita.
- **Enviar tudo**, acima dos cartões de uma sessão quando ela tem mais de um, envia todos como estão, na ordem em que foram retidos.

Se o serviço responder com um erro, o cartão permanece, com **Não foi enviado:** e o motivo, e **Enviar de novo**. As chamadas retidas esperam mesmo após reinicializações e são mantidas por 30 dias.

Na sessão, uma linha marca onde a chamada foi retida: **Aguarda sua aprovação na Caixa de saída**, com **Abrir a Caixa de saída**. Depois que você decide, ela diz **Enviado com sua aprovação**, com o início da resposta do serviço, ou **Descartado: não enviado**. Quando você escreve de novo para a sessão, o agente dela fica sabendo o que aconteceu com as chamadas.

Uma chamada retida notifica você como uma aprovação, no app, no computador e no celular: "Aguarda sua aprovação na Caixa de saída: …". Toque nela para abrir a Caixa de entrada, onde você pode ler o rascunho, alterá-lo e enviá-lo pelo celular.

## Abrir o restante onde ele espera

Os outros itens são respondidos onde esperam. Cada um tem um ícone, o que está sendo pedido, uma linha de detalhe, a sessão e o horário, e **Abrir**, que leva você até lá:

- **Um navegador que precisa de você** abre a sessão, onde o navegador aparece acima da caixa de mensagem para você assumir o controle ([Pesquisa e o navegador](/guide/web)).
- **Uma chave** ou **um login** abre a sessão com o cartão onde você a informa ([Apps conectados, chaves e ferramentas](/guide/connections)).
- **Uma sugestão de habilidade** abre a sessão com o cartão para aprovar ou recusar, ou **Configurações → Biblioteca de habilidades** quando essa sessão não existe mais ([Habilidades](/guide/skills)).
- **Uma sessão esperando no VS Code ou em um terminal** abre-a aqui para você ver o que ela espera; responda no programa em que ela roda.
- **A pergunta de um app** abre a execução dele, onde um cartão a faz: **Sim** ou **Não**, ou o formulário dele e **Enviar a resposta** ([Apps](/guide/apps#apps-with-steps)).

## Coisas esperando em suas outras máquinas

Se você adicionou outras máquinas com o Hydor ([Usar outras máquinas em um só app](/guide/devices#use-other-machines-from-one-app)), a Caixa de entrada consulta cada uma que estiver online e lista também o que espera lá. A lista fica então agrupada por máquina, sob o nome de cada uma; **exibida agora** marca a máquina que o app está mostrando no momento. Você responde a aprovações, perguntas e formulários de outra máquina aqui mesmo, como faria com esta.

Uma máquina que não consegue enviar a lista (uma com versão mais antiga, por exemplo) aparece como uma só linha, "2 sessões esperam por você lá", com **Abrir** para ir até essa máquina.

## Sugestões: o que fazer a seguir

Além do que está esperando por você, a Caixa de entrada pode mostrar algumas **Sugestões** por dia: cartões sobre o que você talvez queira fazer a seguir, tirados do seu próprio trabalho. Elas não esperam ninguém, então nunca entram na contagem do botão da Caixa de entrada, nas notificações nem no que os agentes leem da Caixa de entrada. Ficam desligadas até você ligá-las: a Caixa de entrada as oferece uma vez, com **Ativar** e **Agora não**, e [Configurações → Recursos → Caixa de entrada](/settings?s=inbox) tem o interruptor.

Cada cartão é de um destes quatro tipos:

- **Retomar**: trabalho inacabado, como uma sessão que terminou com uma pergunta ou falhou, uma tarefa que ficou por fazer ou uma branch com mudanças e sem pull request.
- **Aviso**: algo mudou em um trabalho em andamento: uma execução de Experimentos ou um job falhou ou terminou, uma tarefa agendada falhou duas vezes, as verificações de um pull request falham, um limite de uso é reiniciado.
- **Relacionados**: algo novo que afeta um projeto, encontrado com a busca própria do app, com o link e uma linha sobre por que importa.
- **Lembrete**: o que você disse que faria (“me lembre na sexta”, “vou conferir depois do prazo”) e os planos com data nas suas notas de memória.

Um cartão tem um título, uma linha dizendo por que ele está ali agora e estes botões:

- **Fazer isso** abre a página inicial na pasta certa com uma mensagem pronta, que você pode ler e alterar. Nada é enviado até você enviar.
- **Abrir** vai ao assunto do cartão: a sessão, a execução, o job ou a página; em **Relacionados**, a página da web em uma nova aba. O cartão continua lá, então depois de olhar você ainda pode **Fazer isso**.
- **Adiar** o esconde até amanhã de manhã ou até a próxima segunda-feira.
- **Não é útil** o descarta e pergunta o motivo, se você quiser dizer.

Um cartão que você deixa de lado some depois de uma semana.

Uma rodada acontece nas manhãs de dias úteis no horário que você definir (08:00 no início) e de novo quando você volta depois de mais de um dia fora. A maior parte é código comum de programa que lê o que o app já guarda: suas sessões, execuções, jobs, tarefas agendadas, pull requests e notas de memória recentes. Depois uma única pergunta vai ao modelo auxiliar, ou a outro modelo que você escolher, que faz no máximo cinco cartões a partir disso; para **Relacionados** ele pode fazer até três buscas. Um dia sem nada a dizer não consulta nenhum modelo. As [sessões confidenciais](/guide/sessions#keep-a-session-confidential) nunca são lidas, o navegador não é lido de jeito nenhum, e o que já foi sugerido não é sugerido de novo. O que você usa e o que marca como **Não é útil** (com o seu motivo) é mostrado ao modelo na rodada seguinte, então os cartões ficam mais a seu jeito com o tempo.

Uma rodada tem um limite de custo, de US$ 0,25 no início. Ela reduz o que envia para ficar abaixo dele e pula a pergunta quando nem uma curta caberia. Ao lado do interruptor, a seção diz quanto uma rodada custa com o seu modelo: nada para um modelo neste computador e o uso do seu plano para um modelo que funciona por um plano.

[Configurações → Recursos → Caixa de entrada](/settings?s=inbox) tem:

- [**Sugestões**](/settings?s=inbox&find=Suggestions): ligadas ou desligadas.
- [**Rodada da manhã**](/settings?s=inbox&find=Morning%20pass): o horário do dia.
- [**Modelo das sugestões**](/settings?s=inbox&find=Suggestion%20model): o modelo auxiliar ou um dos modelos do Custom ([Escolher o modelo auxiliar](/guide/agents-models#choose-the-helper-model)).
- [**Máximo por rodada**](/settings?s=inbox&find=Most%20a%20pass%20may%20cost): o limite.
- [**Executar agora**](/settings?s=inbox&find=Run%20now): faz os cartões agora e diz o que a última rodada achou e quanto custou.
- **Tipos**: um interruptor para cada um dos quatro tipos.
- [**Com ação**](/settings?s=inbox&find=Acted%20on): com que frequência você usou um cartão de cada tipo (**Fazer isso** ou **Abrir**, do total mostrado) e quantos marcou como não úteis.

## O número no botão da Caixa de entrada

Um pequeno número no canto do botão da Caixa de entrada conta as sessões que esperam a sua aprovação ou resposta: nesta máquina e nas suas outras máquinas que estão online. Acima de 99, mostra **99+**. Aponte para o botão para ler "Caixa de entrada: 3 esperando por você".

O número conta sessões, não itens, então uma sessão com duas aprovações conta uma vez. Cada chamada retida na Caixa de saída soma um. Algumas coisas na Caixa de entrada não entram na contagem: uma chave pedida, um navegador que precisa de você, uma habilidade para revisar.

## A contagem na aba do navegador

Enquanto sessões da máquina que o app mostra esperam a sua aprovação ou resposta, o título da aba do navegador começa com o número delas: "(2) Hydor". Você o vê de outras abas, sem precisar voltar. Uma sessão com as notificações em **Nenhum** não é contada (veja [Silenciar uma sessão ou um projeto](#mute-a-session-or-a-project)).

## Silenciar uma sessão ou um projeto

Uma sessão que fica ocupada por horas não precisa avisar você a cada vez. O menu de uma sessão (⋯, ou o menu da linha dela na barra lateral) e o menu de um projeto (⋯ no cabeçalho dele, ou no título dele na barra lateral) têm **Notificações**, com três opções:

- **Todos**: todas as notificações, como antes.
- **Só quando precisar de mim**: aprovações, perguntas e falhas passam; “Concluída”, não.
- **Nenhum**: nada é enviado. O que precisa de você continua esperando na caixa de entrada.

**Só quando precisar de mim** e **Nenhum** perguntam por quanto tempo: **Por uma hora**, **Até amanhã** (as próximas 9h da manhã, a pelo menos uma hora daqui) ou **Até eu alterar**. Passado o tempo, a sessão ou o projeto volta sozinho para **Todos**. A escolha de um projeto vale para todas as sessões dele, e a escolha própria de uma sessão vale mais que a do projeto: **Todos** em uma sessão a mantém em Todos ao lado de um projeto silenciado. A escolha de um projeto também está na aba **Configurações** dele.

Uma sessão que não está em Todos mostra um pequeno sino riscado ao lado do título dela na barra lateral (e um ao lado do nome de um projeto), e o menu dela marca a escolha.

O que uma sessão silenciada ainda mostra:

- **A caixa de entrada**: o que espera por você (aprovações, perguntas, formulários) continua listado, e o número no botão da caixa de entrada continua contando. É o que **Nenhum** deixa para você: nada avisa, e a caixa de entrada não esquece nada.
- **A linha da sessão**: o ponto de status e a marca de espera, e a própria sessão, como antes.
- **As falhas dela, em Só quando precisar de mim**, e as perguntas e aprovações.

O que ela deixa de mostrar ou enviar:

- **O ponto de não lida** ao lado do título, no título do projeto e na página Projetos.
- **O número na aba do navegador** (“(2) Hydor”) e no ícone do app de desktop: uma sessão em **Nenhum** não é contada (uma em **Só quando precisar de mim** é, enquanto espera por você).
- **Os números do seletor de máquinas** para sessões que terminaram e para as que esperam em **Nenhum**.
- **Toda forma de avisar você**: o cartão no app, o som, a notificação do seu sistema, um push para o seu celular, a notificação do app de desktop e as mensagens no [Telegram, Discord e Slack](/guide/devices#talk-to-your-agents-from-telegram-discord-and-slack). O chat que conduz uma sessão, quando você fala com ela por lá, ainda recebe o que a sessão pergunta (uma aprovação), porque isso é a própria conversa.
- **Uma notificação que um agente envia com a ferramenta notify_user** de uma sessão em **Nenhum**; em **Só quando precisar de mim** ela também fica de fora, pois não é uma falha nem uma pergunta.

Uma tarefa agendada pode iniciar as sessões dela em **Só quando precisar de mim**: o formulário da tarefa tem **Notificações das sessões da tarefa** (veja [Notificações de uma tarefa](/guide/tasks#notifications-from-a-task)). Avisos de outra máquina seguem as escolhas dessa máquina.

## Como o app avisa você

Quando uma sessão termina, falha ou precisa de você, o app avisa do modo que combina com o lugar onde você está:

- **O app está à vista**: um pequeno cartão desliza na parte de baixo da tela (no canto inferior direito, em um computador). Ele mostra o ícone do agente com um ponto colorido (verde quando terminou, âmbar quando precisa de você, vermelho quando falhou), o nome da sessão e o status com o início da resposta. Clique nele para abrir a sessão, ou em ✕ para fechá-lo. Ele some depois de alguns segundos, mas permanece enquanto o ponteiro estiver sobre ele. Um aviso mais novo sobre a mesma sessão ocupa o lugar do cartão mais antigo.
- **O app está aberto em uma aba que você não está olhando**: uma notificação do seu sistema, depois que você ativar **Notificar este dispositivo**.
- **O app está fechado**, ou o celular está no seu bolso: uma notificação push, depois que você ativar **Notificar este dispositivo** nesse dispositivo.
- **Um app de desktop (Mac, Windows, Linux)**: a notificação do próprio computador (no Mac, na Central de Notificações), esteja a janela do app na frente, atrás de outras janelas ou fechada (o app permanece na barra de menus, na área de notificação ou na bandeja do sistema), e também quando o app foi iniciado no login sem abrir a janela. Clique nela para abrir essa sessão na janela do app. Uma notificação mais nova sobre a mesma sessão ocupa o lugar da mais antiga. Os pequenos cartões dentro da janela só aparecem quando o seu sistema não está mostrando as notificações do app. Enquanto a janela está longe (fechada, oculta, minimizada ou atrás de outro app), o ícone do app também conta as sessões com avisos novos, cada uma uma vez: um número no ícone do Dock no Mac, no botão da barra de tarefas no Windows (enquanto a janela está aberta: se ela foi fechada para a área de notificação, não há botão na barra de tarefas) e no iniciador em desktops Linux que mostram contagens (como o dock do Ubuntu e o KDE). Ele aparece mesmo com Não Perturbe ou um Foco ativado e some assim que você traz a janela para a frente. No Mac, ele aparece enquanto o Hydor puder colocar um selo no ícone: **Ajustes do Sistema → Notificações → Hydor → Selo no ícone do app** (ativado por padrão depois que você permite as notificações do Hydor).

Você não recebe aviso sobre a sessão que está olhando agora. Uma sessão só terminou quando nada do que ela iniciou ainda está rodando: enquanto as tarefas em segundo plano dela (um comando como um servidor de desenvolvimento, um monitor), os subagentes ou os jobs que ela iniciou (com o comando `job`, ou uma execução de Experimentos) ainda estão trabalhando, o aviso espera e chega quando eles terminam. Uma sessão que você adiou e que precisa de você volta do adiamento na hora. No modo Mãos livres, o app também diz em voz alta quando a sessão que ele acompanha termina ou precisa de você ([Documentos, imagens, vídeos e voz](/guide/documents-voice)).

## O que diz cada notificação

O título de uma notificação é o nome da sessão (abreviado quando é longo). O texto diz o que aconteceu:

- **Concluídas**, seguido do começo da última resposta do agente. Ela vem depois de uma vez que durou pelo menos dez segundos, então uma conversa rápida de ida e volta não gera aviso.
- Quando a sessão precisa de você, o que ela precisa:
  - para uma aprovação simples de sim ou não, o que o agente quer fazer, com a primeira linha (“Executar um comando: npm test”);
  - nos outros casos, “Precisa da sua aprovação” ou “Tem uma pergunta para você”;
  - para o navegador, o que ele precisa: “Precisa de você no navegador: …”, “Parou antes de pagar: …”, “Pede para abrir …” ou “A página pergunta: …”;
  - para uma sessão no VS Code ou em um terminal, “Esperando por você no VS Code”, enviada só se ela ainda estiver esperando um minuto depois (você provavelmente está bem ali);
  - para uma chamada retida na Caixa de saída, “Aguarda seu OK na Caixa de saída:”, a conta e a ferramenta, e para quem vai. Tocar nela abre a caixa de entrada.
- **Falhou**, seguido do erro.

Uma sessão que trabalha em um objetivo envia um aviso para cada coisa que precisa de você ou que a encerra, em vez de um “Concluídas” após cada rodada ([Objetivos](/guide/goals)). Os avisos “Concluídas” só são retidos enquanto o objetivo está em andamento, não enquanto ele espera por você:

- “As verificações do objetivo estão prontas para você”, quando o agente propôs as verificações e espera que você toque em **Início**, e “Uma verificação não pôde ser executada: …”, com qual e por quê, quando ao tocar em **Início** foi encontrada uma verificação que não pode ser executada;
- a pergunta do agente, quando ele pergunta qual caminho seguir; “O objetivo precisa de você: …”, quando ele está travado em algo que só você pode dar; e “O objetivo precisa de você: “…” é verdadeiro?”, para uma verificação que só você pode confirmar;
- “O objetivo está esperando: a fila da sessão está pausada: toque em Retomar lá”, quando há mensagens esperando em uma fila em pausa;
- “Objetivo pausado: …” com o motivo. Estas situações pausam com um aviso: a mensagem não pôde ser enviada; os arquivos não puderam ser salvos (antes de medir, antes das verificações de uma rodada ou antes de restaurá-los: “…então a rodada 4 não foi desfeita. Retome para verificá-la de novo.”); a restauração dos arquivos de uma rodada não terminou (“A restauração dos arquivos da rodada 4 não terminou, então os arquivos podem ter sido restaurados só em parte. Tudo o que estava na pasta está salvo: Manter mesmo assim… na rodada 4 traz tudo de volta. Retomar continua a partir dos arquivos como estão.”); uma rodada não pôde ser verificada porque a sessão continuou trabalhando na pasta enquanto as verificações eram executadas, três vezes seguidas (“A rodada 4 não pôde ser verificada: … Retome para verificá-la de novo.”); uma verificação que estava passando não pode mais ser executada (““Testes passam” não pôde ser executada: …”); a verificação final não pôde ser executada (“Não foi possível contatar o revisor, então a verificação final não foi executada. Retome para tentar de novo.”); o agente parou no limite de uso do seu plano e o app não vai continuá-lo sozinho; uma reinicialização do app interrompeu a vez do agente pela segunda vez; ou o app reiniciou quando uma mensagem do ciclo estava saindo e enviá-la de novo não resolveu (“A mensagem do ciclo não chegou ao agente…”). Uma pausa que você mesmo faz, uma depois de você parar o agente (“Você parou o agente.”) e uma depois de uma vez que falhou aparecem na barra sem aviso;
- “Objetivo parou no limite: …”, com o limite (“Executou suas 12 rodadas”, “Gastou US$ 10,00 de US$ 10,00”);
- “Objetivo alcançado: …”, com o objetivo;
- “O objetivo não foi definido: …”, quando uma sessão que você começou com **Objetivo** não pôde recebê-lo (um subagente do Hydor, modo Planejar, nenhuma mensagem para usar como objetivo).

Um [monitoramento da sua própria navegação](/guide/web#tell-me-when) diz em uma frase o que mudou na página, abaixo do título da página; pressioná-lo abre os seus monitoramentos.

A execução de uma tarefa agendada diz como foi, em uma linha escrita pelo agente. Uma execução sem novidades fica em silêncio, uma execução que falhou sempre avisa você, uma execução bloqueada aparece como “Bloqueada: …”, e uma tarefa pausada após falhas seguidas diz isso ([Tarefas agendadas](/guide/tasks)).

Os avisos das suas outras máquinas chegam por esta, então um só dispositivo recebe o aviso de todas: o texto da notificação começa com o nome da máquina, e o cartão no app diz “em” essa máquina.

## Ativar as notificações neste dispositivo

[Configurações → App → Notificações](/settings?s=notifications) tem, no grupo **Este dispositivo**, duas chaves, definidas em cada dispositivo (cada navegador) para si mesmo, e um teste:

- [**Notificar este dispositivo**](/settings?s=notifications&find=Notify%20this%20device): uma notificação quando uma sessão termina, falha ou precisa da sua resposta, mesmo com o app fechado. Ao ativar, o navegador pede permissão para mostrar notificações. Cada dispositivo ativa por conta própria: seu celular e seu computador separadamente. Em um app de desktop (Mac, Windows, Linux) ela está sempre ativada: as notificações chegam como notificações do Mac, do Windows ou da sua área de trabalho enquanto o app está em execução, mesmo com a janela fechada. No Mac, o macOS pergunta uma vez se o Hydor pode enviar notificações: permita e use **Ajustes do Sistema → Notificações → Hydor** para escolher como elas aparecem. Quando o sistema não as está mostrando, a linha avisa, e enquanto isso elas aparecem dentro do app; o **(i)** dela diz onde permiti-las (no Windows, **Configurações → Sistema → Notificações**). Ative a chave para permiti-las: os Ajustes do Sistema abrem nas notificações do Hydor (no Windows, Configurações → Sistema → Notificações), e quando você volta ao app, uma notificação de teste mostra que elas funcionam.
- [**Som**](/settings?s=notifications&find=Sound): um toque curto a cada aviso enquanto o app está aberto, ascendente quando uma sessão termina e descendente quando ela precisa de você ou falhou. Desativado no início; ao ativar, o toque soa uma vez. Em um app de desktop, o toque só soa com os avisos que o app mostra dentro da janela; as notificações do sistema têm seu próprio som.
- [**Enviar um teste**](/settings?s=notifications&find=Send%20a%20test) (a linha **Experimentar**, exibida depois que **Notificar este dispositivo** é ativada): envia uma notificação a todos os dispositivos que ativaram as notificações. Ela diz “As notificações funcionam neste dispositivo.” e aparece quando o app não está à vista, então mude para outra janela para vê-la. Uma mensagem informa para quantos dispositivos ela foi enviada, ou “Nenhum dispositivo recebeu.” Em um app de desktop, **Experimentar** aparece desde o início: **Enviar um teste** mostra uma notificação neste computador na hora, mesmo com o app em primeiro plano. Se o sistema não a mostrar, uma mensagem diz “Não apareceu. Permita as notificações do Hydor nas configurações do sistema.”

Para configurar em um celular:

1. Abra o app no celular. Para isso, ele precisa ser servido por HTTPS: [Configurações → App → Usar no celular](/settings?s=phone) faz isso de forma privada com o Tailscale, e o QR code dele abre o app no celular nos passos abaixo ([Usar no celular com o Tailscale](/guide/devices#use-it-on-your-phone-with-tailscale)).
2. Em um iPhone ou iPad, primeiro adicione o app à Tela de Início (**Compartilhar** → **Adicionar à Tela de Início**) e abra-o por lá. Até então a configuração avisa isso e não pode ser ativada.
3. Abra **Configurações → App → Notificações** e ative **Notificar este dispositivo**. Permita as notificações quando o celular pedir.
4. Toque em **Enviar um teste** e saia do app para ver a notificação chegar.

Se a configuração disser que as notificações estão “Bloqueadas para este site nas configurações do navegador”, permita-as primeiro para o endereço do app nas configurações do navegador e depois ative. Se disser “Este navegador não pode receber notificações aqui”, o navegador não consegue recebê-las neste endereço, muitas vezes porque o app está aberto por HTTP simples em vez de HTTPS.

Se a chave voltar a ficar desativada um dia, o serviço de push do navegador descartou este dispositivo: ative-a de novo. Quando um celular está desligado ou offline, uma notificação espera por ele por até um dia. Uma notificação mais recente sobre a mesma sessão substitui uma mais antiga no dispositivo.

Para parar de recebê-las, desative **Notificar este dispositivo** nesse dispositivo.

## Aprovar ou recusar pela notificação

Quando uma sessão espera uma aprovação simples de sim ou não (um comando, uma alteração de arquivo ou uma ferramenta; não uma pergunta, um formulário ou um plano), a notificação traz dois botões com as palavras do próprio cartão, como **Permitir** e **Recusar**, nos lugares em que o navegador mostra botões nas notificações.

- A notificação de um ponto de controle de gastos traz **Continuar** e **Parar**; em um app de chat que você vinculou, ela mostra os quatro botões.
- Toque em um deles para responder sem abrir o app. Uma notificação discreta confirma, como “Permitir: Executar um comando”.
- Se a resposta não puder ser enviada (o navegador estava desconectado ou você já respondeu em outro lugar), a sessão abre para você responder lá.
- Toque na própria notificação para abrir a sessão, em uma janela do app que já esteja aberta, quando houver.
- As notificações de um app de desktop não têm botões: clique em uma para abrir a sessão e responda lá.
- Uma chamada retida na Caixa de saída também não tem botões, para que você leia antes o que sairia: toque na notificação e envie pela caixa de entrada.

As aprovações das suas outras máquinas podem ser respondidas do mesmo jeito: a resposta vai para essa máquina por esta.

## Pergunte a um agente

Os agentes podem ler o que está esperando por você e enviar uma notificação de teste. Eles não podem responder por você às aprovações de outras sessões. Algumas coisas para experimentar:

- “O que está esperando por mim agora? Do mais urgente para o menos urgente.”
- “Quais sessões estão me pedindo uma chave, e para quê?”
- “O que está esperando na minha Caixa de saída? Leia os e-mails para mim antes de eu enviar.”
- “Resuma o que cada sessão em espera precisa de mim, em uma linha cada.”
- “Envie uma notificação de teste para eu conferir se meu celular as recebe.”
- “Silencie esta sessão por uma hora, mas me avise quando ela precisar de mim.” ou “Desligue as notificações do meu projeto Tese até amanhã.”
- “Quais das minhas sessões e projetos estão com as notificações reduzidas?”
- “Ative as sugestões na minha Caixa de entrada e faça uma rodada agora.”
- “Que tipos de cartões de sugestão eu realmente uso? Desligue os que eu nunca uso.”
- “Alguma sessão está pausada em um ponto de controle de gastos?”
