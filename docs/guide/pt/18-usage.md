# Uso, limites e custos

Claude Code, Codex, Grok Build e Antigravity CLI (no seu plano Google AI) funcionam com planos que têm limites de uso, e cada chamada de modelo tem um preço. Este tópico mostra onde ver quanto de cada plano você já usou e quando ele é renovado, o que acontece ao atingir um limite (e como fazer as sessões continuarem sozinhas), o que os agentes fizeram ao longo do tempo e como o app estima os custos, inclusive com preços que você mesmo define.

![Uso: quanto de cada plano você usou e quando ele é renovado](images/usage.webp)

## Abrir a página Uso

Abra **Uso** na barra de ícones (no celular, abra primeiro a barra lateral). Uma barra fina sob o ícone de Uso mostra, de relance, quanto ainda resta em todas as suas assinaturas pagas do Claude Code, Codex, Grok Build e Antigravity CLI.

- Cada assinatura é contada pelo limite do qual está mais perto. Se você só tem assinaturas gratuitas, elas é que são contadas; se não tem nenhuma, a barra não aparece.
- Ela fica vermelha quando não resta nada.
- Passe o mouse sobre ela para ver o que resta em cada assinatura. O Antigravity CLI conta como foi lido da última vez.

A [página Uso](/usage) tem três abas:

- **Limites** (`/usage`): quanto resta de cada plano e quando ele é renovado.
- **Atividade** (`/stats`): linhas alteradas, tokens e sessões ao longo do tempo.
- **Arena** (`/arena`): quais modelos se saem melhor nas suas próprias tarefas.

### Com que frequência os números são lidos

O app lê o seu uso quando você abre a página e a cada cinco minutos enquanto o app está aberto. Na aba Limites, **Atualizar** lê de novo agora. Nesse intervalo, cada cartão também mostra o que as sessões daquela conta ouviram por último do provedor, então um limite que uma sessão acabou de atingir aparece logo no cartão.

- **Grok Build**: o uso é lido do seu agente com alguns minutos de intervalo, e **Atualizar** também o lê na hora.
- **Antigravity CLI**: lido quando você abre a aba Limites (de novo após dois minutos), com **Atualizar**, e logo depois de você entrar, nunca por relógio: o Google pede que os apps não leiam seus planos por conta própria. O cartão diz há quanto tempo foi essa leitura, e um limite cuja renovação já passou aparece como não usado.
- **Duas ou mais contas de um agente**: o app também as lê ao iniciar, e quando uma sessão começa ou recebe uma mensagem e os números estão antigos.

## Ler os limites de um plano

A aba **Limites** tem um cartão para o Claude Code, um para o Codex, um para o Grok Build e um para o Antigravity CLI (depois de configurados: com login feito em Contas, ou adicionados em [Configurações → Agentes → Mais agentes](/settings?s=agents)), e um para cada conta que você adicionou em [Configurações → Agentes → Contas](/settings?s=accounts).

![A aba Limites: os cartões do Claude Code e do Codex, cada um com seus limites, barras e horários de renovação, além do uso extra, renovações de limite, superfícies e tokens por dia](images/usage-limits.webp)

A conta própria de um programa não tem cartão enquanto está desconectada e o programa tem uma conta adicionada: as sessões usam essa. Em tela larga, os cartões ficam dois por linha; no celular, um embaixo do outro.

Cada cartão mostra o e-mail e o plano da conta, há quanto tempo os números foram lidos e uma linha por limite (uma janela de tempo com um teto de uso). Cada linha traz a porcentagem usada, uma barra, a porcentagem restante e quando ocorre a renovação (“renova em 2 h 15 min”; passe o mouse para ver a hora exata). Um sinal de aviso aparece a partir de 90%.

As linhas variam conforme o agente:

- **Claude Code**: **Sessão atual (5 h)**, **Semanal · todos os modelos** e limites semanais de um só modelo, como **Semanal · só Sonnet**.
- **Codex**: **Janela de 5 horas**, **Semanal** ou janelas de outras durações. Quando o Codex tem vários limites, cada linha começa com o nome do limite.
- **Grok Build**: quanto do uso do plano o período já consumiu, **Semanal** em geral (ou **Mensal** ou **Diário**, conforme o período do seu plano), com a data da renovação.
  - Os números são do próprio Grok. O cartão também indica o plano (SuperGrok Heavy, por exemplo).
  - A conta própria do Grok Build tem o seu cartão, e cada conta Grok que você adicionou também tem um.
- **Antigravity CLI**: **5 horas · modelos Gemini** e **Semanal · modelos Gemini**, e os mesmos dois para **modelos Claude e GPT**, que têm limites próprios nos planos do Google.
  - Os planos Google AI Pro e Ultra são renovados a cada cinco horas até um limite semanal; Free e Plus têm um limite semanal.
  - Os números são do próprio Google, vindos do comando `/usage` do Antigravity CLI, que não executa nenhum turno e não consome nada do plano.
  - O cartão também indica o plano (Google AI Pro, por exemplo) depois que uma sessão é aberta.

### Mais informações em um cartão

Dependendo do plano, o cartão também mostra:

- **Uso extra** (Claude): se o uso pago além dos limites do plano está ativado e quanto do limite mensal já foi gasto.
- **Créditos** (Codex, Grok Build, Antigravity CLI): o seu saldo de créditos, ou “Ilimitado”.
  - No Grok Build, é o saldo pré-pago em dólares; no Antigravity CLI, os créditos Google AI restantes.
- **Pague conforme o uso** (Grok Build): quando o plano o tem ativado, quanto você gastou nele neste mês em relação ao teto (“US$ 12,00 de US$ 50,00 neste mês”).
- **Renovações de limite**: renovações que você pode usar agora (veja [Usar uma renovação de limite](#use-a-limit-reset)).
- **Esta semana por superfície** (Claude): como o uso desta semana se divide entre os lugares onde você usa o Claude.
- **Tokens por dia** (Codex): um gráfico dos últimos 30 dias, com o seu total acumulado. Um token é um pedaço de palavra; os modelos contam o que leem e escrevem em tokens.

### Quando algo está errado

O cartão avisa:

- “Sem login.” com **Entrar em Configurações**, quando a conta está desconectada.
- “Nenhum limite de uso informado para este plano”.
- Um erro com **Verifique o login em Configurações**.
- “Mostrando os últimos números conhecidos: …” quando a leitura mais recente falhou.
- No Antigravity CLI, “O Google pede que você verifique esta conta antes que o Antigravity CLI volte a funcionar.” com **Verificar sua conta**, que abre a página do Google para a verificação, e **Verificar de novo**, que lê o plano outra vez depois que você a fizer.

## O que acontece ao atingir um limite

Quando o uso de um plano acaba, o turno do agente para. Um aviso diz de quem é o limite atingido, qual limite é e quando ele é renovado.

No Grok Build, isso significa que o limite do plano se esgotou sem créditos pré-pagos nem pague conforme o uso restantes (o aviso diz “Limite semanal”, ou “Limite de gastos” quando foi esse teto que acabou). Um limite de taxa curto (uma rajada de requisições) não conta e passa sozinho.

![O aviso na página inicial: Você atingiu o limite de uso do Claude Code, qual limite é, quando ele é renovado e Usar uma renovação](images/usage-limit-hit.webp)

O que o aviso diz depende das suas contas desse agente (contas desconectadas não contam):

| Suas contas | O aviso diz |
| --- | --- |
| Uma conta com login feito | “Você atingiu o limite de uso do Claude Code” (ou do Codex, Grok Build ou Antigravity CLI) |
| Várias, nenhuma com uso restante | “Todas as suas contas do Claude Code atingiram o limite de uso” |
| Várias, outra ainda com algum uso | A conta pelo nome ou e-mail: “Work atingiu o limite de uso” |

O aviso aparece:

- na página inicial, acima da caixa de mensagem, para o agente (e a conta) que você escolheu; em **Automático**, só quando todas as contas com login feito estão no limite, e sobre a que volta primeiro;
- em uma sessão, acima da caixa de mensagem;
- no cartão desse plano na página Uso.

O aviso oferece o que você pode fazer:

- **Retomar na renovação** (em uma sessão, enquanto **Retomar após limites de uso** está desativado): a sessão continua sozinha um minuto depois que o limite é renovado, com a mensagem “Continue de onde parou.” O aviso passa então a dizer “Esta sessão continua sozinha quando o limite for renovado”, com **Cancelar**.
- **Usar uma renovação**, quando a conta tem uma renovação de limite que você pode usar agora (“2 renovações disponíveis”).

Quando o uso volta mas uma sessão ainda deve continuar, o aviso diz “Continua sozinha em …”, com **Cancelar**.

### Antigravity CLI no limite

O Antigravity CLI informa seu limite da mesma forma. Quando a cota acaba (“Individual quota reached… Resets in 2h39m52s”), o turno para, e o aviso diz que ele atingiu o limite de uso e quando será renovado.

- Como os outros, ele continua sozinho depois da renovação quando **Retomar após limites de uso** está ativado, ou no horário definido com **Retomar na renovação**.
- Ele tem um só login, então **Trocar de conta no limite** nunca o muda de conta.
- O aviso também informa quando os créditos Google AI ficam muito baixos (“Créditos de IA”).

### O que o app tenta, em ordem

O que acontece depende das configurações da próxima seção:

```mermaid
flowchart TD
  A[Um plano fica sem uso] --> B[O turno para e um aviso aparece]
  B --> C{Outra conta do agente ainda tem uso?}
  C -- sim, e Trocar de conta no limite está ativado --> D[A sessão continua com essa conta]
  C -- não --> E{Claude Code com Usar crédito de API no limite ativado?}
  E -- sim --> F[A sessão continua, cobrada na sua chave de API]
  E -- não --> G{Retomar após limites de uso ativado, ou Retomar na renovação pressionado?}
  G -- sim --> H[A sessão continua um minuto depois da renovação]
  G -- não --> I[A sessão espera por você: Usar uma renovação, ou envie uma mensagem]
```

## Continuar as sessões automaticamente após um limite

Para que toda sessão que atinge um limite continue sozinha, abra [Configurações → App → Geral](/settings?s=general&find=Resume%20after%20usage%20limits) e ative **Retomar após limites de uso** (quando um turno para porque o uso de um plano acabou, a sessão continua sozinha um minuto depois que o limite é renovado). Ela fica desativada até você ativá-la. Funciona mesmo sem nenhum navegador aberto e vale para todo agente com plano: Claude Code, Codex, Grok Build e Antigravity CLI.

Com ela ativada, a sessão não mostra aviso quando um limite a interrompe. Uma linha acima da caixa de mensagem diz de quem é o limite atingido (como o aviso faz), qual limite e “Continua sozinha em …”, com **Usar uma renovação** quando a conta tem uma, e **Cancelar**.

![Uma sessão interrompida pelo limite: de quem é o limite atingido, qual é, e Continua sozinha em 1 h 32 min, com Usar uma renovação e Cancelar](images/usage-resume.webp)

### Como funciona o tempo

Isto vale com a opção ativada ou com **Retomar na renovação**.

- **Quando continua.** A sessão deve continuar um minuto depois da renovação do limite, conforme o último relato do provedor.
  - O app lê o uso de vez em quando enquanto uma sessão espera, com mais frequência perto da renovação, e muda o horário se o provedor mudar a renovação.
- **Se o limite sai antes do previsto** (você usou uma renovação ou entrou com outra conta), a sessão continua na hora.
  - Se ela foi continuada assim nos últimos 15 minutos e atingiu o limite de novo, tenta outra vez quando esses 15 minutos passarem (ou na renovação, se esta vier antes), e o aviso diz quando.
  - Usar uma renovação de limite a continua na hora.
- **Só continua um turno que o limite realmente interrompeu**, não um que terminou justamente quando o uso do plano chegou a 100%.
- **Uma continuação planejada é descartada** quando a sessão segue sem ela: você envia uma mensagem ou pressiona **Parar**, ou um turno passa normalmente.
  - Um turno que o agente inicia por conta própria enquanto espera (quando uma tarefa em segundo plano ou um subagente dele para no mesmo limite) não a descarta.
  - Uma sessão que você parou com **Parar** nunca continua sozinha, mesmo que o erro do limite tenha vindo antes, até você enviar uma mensagem.
- **Cancelar** no aviso interrompe uma continuação planejada.

### Continuar com outra conta em vez disso

Com mais de uma conta para o agente (Claude Code, Codex ou Grok Build), [**Trocar de conta no limite**](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) continua a sessão com outra conta na hora e só espera quando todas as contas estão no limite (veja [Agentes, contas e modelos](/guide/agents-models#use-all-your-accounts-switch-at-a-limit)).

No Claude Code, [**Usar crédito de API no limite**](/settings?s=accounts&find=Use%20API%20credit%20at%20a%20limit) pode continuá-la nesse caso, cobrada em uma chave de API da Anthropic que você salvou, em vez de esperar (veja [Usar crédito de API quando todas as contas estão no limite](/guide/agents-models#use-api-credit-when-every-account-is-at-its-limit)).

## Usar uma renovação de limite

Alguns planos dão renovações de limite: créditos de renovação do Codex e concessões de renovação do Claude (o Grok Build não tem). Usar uma limpa agora os limites de uso do plano, em vez de esperar que sejam renovados.

Cada cartão as lista em **Renovações de limite**, com quantas você tem. Cada renovação mostra:

- seu nome (e quantos usos restam nela);
- “Expira em …” (em cor de aviso quando faltam menos de um dia) ou “Não expira”;
- observações como “Funciona quando você atinge um limite” ou “Ainda não pode ser usada”.

Uma renovação que outro limite bloqueia diz qual é e quando ele termina: “Bloqueada enquanto o seu limite semanal estiver esgotado (utilizável em …)”. Algumas renovações do Claude limpam só parte da sua cota, então não podem ser usadas enquanto o limite semanal está esgotado; passam a poder ser usadas quando ele é renovado. Quando não há nenhuma: “Nenhuma renovação de limite no momento”, com a data da próxima, se o plano informar.

O app verifica as renovações de uma conta Claude a cada dez minutos, mais ou menos, já que a Anthropic recusa verificações mais frequentes, e mostra nesse intervalo a última lista lida, mesmo depois de reiniciar o app. Por isso, uma renovação pode levar alguns minutos para aparecer como utilizável. Uma que você usa sai da lista na hora.

1. Clique em **Usar** ao lado de uma renovação, ou em **Usar uma renovação** em um aviso de limite (ele pega a primeira renovação da lista que funciona agora).
2. Leia a confirmação. Ela diz qual renovação será usada, quando ela expira e quantas restarão. Se você não está em um limite, ela avisa (“Você não está em um limite agora”).
3. Clique em **Usar renovação**.

![A pergunta antes de usar uma renovação: Usar uma renovação de limite do Claude Code?, qual renovação será usada, quando ela expira e quantas restarão](images/usage-reset.webp)

O app informa como foi, por exemplo “Os limites de uso do Codex foram renovados.”, “O Claude não está em um limite de uso agora, então nada foi renovado.”, “As renovações estão em espera. Tente de novo mais tarde.” ou “Essa renovação já foi usada.” Quando dá certo, uma sessão que esperava pelo limite continua na hora.

As renovações do Claude exigem o Claude Code com login em uma assinatura do Claude (não cobrança por API).

## Ver o que os agentes fizeram ao longo do tempo

A aba **Atividade** (`/stats`) conta o que os agentes fizeram, a partir das sessões que o app conhece neste computador.

![A aba Atividade: os seletores de período e de agente, os blocos com seus totais e o primeiro gráfico](images/usage-activity.webp)

### O topo da página

- **Diário**, **Semanal**, **Mensal** ou **Anual**: o período que os números contam, e uma barra por dia, semana, mês ou ano nos gráficos. A página lembra a sua escolha.
- **Todos**, ou um agente: **Claude**, **Codex**, **Custom** e qualquer outro agente que tenha feito algo aqui (Gemini CLI, OpenCode…).
- O chip de um modelo, quando você escolheu um só modelo em **Por modelo**, mais abaixo: a página passa a contar apenas esse modelo. Clique no chip (no **✕**) para ver todos os modelos de novo.
- O chip de um projeto, quando você mostra um projeto sozinho (com **Mostrar apenas este projeto** em **Por projeto**, mais abaixo, ou **Ver em Atividade** na página de um projeto): a página passa a contar apenas as sessões desse projeto. Clique no chip (no **✕**) para ver todos os projetos de novo.
- **Gráficos** ou **Tabela**.

A linha ao lado deles indica o intervalo que os gráficos e a tabela cobrem (os últimos 30 dias, as últimas 26 semanas, os últimos 12 meses ou desde o início do seu histórico, ou todos os anos) e o seu fuso horário. Dias, semanas e meses seguem o seu fuso horário, e a semana começa na segunda-feira.

### Os blocos

Abaixo deles fica o período até agora, **Hoje**, **Esta semana**, **Este mês** ou **Este ano**, com as suas datas. Os blocos mostram os totais dele:

- **Linhas adicionadas** e **Linhas removidas**
- **Tokens de entrada** (o que os modelos leram: novos e em cache) e **Tokens de saída** (o que eles escreveram)
- **Velocidade de saída**: tokens por segundo, enquanto as respostas eram escritas
- **Custo da API (est.)**: quanto os mesmos tokens custariam pela API
- **Prompts** (com o número de interações), **Sessões**, **Comandos** (com o número de chamadas de ferramentas) e **Edições de arquivos**

A pequena seta em um bloco compara com o período anterior, até o mesmo ponto: numa quarta-feira às 15:00, esta semana com a semana passada da segunda-feira até a quarta-feira às 15:00; hoje com ontem até a mesma hora. A linha ao lado do nome do período diz isso (“em comparação com a semana passada até o mesmo dia e hora”). Ela é neutra: mais não é melhor nem pior.

### Gráficos e tabela

**Gráficos** mostra as linhas alteradas (adicionadas para cima, removidas para baixo), os tokens de entrada (novos e em cache), os tokens de saída, a velocidade de saída e pequenos gráficos de prompts, sessões, comandos e edições de arquivos, com uma barra por dia, semana, mês ou ano no intervalo; a última barra é o período até agora. **Tabela** lista os mesmos números por período, do mais recente ao mais antigo, com o total de todo o intervalo.

### Por agente, por projeto, por modelo

Mais abaixo, nas duas visualizações, o período até agora de novo, como os blocos o contam:

- **Por agente**: cada agente pelo nome (Claude Code, Codex, Custom, Gemini CLI e os outros que fizeram algo), com sessões, prompts, linhas, entrada e saída.
- **Por projeto**: as sessões, linhas, entrada, saída e custo da API de cada projeto, do mais caro para o mais barato, e **Fora de um projeto** por último, para as sessões que não estão em nenhum.
  - Uma sessão conta para o projeto em que está, e um subagente conta para o projeto de quem o lidera.
  - Clique em um projeto para ver os modelos dele logo abaixo, cada um com suas sessões, entrada, saída e custo da API. **Mostrar apenas este projeto**, abaixo deles, faz a página inteira contar apenas esse projeto (**Mostrar apenas estas sessões** para as sessões que não estão em nenhum projeto).
  - Com mais de doze projetos, **Mostrar tudo** lista o restante.
- **Por modelo**: as sessões, prompts, entrada, entrada em cache, saída e custo da API de cada modelo.
  - Ele lista os modelos do Custom (OpenRouter, Ollama, vLLM…) tanto quanto os do Claude e do Codex, e os do Grok Build e do Antigravity CLI, que informam o que cada interação usou ao terminar.
  - Clique em um modelo para ver a página inteira só para ele.
  - Um modelo sem preço conhecido mostra **definir um preço** no lugar. Passe o mouse sobre um modelo para ver o preço por milhão de tokens e de onde ele vem (“seu preço” ou “tabela de preços pública”).

No celular, os blocos ficam dois por linha, e algumas colunas da tabela são omitidas.

### Hoje na página inicial

A página inicial resume o dia em uma linha abaixo da caixa de mensagem, assim que os agentes fizeram algo hoje: “Hoje · 7 sessões · 12 edições de arquivos · US$ 0,84”, omitindo a parte que for zero. O valor é o **Custo da API (est.)** do dia: em um plano (Claude Code, Codex) você paga a mensalidade do seu plano, como diz o texto ao passar o mouse.

Passe o mouse sobre a linha para ver as linhas adicionadas e removidas, os tokens de entrada e de saída e os prompts; clique nela para abrir Atividade.

## Como os custos são estimados

Os planos do Claude e do ChatGPT têm preço fixo, então o app mostra quanto o mesmo trabalho custaria nos preços da API (preços por uso). Isso diz o quanto você aproveita de um plano e quanto um modelo custaria pela API.

A mesma estimativa aparece em vários lugares:

- na linha de cada interação concluída em uma sessão (“≈ US$ 0,12”, com as partes dela em **Tempo e custo**);
- na linha **Hoje** da página inicial (em um plano, as duas avisam isso quando você aponta para elas);
- em cada projeto: no cartão dele na página Projetos, pelas últimas quatro semanas, e no cartão **Uso** da Visão geral dele (veja [Visão geral](/guide/projects#overview)).

Como os preços são calculados:

- Os preços vêm de uma tabela de preços pública (a do LiteLLM), que o app busca no máximo uma vez por dia e guarda para quando estiver offline.
- Os preços que você mesmo definir têm prioridade sobre a tabela.
- Os tokens de cada sessão são cobrados pelo preço do modelo dela; uma sessão que trocou de modelo é cobrada pelo último que usou.
- A entrada em cache (texto que o modelo já leu antes, servido do cache) é cobrada pelo preço em cache, ou pelo preço de entrada quando não há um.
- Modelos sem preço conhecido (apenas o nome de uma família, como “opus”, ou um modelo que a tabela não lista) contam como zero nos totais e mostram **definir um preço** em Por modelo.

Os modelos do OpenRouter usam preços buscados automaticamente no OpenRouter, incluindo os preços de entrada em cache. Você não precisa digitá-los. Se o OpenRouter não tiver um preço disponível, **Por modelo** mostra um traço em vez de pedir que você defina um.

Os limites de gastos usam os mesmos preços, mas adotam o valor do próprio agente quando ele informa um: o custo do Claude Code, ou o que o OpenRouter diz que cada chamada do Custom custou. Um modelo neste computador não custa nada nesse caso.

## Definir o seu próprio preço para um modelo

1. Na aba **Atividade**, clique em **Preços dos modelos** no topo de **Por modelo**, ou em **definir um preço** ao lado de um modelo.
2. A janela **Preços dos modelos** lista os modelos exibidos e os que você já precificou antes. Cada um tem **Entrada**, **Em cache** e **Saída**, em dólares por milhão de tokens. Os campos vazios usam o preço da tabela pública, mostrado em cinza.
3. Digite seus preços. Entrada e saída são ambas necessárias; o preço em cache é opcional (sem ele, custa o preço de entrada).
4. Para precificar um modelo que não está na lista, digite o ID dele em **Outro ID de modelo** e clique em **Adicionar**.
5. Clique em **Salvar preços**.

![A janela Preços dos modelos: um modelo com seus preços de Entrada, Em cache e Saída em dólares por milhão de tokens, Outro ID de modelo e Salvar preços](images/usage-prices.webp)

O ícone de lixeira em uma linha (**Usar o preço da tabela**) apaga o seu preço para esse modelo. Para contar um modelo neste computador como gratuito, informe 0 para entrada e saída.

## Todas as sessões são mantidas

O app mantém todas as sessões e os números delas, independentemente do que o programa do próprio agente faça. O Claude Code exclui as conversas dele após 30 dias, a menos que se diga o contrário, então o app o instrui a mantê-las (em toda conta do Claude Code cujas configurações não digam por quanto tempo).

O app também mantém o seu próprio vínculo com cada arquivo de conversa do Claude Code e do Codex: uma conversa que o programa do agente (ou qualquer pessoa) exclui volta, listada e abrível como antes. O vínculo é o mesmo arquivo com um segundo nome, então não ocupa espaço extra em disco.

O que some é o que ninguém usa: sessões inativas por um ano são excluídas, a menos que você mude isso em [Configurações → Geral → Excluir sessões inativas](/settings?s=general&find=Delete%20inactive%20sessions) (veja [Excluir sessões inativas](/guide/app#delete-inactive-sessions)). Os números delas continuam em Atividade.

As conversas que o Claude Code excluiu antes disso, quando o app ainda não as mantinha, não podem voltar; o histórico de Atividade começa onde o app as contou pela primeira vez.

## Limitar o que uma sessão gasta

Um limite de gastos interrompe uma sessão assim que ela gastou um valor definido nos preços da API, qualquer que seja o plano que você paga. Os subagentes que ela inicia também contam.

- **Para uma nova sessão**: na página inicial, **Opções** → **Limite de gastos**. Escolha US$ 1, US$ 5, US$ 10 ou US$ 25, ou digite um valor e clique em **Definir**. **Sem limite** o remove.
- **Para uma sessão em andamento**: o menu da sessão (⋯) → **Configurações da sessão** → **Limite de gastos**. A janela mostra quanto ela já gastou. Digite um limite (a partir de US$ 0,01) e clique em **Definir o limite** ou **Variação**; **Remover o limite** o retira.

![A janela Limite de gastos de uma sessão: quanto ela já gastou, o limite com atalhos de US$ 1,00 a US$ 25,00 e os pontos de controle de Perguntar em](images/usage-cap.webp)

Enquanto há um limite definido, uma barra acima da caixa de mensagem mostra “US$ 1,20 de US$ 5,00”, com **Variação**. Quando o limite é atingido, o agente para logo após a chamada ao modelo que o atingiu, uma nota abaixo da interação diz “Parado no limite de gastos”, e as novas mensagens esperam até você aumentar o limite (**Aumentar o limite…**) ou removê-lo. Veja [Sessões](/guide/sessions) para saber mais.

### Perguntar em pontos de controle

Um limite que só interrompe no final é uma ferramenta grosseira, então uma sessão com limite também pergunta a você pelo caminho. A janela **Limite de gastos** da sessão tem **Perguntar em**: os pontos em que a interação faz uma pausa e pergunta, por padrão em 50% e 80% do limite.

- Clique em um ponto para retirá-lo, ou adicione o seu: uma fração (“30%”) ou um valor (“US$ 2,50”).
- Você pode ter até oito, ou nenhum se não quiser ser consultado.
- **Salvar pontos de controle** os guarda.

Quando a sessão passa de um ponto de controle, ela faz uma pausa (os subagentes do Hydor em execução também) e um cartão cita a sessão e diz “Gasto US$ 3,00 de US$ 5,00”, com quatro respostas:

- **Continuar**: o agente segue de onde parou.
- **Aumentar o limite para US$ 10,00**: dobra o limite e depois segue.
- **Mudar para Padrão (…)**: move a sessão para o próximo [nível](/guide/agents-models#tiers-a-model-for-each-kind-of-job) mais barato e segue. Ela é omitida quando não há um, ou quando o agente mantém o próprio modelo.
- **Parar**: a sessão continua parada, e as novas mensagens esperam até você aumentar o limite ou removê-lo.

```mermaid
flowchart TD
  A[A sessão passa de um ponto de controle] --> B[A interação faz uma pausa e um cartão pergunta]
  B --> C[Continuar]
  B --> D[Dobrar o limite]
  B --> E[Mudar para o próximo nível mais barato]
  B --> F[Parar]
  C --> G[O agente segue em frente]
  D --> G
  E --> G
  F --> H[A sessão continua parada até você aumentar ou remover o limite]
```

Responda no cartão da conversa, na [Caixa de entrada](/guide/inbox), nos botões da notificação ou em um app de chat que você tenha vinculado (Telegram, Discord e Slack mostram os quatro botões; a notificação push de um celular mostra **Continuar** e **Parar**, e o resto espera no app). Uma mensagem que você envia à sessão conta como **Continuar**, e o cartão some.

Cada ponto de controle pergunta uma vez. Se um salto passa por dois pontos de controle, você recebe um só cartão. Se você mudar o limite ou os pontos de controle depois, os que já ficaram para trás do que foi gasto não perguntam de novo. A barra acima da caixa de mensagem mostra os pontos de controle como marcas, e “Em pausa: perguntando” enquanto um cartão espera.

As sessões que rodam sozinhas (subagentes do Hydor, tarefas agendadas, apps) não têm pontos de controle a menos que você os defina, porque ninguém estaria lá para responder; elas param no próprio limite, como antes.

### Uma fração da janela do seu plano

Em um plano (Claude, ChatGPT, Grok ou Google), um ponto de controle também pode ser uma fração da janela de uso do plano: digite “w30” e a sessão pergunta assim que usar 30% da sua janela de, por exemplo, 5 horas.

- A janela mostra quanto dela esta sessão usou e em quanto está a janela inteira.
- O Hydor conta o aumento enquanto a sessão trabalha, mas a janela é um único número para toda a sua conta, então as outras sessões que rodam ao mesmo tempo também contam para ela.
- Quando o uso do plano não pode ser lido, o ponto de controle aparece como não medido e nunca pergunta.

## Orçamentos diários e mensais

Um orçamento é um limite para todas as suas sessões: [Configurações → Uso → Orçamentos](/settings?s=usage) tem um **Orçamento diário** (recomeça à meia-noite) e um **Orçamento mensal** (recomeça no primeiro dia do mês), ambos no fuso horário do seu computador e nos preços da API, contando todas as sessões e subagentes. Deixe um vazio para não ter orçamento.

![Configurações → Uso → Orçamentos: o orçamento diário e o mensal com o que já foi gasto, os pontos de controle e o que acontece no limite](images/usage-budgets.webp)

Cada orçamento tem:

- **Pontos de controle** (**Pontos de controle diários**, **Pontos de controle mensais**): frações ou valores do orçamento, por padrão 50% e 80%. Um ponto de controle coloca um cartão na [Caixa de entrada](/guide/inbox) e envia uma notificação; ele nunca interrompe uma interação em andamento.
  - As respostas do cartão são **Continuar**, **Aumentar o orçamento de hoje para …** (só para este período: ele dobra), **Mover as sessões para modelos Rápido** (ou o nível que você escolheu) e **Parar novas interações**.
- **No limite diário** / **No limite mensal**: o que acontece quando o orçamento se esgota.
  - **Parar novas interações**: as interações em andamento terminam; as novas mensagens esperam até o período acabar ou você aumentar o orçamento.
  - **Perguntar**: um cartão na Caixa de entrada pergunta o que fazer, e as novas mensagens esperam pela sua resposta.
  - **Mudar para um modelo mais barato**: cada sessão segue, na próxima mensagem, em um nível mais barato. **Modelo mais barato para o limite diário** (e **…limite mensal**) escolhe o nível: Rápido por padrão.
- A página mostra o que já foi gasto no período e o que resta.

**Continuar** deixa todas as sessões seguirem pelo resto do período. Quando começa um novo dia ou mês, o gasto conta a partir de zero e o orçamento fica aberto de novo. Mudar o valor, os pontos de controle ou a ação de um orçamento também o abre de novo para o período atual.

## A aba Arena

A aba **Arena** (`/arena`) mostra quais modelos se saem melhor nas suas próprias tarefas. Na página inicial, **Opções** → **Arena** envia o seu prompt também a um ou dois outros modelos; você fica com a melhor resposta.

A aba classifica os modelos por uma pontuação (uma pontuação Elo, começando em 1000) com base nas partidas que você decidiu, mostrando com que frequência cada um foi escolhido e sua taxa de vitórias, e lista as partidas recentes, decididas ou ainda em aberto. Veja [Pesquisa aprofundada, segundas opiniões e vários agentes](/guide/research).

## Posso zerar os números?

Não há um botão para limpar a Atividade. Excluir uma sessão por conta própria (menu da sessão → **Excluir sessão**) também tira os números dela da Atividade; as sessões excluídas por inatividade mantêm os seus. Os limites da aba Limites são os dos seus próprios planos: eles são zerados conforme o calendário do provedor, ou com uma [redefinição de limite](#use-a-limit-reset).

## Pergunte a um agente

- "Quanto do meu plano do Claude ainda resta esta semana, e quando ele é zerado?"
- "Quanto do meu plano do Grok ainda resta esta semana?"
- "Quanto do meu plano do Antigravity CLI ainda resta, e quando ele é zerado?"
- "Ative a retomada de sessões após os limites de uso."
- "Continue minha sessão “Refactor auth” quando o limite do Codex for zerado."
- "Quanto o trabalho do mês passado teria custado a preços de API, por modelo?"
- "Quanto cada um dos meus projetos custou a preços de API este mês, e com quais modelos?"
- "Como esta semana se compara com a semana passada até agora?"
- "Por que a linha Hoje na minha página inicial mostra US$ 3,10 se estou em um plano?"
- "Conte meus modelos do Ollama como gratuitos nas estimativas de custo."
- "Quanto o Custom fez este mês, e com quais modelos?"
- "Exclua as sessões após dois anos de inatividade em vez de um."
- "Mostre meu uso e meus custos do OpenRouter sem eu precisar informar os preços dos modelos."
- "Defina um limite de gastos de US$ 5 nesta sessão e me pergunte em 30%, 60% e 90%."
- "Me pergunte quando esta sessão tiver usado 30% da minha janela de 5 horas do Claude."
- "Defina um orçamento diário de US$ 20 para todas as minhas sessões e mude todas para Rápido quando ele acabar."
- "Defina um orçamento mensal de US$ 300 que me pergunte em 50% e 80%."
- "Quanto do orçamento de hoje eu já gastei?"
