---
title: UI dynamiques : des réponses à utiliser, pas seulement à lire
description: Comparez des aspirateurs robots, adaptez une recette ou visualisez vos données. Hydor puise dans 232 cartes interactives au fil de la réponse de l’agent.
date: 2026-11-07
tags: Produit, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Un flot d’eau turquoise lumineuse se déverse sur un sol sombre comme un miroir et remplit des formes en verre transparent posées dessus : les barres d’un graphique, un repère de carte, un anneau et une petite grille, chacun retenant l’eau à son propre niveau.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Demandez à un agent conversationnel quel aspirateur robot acheter et vous obtenez une dissertation. Le prix est au deuxième paragraphe, l’autonomie au quatrième. Il faut lire jusqu’au bout pour savoir quel modèle il recommande. Vous vouliez un tableau, quelques chiffres et une décision.

Pour un voyage, il vous faut une carte et un programme pour chaque jour. Pour une recette, des quantités et des temps de préparation et de cuisson. Si vous révisez pour un examen, vous aimeriez peut-être vous entraîner à répondre à des questions. Dans une fenêtre de discussion, tout cela finit facilement sous la même forme, une colonne de texte.

Hydor place les aspirateurs côte à côte et signale la meilleure valeur de chaque ligne. Pour un voyage, vous obtenez une carte avec des repères numérotés. Modifiez le nombre de portions d’une recette et les quantités s’adaptent. Vous pouvez faire des exercices directement dans la réponse. Nous appelons ces interfaces des UI de réponse. Hydor en propose 232 et elles commencent à se remplir pendant que l’agent écrit.

Les images et les vidéos ont été prises dans Hydor en mode sombre, à partir de la galerie de l’app et d’un compte de démonstration avec des sessions fictives.

## Une question, deux réponses

Voici la question sur l’aspirateur robot, avec deux réponses reposant sur les mêmes faits. Une fois en texte brut, ce que vous obtenez lorsque vos consignes le demandent. Une fois de la manière habituelle.

<!-- figure: versus -->

Rien n’a été ajouté à la deuxième réponse. Ce qui change, c’est le travail qu’il vous reste à faire. Dans la version en texte brut, vous lisez chaque cellule du tableau pour trouver la meilleure valeur de chaque ligne. La carte signale ces valeurs et réserve une colonne au modèle recommandé. Plus bas dans la réponse, au-delà de l’extrait illustré, la même chose se produit deux fois.

Chacun des quatre chiffres qui comptent a sa propre tuile, assez grande pour se lire d’un coup d’œil. Le paragraphe sur les coûts d’utilisation, avec ses neuf montants en dollars, se résume à trois barres.

La première phrase fait l’essentiel. Elle vous dit quel aspirateur acheter et pourquoi. L’agent formule ses conseils, son raisonnement et ses réserves avec ses propres mots. Les réponses courtes, les échanges et les modifications de code restent en texte. La carte présente ce que vous devriez autrement reconstituer de tête.

## L’intégration d’une carte dans une réponse

L’agent n’écrit pas une page web. Il écrit le nom d’une UI et les données qui la remplissent, dans un court bloc de sa réponse :

````text
```ui comparison
{"title": "Robot vacuums under $500",
 "items": [{"name": "Roomi S5", "subtitle": "Self-emptying", "badge": "Pick"}, …],
 "rows": [{"label": "Price", "values": [429, 349, 499], "prefix": "$", "best": "low"}, …],
 "winner": 0}
```
````

Hydor sait déjà comment présenter un comparatif. Le bloc n’a qu’à préciser ce qu’il faut comparer. Dès que les premières valeurs arrivent, la carte apparaît et commence à se remplir. Vous pouvez lire les prévisions du jour pendant que l’agent écrit encore celles de la fin de semaine.

<!-- figure: stream -->

L’agent remplit une interface prête à l’emploi. Ce choix présente trois avantages.

- **La rapidité.** Les données d’une carte prennent peu de place. Les exemples de la galerie de l’app ont une longueur médiane d’environ 1 200 caractères, soit quelques secondes d’écriture. Une page de HTML, de styles et de scripts pour la même carte serait plusieurs fois plus longue, et vous devriez attendre qu’elle soit entièrement écrite.
- **La même apparence à chaque fois.** Un comparatif reste le même comparatif, que Claude Code, Codex ou un modèle sur votre propre ordinateur en ait écrit les données. Il suit le thème de l’app, clair ou sombre, et s’adapte à un téléphone. Vous n’apprenez qu’une fois où se trouvent les éléments.
- **Rien de ce que le modèle a écrit n’a besoin d’être exécuté.** Une carte, c’est le code de l’app qui représente des données. Le bloc est lu, jamais exécuté.

Décrire les 232 cartes à l’agent dès le départ laisserait moins de place à votre travail. En une seule recherche, l’agent peut demander des cartes par leur nom ou décrire ce dont il a besoin, par exemple « des endroits où manger sur une carte » et « une liste de choses à emporter ». Hydor combine les classements par mots et par le sens, comme pour [retrouver vos notes de mémoire](/blog/how-hydor-remembers#how-notes-are-found). Pour chaque requête, il propose jusqu’à huit cartes et fournit le format des données et un exemple pour chacune des deux premières.

## 232 UI, pour la plupart des types de questions

<div class="stats"><div class="stat"><b data-count-to="232">232</b><span>UI de réponse</span></div><div class="stat"><b data-count-to="15">15</b><span>groupes, des recettes au code</span></div><div class="stat"><b data-count-to="1">1</b><span>recherche pour trouver celles qui conviennent</span></div></div>

Elles couvrent les résumés, la comparaison et la décision, les achats, les lieux et les voyages, l’alimentation et la forme physique, le temps et la planification, le travail et les affaires, les chiffres et les graphiques, l’argent, l’apprentissage, les sciences et le ciel, les médias et les événements, les personnes et le sport, l’écriture et le code. En voici cinq, chacune accompagnée du type de demande qui la fait apparaître :

<!-- figure: kinds -->

Une réponse peut en contenir plusieurs, une pour chacune de ses parties : l’itinéraire d’un voyage, la météo et une liste de choses à emporter. Vous pouvez aussi en demander une avec des mots simples : « comparez-les dans un tableau », « placez-les sur une carte », « faites-moi un quiz dessus », « annotez ma dissertation avec les points à corriger ».

Tout élément nommé dans une carte que vous pourriez vouloir consulter, comme un lieu, un produit, un article ou un livre, renvoie vers sa propre page, avec un petit ↗ à côté pour que le lien soit reconnaissable sur un téléphone aussi.

## Des cartes à utiliser

Un tableau dans une conversation est figé dès qu’il est écrit. Pour le voir trié autrement, vous devez refaire une demande, attendre à nouveau et payer à nouveau les jetons. Une carte continue de fonctionner après son arrivée.

<!-- figure: use -->

Triez et filtrez un tableau. Passez d’un graphique à ses chiffres. Cochez les éléments d’une liste, démarrez les minuteurs d’une recette, retournez des fiches de révision. Faites glisser les pondérations d’une décision et regardez le classement changer, ou déplacez les curseurs d’un graphique jusqu’à ce que la courbe convienne. Rien de tout cela ne repasse par le modèle. Tout se passe dans la page, immédiatement, et ce que vous avez coché ou répondu est toujours là lorsque vous revenez à la conversation sur cet appareil.

Certaines cartes répondent à l’agent pour vous. Choisissez une option et **Envoyer mon choix** l’envoie comme votre prochain message, comme si vous l’aviez saisie. Un quiz envoie votre score, des exercices envoient vos résultats, et les **Questions suivantes**, à la fin d’une réponse, sont les questions que vous pourriez poser ensuite, présentées sous forme de boutons.

Quelques-unes vont plus loin que ce que vous pourriez attendre d’une carte :

- **Les exercices** vérifient ce que vous saisissez sur-le-champ (un nombre dans une marge de tolérance, des mots sans tenir compte des majuscules), donnent des indices un par un, puis montrent la solution détaillée.
- **Un espace d’expérimentation de code** exécute du JavaScript, du Python ou une petite page web sur place, dans un environnement isolé de l’app. **Envoyer mon code** transmet votre version à l’agent.
- **Un programme exécuté pas à pas** montre la ligne en cours, ses variables et ce qu’il a affiché jusque-là, et peut d’abord vous demander de prédire le résultat.
- **Une vérification des faits** passe les affirmations en revue une par une, chacune avec un verdict, les éléments qui l’étayent ou la contredisent, et ses sources.
- **Un texte annoté** ajoute des annotations à votre propre texte : touchez un passage pour voir sa note et la modification suggérée, puis passez du texte original au texte corrigé.

## Des cartes qui lisent vos données

Une carte peut lire ses chiffres directement dans l’une de vos [feuilles de calcul](/docs/library#spreadsheets) ou dans un fichier CSV ou JSON du dossier de la conversation. Tableaux, graphiques, chiffres clés, classements, histogrammes et cartes géographiques peuvent tous additionner, regrouper, filtrer et trier les données. L’agent n’a qu’à indiquer où elles se trouvent et ce qu’il faut afficher. Il n’a jamais besoin de recopier les chiffres dans la réponse.

Une ligne sous ce type de carte indique d’où viennent ses chiffres et quand ils ont été lus. **Relire** les lit à nouveau, et lorsque vous enregistrez la feuille de calcul, la carte se redessine.

## La conservation des cartes qui comptent

Pointez une carte ou atteignez-la au clavier. Une petite barre apparaît dans un coin avec **Afficher les données**, **Copier sous forme de texte** et **Plein écran**. Ouvrez **…** et choisissez **Enregistrer en tant qu’image** pour obtenir un PNG à insérer dans une diapositive ou un message. **Épingler à un tableau de bord** en conserve une copie à côté d’autres cartes sur l’un de vos [tableaux de bord](/docs/library#boards).

![Un tableau de bord appelé La boutique cette semaine : quatre tuiles avec le chiffre d’affaires, les commandes, le taux de conversion et les retours de la semaine, un graphique des ventes par jour épinglé depuis une session, et des prévisions météo. Deux des cartes indiquent la date de leur dernière mise à jour et son coût.](/img/app-boards.webp "Un tableau de bord composé de cartes épinglées depuis des réponses. Les chiffres et les prévisions se tiennent à jour.")

Choisissez **Maintenir à jour…** sur une carte épinglée et Hydor vous indique le coût approximatif d’une actualisation. Un agent peut reposer la même question toutes les heures, tous les jours ou toutes les semaines pour tenir à jour les chiffres de la semaine ou les prévisions. Sous une réponse contenant des cartes, **Refaire ceci…** transforme la demande en une [app](/docs/apps) qui répond avec ces cartes ou en une tâche planifiée.

Comme c’est l’app qui dessine les cartes, elles s’adaptent à tous les écrans, y compris à celui d’un téléphone :

<!-- figure: phone -->

## Quand aucune carte ne convient

Toutes les idées n’ont pas d’UI prête à l’emploi, et toutes n’en ont pas besoin. Les agents écrivent aussi des expressions mathématiques présentées comme dans un manuel, et des diagrammes (organigrammes, séquences, frises chronologiques, cartes mentales) aux couleurs de l’app. Lorsqu’une idée a besoin d’une forme qui lui soit propre, ils écrivent une petite figure ou un outil qui s’exécute dans la réponse : un graphique, une calculatrice, une simulation avec des curseurs. Il s’agit alors d’une page écrite par le modèle, qui s’exécute donc dans un environnement isolé de l’app et de vos fichiers.

![Une réponse expliquant comment BM25 attribue un score à un document : la formule présentée comme dans un manuel, un organigramme de la chaîne de recherche allant de la requête aux dix premiers résultats, et une petite figure avec un curseur en dessous.](/img/blog/dynamic-uis/more-maths.webp "Une formule, un diagramme et une petite figure interactive dans une seule réponse. Le curseur fait bouger la courbe.")

## Le reste de la session

Les réponses constituent la moitié d’une session. L’autre moitié, c’est le travail, et vous pouvez le suivre à mesure qu’il avance.

<!-- figure: session -->

Le même soin est apporté à la lecture de ce qu’un agent a produit :

<!-- figure: more -->

- **Les documents s’ouvrent à côté de la conversation.** Sur un écran large, un rapport, une feuille de calcul ou une page s’ouvre pendant que l’agent écrit, à condition que ce soit le seul document qu’il crée ou modifie au cours de ce tour. Si vous le fermez, il reste fermé jusqu’à ce que l’agent y écrive à nouveau.
- **Le zoom est propre à la conversation.** <kbd>Ctrl</kbd> avec <kbd>+</kbd> et <kbd>−</kbd> (<kbd>⌘</kbd> sur un Mac), ou un pincement sur le pavé tactile, agrandit ou réduit le texte, le code, les cartes et les images, de 67 % à 200 %, tandis que la barre latérale et la zone de message restent telles quelles.
- **Les tableaux, le code et les diagrammes s’ouvrent en plein écran**, où vous pouvez aussi zoomer et vous déplacer par glissement.
- **Chaque modification s’affiche sous forme de différences.** Sous une réponse, les fichiers modifiés pendant le tour sont répertoriés avec les lignes ajoutées et supprimées. Cliquez sur l’un d’eux pour lire exactement ce qui a changé.

## À vous de jouer

Appuyez sur <kbd>Ctrl</kbd> <kbd>K</kbd> et saisissez **UI de réponse** pour voir un exemple de chaque carte. Lancez la lecture pour voir une carte se remplir comme dans une réponse. Un autre bouton affiche les données qui la composent.

Ensuite, il suffit de poser votre question. Vous n’avez pas besoin de nommer une carte. Posez la question, et la réponse prend sa forme. Si vous préférez du texte brut, dites-le dans votre message, ou une fois dans vos [consignes](/docs/guidelines), et tous les agents les suivront.

[Le guide des sessions](/docs/sessions#answer-uis-cards-charts-and-maps-in-replies) présente tout ce qu’une carte peut faire, et [Découvrez Hydor](/blog/meet-hydor) est le point de départ si vous arrivez ici. Hydor tire son nom de l’eau, qui prend la forme de ce qui la contient. Une réponse devrait faire de même.
