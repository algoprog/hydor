---
title: Lerne Hydor kennen: ein Zuhause für deine KI-Agenten
description: Was Hydor ist, wie ein Tag damit aussieht und wie du loslegst: Claude Code, Codex oder jedes beliebige Modell auf deinem eigenen Computer, mit den Abos, für die du bereits bezahlst, einem Memory für alle und jeder Sitzung auf deinem Smartphone.
date: 2026-10-30
tags: Produkt, Einführung
cover: /img/blog/meet-hydor/cover.webp
coverAlt: Ein leuchtender Bogen aus klarem Wasser in Form des Ω aus Hydors Logo steht auf einem dunklen, spiegelnden Boden, während dünne Ströme aus korallenrotem, lavendelfarbenem, blauem, grünem und bernsteinfarbenem Licht hineinfließen.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Wenn du jeden Tag KI-Agenten nutzt, kennst du das Durcheinander. Claude Code läuft in einem Terminal, Codex in einem anderen, eine Chat-App in einem Browser-Tab. Jeder hat sein eigenes Memory oder gar keines, also erklärst du jedes Mal wieder alles von vorn. Jeder läuft mit seinem eigenen Abo. Und wenn du deinen Schreibtisch verlässt, bleibt die Arbeit entweder liegen oder läuft weiter, ohne dass du sie im Blick hast.

Hydor gibt ihnen ein gemeinsames Zuhause. Es ist kostenlos und Open Source und läuft auf deinem eigenen Computer: einem Mac, einem Windows-PC, einem Linux-Computer oder einem gemieteten Server. Es führt die Agenten und Modelle aus, die du bereits nutzt, mit den Abos und Schlüsseln, die du schon hast. Dann gibt es allen dasselbe Memory, dieselbe Möglichkeit, dich um Erlaubnis zu bitten, und dieselbe App auf deinem Smartphone.

Der Name ist *ὕδωρ*, altgriechisch für „Wasser“: Es nimmt die Form dessen an, was es umgibt. Das Ω im Logo ist dieses Wasser.

## Ein Zuhause für viele Agenten

Ein Agent ist ein Programm, das eine Aufgabe für dich bearbeitet: Es liest und schreibt Dateien, führt Befehle aus, durchsucht das Web und sagt dir, was es getan hat. Hydor führt mehrere Arten nebeneinander aus:

- **Claude Code und Codex**, die offiziellen Programme, mit den Abos, für die du bereits bezahlst. Melde dich mit einem Claude-Abo (Pro, Max oder Team) oder einem ChatGPT-Abo (Plus, Pro, Business oder Enterprise) an, und Hydor nutzt es, um sie auszuführen.
- **Andere Agenten** wie Gemini CLI sowie alle, die das Agent Client Protocol unterstützen, einen gemeinsamen Standard für die Kommunikation zwischen Apps und Coding-Agenten: OpenCode, Qwen Code, Goose, Kimi CLI und Auggie.
- **Custom**, Hydors eigener Agent, der jedem Modell dieselben Werkzeuge gibt: über OpenRouter, über Ollama oder über vLLM auf deiner eigenen Grafikkarte.

Jedes Gespräch mit einem Agenten ist eine Sitzung. Wenn du eine startest, wählst du den Agenten und das Modell aus. Du kannst ein Gespräch später an einen anderen Agenten übergeben. An deiner Arbeitsweise ändert sich nichts, wenn der Agent wechselt.

<!-- figure: home -->

## Eine Anfrage von Anfang bis Ende

So sieht eine Anfrage aus, am Beispiel einer Aufgabe von Hydors eigener Startseite: Einige Checkout-Tests schlagen seit Kurzem fehl, und du möchtest das beheben.

Du beschreibst es in einfachen Worten, wie du es einem Kollegen schreiben würdest. Bevor der Agent loslegt, fügt Hydor die Notizen aus dem Memory hinzu, die für die Anfrage relevant sind. Dann arbeitet der Agent, und jeder Schritt wird in einfachen Worten angezeigt, während er passiert: was er gelesen hat, was er ausgeführt hat, welche Datei er bearbeitet hat, samt Anzahl der Änderungen. Wenn er einen Befehl ausführen möchte, fragt zuerst eine Karte nach, mit **Erlauben**, **Immer erlauben** und **Ablehnen**. Zu jeder Änderung gibt es einen Diff, und du kannst eine Anmerkung hinzufügen, während der Agent arbeitet. Wenn ein Schritt in die falsche Richtung geht, kannst du zu einer beliebigen Nachricht zurückgehen und neu ansetzen, mitsamt den Dateien.

Die Antwort kommt in der Form zurück, die am besten passt: als Satz, Tabelle, Diagramm oder Dokument. Alles bleibt im Projekt, dem Ordner, zu dem die Arbeit gehört, zusammen mit seinen Sitzungen, Dateien und seinem Memory. Wenn du deinen Schreibtisch verlassen hast, erreicht dich eine Benachrichtigung auf deinem Smartphone.

<!-- figure: request -->

![Eine Sitzung, in der fehlschlagende Checkout-Tests repariert werden: die Schritte in einfachen Worten, eine bearbeitete Datei samt Anzahl der Änderungen und eine Karte, die mit Erlauben, Immer erlauben und Ablehnen um Erlaubnis zum Ausführen der Testsuite bittet.](/img/app-session.webp "Eine echte Sitzung in Hydor: die Schritte, eine bearbeitete Datei und die Karte, die nachfragt, bevor ein Befehl ausgeführt wird.")

## Ein Memory für jeden Agenten

Die meisten Agenten merken sich Dinge über dich nach ihren eigenen Regeln oder gar nicht. Hydor führt ein gemeinsames Memory für alle. Darin liegen ein Profil von dir und Notizen zu deinen Projekten. Jede Sitzung beginnt mit den Notizen, die für deine Anfrage relevant sind, gefunden anhand ihrer Wörter und ihrer Bedeutung. Sag einem Agenten, dass du dich vegetarisch ernährst oder dass Zahlungen in deinem Shop über Stripe laufen, und ab dann weiß es jeder Agent.

Du kannst jede Notiz ansehen, bearbeiten oder rückgängig machen. Die Suche nach Bedeutung läuft auf deinem eigenen Computer, und die Notizen bleiben dort. Deine Richtlinien funktionieren genauso: einmal aufgeschrieben, von jedem Agenten befolgt.

[Wie Hydor sich Dinge merkt](/blog/how-hydor-remembers) geht ins Detail: wie Notizen geschrieben werden, wie sie gefunden werden und was ein Agent erhält. Die [Anleitung zum Memory](/docs/memory) erklärt die Einstellungen.

## Hilfe bei allem, nicht nur beim Programmieren

Wenn du programmierst, bietet Hydor alles, was du dafür brauchst: ein Terminal neben dem Agenten, Dateien, Git und jede Änderung als Diff. Aber du musst nicht programmieren, um es zu nutzen. Starte eine Sitzung als Researcher, Writer, Tutor, Planner oder Analyst und beschreibe dein Anliegen in einfachen Worten. Der Agent durchsucht und liest das Web, nennt die verwendeten Seiten als Quellen und liefert dir eine Tabelle oder ein Dokument, wenn das die passende Antwort ist.

Ein paar Dinge, die du kennen solltest:

- **Antworten als Karten.** Wenn eine Karte verständlicher ist als ein Absatz, bekommst du eine: Diagramme, Karten, Tabellen, Quizze und kleine Werkzeuge, 232 Arten. Hefte die Karten, die du behalten möchtest, an ein **Board**, und ein Agent kann jede davon nach einem Zeitplan aktuell halten. [Dynamische UIs](/blog/dynamic-uis) zeigt sie im Einsatz.
- **Apps.** Für eine Aufgabe, die du immer wieder erledigst, etwa eine Reiseplanung, einen Produktvergleich oder ein Quiz, stellt eine App ein paar Fragen und öffnet ihre Antwort in einer eigenen Ansicht mit Karten, Diagrammen und Bildern. Hydor bringt 45 fertige Apps mit. Du kannst auch eine Aufgabe beschreiben, und ein Agent baut dafür eine App: zuerst einen Entwurf, den du ändern kannst, bevor etwas umgesetzt wird.
- **Dokumente, die dir bleiben.** Seiten, Folien, Dokumente, Tabellen und LaTeX, direkt in der App bearbeitet und als PDF, Word, PowerPoint oder Excel exportiert. Auch mit KI erstellte Bilder, Videos, Musik und Sprechertexte werden im Projekt aufbewahrt.
- **Tiefgehende Recherche.** Mehrere Such- und Leserunden, an deren Ende ein Bericht mit Quellen steht.
- **Ein Browser, bei dem du zuschauen kannst.** Agenten können in einem Browser arbeiten, während du zusiehst, und du kannst übernehmen, um dich anzumelden oder zu bezahlen. In den Desktop-Apps hat Hydor einen eigenen Browser mit Tabs und Werbeblocker.

<!-- figure: tour -->

Jeder Tab oben zeigt einen echten Screenshot der App im dunklen Design. Die [Anleitung](/docs/) hat für jeden Bereich eine eigene Seite.

## Arbeit, die von selbst läuft

Ein Agent muss nicht darauf warten, dass du die App öffnest.

Eine **geplante Aufgabe** ist eine Anfrage mit einem Auslöser: zu einer bestimmten Tageszeit, alle paar Minuten oder Stunden, einmalig oder wenn sich etwas ändert. Eine Überwachungsfunktion kann eine Webseite, einen Feed, einen Wert, einen Ordner, die Ausgabe eines Befehls oder eine neue E-Mail prüfen und kommt dabei ohne Modell aus, sodass die Prüfungen keine Tokens kosten: Der Agent wird erst aktiv, wenn sich etwas geändert hat. Auch ein Webhook kann eine Aufgabe starten. War der Computer zu diesem Zeitpunkt ausgeschaltet, wird die Aufgabe bei der nächsten Gelegenheit ausgeführt. Die [Anleitung zu Aufgaben](/docs/tasks) enthält die vollständige Liste.

Ein **Ziel** ist für Arbeit gedacht, die viele Runden braucht. Du und der Agent legt zuerst fest, was „fertig“ bedeutet, als kurze Liste von Prüfungen: ein Befehl, der erfolgreich durchlaufen muss, ein Wert, der erreicht werden soll, eine Aussage, die ein Prüfer als zutreffend bewerten muss, oder etwas, das nur du bestätigen kannst. Nach jeder Runde führt die App selbst die Prüfungen aus und entscheidet, ob die Arbeit dem Ziel nähergekommen ist. Dass der Agent sagt, er sei fertig, ändert daran nichts: Nur die Prüfungen können ein Ziel abschließen. Du legst die Grenzen fest: Runden (30, wenn du es nicht änderst), Geld und Zeit. Die [Anleitung zu Zielen](/docs/goals) erklärt, wie das geht, und bei einem schwierigen Problem kann ein Ziel einen ganzen Schwarm von Agenten steuern: [Ziele und Schwärme](/blog/goals-and-swarms) erklärt, wie das funktioniert und was die diesjährigen Berichte über Agentenschwärme zeigen.

Für Forschende gibt es **Experimente**: Trainings- und Evaluationsläufe, die auf eine freie GPU warten, dann selbstständig laufen und aufbewahrt werden, samt Code, Einstellungen, Protokoll und Metriken. Du bekommst Live-Diagramme, systematische Durchläufe mit verschiedenen Einstellungen und eine Ergebnistabelle mit Signifikanztests für dein Paper, auch als LaTeX. Agenten können Läufe für dich starten und überwachen. Siehe [Experimente](/docs/experiments).

## Auf deinem Smartphone

Hydor funktioniert in jedem Browser, also auch auf deinem Smartphone. Füge es zum Startbildschirm hinzu, und es öffnet sich wie eine App, mit Benachrichtigungen. **Einstellungen → App → Auf deinem Smartphone nutzen** stellt über Tailscale eine private Verbindung her und zeigt einen QR-Code zum Scannen an; [Fernzugriff](/docs/remote-access) beschreibt weitere Möglichkeiten, etwa einen eigenen Tunnel.

Sitzungen laufen weiter, wenn du den Tab schließt. Du bekommst eine Benachrichtigung, wenn eine Sitzung fertig ist, fehlschlägt oder deine Antwort braucht. Bei einer einfachen Ja-oder-Nein-Frage stehen **Genehmigen** und **Ablehnen** direkt darin. Ein einziger Posteingang zeigt alles, was auf dich wartet, über Sitzungen, Aufgaben und Computer hinweg. Du kannst mit einem Agenten sprechen und dir seine Antworten anhören sowie deine anderen Computer hinzufügen, um zwischen ihnen zu wechseln. Du kannst deinen Agenten auch über Telegram, Discord oder Slack schreiben.

<!-- figure: phone -->

## Wörter schon beim Tippen

Während du schreibst, erscheint der Rest des Wortes grau hinter dem Cursor und das nächste Wort noch blasser. Mit <kbd>Tab</kbd> übernimmst du den Vorschlag. Das funktioniert im Nachrichtenfeld, in Dokumenten und in Notizen, in jeder Sprache, in der du schreibst.

Ein kleines Modell auf deinem eigenen Computer macht die Vorschläge und lernt, wie du schreibst. Nichts, was du tippst, verlässt deinen Computer. Die Funktion ist von Anfang an eingeschaltet und lässt sich mit einem einzigen Schalter ausschalten. [Wortvorschläge, die deinen Computer nie verlassen](/blog/on-device-word-suggestions) geht darauf ein, wie das Modell erstellt wird.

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

Lade die App für [Mac, Windows oder Linux](/#download) herunter; sie bringt alles mit, was sie braucht, und hält sich selbst aktuell. Installiere unter Windows auch [Git for Windows](https://git-scm.com/download/win), da Agenten darin ihre Befehle ausführen. Es gibt außerdem ein Docker-Image und ein Installationsprogramm für Linux-Server. Die [Installationsanleitung](/docs/install) enthält die Details. Anschließend richtest du in einer kurzen Einführung die Abos oder Modelle ein, die du nutzen möchtest.

Wenn du von ChatGPT oder Claude kommst, behalte dein Abo und bring mit, was sie über dich wissen. Fordere bei ihnen deinen Datenexport an und füge die Datei dann unter **Einstellungen → Fähigkeiten → Memory → Importieren…** hinzu. Hydor liest deine benutzerdefinierten Anweisungen oder dein Memory sowie das, was du in deinen Chats geschrieben hast, nicht die Antworten oder die angehängten Dateien, und schlägt Notizen vor. Du wählst aus, was du behalten möchtest. [So funktioniert es](/docs/memory#bring-in-from-other-assistants), und [so schneidet Hydor](/compare/chatgpt-and-claude) im Vergleich zu ihren Apps ab, mit Quellen, falls du sehen möchtest, wo die jeweiligen Stärken liegen.

Schau dir dann die zweiminütige Tour an, um diese Funktionen in Aktion zu sehen.

<!-- figure: film -->

Alles, was die App kann, steht unter [Funktionen](/docs/features), und [So funktioniert es](/docs/how-it-works) erklärt, wie sie aufgebaut ist. Fragen und Fehlerberichte kannst du auf [GitHub](https://github.com/algoprog/hydor/issues) einreichen.
