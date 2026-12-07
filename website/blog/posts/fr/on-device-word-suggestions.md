---
title: Des suggestions de mots qui ne quittent jamais votre ordinateur
description: Comment Hydor suggère la fin du mot que vous tapez, puis le suivant, dans environ 200 langues, grâce à un modèle de 49 millions de paramètres exécuté sur votre propre processeur, qui apprend votre façon d’écrire sans que rien de ce que vous tapez ne quitte votre ordinateur.
date: 2026-11-23
tags: Suggestions de mots, Recherche
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: Une touche de clavier en verre marquée Tab, à moitié remplie d’eau turquoise lumineuse, propage des ondes sur une surface noire, tandis qu’une traînée de petites lumières s’en éloigne, comme des lettres sur le point d’être tapées.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Tapez « Veuillez me dire si vous avez des ques » dans Hydor et **tions.** apparaît en gris après le curseur. Appuyez sur <kbd>Tab</kbd> pour l’insérer. Une suggestion de mots, c’est tout simplement cela : la fin du mot que vous écrivez, puis le mot suivant, plus estompé. Ce qui mérite un article, c’est le peu de ressources qu’elle demande : un modèle de 48,8 millions de paramètres, sur votre propre processeur, dans environ 200 langues, qui apprend votre façon d’écrire sans que rien de ce que vous tapez ne soit envoyé ailleurs.

Les suggestions de mots d’Hydor reposent sur [Grayling](https://github.com/algoprog/grayling), un moteur libre écrit en Rust (AGPL-3.0-only). Un seul moteur s’exécute sur votre ordinateur, partagé par tous les programmes qui l’utilisent, et son modèle, [`grayling-49m`](https://huggingface.co/algoprog/grayling-49m), est le sujet de cet article. Grayling dispose aussi de sa propre app de bureau pour macOS, Windows et Linux ([téléchargements](https://github.com/algoprog/grayling/releases)), qui apporte les mêmes suggestions aux zones de texte de n’importe quel programme, ainsi que de paquets pour npm (`grayling`), PyPI (`grayling`) et crates.io.

Chaque partie ci-dessous commence par une explication simple, puis détaille le fonctionnement, avec les chiffres de la [fiche publiée](https://huggingface.co/algoprog/grayling-49m) du modèle. Ces chiffres concernent la **version 2** du modèle, publiée le 24 novembre 2026 et intégrée à Hydor 0.111.0 et aux versions ultérieures.

## Ce que vous voyez

Pendant que vous tapez dans une zone de message, un document ou une note, Hydor affiche la fin du mot en gris après le curseur, puis le mot suivant, encore plus estompé. Quatre touches suffisent :

- <kbd>Tab</kbd> accepte le mot en gris et ajoute un espace après, comme le fait un clavier de téléphone. Appuyez à nouveau pour accepter le suivant.
- <kbd>→</kbd>, lorsque le curseur est à la fin du texte, accepte les deux mots à la fois.
- <kbd>Esc</kbd> les masque jusqu’au mot suivant.
- Continuez à taper et ils disparaissent d’eux-mêmes. Tapez les lettres qu’ils affichent et ils restent, en raccourcissant.

Trois autres choses se produisent sans touche particulière :

- Un **mot mal orthographié** est souligné en pointillé, et le mot correct apparaît dans une petite étiquette. <kbd>Tab</kbd> l’insère.
- Un mot **à l’intérieur d’un texte**, lorsqu’il reste du texte après le curseur, s’affiche dans une petite étiquette au-dessus du curseur, pour que le texte ne bouge pas.
- L’espace ajouté par <kbd>Tab</kbd> est supprimé si vous tapez ensuite une virgule, un point ou un autre signe de ponctuation.

<!-- figure: typing -->

Cela fonctionne dans les zones de message, dans les paragraphes de **Docs**, et aussi dans les petites zones de saisie : messages de suivi, panneaux Demander, notes de Mémoire et profil. La fonctionnalité est activée dès le départ, avec un seul interrupteur pour la désactiver : **Paramètres → Capacités → Suggestions de mots**. Rien n’est téléchargé avant votre première saisie dans une zone de message ou un document ; la fonctionnalité se configure alors toute seule et télécharge environ 1,2 Go, une seule fois. Quand rien ne s’affiche en gris, chaque touche conserve son fonctionnement habituel. Le [guide](/docs/documents-voice#word-suggestions-as-you-type) donne les autres détails.

![La zone de message avec le début d’un mot en blanc, sa fin en gris et le mot suivant plus estompé.](/img/app-suggest.webp "La zone de message dans l’app : la fin du mot est en gris, le mot suivant est plus estompé.")

## Pourquoi tout s’exécute sur votre ordinateur

Pour trois raisons.

**Rien de ce que vous tapez ne le quitte.** Pour suggérer des mots, il faut lire ce que vous écrivez, ce que vous ne souhaitez justement peut-être pas envoyer à un serveur. Ici, les prédictions sont faites par des modèles qui s’exécutent sur votre ordinateur, et le modèle qui apprend de vous reste dans le dossier de données de l’app, sans être partagé avec qui que ce soit. Après le premier téléchargement, plus rien n’est téléchargé, et aucune carte graphique n’est nécessaire.

**Les suggestions suivent votre rythme.** Une suggestion qui arrive après votre frappe suivante est pire qu’une absence de suggestion. Pendant que vous tapez, le moteur conserve les calculs effectués pour un mot lorsque vous en tapez la lettre suivante, ce qui lui permet de répondre rapidement à la plupart des frappes ; c’est la première suggestion d’un nouveau mot qui prend du temps. Lors d’une saisie de textes touche par touche, le temps médian d’une suggestion était de 19 ms avec le petit modèle seul et de 41 ms avec Qwen3.5-0.8B à ses côtés (90 % en moins de 55 ms et de 244 ms). Ces mesures ont été faites sur un AMD Ryzen Threadripper PRO 9955WX avec 4 fils d’exécution, alors que l’ordinateur effectuait d’autres tâches.

**Cela fonctionne dans la langue dans laquelle vous écrivez.** Le modèle a été entraîné sur des textes dans environ 200 langues, et pas sur de l’anglais complété par quelques autres langues.

<div class="stats">
<div class="stat"><b data-count-to="48.8" data-suffix="M">48,8M</b><span>paramètres dans le petit modèle</span></div>
<div class="stat"><b data-count-to="202">202</b><span>langues dans ses textes d’entraînement</span></div>
<div class="stat"><b data-count-to="19" data-suffix=" ms">19 ms</b><span>temps médian d’une suggestion pendant la saisie, avec le petit modèle seul, sur un processeur</span></div>
<div class="stat"><b>0</b><span>mot tapé envoyé ailleurs</span></div>
</div>

**Sous le capot.** Les poids occupent 195 Mo (float32). Le petit modèle s’exécute dans le moteur Rust de Grayling, sur le processeur : pas de Python, pas de PyTorch et rien à installer (PyTorch n’est nécessaire que pour l’entraînement). Les temps ci-dessus ont été mesurés en tapant les textes touche par touche. La première suggestion d’un nouveau mot est la plus coûteuse, les frappes suivantes le sont bien moins, et le p90 de 55 ms (petit modèle seul) et de 244 ms (avec Qwen3.5-0.8B) reflète le coût de ces premières suggestions.

## Deux modèles, une prédiction

Un paramètre est une valeur numérique apprise, et 49 millions de paramètres, c’est minuscule à côté d’un modèle conversationnel. À lui seul, le petit modèle économise moins de frappes qu’un modèle plus grand. Lorsque l’ordinateur dispose de la mémoire nécessaire (au moins 8 Go, dont 2,5 Go disponibles à cet instant), Hydor exécute donc un second modèle à ses côtés, [Qwen3.5-0.8B-Base](https://huggingface.co/Qwen/Qwen3.5-0.8B-Base), et combine leurs deux prédictions. Sans cette mémoire, le petit modèle fonctionne seul, un peu moins bien. Dans les paramètres, **Modèle de langue** propose **Automatique**, **Activé** et **Désactivé**, et **Taille du modèle de langue** permet de choisir entre 8 bits (environ 830 Mo, des prédictions un peu meilleures) et 4 bits (environ 560 Mo).

<!-- figure: pipeline -->

**Sous le capot.** Le petit modèle combine convolutions courtes et attention. Qwen3.5-0.8B-Base est un modèle de base : il se contente de poursuivre le texte. Le moteur de Grayling le démarre sous la forme d’un `llama-server` [llama.cpp](https://github.com/ggml-org/llama.cpp) local, à partir du fichier à 8 bits (`Q8_0`) ou à 4 bits (`Q4_0`), avec un seul emplacement et un contexte de 2 048 jetons, et lui demande ses meilleures prédictions. Le petit modèle utilise le même segmenteur en jetons que Qwen3.5, sans modification, ce qui rend la combinaison possible : les deux modèles attribuent des scores aux mêmes fragments de mots. La combinaison se fait fragment par fragment :

```text
p = (1 − λ) · p(Qwen3.5) + λ · p(small model)
```

λ représente la confiance à accorder au petit modèle à cette étape. Sa valeur provient d’un minuscule mécanisme de pondération appris (`gate.json`), et non d’une constante. Quatre autres éléments déterminent ce qui s’affiche.

- **La détection de la langue.** Le moteur déduit la langue à partir des jetons, en utilisant pour chaque langue ses 20 000 jetons les plus fréquents et la probabilité de chacun. Sur les 16 premiers jetons, il voit juste dans 88,7 % des cas ; il se fie à une prédiction lorsque sa probabilité a posteriori atteint au moins 0,9, ce qui se produit pour 87,5 % de ces textes, et 95,3 % de ces prédictions sont correctes. Les erreurs concernent surtout des variétés proches (dialectes arabes, bosnien et croate, malais et indonésien, xhosa et zoulou), et ont rarement des conséquences : pour 99,3 % des phrases entières, la langue détectée conduit au même choix de combinaison que la langue réelle.
- **Le sélecteur par langue.** Pour chacune des 204 variantes linguistiques de FLORES-200, `switch.json` indique s’il faut combiner les prédictions avec celles de Qwen3.5 (pour 104 d’entre elles) ou utiliser Qwen3.5 seul, selon ce qui donnait les résultats les plus précis sur la moitié de développement de FLORES-200. L’anglais, l’espagnol, l’allemand et le français font partie des langues où Qwen3.5 seul l’emporte, jusqu’à ce que le modèle ait appris votre propre façon d’écrire ([ci-dessous](#learning-how-you-write)).
- **Le respect des lettres tapées.** Lorsque vous êtes au milieu d’un mot, seules les suites compatibles avec les lettres déjà tapées sont conservées, et le mot est complété à partir de celles-ci.
- **La liste de mots.** Une fois deux lettres d’un mot tapées, le moteur évalue aussi les 20 mots les plus courants de la langue qui commencent par ces lettres. La liste couvre 183 langues, avec des fréquences calculées dans les textes publics de préentraînement, et occupe 23 Mo, téléchargés une seule fois avec le petit modèle. Chaque mot candidat reçoit le score `ln P(word) + 0.25 · ln f(word)` : P est la probabilité attribuée par les modèles au mot entier, et f sa part dans la fréquence des mots de la liste. L’affichage d’un mot dépend toujours de la probabilité donnée par les modèles par rapport au seuil : la liste change donc le mot affiché, pas la fréquence d’affichage. Sur les textes réservés à l’évaluation comparative, elle économise 3 à 6 frappes supplémentaires sur 100.

## Le bon moment pour garder le silence

Une suggestion erronée est pire qu’une absence de suggestion : elle vous gêne. Chaque prédiction est donc accompagnée d’un niveau de confiance, et Hydor ne l’affiche que si ce niveau est suffisant. **Confiance nécessaire avant affichage** définit le seuil, et les trois choix correspondent à des objectifs de proportion de suggestions affichées correctes : **Davantage** (par défaut) vise 20 %, **Équilibré** 40 % et **Plus sûr** 50 %.

**Sous le capot.** Un niveau de confiance de 0,8 ne signifie pas grand-chose tant que l’on ne sait pas comment la confiance du modèle se traduit en exactitude. Le fichier `calibration.json` de la fiche contient, pour chaque mode (la combinaison, Qwen3.5 seul, le petit modèle seul), le niveau de confiance nécessaire pour que 30 %, 40 % ou 50 % des suggestions affichées soient correctes, mesuré sur FLORES-200, et Hydor y ajoute celui pour 20 %, mesuré de la même façon. Ce choix a une contrepartie : sur d’autres types de textes, le même seuil donne une autre proportion de suggestions correctes. Sur les conversations d’une personne, le seuil prévu pour 30 % donnait des suggestions correctes dans 41 % des cas, ce qui explique pourquoi **Davantage** vise 20 % : sur ces conversations, les suggestions sont alors correctes dans 29 % des cas, et une suggestion apparaît à 71 % des moments où elle pourrait le faire, au lieu de 46 %.

La qualité d’une configuration se mesure en **frappes économisées** : parmi toutes les touches sur lesquelles vous appuieriez sans aide, la part que les suggestions vous épargnent. Accepter une suggestion coûte une frappe sur <kbd>Tab</kbd>, donc une suggestion qui ajoute 6 lettres économise 5 frappes.

<!-- figure: keystrokes -->

C’est pourquoi les systèmes sont comparés au même seuil. Un modèle qui affiche une prédiction à chaque frappe économise toujours plus de saisie, mais la plupart de ses prédictions sont fausses, et les prédictions fausses vous gênent. Chaque modèle est donc réglé pour n’afficher que les prédictions dont il est suffisamment sûr, jusqu’à obtenir la même proportion de suggestions correctes ; la comparaison des frappes économisées est alors équitable. Sur des phrases dans 193 langues qui utilisent des espaces (FLORES-200 devtest, 20 phrases par langue, les 16 premiers mots de chacune ; le modèle ne les avait jamais vues), chaque système atteint son objectif :

<!-- figure: threshold -->

Avec **Équilibré**, la configuration combinée économise 10,3 % des frappes contre 9,0 % pour Qwen3.5 seul, soit 1,3 point de plus (intervalle à 95 % de +1,2 à +1,5). En calculant la moyenne par langue plutôt que par phrase, on obtient 10,4 % contre 9,1 %, et pour la langue médiane, 8,9 % contre 6,7 %. Le petit modèle seul économise 5,7 % : son rôle est de compléter le plus grand, pas de le remplacer.

## Environ 200 langues

La plupart des systèmes de complétion automatique fonctionnent bien en anglais et dans quelques autres langues. Il en va de même pour un grand modèle : les langues dans lesquelles il a peu lu sont celles où ses prédictions sont les moins bonnes. Le petit modèle a été entraîné pour être utile précisément dans ces langues.

**Sous le capot.** Il n’a appris qu’à partir de textes publics : un corpus de 49,4 milliards de jetons dans 202 langues, principalement [FineWeb-2](https://huggingface.co/datasets/HuggingFaceFW/fineweb-2) et [FineWeb-Edu](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu), avec un peu de Wikipedia et de MADLAD-400 pour les langues peu présentes sur le Web, ainsi que quelques conversations. Tout document contenant une phrase de FLORES-200 a d’abord été retiré, afin que les phrases de test lui soient inconnues. L’entraînement s’est déroulé en trois étapes, chacune repartant de la précédente : environ 2 milliards de jetons, puis 7,5 milliards, puis 10 milliards.

C’est à la dernière étape que le choix compte : 70 % des textes sont consacrés aux 141 langues dans lesquelles Qwen3.5-0.8B est le plus faible (certains sont lus jusqu’à 10 fois), 27 % aux autres langues et 3 % aux conversations. Lire l’ensemble du corpus une seule fois donnait un modèle meilleur en moyenne, mais moins bon précisément là où Qwen3.5 a besoin d’aide, car les langues peu représentées ne recevaient qu’un dixième de leur part. La version 2 a ajouté une quatrième étape de 1 milliard de jetons, dont environ un tiers de textes saisis par des personnes (messages à un assistant et courriels). C’est pourquoi elle économise davantage de frappes que la version 1 sur les courriels (23,4 % contre 17,0 % avec le petit modèle seul) et les conversations ; une exécution témoin sur des textes du Web uniquement n’y apportait aucun gain.

<!-- figure: languages -->

Ces quatre cas figurent parmi les gains les plus importants recensés dans la fiche, et avec seulement 20 phrases par langue, les résultats sont sujets à une forte variabilité. La mesure de la meilleure prédiction est plus stable. *acc@1* désigne la fréquence à laquelle la meilleure prédiction du modèle pour le jeton suivant est effectivement le bon jeton, mesurée sur 204 langues à raison de 40 phrases chacune. Sur l’ensemble des 204 langues, la combinaison atteint 23,0 % contre 21,3 % pour Qwen3.5 seul ; sur les 57 langues dans lesquelles Qwen3.5 est le plus faible (sous 10 %), elle atteint 8,6 % contre 6,6 %. Dans ces langues, le petit modèle seul, à 8,0 %, dépasse déjà Qwen3.5. Il le dépasse dans 75 langues au total, et la combinaison fait mieux dans 84 langues et moins bien dans 10 (de plus d’un demi-point).

Le revers se voit en anglais. Sur les messages saisis à destination d’un assistant et sur les courriels, l’ajout du petit modèle n’apporte rien : avec **Équilibré**, 38,0 % contre 38,3 % pour Qwen3.5 seul sur les messages, et 33,0 % contre 33,1 % sur les courriels. C’est à cela que sert le sélecteur.

## L’apprentissage de votre façon d’écrire

Par défaut, le petit modèle apprend aussi vos propres mots : les noms, les termes et la façon d’écrire que vous utilisez. Il lit les sources que vous laissez activées : vos messages aux agents, les réponses des agents, les notes de Mémoire que vous avez rédigées et vos documents. Il le fait lorsque l’ordinateur est au repos (vous n’avez pas tapé depuis dix minutes et il reste de la mémoire disponible), en arrière-plan et à la priorité la plus basse, chaque nuit, chaque semaine ou uniquement lorsque vous appuyez sur **Réentraîner maintenant**. Ce que vous avez écrit ne quitte jamais votre ordinateur, et le modèle ainsi créé reste dans le dossier de données de l’app, sans être partagé avec qui que ce soit.

<!-- figure: learning -->

Sur un ordinateur sans carte graphique, une exécution peut prendre des heures. Lorsqu’une carte NVIDIA avec au moins 4 Go disponibles est présente, ou sur un Mac avec une puce Apple, l’apprentissage l’utilise et s’effectue plusieurs fois plus vite. Une carte qu’aucun autre programme n’utilise est choisie en priorité ; lorsque chaque carte héberge un serveur de modèles (vLLM, Ollama), l’exécution partage une carte dont le serveur est inactif et laisse 2 Go supplémentaires disponibles, tandis que lorsque les serveurs travaillent, l’apprentissage se fait sur le processeur. Pendant une exécution, vous pouvez choisir **Mettre en pause**, ce qui conserve les acquis jusqu’à ce moment, même après un redémarrage, puis **Reprendre**, ou **Arrêter**, ce qui abandonne cette exécution et conserve votre modèle actuel. **Oublier les acquis** supprime le modèle issu de vos écrits et revient à celui fourni avec l’app.

**Sous le capot.** Le risque, lorsqu’un modèle apprend à partir des textes d’une seule personne, est l’oubli. La réponse d’Hydor comporte deux volets. D’abord, **chaque exécution repart du modèle fourni avec l’app** et apprend à partir de tout ce que vous avez écrit (la partie la plus récente, soit environ les trois derniers millions de mots). Avant la version 0.110.0, la courte exécution de chaque nuit repartait de la précédente et, au fil des semaines, le modèle devenait moins bon, dans les autres langues puis, à terme, dans vos propres écrits. Ensuite, pendant l’entraînement, **des textes publics sont relus en parallèle des vôtres** : 20 millions de jetons de textes publics sont fournis avec le modèle, et chaque exécution en relit des passages différents pour que le modèle conserve les autres langues. Ce que vous avez tapé compte davantage que le reste (**Poids de mes propres mots**, 4 par défaut, de 1 à 16).

La copie personnalisée n’est ensuite utilisée que pour les langues dans lesquelles vous écrivez (selon la fiche, une fois qu’elle a appris au moins 2 000 jetons d’une langue) ; celle fournie avec l’app sert pour toutes les autres langues, de sorte que l’apprentissage ne se fait jamais au détriment d’une langue que vous n’utilisez pas. Cela demande environ 250 Mo de mémoire supplémentaire lorsque les suggestions fonctionnent.

Qu’apporte cet apprentissage ? La fiche le mesure sur les messages d’une personne à des agents d’IA, principalement des agents de programmation. Le modèle a appris à partir des messages écrits avant le 28 octobre 2026, puis a été testé sur 673 messages des deux dernières semaines de cette personne, qu’il n’avait jamais vus :

<!-- figure: personal -->

Avant l’apprentissage, l’ajout du petit modèle ferait perdre 2,1 points sur ces conversations (28,4 % contre 30,5 %), ce qui explique pourquoi Hydor utilise alors Qwen3.5 seul pour l’anglais. Après personnalisation, la combinaison économise 0,8 point de plus que Qwen3.5 seul (31,3 % contre 30,5 % ; intervalle à 95 % de +0,1 à +1,4). Sur un ordinateur qui n’a pas assez de mémoire pour Qwen3.5, le petit modèle seul gagne 5,7 points, soit environ un tiers de plus. Il s’agit des messages d’une seule personne, adressés principalement à des agents de programmation : prenez cela comme une indication, pas comme une promesse. Vos résultats peuvent être différents.

## Libre et facile à essayer

Le modèle, `grayling-49m` (appelé `hydor-suggest-49m` jusqu’au 30 novembre 2026), est disponible sur [Hugging Face](https://huggingface.co/algoprog/grayling-49m) sous licence AGPL-3.0-only, comme Hydor lui-même (son segmenteur en jetons est celui de Qwen3.5, sous licence Apache-2.0). Il s’exécute dans [Grayling](https://github.com/algoprog/grayling), le moteur sur lequel reposent les suggestions de mots d’Hydor, que n’importe quel programme de votre ordinateur peut utiliser ([le moteur](https://github.com/algoprog/grayling/tree/main/crates/grayling), écrit en Rust) ; la procédure publique qui a servi à l’entraîner, avec ses scripts de test, se trouve dans [`training`](https://github.com/algoprog/grayling/tree/main/training), dans le même dépôt. Si vous préférez disposer des suggestions dans tous vos programmes plutôt que dans un seul, l’app de bureau de Grayling pour macOS, Windows et Linux, disponible parmi les [versions publiées](https://github.com/algoprog/grayling/releases), les affiche dans les zones de texte de chacun d’eux.

Ce n’est pas un modèle `transformers`, donc `AutoModel` ne peut pas le charger. Le paquet Python de Grayling le fait, sans PyTorch et sans rien à compiler :

```bash
pip install grayling huggingface_hub
```

```python
from huggingface_hub import snapshot_download
from grayling import Engine

path = snapshot_download("algoprog/grayling-49m")  # ~337 MB, once
engine = Engine.load(path, words=path + "/words.bin")  # words= is optional: the word list

texts = ["Buenos días, quería preguntarte si podrías enviarme el docu",
         "Thank you for your "]
for text in texts:
    r = engine.suggest({"surface": "text", "text": text, "precision": 0.3})
    print(repr(text))
    print(f"   word={r['word']!r}  confidence={r['conf']:.2f}  needed={r['theta']:.2f}  show={r['show']}")
```

L’instantané contient aussi la liste de mots, `words.bin` (23 Mo ; environ 337 Mo au total). Omettez `words=` et le moteur fonctionne sans elle. Dans la fiche, le premier exemple affiche `word='mento'` avec une confiance de 0,77 pour un seuil requis de 0,24 (`show=True`) ; le second affiche `word='help.'` avec 0,06 (`show=False`) : le modèle n’est sûr qu’à 6 %, il garde donc le silence. `precision` est la proportion de suggestions affichées censées être correctes : **Davantage** correspond à `0.2`, **Équilibré** à `0.4` et **Plus sûr** à `0.5`. Le tableau de la fiche commence à `0.3` (une valeur inférieure utilise son seuil), et Hydor ajoute le seuil pour `0.2`, mesuré de la même façon.

## Face aux claviers de téléphone

Les claviers de téléphone font cela depuis des années : il est donc légitime de se demander comment une suggestion de Grayling se compare aux leurs. Le test : les mêmes 279 textes, tapés touche par touche dans chaque programme. Il s’agit de 60 messages en anglais saisis par des personnes à destination d’un assistant (issus d’OpenAssistant oasst2), ainsi que de 59 phrases en anglais et de 160 phrases dans huit autres langues issues de FLORES-200 devtest. Chaque programme gère l’espace à sa manière : Grayling avec l’espace après <kbd>Tab</kbd>, les claviers avec leur espace automatique. Grayling utilise son seuil par défaut (**Davantage**, 20 % de suggestions correctes). Le tableau montre les frappes économisées par la première suggestion :

| | Messages en anglais | Phrases en anglais | 8 autres langues |
|---|---|---|---|
| Grayling, les deux modèles | 43,4 % | 45,3 % | 35,0 % |
| Grayling, petit modèle seul | 34,2 % | 31,0 % | 20,2 % |
| Gboard (Android) | 35,0 % | 28,3 % | 26,9 % |
| Clavier de l’iPhone (QuickType) | 34,1 % | 34,8 % | 30,6 % |

Avec les deux modèles, le seul mot gris de Grayling économise plus de frappes que la première suggestion de chacun des deux claviers dans les trois groupes : 8,4, 16,9 et 8,1 points de plus que Gboard, 9,3, 10,5 et 4,4 de plus que le clavier de l’iPhone, et tous les intervalles appariés à 95 % sont supérieurs à zéro. Les messages avantagent Grayling : le petit modèle a lu la plupart des conversations d’OpenAssistant pendant son entraînement, tandis que les phrases de FLORES-200 en ont été exclues.

Il faut aussi tenir compte du reste. Les claviers affichent un bandeau de trois mots, et toucher n’importe lequel des trois compte comme une aide. Avec ce mode de calcul, Gboard économise 43,6 %, 37,9 % et 36,6 %, et le clavier de l’iPhone 46,5 %, 47,4 % et 39,1 %. Le bandeau de Gboard est au niveau de Grayling sur les messages en anglais, un peu devant (1,6 point) dans les autres langues, et derrière sur les phrases en anglais. Le bandeau de l’iPhone est devant de 2 à 4 points dans les trois groupes. Le petit modèle seul reste derrière les deux claviers dans les autres langues.

**Sous le capot.** La méthode et les chiffres de tous les programmes essayés (macOS, Windows, Edge, autres claviers Android et programmes Linux) se trouvent dans le fichier [`evals/report.md`](https://github.com/algoprog/grayling/blob/main/evals/report.md) du dépôt, avec ce que chaque test permettait ou non de mesurer.

## Ce qu’il ne peut pas faire

Un petit modèle reste un petit modèle. Un modèle de cette taille commet des erreurs élémentaires : accords incorrects, mots rares, noms. Seul, il économise 5,7 % des frappes là où Qwen3.5 en économise 9,0 % (à 40 % de suggestions correctes, sur FLORES), et son intérêt réside dans la combinaison et dans ce qu’il apprend de vous.

Il a été testé sur des phrases de FLORES-200 (traductions de textes d’actualité, de voyage et de wikis), sur deux collections publiques de messages et de courriels, et sur les conversations d’une personne, pas sur un large éventail de conversations ou de documents ; le seuil est établi à partir de FLORES et donne donc ailleurs une autre proportion de suggestions correctes. Le modèle a vu la plupart des conversations d’OpenAssistant pendant le préentraînement : ses chiffres sur ces messages sont donc flatteurs. La comparaison avec les claviers de téléphone porte sur un seul ensemble de 279 textes, exécuté sur un seul ordinateur, les claviers étant pilotés via leurs émulateurs et simulateurs ; elle donne une indication de leurs performances relatives, pas une mesure de la sensation à l’usage sur un téléphone en main (le rapport précise ce que chaque test permettait ou non de mesurer).

Pour environ un tiers des langues, il existe peu de textes publics, et l’exactitude reste faible même avec ce modèle (8,6 % dans les 57 langues les plus faibles). Certaines langues ne peuvent pas être détectées de manière fiable, et quelques-unes n’ont aucun profil.

Et les textes du Web véhiculent les biais du Web. La version 2 a aussi appris à partir de messages et de courriels de personnes réelles, et aucun filtrage n’est appliqué au-delà de celui des sources : du texte offensant ou privé peut donc apparaître dans une suggestion. Une suggestion est un mot, affiché à la personne qui tape, qui décide de l’accepter ou non. Vous pouvez désactiver la fonctionnalité à tout moment dans **Paramètres → Capacités → Suggestions de mots**.
