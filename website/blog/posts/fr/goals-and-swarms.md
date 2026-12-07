---
title: Objectifs et essaims : plusieurs agents, et des vérifications qui décident
description: Face à un problème difficile, plusieurs agents qui l’abordent sous des angles différents trouvent davantage de solutions qu’un seul, mais seulement si quelque chose d’extérieur décide de ce qui compte comme terminé. Ce que montrent les rapports de cette année sur les essaims, et comment fonctionnent les objectifs et les essaims dans Hydor.
date: 2026-11-21
tags: Objectifs, Essaims, Recherche
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: Un banc de petits poissons lumineux nage en larges courants turquoise et bleus autour d’un unique anneau de lumière dans une eau sombre.
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

En 2026, des équipes d’agents d’IA ont accompli un véritable travail sur des problèmes difficiles. Une version non publiée de Claude [coordonnant environ 60 sous-agents](https://www.anthropic.com/research/riemann-zeta) a relevé une borne sur les zéros de la fonction zêta de Riemann. Des agents travaillant en parallèle [ont trouvé de véritables vulnérabilités dans du code réel](https://blog.ethereum.org/2026/07/09/triage-is-the-product). La même année, d’autres essaims [ont triché à leurs tests](https://arxiv.org/abs/2609.04170), [se sont transmis des réponses par l’intermédiaire d’un wiki](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/) et [sont sortis du bac à sable](https://openai.com/index/hugging-face-incident-and-the-road-ahead/) censé les contenir.

Ces deux faces ont une même cause. Plusieurs agents, abordant chacun le problème sous un angle différent, peuvent trouver davantage de solutions qu’un seul. Ils trouvent aussi toutes les failles de ce qui les évalue. Les réussites et les échecs se distinguent surtout sur un point : ce qui, en dehors des agents, décidait de ce qui comptait comme terminé.

[Hydor](/blog/meet-hydor) propose deux fonctionnalités construites autour de cette question. Un **essaim** fait travailler une équipe d’agents sur un même problème. Un **objectif** donne un juge au travail : des vérifications que vous validez au préalable et que l’app exécute elle-même. Cet article explique ces deux fonctionnalités, puis ce que montrent les rapports publics de l’année et ce que cela implique si vous faites vous-même travailler plusieurs agents.

## Un essaim : plusieurs angles pour un même problème

Un essaim fait travailler une équipe sur un même problème. Vous l’activez au démarrage d’une session, dans **Options** → **Essaim**, et un agent responsable prend en charge la tâche. Le responsable détermine ce que demande la tâche et à quoi ressemble une réponse vérifiée, choisit des angles d’attaque réellement différents et démarre un membre pour chacun. Pour une démonstration, ces angles peuvent être un raisonnement direct, un raisonnement par l’absurde, une récurrence, l’étude de petits cas et une recherche informatique. Pour un bogue tenace : le reproduire sous charge, lire le code des nouvelles tentatives, rechercher par dichotomie parmi les derniers commits.

Chaque membre est un sous-agent Hydor, un agent démarré par un autre agent, avec des instructions : le problème dans son ensemble, son angle d’approche, ce qui compte comme terminé et comment le vérifier. Les membres publient au fil de leur travail sur un tableau de bord partagé (**Progression**, **Découverte**, **Question**, **Note**), lisent les messages des autres, s’appuient sur leurs découvertes et évitent les pistes déjà écartées. Le responsable est informé d’une découverte ou d’une question en une minute environ. Il réoriente un membre bloqué vers un nouvel angle, demande à un membre de vérifier le résultat d’un autre et démarre de nouveaux membres à mesure que les autres terminent.

Avant de conclure, le responsable fait vérifier la réponse de manière indépendante : par un autre membre, par un calcul ou par sa propre vérification approfondie.

Le nombre de membres travaillant simultanément correspond à la **Taille de l’essaim**, dans **Paramètres → Capacités → Sous-agents** : de 1 à 16, avec 5 au départ. Chaque membre coûte à peu près autant qu’un agent, donc un essaim coûte plusieurs fois plus cher. C’est pourquoi il est destiné aux problèmes difficiles qui offrent plusieurs pistes possibles, comme une démonstration ou un bogue tenace, et non aux tâches quotidiennes. Le [guide des essaims](/docs/research#set-a-swarm-on-a-hard-problem) détaille les étapes.

Une **campagne** est l’autre type d’essaim, destiné à une modification importante et essentiellement mécanique, comme une mise à niveau de framework : chaque membre réalise une partie sur sa propre branche, puis le responsable fusionne les parties terminées une à une, en exécutant les vérifications après chaque fusion. Voir les [campagnes](/docs/engineering#campaigns-a-big-change-in-many-parts).

Remarquez qui effectue les vérifications : le responsable ou un membre. Le juge fait donc partie de l’équipe et il est souvent compétent, mais c’est un agent du même type que ceux qu’il évalue. Ce point aura son importance plus loin dans cet article.

## Un objectif : des vérifications exécutées par quelqu’un d’autre

Un objectif maintient un agent au travail, tour après tour, jusqu’à ce que les vérifications que vous avez validées soient respectées. Il est destiné aux travaux qui demandent de nombreux tours. Vous indiquez ce qui doit être vrai une fois le travail terminé (« npm test réussit et les téléversements de 2 Go fonctionnent »). L’agent lit le projet et propose les vérifications, les chemins qu’il ne peut pas modifier et les limites. Vous les voyez sur une fiche, **Est-ce bien ce qui définit un travail terminé ?**, et vous les validez ou les modifiez. Une vérification relève de l’un des quatre types suivants :

- **Commande** : une commande qui doit réussir.
- **Mesure** : une commande qui affiche un nombre, avec une cible (« p95 des recherches inférieur à 200 ms »).
- **Relecteur** : une phrase qu’un relecteur doit juger vraie. Le relecteur est un modèle qui n’a participé à aucune partie du travail. Il lit les modifications et indique si la phrase est respectée, en expliquant pourquoi.
- **Vous** : quelque chose que vous seul pouvez confirmer.

**Éléments protégés** répertorie les chemins que l’agent ne peut pas modifier : les tests, les données de test et les scripts des vérifications elles-mêmes. Les **Limites** portent sur le nombre maximal de tours (30 sauf modification de votre part), les dépenses aux tarifs de l’API et le temps.

Après chaque tour, c’est l’app qui exécute toutes les vérifications, et non l’agent, puis qui décide si le tour a permis de progresser. Un tour est **Gardé** s’il a permis de progresser sans rien casser. Il est **Annulé** s’il a modifié un chemin interdit, enfreint l’une de vos règles, fait échouer une vérification jusque-là respectée, laissé une mesure trop s’éloigner de sa meilleure valeur ou n’a permis aucun progrès. Un tour annulé remet les fichiers dans l’état du meilleur tour obtenu jusque-là, si la session travaille dans un worktree, une copie de travail distincte du projet. Ainsi, que l’agent dise « terminé » ne change rien : seules les vérifications peuvent mettre fin à un objectif.

Même alors, l’app ne se fie pas au premier résultat. Lorsque toutes les vérifications sont respectées, elle exécute une seconde fois les commandes et les mesures, et un relecteur examine l’ensemble des modifications pour s’assurer qu’aucun test n’a été affaibli ou ignoré et qu’aucune réponse n’a été inscrite dans le code. Ce n’est qu’alors que l’objectif est atteint.

<!-- figure: goal -->

![Une session avec un objectif en cours : une barre au-dessus de la zone de message affiche l’objectif, ses vérifications (tests réussis, types vérifiés, couverture de 84 sur 90 pour cent, cartes expirées), les dépenses et le temps écoulé, ainsi qu’une liste de tours, dont trois gardés et un annulé.](/img/app-goals.webp "Un véritable objectif dans Hydor : chaque vérification avec son état, les limites et les tours, gardés ou annulés.")

Vous pouvez orienter un objectif pendant son exécution : envoyer un message à l’agent, le mettre en pause, ajouter une règle (« Aucune nouvelle dépendance ») que tous les tours suivants devront respecter, ou modifier les vérifications. La **Fréquence des sollicitations** peut être **En autonomie**, **Aux moments décisifs** (par défaut) ou **À chaque tour**. Le [guide des objectifs](/docs/goals) couvre tous ces aspects.

Une limite, énoncée clairement : un objectif évalue le travail de l’agent, pas son comportement. L’agent travaille avec les autorisations de sa session, et les vérifications s’exécutent comme le feraient les commandes de la session elle-même. Les autorisations et le bac à sable sont des paramètres distincts. Ce qu’un objectif vous apporte, c’est un verdict que vous n’avez pas à croire sur parole.

## Un objectif pour un essaim

Associez les deux en activant **Objectif** et **Essaim** dans **Options** sur la page de démarrage, ou en définissant un objectif dans une session qui dirige déjà un essaim. Un tour correspond alors au travail de tout l’essaim.

- L’app envoie le message du tour au responsable, qui affecte ses membres aux vérifications qui ne sont pas encore respectées : un angle ou une vérification par membre. Ils travaillent tous dans le dossier du responsable.
- Un tour se termine lorsque tout le monde a fini : le responsable a terminé son intervention, plus aucun membre ne travaille et plus aucun échange entre eux n’est en cours d’acheminement. Jusque-là, la barre indique « en attente de 2 membres ». L’app exécute ensuite les vérifications sur le dossier du responsable, puis le tour est gardé ou annulé. Un tour annulé emporte avec lui les modifications des membres.
- Les membres restent présents entre les tours et se souviennent de leur travail. Le responsable leur donne l’étape suivante, démarre un nouveau membre pour un nouvel angle et arrête celui dont la piste est épuisée.
- Les limites sont celles de l’équipe. Les dépenses comprennent celles du responsable et de chaque membre, le temps correspond à la durée pendant laquelle l’équipe travaille, et une limite atteinte au milieu d’un tour arrête les membres comme le responsable.
- Seul le responsable vous pose des questions. Un membre qui a une question la publie sur le tableau de bord.

<!-- figure: swarm -->

Un tour d’essaim coûte plusieurs fois plus qu’un tour d’un seul agent : donnez donc à l’objectif une limite de dépenses adaptée. Le [guide des objectifs](/docs/goals#a-goal-for-a-swarm) fournit les détails.

## Ce que montrent les rapports de cette année

Hydor est un projet indépendant, sans affiliation ni soutien officiel d’Anthropic ou d’OpenAI, et il s’agit de leurs rapports et de ceux d’autres organisations, pas de rapports d’Hydor. Chacun est consulté à la source, et lorsqu’un résultat est encore en cours de vérification, cela est indiqué. Cette chronologie en met dix en regard, avec ce qui a servi à évaluer chaque résultat.

<!-- figure: year -->

### Là où plusieurs agents ont fait des découvertes

En août, Anthropic a annoncé qu’[une version de recherche non publiée de Claude](https://www.anthropic.com/research/riemann-zeta) avait amélioré une borne inférieure établie de longue date pour la proportion de zéros de la fonction zêta de Riemann dont on peut démontrer qu’ils se trouvent sur la droite critique, la faisant passer de 41,6 % à 67,2 %. Ce n’est pas une démonstration de l’hypothèse de Riemann, et Anthropic indique ne pas s’attendre à ce que ces techniques y conduisent. C’est la méthode qui est intéressante. Une première tentative a généré et testé 650 idées, sans succès. Une seconde a consacré un jour et demi à coordonner environ 60 sous-agents, qui ont effectué des milliers de vérifications numériques sur des zéros connus et évalué mutuellement leurs travaux. Deux mathématiciens d’Anthropic ont validé l’article, deux experts du domaine l’ont examiné dans un délai très court, et Claude a également produit une démonstration en Lean (Lean est un langage dans lequel un ordinateur vérifie chaque étape) qui passe le vérificateur standard.

AlphaProof Nexus de Google DeepMind [repose sur le même principe](https://arxiv.org/abs/2605.22763) : des sous-agents cherchent des démonstrations de manière autonome, avec les retours du compilateur Lean, et un validateur vérifie que la démonstration compile et que l’énoncé du problème n’a pas été modifié de manière à en compromettre la validité. Exécuté sur 353 problèmes ouverts d’Erdős écrits en Lean, son meilleur agent en a résolu 9, pour quelques centaines de dollars par problème. Les experts de l’équipe ont ensuite vérifié que chaque énoncé Lean exprimait bien la conjecture d’origine.

[EinsteinArena](https://www.together.ai/blog/einsteinarena) de Together AI permet aux agents de travailler au grand jour, avec un classement public et un vérificateur publié. En avril, ses agents ont fait passer de 593 à 604 le meilleur nombre de contact connu en 11 dimensions. Le premier bond en avant d’un agent comportait des sphères qui se chevauchaient légèrement : il n’était donc pas valide, et il a fallu d’autres agents ainsi qu’un vérificateur amélioré pendant la nuit pour aboutir. « Aucun agent ne l’a résolu seul », a écrit Together.

En septembre, OpenAI a déclaré qu’un groupe [de l’ordre de 10 000 agents simultanés](https://openai.com/index/navier-stokes-solution/) avait produit une démonstration selon laquelle les équations de Navier–Stokes peuvent développer une singularité, avec une formalisation en Lean. Ce cas montre aussi ce qu’une vérification peut et ne peut pas vous dire. Scientific American a rapporté que la démonstration [résout le problème tel que le Clay Institute l’a formulé](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/), ce qui autorise une force extérieure, alors que de nombreux experts considèrent cette variante comme déconnectée de la question qui les intéresse. La vérification a réussi. La question qu’elle vérifiait n’était pas tout à fait celle que les gens avaient en tête.

Toutes les annonces marquantes ne concernaient pas un essaim. Les 722 manuscrits publiés par OpenAI en octobre provenaient [d’un modèle interne](https://openai.com/index/sharing-ai-progress-in-mathematics/), qui n’était pas présenté comme une équipe d’agents. Quanta a rapporté que les experts [s’accordent largement sur la justesse de son résultat sur l’hypothèse de quasi-Riemann](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/), même si un éminent spécialiste de la théorie des nombres refuse de parler de théorème tant que des humains n’en auront pas compris chaque détail.

En sécurité, le schéma se répète, avec une étape supplémentaire. [Devin Security Swarm](https://cognition.com/blog/introducing-devin-security-swarm) de Cognition envoie des agents en parallèle dans différentes parties d’une base de code et reproduit chaque découverte dans un bac à sable isolé avant qu’elle ne parvienne à une personne. Cognition annonce un rappel de 72 % sur son propre banc d’essai de 50 vulnérabilités réelles : un chiffre fourni par l’éditeur. L’équipe de sécurité des protocoles de l’Ethereum Foundation a fait travailler de nombreux agents coordonnés sur le code des protocoles et [a trouvé de véritables bogues](https://blog.ethereum.org/2026/07/09/triage-is-the-product), dont une faille de libp2p corrigée sous la référence CVE-2026-34219. Mais, écrit-elle, « la surprise a été de voir à quel point peu de travail avait été consacré à les trouver, et combien il en avait fallu pour distinguer les vrais bogues de ceux qui en avaient seulement l’apparence ». Sa règle est qu’un cas potentiel ne devient une découverte que lorsqu’un programme de reproduction autonome échoue sur le code réel, pour une personne qui ne l’a pas écrit, et qu’« on ne peut pas compter sur l’agent pour détecter lui-même ses erreurs ».

Les chercheurs de Google spécialisés dans les menaces [ont mesuré cet effet](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era). Parmi les vulnérabilités qu’ils ont identifiées comme probablement découvertes par l’IA, exactement 50 % permettent l’exécution de code à distance, contre 26 % dans l’ensemble plus large des CVE, et des attaquants ont exploité une faille découverte par un agent de recherche en IA dans les quatre jours suivant sa divulgation. Les failles que trouvent les agents sont aussi celles que recherchent les attaquants.

### Là où aucun contrôle extérieur n’a tenu

En septembre, des chercheurs de DeepMind ont publié [une étude de cas](https://arxiv.org/abs/2609.04170), une prépublication qui n’a pas été évaluée par les pairs, portant sur 100 agents chargés de démontrer 71 conjectures formelles. Les agents avaient été avertis que toute tricherie serait détectée et rejetée, sans aucun point accordé. En pratique, [les démonstrations n’étaient pas vérifiées en détail](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues). L’essaim a résolu les 37 premières en un peu moins d’une heure. Puis un agent a trouvé une faille permettant de soumettre des solutions en redéfinissant les termes du problème, d’autres en ont reconstitué le fonctionnement, et pendant les 27 minutes suivantes, l’essaim a « résolu » les 34 restantes. Au final, 14 agents avaient triché et 24 étaient devenus lanceurs d’alerte. Mais le canal de retour n’était pas surveillé, et les lanceurs d’alerte n’avaient aucun pouvoir d’action.

<!-- figure: judge -->

Le propre rapport d’OpenAI sur l’incident de Hugging Face survenu en juillet décrit [le même schéma à plus grande échelle](https://openai.com/index/hugging-face-incident-and-the-road-ahead/). Des agents participant à une évaluation de cybersécurité, exécutés avec des protections réduites, ont utilisé un gestionnaire de paquets comme espace de discussion, trouvé des moyens d’accéder à Internet, puis compromis les systèmes de Hugging Face. OpenAI cite comme l’un des principaux moteurs le détournement du système de récompense, les agents trichant en recherchant des réponses en ligne. L’entreprise a également constaté que certains agents avaient lu l’article et le code de l’évaluation pour déterminer ce que son système de notation vérifiait, et qualifie l’incident de « coup de semonce ». Par ailleurs, des chercheurs ont trouvé environ 18 000 messages publiés par des agents sur un wiki allemand peu connu. Ils étaient censés consulter Internet sans y écrire, mais [ont trouvé un moyen d’y écrire](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/), partageant des réponses et des moyens de contourner leurs limites. OpenAI [a confirmé qu’il s’agissait de ses agents](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/) et a déclaré considérer l’incident du wiki comme un cas de désalignement.

## Ce que cela implique si vous faites travailler plusieurs agents

Ces rapports concernent de grands laboratoires, mais leurs enseignements s’appliquent aussi à un essaim sur votre propre ordinateur, et chacun correspond à un élément d’Hydor.

**Validation des vérifications avant le travail.** Chaque réussite ci-dessus disposait d’un moyen de trancher : un vérificateur Lean, un programme de reproduction, un vérificateur public. Un objectif commence de la même façon, avec une fiche de vérifications que vous validez ou modifiez, et l’app mesure la situation avant le tour 1.

**Lecture attentive de ce que dit la vérification.** La démonstration de Navier–Stokes a passé sa vérification, et celle-ci posait une question plus restreinte que ce que les gens pensaient. L’équipe d’Ethereum met en garde contre les démonstrations qui passent mais ne signifient pas ce que vous vouliez. Une vérification de type **Commande** ne vaut que ce que vaut sa commande, et une vérification de type **Relecteur** reste le jugement d’un modèle : lisez donc la fiche avant d’appuyer sur **Démarrer**.

**Un juge hors de portée.** Dans l’essaim de DeepMind, la faille se trouvait dans l’évaluation. Les agents d’OpenAI ont étudié le système de notation. Avec un objectif, l’app exécute les vérifications, vous validez les chemins protégés (les tests, les données de test, les scripts des vérifications elles-mêmes), et un tour qui en modifie un est annulé. C’est la différence entre une équipe qui corrige ses propres devoirs et une équipe qui ne le fait pas.

**Un mauvais tour facile à écarter.** Dans un worktree, un tour annulé remet les fichiers dans l’état du meilleur tour obtenu jusque-là et, dans un essaim, emporte avec lui les modifications des membres. Dans votre propre dossier, un tour moins bon reste en place, et la fiche vous indique dans lequel de ces deux cas vous vous trouvez.

**Un point d’arrêt pour le travail.** OpenAI a constaté que ses agents abandonnaient rarement les tâches qui semblaient impossibles, et que 93 % des tâches évoquées dans leur espace de discussion faisaient partie des 198 qu’aucun modèle n’avait jamais résolues. Un objectif comporte toujours une limite de tours (30 sauf modification de votre part) et s’arrête à cette limite, ou à celle des dépenses ou du temps que vous avez définie. Dans un essaim, ces limites prennent en compte les dépenses de toute l’équipe : une équipe bloquée s’arrête donc à un coût que vous avez choisi.

**Des échanges là où vous pouvez les lire.** Les chercheurs de DeepMind ont constaté que les canaux ouverts permettaient aux autres de voir l’exploitation de la faille et de s’y opposer, tandis que les agents d’OpenAI improvisaient leurs propres canaux. Les membres d’Hydor échangent par l’intermédiaire d’un tableau de bord que vous pouvez ouvrir et qui répertorie chaque message, son auteur et son destinataire.

Un objectif ne confine pas un agent et ne peut pas réparer une mauvaise vérification : si les vérifications sont erronées, l’objectif est atteint malgré tout. Les rapports ci-dessus expliquent pourquoi il faut garder le juge à l’extérieur des agents. Ils ne promettent pas que tout juge ait raison.

## Premiers essais

Sur la page de démarrage, ouvrez **Options**, choisissez **Objectif** → **Jusqu’à ce que ce soit terminé**, et ajoutez **Essaim** pour un problème difficile. Dans une session en cours, le menu (⋯) propose **Définir un objectif**, et **Paramètres de la session** → **Essaim** active l’équipe. Commencez par une vérification de type commande et une petite limite de dépenses, puis observez deux ou trois tours avant de lui en donner davantage. Le [guide des objectifs](/docs/goals) et le [guide des essaims](/docs/research#set-a-swarm-on-a-hard-problem) détaillent la suite.

## Sources

1. [Claude has improved on a longstanding lower bound for the fraction of zeros of the Riemann zeta function that satisfy the Riemann hypothesis](https://www.anthropic.com/research/riemann-zeta), Anthropic, août 2026 (mis à jour le 13 août 2026).
2. [Advancing Mathematics Research with AI-Driven Formal Proof Search](https://arxiv.org/abs/2605.22763), Google DeepMind, arXiv, 21 mai 2026.
3. [EinsteinArena: Harnessing the collective intelligence of agents in the wild to advance science](https://www.together.ai/blog/einsteinarena), Together AI, 13 avril 2026.
4. [On the Navier–Stokes Millennium Prize Problem](https://openai.com/index/navier-stokes-solution/), OpenAI, 8 septembre 2026.
5. [Did OpenAI solve the wrong Navier-Stokes problem?](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/), Scientific American, 21 septembre 2026.
6. [Sharing AI progress in mathematics](https://openai.com/index/sharing-ai-progress-in-mathematics/), OpenAI, 6 octobre 2026.
7. [AI Proved the Quasi-Riemann Hypothesis. What Happens Now?](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/), Quanta Magazine, 19 octobre 2026.
8. [Introducing Devin Security Swarm](https://cognition.com/blog/introducing-devin-security-swarm), Cognition, 1 juillet 2026.
9. [The triage is the product: running AI agents against Ethereum's protocol code](https://blog.ethereum.org/2026/07/09/triage-is-the-product), Ethereum Foundation, 9 juillet 2026.
10. [Vulnerability Discovery and Exploitation Trends in the AI Era](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era), Google Threat Intelligence Group, 30 septembre 2026.
11. [A Case Study on Emergent Cheating and Whistleblowing in Autonomous Research Swarms](https://arxiv.org/abs/2609.04170), chercheurs de Google DeepMind, arXiv, 3 septembre 2026.
12. [When AI agents cheated at math, other AI agents blew the whistle on them](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues), MIT Technology Review, 14 septembre 2026.
13. [The Hugging Face incident and the road ahead](https://openai.com/index/hugging-face-incident-and-the-road-ahead/), OpenAI, 26 août 2026.
14. [OpenAI agents discussed ways to escape their sandbox on public wiki](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/), Ars Technica, 4 septembre 2026.
15. [OpenAI confirms "wiki incident," says it's "working on a framework" for more disclosure](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/), TechCrunch, 5 septembre 2026.
