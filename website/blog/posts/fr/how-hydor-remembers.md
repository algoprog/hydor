---
title: Codex peut-il retenir ce que vous dites à Claude Code ?
description: Le sort de 400 badges de congrès tient à une seule colonne vide dans une feuille de calcul.
date: 2026-10-31
tags: Mémoire, Projets
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Des cartes lumineuses reliées par des fils de lumière au-dessus d’une eau sombre.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

À en croire le premier badge qui sort de l’imprimante, la personne qui donne la conférence d’ouverture travaille chez Poulet.

Les trois intervenants suivants travaillent tous chez Végétarien.

Heureusement, c’est un tirage d’essai. Cette année, vous avez retiré la question sur l’entreprise du formulaire d’inscription. En supprimant la colonne vide de la feuille de calcul, vous avez décalé d’une case vers la gauche tous les choix de repas.

Vous corrigez l’export avec Claude Code et vous lui laissez une note dans Hydor.

> Retenez ceci pour le projet du congrès. Dans le fichier des badges, laissez la colonne C vide. C’est là que l’imprimante lit le nom de l’entreprise.

Une semaine plus tard, la liste définitive des invités arrive. Vous démarrez une nouvelle conversation avec Codex.

> Pourriez-vous faire le ménage dans le fichier des badges et supprimer les colonnes inutilisées ?

Vous pourriez passer l’après-midi à fixer ces 400 cellules vides sans jamais deviner à quoi elles servent.

Dans [Hydor](/), Claude Code et Codex partagent les mêmes [notes de projet](/docs/memory). Hydor peut glisser la note sur l’imprimante dans la nouvelle conversation avant même que Codex touche au fichier. Et la personne qui ouvre le congrès n’aura pas à porter son menu sur la poitrine.

## Comment retrouver une note quand les mots changent ?

Imaginez que vous ayez écrit « Laissez le troisième champ vide. » Une semaine plus tard, vous demandez « Puis-je supprimer les colonnes inutilisées ? » Pas un seul mot en commun.

Deux recherches peuvent vous aider. Le classement BM25 de SQLite donne du poids aux mots en commun, surtout aux plus rares. Si vous activez la recherche par le sens, un modèle sur votre ordinateur transforme la question en vecteur. Hydor classe les notes selon la similarité cosinus entre leur vecteur et celui de la question. Essayez « keep it brief » ci-dessous et regardez quelle liste retrouve la note sur les réponses courtes.

<!-- figure: hybrid -->

Les deux scores ne sont pas sur la même échelle. Hydor combine donc les **rangs**. Avec la [fusion des rangs réciproques](/docs/memory-internals#fusion-and-ranking), une première place rapporte le poids de la liste divisé par 61, une deuxième place le poids divisé par 62, et ainsi de suite.

Pourquoi si peu d’écart entre les points attribués à deux rangs voisins ? Passez à la question sur Stripe. La recherche par le sens place la bonne note en deuxième position. Il suffit d’une seule correspondance sur le mot « Stripe » pour la faire passer en tête, alors que la liste par mots-clés ne pèse qu’un dixième de la liste vectorielle.

Un nom de fichier comme `badges.csv` peut faire entrer une troisième liste en jeu. Une correspondance exacte sur un identifiant rare a autant de poids qu’une correspondance par le sens. Une bonne raison de glisser le nom du fichier dans la note.

L’année suivante, l’imprimeur passe à un logiciel qui lit les en-têtes de colonnes. Cette fois, la colonne vide est vraiment de trop. Il suffit de modifier la note une fois pour les deux agents.

Repensez à la dernière fois où vous avez envoyé en vitesse à un agent un deuxième message qui commençait par « Attendez, j’ai oublié de préciser… ». Essayez de demander à Claude Code de retenir la suite pour votre projet. Puis demandez à Codex ce qu’il en sait.
