---
title: Dynamische UIs: Antworten, die du nutzen und nicht nur lesen kannst
description: Die Agenten von Hydor antworten mit 232 vorgefertigten Karten, Diagrammen, Landkarten und kleinen Werkzeugen, die sich aufbauen, während die Antwort eintrifft. Was sie sind, wie ein Agent eine davon auswählt, was du darin tun kannst und was dir eine Sitzung sonst noch zeigt, während ein Agent arbeitet.
date: 2026-11-07
tags: Produkt, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Ein Strom leuchtend türkisfarbenen Wassers ergießt sich über einen dunklen Spiegelboden und füllt die darauf stehenden Formen aus klarem Glas: die Balken eines Diagramms, eine Kartenmarkierung, einen Ring und ein kleines Raster, in denen das Wasser jeweils auf einer eigenen Höhe steht.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Frag einen Chatbot, welchen Saugroboter du kaufen sollst, und du bekommst einen Aufsatz. Die Antwort steckt irgendwo darin: ein Preis im zweiten Absatz, die Akkulaufzeit im vierten, die Empfehlung am Ende. Aber du hast nie nach einem Aufsatz gefragt. Sondern nach einer Tabelle, ein paar Zahlen und einer Entscheidung.

Bei den meisten Fragen ist das so. Bei einer Reise sind es eine Karte und eine Liste der Reisetage. Bei einem Rezept Mengenangaben und Schritte mit Zeitangaben. Beim Lernen für eine Prüfung brauchst du Fragen zum Beantworten, keine Zusammenfassung zum Lesen. Im Chat bekommt all das dieselbe Form, eine Textspalte, weil Text das ist, was ein Modell schreibt.

Die Agenten von Hydor antworten in der Form, die zur Antwort passt. Wo es in einer Antwort etwas anzusehen, zu vergleichen, auszuwählen, zu befolgen, auszuprobieren oder zu üben gibt, zeigt der Agent diesen Teil in einer kleinen, dafür gemachten Oberfläche: einen Vergleich, in dem der beste Wert jeder Zeile markiert ist, eine Karte mit nummerierten Markierungen, ein Rezept, dessen Mengen sich nach der Portionszahl richten, Übungsaufgaben, die du direkt dort beantwortest. Die App nennt sie Antwort-UIs, und es gibt 232 davon. Sie bauen sich auf, während die Antwort noch eintrifft, und die meisten reagieren, wenn du sie antippst.

Dieser Beitrag zeigt, wie sie funktionieren und was sie verändern, und führt dich dann durch alles Weitere, was dir eine Sitzung zeigt. Jedes Bild und jeder Clip darin zeigt die App selbst im dunklen Design: eine Demo-Version mit den Sitzungen einer erfundenen Person und die Beispiele aus der Galerie der App.

## Eine Frage, zwei Antworten

Hier ist die Frage nach dem Saugroboter, zweimal mit denselben Fakten beantwortet. Einmal als reiner Text, den du bekommst, wenn du es in deinen Richtlinien so vorgibst. Einmal auf die übliche Art.

<!-- figure: versus -->

Der zweiten Antwort wurde nichts hinzugefügt. Geändert hat sich, wie viel Arbeit sie dir überlässt. In der reinen Textantwort liest du jede Zelle der Tabelle, um den besten Wert jeder Zeile zu finden. In der Karte sind die besten Werte markiert, und die Empfehlung hat ihre eigene Spalte. Weiter unten in der Antwort, unterhalb des gezeigten Ausschnitts, passiert dasselbe noch zweimal: Die vier wichtigen Zahlen werden zu Kacheln, die groß genug sind, um sie auf einen Blick zu erfassen. Und die laufenden Kosten, ein Absatz mit neun Dollarbeträgen, werden zu drei Balken.

Beachte, was nicht zu einer Karte geworden ist: der erste Satz, der sagt, welchen du kaufen solltest und warum. Agenten sind angewiesen, die Begründung, die Ratschläge und die Einschränkungen in eigenen Worten zu formulieren und Gespräche, kurze Antworten und Codeänderungen als Text zu belassen. Eine Karte ist für den Teil einer Antwort gedacht, den du dir sonst im Kopf selbst zusammenbauen müsstest.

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

Den Rest erledigt die App. Sie weiß bereits, wie ein Vergleich dargestellt wird, also muss der Block nur angeben, was verglichen wird. Und sie zeichnet ihn, während die Antwort eintrifft: Die Karte erscheint, sobald ihre ersten Werte da sind, und füllt sich, während der Rest ankommt. So liest du schon die heutige Wettervorhersage, während der Agent noch das Ende der Woche schreibt.

<!-- figure: stream -->

Vorgefertigte UIs, die mit Daten gefüllt werden, statt eines Modells, das jedes Mal eine neue Oberfläche schreibt, bringen drei Vorteile:

- **Geschwindigkeit.** Die Datenmenge für eine Karte ist klein. Die Beispiele in der Galerie der App liegen im Median bei etwa 1,200 Zeichen, die in wenigen Sekunden geschrieben sind. Eine Seite aus HTML, Stilen und Skripten für dieselbe Karte wäre um ein Mehrfaches länger, und du müsstest auf alles warten.
- **Jedes Mal dasselbe Aussehen.** Ein Vergleich bleibt derselbe Vergleich, egal ob Claude Code, Codex oder ein Modell auf deinem eigenen Computer seine Daten geschrieben hat. Er folgt dem hellen oder dunklen Design der App und passt auf ein Smartphone. Du lernst einmal, wo alles ist.
- **Nichts, was das Modell geschrieben hat, muss ausgeführt werden.** Eine Karte ist der eigene Code der App, der Daten darstellt. Der Block wird gelesen, niemals ausgeführt.

Es gibt zu viele UIs, um sie einem Agenten vorab alle zu beschreiben: Schon die Liste allein würde Platz in seinem Kontext belegen, den deine Arbeit braucht. Also schlägt der Agent sie nach. In einem einzigen Aufruf nennt er diejenigen, die er bereits kennt, und beschreibt die anderen Teile seiner Antwort mit wenigen Worten, etwa „Restaurants auf einer Karte“ oder „eine Packliste“. Zurück bekommt er die wenigen passenden UIs, jeweils mit den Daten, die sie erwarten, und einem Beispiel. Die Suche berücksichtigt Wörter und Bedeutung und führt beide Ranglisten zusammen – dieselbe hybride Suche, die [deine Memory-Notizen findet](/blog/how-hydor-remembers#how-notes-are-found).

## 232 davon, für die meisten Arten von Fragen

<div class="stats"><div class="stat"><b data-count-to="232">232</b><span>Antwort-UIs</span></div><div class="stat"><b data-count-to="15">15</b><span>Gruppen, von Rezepten bis Code</span></div><div class="stat"><b data-count-to="1">1</b><span>Abfrage, um die passenden zu finden</span></div></div>

Sie decken Zusammenfassungen, Vergleichen und Entscheiden, Einkaufen, Orte und Reisen, Essen und Fitness, Zeit und Planung, Arbeit und Geschäft, Zahlen und Diagramme, Geld, Lernen, Wissenschaft und den Himmel, Medien und Veranstaltungen, Menschen und Sport, Schreiben und Code ab. Hier sind fünf davon, jeweils mit einer typischen Anfrage, die sie hervorruft:

<!-- figure: kinds -->

Eine Antwort kann mehrere enthalten, eine für jeden ihrer Teile: den Reiseplan, das Wetter und eine Packliste. Du kannst auch mit einfachen Worten danach fragen: „Vergleiche sie in einer Tabelle“, „Zeig sie auf einer Karte“, „Frag mich dazu ab“, „Markiere in meinem Aufsatz, was ich verbessern sollte“.

Alles, was eine Karte nennt und was du vielleicht öffnen möchtest, etwa einen Ort, ein Produkt, einen wissenschaftlichen Artikel oder ein Buch, ist mit einer eigenen Seite verlinkt. Ein kleines ↗ daneben macht den Link auch auf einem Smartphone erkennbar.

## Karten, die du benutzt

Eine Tabelle im Chat ist fertig, sobald sie geschrieben ist. Um sie anders sortiert zu sehen, fragst du erneut, wartest erneut und bezahlst erneut für die Tokens. Eine Karte funktioniert auch nach dem Eintreffen weiter.

<!-- figure: use -->

Sortiere und filtere eine Tabelle. Wechsle von einem Diagramm zu seinen Zahlen. Hake eine Checkliste ab, starte die Timer eines Rezepts, drehe Lernkarten um. Passe per Ziehen die Gewichtungen einer Entscheidung an und beobachte, wie sich die Rangfolge ändert, oder verschiebe die Regler eines Diagramms, bis die Kurve passt. Nichts davon geht zurück an das Modell. Es passiert direkt auf der Seite, sofort, und was du abgehakt oder beantwortet hast, ist noch da, wenn du auf diesem Gerät zur Unterhaltung zurückkehrst.

Manche Karten antworten dem Agenten für dich. Wähle eine Option aus, und **Meine Auswahl senden** verschickt sie als deine nächste Nachricht, als hättest du sie eingetippt. Ein Quiz sendet deinen Punktestand, Übungsaufgaben senden deine Ergebnisse, und **Weiterführende Fragen** am Ende einer Antwort sind die wahrscheinlichen nächsten Fragen, als Schaltflächen.

Einige gehen weiter, als du es von einer Karte vielleicht erwarten würdest:

- **Übungsaufgaben** prüfen deine Eingabe sofort (eine Zahl innerhalb einer Toleranz, Wörter ohne Beachtung der Groß- und Kleinschreibung), geben einen Hinweis nach dem anderen und zeigen dann den Lösungsweg.
- **Ein Code-Playground** führt JavaScript, Python oder eine kleine Webseite direkt dort aus, von der App abgeschottet. **Meinen Code senden** übergibt deine Version an den Agenten.
- **Ein schrittweise ausgeführtes Programm** zeigt die aktuelle Zeile, seine Variablen und seine bisherigen Ausgaben und kann dich zuerst auffordern, die Ausgabe vorherzusagen.
- **Ein Faktencheck** geht Behauptungen einzeln durch, jeweils mit einer Bewertung, den Belegen dafür und dagegen sowie den Quellen.
- **Kommentierter Text** markiert Stellen in deinen eigenen Texten: Tippe auf eine Passage, um den Hinweis und den Änderungsvorschlag dazu zu sehen, und wechsle dann zwischen dem Original und dem korrigierten Text.

## Karten, die deine Daten lesen

Eine Karte muss ihre Zahlen nicht selbst enthalten. Eine Tabelle, ein Diagramm, Kennzahlen, eine Rangliste, ein Histogramm oder Werte auf einer Landkarte können sie aus einer deiner [Tabellen](/docs/library#spreadsheets) oder aus einer CSV- oder JSON-Datei im Ordner der Unterhaltung lesen und selbst summieren, gruppieren, filtern und sortieren. Der Agent schreibt, wo die Daten liegen und was davon gezeigt werden soll, nicht die Zahlen selbst. So wird unterwegs nichts erneut abgetippt.

Eine Zeile unter einer solchen Karte sagt, woher ihre Zahlen stammen und wann sie gelesen wurden. **Erneut lesen** liest sie noch einmal ein, und wenn du die Tabelle speicherst, wird die Karte neu gezeichnet.

## Behalte die wichtigen Karten

Fahre mit dem Mauszeiger über eine Karte oder wähle sie per Tastatur an, und in ihrer Ecke erscheint eine kleine Leiste: **Daten anzeigen**, **Als Text kopieren** und **Vollbild**. Unter **…** erhältst du mit **Als Bild speichern** eine PNG-Datei der Karte für eine Folie oder eine Nachricht. **An ein Board anheften** bewahrt eine Kopie auf einem eigenen [Board](/docs/library#boards) neben anderen Karten auf.

![Ein Board namens The shop this week: vier Kacheln mit dem Umsatz, den Bestellungen, der Conversion und den Retouren der Woche, ein aus einer Sitzung angeheftetes Diagramm der Umsätze nach Tagen und eine Wettervorhersage. Zwei der Karten zeigen, wann sie zuletzt aktualisiert wurden und was das gekostet hat.](/img/app-boards.webp "Ein Board mit angehefteten Karten aus Antworten. Die Zahlen und die Vorhersage halten sich selbst aktuell.")

Eine angeheftete Karte kann sich selbst aktuell halten. Mit **Aktuell halten…** stellt ein Agent die Frage der Karte jede Stunde, jeden Tag oder jede Woche erneut, nachdem du erfahren hast, was eine Aktualisierung kostet. So sind die Zahlen der Woche oder die Vorhersage immer aktuell, wenn du nachsiehst. Und unter einer Antwort mit Karten macht **Noch einmal ausführen…** aus dem Gesprächsschritt eine [App](/docs/apps), deren Antwort aus diesen Karten besteht, oder eine geplante Aufgabe.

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

Jede Antwort-UI ist mit einem Beispiel in der App zu finden. Drücke <kbd>Ctrl</kbd> <kbd>K</kbd> und tippe **Antwort-UIs** ein: Jede hat eine Wiedergabetaste, die zeigt, wie sie wie in einer Antwort nach und nach eintrifft, und eine Schaltfläche für die Daten dahinter.

Dann frag einfach. Du musst keine Karte benennen. Stell die Frage, und die Antwort nimmt ihre Form an. Wenn du lieber reinen Text möchtest, sag es in deiner Nachricht oder einmal in deinen [Richtlinien](/docs/guidelines), und jeder Agent hält sich daran.

[Die Anleitung zu Sitzungen](/docs/sessions#answer-uis-cards-charts-and-maps-in-replies) beschreibt alles, was eine Karte kann, und [Lerne Hydor kennen](/blog/meet-hydor) ist der richtige Einstieg, wenn du neu hier bist. Hydor ist nach Wasser benannt, das die Form dessen annimmt, was es aufnimmt. Eine Antwort sollte dasselbe tun.
