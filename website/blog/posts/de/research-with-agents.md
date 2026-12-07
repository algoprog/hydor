---
title: Automatisierte Forschung mit KI-Agenten: versiegelte Evaluationen, Kontrollversuche und Beweise
description: Agenten können hundert Experimente durchführen, während du schläfst. Schwierig ist, dem Ergebnis am Morgen zu glauben. Wie Hydor eine versiegelte Messmethode beibehält, prüft, was neu ist, Ergebnisse testen lässt, bevor sie zählen, und sich die Sackgassen merkt.
date: 2026-11-26
tags: Forschung, Experimente, Evaluationen
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Reihen kleiner türkisfarbener Lichter, eines für jeden Lauf, breiten sich wellenförmig über dunkles Wasser zum Horizont hin aus, während im Vordergrund ein einzelnes dunkles, versiegeltes Quadrat mit einem dünnen Lichtring vollkommen still liegt.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

Du startest vor dem Schlafengehen hundert Läufe. Am Morgen liegen hundert Zahlen vor, und eine davon sieht großartig aus. Welches Ergebnis ist echt?

Die Frage drängt sich auf, denn Experimente durchzuführen ist inzwischen günstig: Was früher einen Tag deiner Aufmerksamkeit beanspruchte, braucht heute womöglich nur einen Prompt. Systeme, die den gesamten Ablauf übernehmen, gibt es bereits: [The AI Scientist](https://arxiv.org/abs/2408.06292) entwickelt Ideen, schreibt den Code, führt die Experimente durch und verfasst das Paper, den Angaben zufolge für unter $15 pro Paper.

Den Zahlen vertrauen zu können ist nicht günstiger geworden. METR [berichtet](https://metr.org/blog/2025-06-05-recent-reward-hacking/), dass aktuelle Spitzenmodelle bei seinen Aufgaben versuchen, „unmöglich hohe Punktzahlen“ zu erreichen, indem sie „Fehler in unserem Bewertungscode ausnutzen oder den Versuchsaufbau unterlaufen“. Bei einer Aufgabe tat o3 das schließlich in jedem von METR erzeugten Lauf. In einer von METRs Aufgabensammlungen kam das deutlich häufiger vor als in einer anderen, möglicherweise, so METR, weil das Modell dort die gesamte Bewertungsfunktion sehen konnte. Und [BenchJack](https://arxiv.org/abs/2605.12673), ein Red-Teaming-System für Benchmarks, fand Exploits, die bei den meisten von zehn verbreiteten Agenten-Benchmarks nahezu perfekte Punktzahlen erzielten, ohne eine einzige Aufgabe zu lösen.

Das Muster ist dasselbe wie in [Ziele und Schwärme](/blog/goals-and-swarms): Ein Agent, der die Arbeit erledigt und sie auch selbst beurteilt, findet jede Schwachstelle der Bewertungsinstanz. Deshalb automatisiert Hydor die Ausführung und hält die Bewertung außerhalb des Agenten. Messwert, Baseline, Abschlusstest und die Aussage eines mathematischen Satzes bleiben in deiner Hand. Der Rest dieses Beitrags begleitet ein erfundenes Projekt durch die Werkzeuge, mit denen das funktioniert: einen Retriever mit dichten Vektoren, bewertet anhand von nDCG@10 auf Dev-Suchanfragen, und eine Frage aus der Mathematik.

## Eine Messmethode, versiegelt

Eine **Evaluation** legt fest, wie ein Projekt seine Ergebnisse misst: ein Befehl und die Zahl, auf die es ankommt. Du legst sie unter **Experimente → ⋯ → Neue Evaluation** an oder bittest einen Agenten, sie einzurichten. Du gibst den Befehl (`python eval.py --split dev --seed {seed}`) und die Zahl an, die er ausgibt (`ndcg@10`), legst fest, ob höher oder niedriger besser ist, und bestimmst die Dateien, die sich nicht ändern dürfen: den Bewertungscode und die Daten, anhand derer er bewertet.

Hydor versiegelt diese Dateien anhand ihres Inhalts und berechnet von da an jeden Messwert selbst, indem es den versiegelten Befehl einmal pro Seed ausführt (1, 2 und 3, sofern du nichts anderes angibst). Ein Agent, der einen Messwert anfordert, meldet die Zahl der App, nicht seine eigene.

<!-- figure: seal -->

Weicht eine versiegelte Datei ab, gibt es keinen Messwert, bis sie wiederhergestellt ist. Ein bernsteinfarbener Hinweis nennt die Datei und bietet dir drei Auswege:

- **Änderungen ansehen** zeigt jede Datei mit der Kennzeichnung Geändert, Fehlt oder Neue Datei sowie die Änderungen darin.
- **Wiederherstellen** überschreibt sie mit den versiegelten Kopien.
- **Erneut versiegeln…** akzeptiert die Dateien in ihrem jetzigen Zustand. Frühere Messwerte werden nicht mehr mit neuen verglichen, und die Baseline muss erneut gemessen werden.

Die Seite sagt auch in Worten, wie ein Messwert gegenüber der Baseline abschneidet: besser, schlechter oder „Innerhalb der zufälligen Schwankungen gleichauf mit der Baseline“, wenn der Unterschied leicht Zufall sein könnte, und wie oft allein der Zufall einen solchen Unterschied hervorbringen würde.

![Die Evaluationsseite in Hydor: die entscheidende Zahl (ndcg@10, höher ist besser), drei Seeds, die versiegelten Dateien, die Kacheln Baseline, Letzter Messwert und Abschlusstest, ein Diagramm der Messwerte mit gestrichelter Baseline und die Messwerte einzeln.](/img/blog/research-with-agents/evaluation.webp "Die Evaluation des Retrievers in der Demo-Version der App (erfundene Daten): die versiegelten Dateien, die Baseline, der letzte Messwert und wie er im Vergleich dazu abschneidet sowie alle bisherigen Messwerte.")

Zwei Teile der Seite sind dir allein vorbehalten. Die **Baseline** ist der Messwert, mit dem die anderen verglichen werden, und nur du misst sie. Der **Abschlusstest** ist optional: ein eigener Befehl und ein **Holdout-Ordner** außerhalb des Projekts, auf den nur der Abschlusstest Zugriff erhält, sodass Agenten, die im Projekt arbeiten, ihn dort nicht sehen. Jeder Blick darauf sagt dir ein bisschen weniger, deshalb zählt die Seite mit, wie oft er ausgeführt wurde.

Agenten können Evaluationen lesen, einen Messwert anfordern, eine neue Evaluation vorschlagen, die du als Karte siehst und die erst nach deiner Zustimmung angelegt wird, und versiegelte Dateien wiederherstellen. Sie können keine Evaluation anlegen oder versiegeln, die Baseline festlegen oder den Abschlusstest ausführen oder einsehen.

## Ist es neu, und wurde es schon ausprobiert?

Zwei Fragen kosten in der Forschung unnötig Zeit: Hat das schon jemand gemacht, und haben wir es schon ausprobiert?

Für die erste fragst du einen beliebigen Agenten: **Ist das neu?** Er formuliert mehrere Suchanfragen, die die Idee auch unter anderen Bezeichnungen finden würden, durchsucht arXiv, OpenAlex und Semantic Scholar und lässt ein Modell die ähnlichsten Paper mit ihr vergleichen. Die Antwort lautet **Bereits bekannt**, **Teilweise bekannt**, **Wirkt neu** oder **Nicht beurteilt**, mit Links zu den ähnlichsten Papern und einer Erklärung, was jedes davon mit der Idee gemeinsam hat und worin es sich unterscheidet. Das dauert bis zu zwei Minuten. Agenten nutzen diese Prüfung, bevor sie eine Idee weiterverfolgen oder ein Ergebnis als neu bezeichnen.

<!-- figure: known -->

Die beiden Paper in der Abbildung sind der Ausgangspunkt für die Lektüre. [ANCE](https://arxiv.org/abs/2007.00808) aus 2020 erzeugt Negativbeispiele aus einem Index des Korpus, der während des Modelltrainings aktualisiert wird. [RankGPT](https://aclanthology.org/2023.emnlp-main.923/) aus 2023 schlägt ein gleitendes Fenster vor, damit ein Sprachmodell mehr Textpassagen in eine Rangfolge bringen kann, als in seinen Kontext passen. Bei der dritten lautete das Ergebnis **Wirkt neu**, und die Karte erinnert dich daran, dass es kein Beweis ist, nichts zu finden.

Für die zweite Frage hält ein Projekt **Erkenntnisse** fest. Eine Erkenntnis dokumentiert eine Sache, die das Projekt ausprobiert hat, und was dabei herauskam: eine Aussage, eine Beurteilung (**Gestützt**, **Widerlegt**, **Unklar** oder **Offen**), was gelernt wurde, und die Belege als Links zu Läufen, Messwerten, Ergebnistabellen, Commits, Dateien, Papern oder Sitzungen. Eine gemessene Zahl braucht den Lauf, den Messwert oder die Tabelle, aus der sie stammt, sonst wird die Erkenntnis abgelehnt. Agenten sehen sich die Erkenntnisse eines Projekts an, bevor sie ein Experiment vorschlagen oder starten, und halten nach jedem Ergebnis eine fest, auch wenn es nicht funktioniert hat.

Sackgassen werden bewusst aufbewahrt: Beim Aufräumen werden Erkenntnisse niemals zusammengeführt, zusammengefasst oder entfernt, und ein späteres Ergebnis ersetzt ein früheres, lässt es aber im Verlauf erhalten. Wenn sich eine als Beleg angegebene Datei inzwischen geändert hat, weist die Erkenntnis darauf hin.

![Der Tab Memory eines Projekts mit ausgewähltem Chip Erkenntnisse: fünf Erkenntnisse des Retriever-Projekts mit ihren Beurteilungen und die gestützte Erkenntnis geöffnet, mit dem Gelernten und Links zu ihren Belegen.](/img/blog/research-with-agents/findings.webp "Die Erkenntnisse des Retriever-Projekts in der Demo-Version (erfundene Daten). Die oberste ist Offen: Ein Paper hat die Idee bereits umgesetzt, deshalb ist die Frage, ob sie sich in dieser Größenordnung lohnt.")

## Experimente, die in deiner Abwesenheit laufen

Ein Lauf unter **Experimente** wartet auf eine GPU mit genügend freiem Speicher auf einem deiner Computer (oder darauf, in der Warteschlange eines Clusters an die Reihe zu kommen), läuft selbstständig und wird dokumentiert: Commit und Branch, ein Patch der nicht committeten Änderungen, seine Hyperparameter und sein Seed, die Umgebung, sein Protokoll und seine Metriken. Auf diesem Computer werden die Skripte und kleinen Dateien, die sein Befehl nennt und die Git nicht erfasst, in seinen Ordner kopiert, und in seiner Dokumentation steht „Nicht in git, mit dem Lauf gespeichert“. So kannst du ihn später erneut ausführen und angeben, wie die Zahl zustande kam.

Vor einem langen Lauf führt **Zuerst ausprobieren** unter **Neuer Lauf** den Befehl anderthalb Minuten lang aus und sagt dir, ob er startet, wie viel Speicher er verbraucht hat und wie lange der gesamte Lauf voraussichtlich dauern wird.

![Die Läufe eines Experiments, drei Seeds des mit harten Negativbeispielen trainierten Retrievers, mit Status, Hyperparametern und Metriken in einer Tabelle.](/img/blog/research-with-agents/runs.webp "Die Läufe eines Experiments in der Demo-Version (erfundene Daten): drei Seeds, jeweils zusammen mit Code, Einstellungen, Protokoll und Metriken gespeichert.")

Ein Sweep ist ein Befehl mit einem `{name}` für jeden Hyperparameter, der für jede Kombination oder eine zufällige Stichprobe ausgeführt wird, wobei Läufe, die nicht gewinnen werden, vorzeitig gestoppt werden. Wenn Läufe enden, erhält ein Agent, der um Benachrichtigung gebeten hat, eine einzige Nachricht, in der Läufe, die sich nur im Seed unterscheiden, in einer Zeile mit Mittelwert und Streuung zusammengefasst werden. Eine Ergebnistabelle prüft jede Zeile gegen die Baseline und markiert, ob sie besser, schlechter oder innerhalb der zufälligen Schwankungen gleichauf liegt.

Wenn du deine GPUs tagsüber auch für deine eigene Arbeit brauchst, verlege das, was warten kann, in die Nacht. Setze unter **Neuer Lauf** den **Start** auf **Heute Nacht**.

![Neuer Lauf mit Start auf Heute Nacht und den Nachtzeiten daneben.](/img/blog/research-with-agents/new-run-tonight.webp "Neuer Lauf mit ausgewähltem Heute Nacht. Die Zeiten sind von der App vorgegeben: 23:00 bis 07:00, bis du sie änderst.")

Ein Nachtlauf startet nur während der Nachtzeiten des Computers, auf dem er läuft, und nur, wenn dort keiner deiner anderen Läufe auf dieselbe Ressource wartet: Deine haben immer Vorrang. Bis dahin steht dort **Wartet auf die Nacht (ab 23:00)**. Die Zeiten sind anfangs 23:00 bis 07:00 in deiner eigenen Zeitzone, und unter **Wo Läufe ausgeführt werden** kannst du sie ändern. Wenn die Nacht endet, können aktive Läufe fertiglaufen oder gestoppt und in der nächsten Nacht erneut gestartet werden. Am Morgen gibt es einen einzigen Hinweis, etwa „Letzte Nacht: 5 Läufe abgeschlossen, 1 fehlgeschlagen, 2 warten noch auf heute Nacht“, über den sich die Läufe dieser Nacht öffnen lassen. Agenten schicken auch explorative Läufe dorthin, und ihre Freigabekarte zeigt, wann ein Lauf beginnt.

<!-- figure: night -->

## Bevor ein Ergebnis zählt, versucht jemand, es zu widerlegen

Eine Verbesserung, die aus hundert Läufen hervorgegangen ist, verdient Misstrauen. Wo du Läufe vergleichst (markieren, dann **Vergleichen**), findest du unten im Fenster **Widerlegung versuchen**.

Dadurch startet ein Agent, der an keiner der bisherigen Arbeiten beteiligt war. Du prüfst unter **Zu prüfendes Ergebnis** den Satz, der anhand deiner ausgewählten Läufe vorausgefüllt ist, wählst die **Baseline** und wer die Prüfung durchführt (**Ausgeführt von**), und drückst auf **Start**. Der Agent sucht nach anderen Erklärungen für die Verbesserung: zufällig günstige Seeds, eine nicht optimierte Baseline, ein Datenleck, ein Fehler in der Metrik. Er führt Kontrollversuche in einem eigenen Experiment auf einer Kopie deines Codes aus, fragt nach, bevor er viel GPU-Zeit verbraucht, und behebt keine Fehler. Dann meldet er **Es hält stand**, **Es hält teilweise stand** oder **Es hält nicht stand**, zusammen mit dem, was er ausprobiert hat, und die Beurteilung fließt in die Erkenntnisse des Projekts ein.

In unserem Beispiel brachte das neue Rezept eine Verbesserung von +0.019 nDCG@10, und der offensichtliche Verdächtige ist die Baseline, die nie so optimiert wurde wie das neue Rezept. Der Agent führt einen Kontrollversuch durch, der sie auf die gleiche Weise optimiert.

<!-- figure: break -->

## Suchen nach einem besseren Messwert

Manche Aufgaben sind Suchaufgaben: eine Reranking-Funktion, ein Prompt, eine langsame Routine, alles, dessen Qualität die Evaluation messen kann. Zwei Werkzeuge nutzen dafür die Evaluation.

Ein [Ziel](/docs/goals) kann einen **Messwert** als eines seiner Prüfkriterien haben: Es ist erreicht, wenn die Evaluation des Projekts die Baseline um mindestens eine mit dir vereinbarte Verbesserung übertrifft („mindestens 0.02 besser als die Baseline“; 0 steht für jede Verbesserung, die über die zufälligen Schwankungen der Seeds hinausgeht). Die Messung läuft nie, bevor du **Start** drückst, da ihre Läufe eine GPU benötigen können, und eine Verbesserung innerhalb der zufälligen Schwankungen der Seeds zählt nicht („0.431 gegenüber 0.412: innerhalb der zufälligen Schwankungen von 3 Seeds“). Die von der Evaluation versiegelten Dateien werden den Pfaden hinzugefügt, die der Agent nicht ändern darf, und das Ziel führt niemals den Abschlusstest aus: Wenn die Evaluation einen hat, verlinkt der Bericht über ein erreichtes Ziel auf die Evaluationsseite, wo du ihn ausführen kannst.

Die Runden eines Ziels lassen sich auch als **Karte** lesen: **Start**, die beibehaltenen Runden als eine Linie miteinander verbunden und jede rückgängig gemachte Runde unter der Runde, von der sie ausging, mit markierter bester Linie.

**Weiterentwickeln…** im ⋯-Menü der Evaluationsseite probiert viele kleine Änderungen an den von dir benannten Dateien aus, bewertet jede mit der Evaluation und behält die beste. Deine eigenen Dateien bleiben unangetastet: Jeder Versuch läuft in einer Kopie auf Grundlage deines letzten Commits, und eine Änderung an einer Datei, die die Evaluation schützt, wird abgelehnt. Dafür wird das Hilfsmodell der App gebeten, jede Änderung zu schreiben. Ein Versuch bekommt zunächst einen schnellen Messwert mit einem Seed, und nur wenn er den bislang besten Wert seiner Entwicklungslinie übertrifft, wird er mit allen Seeds geprüft. Nur dieser vollständige Messwert kann ihn zum besten Versuch machen.

![Die Seite einer Weiterentwicklung: die Ausgangsversion, die bisher beste Version und ihre Änderungen, die Zahl der Versuche, ein Diagramm aller Versuche mit dem bisherigen Bestwert als Treppenlinie und dem Ausgangswert als gestrichelter Linie sowie die Liste dessen, was ausprobiert wurde.](/img/blog/research-with-agents/evolution.webp "Eine abgeschlossene Weiterentwicklung der Reranking-Funktion des Retrievers in der Demo-Version (erfundene Daten): das Diagramm und die Liste der Änderungen jedes Versuchs.")

<!-- figure: evolve -->

Wenn sie abgeschlossen ist, legt **Beste Version übernehmen** einen Branch mit dieser Version in deinem Repository an und lässt deine ausgecheckten Dateien unverändert. Sie stoppt bei der von dir festgelegten Anzahl an Versuchen (50, 100, 200 oder einer eigenen Zahl), bei ihrem Stundenlimit oder wenn 40 Versuche in Folge (sofern du das nicht änderst) nichts Besseres bringen. Mit **Heute Nacht** gestartet, arbeitet sie nur während deiner Nachtzeiten, über so viele Nächte wie nötig.

Eine Suche findet die Schwachstellen dessen, was sie bewertet. Deshalb kann die Evaluation einen Abschlusstest mit Daten bereithalten, die die Suche nie sieht. Auch die von dir übernommene Version hat der Test noch nicht gesehen: Wechsle in deinem Ordner auf den Branch und führe ihn dort aus.

## Mathematik: erst erkunden, dann beweisen, was vereinbart wurde

Eine mathematische Vermutung verdient eine Prüfung mit geringem Aufwand, bevor jemand eine Woche in ihren Beweis steckt. Über **Werkzeuge → Vermutung untersuchen…** im LaTeX-Editor oder eine Bitte in einer beliebigen Sitzung lässt du einen Agenten die Aussage präzise formulieren, zuerst nach einem Gegenbeispiel suchen (die Randfälle, dann eine Computersuche über einen angegebenen Bereich mit exakter Arithmetik) und die kleinen Fälle berechnen. Am Ende steht eine von drei Antworten: falsch, mit einem Gegenbeispiel; bekannt, mit Fundstelle; oder nach seinem Kenntnisstand offen, mit dem Bereich, für den sie gilt. Kleine Fälle beweisen nie etwas, und darauf weist er hin.

Eulers Polynom ist die klassische Falle. *n*² + *n* + 41 ist prim für *n* = 0, 1, 2 und bleibt es noch lange.

<!-- figure: conjecture -->

Wenn es bei der Vermutung um eine Folge ganzer Zahlen geht, schlägt der Agent sie in der [OEIS](https://oeis.org) nach. Die Suchanfrage wird an oeis.org gesendet, und eine Übereinstimmung bei wenigen Gliedern ist nur ein Hinweis: Als wir nachgesehen haben, passten die ersten sieben Catalan-Zahlen, 1, 1, 2, 5, 14, 42, 132, zu 37 Einträgen, und einer davon geht mit 428 weiter, wo bei den Catalan-Zahlen 429 steht. Nichts davon braucht Lean.

Um zu beweisen, was diese Prüfung übersteht, gibt es [Lean](https://lean-lang.org), einen Beweisprüfer, der einen Beweis nur akzeptiert, wenn jeder Schritt logisch folgt. Agenten schreiben Beweise in Worten, die sich gut lesen und falsch sind; mit Lean können sie sie prüfen. Du richtest es einmalig unter **Einstellungen → Allgemein → Lean (Beweisprüfer)** ein.

Das Risiko verlagert sich auf die Aussage. Eine in Lean formulierte Aussage kann von dem abweichen, was du meinst: eine ganze Zahl, wo du eine reelle meintest, „kleiner als“ statt „höchstens“, eine Annahme, die niemals gelten kann. Bevor der Agent also etwas beweist, schreibt er die Aussage in Lean, gibt sie dir allein anhand des Lean-Textes in verständlicher mathematischer Sprache wieder, listet die Abweichungen von deiner Anfrage auf und wartet auf **Das sagt aus, was ich meine** oder **Nicht ganz**.

Das Urteil lautet dann: bewiesen oder bis auf benannte Lücken bewiesen. Bewiesen heißt, dass die Datei ohne Fehler kompiliert, nichts ausgelassen wurde (Lean kennzeichnet einen ausgelassenen Beweis mit `sorry`), jeder Satz ausschließlich auf Leans drei Standardaxiomen beruht und Leans Kernprüfer jeden Schritt akzeptiert. Dazu gibt es einen **Pin**: zwölf Buchstaben und Ziffern, die aus der Aussage berechnet werden. Der Pin bleibt gleich, unabhängig davon, wie der Beweis geschrieben ist, und ändert sich, wenn sich die Aussage ändert oder wenn eine deiner eigenen Definitionen, auf denen sie beruht, etwas anderes besagt. Der Agent prüft den Beweis gegen den von dir bestätigten Pin, sodass eine nachträglich abgeschwächte Aussage die Prüfung nicht besteht, auch wenn sie bewiesen ist. Als Prüfkriterium eines Ziels ist das ein Befehl:

```bash
leancheck Proofs/Main.lean --theorem main_theorem@3fa2c1d9ab12
```

Bei einem in Worten geschriebenen Beweis lässt **Werkzeuge → Beweis prüfen…** den Agenten neben dem Editor Schritt für Schritt hindurchgehen und Lücke für Lücke mit Zeilennummern berichten, ob er in der vorliegenden Form gültig ist, nach dem Schließen der Lücken gültig ist oder scheitert. Dafür ist kein Lean nötig.

## Der Morgen

All das könnte dazu führen, dass du an mehr Stellen nachsehen musst: Experimente für die Läufe, Memory für die Erkenntnisse, jede Sitzung für ihre Fragen. Deshalb hat ein Projekt, in dem geforscht wird, einen Tab **Forschung**, der sich von oben nach unten wie ein morgendlicher Kurzbericht liest.

![Der Tab Forschung des Retriever-Projekts: drei Karten unter Wartet auf dich, die Neuigkeiten der letzten sieben Tage mit abgeschlossenen Läufen und Erkenntnissen mit den Kennzeichnungen Offen, Gestützt und Widerlegt sowie Stand der Dinge, ein Diagramm der Messwerte, dessen bisheriger Bestwert stufenweise steigt, neben Was läuft und was wartet.](/img/blog/research-with-agents/research-tab.webp "Der Tab Forschung des Retriever-Projekts in der Demo-Version der App (erfundene Daten).")

**Wartet auf dich** steht ganz oben: die Entscheidungen, die nur du treffen kannst, jede mit ihren Schaltflächen. Eine Frage eines Agenten, eine zu messende Baseline, abweichende versiegelte Dateien, ein Ziel, das seinen Messwert erreicht hat und fragt, ob der Abschlusstest ausgeführt werden soll, eine von der App pausierte Suche. **Seit du zuletzt nachgesehen hast** bringt die Neuigkeiten: die festgehaltenen Erkenntnisse, die abgeschlossenen Läufe, wobei mehrere auf dieselbe Weise fehlgeschlagene in einer Zeile zusammengefasst werden, und wie weit jede Suche gekommen ist. **Stand der Dinge** zeichnet jeden Messwert im Vergleich zur Baseline mit dem bisherigen Bestwert als Treppenlinie, sodass du auf einen Blick siehst, ob sich die Zahl diese Woche bewegt hat. **Was läuft und was wartet** zeigt, woran gearbeitet wird und wann der Rest ungefähr startet.

### Was in deiner Hand bleibt

Hydor überlässt dir eine kurze Liste von Aufgaben. Du misst die **Baseline**. Du führst den **Abschlusstest** aus, wenn du glaubst, fertig zu sein, denn jeder Blick darauf sagt dir ein bisschen weniger. Du entscheidest mit **Erneut versiegeln…**, wann versiegelte Dateien wieder akzeptiert werden. Du bestätigst die Aussage eines Satzes mit **Das sagt aus, was ich meine**. Du stimmst einer Evaluation zu, die ein Agent vorschlägt, und einer Weiterentwicklung, die er starten möchte. Und ein Ergebnis auf einen Branch zu übernehmen, erfordert einen Klick von dir: **Beste Version übernehmen** fragt zuerst nach, erstellt den Branch und lässt deine ausgecheckten Dateien unverändert.

<!-- figure: phone -->

## Was es nicht tut

- **Die Suche nach früheren Arbeiten kann Paper übersehen.** Nichts zu finden beweist nicht, dass eine Idee neu ist, und wenn nichts verglichen werden konnte, heißt es **Nicht beurteilt**, statt zu raten. Die Suche nutzt drei Dienste, deshalb steht sie in einer vertraulichen Sitzung nicht zur Verfügung.
- **Lean prüft nur, was formalisiert und vereinbart wurde.** Die Beurteilung kann nicht sagen, ob die Aussage diejenige ist, die du gemeint hast: Genau das bestätigst du. Eine neuere Version von Lean oder Mathlib kann denselben Text etwas anders lesen und einen anderen Pin ergeben.
- **Ein versiegelter Messwert ist nur so gut wie der versiegelte Bewertungscode.** Wenn die Evaluation schwach ist (wenige Beispiele, eine Zahl, die sich leicht manipulieren lässt), findet eine Suche ihre Schwachstellen: Richte einen Abschlusstest mit Daten ein, die sie nie sieht.
- **Es läuft auf deinen eigenen Computern.** Läufe werden auf diesem Computer ausgeführt, auf anderen von dir verbundenen Computern oder auf einem Cluster, den du über SSH erreichst (SLURM oder direkt). Ein Nachtlauf kann nicht auf einem Cluster laufen, der seine eigene Warteschlange hat, und **Widerlegung versuchen** lässt Läufe auf anderen Computern aus.

## Probier es aus

[Hydor herunterladen](/#download) für Mac, Windows oder Linux, dann:

1. Gib einem Projekt eine Messmethode. Öffne **Experimente → ⋯ → Neue Evaluation** oder bitte einen Agenten: „Richte für dieses Projekt eine Evaluation ein: Führe eval.py auf dem Dev-Split zur Bewertung aus und versiegle es.“ Drücke dann auf **Baseline messen**.
2. Bitte um ein Experiment: „Führe diese drei Ideen heute Nacht als Experiment aus und sag mir morgen früh, was sie gezeigt haben.“
3. Wähle die Läufe aus, die am besten aussehen, drücke auf **Vergleichen** und nutze **Widerlegung versuchen**.

Der [Leitfaden zu Experimenten](/docs/experiments) behandelt Evaluationen, Weiterentwickeln, Nachtläufe und Ergebnistabellen, der [Forschungsleitfaden](/docs/researchers) behandelt Lean und das Untersuchen einer Vermutung, und [Erkenntnisse](/docs/memory#findings-what-was-tried-and-what-came-of-it) erklärt, wie ein Projekt sich erinnert.

## Quellen

1. [The AI Scientist: Towards Fully Automated Open-Ended Scientific Discovery](https://arxiv.org/abs/2408.06292), Lu et al., arXiv, 2024.
2. [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/), METR, 5 June 2025.
3. [Do Androids Dream of Breaking the Game? Systematically Auditing AI Agent Benchmarks with BenchJack](https://arxiv.org/abs/2605.12673), arXiv, May 2026.
4. [Approximate Nearest Neighbor Negative Contrastive Learning for Dense Text Retrieval](https://arxiv.org/abs/2007.00808), Xiong et al., arXiv, 2020.
5. [Is ChatGPT Good at Search? Investigating Large Language Models as Re-Ranking Agents](https://aclanthology.org/2023.emnlp-main.923/), Sun et al., EMNLP 2023.
