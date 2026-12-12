---
title: Ce petit « o » qui donne envie d’appuyer sur Tab
description: Deux langues, deux fins possibles pour « Docu ». Hydor s’appuie sur les mots qui précèdent pour suggérer la suite, directement sur votre ordinateur.
date: 2026-11-23
tags: Suggestions de mots, Recherche
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: Une touche Tab en verre remplie d’eau turquoise lumineuse.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Retour arrière. O. Espace.

Si vous écrivez en anglais le matin et en espagnol l’après-midi, vos doigts connaissent peut-être cette petite séquence par cœur. À mi-chemin de « documento », vous avez pris un raccourci et vous voilà avec « document » suivi d’une espace.

Ça fait beaucoup de gymnastique pour une voyelle.

Dans [Hydor](/), une app qui permet de travailler avec des agents IA, la fin d’un mot peut apparaître en gris pendant que vous tapez un message. Regardez ce qui se passe après « docu » dans l’exemple en espagnol. Le modèle a déjà vu presque toute la phrase, à commencer par « Buenos días ». Et voilà « mento », jusqu’au petit « o » final.

<!-- figure: typing -->

Une pression sur <kbd>Tab</kbd> et vous passez au mot suivant. Disons que vous voulez ajouter « por favor ». Dès que vous tapez la virgule, l’espace ajoutée avec la suggestion s’éclipse. Vous obtenez « documento, por favor » sans appuyer une seule fois sur Retour arrière.

## La saisie semi-automatique, c’est aussi savoir se taire

Prenez cet autre début de phrase tout à fait banal, « Thank you for your ». Help ? Patience ? Time ? Vous imaginez sans doute une douzaine de suites possibles. Le système de saisie semi-automatique doit décider si l’une d’elles vaut la peine de vous interrompre.

[Grayling](https://github.com/algoprog/grayling), le moteur qui alimente les suggestions d’Hydor, prend deux décisions. Il choisit une suite compatible avec les lettres que vous avez tapées. Puis il vérifie si le modèle est assez sûr de lui pour l’afficher.

Dans les [exemples du petit modèle](https://huggingface.co/algoprog/grayling-49m), « mento » obtient un score de **0,77**. Après « Thank you for your », la proposition « help. » obtient **0,06**. Quand ce modèle fonctionne seul, le seuil par défaut est de **0,24**. La deuxième fois, tout ce que vous voyez, c’est le curseur qui clignote.

Le petit modèle compte 48,8 millions de paramètres. Sur les machines où il y a de la place pour un second modèle, Grayling peut aussi utiliser Qwen3.5-0.8B. Les deux modèles partagent le même outil de découpage en jetons. Ils peuvent donc attribuer des probabilités exactement aux mêmes fragments de mots. Pour les combiner, Grayling utilise une porte réglée pendant l’entraînement. À chaque étape, elle détermine le poids à donner à chacun des deux modèles.

Tout se passe sur votre ordinateur. Vous pouvez reformuler votre demande ou tout effacer. Quand vous appuyez sur **Envoyer**, votre message part vers le modèle que vous avez choisi.

Essayez de demander le même petit service dans deux langues. Dans chaque phrase, jusqu’où irez-vous avant que votre petit doigt ne parte à la recherche de la touche Tab ?
