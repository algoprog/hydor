---
title: Et si le relecteur n° 2 travaillait pour vous ?
description: Avant d’inscrire ce chiffre dans le résumé de votre article, laissez à un agent IA indépendant une chance de le faire disparaître.
date: 2026-11-26
tags: Recherche, Expériences, Évaluations
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Des rangées de lumières turquoise ondulent sur l’eau sombre derrière un carré lumineux.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

Vous cherchez le dernier train de Paris à Lyon. Le moteur de recherche vous propose le dernier train de Lyon à Paris. Tous les mots que vous avez tapés sont bien là, sur la page.

Imaginez que vous entraîniez ce moteur de recherche. Pour apprendre, il lui faut des exemples de mauvaises réponses. Le plus simple est de piocher parmi les réponses aux autres questions du même lot d’entraînement. Les horaires d’un ferry pour la Crète feront l’affaire.

Une recherche par mots-clés avec BM25 peut dénicher une bien meilleure erreur. Ce train qui va dans le mauvais sens, c’est un **exemple négatif difficile**. Pour le distinguer de la bonne réponse, le modèle doit apprendre ce que changent « de » et « à ».

Dans cette expérience fictive, la seconde méthode prend 0,019 point d’avance en nDCG@10, une mesure de la qualité des dix premiers résultats. Le résumé de votre article est ouvert dans un autre onglet.

Avant d’y coller ce chiffre, jetez un œil au bouton sous les [deux exécutions dans Hydor](/docs/experiments#compare-runs). On y lit **Essayer de le réfuter**.

Hydor confie une copie de votre code à un agent IA qui n’a participé à aucune des deux exécutions. L’agent mène ses propres expériences pour chercher d’autres explications au gain observé. Quelle vérification feriez-vous en premier ?

<!-- figure: break -->

Sur cinq nouvelles graines aléatoires, le gain moyen est de +0,018. Une deuxième façon de calculer le score donne le même résultat. Puis quelqu’un vous demande combien de taux d’apprentissage vous avez essayés pour le modèle de référence.

Juste celui par défaut. Donnez au modèle de référence les mêmes chances de trouver un bon taux d’apprentissage et l’écart tombe à **+0,006**.

Alors, c’est ce chiffre plus modeste que vous mettez dans le résumé ?

## L’expérience que vous n’avez pas encore menée

Laissez un blanc. Avec ces cinq nouvelles graines, vous avez refait la comparaison de départ. Le +0,018 vous donne le gain moyen face à un modèle de référence dont le taux d’apprentissage est resté à sa valeur par défaut. Il vous dit peu de chose sur la fréquence à laquelle la nouvelle méthode l’emporte une fois ce taux ajusté.

Voilà l’expérience à mettre en file d’attente ce soir. Accordez aux deux méthodes le même budget de réglage des hyperparamètres. Pour chacune, choisissez un taux d’apprentissage sur les données de développement. N’y touchez plus. Entraînez les deux méthodes avec le même jeu de nouvelles graines aléatoires. Pour chaque graine, mesurez l’écart entre les deux scores. Le gain se répète-t-il, ou suffit-il d’un coup de chance sur une seule exécution pour tirer la moyenne vers le haut ?

C’est là qu’une [évaluation scellée](/docs/experiments#evaluations-keeping-score-the-same-way) prend tout son intérêt. Hydor exécute lui-même la commande d’évaluation et refuse de produire un score si un fichier protégé a changé. Les agents peuvent se guider sur le score obtenu avec les données de développement. Vous seul pouvez lancer le test final sur les données mises de côté.

Faites l’essai avec deux de vos propres exécutions dans Hydor. Commencez par l’affirmation que vous aimeriez le moins voir contestée par le relecteur n° 2.
