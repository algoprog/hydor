---
title: Das Beste am KI-Rezept? Das kleine Plus
description: Du wolltest für vier kochen. Jetzt kommen noch zwei, und die Zwiebel ist erst halb geschnitten.
date: 2026-11-07
tags: Produkt, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Türkisblaues Wasser füllt ein Diagramm, eine Kartenmarkierung und ein Raster aus Glas.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Auf der Arbeitsplatte in der Küche leuchtet dein Handy auf. Eine Freundin schreibt.

> Dürfen wir die Zwillinge mitbringen?

Mit dem einzigen Finger, der nicht nach Zwiebel riecht, entsperrst du dein Handy, tippst „Klar!“ und zählst die Eier im Kühlschrank.

Vorhin hast du deinen KI-Agenten nach einem Rezept für Schakschuka gefragt. In [Hydor](/) bekommst du es als Karte direkt in der Unterhaltung. Zweimal aufs Plus getippt, schon passt die Zutatenliste für sechs. Aus sechs Eiern werden neun. Aus einer Zwiebel anderthalb. Eier hast du genug. Die zweite Zwiebel brauchst du doch.

<!-- figure: use -->

Sobald die Paprikastücke in der Pfanne landen, startest du neben dem ersten Schritt den Acht-Minuten-Timer. Du kochst jetzt die anderthalbfache Menge. Die Zwiebeln bekommen trotzdem nur acht Minuten.

## Was passiert, wenn du auf + tippst?

Der Agent fragt über Hydors Tool `find_ui` nach einer Rezeptkarte. Er bekommt ein Schema und ein Beispiel zurück. Jetzt muss er nur noch die Daten eintragen. Hier siehst du eine gekürzte Fassung der JSON-Daten aus seiner Antwort.

```json
{
  "servings": 4,
  "ingredients": [{ "item": "eggs", "amount": 6 }]
}
```

Hydor kann die Karte schon aufbauen, während die Daten eintreffen. Der Code für die Karte kommt mit der App. Bei jedem Tippen geht die Karte vom Originalrezept aus und berechnet die Mengen neu. Sechs Portionen geteilt durch vier ergeben den Faktor 1,5. Stellst du wieder auf vier, hast du die ursprünglichen Mengen, selbst wenn die Karte zwischendurch einen Bruch gerundet hat. Das Modell wird dabei kein einziges Mal aufgerufen.

Schau dir in der Aufnahme mal den vierten Schritt genau an. Da steht, du sollst **sechs Mulden** in die Soße drücken. Auch wenn du neun Eier hast.

Die Sechs steckt mitten in einem Satz. Die Karte rechnet die Mengen in der Zutatenliste um und lässt die Anleitung, wie sie ist. Wer kocht, weiß, welche Zahlen sich sonst noch ändern müssen. Jetzt hättest du vielleicht doch noch eine Frage an den Agenten. „Passen alle neun in eine 10-Zoll-Pfanne?“

Wenn wir eine Karte entwerfen, stellen wir uns bei jedem Bedienelement dieselbe Frage. **Wonach würdest du jetzt greifen?**

Beim Wohnungsvergleich vielleicht nach einem Schieberegler. Gib dem Arbeitsweg ein bisschen mehr Gewicht und schau, welche Wohnung jetzt vorn liegt. Beim Griechischlernen vielleicht nach einem Knopf, der die Übersetzung erst zeigt, wenn du selbst geraten hast. Auch solche Bedienelemente kann Hydor direkt in die Antwort einbauen.

Probier’s mit dem, was du zu Hause hast. Frag nach einem Abendessen aus einer einzigen Pfanne, mit einem Timer für jeden Schritt, bei dem es auf die Zeit ankommt. Lass ein bisschen Platz in der Pfanne.
