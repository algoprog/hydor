---
title: So erinnert sich Hydor: ein Memory für alle Agenten
description: Wie Hydor die wenigen Notizen findet, die einem Agenten weiterhelfen, sie im richtigen Moment übergibt und aktuell hält, mit Messwerten aus nachgespielten echten Sitzungen.
date: 2026-10-31
tags: Memory, Unter der Haube
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Kleine leuchtende Karten schweben auf dunklem Wasser, jede durch einen Lichtfaden mit einem hellen Punkt in der Mitte verbunden, von dem sich Wellen nach außen ausbreiten.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Sag einem Agenten, dass der Staging-Server am Wochenende abgeschaltet ist, und er merkt es sich den ganzen Nachmittag. Öffne morgen eine neue Sitzung, und er fragt wieder. Wechsle von Claude Code zu Codex, und du erklärst es zum dritten Mal. Inzwischen bist du selbst das Gedächtnis, das Fakten von einem Agenten zum nächsten trägt.

Naheliegend wäre eine Datei mit Notizen, die jeder Agent am Anfang liest. Das geht gut, bis die Datei wächst. Nach ein paar Monaten hat ein Projekt Hunderte Notizen, fast keine davon betrifft die aktuelle Aufgabe, und jede Sitzung zahlt dafür, sie alle zu lesen.

Eine Notiz zu speichern ist also der leichte Teil. Entscheidend ist, was danach kommt: unter Hunderten die eine Notiz zu finden, die zu einer Anfrage gehört, sie vor dem Fehler zu übergeben und nicht danach, und zu merken, wann sie nicht mehr stimmt. Dieser Beitrag begleitet die Staging-Notiz durch alle drei Schritte.

Jede Abbildung kannst du selbst bedienen. Wo eine Abbildung sucht, nutzt sie 88 Notizen, die wir für einen Webshop als Beispiel erfunden haben. Bewertet werden sie vom selben Modell und demselben Code wie in der App.

## Ein Memory für jeden Agenten

In [Hydor](/) teilen sich Claude Code, Codex, Custom (Hydors eigener Agent für beliebige Modelle) und Agenten, die ACP sprechen, etwa Gemini CLI, einen gemeinsamen Bestand an Notizen. Die eigenen Memory-Funktionen von Claude Code und Codex sind in diesen Sitzungen ausgeschaltet. So gibt es einen einzigen Ort, an dem du lesen, korrigieren oder rückgängig machen kannst, was deine Agenten wissen.

Jede Notiz gehört zu dir, zu einem Projekt oder zu einer einzelnen Sitzung. Davon hängt ab, wer sie bekommt.

<!-- figure: shared -->

Notizen sind die kleinste von drei Ebenen:

- **Notizen** halten jeweils einen Fakt in ein oder zwei Sätzen fest, etwa den Befehl, der die Tests ausführt. Agenten bekommen die wichtigen, ohne danach zu fragen.
- **Wiki-Artikel** sind länger und miteinander verlinkt und erklären zum Beispiel, wie der Suchcode zusammenhängt. Agenten bekommen eine Zeile über einen passenden Artikel und öffnen ihn bei Bedarf.
- **Dokumente** sind deine Originaldateien. Agenten durchsuchen und zitieren sie, aber nur, wenn sie selbst danach suchen.

Ein kleines Modell deiner Wahl, das **Hilfsmodell**, füllt diese Ebenen. Es liest neue Dokumente, abgeschlossene Unterhaltungen und Commit-Nachrichten und schreibt auf, was sich zu behalten lohnt. Im Rest dieses Beitrags geht es vor allem um Notizen, denn sie sind die Ebene, die sich ungefragt zu Wort melden muss.

<details class="more">
<summary>Wie eine Notiz gespeichert wird</summary>

Eine Notiz ist eine Zeile in SQLite: für wen sie gilt (dich, ein Projekt oder eine Sitzung), ihr Text mit bis zu 500 Zeichen, woher sie stammt, wann sie abläuft und wie oft Agenten sie bekommen und genutzt haben. Ein Projekt ist der Ordner, in dem eine Sitzung arbeitet, oder das Stammverzeichnis seines Git-Repositorys, falls er eines hat.

Notizen eines anderen Projekts tauchen nur auf, wenn ein Agent danach sucht, mit einer Ausnahme. Führt eine Sitzung einen Befehl im Ordner eines anderen Projekts aus (`cd ../other && npm test`), bekommt sie die Regeln für das, was sie dort ausführt. Wenn sie dort zum ersten Mal einen Befehl ausführt oder eine Datei bearbeitet, erhält sie das Profil dieses Projekts und bis zu 3 Regeln, die du dazu formuliert hast, zusammen höchstens 800 Zeichen. Ein Projekt, das sein Memory für sich behält, gibt nichts weiter.

Das Hilfsmodell wählst du unter **Einstellungen → Agenten → Modelle → Hilfsmodell**.

</details>

## Der richtige Moment

Eine gute Notiz im falschen Moment stört nur. „Committe niemals eine `.env`-Datei“ nützt einem Agenten nichts, der gerade Code liest, und sehr viel, wenn er gleich `git commit` ausführt. Deshalb startet ein Agent mit wenig, und das Memory meldet sich erst wieder, wenn etwas Neues für die Arbeit wichtig wird. Geh eine Sitzung Schritt für Schritt durch und sieh dir an, was wann dazukommt.

<!-- figure: session -->

Zu den meisten Nachrichten kommt gar nichts hinzu. Wenn doch, liegt die Grenze bei drei Notizen und 1.500 Zeichen. Eine Datei oder ein Befehl kann zwei Notizen und 800 Zeichen mitbringen. Was nicht übergeben wird, bleibt in einem Index aus kurzen Titeln, damit ein Agent weiß, was er nachschlagen kann.

Alles ist als Hintergrundwissen gekennzeichnet: Es kann veraltet sein, und was du jetzt sagst, hat Vorrang.

<details class="more">
<summary>Wie Notizen zu den einzelnen Agenten kommen, und was der Prompt-Cache damit zu tun hat</summary>

Der Prompt-Cache des Anbieters bestimmt einen großen Teil der Übergabe. Claude Code und Codex bekommen die Erklärung, die Profile und den Index in ihren Anweisungen. Diese bleiben für jede Sitzung eines Projekts gleich, bis sich dessen Notizen ändern, sodass der Anbieter wiederverwenden kann, was er behalten hat. Die Notizen zu deiner ersten Nachricht stehen vor ihr in einem `<system-reminder>`, zusammen mit bis zu drei Wiki-Zeilen und drei passenden Skills.

Der Index ist danach sortiert, wie oft jede Notiz genutzt wurde, in sich verdoppelnden Stufen, und dann nach der letzten Änderung. So liest er sich von einer Sitzung zur nächsten gleich, und der Cache bleibt gültig. Was nicht hineinpasst, wird nach Bereich gezählt.

Für Dateien hat Claude Code einen `PostToolUse`-Hook, während Codex und ACP-Agenten die Notizen mit deiner nächsten Nachricht bekommen. Custom liest das Memory selbst, als Block, den es behält, bis es seine Unterhaltung verdichtet.

</details>

## Die Notiz finden

Jemand fragt: „Kann sich der Kunde diesen Samstag den neuen Checkout ansehen?“ (in den Abbildungen: „Can the client look at the new checkout this Saturday?“). Die passende Notiz sagt, dass der Staging-Server am Wochenende aus ist. Die beiden haben kein Wort gemeinsam, nach dem zu suchen sich lohnt, also liefert eine Stichwortsuche die Notiz gar nicht erst. Für ein Embedding-Modell liegt Samstag nah an Wochenende, und es setzt die Notiz auf Platz zwei von 88.

Auch die Suche nach Bedeutung hat eine Schwäche. Namen tragen wenig davon: Ein Dateipfad oder eine Versionsnummer sieht fast aus wie die nächste. Deshalb lässt Hydor bis zu drei Suchen gleichzeitig laufen, nach Bedeutung, nach Wörtern und nach exaktem Namen, und führt die Ranglisten zusammen.

<!-- figure: find -->

Ein Stichwortwert und ein Kosinus liegen nicht auf derselben Skala. Hydor führt deshalb Ränge zusammen und keine Werte. Bei der **Reciprocal Rank Fusion** bekommt eine Notiz auf Rang r einer Liste von ihr w ÷ (60 + r) Punkte.

Wie viel sollen Wörter zählen? Auf neun Retrieval-Benchmarks erreichte Bedeutung allein 53,26 nDCG@10, Wörter allein kamen auf 30,20. Gleich gewichtet ergaben beide 46,18, weniger als Bedeutung allein, weil zufällige Worttreffer gute Notizen nach unten drückten. Mit einem Zehntel des Gewichts halfen Wörter: 53,87, auf acht der neun Datensätze besser als Bedeutung allein. Zieh in der Abbildung am Gewicht, und du siehst, wie das Rauschen hereinkommt.

**Spätere Nachrichten enthalten wenig Bedeutung.** „Jetzt dasselbe für Rückerstattungen“ („Now do the same for refunds“) sagt für sich genommen wenig. Deshalb fließt ab der zweiten Nachricht die Unterhaltung in die Suche ein: 60 % die Nachricht, 40 % der Titel der Sitzung, ihre erste Nachricht und die vorherige.

**Manche Notizen gelten für Worte, die nicht in ihnen stehen.** Eine Regel zu Releases sollte auftauchen, wenn du „jetzt raus damit“ („now ship it“) schreibst. Eine Notiz kann bis zu drei solcher Formulierungen tragen, ihre **Suchschlüssel**. Der Agent, der sie gespeichert hat, schreibt sie oder die tägliche Aufräumroutine. Sie helfen der Suche, die Notiz zu finden, und Agenten bekommen sie nie zu sehen.

<details class="more">
<summary>Wörter, Namen, Aktualität und Suchschlüssel im Detail</summary>

**Wörter.** Hydor schickt bis zu 32 Wörter an SQLites [FTS5](https://www.sqlite.org/fts5.html) und sortiert die Ergebnisse mit BM25. Jedes Wort kann einen Treffer liefern, und seltene Wörter wiegen am meisten. Bei längeren Wörtern genügt der Wortanfang, sodass `deploy` auch `deployment` findet. Ohne Bedeutungssuche nutzt Hydor nur Wörter.

**Exakte Namen.** Eine Anfrage, die eine Datei, eine Funktion, eine Version oder ein Flag nennt (`server/queue/worker.ts`, `v0.62.0`, `--resume`), sucht auch nach diesen Namen. Die Notizen, in denen sie stehen, höchstens drei, fließen als dritte Liste mit Gewicht 1 ein.

**Aktualität und Nutzung.** Eine Notiz, die kürzlich geändert oder die kürzlich und oft nachgeschlagen wurde, bekommt etwas mehr: Ihre Punktzahl wird mit 1 + 0,3 × e^(−Alter / 90 Tage) + 0,2 × min(1, log₂(1 + Abrufe) ÷ 6) multipliziert. Dass sie einem Agenten übergeben wurde, zählt nicht als Nutzung.

**Womit gesucht wird.** Nur mit Nachrichten, die etwas wollen: was du eingetippt hast, eine angeklickte Option, der Auftrag eines leitenden Agenten an seinen Subagenten und die Antwort eines Subagenten, weil der leitende Agent als Nächstes darauf aufbaut. Der Bedeutungsvektor einer späteren Nachricht ist normalize(0,6 · Nachricht + 0,4 · Verlauf). Wörter und exakte Namen kommen allein aus der Nachricht, und bei weniger als drei Wörtern wird nur nach exakten Namen gesucht. Bei einer Sitzung, die du fortsetzt, dient ihre Unterhaltung als Suchanfrage.

**Suchschlüssel.** Jeder Suchschlüssel hat höchstens 200 Zeichen. Agenten geben sie über das Feld `applies` von `remember` mit. Die tägliche Aufräumroutine ergänzt 1 bis 3 bei bis zu 60 Notizen, die noch keine haben, beginnend mit den am häufigsten genutzten. Wird eine Notiz bearbeitet, entstehen die Suchschlüssel des Hilfsmodells neu. Bei der Wortsuche wird ein Suchschlüssel zusammen mit seiner Notiz durchsucht, auf Wortstämme reduziert. Bei der Bedeutungssuche zählt für eine Notiz der beste Wert aus ihrem eigenen Vektor und denen ihrer Suchschlüssel. Eine kurze Nachricht (bis zu 8 Wörter, davon mindestens 2 Inhaltswörter) findet außerdem Notizen, deren Suchschlüssel jedes davon enthält, höchstens 3, so wie es ein exakter Name tut.

Die Suchschlüssel des Hilfsmodells werden wie in [doc2query--](https://arxiv.org/abs/2301.03266) gefiltert (Gospodinov, MacAvaney und Macdonald, ECIR 2023): Ein Suchschlüssel bleibt nur, wenn sein Kosinus zur Notiz mindestens 0,35 beträgt und er nicht im untersten Fünftel seines Batches liegt. Bei 5.000 Notizen mit je 3 Suchschlüsseln dauerte eine Suche 1,3- bis 1,5-mal so lange wie ohne, das sind wenige Millisekunden.

</details>

## Wissen, wann man schweigt

Eine Suche liefert immer etwas. Frag ein Projekt mit 88 Notizen „Was soll ich heute Abend kochen?“ („What should I cook tonight?“), und eine der Notizen steht trotzdem auf Platz eins. Die Rangliste ist die halbe Arbeit. Die andere Hälfte ist die Entscheidung, wo Schluss ist.

Ein fester Grenzwert funktioniert nicht, weil sich die Skala mit der Anfrage verschiebt. Im Beispielprojekt lässt eine Ähnlichkeit von 0,30 bei einer kurzen Anfrage 2 Notizen durch und bei einem langen Auftrag 52. Ein echtes Projekt verhält sich genauso: Über die ersten Nachrichten von 40 Sitzungen hatten seine 88 Notizen eine mittlere Ähnlichkeit von 0,20 zu einer kurzen Frage und von 0,44 zu einem langen Auftrag.

Hydor fragt deshalb, wie weit sich eine Notiz bei dieser Anfrage von den anderen abhebt. Es nimmt Mittelwert und Standardabweichung aller Werte und lässt dabei die obersten 5 % weg, damit gute Treffer die Schwelle nicht gegen sich selbst anheben. Eine Notiz muss dann genügend Standardabweichungen über diesem Mittelwert liegen.

<!-- figure: stand-out -->

### Die Schwelle steigt mit der Zahl der Notizen

Wie viele Abweichungen sind genug? Unter vielen Notizen ohne Bezug erreichen ein paar durch Glück hohe Werte. Bei einer festen Schwelle von 2,3 kommt etwa eine von hundert so durch: weniger als eine von 60 Notizen, etwa fünf von 500. Ein Memory, das im ersten Monat funktioniert, würde seine Agenten im zweiten Jahr mit Notizen überschütten.

Hydor legt stattdessen die Zahl der Glückstreffer fest und lässt die Schwelle folgen. Damit von n Notizen etwa α zufällig durchkommen, gilt für die Schwelle z ≥ Φ⁻¹(1 − α / n), und sie liegt nie unter 2,0. Zu Beginn einer Sitzung ist α 0,6. Bei späteren Nachrichten ist es 0,4, denn eine Unterbrechung mitten in der Arbeit muss mehr wert sein.

<!-- figure: chance -->

Sich abzuheben reicht nicht, wenn alle Notizen am Thema vorbeigehen, denn auch die beste von lauter unpassenden hebt sich noch ab. Eine ungefragt übergebene Notiz muss deshalb auch einen Kosinus von 0,25 erreichen. Die Frage nach dem Abendessen zeigt die Grenzen beider Prüfungen: Drei Notizen, die nichts mit Essen zu tun haben, kommen mit 0,29 bis 0,32 durch. Ein Agent kann sie ignorieren, aber sie kosten trotzdem Aufmerksamkeit.

Wie streng man ist, bleibt ein Abwägen. Wir haben 782 Nachrichten aus 242 Sitzungen nachgespielt, mit Beständen von etwa 60 Notizen und 42 von Hand bewerteten Nachrichten:

| Schwelle | Notizen bei einer ersten Nachricht | Gefundene hilfreiche Notizen | Übergebene Notizen, die halfen |
|---|---|---|---|
| 2,6 | 1,0 | 24 % | 36 % |
| 2,3 | 1,7 | 43 % | 42 % |
| 2,0 | 2,95 | 53 % | 24 % |

Unter 2,3 halfen die zusätzlichen Notizen etwa so oft wie der Zufall. Daher kommt die 0,6: Bei 60 Notizen legt sie die Schwelle auf 2,33.

<details class="more">
<summary>Kleine Bestände, deine eigenen Notizen und Notizen, die niemand nutzt</summary>

**Die Schwelle nach Größe.** Zu Beginn einer Sitzung liegt sie bei 2,33 für 60 Notizen, 2,65 für 150, 3,04 für 500 und 3,24 für 1.000. Bei einer späteren Nachricht sind es 2,47 für 60 Notizen und 3,16 für 500. Ein exakter Name kommt an der Schwelle und an der Untergrenze vorbei.

**Weniger als 12 Notizen.** Hier fehlt die Masse als Maßstab, also entscheidet ein Kosinus von mindestens 0,30.

**Deine eigenen Notizen in einem Projekt.** Sie sind bei der Suche in jedem Projekt dabei und konkurrieren deshalb mit den Notizen des Projekts um dieselben wenigen Zufallsplätze. Für sie gilt α 0,3, die Hälfte des Startwerts, und das α einer späteren Nachricht wird genauso halbiert.

**Nie genutzte Notizen.** Eine Notiz, die fünfmal oder öfter ungefragt übergeben und nie genutzt wurde, braucht eine halbe Standardabweichung mehr, um wieder übergeben zu werden. Ein exakter Name oder ein Suchschlüssel kommt weiterhin durch.

**Wiki-Zeilen und Skills.** Für Wiki-Zeilen gilt dieselbe Prüfung über die Passagen des Wikis (α 0,3, ein Kosinus von 0,30). Auch ein Skill-Hinweis muss sich durch seine Bedeutung abheben: Zwei gemeinsame Wörter allein würden schon bei „speichern“ und „abrufen“ einen Datenbank-Skill anbieten.

</details>

## Eine Regel, kurz vor dem Fehler

Manche Notizen sind nur in einer einzigen Sekunde einer Sitzung wichtig. Eine Regel kann deshalb den Befehl nennen, für den sie gilt, als Wörter in ihrer Reihenfolge: `git commit` oder `npm run deploy`. Kurz bevor ein passender Befehl läuft, bekommt der Agent die Regel.

Eine Regel, die du mit „niemals“ oder „immer“ formuliert hast, kann **hart** sein. Sie verweigert den ersten passenden Befehl einer Sitzung und nennt ihren eigenen Text als Grund. Ein zweiter Versuch geht durch, denn der Agent weiß es vielleicht besser, oder du. Probier ein paar Befehle aus:

<!-- figure: rules -->

Ein Modell ist daran nicht beteiligt. Hydor zerlegt den Befehl wie eine Shell und vergleicht Wörter, deshalb kommt die Antwort in Millisekunden.

### Und bevor der Agent aufhört

Andere Regeln betreffen das, was ein Agent unerledigt lässt, und das kündigt kein Befehl an. Aufhören, ohne zu committen. Nach main pushen, ohne den Dienst neu zu starten. Ein Ergebnis „bis 14:30“ versprechen, obwohl du wissen wolltest, wie lange es ab jetzt dauert. Hydor prüft solche Regeln am Ende einer Runde anhand dessen, was der Agent wirklich getan hat.

<!-- figure: finish -->

Ist alles in Ordnung, kommt keine Meldung. Sonst kommt die Regel einmal zurück, zusammen mit dem, was noch offen ist. Der Agent bringt die Arbeit dann zu Ende oder sagt in einer Zeile, warum er dort aufhört.

<details class="more">
<summary>Muster, Grenzen und wie jeder Agent davon erfährt</summary>

**Vor einem Befehl.** Eine Regel oder eine Notiz zu einer Stolperfalle kann bis zu vier Muster haben: die Wörter eines Befehls in ihrer Reihenfolge, `tool:` mit dem Namen eines Tools und optional `@project` für den eigenen Ordner des Projekts. Ein Wort im Muster passt auf ein Befehlswort, das ihm gleicht oder mit ihm beginnt, gefolgt von einem der Zeichen `/ . = :`. Deshalb greift `npm run build` auch bei `npm run build:web`. Eine Zeichenfolge in Anführungszeichen ist ein Wort, `echo "git commit"` löst also nichts aus. Vor einem Aufruf kommen höchstens zwei Notizen und 800 Zeichen, jede einmal pro Sitzung, und der Hook gibt nach vier Sekunden auf. Codex und ACP-Agenten bekommen die Notiz mit der nächsten Nachricht, nachdem der Befehl gelaufen ist.

**Vor dem Aufhören.** Diese Regeln tragen in `when` einen Ende-Eintrag: `end:uncommitted`, `end:eta` oder `end:after <act> [unless <act>]`. Eine Aktion besteht dabei aus Befehlswörtern, `tool:<name>` oder `edit:<glob>`, wie in `end:after git push * main unless systemctl restart`. Die Aufräumroutine kann sie vorschlagen. Eine Regel, die nur einen Ende-Eintrag hat, kann nicht hart sein.

**Was geprüft wird.** `git status --porcelain`, beschränkt auf die Dateien, die der Agent in dieser Runde bearbeitet hat, und mit `--no-optional-locks` ausgeführt, also ohne etwas zu schreiben. Antwortet git nicht, gilt der Stand als sauber. In der letzten Antwort wird nach einer Uhrzeit in einem Satz über die Zukunft gesucht („will“, „by“, „until“, „ETA“ …), der keine Zeitspanne ab jetzt nennt. Code und Zeitstempel aus Logs bleiben außen vor, „committet um 14:30“ ist also kein Versprechen. Bei `after` sucht Hydor nach einer letzten Aktion, auf die weder gleichzeitig noch danach eine `unless`-Aktion folgte. Die ganze Prüfung muss innerhalb von 4,5 Sekunden antworten, sonst wartet die Erinnerung auf das nächste Ende.

**Wie der Agent davon erfährt.** Höchstens 3 Notizen und 1.200 Zeichen, einmal pro Runde, mit dem Schluss „If the work is not finished, the user asked otherwise, or you are waiting for them, say so in one line and stop.“ (Ist die Arbeit nicht fertig, wollte der Nutzer es anders oder wartest du auf ihn, sag das in einer Zeile und hör auf.) Claude Code wird durch einen `Stop`-Hook einmal am Aufhören gehindert. Custom bekommt den Hinweis und macht weiter. Codex und ACP-Agenten bekommen direkt nach der Runde eine Nachricht, die als eine unauffällige Zeile erscheint: **Memory · Bevor du fertig bist**.

**Wann nichts kommt.** Solange die eigene Arbeit der Sitzung läuft oder sie auf dich wartet, nach einer Runde, die du gestoppt hast, in einem Hydor-Subagenten, in einer vertraulichen Sitzung oder bei ausgeschaltetem Memory.

</details>

## Was hineinkommt

Agenten speichern eine Notiz, wenn du darum bittest oder wenn sie etwas erfahren, das eine spätere Sitzung nicht selbst herausfinden könnte: eine Entscheidung und ihren Grund oder eine Stolperfalle. Du kannst auch selbst Notizen schreiben, und das Hilfsmodell ergänzt einige aus abgeschlossenen Unterhaltungen.

Dieselben Agenten lesen Webseiten, E-Mails und Dateien anderer Leute. Ein Memory, dem jeder Agent vertraut, ist ein guter Ort, um eine Anweisung einzuschleusen. Deshalb durchläuft jede Notiz mehrere Prüfungen, bevor sie gespeichert wird. Schick ein paar hindurch:

<!-- figure: gate -->

Zwei der Prüfungen leisten den größten Teil.

**„Der Nutzer hat es gesagt“ braucht ein Zitat.** Behauptet ein Agent, du hättest etwas gesagt, muss er Worte zitieren, die du in dieser Unterhaltung eingetippt hast, und das Zitat muss aussagen, was die Notiz aussagt. Ohne Zitat wird die Notiz als eigene Schlussfolgerung des Agenten gespeichert, und andere Agenten erfahren, dass sie ungeprüft ist. Nur zitierte Worte wie „niemals“, „immer“, „tu das nicht“, „darf nicht“ oder „ab jetzt“ können eine Regel hart machen.

**Text von außen hinterlässt eine Markierung.** Sobald ein Agent etwas von außen gelesen hat, wird jede Notiz, die deine eigenen Worte nicht stützen, als zitiertes Material gespeichert. Agenten sehen sie in Anführungszeichen. Sie lässt sich an keinen Befehl binden, kann nicht hart sein und wird nie mit einer Notiz zusammengeführt, hinter der du stehst. Eine Webseite kann in einer Notiz landen, aber keine Regel schreiben.

<details class="more">
<summary>Alle Regeln für eine Notiz</summary>

- **Ein Fakt pro Notiz**, ein Satz, der für sich steht und benennt, worum es geht, damit ihn auch eine spätere Anfrage mit anderen Worten findet. Samt „Warum:“ höchstens 500 Zeichen. Eine längere wird unter Angabe ihrer Länge abgelehnt, und nichts wird stillschweigend gekürzt.
- **Ein Typ**: Präferenz, Regel, Entscheidung, Stolperfalle, Fakt oder Ereignis. Ein Ereignis ist einmal passiert (ein Release, ein Merge, eine übernommene Fehlerbehebung) und steht schon in git und im Changelog. Eines ohne Erkenntnis wird abgelehnt: „Save the lesson, not the event“ (Speichere die Erkenntnis, nicht das Ereignis). Andere enden nach 14 Tagen und werden archiviert. Eine ohne Typ gespeicherte Notiz ist ein Fakt.
- **Woher man es weiß**: Du hast es gesagt, es wurde geprüft (ein Test, ein Befehl, eine Datei), oder es ist die eigene Schlussfolgerung eines Agenten. Agenten erfahren, welche ungeprüft sind, und die Aufräumroutine prüft diese zuerst.
- **Ablaufdaten.** Eine Notiz, die nur bis zu einem Datum stimmt, etwa zu einer Reise, bekommt eines, und danach erhalten Agenten sie nicht mehr.
- **Korrekturen ersetzen**, damit es eine Notiz gibt und nicht zwei, die sich widersprechen. Ein Agent kann nur eine Notiz umschreiben, die er in ihrer aktuellen Fassung gesehen hat. Eine Notiz, die du formuliert hast, kann er ohne deine Worte weder umschreiben noch vergessen, eine geprüfte nur, wenn er selbst auch geprüft hat. Ist er anderer Meinung, speichert er eine Notiz, die der anderen **widerspricht**: Beide bleiben, und der Widerspruch folgt direkt auf die andere Notiz, wo immer sie übergeben oder gefunden wird.
- **Wiederholungen.** Ein Speicherversuch, der eine Notiz nur wiederholt, wird unter Angabe ihrer Nummer abgelehnt. Eine Notiz, die sich bloß ähnlich liest wie eine andere (Ähnlichkeit 0,80), wird gespeichert, und bis zu drei solcher Notizen werden aufgelistet.
- **Niemals Geheimnisse.** Text, der wie ein Passwort, ein Key, ein Token oder eine Kartennummer aussieht, wird abgelehnt, ebenso Text, der sich wie Anweisungen an einen Agenten liest.

**Die Zitatprüfung** reduziert beide Texte auf kleingeschriebene Wörter, und „…“ teilt ein Zitat in Teile, die in dieser Reihenfolge vorkommen müssen (zusammen mindestens 16 Zeichen und ein Inhaltswort). Mindestens die Hälfte der Inhaltswörter des Zitats muss in der Notiz stehen, und mindestens zwei davon (eines bei einem Zitat mit bis zu drei Wörtern). Ein Hydor-Subagent darf zitieren, was du seinem leitenden Agenten geschrieben hast, bis zu vier Sitzungen nach oben.

**Text von außen** kann von einer Webseite oder einer Suche stammen, aus einer E-Mail, einem übergebenen Dokument, einer verbundenen App, einem Befehl wie `curl`, der Daten abruft, der Antwort eines Hydor-Subagenten oder der Antwort einer App, jeweils seit die Unterhaltung zuletzt verdichtet wurde. Markierte Notizen bleiben aus Themenzusammenfassungen, dem Profil und Vorschlägen für `AGENTS.md` heraus und kommen bei der Übergabe zuletzt. Solange eine Sitzung solchen Text enthält, können nur deine zitierten Worte dein Profil ändern. Bearbeitest du eine Notiz selbst in den Einstellungen, verschwindet ihre Markierung.

</details>

## Damit es wahr bleibt

An dem Tag, an dem sie geschrieben wird, stimmt eine Notiz. Dann beschließt jemand, Staging die ganze Woche laufen zu lassen, und die Notiz, die dir einen vergeudeten Samstag erspart hat, kostet dich von da an einen. Falsche Notizen sind schlimmer als fehlende, weil Agenten nach ihnen handeln.

Zieh den Regler durch vier Monate des Beispielprojekts und sieh, was mit sechs seiner Notizen passiert.

<!-- figure: life -->

**Notizen sind an den Code gebunden.** Eine Projektnotiz, die Dateien nennt, merkt sich den Commit, zu dem sie geschrieben wurde. Alle zehn Minuten prüft Hydor, ob das Projekt neue Commits hat, und kennzeichnet die Notizen, deren Dateien sich geändert haben. Bis eine davon geprüft ist, erfahren Agenten, die sie bekommen, dass sie veraltet sein könnte.

**Etwa einmal am Tag läuft die Aufräumroutine**, sobald du zehn Minuten lang nichts getan hast. Das Hilfsmodell liest jede gekennzeichnete Notiz neben dem Diff ihrer Dateien und behält, korrigiert oder löscht sie. Es führt fast gleiche Notizen zusammen, verschiebt falsch einsortierte und archiviert Ereignisse nach zwei Wochen. Nennen zwei Notizen dieselbe Sache, entscheidet es, ob die spätere die frühere ersetzt.

**Beim Umschreiben darf nichts Wichtiges verloren gehen.** Modelle glätten gern einen Satz und lassen dabei das „niemals“ weg. Deshalb wird jede neue Fassung mit dem Original verglichen, ohne Modell: Jeder Pfad, Name, jede Zahl und jedes Datum muss erhalten bleiben, ebenso jeder Satz mit „niemals“, „immer“, „muss“ oder „nur“. Eine Fassung, die durchfällt, wird verworfen.

Jede Änderung steht im Verlauf der Notiz und lässt sich rückgängig machen. Archivierte Notizen bleiben dauerhaft erhalten: Agenten bekommen sie nicht, aber eine Suche findet sie weiterhin.

<details class="more">
<summary>Die Aufräumroutine, Schritt für Schritt</summary>

**Zusammenführen und verschieben.** Fast gleich sind Notizen ab einer Ähnlichkeit von 0,7. Notizen, die versehentlich als deine gespeichert wurden, wandern in das Projekt, zu dem sie gehören. Die Aufräumroutine zeigt dem Hilfsmodell bis zu 20 gekennzeichnete Notizen mit ihren Diffs.

**Ersetzte Notizen.** Sie findet Paare von Notizen, die dieselbe Sache nennen (eine Datei, einen Pfad, eine Einstellung, einen exakten Namen …), höchstens 40 am Tag, und das Hilfsmodell ordnet jedes ein. Duplikat: Die schwächere wird archiviert, aber nur, wenn die behaltene Notiz mindestens vier Fünftel ihrer Inhaltswörter und alle ihre Pfade, Befehle, Zahlen, Daten und verbindlichen Sätze enthält. Ersetzt: Die ältere wird archiviert, mit dem Datum, ab dem sie nicht mehr stimmte. Bedingt und verschieden: Beide bleiben. Eine schlechter belegte Notiz tritt nie an die Stelle einer besser belegten.

**Trigger.** Für Regeln und Stolperfallen ohne Trigger sucht sie passende Befehlswörter. Die meisten bekommen keine. Ein Muster darf bei höchstens 5 % der letzten 500 Befehle des Projekts auslösen. Nur du kannst eine Regel hart machen.

**Was beim Umschreiben bleiben muss.** Jeder Pfad, jeder Dateiname, jeder Abschnitt in Backticks, jedes zitierte Wort, jedes Datum, jede Zahl und jede Version muss noch da sein. Jeder Satz mit „niemals“, „immer“, „nicht“, „muss“, „nur“ oder „nicht mehr“ braucht eine Entsprechung mit mindestens 60 % seiner übrigen Inhaltswörter. Der Bericht listet auf, was bei einer abgelehnten Fassung verloren gegangen wäre.

**Zusammenfassungen.** Ein Bereich mit mehr als 2.400 Zeichen an Notizen bekommt **Themen**, und ein Projekt ein **Profil**, in dem seine dauerhaften Regeln zuerst stehen. Lange Notizen, die sich wie ein Verlauf lesen (eine Version, ein Datum, mehrere Pfade), werden ins Wiki geschrieben, sobald sie eine Woche alt sind, und durch einen einzeiligen Verweis ersetzt. Eine Konvention, die noch nicht in der `AGENTS.md` des Projekts steht, kann zu einem **Vorschlag** dafür werden, höchstens drei pro Durchlauf. In dein Projekt wird nichts geschrieben, bis du auf **Hinzufügen** klickst.

**Aus Unterhaltungen lernen**, standardmäßig eingeschaltet, liest, was du geschrieben hast, und die letzte Antwort jedes Agenten in jeder Runde, niemals Tool-Ausgaben. Es korrigiert Notizen, die sich in der Unterhaltung als falsch erweisen, und behält höchstens drei Dinge am Tag, die kein Agent gespeichert hat.

**Die bewertete Stichprobe.** Das Hilfsmodell bewertet außerdem bis zu 20 Notizen, die am letzten Tag ungefragt übergeben wurden, jeweils mit der Nachricht, zu der sie kamen: 2 eindeutig hilfreich, 1 thematisch passend, 0 ohne Bezug. Nur die Bewertungen bleiben erhalten, und **Lernen** in den Einstellungen zeigt den Anteil, der in den letzten 30 Tagen als eindeutig hilfreich bewertet wurde.

</details>

### Für Artikel gilt derselbe Maßstab

Wiki-Memory ist ein Ordner mit gewöhnlichen Markdown-Dateien: `wiki/` für die Artikel, `raw/` für ihre Quellen, eine `index.md` und eine `log.md`. Einmal am Tag markiert Hydor ohne Modell jeden Artikel als veraltet, dessen Dateien sich geändert haben, und das Hilfsmodell überarbeitet bis zu fünf.

Eine Überarbeitung kann ersetzen, was einer neueren Quelle widerspricht, muss aber jede gestrichene Aussage mit einem Grund auflisten. Lässt sie ohne Begründung mehr als ein Fünftel des Artikels weg, wird sie abgelehnt. Behält sie weniger als die Hälfte, wird sie immer abgelehnt. Den Rest erklärt die [Dokumentation zu Wiki-Memory](/docs/wiki-memory).

<details class="more">
<summary>Aufteilung, Bereiche und Weiterleitungen</summary>

Ein Artikel mit mehr als 12.000 Zeichen wird in eine Übersichtsseite und Teile aufgeteilt, die mindestens 90 % des Textes behalten. Ab zehn Artikeln werden sie in **Bereiche** gruppiert, jeder mit einer **Übersichtsseite** der wichtigsten Fakten, damit ein Agent eine Übersichtsseite statt des ganzen Index lesen kann. Ein Artikel, der in einem anderen aufgegangen ist, bleibt als Weiterleitung bestehen.

</details>

## Bedeutung, auf deinem eigenen Computer

Die Suche nach Bedeutung braucht ein Modell, und Hydor führt es auf deinem Computer aus, auf der CPU: LightOns [mDenseOn](https://huggingface.co/lightonai/mDenseOn) mit 307 Millionen Parametern, 768 Dimensionen und neun Sprachen. Für die Suche wird keine Notiz irgendwohin gesendet.

Aus jeder Notiz werden 768 Zahlen. Wie üblich gespeichert belegen sie 3.072 Byte, weit mehr als der Text der Notiz selbst. Hydor behält für jede Zahl 4 Bit, eine von 16 Stufen, die an ihre Dimension angepasst sind, und der Vektor einer Notiz passt in 384 Byte.

<!-- figure: bits -->

So grob zu runden kostet fast nichts. Auf zehn Retrieval-Datensätzen änderte sich nDCG@10 gegenüber voller Präzision im Mittel um −0,05 Punkte und auf dem schlechtesten um −0,27.

<details class="more">
<summary>Das Modell, die Stufen und die Bewertung</summary>

Hydor führt [eine 8-Bit-ONNX-Version](https://huggingface.co/algoprog/mDenseOn-ONNX) des Modells in einem kleinen Python-Worker aus, der nach fünf Minuten Leerlauf stoppt. Der Download ist etwa 340 MB groß, die Python-Umgebung belegt noch einmal etwa 150 MB, und geladen braucht das Modell 0,55 GB Arbeitsspeicher. Auf SciFact und NFCorpus lag es höchstens 0,2 nDCG@10-Punkte von der vollen Präzision entfernt.

Die 16 Stufen pro Dimension wurden mit Lloyd–Max (eindimensionales k-means) an 32.400 Texten in den neun Sprachen des Modells angepasst. Die Anfrage bleibt in voller Präzision. Hydor baut einmal pro Anfrage eine Nachschlagetabelle und bewertet dann jeden Vektor in einem Durchgang, indem es die Einträge zu seinen Bytes summiert. Jeden Wert durch die Länge des gespeicherten Vektors zu teilen, senkte den mittleren Verlust von −0,24 auf −0,05, ohne Mehraufwand bei der Suche. Der schlechteste Datensatz war SciDocs.

Wird der freie Arbeitsspeicher knapp, liest jede Suche die Vektoren als Stream aus der Datenbank. Der Start einer Sitzung wartet höchstens 1,5 Sekunden auf den Worker, sonst nutzt er nur Wörter.

</details>

### Kleine Modelle bekommen weniger

Custom kann Modelle mit kleinen Kontextfenstern ausführen, in denen ein großzügiges Memory die Arbeit verdrängen würde. Dort bekommt das Memory einen Anteil des Fensters und keine feste Größe.

<!-- figure: window -->

<details class="more">
<summary>Die drei Klassen</summary>

Ein Fenster unter 12.000 Tokens ist **tiny**. Bis etwa 33.000 ist es **lean**, wenn das Modell nicht über OpenRouter läuft. Der Rest ist **full**, ebenso Claude Code, Codex und ACP-Agenten, die ihren Kontext selbst verwalten.

Ein tiny-Fenster bekommt einen Block von höchstens 6 % seiner Größe, mit höchstens drei Notizen, ohne Index und ohne Ergänzungen bei Nachrichten oder Dateizugriffen. Ein lean-Fenster bekommt höchstens 6 %, fünf Notizen, einen kurzen Index und eine Notiz zu einer Nachricht. Am Ende einer Runde bekommt ein lean-Fenster 1 Notiz mit höchstens 600 Zeichen und ein tiny-Fenster keine. In einem Test mit einem Projekt von 150 Notizen war der Block 1.668 Zeichen groß bei einem 8k-Modell, 3.776 bei einem 32k-Modell und 7.323 bei einem 200k-Modell.

</details>

## Was die anderen Sitzungen gerade tun

Das Memory hält fest, was gelernt wurde. Es kann einem Agenten nicht sagen, dass eine andere Sitzung im selben Ordner mitten in einem Refactoring steckt oder schon das Modell trainiert, um das du gleich bitten wolltest.

Deshalb erfährt ein Agent mit deiner ersten Nachricht auch von den Sitzungen, deren Arbeit seine eigene berühren könnte: ihre Aufgabe, den Schritt, bei dem sie sind, ihre Jobs und ihre nicht committeten Dateien. Er soll ihre Änderungen in Ruhe lassen und ihnen zuerst schreiben, falls sich die Arbeit in die Quere käme. Es kann Hunderte Sitzungen geben, also bekommt jede aus letzter Zeit eine Punktzahl, und höchstens fünf werden erwähnt. Ändere unten eine Sitzung und sieh, wann sie eine Erwähnung wert ist.

<!-- figure: sessions -->

Es gibt noch eine letzte Absicherung. Ändert ein Agent eine Datei, die eine andere arbeitende Sitzung geändert und nicht committet hat, wird ihm das gesagt, einmal pro Datei, und die Änderung wird nie blockiert.

<details class="more">
<summary>Wie Sitzungen ausgewählt werden, und woraus sich die Punktzahl ergibt</summary>

Von den 400 neuesten Sitzungen betrachtet Hydor die, die gerade arbeiten, Jobs laufen haben oder in den letzten 3 Stunden aktiv waren. Die eigenen Hydor-Subagenten der Sitzung und ihren leitenden Agenten lässt es aus, andere Subagenten desselben leitenden Agenten nicht. Spätere Nachrichten erwähnen nur, was neu ist. Vertrauliche Sitzungen und die anderer Personen werden nie genannt. Ein Agent kann mit dem Tool `sessions_at_work` mehr abfragen: eine andere Suchanfrage, alle Projekte, bis zu 48 Stunden zurück oder eine Sitzung im Detail.

- **Ort.** Dasselbe Arbeitsverzeichnis (der nächste Ordner mit `.git`) bringt 3. Dasselbe Repository in einem anderen Worktree oder dasselbe Projekt bringt 1,5.
- **Dateien.** Nicht committete Dateien bringen 4 plus 0,5 je Datei bis zu fünf, wenn auch diese Sitzung sie geändert hat, sonst 1,5 plus 0,1 je Datei bis zu zehn.
- **Aktivität.** 2 für eine arbeitende Sitzung, 1,5 für eine, die auf dich wartet, sonst e<sup>−Alter / 1 h</sup>. Laufende Jobs bringen 1,5 dazu.
- **Aufgabe.** Bis zu 4, aus dem Kosinus zwischen Nachricht und Sitzung und dem BM25-Treffer der Wörter der Nachricht gegen Titel und Anfragen der Sitzung. Ein Kosinus von 0,6 oder mehr bringt 1 dazu.

Nur Sitzungen mit 4 oder mehr Punkten werden erwähnt, ein gemeinsamer Ordner allein reicht also nicht. Die Vektoren sind die, die das Suchfeld ohnehin speichert, vom selben Modell auf deinem Computer. Auf einer Kopie der Sitzungen einer Installation dauerte die Auswahl von 2 aus 13 Kandidaten 0,7 Sekunden.

Welche Dateien jede Sitzung geändert hat, entnimmt der Indexer den Transkripten, die er ohnehin liest. `git status --porcelain` zeigt, welche davon nicht committet sind, und Hydor speichert das Ergebnis 10 Sekunden lang zwischen. Claude Code erfährt von einem Konflikt kurz vor der Änderung über einen `PreToolUse`-Hook, Custom mit der Antwort des Bearbeiten-Tools, Codex und ACP-Agenten mit ihrem nächsten Aufruf von Hydor oder deiner nächsten Nachricht.

</details>

## Hilft es?

Jeder Teil des Designs musste in Sitzungen helfen, auf die er nicht abgestimmt war. Wir haben die Notizen so wiederhergestellt, wie sie kurz vor jeder Nachricht echter Sitzungen aussahen, die Uhr auf diesen Moment gestellt und die Nachricht durch zwei Builds von Hydor geschickt. Danach bewerteten Sprachmodelle jeden Eintrag, den einer der Builds übergab, ohne zu wissen, von welchem er kam: ohne Bezug, thematisch passend oder eindeutig hilfreich. Abgestimmt haben wir auf 40 Sitzungen, getestet auf 40 anderen mit 934 Nachrichten.

Der erste Vergleich gilt einer einfachen Baseline: einer festen Schwelle und einer Suche, die nur den Text der jeweiligen Nachricht nutzt. Der zweite ergänzt Suchschlüssel und die beiden Anpassungen für deine eigenen Notizen und für Notizen, die niemand nutzt.

<!-- figure: results -->

**Hydor sagt weniger, und mehr davon ist richtig.** Gegenüber der Baseline übergibt es in einer Sitzung weniger als halb so viele Einträge ohne Bezug und etwa zwei Fünftel weniger Zeichen.

**Schweigen hat einen Preis.** Es übergibt auch etwa ein Fünftel weniger eindeutig hilfreiche Einträge. Bei Notizen liegt dieser Rückgang im Rauschen des Tests. Bei Wiki-Zeilen nicht.

**Suchschlüssel holen das meiste zurück.** Bei späteren Nachrichten steigt der Anteil der gefundenen hilfreichen Notizen von 70 % auf 92 %, für 32 Zeichen mehr pro Nachricht und einen Anstieg bei Notizen ohne Bezug, der im Rauschen bleibt.

<details class="more">
<summary>Die Tabellen, mit Intervallen</summary>

Die Baseline setzt die Schwelle zu Beginn fest auf 2,3 und später auf 3,0. Sie sucht zu jeder Nachricht nur mit deren eigenem Text, auch zu jeder Subagenten-Antwort und jeder Mitteilung. Für Wiki-Zeilen nutzt sie einen festen Kosinus von 0,35, Skill-Hinweise gibt sie bei zwei gemeinsamen Wörtern, und Regeln vor Befehlen gibt sie keine. Von den 934 Testnachrichten kamen 537 vom System, darunter Mitteilungen und Antworten von Subagenten. Vier Bewertungsmodelle stimmten mit einem gewichteten Kappa von 0,85 bis 0,95 überein. In jeder Zelle steht zuerst die Baseline, dann Hydor ohne Suchschlüssel.

| Wo | Einträge pro Nachricht | Ohne Bezug pro Nachricht | Als eindeutig hilfreich bewertet | Gefundene hilfreiche Einträge des Bestands |
|---|---|---|---|---|
| Erste Nachrichten | 3,10 → 1,77 | 1,55 → 0,70 | 15 % → 20 % | 95 % → 74 % |
| Spätere eingetippte Nachrichten | 0,57 → 0,35 | 0,27 → 0,14 | 24 % → 32 % | 79 % → 65 % |
| Fortsetzungen | 1,76 → 0,10 | 1,38 → 0,03 | 8 % → 67 % | 4 → 2 von 4 |
| Wiki-Zeilen | 0,29 → 0,16 | 0,13 → 0,05 | 26 % → 36 % | 87 % → 65 % |
| Skill-Hinweise (erste Nachrichten) | 1,95 → 0,28 | 1,52 → 0,15 | 6 % → 9 % | 5 → 1 von 5 |

Der Rückgang bei Einträgen ohne Bezug geht in jeder Zeile über das Rauschen hinaus (erste Nachrichten: −0,85, Intervall −1,25 bis −0,47). Bei hilfreichen Einträgen liegt der Rückgang bei ersten Nachrichten im Rauschen (−0,21, Intervall −0,50 bis +0,08). Nur Wiki-Zeilen zeigen einen Verlust jenseits des Rauschens.

Suchschlüssel und die beiden Anpassungen, ohne → mit, auf denselben 40 Testsitzungen, mit 95-%-Intervallen aus einem gepaarten Bootstrap über Nachrichten (10.000 Ziehungen):

| Wo | Einträge pro Nachricht | Ohne Bezug pro Nachricht | Als eindeutig hilfreich bewertet | Gefundene hilfreiche Einträge des Bestands | Zeichen pro Nachricht |
|---|---|---|---|---|---|
| Spätere eingetippte Nachrichten (329) | 0,35 → 0,46 | 0,14 → 0,17 (+0,03 [−0,00; +0,07]) | 30 % → 30 % | 70 % → 92 % (+0,22 [+0,04; +0,39]) | 139 → 172 (+32 [+11; +54]) |
| Erste Nachrichten (40) | 1,77 → 2,23 | 0,75 → 0,97 (+0,22 [+0,00; +0,45]) | 24 % → 22 % | 74 % → 87 % (+0,13 [−0,11; +0,41]) | 664 → 814 (+150 [+8; +304]) |

Bei Fortsetzungen, eingefügten Nachrichten, Wiki-Zeilen und Skill-Hinweisen sind ein paar Zeichen mehr bei eingefügten Nachrichten (+17 [+5; +30]) die einzige Änderung jenseits des Rauschens. Das Design ohne Suchschlüssel ist das jeweils rechte in der ersten Tabelle, erneut bewertet. Dieselben Einträge lagen ein paar Punkte auseinander (erste Nachrichten: 20 % gegenüber 24 % eindeutig hilfreich, 0,70 gegenüber 0,75 ohne Bezug), etwa so viel wie das Rauschen der Bewertungsmodelle. Auf den Entwicklungssitzungen hoben Suchschlüssel allein den Recall bei späteren eingetippten Nachrichten um +0,45 [+0,13; +0,73], bei unveränderter Präzision.

</details>

### Regeln, nachgespielt

Wir haben auch jeden Befehl der Testsitzungen gegen die Trigger nachgespielt, die die Aufräumroutine vorgeschlagen hatte. Sie übergaben 505 Notizen. Einzeln bewertet halfen 241 in diesem Moment, 172 waren thematisch passend, und 92 kamen zur falschen Zeit.

Ein Ergebnis hat das Design verändert. Wir haben uns jede Anfrage angesehen, die die Person wiederholen musste, und eine Regel vor einem Befehl hätte keine einzige davon verhindert. Es ging immer um Unerledigtes: einen Commit, ein Deployment, eine ETA als Zeitspanne ab jetzt. Deshalb gibt es Regeln für das Ende einer Runde.

Über 114 Sitzungen nachgespielt, kamen die Regeln zum Committen und zum Ausliefern 25-mal zurück. Sieben davon trafen etwas wirklich Unerledigtes, 12 waren thematisch passend und 6 falsch. Alle 4 falschen Commit-Erinnerungen gehen auf das Nachspielen selbst zurück, das raten muss, was committet war, während die App den echten `git status` liest.

<details class="more">
<summary>Rundenende, Zitate und ersetzte Notizen in Zahlen</summary>

**Regeln vor einem Befehl.** Etwa 8 Auslösungen und 4.800 Zeichen pro Sitzung. Nur 3 von 82 `recall`-Aufrufen zu Abläufen kamen nach einer Auslösung derselben Notiz.

**Regeln am Ende einer Runde.** Die Runden der 40 Entwicklungssitzungen, der 40 Testsitzungen und von 34 weiteren, in denen die Person eine Anfrage wiederholen musste. Eine Runde wird übersprungen, solange die eigene Arbeit der Sitzung läuft oder sie wartet. Blind bewertet.

| Regel | Erinnerungen | Wirklich Unerledigtes getroffen | Thematisch passend | Falsch |
|---|---|---|---|---|
| Commit (`end:uncommitted`, von der Aufräumroutine auf einer Kopie vorgeschlagen) | 13 | 4 | 5 | 4 |
| Ausliefern nach einem Push nach main (`end:after git push * main unless systemctl restart`, mit `@project`) | 12 | 3 | 7 | 2 |
| Eine ETA als Zeitspanne ab jetzt (der Teil zu Uhrzeiten) | 4 | 2 | 2 | 0 |
| Eine zweite ETA-Prüfung für eine Antwort, die sagt, dass die Arbeit noch läuft, und keine Zeit nennt | 30 | 0 | 23 | 7 |

Die Regeln zum Ausliefern und zur ETA sind die beiden, die die Person in ihrem Profil führt, für das Nachspielen als Notizen geschrieben. Die zweite ETA-Prüfung traf keinen der Fälle, in denen die Person nach einer ETA fragen musste, und ist deshalb aus. Runden zu überspringen, während die eigene Arbeit der Sitzung lief, sparte etwa zwei Fünftel der Erinnerungen, und bis auf eine war keine davon nötig.

**Deine Worte.** Agenten schrieben dem Nutzer 128 Notizen zu. In einer blinden Durchsicht von 60 hatte der Nutzer 36 ausdrücklich gesagt, 14 angedeutet und bei 10 nichts dergleichen gesagt. Mit dem besten Zitat, das ein Agent finden konnte, akzeptierte die Prüfung 30 der 36 ausdrücklichen Aussagen, 7 der 14 Andeutungen und 6 der 10 unbelegten Behauptungen. Sie trennt Material von außen von deinen Worten, übersieht aber oft, wenn ein Agent zu viel in sie hineinliest. Bei drei Vierteln aller Speichervorgänge (632 von 823) waren Daten von außen im Spiel. Würden Antworten von Subagenten nur zählen, wenn der Subagent selbst Daten von außen gelesen hatte, entfiele die Markierung bei nur 8 der 55 Fälle, die allein wegen Subagenten markiert wurden. Deshalb umfasst die Regel alle Antworten von Subagenten.

**Ersetzte Notizen.** Auf einer Kopie des Memorys (604 Notizen) fragten vier Durchläufe der Aufräumroutine nach 160 Paaren: 132 verschieden, 18 bedingt, 7 ersetzt und 3 Duplikate. Die Bewertungsmodelle hielten 79 von 80 Zuordnungen einer Stichprobe für richtig oder vertretbar (die eine falsche: ein Duplikat). Von den 9 angewendeten Umschreibungen verlor keine etwas Wichtiges und 1 ein Detail. Von den 3, die die Erhaltungsprüfung zurückhielt, hatte 1 etwas Wichtiges verloren. Eine Notiz umzuschreiben, um die Bedingung der anderen aufzunehmen, ist aus: Was das gegenüber dem Behalten beider bringt, wurde nie gemessen.

**Typen.** Die Einordnungen des Hilfsmodells stimmten mit denen eines einzelnen Bewerters bei einem Kappa von 0,64 überein. Keine Regel, Stolperfalle oder Präferenz stufte es als Ereignis ein.

</details>

### Ausprobiert und verworfen

Viele gute Ideen haben das Nachspielen nicht überlebt.

- **Das Speichern nahe einer anderen Notiz blockieren.** Das hätte ein Drittel aller neuen Notizen verhindert, und von 60 bewerteten Fällen waren nur 11 echte Duplikate oder Aktualisierungen. Also wird gespeichert, und die ähnlichen Notizen werden aufgelistet.
- **Eine kürzere Antwort auf `recall`.** Nur die Notizen zu zeigen, die sich abheben, kürzte sie auf ein Viertel ihrer Länge, aber Agenten zitierten danach Notizen von jedem Rang. Sie hätte 24 % der Notizen gezeigt, die sie nutzten, gegenüber 93 %.
- **Verweise auf knapp Verfehltes.** Eine Zeile für jede Notiz knapp unter der Schwelle verwies in 5 % der Fälle auf eine eindeutig hilfreiche Notiz und in etwa 67 % auf eine ohne Bezug.
- **Ein Benjamini–Hochberg-Filter** anstelle der Schwelle verlor bei späteren Nachrichten eindeutig hilfreiche Notizen und schwieg bei ersten weit häufiger, ohne Gewinn an Präzision.
- **Ein ACT-R-Prior** aus der Kognitionswissenschaft anstelle des einfachen Zuschlags für aktuelle Notizen sagte nicht besser als dieser voraus, welche Notizen genutzt würden. Beide lagen nahe am Zufall.

<details class="more">
<summary>Die Zahlen, und fünf weitere</summary>

- **`recall`.** In der kürzeren Form schrumpfte die Antwort von 11.314 auf 2.868 Zeichen pro Aufruf. Es zeigt 25 Notizen vollständig.
- **Das Speichern blockieren.** Bei einer Ähnlichkeit von 0,80 hätte das 33 % der neuen Notizen verhindert.
- **ACT-R** (d = 0,5): über 291 Sitzungsstarts AUC 0,528 [0,518; 0,539] gegenüber 0,526 [0,514; 0,539] für die Nutzung innerhalb von 14 Tagen.
- **Notizen zu Vorfällen in Runbooks zusammenfassen:** Auf einer Kopie des echten Memorys wurde 1 von 33 Gruppen akzeptiert.
- **Eine Hubness-Korrektur** (nach Art von CSLS) brachte auf den Entwicklungssitzungen keinen Gewinn.
- **Beim Ende einer Aufgabe suchen.** Die Mitteilung eines Programms, dass eine Hintergrundaufgabe beendet ist, fand dort so viele hilfreiche Notizen wie die Baseline, aber etwa drei Einträge ohne Bezug je hilfreichem. Die folgenden Schritte kommen mit den Befehlen, über Trigger.
- **Beim Start eines Subagenten mit Teilen seines Auftrags suchen.** Das fand 7 von 7 eindeutig hilfreichen Notizen statt 3 von 7, aber 2,40 Notizen ohne Bezug pro Auftrag statt 0,88, bei einer Präzision von 0,04.
- **Regeln anhand deiner Eingaben anbieten**, nachgespielt über einen Monat eingetippter Nachrichten, fing 2 von 35 Wiederholungen der Person ab, bevor sie passierten.

</details>

Diese Ergebnisse gelten für eine Person und eine Installation. Das Nachspielen stellt die Notizen zu jeder Nachricht wieder her, nutzt aber das Wiki und die Skills in dem Stand, den sie beim Durchlauf hatten. Nutzungszahlen sind Schätzungen, und ein Eintrag ohne Bewertung zählt nie als hilfreich.

## Was du siehst, und was bei dir bleibt

Dein Memory kannst du lesen und korrigieren. **Einstellungen → Funktionen → Memory** zeigt dein Profil, jede Notiz mit ihrem Verlauf und was das letzte Aufräumen geändert hat. Der Tab **Memory** eines Projekts enthält seine Notizen, Wiki-Artikel und Dokumente in einer Liste.

- **Rückgängig machen.** Nach einer Antwort öffnet der Chip **Memory · 1 hinzugefügt**, was ein Agent gespeichert hat, mit **Diese Änderung rückgängig machen**. **Änderungen** leistet dasselbe für die Aufräumroutine. Gelöschte Notizen bleiben 30 Tage, archivierte dauerhaft.
- **Warum eine Notiz da ist.** Ihr Dialog sagt, wer sie geschrieben hat, woher man es weiß, wann sie gilt und wie oft Agenten sie bekommen und genutzt haben. Eine Notiz, die einer anderen widerspricht, steht direkt hinter ihr.
- **Ausschalten.** Der Schalter **Memory** schaltet es für alle Sitzungen aus, das Menü einer Sitzung für diese eine. **Aus Unterhaltungen lernen**, **Automatisch aufräumen** und **Bedeutungssuche** haben je einen Schalter, und Wiki-Memory ist für jedes Projekt an oder aus.
- **Vertrauliche Sitzungen** speichern nichts, werden nie zum Lernen gelesen und nutzen kein Wiki-Memory.

Notizen liegen in der Datenbank der App und Wikis in einfachen Dateien, beides auf deinem Computer. Nur das Hilfsmodell, das du auswählst, liest darüber hinaus etwas: Notizen, deine Worte und die letzten Antworten der Agenten, Dokumente und Commit-Nachrichten, aus denen Geheimnisse vorher entfernt werden. Wähle ein Modell, das auf deinem eigenen Computer läuft, und nichts verlässt ihn. [Was deinen Computer verlässt](/docs/privacy) listet jede Verbindung auf.

Die Dokumentation geht weiter ins Detail: [Wie Memory funktioniert](/docs/how-memory-works), [Memory im Inneren](/docs/memory-internals) und die Seiten des Leitfadens zu [Memory](/docs/memory) und [Wiki-Memory](/docs/wiki-memory). Oder frag einen Agenten, woran er sich bei einem Projekt erinnert.
