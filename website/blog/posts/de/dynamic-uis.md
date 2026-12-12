---
title: Dynamische UIs: Antworten, die du nutzen und nicht nur lesen kannst
description: Vergleiche Saugroboter, passe ein Rezept an oder zeichne ein Diagramm mit deinen Daten. Während der Agent antwortet, wählt Hydor aus 232 interaktiven Karten.
date: 2026-11-07
tags: Produkt, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Ein Strom leuchtend türkisfarbenen Wassers ergießt sich über einen dunklen Spiegelboden und füllt die darauf stehenden Formen aus klarem Glas: die Balken eines Diagramms, eine Kartenmarkierung, einen Ring und ein kleines Raster, in denen das Wasser jeweils auf einer eigenen Höhe steht.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Frag einen Chatbot, welchen Saugroboter du kaufen sollst, und du bekommst einen Aufsatz. Der Preis steht im zweiten Absatz, die Akkulaufzeit im vierten. Welches Modell er empfiehlt, erfährst du erst ganz am Ende. Dabei wolltest du eine Tabelle, ein paar Zahlen und eine Entscheidung.

Für eine Reise brauchst du eine Karte und einen Plan für jeden Tag. Bei einem Rezept kommt es auf Mengen und Zeiten an. Wenn du für eine Prüfung lernst, möchtest du vielleicht Übungsfragen beantworten. Im Chat sieht all das schnell gleich aus. Du bekommst eine Spalte voller Text.

Hydor stellt die Saugroboter nebeneinander und markiert in jeder Zeile den besten Wert. Für eine Reise bekommst du eine Landkarte mit nummerierten Markierungen. Änderst du bei einem Rezept die Anzahl der Portionen, passen sich die Mengen an. Übungsaufgaben kannst du direkt in der Antwort lösen. Wir nennen diese Oberflächen Antwort-UIs. Hydor hat 232 davon, und sie füllen sich, während der Agent schreibt.

Die Bilder und Clips stammen aus Hydor im dunklen Design. Sie zeigen die Galerie der App und ein Demokonto mit fiktiven Sitzungen.

## Eine Frage, zwei Antworten

Hier ist die Frage nach dem Saugroboter, zweimal mit denselben Fakten beantwortet. Einmal als reiner Text, den du bekommst, wenn du es in deinen Richtlinien so vorgibst. Einmal auf die übliche Art.

<!-- figure: versus -->

Die zweite Antwort enthält dieselben Informationen. Der Unterschied liegt darin, wie viel Arbeit du selbst erledigen musst. Im reinen Text liest du jede Zelle, um den besten Wert jeder Zeile zu finden. Die Karte markiert diese Werte und gibt der Empfehlung eine eigene Spalte. Weiter unten in der Antwort, außerhalb des Bildausschnitts, passiert das noch zweimal.

Die vier wichtigen Zahlen bekommen je eine Kachel, auf der du sie auf einen Blick ablesen kannst. Aus dem Absatz zu den laufenden Kosten mit seinen neun Dollarbeträgen werden drei Balken.

Das Wichtigste steht im ersten Satz. Er sagt dir, welchen Saugroboter du kaufen solltest und warum. Der Agent formuliert seine Empfehlung, die Gründe und mögliche Einschränkungen in eigenen Worten. Kurze Antworten, Gespräche und Codeänderungen bleiben Text. Eine Karte zeigt dir den Teil, den du dir sonst im Kopf selbst zusammensetzen müsstest.

## Wie eine Karte in eine Antwort kommt

Der Agent schreibt keine Webseite. Er schreibt den Namen einer UI und die Daten, mit denen sie gefüllt wird, als kurzen Block in seine Antwort:

````text
```ui comparison
{"title": "Robot vacuums under $500",
 "items": [{"name": "Roomi S5", "subtitle": "Self-emptying", "badge": "Pick"}, …],
 "rows": [{"label": "Price", "values": [429, 349, 499], "prefix": "$", "best": "low"}, …],
 "winner": 0}
```
````

Hydor weiß bereits, wie ein Vergleich dargestellt wird. Im Block muss nur stehen, was verglichen werden soll. Sobald die ersten Werte eintreffen, erscheint die Karte und füllt sich nach und nach. So kannst du schon die Wettervorhersage für heute lesen, während der Agent noch die für das Ende der Woche schreibt.

<!-- figure: stream -->

Der Agent füllt eine vorgefertigte Oberfläche mit Daten. Das hat drei Vorteile.

- **Geschwindigkeit.** Die Datenmenge für eine Karte ist klein. Die Beispiele in der Galerie der App liegen im Median bei etwa 1,200 Zeichen, die in wenigen Sekunden geschrieben sind. Eine Seite aus HTML, Stilen und Skripten für dieselbe Karte wäre um ein Mehrfaches länger, und du müsstest auf alles warten.
- **Jedes Mal dasselbe Aussehen.** Ein Vergleich bleibt derselbe Vergleich, egal ob Claude Code, Codex oder ein Modell auf deinem eigenen Computer seine Daten geschrieben hat. Er folgt dem hellen oder dunklen Design der App und passt auf ein Smartphone. Du lernst einmal, wo alles ist.
- **Nichts, was das Modell geschrieben hat, muss ausgeführt werden.** Eine Karte ist der eigene Code der App, der Daten darstellt. Der Block wird gelesen, niemals ausgeführt.

Würde Hydor dem Agenten vorab alle 232 Karten beschreiben, bliebe weniger Platz für deine Arbeit. Der Agent kann in einer einzigen Anfrage Karten beim Namen nennen oder beschreiben, was er braucht, etwa „Restaurants auf einer Karte“ und „eine Packliste“. Hydor kombiniert die Ranglisten der Wort- und der Bedeutungssuche, genau wie bei der [Suche nach deinen Memory-Notizen](/blog/how-hydor-remembers#how-notes-are-found). Pro Suchanfrage liefert Hydor bis zu acht passende Karten. Für die ersten beiden gibt es jeweils das Datenformat und ein Beispiel dazu.

## 232 davon, für die meisten Arten von Fragen

<div class="stats"><div class="stat"><b data-count-to="232">232</b><span>Antwort-UIs</span></div><div class="stat"><b data-count-to="15">15</b><span>Gruppen, von Rezepten bis Code</span></div><div class="stat"><b data-count-to="1">1</b><span>Abfrage, um die passenden zu finden</span></div></div>

Sie decken Zusammenfassungen, Vergleichen und Entscheiden, Einkaufen, Orte und Reisen, Essen und Fitness, Zeit und Planung, Arbeit und Geschäft, Zahlen und Diagramme, Geld, Lernen, Wissenschaft und den Himmel, Medien und Veranstaltungen, Menschen und Sport, Schreiben und Code ab. Hier sind fünf davon, jeweils mit einer typischen Anfrage, die sie hervorruft:

<!-- figure: kinds -->

Eine Antwort kann mehrere enthalten, eine für jeden ihrer Teile: den Reiseplan, das Wetter und eine Packliste. Du kannst auch mit einfachen Worten danach fragen: „Vergleiche sie in einer Tabelle“, „Zeig sie auf einer Karte“, „Frag mich dazu ab“, „Markiere in meinem Aufsatz, was ich verbessern sollte“.

Alles, was eine Karte nennt und was du vielleicht öffnen möchtest, etwa einen Ort, ein Produkt, einen wissenschaftlichen Artikel oder ein Buch, ist mit einer eigenen Seite verlinkt. Ein kleines ↗ daneben macht den Link auch auf einem Smartphone erkennbar.

## Karten, die du benutzt

Eine Tabelle im Chat ist fertig, sobald sie geschrieben ist. Um sie anders sortiert zu sehen, fragst du erneut, wartest erneut und bezahlst erneut für die Tokens. Eine Karte funktioniert auch nach dem Eintreffen weiter.

<!-- figure: use -->

Sortiere und filtere eine Tabelle. Wechsle von einem Diagramm zu seinen Zahlen. Hake eine Checkliste ab, starte die Timer eines Rezepts, drehe Lernkarten um. Passe per Ziehen die Gewichtungen einer Entscheidung an und beobachte, wie sich die Rangfolge ändert, oder verschiebe die Regler eines Diagramms, bis die Kurve passt. Alles passiert sofort auf der Seite. Nichts davon geht zurück an das Modell. Wenn du die Unterhaltung auf demselben Gerät wieder öffnest, ist alles, was du abgehakt oder beantwortet hast, noch da.

Manche Karten antworten dem Agenten für dich. Wähle eine Option aus, und **Meine Auswahl senden** verschickt sie als deine nächste Nachricht, als hättest du sie eingetippt. Ein Quiz sendet deinen Punktestand, Übungsaufgaben senden deine Ergebnisse, und **Weiterführende Fragen** am Ende einer Antwort sind die wahrscheinlichen nächsten Fragen, als Schaltflächen.

Einige gehen weiter, als du es von einer Karte vielleicht erwarten würdest:

- **Übungsaufgaben** prüfen deine Eingabe sofort (eine Zahl innerhalb einer Toleranz, Wörter ohne Beachtung der Groß- und Kleinschreibung), geben einen Hinweis nach dem anderen und zeigen dann den Lösungsweg.
- **Ein Code-Playground** führt JavaScript, Python oder eine kleine Webseite direkt dort aus, von der App abgeschottet. **Meinen Code senden** übergibt deine Version an den Agenten.
- **Ein schrittweise ausgeführtes Programm** zeigt die aktuelle Zeile, seine Variablen und seine bisherigen Ausgaben und kann dich zuerst auffordern, die Ausgabe vorherzusagen.
- **Ein Faktencheck** geht Behauptungen einzeln durch, jeweils mit einer Bewertung, den Belegen dafür und dagegen sowie den Quellen.
- **Kommentierter Text** markiert Stellen in deinen eigenen Texten: Tippe auf eine Passage, um den Hinweis und den Änderungsvorschlag dazu zu sehen, und wechsle dann zwischen dem Original und dem korrigierten Text.

## Karten, die deine Daten lesen

Eine Karte kann ihre Zahlen direkt aus einer deiner [Tabellen](/docs/library#spreadsheets) oder aus einer CSV- oder JSON-Datei im Ordner der Unterhaltung lesen. Tabellen, Diagramme, Kennzahlen, Ranglisten, Histogramme und Landkarten können die Daten selbst summieren, gruppieren, filtern und sortieren. Der Agent gibt nur an, wo die Daten liegen und was die Karte zeigen soll. Er muss die Zahlen nie in die Antwort kopieren.

Eine Zeile unter einer solchen Karte sagt, woher ihre Zahlen stammen und wann sie gelesen wurden. **Erneut lesen** liest sie noch einmal ein, und wenn du die Tabelle speicherst, wird die Karte neu gezeichnet.

## Behalte die wichtigen Karten

Fahre mit dem Mauszeiger über eine Karte oder wähle sie per Tastatur an, und in ihrer Ecke erscheint eine kleine Leiste: **Daten anzeigen**, **Als Text kopieren** und **Vollbild**. Unter **…** erhältst du mit **Als Bild speichern** eine PNG-Datei der Karte für eine Folie oder eine Nachricht. **An ein Board anheften** bewahrt eine Kopie auf einem eigenen [Board](/docs/library#boards) neben anderen Karten auf.

![Ein Board namens The shop this week: vier Kacheln mit dem Umsatz, den Bestellungen, der Conversion und den Retouren der Woche, ein aus einer Sitzung angeheftetes Diagramm der Umsätze nach Tagen und eine Wettervorhersage. Zwei der Karten zeigen, wann sie zuletzt aktualisiert wurden und was das gekostet hat.](/img/app-boards.webp "Ein Board mit angehefteten Karten aus Antworten. Die Zahlen und die Vorhersage halten sich selbst aktuell.")

Wählst du auf einer angehefteten Karte **Aktuell halten…**, zeigt dir Hydor, was eine Aktualisierung ungefähr kostet. Ein Agent kann dieselbe Frage stündlich, täglich oder wöchentlich stellen, damit die Zahlen der Woche oder die Wettervorhersage aktuell bleiben. Unter einer Antwort mit Karten kannst du mit **Noch einmal ausführen…** aus deiner Anfrage eine [App](/docs/apps) machen, die mit diesen Karten antwortet, oder eine geplante Aufgabe.

Weil die App die Karten zeichnet, passen sie auf jeden Bildschirm, auch auf ein Smartphone:

<!-- figure: phone -->

## Wenn keine Karte passt

Nicht für jede Idee gibt es eine vorgefertigte UI, und das muss auch nicht so sein. Agenten schreiben außerdem mathematische Ausdrücke, die wie in einem Lehrbuch dargestellt werden, und Diagramme (Flussdiagramme, Sequenzdiagramme, Zeitachsen, Mindmaps) in den Farben der App. Wenn eine Idee etwas Eigenes braucht, schreiben sie eine kleine Grafik oder ein Werkzeug, das innerhalb der Antwort läuft: ein Diagramm, einen Rechner, eine Simulation mit Schiebereglern. Das ist dann eine Seite, die das Modell geschrieben hat, deshalb läuft sie abgeschottet von der App und deinen Dateien.

![Eine Antwort, die erklärt, wie BM25 ein Dokument bewertet: die Formel wie in einem Lehrbuch dargestellt, ein Flussdiagramm einer Suchpipeline von der Anfrage bis zu den besten zehn Ergebnissen und eine kleine Grafik mit einem Schieberegler darunter.](/img/blog/dynamic-uis/more-maths.webp "Eine Formel, ein Diagramm und eine kleine interaktive Grafik in einer Antwort. Der Schieberegler bewegt die Kurve.")

## Der Rest der Sitzung

Antworten sind die eine Hälfte einer Sitzung. Die andere Hälfte ist die Arbeit, und du kannst sie mitverfolgen, während sie geschieht.

<!-- figure: session -->

Genauso viel Sorgfalt steckt darin, wie du lesen kannst, was ein Agent erstellt hat:

<!-- figure: more -->

- **Dokumente öffnen sich neben der Unterhaltung.** Wenn in einem Gesprächsschritt ein einzelnes Dokument erstellt oder geändert wird, etwa ein Bericht, eine Tabelle oder eine Seite, öffnet es sich auf einem breiten Bildschirm neben der Unterhaltung, während es geschrieben wird. Schließt du es, bleibt es geschlossen, bis der Agent erneut daran schreibt.
- **Der Zoom gehört zur Unterhaltung.** <kbd>Ctrl</kbd> mit <kbd>+</kbd> und <kbd>−</kbd> (<kbd>⌘</kbd> auf einem Mac) oder das Zusammenziehen oder Spreizen der Finger auf dem Trackpad vergrößert oder verkleinert Text, Code, Karten und Bilder von 67% bis 200%, während die Seitenleiste und das Nachrichtenfeld bleiben, wie sie sind.
- **Tabellen, Code und Diagramme lassen sich im Vollbild öffnen**, wo du ebenfalls zoomen und den Ausschnitt durch Ziehen verschieben kannst.
- **Jede Änderung ist ein Diff.** Unter einer Antwort werden die im Gesprächsschritt geänderten Dateien mit den hinzugefügten und entfernten Zeilen aufgelistet. Klicke auf eine davon, um genau zu sehen, was sich geändert hat.

## Probier es aus

Drücke <kbd>Ctrl</kbd> <kbd>K</kbd> und gib **Antwort-UIs** ein, um für jede Karte ein Beispiel zu sehen. Mit der Wiedergabetaste siehst du, wie sich die Karte im Verlauf einer Antwort füllt. Eine weitere Schaltfläche zeigt die Daten dahinter.

Dann frag einfach. Du musst keine Karte benennen. Stell die Frage, und die Antwort nimmt ihre Form an. Wenn du lieber reinen Text möchtest, sag es in deiner Nachricht oder einmal in deinen [Richtlinien](/docs/guidelines), und jeder Agent hält sich daran.

[Die Anleitung zu Sitzungen](/docs/sessions#answer-uis-cards-charts-and-maps-in-replies) beschreibt alles, was eine Karte kann, und [Lerne Hydor kennen](/blog/meet-hydor) ist der richtige Einstieg, wenn du neu hier bist. Hydor ist nach Wasser benannt, das die Form dessen annimmt, was es aufnimmt. Eine Antwort sollte dasselbe tun.
