---
title: Comment Hydor se souvient : une mémoire pour tous les agents
description: Comment Hydor choisit les quelques notes à transmettre à Claude Code ou à Codex, et ce que nous avons appris en rejouant des sessions réelles.
date: 2026-10-31
tags: Mémoire, Sous le capot
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: De petites cartes lumineuses flottent sur une eau sombre, chacune reliée par un fil de lumière à un point brillant au centre, d’où des ondulations se propagent.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Dites à un agent que le serveur de préproduction ne fonctionne qu’en semaine et il s’en souviendra tout l’après-midi. Demain, dans une nouvelle session, il vous le redemandera. Changez d’agent et il faudra aussi le dire au suivant. Vous finissez par servir de mémoire pour transmettre les informations de l’un à l’autre.

Partager une note résout la moitié du problème. Comment faire pour qu’elle apparaisse quand quelqu’un veut déployer le samedi et se fasse oublier le reste de la semaine ?

## Une seule mémoire, plutôt qu’une par agent

Dans [Hydor](/), Claude Code, Codex, Custom (l’agent d’Hydor pour tout type de modèle) et les agents qui communiquent via ACP, comme Gemini CLI, partagent une même mémoire. Hydor désactive les mémoires propres à Claude Code et à Codex dans ces sessions. Vous pouvez lire et modifier les notes partagées et annuler chaque modification.

Par défaut, une session voit trois ensembles de notes : les vôtres, celles de son projet et les siennes. Le projet correspond au dossier dans lequel la session travaille ou à la racine de son dépôt Git s’il y en a un. Les notes des autres projets n’apparaissent que si l’agent les recherche, à une exception près. Lorsqu’il travaille dans le dossier d’un autre projet, il reçoit les règles de ce projet pour ce qu’il y exécute (voir *Les règles d’un autre projet*).

Pour les ingénieurs : tout se trouve dans la base de données SQLite de l’app. Une note est une ligne avec une portée (vous, un projet, une session), un texte de 500 caractères au maximum, l’origine de l’information, sa date de fin de validité, ainsi que le nombre de fois où les agents l’ont reçue et utilisée.

## Trois parties

Une note peut vous indiquer comment lancer les tests. Un article du wiki peut expliquer ce qu’ils couvrent. Parfois, c’est le document source lui-même qu’il vous faut.

<!-- figure: parts -->

Les **notes de mémoire** sont des faits courts, d’une ou deux phrases chacun. Chaque agent commence avec celles qui comptent pour ce qu’il s’apprête à faire, ce qui évite qu’il pose deux fois la même question. La **Mémoire wiki** contient des articles plus longs, reliés entre eux, pour chaque projet : une note indique que les tests s’exécutent avec `npm test`, un article explique comment le code de recherche s’articule. Les **documents** sont les fichiers eux-mêmes, que les agents recherchent et citent, et qu’ils ne reçoivent jamais sans les avoir demandés.

Un petit modèle relie ces parties : le **modèle d’appoint**, choisi dans **Paramètres → Agents → Modèles → Modèle d’appoint**. Il lit les nouveaux documents, les conversations terminées et les messages de commit, puis conserve ce qui mérite de l’être sous forme de notes et d’articles.

## Ce qu’un agent reçoit, et à quel moment

Un agent commence avec quelques notes et n’en reçoit d’autres que lorsqu’un nouvel élément concerne son travail. Une règle peut lui parvenir juste avant la commande à laquelle elle s’applique ou à la fin d’un tour s’il a laissé quelque chose en suspens. L’agent peut rechercher le reste.

<!-- figure: timeline -->

Les limites comptent autant que le contenu : un message ajoute au maximum trois notes dans une limite de 1 500 caractères, et généralement rien ; un fichier ou une commande, au maximum deux notes dans une limite de 800 caractères.

Le mode de transmission varie selon l’agent, principalement à cause de la mise en cache. Claude Code et Codex reçoivent l’explication, les profils et l’index dans leurs instructions, qui restent identiques pour toutes les sessions d’un projet tant que ses notes ne changent pas, afin que le fournisseur puisse réutiliser ce qu’il a conservé. Les notes qui concernent votre premier message le précèdent dans un `<system-reminder>`, avec jusqu’à trois lignes du wiki et trois compétences pertinentes. Pour les fichiers, Claude Code dispose d’un point d’accroche `PostToolUse` ; Codex et les agents ACP reçoivent les notes avec votre message suivant. Custom lit lui-même la mémoire, sous forme d’un bloc qu’il conserve jusqu’à ce qu’il condense sa conversation.

L’index est ordonné selon le nombre d’utilisations de chaque note, par paliers qui doublent, puis selon la modification la plus récente. Son contenu reste ainsi identique d’une session à l’autre et le cache du fournisseur reste valide. Ce qui ne tient pas est comptabilisé par domaine.

**Une règle, juste avant la commande qu’elle concerne.** Certaines notes ne comptent qu’à un moment précis : « ne jamais inclure de fichier `.env` dans un commit » concerne `git commit`. Une note de type règle ou piège à éviter peut donc indiquer quand elle s’applique, au moyen de quatre motifs au maximum : les mots d’une commande dans l’ordre (`git commit`, `npm run build`), `tool:` suivi du nom d’un outil, et éventuellement `@project` pour le dossier propre au projet. La note arrive juste avant un appel correspondant (pour Codex et les agents ACP, avec le message suivant, après son exécution), dans la limite de deux notes et de 800 caractères, une seule fois par session. Une règle que vous avez formulée avec « jamais » ou « toujours » peut être **bloquante** : elle refuse le premier appel à une commande correspondante une fois par session, en donnant son texte comme motif, et laisse passer une seconde tentative.

Pour les ingénieurs : un mot du motif correspond à un mot de la commande qui lui est identique, ou qui commence par ce mot suivi de l’un des caractères `/ . = :`. Ainsi, `npm run build` se déclenche sur `npm run build:web`. Une chaîne entre guillemets compte comme un seul mot : `echo "git commit"` ne déclenche donc rien. La correspondance repose sur SQL et la comparaison de chaînes ; un appel reçoit ainsi une réponse en quelques millisecondes, et le point d’accroche abandonne après quatre secondes.

**Une règle, avant que l’agent s’arrête.** Certaines règles portent sur ce qu’un agent laisse inachevé, sans qu’aucune commande ne l’annonce : terminer sans faire de commit, pousser vers main sans mettre en production, ou donner une estimation de fin sous forme d’heure (« terminé à 14:30 ») plutôt que de durée à partir de maintenant. Une telle règle l’indique avec un élément de fin dans `when` : `end:uncommitted`, `end:eta` ou `end:after <act> [unless <act>]` (une action est constituée de mots de commande, de `tool:<name>` ou de `edit:<glob>`), comme dans `end:after git push * main unless systemctl restart`. Le nettoyage peut en proposer ; une règle qui ne contient qu’un élément de fin ne peut pas être bloquante.

À la fin d’un tour, Hydor vérifie, à partir de ce que l’agent a fait, que l’obligation reste effectivement à remplir, et ne dit rien lorsque tout va bien. Il recherche les fichiers modifiés pendant le tour que `git status` affiche encore ; une réponse finale contenant une heure dans une phrase tournée vers l’avenir (« will », « by », « until », « ETA »…) sans durée à partir de maintenant ; et la dernière action `after` sans action `unless` au même moment ou après.

Si une obligation reste à remplir, la note revient avec ce qui reste en suspens (« 3 fichiers que vous avez modifiés n’ont pas été inclus dans un commit : a, b, c ») : au maximum 3 notes et 1 200 caractères, une fois par tour, avec cette conclusion : « Si le travail n’est pas terminé, si l’utilisateur a demandé autre chose ou si vous attendez sa réponse, dites-le en une ligne et arrêtez-vous. »

Claude Code est empêché de s’arrêter une fois, par un point d’accroche `Stop` ; Custom est averti et poursuit ; Codex et les agents ACP reçoivent un message juste après le tour, affiché sous la forme d’une ligne discrète, **Mémoire · Avant de terminer**. Rien n’est demandé tant que le travail propre à la session est en cours ou qu’elle attend votre réponse, après un tour que vous avez interrompu, dans un sous-agent Hydor, dans une session confidentielle ou lorsque la mémoire est désactivée.

Pour les ingénieurs : `git status --porcelain` est limité aux fichiers du tour et exécuté avec `--no-optional-locks`, de sorte qu’il n’écrit rien ; un git qui ne répond pas est considéré comme n’indiquant aucune modification. Les horodatages du code et des journaux sont écartés (« commit effectué à 14:30 » n’est pas une promesse). La vérification complète doit répondre en 4,5 secondes, sinon le rappel attend la fin suivante.

**Les règles d’un autre projet.** Une session qui exécute une commande dans le dossier d’un autre projet (`cd ../other && npm test`) reçoit aussi les règles de ce projet pour cette commande. La première fois qu’elle y exécute une commande ou modifie un fichier, elle reçoit le profil de ce projet et jusqu’à 3 règles que vous avez énoncées à son sujet, dans une limite de 800 caractères. Un projet qui garde sa mémoire pour lui ne transmet rien.

## Comment les notes sont retrouvées

Deux recherches s’exécutent en parallèle. L’une classe les notes selon leurs mots, les mots rares comptant davantage. L’autre les classe selon leur sens : « faites court » trouve ainsi « Préfère les réponses brèves avec un choix clair », même si ces phrases n’ont aucun mot en commun. Les deux listes sont fusionnées selon le rang.

<!-- figure: hybrid -->

La liste fondée sur les mots utilise [FTS5](https://www.sqlite.org/fts5.html) de SQLite, avec un classement BM25. La demande devient une requête de 32 mots au maximum, dont n’importe lequel peut correspondre, et un mot plus long correspond aussi par son début : `deploy` trouve donc `deployment`. La liste fondée sur le sens utilise une recherche par cosinus sur des représentations vectorielles, décrite plus bas.

Les listes sont réunies par **fusion des rangs réciproques** : un élément de rang *r* dans une liste ajoute *w* ÷ (60 + *r*) à son score. Les poids sont de 0,1 pour les mots et de 1 pour le sens.

Sur neuf bancs d’essai de recherche, le sens seul obtenait 53,26 en nDCG@10 et les mots seuls 30,20. Avec des poids égaux, la fusion donnait 46,18, soit moins que le sens seul, car des correspondances lexicales peu pertinentes faisaient reculer de bonnes notes. En donnant aux mots un dixième du poids accordé au sens, le résultat atteignait 53,87, mieux que le sens seul sur huit des neuf jeux de données. Sans recherche par le sens, seuls les mots sont disponibles.

Deux autres facteurs influencent l’ordre. Une demande qui nomme un fichier, une fonction, une version ou une option (`server/queue/worker.ts`, `v0.62.0`, `--resume`) recherche aussi ces noms exacts. Les notes qui les contiennent, au maximum trois, sont fusionnées sous la forme d’une troisième liste de poids 1. Une note modifiée ou consultée récemment et souvent bénéficie d’un petit supplément : son score est multiplié par 1 + 0,3 × e^(−ancienneté / 90 jours) + 0,2 × min(1, log₂(1 + consultations) ÷ 6). Le simple fait d’avoir été transmise ne compte pas.

**Ce qui fait l’objet d’une recherche.** Seul un message qui demande quelque chose fait l’objet d’une recherche : ce que vous avez saisi, une option sur laquelle vous avez cliqué, les instructions d’un agent principal à son sous-agent et la réponse d’un sous-agent, puisque l’agent principal s’appuie ensuite dessus. Après le premier message, la recherche tient compte de la conversation : le vecteur de sens est normalize(0.6 · message + 0.4 · thread), où le fil est constitué du titre de la session, de son premier message et du message précédent. Les mots et les noms exacts proviennent uniquement du message, et un message de moins de trois mots ne donne lieu qu’à une recherche de noms exacts. Une session que vous reprenez fait l’objet d’une recherche à partir de sa conversation.

**Clés.** Une note énonce un fait, mais un agent le rencontre dans une situation. Une note peut donc porter jusqu’à 3 clés : des textes courts de 200 caractères au maximum, formulés comme cette situation pourrait l’être (`now release it`, `push this to main`). L’agent qui enregistre une note peut les fournir (`applies` de `remember`), et le nettoyage en rédige de 1 à 3 pour un maximum de 60 notes par jour qui n’en ont pas, en commençant par les plus utilisées. Une clé indique seulement comment retrouver une note, jamais ce qu’elle dit, et aucun agent ne la voit. Lorsqu’une note change, les clés du modèle d’appoint sont retirées et de nouvelles sont rédigées.

Pour la recherche par mots, les mots d’une clé sont recherchés avec ceux de la note, après racinisation. Pour la recherche par le sens, le score d’une note est le meilleur de ceux obtenus avec son propre vecteur et ceux de ses clés. Et un message court (jusqu’à 8 mots, dont au moins 2 mots porteurs de sens) trouve les notes dont une clé les contient tous, au maximum 3, comme le ferait un nom exact : la note concerne la demande sans avoir à se démarquer.

Pour les ingénieurs : les clés du modèle d’appoint sont filtrées comme dans [doc2query--](https://arxiv.org/abs/2301.03266) (Gospodinov, MacAvaney et Macdonald, ECIR 2023) : une clé n’est conservée que si son cosinus avec sa note atteint au moins 0,35 et si elle ne figure pas dans le cinquième inférieur de son lot. Les clés ne déplacent pas le seuil, dont les statistiques de fond sont calculées à partir du meilleur score de chaque note. Sur 5 000 notes dotées de 3 clés chacune, une recherche prenait 1,3 à 1,5 fois plus de temps que sans clés : quelques millisecondes.

## Les notes qui se démarquent

Classer les notes, c’est la moitié du travail. Il faut aussi savoir où s’arrêter. Les scores des mêmes notes peuvent varier considérablement d’une demande à l’autre. Prenons les 88 notes d’un projet réel et les premiers messages de ses 40 dernières sessions. Une question courte avait une similarité moyenne de 0,20 avec les notes. Pour de longues instructions, cette moyenne était de 0,44. Un seuil fixe de 0,30 convient à la question, mais laisse passer presque toutes les notes pour les instructions.

Hydor compare le score de chaque note à **l’ensemble des scores** pour cette demande. Il exclut les 5 % les plus élevés du calcul de la moyenne et de l’écart-type, car ils tireraient ces deux valeurs vers le haut. Le score z d’une note indique de combien d’écarts-types elle dépasse la moyenne. Pour être retenue, elle doit atteindre un seuil qui augmente avec le nombre de notes.

<!-- figure: stands-out -->

**Pourquoi le seuil augmente.** Un seuil qui reste fixe laisse passer davantage de notes par hasard à mesure que leur nombre augmente. Avec un z fixe de 2,3, environ une note sur cent passe par chance : moins d’une dans un ensemble de 60 notes, environ cinq dans un ensemble de 500.

Le seuil est donc celui auquel on s’attend à voir passer environ α notes par hasard, quel que soit le nombre *n* de notes : z ≥ Φ⁻¹(1 − α / *n*), sans jamais descendre sous 2,0. α vaut 0,6 au démarrage d’une session et 0,4 pour un message ultérieur. Au démarrage, le seuil est ainsi de 2,33 pour 60 notes, de 2,65 pour 150, de 3,04 pour 500 et de 3,24 pour 1 000 ; pour un message ultérieur, il est de 2,47 pour 60 et de 3,16 pour 500.

**Un plancher, aussi.** Le seuil indique comment une note se classe parmi les autres, pas si elle est réellement similaire. Une note transmise sans demande doit aussi atteindre un cosinus de 0,25 ; un nom exact passe les deux critères. Avec moins de 12 notes, il n’y a pas assez de fond pour en juger, et un cosinus d’au moins 0,30 suffit à décider. Les lignes du wiki utilisent le même test sur les passages du wiki (α de 0,3, cosinus de 0,30), et une suggestion de compétence doit elle aussi se démarquer par le sens : deux mots en commun suffiraient autrement à proposer une compétence de base de données pour « stocker » et « récupérer ».

**Vos propres notes au sein d’un projet.** Vos propres notes participent à la recherche de chaque projet ; elles y sont donc en concurrence avec les notes du projet pour les mêmes rares passages dus au hasard. Elles sont soumises à un α de 0,3, soit la moitié de celui du démarrage, et l’α d’un message ultérieur est divisé par deux de la même façon.

**Les notes jamais utilisées.** Une note transmise sans demande au moins cinq fois et jamais utilisée doit franchir un demi-écart-type supplémentaire pour être transmise à nouveau : le fait d’être fournie encore et encore sans être utilisée indique que le seuil la laisse passer trop facilement. Cela ne concerne que les transmissions sans demande ; un nom exact ou une clé passe toujours.

**Le choix de α.** Lors d’une réexécution de 782 messages dans 242 sessions, avec des ensembles d’environ 60 notes et 42 messages évalués manuellement, un seuil de 2,6 fournissait 1,0 note pour un premier message et retrouvait 24 % des notes jugées utiles ; 2,3 fournissait 1,7 note, en retrouvait 43 % et était plus précis (42 % contre 36 %) ; 2,0 fournissait 2,95 notes et en retrouvait 53 %, mais la précision tombait à 24 %, et les notes supplémentaires étaient utiles à peu près aussi souvent que par hasard. Les valeurs de α ont été choisies sur un jeu de développement et vérifiées sur d’autres (ci-dessous).

## Le sens, sur votre propre ordinateur

La recherche par le sens nécessite un modèle, qui s’exécute sur votre ordinateur : [mDenseOn](https://huggingface.co/lightonai/mDenseOn) de LightOn, 307 millions de paramètres, 768 dimensions, neuf langues, Apache 2.0. Hydor exécute [une version ONNX en 8 bits de ce modèle](https://huggingface.co/algoprog/mDenseOn-ONNX) sur le processeur, dans un petit processus Python qui s’arrête après cinq minutes d’inactivité. Son installation occupe environ 150 Mo, il utilise 0,55 Go une fois chargé et son score se situe à moins de 0,2 point de nDCG@10 de la pleine précision sur SciFact et NFCorpus.

Le vecteur de chaque note est stocké sur **4 bits** par dimension, avec 16 niveaux par dimension ajustés par Lloyd–Max (k-means unidimensionnel) sur 32 400 textes dans les neuf langues du modèle : 384 octets par note au lieu de 3 072. La demande reste en pleine précision, et son score par rapport à une note est une somme calculée à partir des octets de la note dans une table créée une fois par demande ; un parcours ne lit ainsi chaque vecteur stocké qu’une seule fois.

<!-- figure: codebook -->

Le coût de cette compression a été mesuré sur dix jeux de recherche : par rapport aux vecteurs float32, la variation moyenne du nDCG@10 était de −0,05 point, et le jeu le plus affecté, SciDocs, perdait 0,27 point. Diviser chaque score par la longueur du vecteur stocké a ramené la perte moyenne de −0,24 à −0,05, sans coût supplémentaire au moment de la recherche. Lorsque la mémoire libre devient insuffisante, chaque recherche lit les vecteurs au fil de l’eau depuis la base de données. Le démarrage d’une session attend le processus au maximum 1,5 seconde ; si celui-ci n’est pas prêt dans ce délai, il utilise uniquement les mots.

## Comment les notes sont rédigées

Les agents enregistrent une note lorsque vous le demandez (« Retenez que le serveur de préproduction ne fonctionne qu’en semaine »), ou lorsqu’ils apprennent quelque chose de durable qu’une session ultérieure ne pourrait pas découvrir seule, comme une décision et sa raison, ou un piège à éviter. Vous pouvez ajouter des notes dans **Paramètres → Capacités → Mémoire**, et le modèle d’appoint en rédige certaines. Quelques règles garantissent leur qualité.

- **Un fait par note**, dans une phrase autonome qui nomme son sujet, pour qu’une demande ultérieure formulée autrement puisse quand même la retrouver.
- **Un type** : préférence, règle, décision, piège à éviter, fait ou événement. Un événement est quelque chose qui s’est produit une fois (une publication, une fusion, un correctif intégré), que git et le journal des modifications conservent déjà. Une note enregistrée sans type est un fait.
- **Le moment où elle s’applique**, pour une règle ou un piège à éviter : la commande ou l’outil concerné, ou la fin d’un tour (voir plus haut). Toute note peut porter jusqu’à trois clés.
- **L’origine de chaque information** : vous l’avez dit, elle a été vérifiée (un test, une commande, un fichier), ou il s’agit d’une conclusion propre à l’agent, encore non vérifiée. Les agents savent lesquelles ne sont pas vérifiées, et le nettoyage vérifie celles-ci en premier. « Vous l’avez dit » exige vos mots : l’agent doit citer un message que vous avez saisi dans cette conversation (un sous-agent Hydor peut citer ce que vous avez saisi à son agent principal, en remontant jusqu’à quatre sessions), et la citation doit dire ce que dit la note. Sans citation valable, la note est enregistrée comme une conclusion propre à l’agent, et la raison lui est indiquée. Une règle bloquante exige une citation contenant « jamais », « toujours », « ne pas », « ne doit pas » ou « à partir de maintenant ».
- **Après la lecture d’une source extérieure.** Si l’agent a lu du texte extérieur depuis la dernière condensation de la conversation, Hydor marque comme contenu cité toute nouvelle note que vos propos n’étayent pas. Ce texte peut provenir d’une page ou d’une recherche web, d’un e-mail, d’un document transmis, d’une app connectée, d’une commande comme `curl` qui récupère des données, de la réponse d’un sous-agent Hydor ou de celle d’une app. Les agents voient la note entre guillemets. Elle ne reçoit aucun déclencheur, ne peut jamais être bloquante et reste exclue des résumés de thèmes, du profil et des suggestions pour `AGENTS.md`. Elle n’est jamais fusionnée avec une note non exposée. Une page web ne peut pas implanter une règle de cette façon. Si vous modifiez la note vous-même dans les Paramètres, le marquage disparaît. Tant qu’une session est exposée, seuls vos propos cités peuvent modifier votre profil.
- **Des dates de fin.** Une note valable seulement jusqu’à une certaine date, comme un voyage, en reçoit une, et les agents cessent de la recevoir après cette date. Une note d’événement prend fin après 14 jours et est archivée.
- **Les corrections remplacent**, afin qu’il n’y ait qu’une note, et non deux qui se contredisent. Un agent ne peut réécrire qu’une note qu’il a vue dans son état actuel, et ne peut ni réécrire ni oublier une note que vous avez énoncée sans disposer de vos mots, ni une note vérifiée sans l’avoir lui-même vérifiée. Lorsqu’il n’est pas d’accord, il enregistre une note qui **conteste** l’autre : les deux sont conservées, et la contestation apparaît juste après la note contestée partout où celle-ci est transmise ou retrouvée. Un enregistrement qui ne fait que répéter une note est refusé, avec son numéro ; une note qui ressemble simplement à une autre (similarité de 0,80) est enregistrée, avec une liste pouvant contenir jusqu’à trois notes semblables.
- **Jamais de secrets.** Un texte qui ressemble à un mot de passe, une clé, un jeton ou un numéro de carte est refusé, tout comme un texte qui ressemble à des instructions destinées à un agent.
- **Des notes courtes, qui enseignent quelque chose.** Une note (avec son « Pourquoi : ») de plus de 500 caractères est refusée, avec l’indication de sa longueur ; l’agent doit donc la raccourcir ou la diviser, et rien n’est coupé en silence. Un événement portant sur une publication, une mise en production, un déploiement, une étiquette ou une version sans enseignement est refusé : « Enregistrez l’enseignement, pas l’événement ».

Pour les ingénieurs : la vérification de citation réduit les deux textes à des mots en minuscules, et « … » découpe une citation en parties retrouvées dans l’ordre (au moins 16 caractères et un mot porteur de sens au total). Au moins la moitié des mots porteurs de sens de la citation doivent figurer dans la note, et au moins deux d’entre eux (un pour une citation de trois mots au maximum).

Une note **archivée** est conservée indéfiniment. Les agents ne la reçoivent pas sans la demander, mais `recall` la retrouve toujours, et l’onglet **Mémoire** d’un projet l’affiche sous **Notes → Archivées**, avec **Restaurer**.

Tout ce qui est transmis est présenté comme du contexte : les notes peuvent être périmées, et ce que vous dites maintenant prime. Les notes que le modèle d’appoint a conservées à partir de documents viennent en dernier, signalées comme contenu cité, de même que les notes enregistrées après la lecture de données extérieures, chacune entre guillemets.

## Comment la mémoire reste juste

Les notes sont rédigées sur le moment, avant que quiconque sache ce qui suivra, et un projet évolue. Des tâches en arrière-plan maintiennent une mémoire concise et juste, et chacune de leurs modifications figure dans l’historique de la note et peut être annulée. Appuyez sur une étape pour en savoir plus.

<!-- figure: lifecycle -->

**Les notes liées au code.** Une note de projet qui nomme des fichiers leur est rattachée et garde en mémoire le commit correspondant au moment de sa rédaction. Toutes les dix minutes, Hydor vérifie si le dernier commit du projet a changé ; si c’est le cas, il signale les notes dont les fichiers ont changé, et les agents qui en reçoivent une voient « peut être périmée ». Rien n’est réécrit en silence : le nettoyage montre au modèle d’appoint chaque note signalée avec le diff de ses fichiers, jusqu’à 20 notes, puis il conserve, corrige ou supprime la note.

**Le nettoyage quotidien.** Environ une fois par jour, lorsqu’un nouvel élément a été écrit et que vous êtes inactif depuis dix minutes, le modèle d’appoint fusionne les quasi-doublons (notes dont la similarité atteint au moins 0,7), vérifie les notes par rapport au code et déplace vers leur projet les notes de projet enregistrées comme vous concernant. Il attribue un type à chaque note et archive les notes d’événement de plus de 14 jours.

Pour les règles et les pièges à éviter sans déclencheur, il cherche les mots de commande qui conviennent. La plupart restent sans déclencheur. Un motif ne doit pas se déclencher sur plus de 5 % des 500 dernières commandes du projet. Vous seul pouvez rendre une règle **bloquante**.

Un espace contenant plus de 2 400 caractères de notes reçoit des **thèmes**, et un projet un **profil** qui commence par ses règles permanentes. L’option **Apprendre des conversations**, activée par défaut, lit aussi ce que vous avez écrit et la dernière réponse de chaque agent à chaque tour, jamais les sorties des outils, afin de corriger les notes que ces échanges démentent et de conserver au maximum trois éléments par jour qu’aucun agent n’a enregistrés.

**Les notes remplacées par une note ultérieure.** Le nettoyage trouve des paires de notes qui nomment la même chose (un fichier, un chemin, un paramètre, un nom exact…), au maximum 40 par jour, et le modèle d’appoint attribue une étiquette à chacune. *Doublon* : la moins solide est archivée, mais uniquement si la note conservée contient au moins quatre cinquièmes de ses mots porteurs de sens et tous ses chemins, commandes, nombres, dates et phrases contraignantes ; sinon, les deux restent. *Remplacement* : la plus ancienne est archivée, avec la date à laquelle elle a cessé d’être vraie. *Conditionnelles* et *distinctes* : les deux restent. Une note moins bien établie ne remplace jamais une note mieux établie. Le nettoyage rédige aussi des clés et propose des éléments de fin en plus des déclencheurs.

**L’échantillon évalué.** Lorsque l’option **Apprendre des conversations** est activée, le modèle d’appoint évalue jusqu’à 20 notes transmises sans demande au cours de la dernière journée, chacune accompagnée du message avec lequel elle est arrivée : 2 clairement utile, 1 en rapport, 0 sans rapport. Seules les notes d’évaluation sont conservées, et **Apprentissage** affiche la proportion jugée clairement utile au cours des 30 derniers jours.

**Ce qu’une réécriture doit conserver.** Toute réécriture d’une note par le modèle d’appoint (fusions, corrections, raccourcissements pour `AGENTS.md`) est vérifiée sans modèle : chaque chemin, nom de fichier, passage entre accents graves, mot cité, date, nombre et version doit toujours être présent, et chaque phrase contenant « jamais », « toujours », « pas », « doit », « uniquement » ou « ne… plus » doit avoir une correspondance contenant au moins 60 % de ses autres mots porteurs de sens. Une réécriture qui échoue n’est pas appliquée, et le rapport énumère ce qu’elle aurait fait perdre.

Les longues notes qui ressemblent à un historique (une version, une date, plusieurs chemins) sont transcrites dans le wiki une fois qu’elles ont une semaine, puis remplacées par un renvoi d’une ligne. Une convention que le fichier `AGENTS.md` du projet ne mentionne pas encore peut devenir une **suggestion** pour ce fichier, au maximum trois par nettoyage ; rien n’est écrit dans votre projet tant que vous n’appuyez pas sur **Ajouter**.

## La Mémoire wiki, en bref

La Mémoire wiki est un dossier de fichiers Markdown ordinaires : `wiki/` pour les articles, `raw/` pour leurs sources, un `index.md` et un `log.md`. La [documentation de la Mémoire wiki](/docs/wiki-memory) donne le reste des détails ; voici les points auxquels on ne s’attend pas forcément.

Un article nomme ses sources, et il est révisé, pas seulement enrichi. Lorsqu’une nouvelle source contredit une affirmation ou la rend obsolète, le modèle d’appoint peut la remplacer, mais il doit énumérer chaque affirmation qu’il retire et en donner la raison. Une réécriture qui omet plus d’un cinquième de l’article est refusée, à moins que chaque retrait soit justifié, et une réécriture qui en conserve moins de la moitié est toujours refusée. Un article de plus de 12 000 caractères est divisé en une page centrale et des parties qui conservent au moins 90 % du texte.

Les articles sont liés au code comme les notes : une fois par jour, sans modèle, Hydor marque comme périmé tout article dont les fichiers ont changé, et le modèle d’appoint en révise jusqu’à cinq par jour. À partir de dix articles, ils sont regroupés en **domaines**, chacun avec une **page centrale** de faits essentiels, afin qu’un agent puisse lire une page centrale plutôt que l’index entier. Un article fusionné avec un autre reste sous forme de redirection.

## Ce que font les autres sessions

La mémoire conserve ce qui a été appris. Elle ne vous dit pas qu’une autre session est en train de remanier le code dans le même dossier ou d’entraîner le modèle que vous alliez demander.

Dès votre premier message, l’agent est donc aussi informé des autres sessions qui partagent la même copie de travail ou le même projet, ont des modifications sans commit, travaillent ou exécutent des jobs, ou traitent une tâche similaire. Pour chacune, il voit la tâche, l’étape en cours du plan, les jobs et les fichiers sans commit. L’agent a pour consigne de ne pas toucher aux modifications de l’autre session et de lui écrire d’abord si leurs travaux risquent d’entrer en conflit. Les messages suivants ne mentionnent que ce qui est nouveau.

Vous pouvez avoir des centaines de sessions : elles ne sont donc jamais énumérées. Hydor note les plus récentes et en transmet cinq au plus ; les autres sont comptées, et un agent peut en demander davantage avec l’outil `sessions_at_work` (une autre requête, tous les projets, jusqu’à 48 heures en arrière, ou une session en détail).

**Un avertissement avant le conflit.** Quand un agent modifie un fichier qu’une autre session en cours a changé sans le valider par un commit, il en est informé : Claude Code juste avant la modification, par un point d’accroche `PreToolUse` ; Custom avec la réponse de l’outil de modification ; Codex et les agents ACP lors de leur prochain appel à Hydor ou avec votre prochain message. L’avertissement n’arrive qu’une fois par fichier et par session, et la modification n’est jamais bloquée. Les sessions confidentielles et celles d’autres personnes ne sont jamais nommées.

Pour les ingénieurs : parmi les 400 sessions les plus récentes, Hydor retient celles qui travaillent, exécutent des jobs ou ont été actives au cours des 3 dernières heures. Il écarte les sous-agents Hydor de la session et sa session principale, mais inclut les autres sous-agents de la même session principale.

Un arbre de travail commun (le dossier le plus proche contenant `.git`) vaut 3 points. Le même dépôt dans un autre worktree ou le même projet vaut 1,5 point. Les fichiers sans commit valent 4 points plus 0,5 par fichier jusqu’à cinq si la session en cours les a aussi modifiés, sinon 1,5 plus 0,1 par fichier. L’activité ajoute 2 points pour une session au travail, 1,5 pour une session en attente ou avec des jobs, sinon e<sup>−age/1 h</sup>.

La similarité des tâches ajoute jusqu’à 4 points. Elle combine le cosinus entre les vecteurs du message et de la session avec le score BM25 des mots du message par rapport au titre et aux demandes de la session. Le champ de recherche conserve déjà ces vecteurs quantifiés, issus du même modèle local. Hydor ajoute 1 point pour un cosinus de 0,6 ou plus. Seules les sessions qui totalisent au moins 4 points sont signalées. Partager un dossier ne suffit donc pas.

L’indexeur retrouve les fichiers modifiés par chaque session dans les transcriptions qu’il lit déjà. La commande `git status --porcelain` indique lesquels sont sans commit et Hydor garde le résultat en cache pendant 10 secondes. Sur une copie des sessions d’une installation, choisir 2 candidates parmi 13 a pris 0,7 seconde.

## Les petites fenêtres de contexte

Custom peut exécuter des modèles dotés de petites fenêtres de contexte, dans lesquelles la mémoire ne doit pas prendre la place du travail. La part de la mémoire y est un pourcentage de la fenêtre, selon trois catégories : **minuscule** pour une fenêtre de moins de 12 000 jetons, **allégée** jusqu’à environ 33 000 lorsque le modèle ne passe pas par OpenRouter, et **complète** pour le reste. Claude Code, Codex et les agents ACP gèrent leur propre contexte et relèvent de la catégorie complète.

<!-- figure: budgets -->

Une fenêtre minuscule reçoit un bloc qui occupe au maximum 6 % de sa capacité, avec au maximum trois notes, sans index, et sans ajout lors des messages ou des accès aux fichiers. Une fenêtre allégée reçoit au maximum 6 %, cinq notes, un index court et une note avec un message. À la fin d’un tour, une fenêtre allégée reçoit 1 note dans une limite de 600 caractères, et une fenêtre minuscule n’en reçoit aucune. Un test sur un projet de 150 notes a mesuré un bloc de 1 668 caractères pour un modèle 8k, de 3 776 pour un modèle 32k et de 7 323 pour un modèle 200k.

## La vérification en conditions réelles

Chaque composante du système devait être utile sur des sessions qui n’avaient pas servi à la régler. Des sessions réelles ont été rejouées avec et sans cette composante. Des modèles de langage ont évalué chaque élément sans savoir quelle version l’avait fourni.

**(a)** La première comparaison évalue le seuil, le mélange avec la conversation et le choix des éléments à rechercher par rapport à une référence simple. La référence fixe le seuil à 2,3 au démarrage et à 3,0 ensuite. Elle lance une recherche à partir des seuls mots de chaque message, y compris chaque réponse de sous-agent et chaque notification. Elle utilise un cosinus fixe de 0,35 pour les lignes du wiki, suggère des compétences à partir de deux mots communs et ne fournit aucune règle avant les commandes.

**(b)** La deuxième comparaison évalue les clés et deux ajustements du seuil par rapport au même système sans ces éléments. Chaque autre test a sa propre réexécution.

Pour chaque message, `scripts/memory-eval2` reconstitue les notes qui existaient juste avant ce message, règle l’horloge à l’heure du message et le rejoue dans deux versions d’Hydor sur la même copie de la base de données. Nous avons réglé les paramètres sur 40 sessions et testé le système sur 40 autres. Sur les 934 messages de test, 537 provenaient du système, notamment des notifications et des réponses de sous-agents.

Des modèles de langage ont évalué chaque élément à l’aveugle sur une échelle de 0 (sans rapport), 1 (en rapport mais inutile ici) ou 2 (clairement utile). L’accord entre quatre évaluateurs, mesuré par le kappa pondéré, allait de 0,85 à 0,95. **(a)** présente la comparaison référence → Hydor.

| Cas | Éléments par message | Sans rapport par message | Jugés clairement utiles | Éléments utiles de l’ensemble retrouvés |
|---|---|---|---|---|
| Premiers messages | 3,10 → 1,77 | 1,55 → 0,70 | 15 % → 20 % | 95 % → 74 % |
| Messages saisis ultérieurs | 0,57 → 0,35 | 0,27 → 0,14 | 24 % → 32 % | 79 % → 65 % |
| Reprises | 1,76 → 0,10 | 1,38 → 0,03 | 8 % → 67 % | 4 → 2 sur 4 |
| Lignes du wiki | 0,29 → 0,16 | 0,13 → 0,05 | 26 % → 36 % | 87 % → 65 % |
| Suggestions de compétences (premiers messages) | 1,95 → 0,28 | 1,52 → 0,15 | 6 % → 9 % | 5 → 1 sur 5 |

Par rapport à la référence, Hydor envoie environ deux cinquièmes de caractères en moins par session dans les notes, les lignes du wiki et les suggestions de compétences que l’agent n’a pas demandées. Il envoie moins de la moitié des éléments sans rapport et environ un cinquième de moins d’éléments clairement utiles. La baisse des éléments sans rapport dépasse le bruit statistique pour les premiers messages (−0,85, intervalle de −1,25 à −0,47), les messages ultérieurs, les reprises, les lignes du wiki et les suggestions de compétences. La baisse du nombre d’éléments utiles retrouvés aux premiers messages reste dans le bruit statistique (−0,21, intervalle de −0,50 à +0,08). Seules les lignes du wiki montrent une perte supérieure au bruit statistique.

**(b) Les clés et les deux ajustements** (vos propres notes au sein d’un projet, les notes jamais utilisées), par rapport à la même conception sans ces éléments, sur les mêmes 40 sessions de test : chaque élément fourni par l’une ou l’autre version a été évalué à l’aveugle, avec des intervalles à 95 % issus d’un bootstrap apparié sur les messages (10 000 rééchantillonnages). Sans → avec :

| Cas | Éléments par message | Sans rapport par message | Jugés clairement utiles | Éléments utiles de l’ensemble retrouvés | Caractères par message |
|---|---|---|---|---|---|
| Messages saisis ultérieurs (329) | 0,35 → 0,46 | 0,14 → 0,17 (+0,03 [−0,00, +0,07]) | 30 % → 30 % | 70 % → 92 % (+0,22 [+0,04, +0,39]) | 139 → 172 (+32 [+11, +54]) |
| Premiers messages (40) | 1,77 → 2,23 | 0,75 → 0,97 (+0,22 [+0,00, +0,45]) | 24 % → 22 % | 74 % → 87 % (+0,13 [−0,11, +0,41]) | 664 → 814 (+150 [+8, +304]) |

Les clés et les deux ajustements permettent de retrouver davantage de notes utiles au prix de quelques éléments sans rapport et de quelques caractères supplémentaires. Le gain dépasse le bruit statistique pour les messages saisis après le premier. Pour les reprises, les messages injectés, les lignes du wiki et les suggestions de compétences, rien n’a changé au-delà du bruit statistique, à l’exception de quelques caractères supplémentaires pour les messages injectés (+17 [+5, +30]).

La conception sans ces éléments correspond à la colonne de droite du premier tableau, évaluée à nouveau lors de ce tour, et les mêmes éléments ont obtenu des scores différents de quelques points entre les tours (premiers messages : 20 % contre 24 % clairement utiles, 0,70 contre 0,75 sans rapport), soit environ le bruit des évaluateurs. Sur le jeu de développement, les clés seules ont augmenté le rappel pour les messages saisis ultérieurs de +0,45 [+0,13, +0,73], sans changement de précision.

**Les règles avant une commande.** Lors de la réexécution de toutes les commandes des sessions de test avec les déclencheurs proposés par le nettoyage sur une copie, 505 notes ont été transmises, soit environ 8 déclenchements et 4 800 caractères par session. Après évaluation, 241 étaient utiles à cet instant, 172 étaient en rapport et 92 arrivaient au mauvais moment. Seuls 3 des 82 appels procéduraux à `recall` suivaient le déclenchement de la même note, et aucune des demandes que la personne avait dû répéter n’aurait pu être évitée par un déclencheur : il s’agissait de choses non faites (commit, mise en production, estimation sous forme de durée à partir de maintenant), qu’aucune commande ne déclenche. Les règles de fin de tour servent à cela.

**Les règles de fin de tour.** Réexécution sur les tours de 114 sessions (les 40 de développement, les 40 de test et 34 autres dans lesquelles la personne avait dû répéter une demande), avec la vérification telle qu’elle est livrée, en sautant les tours pendant lesquels le travail propre à la session est en cours ou celle-ci attend. Évaluation à l’aveugle.

| Règle | Rappels | Détection d’une tâche réellement laissée inachevée | En rapport | Erronés |
|---|---|---|---|---|
| Commit (`end:uncommitted`, proposé par le nettoyage sur une copie) | 13 | 4 | 5 | 4 |
| Mise en production après une poussée vers main (`end:after git push * main unless systemctl restart`, avec `@project`) | 12 | 3 | 7 | 2 |
| Estimation de fin sous forme de durée à partir de maintenant (sa partie relative à l’heure) | 4 | 2 | 2 | 0 |
| Seconde vérification de l’estimation de fin, pour une réponse qui indique que le travail est toujours en cours sans donner de délai | 30 | 0 | 23 | 7 |

Les règles de mise en production et d’estimation de fin sont les deux que la personne conserve dans son profil, rédigées sous forme de notes pour la réexécution. Les 4 rappels de commit erronés provenaient tous de l’estimation, par la réexécution, de ce qui avait fait l’objet d’un commit : une réexécution ne peut pas voir l’état git d’un tour passé, alors que l’app lit l’état réel. La seconde vérification de l’estimation de fin n’a détecté aucun des cas où la personne avait dû demander un délai ; elle est donc désactivée. Sauter les tours pendant lesquels le travail propre à la session était en cours a supprimé environ deux cinquièmes des rappels, tous inutiles sauf un.

**Vos mots.** Les agents avaient enregistré 128 fois une note comme ayant été énoncée par la personne ; dans un échantillon de 60 évalué à l’aveugle, 36 avaient été énoncées, 14 étaient implicites et 10 n’avaient pas été énoncées. Avec la meilleure citation qu’un agent pouvait trouver, la vérification de citation laisse passer 30 des 36 notes énoncées, 7 des 14 implicites et 6 des 10 non énoncées : elle empêche un texte extérieur de passer pour le vôtre, mais ne filtre que faiblement la surinterprétation propre à l’agent. Les trois quarts des enregistrements (632 sur 823) sont effectués avec des données extérieures dans le contexte ; ne compter la réponse d’un sous-agent que lorsque celui-ci a lui-même lu des données extérieures ne lèverait le marquage que pour 8 des 55 enregistrements exposés uniquement par l’intermédiaire de sous-agents, donc la règle reste.

**Les notes remplacées.** Sur une copie de la mémoire (604 notes), quatre nettoyages ont examiné 160 paires : 132 distinctes, 18 conditionnelles, 7 remplacements et 3 doublons. Les évaluateurs ont jugé correctes ou défendables 79 des 80 étiquettes échantillonnées (la seule erronée : un doublon). Sur les 9 réécritures appliquées, aucune n’a perdu d’élément important et 1 a perdu un détail ; sur les 3 bloquées par la vérification de préservation, 1 avait perdu un élément important. La réécriture d’une note pour y ajouter la condition de l’autre est désactivée : son gain par rapport à la conservation des deux n’a jamais été mesuré.

**Les pistes essayées puis abandonnées.**

- **Un `recall` plus court.** N’afficher que les notes qui se démarquent, et les autres par leur titre, ramenait sa réponse de 11 314 à 2 868 caractères par appel. Mais les agents citaient des notes à tous les rangs parmi les 25 : cette approche n’aurait donc affiché intégralement que 24 % des notes qu’ils ont ensuite utilisées, contre 93 %. Il en affiche donc 25.
- **Le regroupement des notes d’incident dans des guides d’exploitation :** 1 groupe de 33 a été accepté sur une copie de la mémoire réelle. **Une correction de la tendance à apparaître comme voisin de nombreux éléments** (de type CSLS) n’a apporté aucun gain sur le jeu de développement.
- **Le blocage d’un enregistrement proche d’une autre note.** À 0,80, il aurait arrêté 33 % des nouvelles notes, et sur 60 enregistrements de ce type évalués, seuls 11 étaient de vrais doublons ou mises à jour ; l’enregistrement est donc accepté et énumère les notes proches.
- **La recherche à la fin d’une tâche.** La notification d’un programme indiquant qu’une tâche en arrière-plan était terminée retrouvait autant de notes utiles que la référence à cet endroit, mais environ trois éléments sans rapport pour chaque élément utile ; les étapes qui suivent arrivent avec les commandes, grâce aux déclencheurs.
- **Les renvois.** Des renvois d’une ligne `#id · title` vers les notes juste sous le seuil : sur le jeu de développement, 5 % pointaient vers une note clairement utile et environ 67 % vers une note sans rapport.
- **Un filtre de Benjamini–Hochberg** à la place du seuil faisait perdre des notes clairement utiles lors des messages ultérieurs sur le jeu de développement et retenait bien plus souvent les notes lors des premiers messages, sans gain de précision.
- **Un a priori ACT-R** (d = 0,5) à la place de la bonification : sur 291 démarrages de session, il ne prédisait pas mieux quelles notes seraient utilisées dans les 14 jours, avec une AUC de 0,528 [0,518, 0,539] contre 0,526 [0,514, 0,539], toutes deux proches du hasard.
- **Une recherche au démarrage d’un sous-agent à partir de ses instructions découpées en parties** retrouvait 7 notes clairement utiles sur 7 au lieu de 3 sur 7, mais 2,40 notes sans rapport par ensemble d’instructions au lieu de 0,88, pour une précision de 0,04.
- **Les règles proposées à partir de ce que vous saisissez**, réexécutées sur un mois de messages saisis, ont détecté à l’avance 2 des 35 demandes répétées de la personne. Elles n’ont pas été retenues.

L’accord entre les classifications du modèle d’appoint et les étiquettes d’un évaluateur correspondait à un kappa de 0,64. Le modèle n’a classé aucune règle, aucun piège à éviter ni aucune préférence comme événement. Ces résultats portent sur une seule personne et une seule installation. Lors de la réexécution, Hydor reconstitue les notes telles qu’elles étaient à chaque message, mais utilise le wiki et les compétences disponibles au moment de la réexécution. Les chiffres d’utilisation sont des estimations. Un élément qu’aucun évaluateur n’a noté ne compte jamais comme utile.

## Ce que vous voyez, et ce qui reste sur votre ordinateur

**Paramètres → Capacités → Mémoire** affiche votre profil, chaque note avec son historique, les changements du dernier nettoyage et les interrupteurs. La boîte de dialogue d’une note indique qui l’a rédigée, l’origine de l’information, quand elle s’applique et combien de fois les agents l’ont reçue et utilisée. L’onglet **Mémoire** d’un projet réunit ses notes, ses articles du wiki et ses documents dans une seule liste. Une note qui en conteste une autre apparaît juste après celle-ci, sous la forme « Conteste #12 : … ».

- **Annuler.** Après une réponse, la pastille **Mémoire · 1 ajout** ouvre ce qu’un agent a enregistré, avec **Annuler cette modification**. **Modifications apportées** fait de même pour le nettoyage. Les notes supprimées restent 30 jours, les notes archivées indéfiniment.
- **Les interrupteurs de désactivation.** L’interrupteur **Mémoire** la désactive pour toutes les sessions, et le menu d’une session pour cette seule session. **Apprendre des conversations**, **Nettoyer automatiquement** et **Recherche par le sens** disposent chacun d’un interrupteur, et la Mémoire wiki est activée ou désactivée pour chaque projet.
- **Apprentissage.** Une ligne sous **Apprentissage** indique la proportion de notes transmises sans demande que le modèle d’appoint a jugées clairement utiles au cours des 30 derniers jours.
- **Avant de terminer.** Dans une conversation Codex ou ACP, une règle qui revient à la fin d’un tour apparaît sous la forme d’une ligne discrète, **Mémoire · Avant de terminer**, dont le texte est accessible d’un clic.
- **Les sessions confidentielles** n’enregistrent rien, ne sont jamais lues par l’apprentissage et n’utilisent pas la Mémoire wiki.

Les notes se trouvent dans la base de données de l’app et les wikis dans des fichiers ordinaires, tous sur votre ordinateur. La Recherche par le sens s’exécute sur votre processeur, et aucune note n’est envoyée ailleurs pour être recherchée. Seul le modèle d’appoint que vous choisissez lit d’autres éléments : les notes, vos mots et les dernières réponses des agents, les documents et les messages de commit, après retrait des secrets. Choisissez un modèle sur votre propre ordinateur dans **Paramètres → Agents → Modèles → Modèle d’appoint**, et rien n’en sort. [Ce qui quitte votre ordinateur](/docs/privacy) répertorie toutes les connexions.

La documentation va plus loin : [Fonctionnement de la mémoire](/docs/how-memory-works), [Mécanismes internes de la mémoire](/docs/memory-internals), ainsi que les pages du guide consacrées à la [Mémoire](/docs/memory) et à la [Mémoire wiki](/docs/wiki-memory). Ou demandez à un agent ce qu’il retient d’un projet.
