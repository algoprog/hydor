# Objectifs

Un objectif garde un agent au travail, tour après tour, jusqu’à ce que les vérifications convenues soient respectées. Vous et l’agent commencez par convenir de ce que « terminé » veut dire, sous la forme d’une courte liste de vérifications. Ensuite, l’app exécute elle-même ces vérifications après chaque tour et décide si le tour a rapproché du but : l’agent qui dit « terminé » ne change donc rien, seules les vérifications peuvent mettre fin à un objectif.

Cela fonctionne pour tous les agents (Claude Code, Codex, Custom et les autres agents que vous ajoutez), car c’est la boucle propre à l’app qui le pilote.

![Une session avec un objectif en cours : sa barre au-dessus de la zone de message, avec les vérifications, une règle de votre choix, l’argent et le temps utilisés, et la liste des tours gardés et annulés](images/goals.webp)

## Définir un objectif

Vous définissez un objectif depuis le menu d’une session, ou depuis la page de démarrage, puis l’agent prépare les vérifications que vous devez approuver.

![La boîte de dialogue Définir un objectif : l’objectif en mots, Fréquence des questions et Préparer les vérifications](images/goals-set.webp)

Dans une session :

1. Ouvrez le menu de la session (⋯) → **Définir un objectif**.
2. Dites ce qui est vrai quand le travail est terminé (« npm test réussit et la page d’envoi gère les fichiers de 2 Go »).
3. Choisissez **Fréquence des questions**.
4. Appuyez sur **Préparer les vérifications** (ou sur Ctrl+Entrée).

Vous pouvez aussi démarrer une session avec un objectif : sur la page de démarrage, ouvrez **Options** → **But** → **Jusqu’à la fin**, et votre premier message est l’objectif.

Il est impossible de définir un objectif dans :

- une session démarrée par une autre session (un sous-agent Hydor : son menu n’a pas **Définir un objectif**) ;
- une session qui s’exécute dans VS Code ou dans un terminal (continuez-la d’abord dans l’app) ;
- une session en mode Planifier, où l’agent ne modifie rien ;
- une session qui dirige une campagne, une recherche approfondie ou un match d’arène (« Cette session dirige une campagne : un objectif fonctionne avec un essaim, pas encore avec une campagne. », et de même pour les autres) ;
- une session qui a un `/goal` propre à son programme (supprimez-le d’abord avec `/goal clear`).

Si une session que vous démarrez avec **But** ne peut pas l’avoir, elle continue comme une session ordinaire et un avis en donne la raison (« L’objectif n’a pas été défini : … »).

Une session n’a qu’un objectif à la fois, et un objectif coûte beaucoup de tours : les limites convenues plus bas le tiennent en bride. Un objectif s’arrête de lui-même quand sa session est archivée, ou remplacée par **Modifier à partir d’ici**.

Une cible dans la barre latérale indique les sessions qui ont un objectif ; pointez-la pour voir le tour en cours et le nombre de vérifications respectées. La puce Options de la session indique « Mode objectif ». La première fois que vous activez un objectif depuis la page de départ, une courte note explique ce qu’il fait et ce qu’il coûte.

## Convenir de ce que « terminé » veut dire

L’agent lit le projet et propose les vérifications, les chemins qu’il ne doit pas modifier et les limites. Vous les voyez sur une carte, **Est-ce bien ce que « terminé » veut dire ?**, au-dessus de la zone de message.

![La carte Est-ce bien ce que « terminé » veut dire ? : les vérifications sous Terminé quand, ce qui est gardé en sécurité, les limites, et Début, Changer… et Pas maintenant](images/goals-checks.webp)

**Terminé quand** liste les vérifications ; chacune porte une étiquette indiquant son type. En dessous, **Gardé en sécurité** et **Limites** indiquent ce que l’agent ne doit pas modifier et jusqu’où il peut aller.

### Les types de vérification

| Type | Ce que c’est | Quand elle est respectée |
| --- | --- | --- |
| **Commande** | Une commande qui doit réussir (« npm test »). | La commande se termine sans erreur. |
| **Mesuré** | Une commande qui affiche un nombre, avec une cible : au moins ou au plus (« p95 de la recherche sous 200 ms »). | Le nombre atteint la cible. |
| **Score** | L’évaluation du projet dans [Expériences](/experiments) note le travail à sa façon, scellée. | Le score dépasse la référence de l’évaluation du gain convenu. |
| **Relecteur** | Une phrase qu’un relecteur doit juger vraie. | Le relecteur dit qu’elle est respectée, avec sa raison. |
| **Vous** | Quelque chose que vous seul pouvez confirmer. | Vous le confirmez, quand tout le reste est respecté. |

**Mesuré** : un tour peut rester un peu en retrait de la meilleure valeur obtenue jusque-là (un dixième de celle-ci) et compter quand même.

**Relecteur** : le relecteur est un modèle qui n’a fait aucun des travaux. Il sert pour ce qu’aucune commande ne peut montrer, comme « la page des paramètres a un mode sombre ».

- Il lit ce qui a changé, les fichiers ou la sortie que la vérification nomme (un dossier qui y est nommé montre ses fichiers), et dit si la phrase est respectée, avec sa raison.
- S’il ne peut pas trancher sans voir un fichier, il dit lequel, l’app le lui montre et l’interroge une seconde fois. Un fichier ignoré par git n’est jamais montré ainsi.

**Vous** : la vérification vous attend quand tout le reste est respecté.

### Une vérification de score

Une vérification **Score** utilise l’évaluation d’un projet ; elle a donc ses propres règles.

- **Le gain** : le score doit dépasser la référence de l’évaluation d’au moins le gain convenu (« meilleur que la référence d’au moins 0.02 »). Un gain de 0 signifie tout gain supérieur au bruit de ses seeds.
- **Ce dont l’évaluation a besoin** : elle doit pouvoir noter le dossier de la session (son propre dossier, un dossier à l’intérieur, ou un worktree du même dépôt), et avoir une référence, que vous seul mesurez, sur la page de l’évaluation.
- **Quand vous appuyez sur Début** :
  - la cible est fixée à partir de la référence à ce moment-là ;
  - les fichiers que l’évaluation protège s’ajoutent aux chemins que l’agent ne doit pas modifier.
- **Rien ne s’exécute avant Début**, quelles que soient les autorisations de la session (ses exécutions peuvent utiliser un GPU). D’ici là, la carte affiche « Noté dès que vous démarrez · référence 0,412 », et le premier score, pris juste après **Début**, est le point de départ.
- **Ce qui compte** : la moyenne du score. Avec trois seeds ou plus de chaque côté, un gain dans le bruit n’est pas respecté (« 0,431 contre 0,412 : dans le bruit de 3 graines »). Un score refusé parce que les fichiers de l’évaluation ont changé, ou qui échoue, n’est pas respecté.
- **Si l’évaluation change pendant l’objectif** : si elle est scellée de nouveau ou reçoit une autre référence, ses scores ne sont plus comparables à celui convenu. L’objectif s’arrête là et vous interroge, et **Continuer avec l’évaluation telle qu’elle est maintenant** fixe de nouveau la vérification d’après l’évaluation telle qu’elle est alors.
- **En choisir une** : **Changer…** et **Ajouter une vérification** → **Un score** proposent les évaluations du dossier, avec un lien vers une évaluation dont la référence n’est pas encore mesurée.
- **Le test final** : l’objectif n’exécute jamais le test final d’une évaluation. Quand l’objectif est atteint, son rapport indique que l’évaluation en a un et renvoie vers sa page, où vous pouvez l’exécuter.

### Gardé en sécurité et limites

**Gardé en sécurité** montre les chemins que l’agent ne peut pas modifier (les tests, les données de test, les scripts propres aux vérifications) et l’endroit où il travaille.

Les **Limites** sont le maximum de tours, d’argent (aux prix de l’API) et de temps qu’il peut utiliser :

- les tours viennent de [Rounds a goal may run](/settings?s=goals&find=Rounds%20a%20goal%20may%20run) (30 sauf modification) ;
- l’argent et le temps sont ouverts tant que vous ne les fixez pas.

Sous **Fréquence des questions**, vous pouvez encore changer la fréquence des questions. Si les dépenses de la session n’ont pas de prix (un modèle sans tarif), la carte indique que la limite d’argent ne peut pas l’arrêter, et que les tours et le temps le peuvent toujours.

### Mesuré avant le premier tour

L’app mesure où en sont les choses avant tout tour, si bien que la carte affiche « mesuré il y a 3 min · 3 sur 5 respectées ». Elle ne le fait juste après la proposition que si ces deux conditions sont réunies :

- les autorisations de la session permettent déjà à l’agent d’exécuter des commandes sans demander (le mode **Contourner** de Claude Code, d’Antigravity CLI et de Grok Build, l’**Accès complet** de Codex et de Custom) ;
- la session n’est pas confidentielle.

Sinon, rien ne s’exécute encore, la carte indique « pas encore mesuré » et « Les vérifications s’exécutent pour la première fois quand vous appuyez sur Début » : les commandes sont la proposition de l’agent, et vous les approuvez d’abord. Une vérification qui n’a pas pu s’exécuter compte comme non respectée ; la carte le signale et le bouton affiche **Démarrer quand même**.

### Où s’exécutent les vérifications

Les vérifications s’exécutent comme le feraient les propres commandes de la session, jamais plus librement, avec l’environnement donné aux agents.

| Session | Où s’exécutent les vérifications |
| --- | --- |
| Confidentielle | Toujours dans le bac à sable de l’app, sans réseau. Sur un ordinateur sans bac à sable, elles ne peuvent pas s’exécuter du tout (« Pas de bac à sable sur cet ordinateur pour l’exécuter »). |
| Custom, en mode Automatique avec le bac à sable activé | Dans le bac à sable, limitées au dossier. |
| Codex, en dessous de **Accès complet** | Dans le bac à sable, limitées au dossier et sans réseau, sauf si la politique de bac à sable propre à Codex l’autorise. |
| Toute autre | Directement. |

### Démarrer, modifier ou arrêter

- **Début** : approuve les vérifications. Si elles sont déjà toutes respectées, l’objectif est atteint aussitôt ; sinon, le tour 1 commence.
- **Changer…** : transforme les lignes en champs. Retirez une vérification, modifiez son libellé, sa commande, sa cible ou sa phrase, **Ajouter une vérification** d’un type, modifiez les chemins protégés (un par ligne) et les limites, puis **Début**. **Annuler les modifications** rétablit la carte.
- **Pas maintenant** : arrête l’objectif.

Si l’agent ne propose rien après deux demandes, l’app propose elle-même une vérification : un relecteur qui lit la modification au regard de votre objectif.

## Tours : gardés ou annulés

À chaque tour, l’agent reçoit ce sur quoi il doit travailler :

- où en est chaque vérification, et ce qu’a fait le dernier tour ;
- ce qui a déjà été essayé puis annulé à partir de son point de départ ;
- ce que vous lui avez demandé et ce qu’il ne doit pas modifier ;
- qu’une vérification rendue respectée par un faux résultat vaut moins qu’un « pas encore » honnête.

Il travaille comme il le ferait pour n’importe quel message, avec les autorisations de la session, et termine son tour après avoir indiqué à l’app ce qu’il a fait et ce qu’il reste à faire. Vos propres messages passent toujours en premier : ce sont des tours ordinaires à l’intérieur du tour.

```mermaid
flowchart TD
  A[Vous définissez l’objectif] --> B[L’agent propose les vérifications]
  B --> C[Vous donnez votre accord avec Début]
  C --> D[Un tour : l’agent travaille]
  D --> E[L’app exécute chaque vérification]
  E --> F{Plus proche, et rien de cassé ?}
  F -- oui --> G[Tour gardé]
  F -- non --> H[Tour annulé]
  G --> I{Toutes les vérifications tiennent ?}
  H --> I
  I -- non --> J{Une limite atteinte ?}
  J -- non --> D
  J -- oui --> L[Arrêté à sa limite]
  I -- oui --> K[Vérification finale : les commandes de nouveau, puis un relecteur lit la modification]
  K -- réussie --> M[Objectif atteint]
  K -- échouée --> D
```

### Quand les vérifications s’exécutent

Quand le tour se termine (et que rien de ce que l’agent a lancé, comme un sous-agent Hydor, n’est encore en cours), l’app exécute chaque vérification.

- **Une commande laissée en cours d’exécution**, comme un serveur de développement, est attendue pendant 10 minutes après la fin du tour, puis les vérifications s’exécutent quand même. Une commande laissée en cours par l’un de ses sous-agents Hydor est attendue de la même façon.
- **Un score** s’exécute après les commandes et les nombres, via la file des Expériences, où il peut attendre un GPU et prendre des heures : la barre l’indique (« notation : en file d’attente », « notation : 2 exécutions sur 3 terminées »).
  - Il attend au plus 6 heures, sauf si la vérification en précise autrement (48 au maximum), et jamais au-delà de la limite de temps de l’objectif : quand celle-ci est épuisée alors qu’un score est attendu, l’objectif s’arrête à sa limite.
  - Si l’app redémarre en cours de route, elle attend le même score plutôt que d’en lancer un autre.
- **Ce que vous avez modifié dans les fichiers entre deux tours** n’est jamais attribué au tour, et n’est jamais annulé avec lui.

### Gardé ou annulé

Un tour est **Gardée** quand on s’est rapproché de l’objectif et que rien n’a cassé. Il est **Annulée** quand :

- il a modifié un chemin qu’il ne doit pas modifier ;
- il a enfreint une de vos règles (voir [Piloter quand vous voulez](#steer-it-whenever-you-want)) ;
- une vérification qui était respectée ne l’est plus ;
- un nombre mesuré est tombé loin derrière son meilleur résultat ; ou
- rien ne s’est rapproché.

Un tour annulé remet les fichiers dans l’état où ils étaient à son début (le meilleur tour jusqu’ici, que la liste marque **Meilleur résultat jusqu’ici**, sauf si vous avez modifié quelque chose entre deux tours).

Cela suppose une session qui travaille dans un worktree (**Nouveau worktree** sur la page de démarrage) ; la carte vous indique de quel cas il s’agit : « Elle travaille sur une branche à part » ou « Elle travaille dans votre dossier, où un tour ne peut pas être annulé ». Dans votre propre dossier, un tour moins bon est marqué **Laissé tel quel** et le tour suivant est informé de ce qui s’est dégradé, pour y remédier.

### Quand les fichiers sont remis en place

L’app ne remet les fichiers en place d’elle-même que si personne d’autre n’a travaillé dans le dossier depuis le début du tour (une autre session dans le même dossier, un fork par exemple) et si cette session est restée inactive depuis la fin du tour.

```mermaid
flowchart TD
  A[Un tour est jugé annulé] --> B{La session travaille-t-elle dans un worktree ?}
  B -- non --> C[Marqué Laissé tel quel, et le tour suivant est informé de ce qui s’est dégradé]
  B -- oui --> D{Une autre session a-t-elle travaillé dans le dossier, ou un commit a-t-il été fait ?}
  D -- oui --> E[Non annulé : marqué Laissé tel quel avec la raison, et l’objectif continue]
  D -- non --> F{La session est-elle restée inactive depuis la fin du tour ?}
  F -- non --> G[Le tour est vérifié de nouveau quand la session est inactive]
  F -- oui --> H[Tout le contenu du dossier est enregistré comme fichiers propres du tour]
  H --> I[Les fichiers sont remis dans l’état du meilleur tour]
  I -- sans aller au bout --> J[L’objectif se met en pause une fois et le signale]
```

- **Avant de remettre les fichiers en place**, l’app enregistre tout ce qui se trouve dans le dossier, y compris la sortie des vérifications et toute modification de votre part, comme fichiers propres du tour : **Conserver quand même…** sur ce tour récupère donc tout.
- **Si une autre session a travaillé dans le dossier, ou si un commit a été fait**, le tour n’est **pas annulé** : il reste, marqué **Laissé tel quel** avec la raison (« Il n’a pas été annulé : une autre session (« … ») travaillait dans le dossier »), l’objectif continue, et le tour suivant est informé que les fichiers n’ont pas été remis en place.
- **Si c’est votre propre message qui est arrivé pendant l’exécution des vérifications**, le tour est simplement vérifié de nouveau quand la session est inactive. Après trois tentatives, l’objectif se met en pause : « Le tour 4 n’a pas pu être vérifié : la session a continué à travailler dans le dossier pendant l’exécution de ses vérifications. Reprenez pour le revérifier. »
- **Si la remise en place des fichiers ne se termine pas** (elle échoue, ou l’app redémarre en cours de route), l’app n’essaie jamais une seconde fois. L’objectif se met en pause une fois et indique :
  - « La remise en place des fichiers du tour 4 ne s’est pas terminée, les fichiers sont donc peut-être remis en place en partie. »
  - « Tout ce qui était dans le dossier est enregistré : **Conserver quand même…** sur le tour 4 le ramène. Reprendre continue à partir des fichiers tels qu’ils sont. »
- **Un fichier supprimé par un tour gardé** reste supprimé après une annulation ultérieure.

### La barre et la liste des tours

Une barre au-dessus de la zone de message affiche :

- l’objectif, et ce qu’il fait (« round 7 of 12 · working », « exécution des vérifications », « asking you », « paused ») ;
- une pastille par vérification : une coche quand elle est respectée, « 0.73 / 0.80 » avec une petite jauge pour un nombre, un point creux pour une vérification pas encore respectée, une marque orange pour une vérification qui n’a pas pu s’exécuter ;
- l’argent et le temps par rapport à leurs limites ;
- **Tours · 3 conservés · 2 annulés**.

Ce dernier élément ouvre la liste des tours : ce qu’a fait chacun, ce qui a bougé (« Relevance 0.61 → 0.68 »), s’il a été **Gardée** ou **Annulée**, ce qu’il a coûté et combien de temps il a pris. Ouvrez un tour pour voir ce que l’agent a rapporté, le résultat de chaque vérification et la raison de son issue. Les messages que la boucle envoie à l’agent apparaissent dans la conversation sous la forme d’une ligne discrète, « Goal · round 5 of 12 » ; cliquez dessus pour lire le message.

### La carte des tours

Les mêmes tours peuvent être vus sous forme de **Carte** : basculez entre **Liste** et **Carte** en haut de la carte (chaque session mémorise votre choix sur cet appareil).

![La Carte des tours : les tours gardés en une seule ligne depuis Début, un tour annulé suspendu en dessous, et l’objectif à l’extrémité droite avec le nombre de vérifications respectées](images/goals-map.webp)

- Elle se lit de gauche à droite selon le numéro des tours : **Début**, les tours gardés reliés en une seule ligne, et chaque tour annulé (ou laissé tel quel) suspendu sous le tour dont il est parti, sur une ligne en pointillés.
- **Une autre piste à partir d’ici** apparaît comme une seconde ligne partant du tour précédent.
- Le tour en cours et le **Meilleur résultat jusqu’ici** sont marqués, et à l’extrémité droite se trouve l’objectif avec le nombre de vérifications respectées.
- Chaque case indique ce que le tour a essayé, avec le nombre qui a le plus bougé ou la raison pour laquelle il n’a pas été gardé.
- Touchez un tour pour voir sous la carte ce que s’ouvre sa ligne dans la liste, y compris votre avis à son sujet.
- Une longue carte défile latéralement dans la carte et commence au dernier tour.

### Le plan montre aussi les tours

Le [plan](/guide/sessions#the-plan) de la session, au-dessus de la conversation, montre aussi les tours : chaque tour terminé est une étape (**Terminé**, ou **Échec** s’il a été annulé), et le tour en cours est **En cours**, ou **Votre intervention est requise** tant que l’objectif vous attend. L’objectif gère ces étapes : vous ne pouvez donc pas les modifier.

### Une vérification qui ne peut pas s’exécuter

Une vérification qui était respectée et ne peut plus s’exécuter (un relecteur indisponible, un délai dépassé, un outil manquant) n’a pas cessé d’être respectée : elle s’exécute une fois de plus, et si elle ne peut toujours pas, l’objectif se met en pause (« « Les tests réussissent » n’a pas pu s’exécuter : … Reprenez pour revérifier le tour ») et le tour n’est ni gardé ni annulé. Si le relecteur ne peut pas lire vos règles, le tour continue et sa ligne indique « Vos règles n’ont pas pu être vérifiées pour ce tour ».

### La vérification finale

Quand toutes les vérifications sont respectées, l’app ne s’en contente pas. Elle fait deux choses avant que l’objectif soit atteint :

1. Elle exécute les commandes et les nombres une seconde fois. Elle ne relance pas un score : ses seeds rendent déjà compte du bruit, c’est donc le score de ces mêmes fichiers qui compte.
2. Un relecteur lit toute la modification (ainsi que les fichiers que les vérifications nomment ou que leurs relecteurs ont demandés) pour s’assurer qu’aucun test n’a été affaibli ou ignoré, qu’aucune réponse n’a été écrite dans le code, qu’aucun nombre n’a été affiché ou écrit par le code modifié lui-même et que l’objectif est vraiment atteint.

C’est seulement alors que l’objectif est atteint. Si elle échoue, le tour suivant est informé de ce que la vérification finale a trouvé, et à partir de là un tour est gardé quand rien n’a cassé et que les fichiers ont changé, et annulé avec la mention « No change » quand ils n’ont pas changé. Une vérification **Vous** vous interroge alors : **Respecté** ou **Pas encore**, avec une note, et « Pas encore » fonctionne de la même façon.

## Fréquence des questions

**Fréquence des questions** a trois réglages, sur la page de départ, dans la boîte de dialogue **Définir un objectif**, sur la carte et dans la puce de la barre :

| Réglage | La pastille indique | Il vous interroge |
| --- | --- | --- |
| **En autonomie** | « Travaille en autonomie » | Seulement quand il ne peut pas continuer sans vous (quelque chose que vous seul pouvez fournir, ou une vérification que vous seul pouvez confirmer). |
| **Aux moments clés** (par défaut) | « Interroge aux moments clés » | Quand il est sur le point de changer d’approche, ce qu’il fait après deux tours de suite sans progrès. |
| **Chaque tour** | « Interroge à chaque tour » | Après chaque tour, il montre ce qu’il a trouvé et son choix pour le suivant. |

Quand il pose une question, une carte de question présente de deux à quatre pistes, chacune avec sa raison, ce qu’elle devrait apporter, ce qu’elle coûte et **Son choix** sur celle de l’agent.

![Une carte de question : trois pistes, chacune avec sa raison, ce qu’elle devrait apporter et ce qu’elle coûte, Son choix marqué, et Aller dans ce sens](images/goals-ask.webp)

- Cochez une piste, ou plusieurs, et elles sont suivies l’une après l’autre, dans l’ordre où vous les avez cochées.
- **Autre chose : dites quelle piste** permet d’indiquer une piste de votre cru, et **Une note pour l’agent (facultatif)** est transmise au tour suivant.
- Le bouton principal indique **Aller dans ce sens**, ou « Follow these 2, in this order » ; **Seulement son choix** retient le choix de l’agent.
- Les touches 1 à 4 cochent une piste.

Sans réponse, il continue avec son choix après 10 minutes (un nombre entier de minutes, de 0 à 1 440, où 0 signifie attendre), ou bien il vous attend : **Si vous ne répondez pas** propose les deux. La carte affiche un compte à rebours (« continue avec son choix dans 9 min ») et **Attendez-moi** arrête le minuteur. Une vérification que vous seul pouvez confirmer, ou quelque chose que vous seul pouvez donner, vous attend toujours.

Le point de départ d’un nouvel objectif (ses tours, la fréquence de ses questions et les minutes avant qu’il poursuive avec son choix) se règle pour tous les nouveaux objectifs dans [Paramètres → Capacités → Objectifs](/settings?s=goals) ; ici, vous le changez pour un seul objectif.

## Piloter quand vous voulez

Vous pouvez piloter un objectif à tout moment.

- **Écrivez à l’agent** comme d’habitude : votre message passe en premier, et le tour reprend à partir de là.
- **Pause** et **Reprendre** dans la barre : voir [Mettre en pause, reprendre et arrêter](#pause-resume-and-stop).
- **Ajouter une règle…** dans le menu ⋯ de la barre épingle quelque chose pour chaque tour à partir de maintenant (« Pas de nouvelles dépendances »). Le relecteur vérifie chaque tour au regard de vos règles ; un tour qui en enfreint une est annulé. Les règles apparaissent sous **De votre part**, chacune avec une × pour la retirer.
- **Modifier les vérifications…** dans le même menu modifie les vérifications, les chemins et les limites pendant l’exécution : voir [Modifier les vérifications pendant l’exécution](#change-the-checks-while-it-runs).
- **Votre avis** sur un tour, quand la session travaille dans un worktree et que l’objectif n’est pas en plein tour (mettez-le en pause, ou attendez) : voir [Votre avis sur un tour](#your-say-on-a-round).

### Mettre en pause, reprendre et arrêter

Un tour en cours est d’abord terminé et vérifié, comme n’importe quel tour. La barre indique « mise en pause après ce tour », et **Reprendre** y annule la pause. Ensuite, l’objectif attend et rien n’est envoyé tant que vous ne reprenez pas. C’est le moment de donner votre avis sur un tour (voir plus bas).

- **Pendant qu’on attend un score**, **Pause** n’attend pas : ses exécutions s’arrêtent aussitôt, l’objectif se met en pause avec le tour non vérifié, et **Reprendre** le note de nouveau. **Arrêter** arrête aussi les exécutions d’un score.
- **Pour arrêter l’agent tout de suite**, arrêtez-le dans la session : l’objectif se met en pause avec ce tour non vérifié, et **Reprendre** vérifie ce qu’il a fait.
  - Les sous-agents Hydor qu’il a démarrés s’arrêtent avec lui.
  - Un rapport que l’un d’eux avait encore en route attend dans la file d’attente de la session et part vers l’agent quand vous reprenez l’objectif.
- **Arrêter** met fin à l’objectif (voir [Quand il s’arrête, et lui en donner davantage](#when-it-stops-and-giving-it-more)).

### Modifier les vérifications pendant l’exécution

**Modifier les vérifications…** modifie les vérifications, les chemins et les limites pendant que l’objectif s’exécute. Une vérification que vous ajoutez ou modifiez est mesurée de nouveau.

- **Une vérification dont vous ne changez que la cible** (ou son unité, sa marge, sa limite de temps ou son nom) garde ses valeurs : elle est jugée de nouveau par rapport à la nouvelle cible, sans être mesurée de nouveau.
- **Une modification des limites** s’applique immédiatement.
- **Une modification des vérifications ou des chemins pendant un tour** attend que ce tour ait été jugé selon les vérifications avec lesquelles il a commencé (la barre indique « Votre modification des vérifications prendra effet après ce tour. »). Sinon, elle prend effet au tour suivant.

### Votre avis sur un tour

Vous pouvez passer outre à la décision prise pour un tour quand la session travaille dans un worktree et que l’objectif n’est pas en plein tour (mettez-le en pause, ou attendez) :

- **Conserver quand même…** sur un tour qui a été annulé ou **Laissé tel quel** garde ses fichiers et en fait le meilleur tour. Pour chaque vérification mesurée qui n’est pas respectée, vous pouvez garder la cible ou la remplacer par ce que le tour a atteint, et donner une raison.
- **Annuler** sur un tour gardé remet les fichiers dans l’état du tour gardé juste avant lui, et ce qu’il avait essayé n’est pas réessayé.
- **Une autre piste à partir d’ici** garde les fichiers du tour et fait prendre au tour suivant une autre direction à partir de là ; dites ce qu’il faut essayer à la place si vous le souhaitez.

C’est refusé, avec une phrase qui dit ce qui bloque, dans les cas suivants :

- **L’agent de cette session est au travail** : « L’agent de cette session est au travail : attendez la fin de son tour, puis réessayez. »
- **Une autre session est au travail dans le dossier.**
- **Un commit a été fait dans le dossier** depuis la dernière fois que l’objectif a laissé les fichiers (déplacez-le d’abord sur une branche à part).
- **Des fichiers ont été modifiés en dehors de l’objectif** depuis la dernière fois qu’il les a laissés. Le message nomme ces fichiers (cinq au plus) et donne les commandes, à exécuter dans le dossier racine du worktree, qui mettent vos modifications de ces fichiers de côté dans un stash et remettent la version de l’objectif, de sorte que vos propres modifications ne sont jamais perdues :
  - `git stash push --include-untracked -- <files>`, puis `git restore --source=<checkpoint> --worktree -- <files>` ;
  - au-delà de dix fichiers, la même chose pour le dossier entier.

Un objectif mis en pause pendant un tour garde dans le dossier le travail non vérifié de ce tour : le message le dit alors, et **Reprendre** fait vérifier d’abord ce tour par l’app.

## Un objectif pour un essaim

Une session qui dirige un [essaim](/guide/research#set-a-swarm-on-a-hard-problem) peut aussi avoir un objectif. Vous y arrivez de l’une de ces façons :

- activez à la fois **But** et **Essaim** dans **Options** sur la page de démarrage ;
- définissez un objectif dans une session qui dirige déjà un essaim ;
- activez son essaim pendant que l’objectif s’exécute.

Une campagne, une recherche approfondie et l’arène ne vont pas avec un objectif.

- **Un tour est le travail de tout l’essaim.** L’app envoie le message du tour à l’agent principal, qui met ses membres sur ce qui ne tient pas encore : un angle ou une vérification chacun. Ils travaillent tous dans le dossier de l’agent principal.
- **Un tour est terminé quand tout le monde a fini** : le tour du responsable est terminé, aucun membre n’est encore au travail et rien n’est en route entre eux.
  - Jusque-là, la barre indique « en attente de 2 membres ».
  - Ensuite, l’app exécute les vérifications sur le dossier du responsable, comme pour un seul agent, et le tour est gardé ou annulé. Un tour annulé emporte avec lui les modifications des membres.
- **Les membres restent d’un tour à l’autre** et se souviennent de leur travail : l’agent principal leur donne leur étape suivante, en démarre un nouveau pour un nouvel angle et arrête celui dont l’angle est épuisé. La ligne d’un tour indique combien de membres y ont travaillé.
- **Les limites sont celles de l’équipe.** L’argent compte ce que dépensent le responsable et chaque membre, et le temps est celui pendant lequel l’équipe travaille.
  - Une limite atteinte en plein tour arrête les membres comme le responsable.
  - Ce qu’un membre rapporte après l’arrêt attend dans la file d’attente du responsable au lieu de le réveiller, et lui parvient quand l’objectif continue.
- **Pause** attend le tour comme toujours, ce qui signifie ici chaque membre. **Tout arrêter** sur le tableau de bord de l’essaim arrête l’agent principal et ses membres d’un coup, et l’objectif se met en pause (« Vous avez arrêté l’essaim. “Reprendre” vérifie ce qu’il a fait. »).
- Seul l’agent principal vous pose une question ; un membre qui a quelque chose à demander le publie sur le tableau de bord.

Un tour d’un essaim coûte ce que dépensent tous ses membres : plusieurs fois un tour d’un seul agent. Donnez à l’objectif une limite d’argent adaptée.

## Quand il s’arrête, et lui en donner davantage

Un objectif s’arrête de lui-même quand il est atteint, quand vous appuyez sur **Arrêter**, ou à une limite (ses tours, son argent ou son temps). Un objectif atteint ou que vous avez arrêté reste terminé.

### Quand il se met en pause

Il se met aussi en pause, et vous dit pourquoi, quand :

- vous arrêtez l’agent, ou un tour échoue ;
- l’app ne peut pas enregistrer les fichiers, ou la remise en place des fichiers d’un tour n’est pas allée jusqu’au bout (comme ci-dessus) ;
- une vérification ne peut pas s’exécuter, ou un tour n’a pas pu être vérifié parce que la session a continué de travailler ;
- son message ne peut pas être envoyé ;
- un redémarrage de l’app interrompt le tour de l’agent une deuxième fois (la première fois, l’app renvoie le message du tour en le signalant) ;
- l’app a redémarré juste au moment où un message de la boucle partait (au bout de deux minutes sans rien de démarré, elle renvoie le message une fois, puis se met en pause et le signale) ;
- l’agent s’est arrêté à la limite d’utilisation de son forfait et l’app ne le fera pas repartir d’elle-même.

Quand la file d’attente de la session est suspendue, l’objectif vous demande d’appuyer sur **Reprendre** à cet endroit. Après un redémarrage de l’app, l’objectif regarde aussitôt où il en est, sans attendre.

### Le rapport

Quand un objectif est terminé, une carte affiche le rapport.

![Le rapport d’un objectif atteint : Objectif atteint, ses tours, son argent et son temps, un résumé, et chaque vérification au départ, maintenant et ce qu’il faut atteindre](images/goals-report.webp)

- **Objectif atteint**, **Arrêté à sa limite** ou **Arrêté par vous**, avec les tours, l’argent et le temps.
- Un résumé.
- Un tableau de chaque vérification au départ, maintenant et ce qu’il faut atteindre. Une vérification que vous avez ajoutée ou modifiée pendant l’exécution de l’objectif affiche « — » au départ, avec pour titre le tour après lequel elle a été mesurée pour la première fois.
- La raison de la relecture finale.
- **Voir les modifications** ouvre les modifications de la session. **Ignorer** supprime le rapport pour que vous puissiez définir un nouvel objectif.

### Lui en donner davantage

Un objectif arrêté à une limite affiche **Lui en donner davantage…** : augmentez ce qui s’est épuisé (tours, argent ou temps) et appuyez sur **Continuer** ; il reprend là où en sont les fichiers, comme après n’importe quel tour.

- Pendant qu’il attend à une limite, vous pouvez encore ajouter ou retirer une règle et changer ce qu’il demande : cela prend effet quand il continue.
- Si une limite est encore atteinte, la boîte de dialogue indique ce que l’objectif a utilisé (« Il a exécuté 4 tours : donnez-lui-en plus que cela. », et de même pour l’argent et le temps) et rien ne change.

Rien n’est remis en place après une limite : un tour qu’une limite d’argent ou de temps a arrêté en cours de route reste dans le dossier tel que l’agent l’a laissé.

- Il est enregistré comme un tour à part (**Laissé tel quel**, « Arrêté à la limite en cours de tour ») avec ses fichiers.
- Le rapport indique « Le tour 4 a été arrêté en cours de route et son travail est toujours dans le dossier. **Conserver quand même…** sur le tour 3 remet les fichiers dans l’état du meilleur tour. »
- **Lui en donner davantage…** repart des fichiers tels qu’ils sont.
- Les sous-agents Hydor que l’agent a démarrés sont arrêtés avec lui.
  - Celui qui était encore au travail quand les fichiers du tour ont été enregistrés est nommé dans le rapport (« Le sous-agent « Cache » était encore au travail quand les fichiers du tour 4 ont été enregistrés : ce qu’il écrit après cela est dans le dossier mais pas dans le tour. »).
  - Ce qu’ils rapportent après l’arrêt attend dans la file d’attente de la session jusqu’à ce que vous donniez davantage à l’objectif.

### Notifications

Pendant qu’un objectif est au travail, vous recevez une seule notification quand :

- les vérifications sont prêtes pour vous, ou une vérification n’a pas pu s’exécuter ;
- il vous pose une question ou a besoin de vous ;
- il se met en pause ;
- il s’arrête à une limite ;
- il est atteint (« Objectif atteint : … »).

Vous recevez celles-ci à la place d’un « Terminé » par tour. Tant qu’il vous attend, les notifications « Terminé » ne sont pas retenues. Voir [Ce que dit chaque notification](/guide/inbox#what-each-notification-says).

## Un /goal saisi dans Claude Code ou Codex

Saisir `/goal` suivi d’une condition dans une conversation Claude Code ou Codex correspond à l’objectif propre à ce programme, plus simple : le programme continue jusqu’à juger l’objectif atteint (Claude Code vérifie après chaque tour ; Codex décide lui-même). Il n’a ni vérifications convenues, ni tours, ni annulation, et s’affiche dans l’ancienne petite barre au-dessus de la zone de message, avec **Pause** et **Reprendre** (Codex) et **Effacer**.

- Le menu **Définir un objectif** de la session est l’objectif propre à l’app et fonctionne pour tous les agents.
- Dans une session Custom ou celle d’un autre agent, `/goal` est du texte ordinaire.
- Une session ne peut pas avoir les deux : **Définir un objectif** est refusé tant que l’objectif du programme est défini, et un `/goal` saisi pendant que l’objectif de l’app s’exécute va au programme comme n’importe quel message, et personne ne le remarque.

## Demander à un agent

- « Donne à la session “Corriger l’envoi” l’objectif : npm test réussit et les envois de 2 Go fonctionnent, et propose-moi les vérifications. »
- « Pourquoi le tour 4 de l’objectif dans “Corriger l’envoi” a-t-il été annulé, et qu’a-t-il essayé ? »
- « Demande moins de confirmations sur l’objectif dans “Corriger l’envoi” : passe-le sur Autonome, et ajoute une règle : aucune nouvelle dépendance. »
- « L’objectif dans “Corriger l’envoi” s’est arrêté à sa limite : donne-lui 10 tours de plus. »
- « Limite chaque nouvel objectif à 15 tours, et qu’il attende toujours ma réponse au lieu de poursuivre avec son propre choix. »
- « Définis un objectif : dépasser la référence sur mon évaluation de 1 point de nDCG@10, en 10 tours au maximum. »
