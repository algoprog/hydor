---
title: Lerne Hydor kennen: ein Zuhause für deine KI-Agenten
description: Nutze Claude Code und Codex mit deinen bisherigen Abos. Lass deine Agenten Projektnotizen gemeinsam nutzen und verfolge ihre Arbeit auf dem Smartphone.
date: 2026-10-30
tags: Produkt, Einführung
cover: /img/blog/meet-hydor/cover.webp
coverAlt: Das Hydor-Ω aus klarem Wasser über einem dunklen Becken.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Claude Code läuft in einem Terminal, Codex in einem anderen. Die Unterhaltung, in der du das Projekt erklärt hast, ist in einem Browser-Tab offen. Den Agenten zu wechseln dauert eine Sekunde. Dann erklärst du das Projekt wieder von vorn.

Hydor gibt ihnen ein gemeinsames Zuhause. Nutze Claude Code mit deinem Claude-Abo, Codex mit deinem ChatGPT-Abo oder ein anderes Modell mit deinem eigenen Key. Die Agenten teilen sich ein Memory, bitten dich alle an derselben Stelle um Erlaubnis und sind auch auf deinem Smartphone erreichbar. Hydor ist kostenlos und Open Source. Es läuft auf einem Mac, einem Windows-PC, einem Linux-Computer oder einem gemieteten Server.

Der Name kommt von ὕδωρ, dem altgriechischen Wort für Wasser. Wasser nimmt die Form seines Gefäßes an. Im Ω des Logos siehst du dieses Wasser.

## Ein Zuhause für viele Agenten

Ein Agent ist ein Programm, das eine Aufgabe für dich bearbeitet: Es liest und schreibt Dateien, führt Befehle aus, durchsucht das Web und sagt dir, was es getan hat. Hydor führt mehrere Arten nebeneinander aus:

- **Claude Code und Codex**, die offiziellen Programme, mit den Abos, für die du bereits bezahlst. Melde dich mit einem Claude-Abo (Pro, Max oder Team) oder einem ChatGPT-Abo (Plus, Pro, Business oder Enterprise) an, und Hydor nutzt es, um sie auszuführen.
- **Andere Agenten** wie Gemini CLI sowie alle, die das Agent Client Protocol unterstützen, einen gemeinsamen Standard für die Kommunikation zwischen Apps und Coding-Agenten: OpenCode, Qwen Code, Goose, Kimi CLI und Auggie.
- **Custom**, Hydors eigener Agent, der jedem Modell dieselben Werkzeuge gibt: über OpenRouter, über Ollama oder über vLLM auf deiner eigenen Grafikkarte.

Jedes Gespräch mit einem Agenten ist eine Sitzung. Wenn du eine startest, wählst du den Agenten und das Modell aus. Du kannst ein Gespräch später an einen anderen Agenten übergeben. An deiner Arbeitsweise ändert sich nichts, wenn der Agent wechselt.

<!-- figure: home -->

## Eine Anfrage von Anfang bis Ende

„Seit der Änderung von gestern schlagen die Checkout-Tests fehl. Finde heraus, warum, und behebe den Fehler.“

So lautet die Anfrage in der Demo unten. Bevor der Agent loslegt, gibt ihm Hydor die passenden Projektnotizen mit, darunter die Anleitung zum Ausführen der Tests. Du kannst dem Agenten in die Datei `total.ts` folgen und genau sehen, welche Zeilen er geändert hat. Um alle Tests auszuführen, braucht er hier deine Erlaubnis. Auf der Karte hast du die Wahl zwischen **Erlauben**, **Immer erlauben** und **Ablehnen**. Während der Agent arbeitet, kannst du eine Anmerkung hinzufügen oder zu einer beliebigen Nachricht zurückgehen und von dort aus neu ansetzen, mitsamt den Dateien.

Die Antwort erklärt den Fehler. Der Rabatt muss abgezogen werden, bevor die Steuer berechnet wird. Ein Diagramm zeigt, wie die Zahl der fehlgeschlagenen Tests von zwei auf null sinkt. Hydor speichert die Unterhaltung, den Diff und das, was der Agent gelernt hat, zusammen in deinem Projekt. Bist du schon unterwegs, bekommst du das Ergebnis auf dein Smartphone.

<!-- figure: request -->

![Eine Sitzung, in der fehlschlagende Checkout-Tests repariert werden: die Schritte in einfachen Worten, eine bearbeitete Datei samt Anzahl der Änderungen und eine Karte, die mit Erlauben, Immer erlauben und Ablehnen um Erlaubnis zum Ausführen der Testsuite bittet.](/img/app-session.webp "Eine echte Sitzung in Hydor: die Schritte, eine bearbeitete Datei und die Karte, die nachfragt, bevor ein Befehl ausgeführt wird.")

## Ein Memory für jeden Agenten

Sag einem Agenten, dass du dich vegetarisch ernährst. Sag ihm auch, dass dein Shop Stripe nutzt. Die erste Information ist wichtig, wenn du eine Reise planst. Die zweite gehört zum Shop. Hydor speichert ein persönliches Profil und für jedes Projekt eigene Notizen. Alle Agenten haben Zugriff darauf. Für jede Anfrage sucht Hydor anhand von Wörtern und ihrer Bedeutung die passenden Notizen heraus.

Du kannst jede Notiz ansehen, bearbeiten oder rückgängig machen. Die Suche nach Bedeutung läuft auf deinem eigenen Computer, und die Notizen bleiben dort. Deine Richtlinien funktionieren genauso: einmal aufgeschrieben, von jedem Agenten befolgt.

[Wie Hydor sich Dinge merkt](/blog/how-hydor-remembers) geht ins Detail: wie Notizen geschrieben werden, wie sie gefunden werden und was ein Agent erhält. Die [Anleitung zum Memory](/docs/memory) erklärt die Einstellungen.

## Hilfe bei allem, nicht nur beim Programmieren

Wenn du programmierst, hast du neben dem Agenten ein Terminal, deine Dateien, Git und für jede Änderung einen Diff. Du kannst Hydor auch ohne Programmierkenntnisse nutzen. Starte eine Sitzung als Forscher, Schriftsteller, Nachhilfelehrer, Planer oder Analyst und beschreibe dein Anliegen in einfachen Worten. Der Agent durchsucht und liest das Web, nennt die verwendeten Seiten als Quellen und liefert dir bei Bedarf eine Tabelle oder ein Dokument.

Ein paar Dinge, die du kennen solltest:

- **Antworten als Karten.** Wenn eine Karte verständlicher ist als ein Absatz, bekommst du eine: Diagramme, Karten, Tabellen, Quizze und kleine Werkzeuge, 232 Arten. Hefte die Karten, die du behalten möchtest, an ein **Board**, und ein Agent kann jede davon nach einem Zeitplan aktuell halten. [Dynamische UIs](/blog/dynamic-uis) zeigt sie im Einsatz.
- **Apps.** Für Aufgaben, die du häufig erledigst, etwa eine Reise planen, Produkte vergleichen oder ein Quiz erstellen, stellt dir eine App ein paar Fragen und öffnet die Antwort in einer eigenen Ansicht mit Karten, Diagrammen und Bildern. Hydor bringt 45 fertige Apps mit. Beschreibe eine eigene Aufgabe, und ein Agent entwirft dafür eine App. Du kannst den Entwurf ändern, bevor der Agent mit der Umsetzung beginnt.
- **Dokumente, die dir bleiben.** Seiten, Folien, Dokumente, Tabellen und LaTeX, direkt in der App bearbeitet und als PDF, Word, PowerPoint oder Excel exportiert. Auch mit KI erstellte Bilder, Videos, Musik und Sprechertexte werden im Projekt aufbewahrt.
- **Tiefgehende Recherche.** Mehrere Such- und Leserunden, an deren Ende ein Bericht mit Quellen steht.
- **Ein Browser, bei dem du zuschauen kannst.** Agenten können in einem Browser arbeiten, während du zusiehst, und du kannst übernehmen, um dich anzumelden oder zu bezahlen. In den Desktop-Apps hat Hydor einen eigenen Browser mit Tabs und Werbeblocker.

<!-- figure: tour -->

Jeder Tab oben zeigt einen echten Screenshot der App im dunklen Design. Die [Anleitung](/docs/) hat für jeden Bereich eine eigene Seite.

## Arbeit, die von selbst läuft

Ein Agent muss nicht darauf warten, dass du die App öffnest.

Eine **geplante Aufgabe** kann einmalig, in regelmäßigen Abständen oder bei einer Änderung laufen. Hydor kann eine Webseite, einen Feed, einen Wert, einen Ordner, die Ausgabe eines Befehls oder einen Posteingang überwachen, ohne dafür Modell-Tokens zu verbrauchen. Erst wenn sich etwas ändert, wird der Agent aktiv. Auch ein Webhook kann eine Aufgabe auslösen. War dein Computer ausgeschaltet, holt Hydor die Aufgabe bei der nächsten Gelegenheit nach. Die [Anleitung zu Aufgaben](/docs/tasks) erklärt die Optionen.

Mit einem **Ziel** arbeitet ein Agent über mehrere Runden hinweg an einer Aufgabe. Zuerst vereinbarst du mit ihm die Prüfungen. Je nach Prüfung muss ein Befehl erfolgreich durchlaufen, ein Messwert ein bestimmtes Niveau erreichen oder ein Prüfer eine Aussage bestätigen. Auch deine Zustimmung zum Ergebnis kann eine Bedingung sein. Hydor führt die Prüfungen nach jeder Runde aus. Du legst die Limits für Zeit, Kosten und Rundenzahl fest (standardmäßig 30 Runden). Die [Anleitung zu Zielen](/docs/goals) erklärt die Einrichtung. In [Ziele und Schwärme](/blog/goals-and-swarms) erfährst du, wie ein Team von Agenten gemeinsam auf ein Ziel hinarbeitet.

Für Forschende gibt es **Experimente**. Diese Trainings- und Evaluationsläufe warten auf eine freie GPU und laufen dann selbstständig. Hydor speichert für jeden Lauf den Code, die Einstellungen, das Protokoll und die Metriken. Du bekommst Live-Diagramme, systematische Durchläufe mit verschiedenen Einstellungen und eine Ergebnistabelle mit Signifikanztests, die du für dein Paper als LaTeX exportieren kannst. Agenten können Läufe für dich starten und überwachen. Siehe [Experimente](/docs/experiments).

## Auf deinem Smartphone

Hydor funktioniert in jedem Browser, auch auf deinem Smartphone. Füge es zum Startbildschirm hinzu, und es öffnet sich wie eine App mit Benachrichtigungen. Für eine private Verbindung über Tailscale gehst du zu **Einstellungen → App → Auf deinem Smartphone nutzen** und scannst den QR-Code. Die Anleitung zum [Fernzugriff](/docs/remote-access) beschreibt weitere Möglichkeiten, etwa einen eigenen Tunnel.

Deine Sitzungen laufen weiter, wenn du den Tab schließt. Du bekommst eine Benachrichtigung, wenn eine Sitzung fertig ist, fehlschlägt oder deine Antwort braucht. Wenn dein Browser es unterstützt, kannst du direkt in der Benachrichtigung auf **Genehmigen** oder **Ablehnen** tippen. Ein gemeinsamer Posteingang sammelt Anfragen aus allen Sitzungen, Aufgaben und Computern. Du kannst zwischen Computern wechseln, mit einem Agenten sprechen, dir seine Antworten anhören oder ihm über Telegram, Discord oder Slack schreiben.

<!-- figure: phone -->

## Wörter schon beim Tippen

Während du schreibst, erscheint der Rest des Wortes grau hinter dem Cursor und das nächste Wort noch blasser. Mit <kbd>Tab</kbd> übernimmst du den Vorschlag. Das funktioniert im Nachrichtenfeld, in Dokumenten und in Notizen, in jeder Sprache, in der du schreibst.

Ein kleines Modell auf deinem Computer lernt, wie du schreibst, und schlägt dir lokal Wörter vor. Es sendet keine Tastatureingaben an einen Server. Die Vorschläge sind standardmäßig aktiviert und lassen sich mit einem Schalter ausschalten. Wie das Modell funktioniert, erfährst du in [Wortvorschläge, die deinen Computer nie verlassen](/blog/on-device-word-suggestions).

## Deins: dein Computer, deine Abos, deine Daten

Hydor ist kein Dienst, für den du dich registrierst. Es ist eine App, die dort läuft, wo du es möchtest, mit der KI, die du auswählst.

- **Es läuft dort, wo du bist.** Deine Sitzungen, Dateien, dein Memory und deine Schlüssel bleiben auf dem Computer, auf dem Hydor läuft, nicht in einer Hydor-Cloud.
- **Es nutzt, wofür du bezahlst.** Hydor selbst ist kostenlos. Die KI, die es nutzt, bringst du mit: ein Abo, für das du bereits bezahlst, API-Schlüssel, Modelle, die du nach Nutzung bezahlst, oder kostenlose Modelle auf deinem eigenen Computer.
- **Schlüssel bleiben verborgen.** Passwörter und Schlüssel liegen in einem verschlüsselten Tresor. Agenten verwenden sie über ihren Namen und nur auf den Websites, die du erlaubst.
- **Keine Telemetrie.** Keine Nutzungsanalysen, keine Absturzberichte, kein Konto bei uns und keine Installations-ID. Deine Gespräche gehen nur an das Modell, das du ausgewählt hast. Die wenigen anderen Verbindungen, die Hydor herstellt, etwa für Update-Prüfungen, Preis- und Modelllisten, einmalige Downloads und die von deinen Agenten angeforderten Suchen, sind in [Was deinen Computer verlässt](/docs/privacy) für jeden Host einzeln aufgeführt, zusammen mit einer Anleitung, wie du jede davon abschaltest. Für Arbeit, die den Computer nicht verlassen darf, läuft eine vertrauliche Sitzung mit einem Modell auf deinem Computer und sendet nichts nach außen.
- **Open Source.** Hydor steht unter der GNU AGPL 3.0: Du kannst jede Zeile lesen und ändern, was du möchtest. Wer eine veränderte Version weitergibt oder für andere betreibt, gibt auch seine Änderungen weiter. Der Code liegt auf [GitHub](https://github.com/algoprog/hydor).

<!-- figure: plans -->

Hydor ist ein unabhängiges Projekt, das weder mit Anthropic noch mit OpenAI verbunden ist und von beiden auch nicht offiziell unterstützt wird. Es führt ihre offiziellen Kommandozeilenwerkzeuge aus, bei denen du mit deinem eigenen Konto angemeldet bist.

## Erste Schritte

Lade die App für [Mac, Windows oder Linux](/#download) herunter. Sie bringt alles mit, was sie braucht, und hält sich selbst aktuell. Installiere unter Windows auch [Git for Windows](https://git-scm.com/download/win), da Agenten darin ihre Befehle ausführen. Die [Installationsanleitung](/docs/install) beschreibt auch das Docker-Image und das Installationsprogramm für Linux-Server. Eine kurze Einführung hilft dir, deine Abos oder Modelle einzurichten.

Neben deinem Abo kannst du auch deinen Chatverlauf aus ChatGPT oder Claude mitbringen. Fordere einen Datenexport an und füge die Datei unter **Einstellungen → Fähigkeiten → Memory → Importieren…** hinzu. Hydor schlägt dir anhand deiner benutzerdefinierten Anweisungen, gespeicherten Erinnerungen und Nachrichten Notizen vor. Antworten und Anhänge überspringt es. Du wählst aus, was du behalten möchtest. Hier erfährst du, [wie der Import funktioniert](/docs/memory#bring-in-from-other-assistants) und [wie Hydor im Vergleich zu den beiden Apps abschneidet](/compare/chatgpt-and-claude).

Schau dir dann die zweiminütige Tour an, um diese Funktionen in Aktion zu sehen.

<!-- figure: film -->

Alles, was die App kann, steht unter [Funktionen](/docs/features), und [So funktioniert es](/docs/how-it-works) erklärt, wie sie aufgebaut ist. Fragen und Fehlerberichte kannst du auf [GitHub](https://github.com/algoprog/hydor/issues) einreichen.
