---
title: UI dynamiques : des réponses à utiliser, pas seulement à lire
description: Les agents d’Hydor répondent avec 232 cartes, graphiques, cartes géographiques et petits outils prêts à l’emploi qui se dessinent à mesure que la réponse arrive. Ce qu’ils sont, comment un agent les choisit, ce que vous pouvez y faire et ce qu’une session vous montre d’autre pendant qu’un agent travaille.
date: 2026-11-07
tags: Produit, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Un flot d’eau turquoise lumineuse se déverse sur un sol sombre comme un miroir et remplit des formes en verre transparent posées dessus : les barres d’un graphique, un repère de carte, un anneau et une petite grille, chacun retenant l’eau à son propre niveau.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Demandez à un agent conversationnel quel aspirateur robot acheter, et vous obtenez une dissertation. La réponse se trouve quelque part dedans : un prix au deuxième paragraphe, l’autonomie au quatrième, le modèle recommandé à la fin. Mais vous n’avez jamais demandé une dissertation. Vous vouliez un tableau, quelques chiffres et une décision.

La plupart des questions sont de cet ordre. Un voyage, c’est une carte et une liste de journées. Une recette, ce sont des quantités et des étapes avec des durées. Réviser pour un examen, ce sont des questions auxquelles répondre, pas un résumé à lire. La conversation donne à tout cela la même forme, une colonne de texte, parce que c’est du texte qu’un modèle écrit.

Les agents d’Hydor donnent à leurs réponses la forme qui leur correspond. Quand une partie de la réponse est quelque chose à regarder, à comparer, à choisir, à suivre, à essayer ou à travailler, l’agent présente cette partie dans une petite interface conçue pour elle : un comparatif où la meilleure valeur de chaque ligne est signalée, une carte avec des repères numérotés, une recette dont les quantités s’adaptent au nombre de portions, des exercices auxquels vous répondez sur place. L’app les appelle les UI de réponse, et il y en a 232. Elles se dessinent alors que la réponse arrive encore, et la plupart réagissent lorsque vous les touchez.

Cet article montre comment elles fonctionnent et ce qu’elles changent, puis passe en revue le reste de ce qu’une session vous montre. Toutes les images et séquences qu’il contient montrent l’app elle-même, dans son thème sombre : une copie de démonstration avec les sessions d’une personne fictive, et les exemples de la galerie de l’app.

## Une question, deux réponses

Voici la question sur l’aspirateur robot, avec deux réponses reposant sur les mêmes faits. Une fois en texte brut, ce que vous obtenez lorsque vos consignes le demandent. Une fois de la manière habituelle.

<!-- figure: versus -->

Rien n’a été ajouté à la deuxième réponse. Ce qui change, c’est le travail qu’il vous reste à faire. Dans la version en texte brut, vous lisez chaque cellule du tableau pour trouver la meilleure valeur de chaque ligne. Dans la carte, les meilleures valeurs sont signalées et le modèle recommandé a sa propre colonne. Plus bas dans la réponse, sous ce que montre la figure, la même chose se produit deux fois de plus : les quatre chiffres qui comptent deviennent des tuiles assez grandes pour être lues d’un coup d’œil, et les coûts d’utilisation, un paragraphe contenant neuf montants en dollars, deviennent trois barres.

Remarquez ce qui n’a pas été transformé en carte : la première phrase, qui indique lequel acheter et pourquoi. Les agents ont pour consigne d’exprimer le raisonnement, les conseils et les réserves avec leurs propres mots, et de conserver les échanges, les réponses courtes et les modifications de code sous forme de texte. Une carte sert à présenter la partie d’une réponse que vous devriez autrement reconstituer dans votre tête.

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

L’app fait le reste. Elle sait déjà comment dessiner un comparatif, le bloc n’a donc qu’à préciser ce qui est comparé. Et elle le dessine à mesure que la réponse arrive : la carte apparaît dès ses premières valeurs et se complète au fil des suivantes. Vous pouvez ainsi lire les prévisions du jour pendant que l’agent écrit encore celles de la fin de semaine.

<!-- figure: stream -->

Des UI prêtes à l’emploi remplies de données, plutôt qu’un modèle qui écrit une nouvelle interface à chaque fois, apportent trois avantages :

- **La rapidité.** Les données d’une carte prennent peu de place. Les exemples de la galerie de l’app ont une longueur médiane d’environ 1 200 caractères, soit quelques secondes d’écriture. Une page de HTML, de styles et de scripts pour la même carte serait plusieurs fois plus longue, et vous devriez attendre qu’elle soit entièrement écrite.
- **La même apparence à chaque fois.** Un comparatif reste le même comparatif, que Claude Code, Codex ou un modèle sur votre propre ordinateur en ait écrit les données. Il suit le thème de l’app, clair ou sombre, et s’adapte à un téléphone. Vous n’apprenez qu’une fois où se trouvent les éléments.
- **Rien de ce que le modèle a écrit n’a besoin d’être exécuté.** Une carte, c’est le code de l’app qui représente des données. Le bloc est lu, jamais exécuté.

Il y a trop d’UI pour toutes les décrire à l’agent dès le départ : la liste seule occuperait dans son contexte une place dont votre travail a besoin. L’agent les recherche donc. En un appel, il nomme celles qu’il connaît déjà et décrit les autres parties de sa réponse en quelques mots, comme « des endroits où manger sur une carte » ou « une liste de choses à emporter ». Il reçoit les quelques UI qui conviennent, chacune accompagnée des données qu’elle accepte et d’un exemple. La recherche se fait par mots et par le sens, puis fusionne les deux classements : c’est la même recherche hybride que celle qui [retrouve vos notes de mémoire](/blog/how-hydor-remembers#how-notes-are-found).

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

Une carte n’a pas besoin de contenir ses chiffres. Un tableau, un graphique, des chiffres clés, un classement, un histogramme ou des valeurs sur une carte géographique peuvent les lire depuis l’une de vos [feuilles de calcul](/docs/library#spreadsheets), ou depuis un fichier CSV ou JSON du dossier de la conversation, puis les additionner, les regrouper, les filtrer et les trier eux-mêmes. L’agent écrit où se trouvent les données et ce qu’il faut en montrer, pas les chiffres : rien n’est donc ressaisi au passage.

Une ligne sous ce type de carte indique d’où viennent ses chiffres et quand ils ont été lus. **Relire** les lit à nouveau, et lorsque vous enregistrez la feuille de calcul, la carte se redessine.

## La conservation des cartes qui comptent

Pointez une carte, ou atteignez-la au clavier, et une petite barre apparaît dans son coin : **Afficher les données**, **Copier sous forme de texte** et **Plein écran**. Dans son menu **…**, **Enregistrer en tant qu’image** vous donne un PNG de la carte pour une diapositive ou un message, et **Épingler à un tableau de bord** en conserve une copie sur un [tableau de bord](/docs/library#boards) à vous, à côté d’autres cartes.

![Un tableau de bord appelé La boutique cette semaine : quatre tuiles avec le chiffre d’affaires, les commandes, le taux de conversion et les retours de la semaine, un graphique des ventes par jour épinglé depuis une session, et des prévisions météo. Deux des cartes indiquent la date de leur dernière mise à jour et son coût.](/img/app-boards.webp "Un tableau de bord composé de cartes épinglées depuis des réponses. Les chiffres et les prévisions se tiennent à jour.")

Une carte épinglée peut se tenir à jour. **Maintenir à jour…** demande à un agent de reposer la question de la carte toutes les heures, tous les jours ou toutes les semaines, après vous avoir indiqué le coût d’une actualisation. Les chiffres de la semaine ou les prévisions sont ainsi à jour chaque fois que vous les consultez. Et sous une réponse contenant des cartes, **Refaire ceci…** transforme le tour en une [app](/docs/apps) dont la réponse est constituée de ces cartes, ou en une tâche planifiée.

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

- **Les documents s’ouvrent à côté de la conversation.** Lorsqu’un tour crée ou modifie un document, comme un rapport, une feuille de calcul ou une page, celui-ci s’ouvre à côté de la conversation sur un écran large pendant son écriture. Fermez-le, et il reste fermé jusqu’à ce que l’agent l’écrive à nouveau.
- **Le zoom est propre à la conversation.** <kbd>Ctrl</kbd> avec <kbd>+</kbd> et <kbd>−</kbd> (<kbd>⌘</kbd> sur un Mac), ou un pincement sur le pavé tactile, agrandit ou réduit le texte, le code, les cartes et les images, de 67 % à 200 %, tandis que la barre latérale et la zone de message restent telles quelles.
- **Les tableaux, le code et les diagrammes s’ouvrent en plein écran**, où vous pouvez aussi zoomer et vous déplacer par glissement.
- **Chaque modification s’affiche sous forme de différences.** Sous une réponse, les fichiers modifiés pendant le tour sont répertoriés avec les lignes ajoutées et supprimées. Cliquez sur l’un d’eux pour lire exactement ce qui a changé.

## À vous de jouer

Toutes les UI de réponse sont dans l’app, avec un exemple. Appuyez sur <kbd>Ctrl</kbd> <kbd>K</kbd> et saisissez **UI de réponse** : chacune possède un bouton de lecture qui la montre apparaître comme dans une réponse, et un bouton pour les données qui la composent.

Ensuite, il suffit de poser votre question. Vous n’avez pas besoin de nommer une carte. Posez la question, et la réponse prend sa forme. Si vous préférez du texte brut, dites-le dans votre message, ou une fois dans vos [consignes](/docs/guidelines), et tous les agents les suivront.

[Le guide des sessions](/docs/sessions#answer-uis-cards-charts-and-maps-in-replies) présente tout ce qu’une carte peut faire, et [Découvrez Hydor](/blog/meet-hydor) est le point de départ si vous arrivez ici. Hydor tire son nom de l’eau, qui prend la forme de ce qui la contient. Une réponse devrait faire de même.
