---
title: Comment Hydor se souvient : une mémoire pour tous les agents
description: Comment Hydor trouve les quelques notes qui méritent d’être transmises à un agent, les lui donne au bon moment et les garde justes, avec ce que nous avons mesuré en rejouant des sessions réelles.
date: 2026-10-31
tags: Mémoire, Sous le capot
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: De petites cartes lumineuses flottent sur une eau sombre, chacune reliée par un fil de lumière à un point brillant au centre, d’où des ondulations se propagent.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Dites à un agent que le serveur de préproduction est éteint le week-end, et il s’en souvient tout l’après-midi. Ouvrez une nouvelle session demain, et il vous repose la question. Passez de Claude Code à Codex, et vous l’expliquez une troisième fois. C’est vous qui êtes devenu la mémoire, celle qui transporte les faits d’un agent à l’autre.

La solution évidente est un fichier de notes que chaque agent lit au démarrage. Elle fonctionne jusqu’à ce que le fichier grossisse. Au bout de quelques mois, un projet compte des centaines de notes, dont presque aucune ne concerne la tâche en cours, et chaque session paie pour les lire toutes.

Enregistrer une note est donc la partie facile. Ce qui compte vient après : trouver, parmi des centaines, la seule note qui concerne une demande, la transmettre avant l’erreur et non après, et remarquer le moment où elle cesse d’être vraie. Cet article suit la note sur la préproduction à travers ces trois étapes.

Vous pouvez manipuler toutes les figures. Celles qui font une recherche utilisent 88 notes que nous avons inventées pour une boutique en ligne d’exemple, avec des scores calculés par le même modèle et le même code que dans l’app.

## Une seule mémoire pour tous les agents

Dans [Hydor](/), Claude Code, Codex, Custom (l’agent d’Hydor, pour n’importe quel modèle) et les agents qui parlent ACP, comme Gemini CLI, partagent les mêmes notes. Les mémoires propres à Claude Code et à Codex sont désactivées dans ces sessions : il n’y a donc qu’un seul endroit où lire, corriger ou annuler ce que vos agents savent.

Chaque note appartient à vous, à un projet ou à une session. C’est ce qui détermine qui la reçoit.

<!-- figure: shared -->

Les notes sont la plus petite de trois couches :

- Les **notes** contiennent un fait chacune, en une phrase ou deux, comme la commande qui lance les tests. Les agents reçoivent celles qui comptent sans avoir à les demander.
- Les **articles du wiki** sont plus longs et reliés entre eux : l’un d’eux explique par exemple comment s’organise le code de recherche. Les agents reçoivent une ligne sur un article pertinent, et l’ouvrent s’ils en ont besoin.
- Les **documents** sont vos fichiers d’origine. Les agents les consultent et les citent, mais seulement quand ils les demandent.

Un petit modèle de votre choix, le **modèle d’appoint**, alimente ces couches. Il lit les nouveaux documents, les conversations terminées et les messages de commit, et note ce qui mérite d’être gardé. La suite de l’article parle surtout des notes, car c’est la couche qui doit s’exprimer sans qu’on l’interroge.

<details class="more">
<summary>Comment une note est stockée</summary>

Une note est une ligne dans SQLite : à qui elle s’applique (vous, un projet ou une session), son texte de 500 caractères au maximum, son origine, sa date d’expiration, et le nombre de fois où les agents l’ont reçue et utilisée. Un projet est le dossier dans lequel une session travaille, ou la racine de son dépôt Git s’il en a un.

Les notes d’un autre projet n’apparaissent que si un agent les recherche, à une exception près. Lorsqu’une session exécute une commande dans le dossier d’un autre projet (`cd ../other && npm test`), elle reçoit les règles qui concernent ce qu’elle y exécute. La première fois qu’elle y exécute une commande ou y modifie un fichier, elle reçoit le profil de ce projet et jusqu’à 3 règles que vous avez énoncées à son sujet, dans la limite de 800 caractères. Un projet qui garde sa mémoire pour lui ne transmet rien.

Le modèle d’appoint se choisit dans **Paramètres → Agents → Modèles → Modèle d’appoint**.

</details>

## Le bon moment

Une bonne note au mauvais moment n’est que du bruit. « Ne jamais inclure de fichier `.env` dans un commit » n’apporte rien à un agent qui lit le code, et change tout pour celui qui s’apprête à lancer `git commit`. Un agent démarre donc avec peu de choses, et la mémoire ne reprend la parole que lorsqu’un élément nouveau concerne le travail. Parcourez une session pas à pas pour voir ce qui s’ajoute, et quand.

<!-- figure: session -->

La plupart des messages n’ajoutent rien du tout. Quand un message ajoute quelque chose, la limite est de trois notes et 1 500 caractères. Un fichier ou une commande peut amener deux notes et 800 caractères. Tout ce qui n’est pas transmis reste dans un index de titres courts : l’agent sait ainsi ce qu’il peut consulter.

Tout arrive présenté comme du contexte : l’information peut être obsolète, et ce que vous dites maintenant passe en premier.

<details class="more">
<summary>Comment les notes parviennent à chaque agent, et ce que le cache de prompt vient y faire</summary>

Le mode de transmission dépend en grande partie du cache de prompt du fournisseur. Claude Code et Codex reçoivent l’explication, les profils et l’index dans leurs instructions, qui restent identiques pour toutes les sessions d’un projet tant que ses notes ne changent pas : le fournisseur peut ainsi réutiliser ce qu’il a gardé. Les notes qui concernent votre premier message le précèdent dans un `<system-reminder>`, avec jusqu’à trois lignes du wiki et trois compétences pertinentes.

L’index est ordonné selon le nombre d’utilisations de chaque note, par paliers qui doublent, puis selon la modification la plus récente. Il se lit donc de la même façon d’une session à l’autre, et le cache reste valide. Ce qui ne tient pas est compté par domaine.

Pour les fichiers, Claude Code dispose d’un hook `PostToolUse`, tandis que Codex et les agents ACP reçoivent les notes avec votre message suivant. Custom lit lui-même la mémoire, sous la forme d’un bloc qu’il conserve jusqu’à ce qu’il condense sa conversation.

</details>

## Trouver la note

Quelqu’un demande : « Le client peut-il voir la nouvelle page de paiement ce samedi ? » (dans les figures : "Can the client look at the new checkout this Saturday?"). La note dont il a besoin dit que le serveur de préproduction est éteint le week-end. Les deux phrases n’ont aucun mot en commun qui vaille une recherche : une recherche par mots-clés ne renvoie donc pas du tout la note. Un modèle d’embedding, lui, place samedi tout près de week-end, et classe la note deuxième sur 88.

Le sens a sa propre faiblesse. Les noms en portent peu : un chemin de fichier ou un numéro de version ressemble beaucoup à un autre. Hydor lance donc jusqu’à trois recherches à la fois, par le sens, par les mots et par nom exact, puis fusionne les classements.

<!-- figure: find -->

Un score par mots-clés et un cosinus ne sont pas sur la même échelle : Hydor fusionne donc les rangs, pas les scores. Avec la **fusion des rangs réciproques**, une note au rang r d’une liste en tire w ÷ (60 + r) points.

Quel poids donner aux mots ? Sur neuf bancs d’essai de recherche, le sens seul obtenait 53,26 en nDCG@10 et les mots seuls 30,20. À poids égal, on arrivait à 46,18, moins bien que le sens seul, car des mots communs par hasard faisaient reculer de bonnes notes. Avec un dixième du poids, les mots aidaient : 53,87, mieux que le sens seul sur huit des neuf jeux. Faites glisser le poids dans la figure et vous verrez le bruit arriver.

**Les messages suivants contiennent peu de sens.** « Fais maintenant la même chose pour les remboursements » ne dit pas grand-chose à lui seul. Après le premier, un message est donc recherché avec sa conversation : 60 % pour le message, 40 % pour le titre de la session, son premier message et le message précédent.

**Certaines notes s’appliquent dans des termes qu’elles ne contiennent pas.** Une règle sur les publications devrait apparaître quand vous tapez « allez, on livre » ("now ship it"). Une note peut porter jusqu’à trois formulations de ce genre, ses **clés**, rédigées par l’agent qui l’a enregistrée ou par le rangement quotidien. Elles aident la recherche à trouver la note, et les agents ne les voient jamais.

<details class="more">
<summary>Les mots, les noms, la récence et les clés en détail</summary>

**Les mots.** Hydor envoie jusqu’à 32 mots à [FTS5](https://www.sqlite.org/fts5.html), de SQLite, et classe les résultats avec BM25. N’importe quel mot peut correspondre, et les mots rares pèsent le plus. Les mots longs correspondent aussi par préfixe : `deploy` trouve donc `deployment`. Sans recherche par le sens, Hydor n’utilise que les mots.

**Les noms exacts.** Une demande qui nomme un fichier, une fonction, une version ou une option (`server/queue/worker.ts`, `v0.62.0`, `--resume`) recherche aussi ces noms. Les notes qui les contiennent, trois au maximum, sont fusionnées sous la forme d’une troisième liste de poids 1.

**La récence et l’utilisation.** Une note modifiée ou consultée récemment et souvent reçoit un petit supplément : son score est multiplié par 1 + 0,3 × e^(−âge / 90 jours) + 0,2 × min(1, log₂(1 + consultations) ÷ 6). Être transmise ne compte pas comme une utilisation.

**Ce qui déclenche une recherche.** Seulement un message qui demande quelque chose : ce que vous avez tapé, une option sur laquelle vous avez cliqué, les instructions d’un agent principal à son sous-agent, et la réponse d’un sous-agent, puisque l’agent principal agit ensuite d’après elle. Le vecteur de sens d’un message ultérieur est normalize(0,6 · message + 0,4 · fil). Les mots et les noms exacts viennent du message seul, et un message de moins de trois mots n’est recherché que par noms exacts. Une session que vous reprenez est recherchée d’après sa conversation.

**Les clés.** Chaque clé compte 200 caractères au maximum. Les agents les fournissent par le champ `applies` de `remember`. Le rangement quotidien en ajoute de 1 à 3 à 60 notes au plus qui n’en ont pas, en commençant par les plus utilisées, et modifier une note fait régénérer les clés du modèle d’appoint. Par les mots, une clé est recherchée avec sa note, après racinisation. Par le sens, une note obtient le meilleur score entre son propre vecteur et ceux de ses clés. Un message court (jusqu’à 8 mots, dont au moins 2 porteurs de sens) trouve aussi les notes dont une clé les contient tous, 3 au maximum, comme le fait un nom exact.

Les clés du modèle d’appoint sont filtrées comme dans [doc2query--](https://arxiv.org/abs/2301.03266) (Gospodinov, MacAvaney et Macdonald, ECIR 2023) : une clé n’est gardée que si son cosinus avec sa note est d’au moins 0,35 et si elle n’est pas dans le cinquième le plus bas de son lot. Sur 5 000 notes de 3 clés chacune, une recherche prenait 1,3 à 1,5 fois plus de temps que sans clés, soit quelques millisecondes.

</details>

## Savoir quand se taire

Une recherche renvoie toujours quelque chose. Demandez « Qu’est-ce que je cuisine ce soir ? » ("What should I cook tonight?") à un projet de 88 notes, et l’une d’elles arrivera quand même en tête. Classer est la moitié du travail. L’autre moitié consiste à décider où s’arrêter.

Un seuil fixe ne fonctionne pas, car l’échelle change avec la demande. Dans le projet d’exemple, une similarité de 0,30 laisse passer 2 notes pour une demande courte et 52 pour de longues instructions. Un projet réel se comporte de la même façon : sur les premiers messages de 40 sessions, ses 88 notes avaient une similarité moyenne de 0,20 avec une question courte et de 0,44 avec de longues instructions.

Hydor regarde donc à quel point une note se démarque des autres pour cette demande. Il calcule la moyenne et l’écart-type de tous les scores, en écartant les 5 % les plus élevés pour que les bonnes correspondances ne relèvent pas le seuil à leurs propres dépens. Une note doit ensuite dépasser cette moyenne d’un nombre suffisant d’écarts-types.

<!-- figure: stand-out -->

### Le seuil monte avec le nombre de notes

Combien d’écarts-types suffisent ? Parmi beaucoup de notes sans rapport, quelques-unes obtiennent un score élevé par chance. Avec un seuil fixe de 2,3, environ une sur cent passe ainsi : moins d’une note sur 60, environ cinq sur 500. Une mémoire qui fonctionne le premier mois noierait ses agents la deuxième année.

Hydor fixe plutôt le nombre de notes chanceuses, et laisse le seuil suivre. Pour laisser passer par hasard environ α notes sur n, le seuil est z ≥ Φ⁻¹(1 − α / n), et jamais moins de 2,0. Au démarrage d’une session, α vaut 0,6. Pour les messages suivants, il vaut 0,4, car une interruption en plein travail doit valoir davantage la peine.

<!-- figure: chance -->

Se démarquer ne suffit pas quand toutes les notes sont hors sujet, puisque la meilleure d’un mauvais lot se démarque quand même. Une note transmise sans demande doit donc aussi atteindre un cosinus de 0,25. La question du dîner montre la limite des deux tests : trois notes sans aucun rapport avec la cuisine passent, entre 0,29 et 0,32. Un agent peut les ignorer, mais elles occupent quand même son attention.

Le degré d’exigence est un compromis. Nous avons rejoué 782 messages de 242 sessions, avec des ensembles d’environ 60 notes et 42 messages évalués à la main :

| Seuil | Notes pour un premier message | Notes utiles retrouvées | Notes transmises qui ont aidé |
|---|---|---|---|
| 2,6 | 1,0 | 24 % | 36 % |
| 2,3 | 1,7 | 43 % | 42 % |
| 2,0 | 2,95 | 53 % | 24 % |

Sous 2,3, les notes supplémentaires aidaient à peu près aussi souvent que le hasard. C’est de là que vient le 0,6 : avec 60 notes, il place le seuil à 2,33.

<details class="more">
<summary>Les petites mémoires, vos propres notes et celles que personne n’utilise</summary>

**Le seuil selon la taille.** Au démarrage d’une session, il est de 2,33 pour 60 notes, 2,65 pour 150, 3,04 pour 500 et 3,24 pour 1 000. Pour un message ultérieur, il est de 2,47 pour 60 notes et de 3,16 pour 500. Un nom exact franchit à la fois le seuil et le plancher.

**Moins de 12 notes.** Il n’y a pas assez de notes pour servir de référence : c’est un cosinus d’au moins 0,30 qui décide.

**Vos propres notes dans un projet.** Elles participent à la recherche de tous les projets, et disputent donc aux notes du projet les mêmes rares passages dus au hasard. Elles sont soumises à un α de 0,3, la moitié de celui du démarrage, et l’α d’un message ultérieur est divisé par deux de la même façon.

**Les notes jamais utilisées.** Une note transmise sans demande cinq fois ou plus et jamais utilisée a besoin d’un demi-écart-type de plus pour l’être à nouveau. Un nom exact ou une clé passe toujours.

**Les lignes du wiki et les compétences.** Les lignes du wiki passent le même test sur les passages du wiki (α 0,3, un cosinus de 0,30). Une suggestion de compétence doit elle aussi se démarquer par le sens : deux mots communs suffiraient sinon à proposer une compétence de base de données pour « stocker » et « récupérer ».

</details>

## Une règle, juste avant l’erreur

Certaines notes comptent pendant une seule seconde d’une session. Une règle peut donc nommer la commande qu’elle concerne, par des mots dans l’ordre : `git commit`, ou `npm run deploy`. Juste avant qu’une commande correspondante s’exécute, l’agent reçoit la règle.

Une règle que vous avez énoncée avec « jamais » ou « toujours » peut être **stricte**. Elle refuse la première commande correspondante d’une session et donne son propre texte comme raison. Un second essai passe, car l’agent, ou vous, avez peut-être de bonnes raisons. Essayez quelques commandes :

<!-- figure: rules -->

Aucun modèle n’intervient. Hydor découpe la commande comme le ferait un shell et compare des mots : la réponse prend quelques millisecondes.

### Et avant que l’agent s’arrête

D’autres règles portent sur ce qu’un agent laisse en plan, et aucune commande ne l’annonce. Terminer sans commit. Pousser vers main sans redémarrer le service. Promettre un résultat « pour 14:30 » alors que vous aviez demandé une durée à partir de maintenant. Hydor les vérifie à la fin d’un tour, d’après ce que l’agent a réellement fait.

<!-- figure: finish -->

Quand tout va bien, rien n’est dit. Sinon, la règle revient une fois, avec ce qui reste à faire, et l’agent termine le travail ou dit en une ligne pourquoi il s’arrête là.

<details class="more">
<summary>Les motifs, les limites et la façon dont chaque agent est prévenu</summary>

**Avant une commande.** Une note de règle ou de piège peut avoir jusqu’à quatre motifs : les mots d’une commande dans l’ordre, `tool:` suivi du nom d’un outil, et éventuellement `@project` pour le dossier du projet lui-même. Un mot du motif correspond à un mot de la commande qui lui est égal, ou qui commence par lui suivi de l’un des caractères `/ . = :`. Ainsi, `npm run build` se déclenche sur `npm run build:web`. Une chaîne entre guillemets compte pour un seul mot : `echo "git commit"` ne déclenche donc rien. Au plus deux notes et 800 caractères précèdent un appel, chacune une seule fois par session, et le hook abandonne au bout de quatre secondes. Codex et les agents ACP reçoivent la note avec le message suivant, après l’exécution de la commande.

**Avant de s’arrêter.** Ces règles portent un élément de fin dans `when` : `end:uncommitted`, `end:eta` ou `end:after <act> [unless <act>]`, où une action est une suite de mots de commande, `tool:<name>` ou `edit:<glob>`, comme dans `end:after git push * main unless systemctl restart`. Le rangement peut en proposer. Une règle qui n’a qu’un élément de fin ne peut pas être stricte.

**Ce qui est vérifié.** `git status --porcelain`, limité aux fichiers que l’agent a modifiés pendant ce tour et exécuté avec `--no-optional-locks`, donc sans rien écrire. Un git qui ne répond pas est considéré comme propre. Dans la réponse finale, Hydor cherche une heure dans une phrase tournée vers l’avenir ("will", "by", "until", "ETA"…) sans durée à partir de maintenant ; le code et les horodatages de journaux sont mis de côté, si bien que « commit effectué à 14:30 » n’est pas une promesse. Pour `after`, Hydor cherche une dernière action sans action `unless` au même moment ou après. Toute la vérification doit répondre en 4,5 secondes, sinon le rappel attend la fin suivante.

**Comment c’est dit.** Au plus 3 notes et 1 200 caractères, une fois par tour, avec pour conclusion : "If the work is not finished, the user asked otherwise, or you are waiting for them, say so in one line and stop." (si le travail n’est pas terminé, si l’utilisateur a demandé autre chose ou si tu l’attends, dis-le en une ligne et arrête-toi). Claude Code est retenu une fois au moment de s’arrêter, par un hook `Stop`. Custom est prévenu et continue. Codex et les agents ACP reçoivent un message juste après le tour, affiché sur une seule ligne discrète, **Mémoire · Avant de terminer**.

**Quand rien n’est dit.** Tant que le travail de la session elle-même est en cours ou qu’elle vous attend, après un tour que vous avez arrêté, dans un sous-agent Hydor, dans une session confidentielle ou quand la mémoire est désactivée.

</details>

## Ce qui entre

Les agents enregistrent une note quand vous le demandez, ou quand ils apprennent quelque chose qu’une session ultérieure ne pourrait pas découvrir seule : une décision et sa raison, ou un piège. Vous pouvez aussi écrire des notes, et le modèle d’appoint en ajoute quelques-unes à partir des conversations terminées.

Ces mêmes agents lisent des pages web, des e-mails et les fichiers d’autres personnes. Une mémoire à laquelle tous les agents se fient est un bon endroit où glisser une instruction : chaque note passe donc par une série de vérifications avant d’être enregistrée. Soumettez-en quelques-unes :

<!-- figure: gate -->

Deux de ces vérifications font l’essentiel du travail.

**« L’utilisateur l’a dit » exige une citation.** Un agent qui affirme que vous avez énoncé quelque chose doit citer des mots que vous avez tapés dans cette conversation, et la citation doit dire ce que dit la note. Sans citation, la note est enregistrée comme la conclusion de l’agent, et les autres agents savent qu’elle n’est pas vérifiée. Seuls des mots cités qui disent « jamais », « toujours », « ne pas », « ne doit pas » ou « à partir de maintenant » peuvent rendre une règle stricte.

**Un texte extérieur laisse une marque.** Dès qu’un agent a lu quelque chose venu de l’extérieur, toute note que vos propres mots n’appuient pas est enregistrée comme contenu cité. Les agents la voient entre guillemets. Elle ne peut pas être liée à une commande, ne peut pas être stricte, et n’est jamais fusionnée avec une note dont vous répondez. Une page web peut finir dans une note, mais elle ne peut pas écrire une règle.

<details class="more">
<summary>Toutes les règles pour une note</summary>

- **Un fait par note**, une phrase qui se suffit à elle-même et nomme son sujet, pour qu’une demande ultérieure formulée autrement la trouve quand même. Avec son « Pourquoi : », 500 caractères au maximum. Une note plus longue est refusée avec l’indication de sa longueur, et rien n’est coupé en silence.
- **Un type** : préférence, règle, décision, piège, fait ou événement. Un événement s’est produit une fois (une publication, une fusion, un correctif intégré), et git et le journal des modifications le conservent déjà. S’il ne contient aucune leçon, il est refusé : "Save the lesson, not the event" (enregistrez la leçon, pas l’événement). Les autres prennent fin après 14 jours et sont archivés. Une note enregistrée sans type est un fait.
- **Comment on le sait** : vous l’avez dit, cela a été vérifié (un test, une commande, un fichier), ou c’est la conclusion d’un agent. Les agents savent lesquelles ne sont pas vérifiées, et le rangement vérifie celles-là en premier.
- **Des dates de fin.** Une note vraie seulement jusqu’à une date, comme un voyage, en reçoit une, et les agents cessent de la recevoir ensuite.
- **Les corrections remplacent**, pour qu’il y ait une seule note et non deux qui se contredisent. Un agent ne peut réécrire qu’une note qu’il a vue telle qu’elle se lit à cet instant. Il ne peut ni réécrire ni oublier une note que vous avez énoncée sans s’appuyer sur vos mots, ni une note vérifiée sans avoir vérifié lui aussi. Quand il n’est pas d’accord, il enregistre une note qui **conteste** l’autre : les deux sont gardées, et la contestation vient juste après la note contestée partout où celle-ci est transmise ou trouvée.
- **Les répétitions.** Un enregistrement qui ne fait que répéter une note est refusé avec le numéro de celle-ci. Une note qui se contente de ressembler à une autre (0,80 de similarité) est enregistrée, avec la liste des notes semblables, trois au maximum.
- **Jamais de secrets.** Un texte qui ressemble à un mot de passe, une clé, un jeton ou un numéro de carte est refusé, tout comme un texte qui se lit comme des instructions à un agent.

**La vérification des citations** réduit les deux textes à des mots en minuscules, et « … » découpe une citation en parties à retrouver dans l’ordre (au moins 16 caractères et un mot porteur de sens au total). Au moins la moitié des mots porteurs de sens de la citation doivent figurer dans la note, et au moins deux d’entre eux (un seul pour une citation de trois mots au plus). Un sous-agent Hydor peut citer ce que vous avez tapé à son agent principal, en remontant jusqu’à quatre sessions.

**Un texte extérieur** peut venir d’une page ou d’une recherche web, d’un e-mail, d’un document transmis, d’une app connectée, d’une commande comme `curl` qui récupère des données, de la réponse d’un sous-agent Hydor ou de celle d’une app, depuis la dernière condensation de la conversation. Les notes marquées restent en dehors des résumés de sujets, du profil et des suggestions pour `AGENTS.md`, et arrivent en dernier lorsqu’elles sont transmises. Tant qu’une session est exposée, seuls vos mots cités peuvent modifier votre profil. Modifier vous-même une note dans les Paramètres efface sa marque.

</details>

## Garder les notes justes

Une note est juste le jour où elle est écrite. Puis quelqu’un décide de laisser la préproduction allumée toute la semaine, et la note qui vous évitait un samedi perdu commence à vous en coûter un. Une note fausse est pire qu’une note absente, car les agents agissent d’après elle.

Faites glisser le curseur sur quatre mois du projet d’exemple pour voir ce que deviennent six de ses notes.

<!-- figure: life -->

**Les notes sont liées au code.** Une note de projet qui nomme des fichiers retient le commit par rapport auquel elle a été écrite. Toutes les dix minutes, Hydor regarde si le projet a de nouveaux commits, et signale les notes dont les fichiers ont changé. Tant qu’une note signalée n’est pas vérifiée, les agents qui la reçoivent sont prévenus qu’elle est peut-être obsolète.

**Un rangement a lieu environ une fois par jour**, quand vous êtes inactif depuis dix minutes. Le modèle d’appoint lit chaque note signalée à côté du diff de ses fichiers, puis la garde, la corrige ou la supprime. Il fusionne les quasi-doublons, déplace les notes classées au mauvais endroit et archive les événements au bout de deux semaines. Quand deux notes nomment la même chose, il décide si la plus récente remplace l’ancienne.

**Une réécriture ne doit rien perdre d’important.** Les modèles aiment lisser une phrase et laisser tomber le « jamais ». Chaque réécriture est donc comparée à l’original, sans modèle : chaque chemin, nom, nombre et date doit subsister, de même que chaque phrase qui dit « jamais », « toujours », « doit » ou « seulement ». Une réécriture qui échoue est jetée.

Chaque modification figure dans l’historique de la note et peut être annulée. Les notes archivées sont gardées pour de bon : les agents ne les reçoivent pas, mais une recherche les trouve toujours.

<details class="more">
<summary>Le rangement, étape par étape</summary>

**Fusionner et déplacer.** Les quasi-doublons sont des notes similaires à 0,7 au moins. Les notes classées par erreur comme vous concernant rejoignent le projet auquel elles appartiennent. Le rangement montre au modèle d’appoint jusqu’à 20 notes signalées avec leurs diffs.

**Les notes remplacées.** Il cherche des paires de notes qui nomment la même chose (un fichier, un chemin, un réglage, un nom exact…), 40 par jour au maximum, et le modèle d’appoint étiquette chacune. Doublon : la plus faible est archivée, mais seulement si la note gardée contient au moins quatre cinquièmes de ses mots porteurs de sens et tous ses chemins, commandes, nombres, dates et phrases contraignantes. Remplacement : la plus ancienne est archivée, avec la date à laquelle elle a cessé d’être vraie. Conditionnelle et distincte : les deux restent. Une note moins bien établie ne prend jamais la place d’une note mieux établie.

**Les déclencheurs.** Pour les règles et les pièges qui n’en ont pas, il cherche des mots de commande qui conviennent. La plupart n’en reçoivent aucun. Un motif ne doit pas se déclencher sur plus de 5 % des 500 dernières commandes du projet. Vous seul pouvez rendre une règle stricte.

**Ce qu’une réécriture doit garder.** Chaque chemin, nom de fichier, passage entre accents graves, mot cité, date, nombre et version doit toujours être là. Chaque phrase contenant « jamais », « toujours », « pas », « doit », « seulement » ou « ne… plus » doit trouver une correspondance avec au moins 60 % de ses autres mots porteurs de sens. Le rapport énumère ce qu’une réécriture refusée aurait fait perdre.

**Les résumés.** Un emplacement qui contient plus de 2 400 caractères de notes reçoit des **sujets**, et un projet un **profil** qui commence par ses règles permanentes. Les longues notes qui se lisent comme un historique (une version, une date, plusieurs chemins) sont versées dans le wiki dès qu’elles ont une semaine, et remplacées par un renvoi d’une ligne. Une convention que l’`AGENTS.md` du projet ne mentionne pas encore peut devenir une **suggestion** pour ce fichier, trois au maximum par rangement, et rien n’est écrit dans votre projet tant que vous n’avez pas appuyé sur **Ajouter**.

**L’apprentissage à partir des conversations**, activé par défaut, lit ce que vous avez écrit et la dernière réponse de chaque agent à chaque tour, jamais les sorties d’outils. Il corrige les notes que la conversation montre fausses, et garde au plus trois éléments par jour qu’aucun agent n’a enregistrés.

**L’échantillon évalué.** Le modèle d’appoint évalue aussi jusqu’à 20 notes transmises sans demande au cours du dernier jour, chacune avec le message qu’elle accompagnait : 2 clairement utile, 1 en rapport, 0 sans rapport. Seules ces évaluations sont gardées, et **Apprentissage**, dans les Paramètres, affiche la part jugée clairement utile sur les 30 derniers jours.

</details>

### Les articles sont soumis à la même exigence

La mémoire wiki est un dossier de fichiers Markdown ordinaires : `wiki/` pour les articles, `raw/` pour leurs sources, un `index.md` et un `log.md`. Une fois par jour, sans modèle, Hydor marque comme obsolète tout article dont les fichiers ont changé, et le modèle d’appoint en révise jusqu’à cinq.

Une révision peut remplacer ce qu’une source plus récente contredit, mais elle doit énumérer chaque affirmation qu’elle retire, avec une raison. Celle qui omet plus d’un cinquième de l’article sans donner de raisons est refusée, et celle qui en garde moins de la moitié l’est toujours. La [documentation de la mémoire wiki](/docs/wiki-memory) donne le reste.

<details class="more">
<summary>Découpage, domaines et redirections</summary>

Un article de plus de 12 000 caractères est découpé en un hub et des parties qui gardent au moins 90 % du texte. À partir de dix articles, ils sont regroupés en **domaines**, chacun avec un **hub** de faits clés, pour qu’un agent puisse lire un seul hub au lieu de l’index entier. Un article fusionné dans un autre reste sous forme de redirection.

</details>

## Le sens, sur votre propre ordinateur

La recherche par le sens a besoin d’un modèle, et Hydor l’exécute sur votre ordinateur, sur le processeur : [mDenseOn](https://huggingface.co/lightonai/mDenseOn), de LightOn, avec 307 millions de paramètres, 768 dimensions et neuf langues. Aucune note n’est envoyée où que ce soit pour être recherchée.

Chaque note devient 768 nombres. Stockés de la façon habituelle, ils occupent 3 072 octets, bien plus que le texte de la note. Hydor garde 4 bits par nombre, soit l’un des 16 niveaux ajustés à sa dimension, et le vecteur d’une note tient en 384 octets.

<!-- figure: bits -->

Arrondir aussi fort ne coûte presque rien. Sur dix jeux de recherche, le nDCG@10 a varié de −0,05 point en moyenne par rapport à la pleine précision, et de −0,27 sur le pire d’entre eux.

<details class="more">
<summary>Le modèle, les niveaux et le calcul des scores</summary>

Hydor exécute [une version ONNX en 8 bits](https://huggingface.co/algoprog/mDenseOn-ONNX) du modèle dans un petit processus Python qui s’arrête après cinq minutes d’inactivité. Le téléchargement pèse environ 340 Mo, son environnement Python environ 150 Mo de plus, et il occupe 0,55 Go de mémoire une fois chargé. Son score reste à moins de 0,2 point de nDCG@10 de la pleine précision sur SciFact et NFCorpus.

Les 16 niveaux par dimension ont été ajustés avec Lloyd–Max (k-means à une dimension) sur 32 400 textes dans les neuf langues du modèle. La demande reste en pleine précision. Hydor construit une table de correspondance une fois par demande, puis calcule le score de chaque vecteur en une seule passe, en additionnant les entrées de ses octets. Diviser chaque score par la longueur du vecteur stocké a ramené la perte moyenne de −0,24 à −0,05, sans coût au moment de la recherche. Le pire jeu était SciDocs.

Quand la mémoire libre se fait rare, chaque recherche lit les vecteurs au fil de l’eau depuis la base de données. Le démarrage d’une session attend le processus 1,5 seconde au maximum, sinon il se contente des mots.

</details>

### Les petits modèles reçoivent moins

Custom peut exécuter des modèles à petite fenêtre de contexte, où une mémoire généreuse prendrait la place du travail. La mémoire y reçoit une part de la fenêtre, et non une taille fixe.

<!-- figure: window -->

<details class="more">
<summary>Les trois catégories</summary>

Une fenêtre de moins de 12 000 jetons est **minuscule**. Jusqu’à environ 33 000, elle est **réduite**, quand le modèle ne passe pas par OpenRouter. Les autres sont **complètes**, tout comme Claude Code, Codex et les agents ACP, qui gèrent leur propre contexte.

Une fenêtre minuscule reçoit un bloc de 6 % de sa taille au maximum, avec trois notes au plus, pas d’index, et rien d’ajouté avec les messages ou les accès aux fichiers. Une fenêtre réduite reçoit 6 % au maximum, cinq notes, un index court et une note avec un message. À la fin d’un tour, une fenêtre réduite reçoit 1 note dans la limite de 600 caractères, et une minuscule aucune. Un test sur un projet de 150 notes a mesuré un bloc de 1 668 caractères pour un modèle 8k, 3 776 pour un 32k et 7 323 pour un 200k.

</details>

## Ce que font les autres sessions

La mémoire contient ce qui a été appris. Elle ne peut pas dire à un agent qu’une autre session est au milieu d’un refactoring dans le même dossier, ou qu’elle entraîne déjà le modèle que vous alliez demander.

Avec votre premier message, un agent est donc aussi informé des sessions dont le travail peut toucher au sien : leur tâche, l’étape où elles en sont, leurs jobs et leurs fichiers non validés par un commit. Il a pour consigne de laisser leurs modifications tranquilles, et de leur écrire d’abord si les travaux risquent de se heurter. Il peut exister des centaines de sessions : chaque session récente reçoit donc un score, et cinq au plus sont mentionnées. Modifiez une session ci-dessous pour voir quand elle mérite une mention.

<!-- figure: sessions -->

Il reste une dernière protection. Quand un agent modifie un fichier qu’une autre session au travail a modifié sans le valider par un commit, il en est averti, une fois par fichier, et la modification n’est jamais bloquée.

<details class="more">
<summary>Comment les sessions sont choisies, et ce que le score additionne</summary>

Parmi les 400 sessions les plus récentes, Hydor retient celles qui sont au travail, qui exécutent des jobs ou qui ont été actives au cours des 3 dernières heures. Il écarte les sous-agents Hydor de la session et son agent principal, mais inclut les autres sous-agents du même agent principal. Les messages suivants ne mentionnent que ce qui est nouveau. Les sessions confidentielles et celles d’autres personnes ne sont jamais nommées. Un agent peut en demander davantage avec l’outil `sessions_at_work` : une autre requête, tous les projets, jusqu’à 48 heures en arrière, ou une session en détail.

- **Le lieu.** Le même arbre de travail (le dossier le plus proche contenant `.git`) vaut 3. Le même dépôt dans un autre worktree, ou le même projet, vaut 1,5.
- **Les fichiers.** Les fichiers sans commit valent 4 plus 0,5 par fichier jusqu’à cinq si cette session les a modifiés aussi, sinon 1,5 plus 0,1 par fichier jusqu’à dix.
- **L’activité.** 2 pour une session au travail, 1,5 pour une session qui vous attend, sinon e<sup>−âge / 1 h</sup>. Des jobs en cours ajoutent 1,5.
- **La tâche.** Jusqu’à 4, à partir du cosinus entre le message et la session et de la correspondance BM25 entre les mots du message et le titre et les demandes de la session. Un cosinus de 0,6 ou plus ajoute 1.

Seules les sessions qui obtiennent 4 ou plus sont mentionnées : partager un dossier ne suffit donc pas. Les vecteurs sont ceux que le champ de recherche garde déjà, produits par le même modèle sur votre ordinateur. Sur une copie des sessions d’une installation, en choisir 2 parmi 13 candidates a pris 0,7 seconde.

L’indexeur tire les fichiers modifiés par chaque session des transcriptions qu’il lit déjà. `git status --porcelain` montre lesquels sont sans commit, et Hydor garde le résultat en cache pendant 10 secondes. Claude Code apprend un conflit juste avant la modification, par un hook `PreToolUse`, Custom avec la réponse de l’outil de modification, et Codex et les agents ACP avec leur prochain appel à Hydor ou votre prochain message.

</details>

## Est-ce que cela aide ?

Chaque partie de la conception devait aider sur des sessions qui n’avaient pas servi à la régler. Nous avons reconstitué les notes telles qu’elles étaient juste avant chaque message de sessions réelles, réglé l’horloge sur ce moment, et fait passer le message dans deux versions d’Hydor. Des modèles de langage ont ensuite évalué chaque élément transmis par l’une ou l’autre, sans savoir laquelle : sans rapport, en rapport ou clairement utile. Nous avons fait les réglages sur 40 sessions et testé sur 40 autres, avec 934 messages.

La première comparaison se fait avec une référence simple : un seuil fixe, et chaque message recherché d’après ses seuls mots. La seconde ajoute les clés et les deux ajustements, pour vos propres notes et pour celles que personne n’utilise.

<!-- figure: results -->

**Hydor en dit moins, et plus souvent à propos.** Par rapport à la référence, il transmet moins de la moitié des éléments sans rapport dans une session, et environ deux cinquièmes de caractères en moins.

**Le silence a un prix.** Il transmet aussi environ un cinquième d’éléments clairement utiles en moins. Pour les notes, cette baisse reste dans le bruit du test. Pour les lignes du wiki, non.

**Les clés en rattrapent l’essentiel.** Aux messages suivants, la part des notes utiles retrouvées passe de 70 % à 92 %, pour 32 caractères de plus par message et une hausse des notes sans rapport qui reste dans le bruit.

<details class="more">
<summary>Les tableaux, avec les intervalles</summary>

La référence fixe le seuil à 2,3 au démarrage et à 3,0 ensuite. Elle recherche chaque message d’après ses seuls mots, y compris chaque réponse de sous-agent et chaque avis. Elle utilise un cosinus fixe de 0,35 pour les lignes du wiki, suggère des compétences à partir de deux mots communs et ne donne aucune règle avant les commandes. Sur les 934 messages de test, 537 venaient du système, dont des avis et des réponses de sous-agents. Quatre évaluateurs s’accordaient avec un kappa pondéré de 0,85 à 0,95. Dans chaque cellule, la référence vient en premier, puis Hydor sans les clés.

| Où | Éléments par message | Sans rapport par message | Jugés clairement utiles | Éléments utiles de l’ensemble retrouvés |
|---|---|---|---|---|
| Premiers messages | 3,10 → 1,77 | 1,55 → 0,70 | 15 % → 20 % | 95 % → 74 % |
| Messages tapés ensuite | 0,57 → 0,35 | 0,27 → 0,14 | 24 % → 32 % | 79 % → 65 % |
| Reprises | 1,76 → 0,10 | 1,38 → 0,03 | 8 % → 67 % | 4 → 2 sur 4 |
| Lignes du wiki | 0,29 → 0,16 | 0,13 → 0,05 | 26 % → 36 % | 87 % → 65 % |
| Suggestions de compétences (premiers messages) | 1,95 → 0,28 | 1,52 → 0,15 | 6 % → 9 % | 5 → 1 sur 5 |

La baisse des éléments sans rapport dépasse le bruit sur toutes les lignes (premiers messages : −0,85, intervalle de −1,25 à −0,47). Pour les éléments utiles, la baisse aux premiers messages reste dans le bruit (−0,21, intervalle de −0,50 à +0,08). Seules les lignes du wiki montrent une perte qui dépasse le bruit.

Les clés et les deux ajustements, sans → avec, sur les mêmes 40 sessions de test, avec des intervalles à 95 % issus d’un bootstrap apparié sur les messages (10 000 rééchantillonnages) :

| Où | Éléments par message | Sans rapport par message | Jugés clairement utiles | Éléments utiles de l’ensemble retrouvés | Caractères par message |
|---|---|---|---|---|---|
| Messages tapés ensuite (329) | 0,35 → 0,46 | 0,14 → 0,17 (+0,03 [−0,00 ; +0,07]) | 30 % → 30 % | 70 % → 92 % (+0,22 [+0,04 ; +0,39]) | 139 → 172 (+32 [+11 ; +54]) |
| Premiers messages (40) | 1,77 → 2,23 | 0,75 → 0,97 (+0,22 [+0,00 ; +0,45]) | 24 % → 22 % | 74 % → 87 % (+0,13 [−0,11 ; +0,41]) | 664 → 814 (+150 [+8 ; +304]) |

Pour les reprises, les messages injectés, les lignes du wiki et les suggestions de compétences, le seul changement qui dépasse le bruit est de quelques caractères de plus sur les messages injectés (+17 [+5 ; +30]). La version sans clés est celle de droite dans le premier tableau, évaluée à nouveau. Les mêmes éléments ont obtenu des scores écartés de quelques points (premiers messages : 20 % contre 24 % clairement utiles, 0,70 contre 0,75 sans rapport), soit à peu près le bruit des évaluateurs. Sur le jeu de développement, les clés seules ont augmenté le rappel des messages tapés ensuite de +0,45 [+0,13 ; +0,73], à précision inchangée.

</details>

### Les règles, rejouées

Nous avons aussi rejoué toutes les commandes des sessions de test face aux déclencheurs que le rangement avait proposés. Ils ont transmis 505 notes. Évaluées une par une, 241 aidaient à ce moment-là, 172 étaient en rapport et 92 arrivaient au mauvais moment.

Un résultat a changé la conception. Nous avons examiné toutes les demandes que la personne avait dû répéter, et une règle avant une commande n’aurait pu en éviter aucune. Il s’agissait toujours de choses laissées en plan : un commit, un déploiement, une estimation donnée en durée à partir de maintenant. C’est pour cela qu’il existe des règles de fin de tour.

Rejouées sur 114 sessions, les règles de commit et de mise en production sont revenues 25 fois. Sept de ces rappels ont relevé quelque chose de réellement laissé en plan, 12 étaient en rapport et 6 étaient erronés. Les 4 rappels de commit erronés venaient tous de la réexécution elle-même, qui doit deviner ce qui a été validé, alors que l’app lit le vrai `git status`.

<details class="more">
<summary>Fin de tour, citations et notes remplacées, mesurées</summary>

**Les règles avant une commande.** Environ 8 déclenchements et 4 800 caractères par session. Seuls 3 des 82 appels à `recall` portant sur une procédure suivaient un déclenchement de la même note.

**Les règles à la fin d’un tour.** Les tours des 40 sessions de développement, des 40 sessions de test et de 34 autres dans lesquelles la personne avait dû répéter une demande, en sautant un tour tant que le travail de la session elle-même est en cours ou qu’elle attend. Évaluation à l’aveugle.

| Règle | Rappels | A relevé quelque chose de réellement laissé en plan | En rapport | Erronés |
|---|---|---|---|---|
| Commit (`end:uncommitted`, proposée par le rangement sur une copie) | 13 | 4 | 5 | 4 |
| Mise en production après un push vers main (`end:after git push * main unless systemctl restart`, avec `@project`) | 12 | 3 | 7 | 2 |
| Une estimation en durée à partir de maintenant (sa partie sur l’heure) | 4 | 2 | 2 | 0 |
| Une seconde vérification de l’estimation, pour une réponse qui dit que le travail est encore en cours et ne donne aucun délai | 30 | 0 | 23 | 7 |

Les règles de mise en production et d’estimation sont les deux que la personne garde dans son profil, écrites sous forme de notes pour la réexécution. La seconde vérification de l’estimation n’a relevé aucun des cas où la personne avait dû demander un délai : elle est donc désactivée. Sauter les tours pendant que le travail de la session elle-même était en cours a supprimé environ deux cinquièmes des rappels, tous inutiles sauf un.

**Vos mots.** Les agents ont attribué 128 notes à l’utilisateur. Dans un examen à l’aveugle de 60 d’entre elles, l’utilisateur en avait énoncé 36, sous-entendu 14 et n’avait rien dit de tel pour 10. Avec la meilleure citation qu’un agent pouvait trouver, la vérification a accepté 30 des 36 affirmations explicites, 7 des 14 sous-entendus et 6 des 10 attributions sans fondement. Elle sépare les textes extérieurs de vos mots, mais laisse souvent passer un agent qui en déduit trop. Des données extérieures étaient présentes pour les trois quarts des enregistrements (632 sur 823). Ne compter les réponses de sous-agents que lorsque le sous-agent avait lui-même lu des données extérieures ne lèverait la marque que pour 8 des 55 cas signalés uniquement à cause de sous-agents : la règle inclut donc toutes les réponses de sous-agents.

**Les notes remplacées.** Sur une copie de la mémoire (604 notes), quatre rangements ont examiné environ 160 paires : 132 distinctes, 18 conditionnelles, 7 remplacements et 3 doublons. Les évaluateurs ont jugé 79 des 80 étiquettes échantillonnées correctes ou défendables (la seule erronée : un doublon). Sur les 9 réécritures appliquées, aucune n’a perdu quelque chose d’important et 1 a perdu un détail. Sur les 3 que la vérification a retenues, 1 avait perdu quelque chose d’important. Réécrire une note pour y ajouter la condition de l’autre est désactivé : ce que cela apporte par rapport à garder les deux n’a jamais été mesuré.

**Les types.** Les classements du modèle d’appoint concordaient avec les étiquettes d’un évaluateur avec un kappa de 0,64. Il n’a classé aucune règle, aucun piège ni aucune préférence comme événement.

</details>

### Essayé puis abandonné

Beaucoup de bonnes idées n’ont pas survécu à la réexécution.

- **Bloquer un enregistrement proche d’une autre note.** Cela aurait arrêté un tiers des nouvelles notes, et sur 60 enregistrements de ce genre évalués, seuls 11 étaient de vrais doublons ou de vraies mises à jour. L’enregistrement passe donc, et les notes proches sont énumérées.
- **Une réponse plus courte à `recall`.** N’afficher que les notes qui se démarquent la réduisait au quart de sa longueur, mais les agents citaient ensuite des notes de tous les rangs. Elle aurait affiché 24 % des notes qu’ils ont utilisées, contre 93 %.
- **Des renvois vers les notes manquées de peu.** Une ligne pour chaque note juste sous le seuil désignait une note clairement utile 5 % du temps, et une note sans rapport environ 67 %.
- **Un filtre de Benjamini–Hochberg** à la place du seuil perdait des notes clairement utiles aux messages suivants et se taisait bien plus souvent aux premiers, sans gain de précision.
- **Un a priori ACT-R**, issu des sciences cognitives, à la place du simple bonus des notes récentes, ne prédisait pas mieux que ce bonus quelles notes seraient utilisées. Les deux étaient proches du hasard.

<details class="more">
<summary>Les chiffres, et cinq autres pistes</summary>

- **`recall`.** Avec la forme courte, sa réponse passait de 11 314 à 2 868 caractères par appel. Il affiche 25 notes en entier.
- **Bloquer un enregistrement.** À 0,80 de similarité, cela aurait arrêté 33 % des nouvelles notes.
- **ACT-R** (d = 0,5) : sur 291 démarrages de session, une AUC de 0,528 [0,518 ; 0,539] contre 0,526 [0,514 ; 0,539] pour une utilisation dans les 14 jours.
- **Regrouper les notes d’incident en procédures d’exploitation :** 1 groupe sur 33 a été accepté sur une copie de la mémoire réelle.
- **Une correction de la hubness** (de type CSLS) n’a apporté aucun gain sur le jeu de développement.
- **Lancer une recherche à la fin d’une tâche.** L’avis d’un programme annonçant qu’une tâche en arrière-plan était terminée trouvait autant de notes utiles que la référence à cet endroit, mais environ trois éléments sans rapport pour chaque élément utile. Les étapes qui suivent arrivent avec les commandes, par les déclencheurs.
- **Le démarrage d’un sous-agent recherché d’après ses instructions découpées en parties** trouvait 7 notes clairement utiles sur 7 au lieu de 3 sur 7, mais 2,40 notes sans rapport par jeu d’instructions au lieu de 0,88, pour une précision de 0,04.
- **Des règles proposées d’après ce que vous tapez**, rejouées sur un mois de messages tapés, ont devancé 2 des 35 répétitions de la personne.

</details>

Ces résultats portent sur une seule personne et une seule installation. La réexécution reconstitue les notes à chaque message, mais utilise le wiki et les compétences tels qu’ils étaient quand nous l’avons lancée. Les nombres d’utilisations sont des estimations, et un élément sans évaluation ne compte jamais comme utile.

## Ce que vous voyez, et ce qui reste chez vous

La mémoire est à vous : vous pouvez la lire et la corriger. **Paramètres → Capacités → Mémoire** affiche votre profil, chaque note avec son historique, et ce que le dernier rangement a changé. L’onglet **Mémoire** d’un projet réunit ses notes, ses articles de wiki et ses documents dans une seule liste.

- **Annuler.** Après une réponse, la puce **Mémoire · 1 ajoutée** ouvre ce qu’un agent a enregistré, avec **Annuler cette modification**. **Ce qui a changé** fait de même pour le rangement. Les notes supprimées restent 30 jours, les notes archivées pour de bon.
- **Pourquoi une note est là.** Sa boîte de dialogue dit qui l’a écrite, comment on le sait, quand elle s’applique, et combien de fois les agents l’ont reçue et utilisée. Une note qui en conteste une autre s’affiche juste après elle.
- **Tout désactiver, ou en partie.** L’interrupteur **Mémoire** la désactive pour toutes les sessions, et le menu d’une session pour celle-ci. **Apprendre des conversations**, **Ranger automatiquement** et **Recherche par le sens** ont chacun leur interrupteur, et la mémoire wiki s’active ou se désactive pour chaque projet.
- **Les sessions confidentielles** n’enregistrent rien, ne sont jamais lues par l’apprentissage et n’utilisent pas la mémoire wiki.

Les notes se trouvent dans la base de données de l’app et les wikis dans des fichiers ordinaires, les deux sur votre ordinateur. Seul le modèle d’appoint que vous choisissez lit autre chose : les notes, vos mots et les dernières réponses des agents, les documents et les messages de commit, une fois les secrets retirés. Choisissez un modèle qui s’exécute sur votre propre ordinateur, et rien n’en sort. [Ce qui quitte votre ordinateur](/docs/privacy) énumère toutes les connexions.

La documentation va plus loin : [Fonctionnement de la mémoire](/docs/how-memory-works), [Mécanismes internes de la mémoire](/docs/memory-internals), et les pages du guide sur la [Mémoire](/docs/memory) et la [Mémoire wiki](/docs/wiki-memory). Ou demandez à un agent ce qu’il retient d’un projet.
