---
title: Le meilleur d’une recette d’IA ? Le bouton « + »
description: Vous deviez dîner à quatre. Deux invités de plus s’annoncent et vous en êtes à la moitié du premier oignon.
date: 2026-11-07
tags: Produit, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Un graphique, une épingle de localisation et une grille en verre se remplissent d’eau turquoise.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Sur le plan de travail, l’écran de votre téléphone s’allume. Un message d’un ami.

> On peut amener les jumeaux ?

Vous déverrouillez votre téléphone avec le seul doigt qui ne sent pas l’oignon, vous répondez oui et vous comptez les œufs dans le frigo.

Un peu plus tôt, vous avez demandé une recette de chakchouka à votre agent IA. Dans [Hydor](/), la recette s’affiche sur une carte, directement dans la conversation. Deux pressions sur le « + » et voilà les quantités pour six. De six œufs, on passe à neuf. Et d’un oignon à un et demi. Côté œufs, ça ira. Pour l’oignon, il va falloir sortir le deuxième.

<!-- figure: use -->

Dès que les poivrons touchent la poêle, lancez le minuteur de huit minutes à côté de la première étape. Les quantités ont augmenté de moitié. Pour les oignons, c’est toujours huit minutes.

## Ce qui se passe quand vous appuyez sur +

L’agent demande une carte de recette à l’outil `find_ui` d’Hydor. Il reçoit en retour un schéma et un exemple. À lui de fournir les données. Voici une version simplifiée du JSON que contient sa réponse.

```json
{
  "servings": 4,
  "ingredients": [{ "item": "eggs", "amount": 6 }]
}
```

Hydor peut commencer à afficher la carte dès que les premières données arrivent. Le code qui fait fonctionner la carte est livré avec l’app. À chaque pression, la carte recalcule les quantités à partir de la recette d’origine. Six portions divisées par quatre, ça donne un coefficient de 1,5. Revenez à quatre et vous retrouvez les quantités de départ, même si la carte a arrondi une fraction en chemin. Aucune de ces opérations ne fait appel au modèle.

Regardez bien la quatrième étape dans la vidéo. La recette dit de creuser **six puits** dans la sauce. Même avec neuf œufs.

Ce six se cache au milieu d’une phrase. La carte ajuste les quantités dans la liste des ingrédients et laisse les instructions telles quelles. En cuisine, vous savez quels autres chiffres il faudrait changer. Vous pourriez alors demander à l’agent « Les neuf œufs tiendront-ils dans une poêle de 10 pouces ? »

Quand on conçoit une carte, la même question revient pour chaque commande. **Qu’aimeriez-vous avoir sous la main à cet instant ?**

Si vous comparez des appartements, ce sera peut-être un curseur. Donnez un peu plus de poids au temps de trajet jusqu’au travail et voyez quel appartement passe en tête. Si vous apprenez le grec, ce sera peut-être un bouton qui cache la traduction le temps de tenter votre chance. Hydor peut aussi glisser ces commandes dans sa réponse.

Faites l’essai avec ce qu’il y a dans votre cuisine. Demandez un dîner à préparer dans une seule poêle, avec un minuteur pour chaque étape à chronométrer. Gardez un peu de place dans la poêle.
