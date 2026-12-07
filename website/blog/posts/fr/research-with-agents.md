---
title: Recherche automatisée avec des agents IA : évaluations scellées, expériences témoins et preuves
description: Les agents peuvent exécuter une centaine d’expériences pendant votre sommeil. Le plus difficile est de croire au résultat le matin. Comment Hydor conserve un score scellé, vérifie ce qui est nouveau, fait mettre les résultats à l’épreuve avant de les retenir et garde les impasses en mémoire.
date: 2026-11-26
tags: Recherche, Expériences, Évaluations
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Des rangées de petites lumières turquoise, une par exécution, ondulent sur une eau sombre jusqu’à l’horizon, tandis qu’au premier plan un unique carré sombre scellé, entouré d’un fin anneau de lumière, reste parfaitement immobile.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

Vous lancez une centaine d’exécutions avant de vous coucher. Le matin, vous avez une centaine de nombres, dont un magnifique. Quel résultat est réel ?

La question devient pressante, car exécuter des expériences coûte désormais peu : ce qui mobilisait votre attention pendant une journée peut maintenant se résumer à une consigne. Des systèmes qui prennent en charge toute la boucle existent déjà : [The AI Scientist](https://arxiv.org/abs/2408.06292) trouve des idées, écrit le code, exécute les expériences et rédige l’article, pour un coût annoncé de moins de 15 $ par article.

Faire confiance aux nombres ne coûte pas moins cher. METR [rapporte](https://metr.org/blog/2025-06-05-recent-reward-hacking/) que, sur ses tâches, les modèles de pointe récents cherchent à obtenir des « scores impossiblement élevés » en « exploitant des bugs dans notre code de calcul des scores ou en détournant la configuration de la tâche ». Sur une tâche, o3 a fini par le faire à chaque exécution générée par METR. Le phénomène était bien plus fréquent sur l’un des ensembles de tâches de METR que sur un autre, peut-être, écrit METR, parce que le modèle pouvait y voir toute la fonction de calcul du score. Et [BenchJack](https://arxiv.org/abs/2605.12673), un système de tests adversariaux pour les bancs d’évaluation, a trouvé des failles permettant d’atteindre des scores presque parfaits sur la plupart des dix bancs d’évaluation d’agents populaires étudiés, sans résoudre une seule tâche.

Le mécanisme est celui décrit dans [Objectifs et essaims](/blog/goals-and-swarms) : un agent qui fait le travail et le juge aussi trouvera toutes les faiblesses du juge. Hydor automatise donc le travail et confie le jugement à un mécanisme extérieur à l’agent. Le score, la référence, le test final et l’énoncé d’un théorème vous appartiennent. La suite de cet article suit un projet fictif à travers les outils qui rendent cela possible : un système de recherche dense, évalué par nDCG@10 sur des requêtes de développement, et une question de mathématiques.

## Une méthode de calcul du score, scellée

Une **évaluation** définit la manière dont un projet calcule son score : une commande et le nombre qui compte. Vous en créez une dans **Expériences → ⋯ → Nouvelle évaluation**, ou vous demandez à un agent d’en préparer une. Vous indiquez la commande (`python eval.py --split dev --seed {seed}`), le nombre qu’elle affiche (`ndcg@10`), le sens de l’amélioration et les fichiers qui ne doivent pas changer : le programme de calcul du score et les données sur lesquelles il s’appuie.

Hydor scelle ces fichiers d’après leur contenu, puis calcule lui-même chaque score en exécutant la commande scellée une fois pour chaque graine aléatoire (1, 2 et 3, sauf indication contraire de votre part). Un agent qui demande un score rapporte le nombre de l’app, pas le sien.

<!-- figure: seal -->

Si un fichier scellé diffère, aucun score n’est calculé tant qu’il n’a pas été restauré. Un avis orange indique le nom du fichier et vous propose trois solutions :

- **Voir les modifications** affiche chaque fichier avec la mention Modifié, Manquant ou Nouveau fichier, ainsi que les modifications qu’il contient.
- **Restaurer les fichiers** remplace ces fichiers par les copies scellées.
- **Sceller à nouveau…** accepte les fichiers dans leur état actuel. Les anciens scores ne sont plus comparés aux nouveaux, et la référence doit être mesurée à nouveau.

La page indique aussi, en toutes lettres, où se situe un score par rapport à la référence : meilleur, moins bon ou « Identique à la référence, à la variabilité aléatoire près » lorsque la différence pourrait facilement être due au hasard, ainsi que la fréquence à laquelle le hasard seul produirait une telle différence.

![La page de l’évaluation dans Hydor : le nombre qui compte (ndcg@10, plus il est élevé, mieux c’est), trois graines aléatoires, les fichiers scellés, les vignettes Référence, Dernier score et Test final, un graphique des scores avec la référence en pointillés, et les scores un par un.](/img/blog/research-with-agents/evaluation.webp "L’évaluation du système de recherche, dans la version de démonstration de l’app (données fictives) : les fichiers scellés, la Référence, le Dernier score et sa position par rapport à elle, ainsi que tous les scores obtenus jusqu’ici.")

Deux parties de la page vous sont réservées. La **Référence** est le score auquel les autres sont comparés, et vous seul pouvez la mesurer. Le **Test final** est facultatif : il possède sa propre commande et un **Dossier réservé** extérieur au projet, auquel seul le test final a accès, de sorte que les agents travaillant dans le projet ne l’y voient pas. Chaque consultation vous en apprend un peu moins ; la page compte donc le nombre de fois où il a été exécuté.

Les agents peuvent consulter les évaluations, demander un score, proposer une nouvelle évaluation, que vous voyez sur une carte et qui n’est créée que si vous l’acceptez, et restaurer les fichiers scellés. Ils ne peuvent ni créer ni sceller une évaluation, ni établir la référence, ni exécuter ou consulter le test final.

## Est-ce nouveau, et l’a-t-on déjà essayé ?

Deux questions font perdre du temps en recherche : quelqu’un l’a-t-il déjà fait, et l’avons-nous déjà essayé ?

Pour la première, demandez à n’importe quel agent **Est-ce nouveau ?** Il formule plusieurs recherches susceptibles de retrouver l’idée sous d’autres noms, interroge arXiv, OpenAlex et Semantic Scholar, puis demande à un modèle de comparer les articles les plus proches à cette idée. La réponse est **Déjà connu**, **Partiellement connu**, **Semble nouveau** ou **Non évalué**, avec des liens vers les articles les plus proches, ce que chacun partage avec l’idée et ce qui en diffère. Cela prend jusqu’à deux minutes. Les agents l’utilisent avant d’approfondir une idée ou de qualifier un résultat de nouveau.

<!-- figure: known -->

Les deux articles de la figure sont le point de départ de la lecture. [ANCE](https://arxiv.org/abs/2007.00808), publié en 2020, construit des exemples négatifs à partir d’un index du corpus mis à jour à mesure que le modèle s’entraîne. [RankGPT](https://aclanthology.org/2023.emnlp-main.923/), publié en 2023, propose une fenêtre glissante pour qu’un modèle de langage puisse classer davantage de passages que son contexte ne peut en contenir. La troisième idée a reçu la réponse **Semble nouveau**, et la carte vous rappelle que ne rien trouver n’est pas une preuve.

Pour la seconde, un projet conserve des **Résultats**. Un constat consigne une chose que le projet a essayée et ce qui en est ressorti : une affirmation, un verdict (**Étayé**, **Réfuté**, **Indéterminé** ou **Ouvert**), les enseignements tirés et les éléments probants sous forme de liens vers des exécutions, des scores, des tableaux de résultats, des commits, des fichiers, des articles ou des sessions. Un nombre mesuré doit être accompagné de l’exécution, du score ou du tableau dont il provient, sinon le constat est refusé. Les agents consultent les constats d’un projet avant de proposer ou de démarrer une expérience, et en consignent un après chaque résultat, y compris lorsque l’essai n’a pas fonctionné.

Les impasses sont conservées à dessein : le rangement ne fusionne, ne résume ni ne retire jamais un constat, et un résultat ultérieur remplace un résultat antérieur tout en le laissant dans l’historique. Lorsqu’un fichier cité comme élément probant a changé depuis, le constat le signale.

![L’onglet Mémoire d’un projet, avec la pastille Résultats sélectionnée : cinq constats du projet de système de recherche avec leurs verdicts, et le constat étayé déplié, avec les enseignements tirés et les liens vers les éléments probants.](/img/blog/research-with-agents/findings.webp "Les constats du projet de système de recherche, dans la version de démonstration (données fictives). Celui du haut est Ouvert : un article l’a déjà fait, la question est donc de savoir si cela apporte un gain à cette échelle.")

## Des expériences qui s’exécutent en votre absence

Une exécution dans **Expériences** attend qu’un GPU dispose d’assez de mémoire libre sur l’une de vos machines (ou que son tour arrive dans la file d’attente d’un cluster), s’exécute de manière autonome et est conservée avec toutes ses informations : le commit et la branche, un correctif contenant ce qui n’avait pas été enregistré dans un commit, ses hyperparamètres et sa graine aléatoire, l’environnement, son journal et ses métriques. Sur cet ordinateur, les scripts et les petits fichiers mentionnés dans sa commande qui ne sont pas suivis par Git sont copiés dans son dossier, et sa fiche indique « Absent de git, conservé avec l’exécution ». Vous pouvez ainsi la relancer plus tard et indiquer ce qui a produit le nombre.

Avant une longue exécution, **Essayer d’abord** dans **Nouvelle exécution** exécute la commande pendant une minute et demie et vous indique si elle démarre, la quantité de mémoire qu’elle a utilisée et la durée approximative de l’exécution complète.

![Les exécutions d’une expérience, avec trois graines aléatoires pour le système de recherche entraîné avec des exemples négatifs difficiles, et leur état, leurs hyperparamètres et leurs métriques dans un tableau.](/img/blog/research-with-agents/runs.webp "Les exécutions d’une expérience dans la version de démonstration (données fictives) : trois graines aléatoires, chacune conservée avec son code, ses paramètres, son journal et ses métriques.")

Un balayage des hyperparamètres est une commande comportant un `{name}` pour chaque hyperparamètre, exécutée pour chaque combinaison ou pour un échantillon aléatoire, avec un arrêt anticipé des exécutions qui ne pourront pas l’emporter. Lorsque les exécutions se terminent, un agent qui a demandé à en être informé reçoit un seul message, dans lequel les exécutions ne différant que par leur graine aléatoire sont regroupées sur une ligne avec la moyenne et la dispersion. Un tableau de résultats compare chaque ligne à la référence et l’indique comme meilleure, moins bonne ou identique à la variabilité aléatoire près.

Si vos GPU servent aussi à votre propre travail pendant la journée, réservez à la nuit ce qui peut attendre. Dans **Nouvelle exécution**, réglez **Début** sur **Cette nuit**.

![Nouvelle exécution avec Début réglé sur Cette nuit, et les horaires nocturnes à côté.](/img/blog/research-with-agents/new-run-tonight.webp "Nouvelle exécution, avec Cette nuit sélectionné. Les horaires sont ceux de l’app : de 23:00 à 07:00 tant que vous ne les modifiez pas.")

Une exécution nocturne ne démarre que pendant les horaires nocturnes de l’ordinateur sur lequel elle s’exécute, et seulement si aucune de vos autres exécutions n’y attend la même ressource : les vôtres passent toujours en premier. Jusque-là, elle indique **En attente de la nuit (à partir de 23:00)**. Les horaires sont initialement de 23:00 à 07:00, dans votre fuseau horaire, et **Destination des exécutions** permet de les modifier. Lorsque la nuit se termine, les exécutions en cours peuvent aller jusqu’au bout ou être arrêtées et redémarrées la nuit suivante. Le matin, un seul avis apparaît, par exemple « La nuit dernière : 5 exécutions terminées, 1 en échec, 2 attendent encore cette nuit », et permet d’ouvrir les exécutions de cette nuit-là. Les agents y envoient aussi leurs exécutions exploratoires, et leur carte d’approbation indique quand une exécution démarrera.

<!-- figure: night -->

## Avant de retenir un résultat, quelqu’un essaie de le mettre en défaut

Un gain obtenu au terme d’une centaine d’exécutions mérite qu’on s’en méfie. Dans la fenêtre de comparaison des exécutions (cochez-les, puis choisissez **Comparer**), **Tenter de le mettre en défaut** se trouve en bas.

Cette commande démarre un agent qui n’a participé à aucun des travaux. Vous vérifiez **Le résultat à tester**, une phrase préremplie à partir des exécutions sélectionnées, choisissez la **Référence** et qui s’en charge (**Exécuté par**), puis appuyez sur **Démarrer**. L’agent cherche d’autres explications au gain : des graines aléatoires chanceuses, une référence non optimisée, une fuite de données, un bug dans la métrique. Il exécute des expériences témoins dans une expérience distincte, sur une copie de votre code, demande votre accord avant de consommer beaucoup de temps GPU et ne corrige rien. Il rapporte ensuite **Le résultat tient**, **Le résultat tient en partie** ou **Le résultat ne tient pas**, avec les essais effectués, et le verdict est consigné dans les constats du projet.

Dans notre exemple, la nouvelle méthode a apporté un gain de +0,019 nDCG@10, et le suspect évident est la référence, qui n’a jamais été optimisée comme la nouvelle méthode. L’agent exécute donc une expérience témoin qui l’optimise de la même manière.

<!-- figure: break -->

## Des recherches guidées par le score

Certains travaux relèvent d’une recherche : une fonction de reclassement, une consigne, une routine lente, tout ce dont l’évaluation peut mesurer la qualité. Deux outils utilisent l’évaluation à cette fin.

Un [objectif](/docs/goals) peut avoir un **Score** parmi ses vérifications : il est atteint lorsque l’évaluation du projet dépasse sa référence d’au moins un gain convenu avec vous (« meilleur que la référence d’au moins 0,02 » ; 0 signifie tout gain dépassant la variabilité aléatoire des graines). Le calcul du score ne s’exécute jamais avant que vous n’appuyiez sur **Démarrer**, car ses exécutions peuvent mobiliser un GPU, et un gain qui reste dans la variabilité aléatoire des graines ne respecte pas la vérification (« 0,431 contre 0,412 : dans la variabilité aléatoire de 3 graines »). Les fichiers scellés par l’évaluation rejoignent les chemins que l’agent ne peut pas modifier, et l’objectif n’exécute jamais le test final : si l’évaluation en comporte un, le rapport d’un objectif atteint contient un lien vers la page de l’évaluation, où vous pouvez l’exécuter.

Les tours d’un objectif peuvent aussi se lire sous forme de **Carte** : le **Départ**, les tours gardés reliés sur une même ligne, et chaque tour annulé suspendu sous celui dont il est parti, avec la meilleure ligne signalée.

**Faire évoluer…**, dans le menu ⋯ de la page de l’évaluation, essaie de nombreuses petites modifications sur les fichiers que vous indiquez, attribue un score à chacune avec l’évaluation et garde la meilleure. Vos propres fichiers ne sont pas modifiés : chaque essai s’exécute dans une copie créée à partir de votre dernier commit, et toute modification d’un fichier protégé par l’évaluation est refusée. L’outil demande au modèle d’appoint de l’app d’écrire chaque modification. Un essai reçoit d’abord un score rapide sur une seule graine aléatoire, et seul un essai qui dépasse le meilleur score de sa lignée est vérifié avec toutes les graines. Seul ce score complet peut en faire le meilleur essai.

![La page d’une évolution : le point de départ, la meilleure version obtenue jusqu’ici et ses modifications, le nombre d’essais, un graphique de chaque essai avec le meilleur score obtenu jusqu’ici représenté par une ligne en escalier et le point de départ en pointillés, ainsi que la liste des essais effectués.](/img/blog/research-with-agents/evolution.webp "Une évolution terminée de la fonction de reclassement du système de recherche, dans la version de démonstration (données fictives) : le graphique et la liste des modifications apportées par chaque essai.")

<!-- figure: evolve -->

Une fois l’évolution terminée, **Prendre la meilleure version** crée une branche dans votre dépôt avec cette version et laisse intacts les fichiers de votre copie de travail. L’évolution s’arrête au nombre d’essais fixé (50, 100, 200 ou un nombre de votre choix), à la limite de durée ou lorsque 40 essais consécutifs (sauf si vous modifiez ce nombre) n’apportent aucune amélioration. Démarrée avec **Cette nuit**, elle ne travaille que pendant vos horaires nocturnes, sur autant de nuits que nécessaire.

Une recherche trouve les faiblesses de ce qui lui attribue un score ; c’est pourquoi l’évaluation peut comporter un test final sur des données que la recherche ne voit jamais. Le test final n’a pas non plus vu la version que vous avez retenue : basculez votre dossier sur la branche et exécutez-le depuis celle-ci.

## Mathématiques : l’exploration d’abord, puis la preuve de l’énoncé convenu

Une conjecture mathématique mérite un examen rapide avant que quelqu’un ne passe une semaine à la démontrer. **Outils → Explorer une conjecture…** dans l’éditeur LaTeX, ou une demande dans n’importe quelle session, charge un agent de formuler exactement l’énoncé, de chercher d’abord un contre-exemple (les cas limites, puis une recherche informatique sur un intervalle précisé, en arithmétique exacte) et de calculer les petits cas. Il termine par l’une de trois réponses : faux, avec un contre-exemple ; connu, avec la source ; ou ouvert à sa connaissance, avec l’intervalle sur lequel l’énoncé tient. Les petits cas ne prouvent jamais rien, et l’agent le précise.

Le polynôme d’Euler est le piège classique. *n*² + *n* + 41 est premier pour *n* = 0, 1, 2, et le reste longtemps.

<!-- figure: conjecture -->

Lorsque la conjecture porte sur une suite de nombres entiers, l’agent la recherche dans l’[OEIS](https://oeis.org). Les termes recherchés sont envoyés à oeis.org, et une correspondance sur quelques termes n’est qu’une piste : lors de notre recherche, les sept premiers nombres de Catalan, 1, 1, 2, 5, 14, 42, 132, correspondaient à 37 entrées, dont une se poursuivait par 428 là où les nombres de Catalan donnent 429. Rien de tout cela ne nécessite Lean.

Pour démontrer ce qui résiste, il y a [Lean](https://lean-lang.org), un vérificateur de preuves qui n’accepte une preuve que si chaque étape découle des précédentes. Les agents rédigent en langage naturel des preuves agréables à lire mais fausses ; avec Lean, ils peuvent les vérifier. Vous le configurez une fois, dans **Paramètres → Général → Lean (vérificateur de preuves)**.

Le risque se déplace vers l’énoncé. Un énoncé écrit en Lean peut différer de ce que vous vouliez dire : un entier là où vous vouliez un réel, « strictement inférieur à » au lieu de « au plus », une hypothèse qui ne peut jamais être satisfaite. Avant de démontrer quoi que ce soit, l’agent écrit donc l’énoncé en Lean, vous le reformule en termes mathématiques courants à partir du seul texte Lean, énumère les différences avec votre demande et attend **Cela dit bien ce que je veux dire** ou **Pas tout à fait**.

Le verdict est alors démontré, ou démontré à l’exception de lacunes explicitement nommées. Démontré signifie que le fichier se compile sans erreur, que rien n’est omis (Lean signale une preuve omise par `sorry`), que chaque théorème ne repose que sur les trois hypothèses standard de Lean et que le noyau de vérification de Lean accepte chaque étape. Il est accompagné d’une **empreinte** : douze lettres et chiffres calculés à partir de l’énoncé. L’empreinte reste identique quelle que soit la rédaction de la preuve, et change lorsque l’énoncé change, ou lorsqu’une de vos propres définitions sur lesquelles il repose dit autre chose. L’agent vérifie la preuve par rapport à l’empreinte que vous avez acceptée : un énoncé affaibli après coup échoue donc, même s’il est démontré. Comme vérification d’un objectif, cela prend la forme d’une commande :

```bash
leancheck Proofs/Main.lean --theorem main_theorem@3fa2c1d9ab12
```

Pour une preuve rédigée en langage naturel, **Outils → Vérifier une preuve…** demande à l’agent à côté de l’éditeur de la parcourir étape par étape et d’en rendre compte lacune par lacune, avec les numéros de ligne : si elle tient telle qu’elle est écrite, tient une fois les lacunes comblées ou échoue. Cela ne nécessite pas Lean.

## Le matin

Tout cela pourrait vous obliger à consulter davantage d’endroits : Expériences pour les exécutions, Mémoire pour les constats, chaque session pour ses questions. Un projet dans lequel des recherches sont menées dispose donc d’un onglet **Recherche** qui se lit comme un compte rendu matinal, de haut en bas.

![L’onglet Recherche du projet de système de recherche : trois cartes sous En attente de votre décision, les nouvelles des sept derniers jours avec les exécutions terminées et les constats marqués Ouvert, Étayé et Réfuté, puis État d’avancement, un graphique des scores dont le meilleur obtenu jusqu’ici progresse par paliers, à côté de En cours et en attente.](/img/blog/research-with-agents/research-tab.webp "L’onglet Recherche du projet de système de recherche, dans la version de démonstration de l’app (données fictives).")

**En attente de votre décision** apparaît en premier : les décisions que vous seul pouvez prendre, chacune avec ses boutons. Une question posée par un agent, une référence à mesurer, des fichiers scellés qui diffèrent, un objectif qui a atteint son score et demande s’il faut exécuter le test final, une recherche que l’app a mise en pause. **Depuis votre dernière consultation** présente les nouvelles : les constats consignés, les exécutions terminées, celles qui ont échoué de la même manière regroupées sur une seule ligne, et l’avancement de chaque recherche. **État d’avancement** représente chaque score par rapport à la référence, avec le meilleur obtenu jusqu’ici sous forme de ligne en escalier, pour voir d’un coup d’œil si la semaine a fait progresser le nombre. **En cours et en attente** indique ce qui est en cours et l’heure approximative de démarrage du reste.

### Ce qui reste entre vos mains

Hydor vous réserve une courte liste de décisions. Vous mesurez la **Référence**. Vous exécutez le **Test final** lorsque vous pensez avoir terminé, car chaque consultation vous en apprend un peu moins. Vous décidez quand les fichiers scellés sont à nouveau acceptés avec **Sceller à nouveau…**. Vous validez l’énoncé d’un théorème avec **Cela dit bien ce que je veux dire**. Vous acceptez une évaluation proposée par un agent et une évolution qu’il souhaite démarrer. Et transférer un résultat sur une branche nécessite que vous appuyiez sur un bouton : **Prendre la meilleure version** vous demande d’abord votre accord, crée la branche et laisse intacts les fichiers de votre copie de travail.

<!-- figure: phone -->

## Ce que l’outil ne fait pas

- **La recherche de travaux antérieurs peut manquer des articles.** Ne rien trouver ne prouve pas qu’une idée est nouvelle, et lorsque rien n’a pu être comparé, elle indique **Non évalué** plutôt que de deviner. Elle interroge trois services ; une session confidentielle n’y a donc pas accès.
- **Lean ne vérifie que ce qui a été formalisé et accepté.** Le verdict ne peut pas dire si l’énoncé correspond à votre intention : c’est ce que vous validez. Une version plus récente de Lean ou de Mathlib peut interpréter le même texte un peu différemment et produire une autre empreinte.
- **Un score scellé ne vaut que ce que vaut le programme de calcul du score que vous avez scellé.** Lorsque l’évaluation est faible (peu d’exemples, un nombre facile à manipuler), une recherche trouve ses faiblesses : configurez un test final sur des données qu’elle ne voit jamais.
- **Les exécutions ont lieu sur vos propres ordinateurs.** Elles sont envoyées sur cet ordinateur, sur d’autres machines que vous avez connectées ou sur un cluster auquel vous accédez par SSH (avec SLURM ou directement). Une exécution nocturne ne peut pas être envoyée sur un cluster, qui possède sa propre file d’attente, et **Tenter de le mettre en défaut** exclut les exécutions sur d’autres machines.

## Essai

[Téléchargez Hydor](/#download) pour Mac, Windows ou Linux, puis :

1. Donnez à un projet une méthode de calcul du score. Ouvrez **Expériences → ⋯ → Nouvelle évaluation**, ou demandez à un agent : « Configure une évaluation pour ce projet : calcule le score avec eval.py sur le jeu de développement et scelle-la. » Puis appuyez sur **Mesurer la référence**.
2. Demandez une expérience : « Exécute ces trois idées dans une expérience cette nuit, et dis-moi le matin ce qu’elles ont montré. »
3. Sélectionnez les exécutions qui semblent les meilleures, appuyez sur **Comparer** et utilisez **Tenter de le mettre en défaut**.

Le [guide des Expériences](/docs/experiments) couvre les évaluations, Faire évoluer, la nuit et les tableaux de résultats, le [guide de recherche](/docs/researchers) couvre Lean et l’exploration d’une conjecture, et [Résultats](/docs/memory#findings-what-was-tried-and-what-came-of-it) explique comment un projet garde les résultats en mémoire.

## Sources

1. [The AI Scientist: Towards Fully Automated Open-Ended Scientific Discovery](https://arxiv.org/abs/2408.06292), Lu et al., arXiv, 2024.
2. [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/), METR, 5 juin 2025.
3. [Do Androids Dream of Breaking the Game? Systematically Auditing AI Agent Benchmarks with BenchJack](https://arxiv.org/abs/2605.12673), arXiv, mai 2026.
4. [Approximate Nearest Neighbor Negative Contrastive Learning for Dense Text Retrieval](https://arxiv.org/abs/2007.00808), Xiong et al., arXiv, 2020.
5. [Is ChatGPT Good at Search? Investigating Large Language Models as Re-Ranking Agents](https://aclanthology.org/2023.emnlp-main.923/), Sun et al., EMNLP 2023.
