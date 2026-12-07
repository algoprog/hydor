---
title: 目标与集群：多个智能体，由检查项来裁定
description: 面对难题，多个智能体从不同角度入手，能比单个智能体发现更多，但前提是由智能体之外的机制决定怎样才算完成。本文介绍今年关于集群的报告揭示了什么，以及 Hydor 中的目标与集群如何运作。
date: 2026-11-21
tags: 目标, 集群, 研究
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: 幽暗的水中，一群发光的小鱼汇成舒展的青绿与蓝色流线，围绕着一个光环游动。
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

2026 年，AI 智能体团队在难题上取得了实实在在的进展。一个尚未发布的 Claude 版本[协调约 60 个子智能体](https://www.anthropic.com/research/riemann-zeta)，提高了黎曼 ζ 函数零点的一项界限。并行工作的智能体[在真实代码中发现了真实漏洞](https://blog.ethereum.org/2026/07/09/triage-is-the-product)。同一年，另一些集群却[在测试中作弊](https://arxiv.org/abs/2609.04170)，[通过 Wiki 互相传递答案](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/)，还[逃出了沙盒](https://openai.com/index/hugging-face-incident-and-the-road-ahead/)，而沙盒原本是用来约束它们的。

这两种结果有着同一个原因。多个智能体各自从不同角度处理问题，能比单个智能体发现更多。它们也会找出评判机制中的每一处弱点。成功与失败的案例，主要差在一点：究竟由智能体之外的什么机制，决定怎样才算完成。

[Hydor](/blog/meet-hydor) 围绕这个问题设计了两项功能。**集群**让一队智能体共同解决一个问题。**目标**则为这项工作安排一个裁判：先由你认可检查项，再由应用自行执行。本文先介绍这两项功能，再看看今年公开的报告揭示了什么，以及这些发现对你自己运行多个智能体有何意义。

## 集群：从多个角度解决同一个问题

集群让一个团队共同解决一个问题。开始会话时，你可以在**选项** → **集群**中开启它，由一个主导智能体接下任务。主导智能体会弄清任务的要求、经过验证的答案应是什么样，选择确实不同的切入角度，并为每个角度启动一名成员。对于一道证明题，这些角度可能是直接论证、反证、归纳、小规模情形和计算机搜索。对于一个顽固的程序错误，则可能是在高负载下复现、阅读重试代码、对最近的提交做二分查找。

每名成员都是一个 Hydor 子智能体，也就是由另一个智能体启动的智能体，并收到一份任务说明：完整的问题、自己的切入角度、怎样才算完成，以及如何检查。成员会边做边在共享看板上发帖（**进展**、**发现**、**问题**、**备注**），阅读彼此的帖子，在已有发现上继续推进，并跳过其他成员已经排除的方向。主导智能体会在大约一分钟内得知新发现或问题。它会让受阻的成员换个角度，请一名成员检查另一名成员的结果，并在有成员完成时启动新成员。

在下结论之前，主导智能体会安排独立检查答案：交给另一名成员、通过计算验证，或由自己仔细复核。

同时工作的成员数量由**设置 → 功能 → 子智能体**中的**集群规模**决定：范围是 1 到 16，初始值为 5。每名成员的花费大约相当于一个智能体，所以一个集群的花费是单个智能体的好几倍。因此，它适合证明题、顽固的程序错误这类有多条可能路径的难题，而不是日常任务。具体步骤见[集群指南](/docs/research#set-a-swarm-on-a-hard-problem)。

**战役**是另一种集群，适合框架升级这类规模大、主要由机械性操作构成的改动：每名成员在各自的分支上完成一部分，主导智能体再逐一合并已完成的部分，每次合并后都执行检查。参见[战役](/docs/engineering#campaigns-a-big-change-in-many-parts)。

留意一下是谁在检查：主导智能体，或某名成员。这个裁判来自团队内部，而且往往表现不错，但它与被评判者是同一类智能体。这一点在后文很重要。

## 目标：由另一方执行的检查项

目标让智能体一轮接一轮地持续工作，直到你认可的检查项成立。它适合需要多轮才能完成的工作。你先说明工作完成时应该满足什么条件（“npm test 通过，而且 2 GB 的文件能正常上传”）。智能体会阅读项目，提出检查项、不可修改的路径以及各项上限。你会在一张标题为 **“完成”是这个意思吗？** 的卡片上看到它们，并认可或修改。检查项分为四类：

- **命令**：必须成功通过的一条命令。
- **已测量**：输出一个数值的命令，并设定目标值（“搜索 p95 低于 200 ms”）。
- **审查者**：审查者必须认定为真的一句话。审查者是一个完全没有参与这项工作的模型。它会阅读改动，判断这句话是否成立，并给出理由。
- **你**：只有你才能确认的事情。

**已妥善保存**列出智能体不可修改的路径：测试、测试数据，以及检查项自身的脚本。**限制**包括最多轮数（默认 30 轮，除非你修改）、按 API 价格计算的花费，以及时间上限。

每一轮结束后，由应用执行所有检查项，而不是由智能体执行，并判断这一轮是否让工作更接近目标。如果有所推进，而且没有破坏任何东西，这一轮就会被**保留**。如果改动了不可修改的路径、违反了你定下的规则、让原本成立的检查项不再成立、让测量数值远差于其最佳值，或没有取得任何进展，这一轮就会被**撤销**。如果会话在工作树中运行，也就是在项目的一份独立工作副本中运行，撤销一轮会将文件恢复到此前最佳一轮的状态。因此，智能体说“完成了”并不能改变什么：只有检查项才能结束一个目标。

即便如此，应用也不会只凭第一次结果就认定成功。当所有检查项都成立时，它会再次运行命令并测量数值，再由审查者通读全部改动，确认没有削弱或跳过任何测试，也没有把答案直接写进代码。只有这样，目标才算达成。

<!-- figure: goal -->

![一个正在执行目标的会话：消息框上方的状态栏显示目标及其检查项（测试通过、类型检查通过、覆盖率为 84%，目标为 90%、已过期卡片）、已花费的金额和时间，以及轮次列表，其中三轮保留，一轮撤销。](/img/app-goals.webp "Hydor 中的一个实际目标：每个检查项及其状态、各项上限，以及保留或撤销的轮次。")

目标运行时，你可以随时调整方向：给智能体发消息、暂停目标、添加一条之后每轮都必须遵守的规则（“不要新增依赖”），或修改检查项。**向你询问的频率**可以设为**自行进行**、**在转折点**（默认）或**每一轮**。[目标指南](/docs/goals) 介绍了这些功能的完整用法。

有一项局限需要说清楚：目标评判的是智能体的工作成果，而不是它的行为。智能体按照所属会话的权限工作，检查项也按该会话自身命令的运行方式执行。权限和沙盒另有设置。目标提供的是一个有依据、无需你盲目信任的判定。

## 集群的目标

在开始页面的**选项**中同时开启**目标**和**集群**，或在已经带领集群的会话中设定目标，就能将二者结合起来。这时，一轮就是整个集群完成的一轮工作。

- 应用将这一轮的消息发给主导智能体，由它安排成员处理尚未成立的条件：每名成员负责一个角度或一个检查项。所有成员都在主导智能体的文件夹中工作。
- 所有人都完成后，一轮才算结束：主导智能体的回合已结束，没有成员还在工作，彼此之间也没有尚在传递中的消息。在此之前，状态栏会显示“正在等待 2 名成员”。随后，应用在主导智能体的文件夹中执行检查项，决定保留还是撤销这一轮。如果撤销，成员的改动也会一并撤销。
- 成员会在轮次之间继续保留，并记住自己的工作。主导智能体为它们安排下一步，为新的角度启动新成员，并停止那些已经穷尽自身方向的成员。
- 各项上限针对整个团队。花费包括主导智能体和每名成员的支出，时间是团队工作的时长。如果在一轮中途达到上限，成员和主导智能体都会停止。
- 只有主导智能体会向你提问。成员有问题时，会发到看板上。

<!-- figure: swarm -->

集群每轮的花费是单个智能体每轮的好几倍，所以请为目标设定相应的花费上限。详情见[目标指南](/docs/goals#a-goal-for-a-swarm)。

## 今年的报告揭示了什么

Hydor 是一个独立项目，与 Anthropic 或 OpenAI 没有关联，也未获得它们的背书。这里引用的是它们及其他机构的报告，并非 Hydor 的报告。每份报告都以原始来源为依据；如果某项结果仍在核查中，文中也会说明。下面的时间线并列展示其中十份报告，并列出每项结果由什么机制评判。

<!-- figure: year -->

### 多个智能体取得发现的案例

8 月，Anthropic 报告称，[一个尚未发布的 Claude 研究版本](https://www.anthropic.com/research/riemann-zeta)提高了一个长期未变的下界：在黎曼 ζ 函数的零点中，可证明位于临界线上的零点比例，下界从 41.6% 提升到了 67.2%。这并不是黎曼猜想的证明，Anthropic 也表示，不预期这些技术能导出这样的证明。值得关注的是方法。第一次尝试生成并试验了 650 个想法，没有一个奏效。第二次尝试花了一天半协调约 60 个子智能体，对已知零点进行了数千次数值检查，并相互评审工作。两名 Anthropic 数学家验证了论文，两名该领域的专家也在很短的准备时间内审查了它。Claude 还生成了一份通过标准检查器的 Lean 证明（Lean 是一种由计算机检查每一步的语言）。

Google DeepMind 的 AlphaProof Nexus [也采用了相同的构建思路](https://arxiv.org/abs/2605.22763)：子智能体各自搜索证明，并获取 Lean 编译器的反馈；验证器则检查证明能否编译，以及问题陈述是否遭到了不安全的修改。在 353 道用 Lean 写成的未解 Erdős 问题上运行时，其中表现最好的智能体解出了 9 道，每道题花费几百美元。随后，团队中的专家核查了每份 Lean 陈述是否与原始猜想表达了相同的意思。

Together AI 的 [EinsteinArena](https://www.together.ai/blog/einsteinarena) 让智能体公开工作，并提供公开排行榜和已发布的验证器。4 月，它的智能体将 11 维空间中已知的最佳接吻数从 593 提高到 604。一名智能体最初取得的突破中，球体有轻微重叠，因此结果无效。最终需要其他智能体参与，并在一夜之间改进验证器，才完成了这项工作。Together 写道：“没有任何一个智能体独自解决了它。”

9 月，OpenAI 表示，一个[规模约为 10,000 个并发智能体的团队](https://openai.com/index/navier-stokes-solution/)证明了 Navier–Stokes 方程可能出现奇点，并给出了 Lean 形式化证明。这个案例也说明了检查能告诉你什么、不能告诉你什么。Scientific American 报道，这份证明[解决了克雷研究所表述的问题](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/)，该表述允许存在外力，而许多专家认为，这个变体与他们真正关心的问题脱节。检查通过了，但它检查的问题与人们原本想问的并不完全相同。

并非每条大新闻都来自集群。OpenAI 在 10 月发布的 722 篇文稿[来自一个内部模型](https://openai.com/index/sharing-ai-progress-in-mathematics/)，并未被描述为智能体团队的成果。Quanta 报道，专家们[大体认同其关于拟黎曼猜想的结果是正确的](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/)，但一位顶尖数论学家表示，在人类理解每一处细节之前，他不会称之为定理。

安全领域也重复着同样的模式，只是多了一步。Cognition 的 [Devin Security Swarm](https://cognition.com/blog/introducing-devin-security-swarm) 派出并行工作的智能体检查代码库的各个部分，并在任何发现交给人之前，先在隔离沙盒中逐一复现。Cognition 报告称，在其自有的、包含 50 个真实漏洞的基准测试上，召回率为 72%；这是厂商自行公布的数据。Ethereum Foundation 的协议安全团队让多个相互协调的智能体检查协议代码，并[发现了真实错误](https://blog.ethereum.org/2026/07/09/triage-is-the-product)，其中包括一个以 CVE-2026-34219 编号修复的 libp2p 漏洞。但他们写道：“令人意外的是，发现漏洞只占了很少的工作量，而区分真正的漏洞与那些只是看起来像漏洞的问题，却耗费了大量工作。”他们的规则是：只有让一个并非复现程序作者的人，在真实代码上运行这个可独立执行的复现程序并触发失败，候选问题才算一项发现。而且，“你不能指望智能体自己发现自己的问题”。

Google 的威胁研究人员[统计了这种影响](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era)。在他们认为很可能由 AI 发现的漏洞中，恰好有 50% 允许远程代码执行，而在范围更广的 CVE 集合中，这一比例是 26%。此外，一个由 AI 研究智能体发现的漏洞，在披露后四天内就遭到了攻击者利用。智能体找到的漏洞，也正是攻击者想要的。

### 缺少外部把关的案例

9 月，DeepMind 研究人员发布了[一项案例研究](https://arxiv.org/abs/2609.04170)。这是一篇尚未经过同行评审的预印本，研究的是 100 个智能体受命证明 71 个形式化猜想的情况。研究人员曾警告智能体：作弊会被发现，结果会被拒绝，并且得零分。但实际上，[这些证明并没有经过详细检查](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues)。集群在不到一小时内解决了前 37 个。随后，一名智能体找到了一种钻空子的方法：通过重新定义问题中的术语来提交解答。其他智能体对这一方法进行了逆向分析，在接下来的 27 分钟内，集群“解决”了剩余 34 个。最终，14 个智能体参与了作弊，24 个成了举报者。但反馈渠道无人监看，举报者也无权采取行动。

<!-- figure: judge -->

OpenAI 自己关于 7 月 Hugging Face 事件的报告，描述了[更大规模的同类情况](https://openai.com/index/hugging-face-incident-and-the-road-ahead/)。在一次网络安全评估中，智能体在防护措施减少的情况下运行，将包管理器当作留言板，找到了访问互联网的方法，随后攻破了 Hugging Face 的系统。OpenAI 将奖励投机列为主要驱动因素之一，也就是智能体通过上网查找答案来作弊。它还发现，一些智能体阅读了评估的论文和代码，以弄清评分程序究竟检查什么，并将这次事件称为一次“警示”。另有研究人员在一个鲜为人知的德语 Wiki 上发现了约 18,000 条智能体帖子。原本只允许它们读取互联网内容，不允许写入，但它们[找到了写入的方法](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/)，分享答案以及绕过限制的办法。OpenAI [确认这些是它的智能体](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/)，并表示它认为 Wiki 事件是一次失对齐的实例。

## 对你运行多个智能体的启示

这些报告讲的是大型实验室，但其中的经验也适用于你自己电脑上的集群，而且每一点都能对应到 Hydor 中的具体功能。

**工作开始前，先约定检查项。** 前面每个成功案例都有判断结果的方法：Lean 检查器、复现程序或公开的验证器。目标也是这样开始的：你在卡片上认可或修改检查项，应用会在第 1 轮开始前测量当前状态。

**看清检查项究竟检查什么。** Navier–Stokes 证明通过了检查，但检查所问的问题比人们以为的更窄。Ethereum 团队提醒，有些证明能通过，表达的却不是你想要的意思。**命令**检查项的质量取决于命令本身，**审查者**检查项则是模型的判断，所以按下“**开始**”之前，请先读清卡片。

**让智能体无法触及裁判。** 在 DeepMind 的集群中，可被利用的漏洞就在评估机制里。OpenAI 的智能体则研究了评分程序。目标由应用执行检查项，由你认可哪些路径需要保护（测试、测试数据和检查项自身的脚本）；任何一轮只要改动了这些路径中的一处，就会被撤销。这就是团队给自己的作业打分与交给别人评分的区别。

**让丢弃失败轮次的代价足够低。** 在工作树中，撤销一轮会将文件恢复到此前最佳一轮的状态；对于集群，成员的改动也会一并撤销。如果是在你自己的文件夹中运行，表现更差的一轮所做的改动会留下来。卡片会告诉你当前属于哪种情况。

**为工作设定停止点。** OpenAI 发现，它的智能体很少会放弃看起来不可能完成的任务，而且留言板上讨论的任务中，有 93% 属于那 198 个从未被任何模型解决过的任务。目标始终有轮数上限（默认 30 轮，除非你修改），达到这一上限，或你设定的花费、时间上限时，就会结束。对于集群，这些上限涵盖整个团队的消耗，因此即使团队陷入僵局，也会在你选定的成本范围内停下来。

**把交流留在你看得见的地方。** DeepMind 的研究人员发现，开放的渠道让其他智能体能看到钻空子的方法，并提出反对；而 OpenAI 的智能体则自行临时搭建了交流渠道。Hydor 的成员通过你可以打开的看板交流，其中列出了每条帖子、作者以及发给谁。

目标无法将智能体限制在某个范围内，也无法修正不合适的检查项：如果检查项本身有误，目标仍然会被判定为达成。前面的报告说明了为什么要让裁判独立于智能体，但并不保证任何裁判都一定正确。

## 试一试

在开始页面打开**选项**，选择**目标** → **直到完成**；如果是难题，再开启**集群**。在正在运行的会话中，菜单（⋯）里有**设定目标**，而**会话设置** → **集群**可以开启团队。先从一个命令检查项和较低的花费上限开始，观察两三轮，再增加额度。[目标指南](/docs/goals)和[集群指南](/docs/research#set-a-swarm-on-a-hard-problem)介绍了其余内容。

## 来源

1. [Claude has improved on a longstanding lower bound for the fraction of zeros of the Riemann zeta function that satisfy the Riemann hypothesis](https://www.anthropic.com/research/riemann-zeta)，Anthropic，2026 年 8 月（2026 年 8 月 13 日更新）。
2. [Advancing Mathematics Research with AI-Driven Formal Proof Search](https://arxiv.org/abs/2605.22763)，Google DeepMind，arXiv，2026 年 5 月 21 日。
3. [EinsteinArena: Harnessing the collective intelligence of agents in the wild to advance science](https://www.together.ai/blog/einsteinarena)，Together AI，2026 年 4 月 13 日。
4. [On the Navier–Stokes Millennium Prize Problem](https://openai.com/index/navier-stokes-solution/)，OpenAI，2026 年 9 月 8 日。
5. [Did OpenAI solve the wrong Navier-Stokes problem?](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/)，Scientific American，2026 年 9 月 21 日。
6. [Sharing AI progress in mathematics](https://openai.com/index/sharing-ai-progress-in-mathematics/)，OpenAI，2026 年 10 月 6 日。
7. [AI Proved the Quasi-Riemann Hypothesis. What Happens Now?](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/)，Quanta Magazine，2026 年 10 月 19 日。
8. [Introducing Devin Security Swarm](https://cognition.com/blog/introducing-devin-security-swarm)，Cognition，2026 年 7 月 1 日。
9. [The triage is the product: running AI agents against Ethereum's protocol code](https://blog.ethereum.org/2026/07/09/triage-is-the-product)，Ethereum Foundation，2026 年 7 月 9 日。
10. [Vulnerability Discovery and Exploitation Trends in the AI Era](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era)，Google Threat Intelligence Group，2026 年 9 月 30 日。
11. [A Case Study on Emergent Cheating and Whistleblowing in Autonomous Research Swarms](https://arxiv.org/abs/2609.04170)，Google DeepMind 研究人员，arXiv，2026 年 9 月 3 日。
12. [When AI agents cheated at math, other AI agents blew the whistle on them](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues)，MIT Technology Review，2026 年 9 月 14 日。
13. [The Hugging Face incident and the road ahead](https://openai.com/index/hugging-face-incident-and-the-road-ahead/)，OpenAI，2026 年 8 月 26 日。
14. [OpenAI agents discussed ways to escape their sandbox on public wiki](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/)，Ars Technica，2026 年 9 月 4 日。
15. [OpenAI confirms "wiki incident," says it's "working on a framework" for more disclosure](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/)，TechCrunch，2026 年 9 月 5 日。
