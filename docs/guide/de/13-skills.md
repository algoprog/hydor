# Skills

Skills sind schriftliche Methoden, die Agenten laden, wenn eine Aufgabe eine braucht: wie man eine Frage recherchiert, einen Fehler aufspürt, ein Projekt plant, ein Word-Dokument erstellt oder nach einer Aufgabe aufräumt. Jeder Skill, den Agenten nutzen können, steht auf einer Seite, [Einstellungen → Agenten → Skills](/settings?s=skills): die mit der App gelieferten, deine eigenen, die deiner Plugins, die von Claude Code und Codex selbst und die deiner Projekte. Die Schalter dort gelten für alle Sitzungen; ein Projekt kann jeden Skill für seine eigenen Sitzungen andersherum schalten. Dieses Thema behandelt sie alle, die Skills, die Agenten mit deiner Zustimmung lernen, und Schlüsselwörter, die einen Skill für Custom einbinden.

![Einstellungen → Agenten → Skills: alle Skills, die Agenten nutzen können, gruppiert nach ihrem Zweck](images/skills.webp)

## Was ein Skill ist

Ein Skill ist eine kurze Anleitung, der ein Agent bei einer bestimmten Art von Arbeit folgt. Jeder Skill ist ein Ordner mit einer Datei namens SKILL.md: ein Name, eine Zeile dazu, wann er zu verwenden ist, dann die Schritte, die Prüfungen und die Fehler, die man vermeiden sollte. Manche Skills bringen auch eigene Dateien mit: Beispiele, Vorlagen oder kleine Skripte, die die Schritte verwenden.

Agenten lesen nicht ständig jeden Skill. Zu Beginn einer Sitzung sieht ein Agent nur den Namen jedes Skills und seine Zeile „wann zu verwenden“. Passt eine Aufgabe zu einem Skill, lädt der Agent ihn und folgt ihm. Eine Begrüßung, eine kurze Frage oder eine kleine, klare Änderung braucht keinen.

## Woher Skills kommen

Die Skills-Seite zeigt Skills aus fünf Quellen, jeweils in der Zeile markiert:

- **Eingebaut**: die Skills, die mit der App kommen (mehr als sechzig). Sie werden mit der App aktualisiert.
- **Eigene**: Skills, die du auf dieser Seite geschrieben hast, die du genehmigt hast, nachdem ein Agent sie vorgeschlagen hat, die von anderen Agenten auf diesem Computer kopiert wurden (siehe [Von anderen Assistenten übernehmen](/guide/memory#bring-in-from-other-assistants)) oder die du selbst in deinen Skills-Ordner gelegt hast.
- **Von Plugins**: die Skills der [Plugins](/guide/plugins), die du aktiviert hast. Sie kommen und gehen mit ihrem Plugin.
- **Claude Code und Codex**: die eigenen Skills der Agenten in ihren eigenen Ordnern. Nur dieser Agent und [Custom](/guide/custom) erhalten sie.
- **In Projekten**: die eigenen Skills eines Projekts, die nur seine Sitzungen erhalten. Du änderst sie im Tab **Skills** des Projekts: siehe [Einem Projekt eigene Skills geben](/guide/projects#give-a-project-skills-of-its-own).

Die ersten drei bilden die Skill-Bibliothek, die jeder Agent erhält, den die App startet. Ein Agent kann auch Skills nennen, die er bevorzugt: Passt einer davon zur Aufgabe, lädt er ihn, bevor er anfängt. Siehe [Agenten](/guide/agents).

## Welche Agenten welche Skills erhalten

Jede Sitzung, die die App startet, erhält die Skill-Bibliothek:

- **Claude Code** erhält sie als Plugin namens „hydor“, daher steht diesen Skills der Name voran: hydor:research, hydor:writing und so weiter.
- **Codex** erhält sie als zusätzlichen Ordner mit Skills.
- **Custom**, der App-eigene Agent, erhält seine Skills nach Namen, in Gruppen, und kann auch danach suchen, was die Arbeit erfordert. Siehe [Custom](/guide/custom).
- **Andere Agenten** (Gemini CLI, OpenCode und die übrigen) erhalten die Liste der Skills, jeweils mit der Datei, die zu lesen ist, wenn einer passt.

Sitzungen, die außerhalb der App gestartet werden, in einem Terminal oder in VS Code, sehen die Bibliothek nicht. Nichts davon wird in deine Einstellungen von Claude Code oder Codex geschrieben.

Eine Sitzung in einem Projekt erhält die eigenen Skills des Projekts zusammen mit denen der Bibliothek, jeweils so, wie das Projekt sie schaltet (siehe [Einen Skill für dieses Projekt ein- oder ausschalten](/guide/projects#turn-a-skill-on-or-off-for-this-project)). Ein Skill eines Projekts mit dem Namen eines Bibliotheks-Skills ersetzt diesen in den Sitzungen des Projekts.

Deine eigenen Skills haben Vorrang vor den eingebauten: Ein eigener Skill mit dem Namen eines eingebauten Skills ersetzt diesen. Ein Skill eines Plugins mit einem Namen, den die Bibliothek schon hat, wird weggelassen; auf der Seite seines Plugins steht, welchen Skill Agenten stattdessen erhalten.

Custom liest Skills aus mehreren Ordnern, in dieser Reihenfolge: die eigenen Skills des Projekts (in seinen Ordnern `.claude/skills` und `.agents/skills`), die eigenen Skills von Claude Code und Codex in deinem Home-Ordner, dann die Bibliothek. Wenn zwei Skills denselben Namen haben, gewinnt der zuerst gefundene. So erreicht ein Skill, den du für Claude Code oder Codex schreibst, auch Custom, solange sein [Schalter](#turn-a-skill-on-or-off) eingeschaltet ist. Custom übernimmt bis zu 200 Skills, davon höchstens 40 aus dem Projekt und von dir; seine Anweisungen nennen sie nach Gruppen (die eigenen des Projekts, deine, dann die Gruppen der Bibliothek wie Programmierung oder Dokumente), statt jeden einzeln aufzulisten.

## Sehen, wann ein Agent einen Skill verwendet

Wenn ein Agent einen Skill lädt, erscheint in der Unterhaltung ein kleines Label: **Skill wird verwendet** research, mit einem Ladekreis, solange der Agent ihn liest. Das funktioniert bei Claude Code, Codex und Custom gleichermaßen.

Klicke auf das Label, um den Skill zu lesen: was er sagt, wann er gilt und seinen Verlauf. Gehört der Skill nicht zur Bibliothek der App, sagt das Fenster es: Er stammt aus dem eigenen Skills-Ordner des Agenten oder aus dem des Projekts. In einem Projekt öffnet das Label den eigenen Skill des Projekts, wenn der Agent diesen verwendet hat: Das Abzeichen im Fenster zeigt den Namen des Projekts, und **Die Skills des Projekts** öffnet seinen Tab „Skills“.

Wenn deine eigenen Worte einen Skill in eine Custom-Sitzung gebracht haben, sagt das Label, welche Worte es waren: „eingebunden durch „research“ in deiner Nachricht“. Siehe [Skills anhand von Schlüsselwörtern einbinden](#bring-skills-in-by-keywords).

Jedes Laden eines Skills durch einen Agenten zählt als eine Verwendung. Die Zeile eines Bibliotheks-Skills zeigt, wie oft er verwendet wurde und wann zuletzt.

## Die Skills-Seite öffnen

Gehe zu **Einstellungen → Agenten → Skills** ([öffnen](/settings?s=skills)). Öffne auf einem Smartphone die Einstellungen und tippe dann unter „Agenten“ auf **Skills**.

Von oben nach unten hat die Seite:

- neben dem Titel der Seite **Neuer Skill** und das Menü **⋯**: **Passende Skills vorschlagen**, **Skills anhand von Schlüsselwörtern einbinden**, **Dein Skills-Ordner** (öffnet ihn in Dateien), **Mit Plugins erweitern** (öffnet [Einstellungen → Plugins](/settings?s=plugins)) und **So erhalten Agenten Skills**;
- eine Gruppe mit den von Agenten vorgeschlagenen Skills, wenn es welche gibt (siehe [Einen vorgeschlagenen Skill genehmigen, bearbeiten oder verwerfen](#approve-edit-or-dismiss-a-proposed-skill)); ihr (i) sagt, dass nichts gespeichert wird, bevor du es genehmigst;
- ein Suchfeld und eine Reihe von Filtern: **Alle**, **Eingebaut**, **Eigene**, **Von Plugins**, **Claude Code und Codex** und **In Projekten**. Nur die mit Skills werden angezeigt;
- die Skills, in Gruppen nach ihrem Zweck (der Titel jeder Gruppe nennt, wie viele sie enthält, und eine lange Gruppe zeigt ihre ersten acht mit **Alle anzeigen**): **Arbeitsweisen**, **Schreiben**, **Dokumente**, **Recherche und Web**, **Planung und Entscheidungen**, **Daten und Zahlen**, **Design und Bilder**, **Programmierung**, **KI-Modelle** und **Diese App**; dann **Eigene von Claude Code**, **Eigene von Codex** und je eine Gruppe für jedes Projekt mit eigenen Skills;
- ganz unten deine entfernten Skills, die du wiederherstellen kannst.

Jeder Skill ist eine Zeile: sein Name (klicke darauf, um den Skill zu öffnen), eine Zeile dazu, wofür er gedacht ist, sein Schalter und ein (i), das sagt, woher er kommt und wie oft er verwendet wurde. Die eigenen Skills von Claude Code und Codex werden so aufgelistet, wie jeder Ordner sie hat: deine und die, die mit den Agenten kommen. Die eigenen Skills eines Projektordners (in seinem `.claude/skills`) stehen im Tab **Skills** dieses Projekts.

## Einen Skill finden

Tippe in das Suchfeld: Es sucht in den Namen der Skills, in ihrem Zweck und im Namen ihres Plugins oder Projekts. Drücke Esc oder das Kreuz, um es zu leeren. Wähle einen Filter, um nur Skills einer Art zu sehen.

Du kannst einen Skill auch über das Suchfeld der App finden (Strg+K, ⌘K auf einem Mac): Tippe seinen Namen oder seinen Zweck. Skills erscheinen unter **Skills**, und beim Auswählen öffnet sich diese Seite bei ihm.

## Einen Skill ein- oder ausschalten

Jeder Skill der Bibliothek sowie von Claude Code und Codex hat am Ende seiner Zeile einen Schalter. Ein ausgeschalteter Skill bleibt, wo er ist, aber Agenten erhalten ihn nicht mehr; sein Name ist ausgegraut, und ein Abzeichen zeigt **Aus**. Mit demselben Schalter schaltest du ihn wieder ein. Du kannst ihn auch in seinem Fenster schalten.

- Ein ausgeschalteter Bibliotheks-Skill (eingebaut, eigen oder von einem Plugin) wird für jeden Agenten weggelassen, in jedem Projekt, das ihn nicht für sich selbst einschaltet.
- Claude Code speichert seine eigene Auswahl in seinen Einstellungen, nach dem Namen des Skills; Codex speichert sie in seiner eigenen Konfiguration.
- Custom folgt diesen Schaltern ebenfalls. Es liest die Ordner beider Agenten und hat dort einen Skill nur, solange er für den Agenten eingeschaltet ist, zu dessen Ordner er gehört: Claude Code für `.claude/skills`, Codex für `.codex/skills` und `.agents/skills`. Ein ausgeschalteter Skill steht nicht in seiner Liste, wird nicht als passend genannt und nicht durch Schlüsselwörter eingebunden. Der Schalter eines Projekts zählt zuerst. Eine laufende Custom-Sitzung behält ihre Liste, bis ihr Agent neu startet. Ein Schalter, den du in Codex selbst statt hier änderst, wird im Hintergrund übernommen, sodass die erste Sitzung nach der Änderung ihn vielleicht noch nicht hat.

Die Schalter hier gelten für alle Sitzungen. Ein Projekt kann jeden Skill für seine eigenen Sitzungen andersherum schalten, in seinem Tab **Skills**: siehe [Einen Skill für dieses Projekt ein- oder ausschalten](/guide/projects#turn-a-skill-on-or-off-for-this-project). Dann steht das in der Zeile des Skills hier: „Aus in Thesis“ oder „Ein in 2 Projekten“.

Die eigenen Skills eines Projekts haben hier keinen Schalter: Ändere sie im Tab **Skills** des Projekts.

## Einen Skill und seinen Verlauf lesen

Klicke auf den Namen eines Skills oder auf ein Label **Skill wird verwendet** in einer Unterhaltung. Es öffnet sich ein Fenster mit:

- woher er kommt, seiner Gruppe und wie oft Agenten ihn verwendet haben;
- seinem Schalter: **Für Agenten verfügbar** oder **Deaktiviert: für Agenten nicht verfügbar**;
- den Projekten, die ihn für ihre Sitzungen andersherum schalten, jeweils mit **Ein** oder **Aus**: Klicke auf eines, um seinen Tab „Skills“ zu öffnen;
- wann er zu verwenden ist, und seinen Schlüsselwörtern, falls er welche hat („Custom bindet ihn ein, wenn du sagst“ und die Wörter);
- den Anweisungen, so wie Agenten sie lesen;
- dem **Verlauf**, wenn es Änderungen gibt: jede Änderung, die neueste zuerst, **Gespeichert**, **Geändert**, **Entfernt** oder **Wiederhergestellt**, vor wie langer Zeit und wie viele Zeilen hinzugefügt und entfernt wurden. Klicke auf eine Änderung, um sie Zeile für Zeile zu sehen;
- ganz unten, wo seine Datei liegt: Klicke darauf, um sie in Dateien anzuzeigen; in der Desktop-App zeigt eine Schaltfläche daneben (**Im Finder anzeigen**, **Im Datei-Explorer anzeigen** oder **Im Ordner anzeigen**) sie im Dateimanager des Systems.

Die Schaltflächen unten hängen vom Skill ab:

- Eingebaut: **Meine eigene Version erstellen** (siehe [Einen eingebauten Skill ändern](#change-a-built-in-skill)).
- Eigene: **Veränderung** und **Entfernen**.
- Von einem Plugin: **Sein Plugin** (öffnet das Plugin) und **Meine eigene Version erstellen**.
- Von Claude Code oder Codex: **Veränderung** (oder **Öffnen**, bei Skills, die du nicht löschen kannst), was seine SKILL.md in einem Editor öffnet, und **Löschen**.
- Von einem Projekt: **Die Skills des Projekts**.

Auf einem Smartphone öffnet sich das Fenster als Sheet vom unteren Bildschirmrand. **Schließen** schließt es.

## Die integrierten Skills

Die App wird mit diesen Skills geliefert, in den Gruppen, in denen die Seite sie zeigt. Öffne einen davon, um ihn ganz zu lesen.

**Arbeitsweisen**

- **clarify-first**: für eine große oder offene Anfrage (eine Website, eine Reise, eine Renovierung, ein Vortrag, ein Businessplan). Der Agent liest zuerst, was schon da ist, stellt eine Frage nach der anderen und sagt, warum, gibt wieder, was er verstanden hat, bietet zwei oder drei Wege an, es zu machen, und schreibt ein kurzes Briefing, das du genehmigst, bevor er etwas baut.
- **clean-up**: am Ende einer Aufgabe. Der Agent listet auf, was er unterwegs erstellt hat, entfernt, was nicht mehr gebraucht wird (Arbeitsdateien, Testdaten, temporäre Ordner, zusammengeführte oder aufgegebene Branches, Worktrees, von ihm gestartete Prozesse), entfernt nie, was er nicht selbst erstellt hat, fragt vorher bei allem Großen oder Geteilten nach und sagt in einer Zeile, was er entfernt und was er übrig gelassen hat. Solange **Nach Aufgaben aufräumen** in [Einstellungen → Deine Agenten](/settings?s=assistants&find=Clean%20up%20after%20a%20task) eingeschaltet ist (das ist es, solange du es nicht ausschaltest), wird jedem Agenten gesagt, dies am Ende einer Aufgabe zu tun.
- **decisions-log**: für Arbeit, bei der du nicht zur Hand bist (ein Ziel, eine geplante Aufgabe, „warte nicht auf mich“). Der Agent klärt gewöhnliche Fragen selbst, schreibt jede Entscheidung mit Begründung und den Kosten bei einem Irrtum auf und macht weiter. Er hält nur vor Schritten an, die sich nicht rückgängig machen lassen (Senden, Bezahlen, Löschen, Veröffentlichen), vor allem, was Passwörter oder Zugänge berührt, und vor allem, was außerhalb der Arbeit liegt. Seine Abschlussnachricht listet jede Entscheidung auf, die er getroffen hat.
- **evidence-before-done**: bevor der Agent sagt, etwas sei erledigt, behoben, gespeichert, gesendet oder wahr. Er nennt die Prüfung, die es beweisen würde, führt sie aus, liest das Ergebnis und meldet die Aussage mit ihrem Beleg, oder sagt offen, was er nicht prüfen konnte.
- **troubleshooting**: für alles, was nicht so funktioniert, wie es soll (ein Fehler, ein Gerät, ein Heimnetzwerk, eine Formel, ein Rezept). Der Agent löst das Problem absichtlich aus, sammelt Fakten, testet eine Idee nach der anderen, behebt die Ursache und zeigt, dass es behoben ist.

**Schreiben**

- **writing**: für alles, was Menschen lesen werden (ein Bericht, ein Artikel, ein Brief, eine Rede). Der Agent klärt, wer es liest und wofür, gliedert, bevor er einen Entwurf schreibt, und überarbeitet in getrennten Durchgängen.
- **summaries**: für eine Zusammenfassung, Stellungnahme oder Reflexion von ein paar Sätzen, etwa einen Artikel, der für einen Kurs zusammengefasst wird. Der Agent hält sich an die gewünschte Länge, sagt, was die Quelle zeigt und warum, und verbindet es mit dem Kurs über einen Fall aus der Quelle statt über Definitionen.
- **creative-writing**: Geschichten, Romane, Memoiren, Gedichte und Drehbücher: die Geschichte finden, planen, schreiben, ohne ins Stocken zu geraten, wieder in Gang kommen, der Reihe nach überarbeiten, Feedback und Veröffentlichung (Anfragebriefe, Exposés, Literaturagenten, Selbstverlag und die Fallen, die es zu meiden gilt), wobei die Stimme des Autors seine eigene bleibt.
- **email**: sortiert einen Posteingang (was eine Antwort braucht, was warten kann, was archiviert wird) und schreibt die E-Mails, die Sorgfalt brauchen: Antworten, Erinnerungen, Entschuldigungen, Absagen und Neinsagen, in der richtigen Länge und im richtigen Ton.
- **plain-language**: schreibt einen vorhandenen Text so um, dass er klar und menschlich klingt, ohne Fachjargon, Füllwörter oder steife, KI-typische Formulierungen, auf dem passenden Leseniveau und mit dem gleichen Inhalt.
- **translation**: übersetzt Dokumente, Nachrichten, Seiten, App-Texte und Untertitel treu und natürlich, mit einem Glossar für Begriffe und Namen, Zahlen und Daten passend zum Zielort und einer Prüfung des Ergebnisses.
- **social-media**: plant und schreibt Beiträge für jede Plattform (LinkedIn, X, Instagram, Mastodon, Bluesky …), passt eine Botschaft an mehrere an und führt einen Redaktionskalender.
- **seo**: eine Website, einen Shop oder einen Blog in Suchmaschinen und in KI-Antworten auffindbar machen: eine Prüfung der Seiten, Titel und Beschreibungen, der Indexierung, der strukturierten Daten und der KI-Crawler, und ehrliches Messen, ohne versprochene Rankings.
- **release-notes**: schreibt Release Notes und Changelog-Einträge aus Commits und Pull-Requests für die Menschen, die sie lesen, und wählt die nächste Versionsnummer.

**Dokumente**

- **pdf**: erstellt PDFs (Berichte, Rechnungen, Zertifikate, Flyer, Formulare), führt sie zusammen, teilt sie, dreht sie, füllt sie aus oder stempelt sie, wandelt Office-Dateien in PDFs um und liest PDFs, auch eingescannte Seiten.
- **presentations**: erstellt oder ändert Folien (.pptx) mit durchgehend einheitlichem Aussehen, Diagrammen, Tabellen und Sprechernotizen, sieht sie sich als Bilder an, bevor er sie übergibt, und liest .pptx-, .ppt- und .odp-Dateien.
- **spreadsheets**: erstellt oder ändert Arbeitsmappen (.xlsx) mit Formeln, Zahlenformaten und Diagrammen, prüft die Formeln auf Fehler und liest .xlsx-, .xls-, .ods- und .csv-Dateien.
- **word-documents**: erstellt oder ändert Word-Dokumente (.docx) mit echten Überschriften, Listen und Tabellen, sieht sich die Seiten an, bevor er sie übergibt, und liest .docx-, .doc- und .odt-Dateien.

**Recherche und Web**

- **research**: plant die Suchen, die eine Frage braucht, sucht erst breit und dann gezielt (Papers, Patente, Nachrichten, Unterlagen), prüft jede zentrale Aussage an zwei unabhängigen Quellen oder einer Primärquelle und antwortet mit Quellenangaben, wobei er sagt, was er nicht bestätigen konnte.
- **spin-check**: ob eine Werbung, ein viraler Beitrag, ein Pitch oder eine Behauptung wahr, irreführend oder Betrug ist: Behauptung für Behauptung, jede an der Quelle geprüft, die sie klären kann, die Überzeugungstricks benannt und mit einem Urteil für jede.
- **papers**: arbeitet eng mit wissenschaftlichen Papers: wer eines zitiert, ein rechtmäßiger Volltext, Lesen und Zusammenfassen, eine Tabelle zum Vergleich von Studien, die Qualität einer Studie beurteilen und sie richtig zitieren.
- **peer-review**: begutachtet ein Paper (deinen Entwurf vor der Einreichung oder eines, das du begutachten sollst) anhand des Formulars und der Bewertungen der Konferenz oder Zeitschrift, wobei die Schwächen, an denen Papers scheitern, einzeln geprüft werden, und beantwortet Gutachten: eine Widerlegung oder Antwort an die Gutachter, Punkt für Punkt innerhalb des Limits, ohne je Ergebnisse zu versprechen, die er nicht hat.
- **reproduce-paper**: reproduziert die Ergebnisse eines Papers: die genaue Zahl, die erreicht werden soll, sein Code und seine Einstellungen, eine saubere Umgebung, die Daten und Checkpoints, ein kleiner Lauf vor dem echten (lange in [Experimente](/guide/experiments)), die Zahlen auf gleicher Grundlage verglichen und jede Änderung in einem Bericht festgehalten.
- **break-the-result**: prüft ein Ergebnis, bevor es zählt, etwa einen Gewinn gegenüber einer Baseline. Der Agent formuliert die Behauptung genau, listet auf, was sie sonst erklären könnte (Glückstreffer bei den Seeds, ein ungleicher Vergleich, ein Leak, ein Fehler in der Metrik, ein Gewinn bei wenigen Beispielen), führt Kontrollen in den Experimenten aus, repariert nichts und sagt, ob das Ergebnis standhält, teilweise standhält oder nicht standhält. **Versuchen, es zu widerlegen**, wo du Läufe in den Experimenten vergleichst, startet es.
- **lean-proofs**: beweist mit dem Beweisprüfer Lean (siehe [Beweise: mit Lean prüfen](/guide/researchers#proofs-checking-them-with-lean)). Die Aussage wird zuerst in Lean geschrieben, wo möglich an kleinen Werten ausprobiert, dir in einfacher Mathematik zurückgegeben, mit jedem Unterschied zu dem, was du verlangt hast, und mit dir abgestimmt, bevor etwas bewiesen wird (wenn du schon gesagt hast, wie sie lauten muss, vergleicht der Agent damit, macht weiter und nennt dir jeden Unterschied). Die abgestimmte Aussage wird festgehalten und der Beweis gegen diese Festlegung geprüft; er wird in kleinen, geprüften Schritten geführt, ohne Lücken und ohne neue Annahmen, das Urteil wird so gemeldet, wie es ist, und in einem Projekt, das Ergebnisse festhält, als Ergebnis behalten. Eine Kette von Lemmata hält er auf einem Board fest, jede Aussage zuerst abgestimmt.
- **explore-conjecture**: findet heraus, ob eine Vermutung oder ein Muster in der Mathematik deine Zeit wert ist: formuliert sie genau, sucht zuerst ein Gegenbeispiel, in exakter Arithmetik, berechnet die kleinen Fälle, schlägt die Zahlen nach (Folgen ganzer Zahlen in der OEIS), prüft, ob es schon gemacht wurde, und sagt, ob sie falsch, bekannt oder, soweit er es beurteilen kann, offen ist (siehe [Beweise: mit Lean prüfen](/guide/researchers#proofs-checking-them-with-lean)).
- **proof-check**: prüft einen in Worten geschriebenen Beweis (aus einem Paper, von einem Studenten oder vom Agenten selbst): jeder Schritt begründet oder als Lücke markiert, die üblichen Fehler gesucht, kleine Fälle ausprobiert und ein Urteil: Er hält, er hält, sobald diese Lücken gefüllt sind, oder er scheitert an diesem Schritt.
- **figures-for-papers**: macht die Diagramme eines Papers druckreif: so breit wie die Spalte der Vorlage der Konferenz oder Zeitschrift, in der Schrift des Papers, in Farben, die auch Farbenblinde unterscheiden, als Vektor-PDFs mit eingebetteten Schriften (kein Type 3), alles mit einer einzigen Stildatei.
- **blocked-pages**: wenn eine Seite nicht lädt oder sich nicht lesen lässt (ein Fehler, eine Paywall, eine Cookie-Wand oder Bot-Prüfung, eine Seite, die JavaScript braucht), probiert er der Reihe nach die anderen Wege zum Inhalt und umgeht nie, wozu du kein Recht hast.
- **web-scraping**: sammelt strukturierte Daten von Websites (Listen, Tabellen, Preise, einen Katalog) rücksichtsvoll und zuverlässig in CSV oder JSON und prüft sie.
- **maps-and-places**: Orte ohne kostenpflichtige Kartendienste: die Koordinaten einer Adresse, was in der Nähe ist, Entfernungen, Routen und Reisezeiten, Zeitzonen, Öffnungszeiten und eine Karte auf einer Seite.
- **watch-and-alert**: behält etwas über Tage oder Wochen im Auge (einen Preis, ein Produkt, das wieder auf Lager ist, Nachrichten über ein Unternehmen, eine Seite, die sich ändert, eine neue Version) mit einer Geplanten Aufgabe und sagt dir nur Bescheid, wenn es darauf ankommt.

**Planung und Entscheidungen**

- **decision-brief**: hilft dir bei einer Entscheidung: die Optionen (darunter Nichtstun, wenn es eine echte ist), was wichtig ist und wie sehr, die Abwägungen und Risiken und eine klare Empfehlung, auf einer Seite.
- **project-plan**: plant ein Projekt jeder Art (eine Veranstaltung, einen Umzug, eine Einführung, eine Renovierung): Meilensteine, Aufgaben mit Verantwortlichen und Terminen, was wovon abhängt, Risiken und einen Zeitplan, der aktuell gehalten wird.
- **meetings**: ob man sich überhaupt treffen sollte, eine Tagesordnung als Fragen, wen man einlädt, die Leitung, Einzelgespräche und die Nachbereitung, und die Vorbereitung auf ein Meeting, das jemand anderes leitet.
- **weekly-review**: ein wöchentlicher Neustart: was offen und versprochen ist, was ins Stocken geraten ist, und die Prioritäten und die Zeit der nächsten Woche.
- **brainstorming**: viele Ideen mit benannten Methoden (Umkehrung, Einschränkungen, Analogien, die schlechteste Idee …), dann sortieren und ein paar zum Ausprobieren auswählen.
- **study-coach**: ein Fach oder eine Fähigkeit lernen: was du schon weißt, ein Plan, Erklärungen auf deinem Niveau, Übungsfragen und Karteikarten zum Wiederkommen.
- **job-interviews**: Vorbereitung auf ein Vorstellungsgespräch: was die Stelle braucht, eine Sammlung wahrer Beispiele, Probegespräche mit einer Frage nach der anderen und ehrlichem Feedback, schwierige Fragen und eine Auswertung, wie eines gelaufen ist; auch für Interviewer.
- **solo-business**: ein eigenes Geschäft (Freiberuflichkeit, eine Dienstleistung, ein Produkt, ein Nebengeschäft): was du davon brauchst, ein Angebot, das mit zahlenden Kunden getestet wird, bevor viel gebaut wird, Preise, die deine Zeit bezahlen, und wann man den Kurs ändert oder aufhört.

**Daten und Zahlen**

- **data-analysis**: beantwortet Fragen aus Daten (eine CSV-Datei, eine Excel-Tabelle, ein Export): prüft und bereinigt sie, rechnet auf nachprüfbare Weise und sagt, worauf die Antwort beruht.
- **dashboards**: das richtige Diagramm für die Frage und Dashboards, zu denen man zurückkehren kann, als gespeicherte Seite, mit gespeicherten oder live abgerufenen Daten.
- **notebooks**: Jupyter-Notebooks, die sich gut lesen und erneut laufen: vor jedem Abschnitt eine Textzelle, kleine Zellen, eine Umgebung zum Ausführen (neben dem Notebook angelegt, wenn keine passt), ein vollständiger Lauf von oben, bevor eines übergeben wird, und eine Karte, die es auf der Notebook-Seite der App öffnet.
- **financial-model**: die Zahlen eines Unternehmens in einer Tabelle (Umsatz, Kosten, Cashflow, Break-even, Szenarien), mit den Annahmen auf einem eigenen Blatt und nachvollziehbaren Formeln.
- **sql-and-databases**: korrektes, sicheres SQL, Schemaänderungen und Migrationen, die bei Live-Daten sicher sind, Indizes und eine Sicherung vor allem Riskanten.

**Design und Bilder**

- **image-prompts**: Bilder (und kurze Videos) mit den Bildmodellen der App erstellen: was zu beschreiben ist, Größen, Text in Bildern, eine Figur oder einen Stil über mehrere Bilder hinweg gleich halten und ein Bild bearbeiten.
- **diagrams**: Flussdiagramme, Zeitleisten, Organigramme, Mindmaps und Architekturdiagramme, die Menschen lesen können, in der Unterhaltung gezeigt oder als Seite gespeichert.
- **infographics**: einseitige visuelle Erklärungen (eine Infografik, ein Poster zum Vergleich von Optionen, eine Grafik zu einem Ablauf oder einer Zeitleiste): zuerst die Botschaft und belegte Fakten, die passende Struktur, ein Stil, dann der echte Export, geprüft in der Größe, in der Menschen ihn sehen werden.
- **ui-mockups**: bevor ein Bildschirm oder eine Seite gebaut wird, zwei oder drei schnelle, deutlich verschiedene Mockups, in der Unterhaltung gezeigt, um zu vergleichen und auszuwählen.
- **brand-kit**: eine Marke für ein kleines Unternehmen, einen Verein oder ein Projekt: für wen sie ist, ihre Stimme, Farben mit geprüftem Kontrast, freie Schriften, Logo-Ideen und eine Markenkarte und ein Markenbuch, angewendet auf Profile und Karten.
- **youtube-thumbnails**: ein Vorschaubild und ein Titel, die ein ehrliches Versprechen machen: drei verschiedene Ideen, auch winzig noch lesbar, in der Vorschau neben anderen Videos und getestet mit YouTubes Test & Compare.

**Programmierung**

- **debugging-code**: die Ursache eines Fehlers: zuerst ein fehlschlagender Test, der Stacktrace, Eingrenzen (Logs, ein Debugger, git bisect), die Korrektur und ein Test, der sie festhält.
- **test-first**: Tests vor dem Code, für neues Verhalten und Fehlerkorrekturen, auf der richtigen Ebene, mit dem, was man mockt, und dem, was nicht.
- **code-review**: eine Änderung prüfen oder die eigene Arbeit des Agenten, bevor er sie übergibt: zuerst Korrektheit, dann Sicherheit, Tests und Klarheit, jeder Befund mit Ort, Grund und Korrektur.
- **refactoring**: die Struktur von Code ändern, ohne zu ändern, was er tut, in kleinen Schritten bei bestehenden Tests.
- **codebase-tour**: sich in einer unbekannten Codebasis zurechtfinden: wie man sie baut, ausführt und testet, ihre Teile und wo was liegt, mit einer kurzen Übersicht und einem Diagramm.
- **git-rescue**: sicher aus Git-Problemen herauskommen: Commits rückgängig machen, verlorene Arbeit finden, Konflikte lösen, ein versehentlich committetes Geheimnis, immer zuerst mit einer Sicherung.
- **github**: Pull-Requests, Reviews, Prüfungen und ihre Logs, Issues und Releases auf GitHub, mit dem Befehl gh oder seiner API.
- **api-requests**: Web-APIs aufrufen und debuggen: Anmeldungen mit deinen gespeicherten Keys, Fehlerantworten, Ergebnisseiten, Ratenlimits und Wiederholungen.
- **frontend-polish**: eine Webseite fertig aussehen und sich fertig anfühlen lassen: Layout, Abstände, Schrift, Farbe und Kontrast, jeder Zustand, Smartphones, die Tastatur, geprüft an echten Screenshots.
- **web-accessibility**: Websites und Web-Apps, die alle nutzen können (die Tastatur, Screenreader, Zoom, Kontrast, Untertitel, Formulare und Dialoge), mit Werkzeugen und von Hand geprüft und ehrlich berichtet.
- **web-app-qa**: eine Web-App wie ein anspruchsvoller Nutzer im Browser testen und die gefundenen Fehler mit Schritten und Belegen aufschreiben.
- **docker**: Dockerfiles und Compose-Dateien, Container bauen und debuggen und sorgfältig aufräumen.
- **servers**: einen Server oder einen anderen Computer über SSH betreuen (Updates, ein ausgefallener Dienst, eine volle Festplatte, Benutzer und Keys, die Firewall, Sicherungen), immer mit einem Weg zurück hinein, bevor am Zugang etwas verändert wird, zuerst eine Maschine und nach jeder Änderung eine Prüfung.
- **security-check**: eine praktische Sicherheitsprüfung: Geheimnisse, Injections, wer was darf, veraltete Pakete, jedes Problem nach Schwere gemeldet.
- **performance**: Software schneller machen, indem man zuerst misst, den größten Kostenfaktor findet, ihn behebt und erneut misst.
- **mcp-servers**: einen MCP-Server bauen, damit Agenten neue Werkzeuge bekommen, seine Werkzeuge gut gestalten, ihn testen und einem Agenten hinzufügen.
- **ci-doctor**: ein fehlgeschlagener CI-Lauf (GitHub Actions, GitLab CI, Buildkite, CircleCI): der erste echte Fehler in den Logs, nach Beleg unzuverlässig oder echt, in einem Worktree nachgestellt, dann einmal erneut ausgeführt, in einem Entwurf-Pull-Request behoben oder gemeldet, soweit erlaubt.
- **issue-triage**: ein neues Issue mit den eigenen Labels des Projekts versehen, Duplikate in mehreren Formulierungen finden (und wie sicher), eine freundliche Bitte um das, was dem Bericht fehlt, und eine kleine Korrektur als Entwurf-Pull-Request versuchen.
- **dependency-upgrades**: was veraltet ist und welche Abhängigkeiten Sicherheitshinweise haben, nach Risiko aktualisiert (Sicherheitskorrekturen, Patch, Minor, Majors getrennt) in Worktrees, mit ausgeführten Tests und gelesenen Release Notes, ein Pull-Request pro Gruppe.
- **incident-response**: ein Alarm oder Ausfall: du wirst sofort informiert, dann folgen eine Zeitleiste der Fehler, Deployments und Änderungen, die wahrscheinliche Ursache mit ihrem Beleg, ein vorgeschlagener Rollback, der zuerst nachfragt, und danach ein schuldfreies Postmortem.
- **git-bisect**: den Commit finden, der etwas kaputt gemacht hat, mit einem Prüfskript und git bisect run in einem eigenen Worktree, und warum er es kaputt gemacht hat (siehe [Finde, was es kaputt gemacht hat](/guide/engineering#find-what-broke-it)).

**KI-Modelle**

- **hugging-face**: Modelle und Datensätze auf dem Hugging Face Hub veröffentlichen und nutzen: Uploads, Modell- und Datensatzkarten, geschützte Repositories, einen Upload prüfen.
- **fine-tuning**: ob sich Fine-Tuning eines Sprachmodells lohnt und wie es geht: die Trainingsdaten, LoRA und QLoRA, Einstellungen, der nötige Speicher und eine ehrliche Auswertung.
- **model-evaluation**: Modelle fair bewerten: die richtigen Testdatensätze und Maße, Benchmarks, ein Modell als Richter mit Vorsicht und wie sicher die Ergebnisse sind.
- **local-models**: offene Modelle auf deinem eigenen Computer ausführen: welches Modell und welche Größe passen, der nötige Speicher, Quantisierung und Ollama, llama.cpp oder vLLM.

**Diese App**

- **everyday-help**: für „Was kannst du für mich tun?“: ein kurzes Gespräch über deine Tage, eine Frage nach der anderen, dann ein oder zwei Ideen, die zu dem passen, was die App wirklich kann, und eine Kleinigkeit, die eingerichtet wird, wenn du Ja sagst.
- **app-builder**: für das Erstellen oder Ändern einer deiner Apps. Der Agent legt fest, was hineingeht und was herauskommt, wählt für jeden Teil den günstigsten Schritt, gibt der App Beispiele mit Prüfungen und probiert sie aus, bevor er sie übergibt, und sagt, was ein Lauf kostet.
- **skill-authoring**: einen guten Skill schreiben: wann sich einer lohnt, die Zeile dazu, wann er zu verwenden ist, sein Aufbau und seine Prüfungen und seine Verbesserung nach der Benutzung.
- **plugin-authoring**: ein Plugin erstellen, packen und teilen (siehe [Plugins](/guide/plugins)): was hineingehört, sein Format, es prüfen und hinzufügen.

Die Dokument-Skills (pdf, presentations, spreadsheets, word-documents) erstellen Dateien mit kleinen Python-Skripten. Dafür wird Python 3 auf diesem Computer gebraucht. Beim ersten Mal, wenn einer gebraucht wird, werden die Bibliotheken, die sie verwenden, in einen privaten Ordner im Datenordner der App heruntergeladen (etwa 30 MB, einmalig); auf dem ganzen System wird nichts installiert. Fehlt Python, nennt dir der Agent den Befehl, der es installiert. Um sich die Seiten als Bilder anzusehen, bevor eine Datei übergeben wird, nutzen sie LibreOffice und Poppler, wenn dieser Computer sie hat. Siehe [Dokumente, Bilder, Videos und Sprache](/guide/documents-voice).

Integrierte Skills lassen sich nicht entfernen, aber du kannst jeden davon ausschalten oder ändern: Deine Version tritt an seine Stelle.

## Eigenen Skill schreiben

1. Klicke auf **Neuer Skill** ([öffnen](/settings?s=skills&find=New%20skill)).
2. Gib einen **Name** ein: kurz, mit Bindestrichen. „Invoice checks“ wird als invoice-checks gespeichert.
3. Schreibe unter **Einsatzzweck** eine Zeile, etwa „Verwenden, wenn die Rechnung eines Lieferanten vor der Zahlung geprüft wird“. Agenten sehen diese Zeile in jeder Sitzung und lesen den Rest nur, wenn der Skill passt.
4. Schreibe unter **Anweisungen** die Vorgehensweise: die Schritte der Reihe nach, die Prüfungen, die Fehler, die man vermeiden sollte. Markdown funktioniert.
5. Wähle optional eine **Gruppe** und **Auslösende Wörter**: Wörter in einer Anfrage, die den Skill von selbst in den Durchgang von Custom holen, durch Kommas getrennt (siehe [Skills anhand von Schlüsselwörtern einbinden](#bring-skills-in-by-keywords)).
6. Lass unter **Verfügbar für** **Alle Agenten** stehen oder wähle **Claude Code** oder **Codex** für einen Skill, den nur dieser Agent bekommt.
7. Klicke auf **Skill hinzufügen**.

Ein Skill für alle Agenten wird in deinem Skills-Ordner gespeichert (im Datenordner der App, `~/.hydor/skills`, sofern deine Installation ihre Daten nicht woanders ablegt) und erscheint unter **Eigene**. Ein Claude-Code-Skill landet in `~/.claude/skills`, ein Codex-Skill in `~/.agents/skills`, die jeweils in jedem Ordner gelesen werden. Gibt es dort schon einen Skill mit diesem Namen, sagt dir die App das und speichert nichts. Ein Skill nur für ein einzelnes Projekt wird auf dem Tab **Skills** dieses Projekts geschrieben: siehe [Einem Projekt eigene Skills geben](/guide/projects#give-a-project-skills-of-its-own).

Um einen deiner Skills zu ändern, öffne ihn und klicke auf **Veränderung**: dieselben Felder, gespeichert mit **Speichern**. Jede Änderung bleibt in seinem Verlauf erhalten. Deine eigenen Skills lassen sich auch auf einem anderen Computer gleich halten (siehe [Skills, Plugins und Verbindungen abgleichen](/guide/devices#keep-skills-plugins-and-connections-in-step)). Du kannst Skills auch selbst in deinen Skills-Ordner legen: ein Ordner pro Skill, benannt mit Kleinbuchstaben, Ziffern und Bindestrichen, mit seiner SKILL.md darin. Sie erscheinen unter **Eigene**.

## Integrierten Skill ändern

Öffne den Skill und klicke auf **Meine eigene Version erstellen**. Dieselben Felder öffnen sich mit seinem Text; ändere, was du willst, und klicke auf **Speichern**. Deine Version beginnt als Kopie des gesamten Ordners des integrierten Skills (mit seinen Beispielen und Skripten), mit deiner Änderung.

Ab dann verwenden Agenten deine Version statt des integrierten Skills, auch nachdem die App den integrierten Skill aktualisiert hat. Sie erscheint unter **Eigene** als „Deine Version eines integrierten Skills“. Um zum integrierten Skill zurückzukehren, entferne deine Version (siehe [Einen Skill entfernen und wiederherstellen](#remove-a-skill-and-bring-it-back)).

Wenn du die Verbesserung eines Agenten für einen integrierten Skill genehmigst, wird sie auf dieselbe Weise als deine Version gespeichert: Die Karte sagt das, bevor du genehmigst.

## Einen Skill entfernen und wiederherstellen

1. Öffne einen deiner Skills und klicke auf **Entfernen**.
2. Bestätige mit **Entfernen**.

Agenten bekommen ihn dann nicht mehr. War es deine Version eines integrierten Skills, greifen Agenten wieder auf den integrierten zurück. Der Text bleibt im Verlauf des Skills erhalten, sodass du ihn wiederherstellen kannst: Deine entfernten Skills stehen unten auf der Seite nach **Entfernt:**. Klicke dort auf einen Namen (fahre mit der Maus darüber, um zu sehen, wann er entfernt wurde), und der Skill kommt so zurück, wie er war.

Die eigenen Skills von Claude Code und Codex: **Löschen** in ihrem Fenster entfernt nach deiner Bestätigung den Ordner des Skills mit allen Dateien darin von der Festplatte. Es ist für deine eigenen Skills gedacht, und auf dem Tab „Skills“ eines Projekts bei Claude Code auch für die des Projektordners. Integrierte, Admin- und Plugin-Skills dieser Agenten lassen sich nicht löschen: Schalte sie stattdessen aus. Ein gelöschter Skill kann nicht aus der App wiederhergestellt werden.

## Einen vorgeschlagenen Skill genehmigen, bearbeiten oder verwerfen

Nach einer Aufgabe, die echten Aufwand gekostet hat, kann ein Agent vorschlagen, seine Vorgehensweise als Skill zu behalten: eine Lösung, die nach mehreren Versuchen gefunden wurde, ein Ablauf, den du erklären musstest, ein Prozess, dessen Schritte leicht falsch laufen. Er kann auch eine Verbesserung für einen Skill vorschlagen, dem er gefolgt ist, wenn er einen Schritt als fehlend, falsch oder unklar empfunden hat. Agenten sind angewiesen, keine einmaligen Fakten, keine persönlichen Angaben und nichts Geheimes vorzuschlagen.

Nichts wird gespeichert, bevor du es genehmigst. Der Agent arbeitet währenddessen weiter, und deine Antwort erreicht ihn als Nachricht.

### Was die Karte zeigt

Der Vorschlag erscheint als Karte in der Unterhaltung, außerhalb der eingeklappten Schritte, während der Agent weiterarbeitet. Oben fragt sie **Als Skill speichern?**, **Diesen Skill verbessern?** oder **Diesen integrierten Skill verbessern?**, mit dem Namen des Skills und einem Abzeichen: **Wartet auf dich**, **Gespeichert**, **Verworfen** oder **Ersetzt**.

Darunter:

- **Warum**: was in dieser Aufgabe passiert ist, das es wert macht, den Skill zu behalten, in den Worten des Agenten.
- **Wann er gilt**: die Zeile, die Agenten lesen, um zu entscheiden, wann sie ihn verwenden. Bei einer Verbesserung, die sie ändert, erscheint die alte Zeile durchgestrichen.
- Seine Schlüsselwörter für Custom, falls er welche hat: „Custom holt ihn herein, wenn du sagst“ und die Wörter.
- Warnungen, falls vorhanden (siehe [Warnungen auf der Karte](#warnings-on-the-card)).
- Der Text, mit einem Schalter zwischen **Text** (bei einem neuen Skill) oder **Änderungen** (bei einer Verbesserung, Zeile für Zeile) und **Skill** (die Anleitung, wie sie sich liest), sowie der Anzahl der hinzugefügten und entfernten Zeilen.
- In einem Projekt **Speichern für**: **Für alle Sitzungen** oder der Name des Projekts (siehe [Skills, die Agenten in einem Projekt vorschlagen](/guide/projects#skills-agents-propose-in-a-project)).

### Genehmigen

Klicke auf **Genehmigen**. Der Skill wird in deiner Bibliothek gespeichert, und die Karte sagt, dass er in deiner Skill-Bibliothek ist: Jeder Agent kann ihn verwenden. Ein Link **Deine Skills** führt dich zu [Einstellungen → Skills](/settings?s=skills).

Ist unter **Speichern für** der Name des Projekts gewählt, wird er stattdessen in den Skills des Projekts gespeichert: Die Karte sagt, dass er dort ist, und **Die Skills des Projekts** führt dich dorthin.

Custom hat den Skill ab seinem nächsten Durchgang; Claude Code und Codex ab ihren nächsten Sitzungen.

### Zuerst bearbeiten

1. Klicke auf **Bearbeiten…**. Ein Fenster öffnet sich mit dem ganzen Skill als Text.
2. Ändere, was du willst. Die Zeilen oben (zwischen den `---`-Zeilen) enthalten seinen Namen, der bleiben muss, und die Zeile dazu, wann er zu verwenden ist. Alles darunter ist die Anleitung, der Agenten folgen.
3. Klicke auf **Speichern und genehmigen**.

Die Karte sagt dann, dass du ihn vor dem Speichern bearbeitet hast, und zeigt die gespeicherte Version. Die App prüft den bearbeiteten Text so, wie sie den des Agenten prüft: Er braucht eine Zeile dazu, wann er zu verwenden ist, echte Schritte und keine Geheimnisse.

### Verwerfen

1. Klicke auf **Verwerfen…**.
2. Sag dem Agenten optional im Feld, das sich öffnet, warum.
3. Klicke auf **Schließen** (oder auf **Abbrechen**, um zurückzugehen).

Nichts wird gespeichert. Der Agent erfährt, dass du den Vorschlag verworfen hast, samt deiner Notiz, und bekommt gesagt, ihn nicht noch einmal vorzuschlagen, es sei denn, du bittest darum.

### Warnungen auf der Karte

Skills sind Dateien, die jeder Agent liest, daher prüft die App jeden Vorschlag, bevor du ihn siehst:

- **Ein Geheimnis stoppt ihn.** Ein Vorschlag mit etwas, das wie ein Passwort, ein Key oder ein Token aussieht (ein API-Key, ein privater Key, ein ausgeschriebenes Passwort oder eines innerhalb einer Adresse), erreicht dich nie als Karte. Der Agent bekommt gesagt, es zu entfernen und stattdessen anzugeben, wo das Geheimnis aufbewahrt wird.
- **Text, der Agenten zu lenken versucht, wird hervorgehoben.** Die Karte zeigt **Sieh dir diese Zeilen an, bevor du sie genehmigst**, mit der Zeilennummer und dem Text, wenn eine Zeile, die der Vorschlag hinzufügt: Agenten anweist, ihre Anweisungen zu ignorieren, versucht zu ersetzen, wer der Agent ist, Agenten anweist, dir etwas zu verschweigen, versucht, Genehmigungen zu umgehen, Keys oder private Dateien irgendwohin sendet, ein Skript direkt aus dem Internet ausführt, Agenteneinstellungen oder Startdateien ändert, weit außerhalb eines Projekts löscht oder überschreibt, Anweisungen in einem HTML-Kommentar versteckt oder unsichtbare Zeichen enthält.

Wenn du einen Vorschlag mit Warnungen genehmigst, fragt die App noch einmal: **Trotz dieser Warnungen speichern?** Klicke nur dann auf **Speichern**, wenn die markierten Zeilen das sind, was Agenten befolgen sollen.

### Aus den Einstellungen oder dem Posteingang antworten

Ein Vorschlag wartet an drei Orten, und eine Antwort an einem davon zeigt sich überall, auf jedem Gerät:

- die Karte in ihrer Unterhaltung;
- die Gruppe oben in [Einstellungen → Skills](/settings?s=skills), „Ein Agent schlägt einen Skill vor“ (oder wie viele er vorschlägt). Jede Zeile nennt **Neuer Skill:** oder **Wechseln zu** und den Namen, vor wie langer Zeit, aus welcher Unterhaltung er stammt (zum Öffnen anklicken) und „hat Warnungen“, falls er welche hat. **Prüfung** öffnet dieselbe Karte in einem Fenster;
- der [Posteingang](/inbox), als „Schlägt einen neuen Skill vor: …“ oder „Schlägt eine Änderung am Skill … vor“. **Öffnen** führt dich zu seiner Unterhaltung, in der die Karte ist. Siehe [Posteingang und Benachrichtigungen](/guide/inbox).

### Limits

- Ein Vorschlag darf höchstens 20.000 Zeichen enthalten. Längere Anleitungen werden abgelehnt, und der Agent wird gebeten, die wichtigsten Schritte zu behalten.
- Ein neuer Skill braucht einen Namen, der noch nicht verwendet wird. Der Name besteht aus kurzen Wörtern in Kleinbuchstaben mit Bindestrichen, wie release-notes.
- Höchstens fünf Vorschläge aus einer Unterhaltung warten gleichzeitig auf dich.
- Schlägt der Agent denselben Skill noch einmal vor, bevor du geantwortet hast, tritt der neuere Vorschlag an die Stelle des älteren, der **Ersetzt** zeigt.
- Wurde ein Skill mit diesem Namen gespeichert oder der Skill geändert, nachdem der Vorschlag gemacht wurde, schlägt das Genehmigen mit einer Meldung fehl. Verwirf den Vorschlag und bitte den Agenten noch einmal.
- Agenten können nur Skills in der Bibliothek der App und die eigenen Skills eines Projekts verbessern. Die eigenen Skills von Claude Code und Codex werden so nicht geändert: Ändere sie in [Einstellungen → Skills](/settings?s=skills).
- Beantwortete Vorschläge bleiben in alten Unterhaltungen ein halbes Jahr auf ihren Karten.

## Skills, die zu einer neuen Sitzung passen

Beginnt eine Sitzung mit einer Nachricht, erfährt ihr Agent auch, welche Skills zu dieser Nachricht passen, falls einer eindeutig passt: bis zu drei, jeweils mit ihrem Zweck und damit, wie dieser Agent einen lädt (Claude Code mit seinem Skill-Tool, Codex und andere Agenten durch Lesen seiner SKILL.md, Custom mit seinem Skill-Tool, das einen Skill auch anhand dessen finden kann, worum es bei der Arbeit geht, in wenigen Worten). Der Agent lädt den passenden, bevor er anfängt, oder macht weiter, wenn keiner passt. Er erfährt das einmal, mit deiner ersten Nachricht, nicht mit jeder Nachricht (bei Custom in den Anweisungen, mit denen er arbeitet).

Die Skills werden so gefunden, wie Memory Notizen findet (siehe [Womit ein Agent startet](/guide/memory#what-an-agent-starts-with)): anhand ihrer Wörter, wobei der Name eines Skills am meisten zählt, dann seine Schlüsselwörter und sein Zweck; und, wenn die Bedeutungssuche in [Einstellungen → Memory](/settings?s=memory&find=Search%20by%20meaning) eingeschaltet ist, anhand ihrer Bedeutung, sodass eine Anfrage in anderen Worten oder in einer anderen Sprache trotzdem ihren Skill findet. Nur eindeutige Treffer zählen: bei Wörtern mindestens zwei deiner Wörter und deutlich vor den übrigen; bei der Bedeutung allein der nächste Skill, wenn er ähnlich genug ist und sich von den anderen Skills abhebt wie eine Notiz. Solange die Bedeutungssuche eingeschaltet ist, genügen gemeinsame Wörter mit einem Skill allein nicht: Er muss sich auch durch seine Bedeutung abheben. Häufige Wörter einer Anfrage wie „Hilfe“, „brauchen“ oder „nach“ zählen nicht für einen Treffer. Smalltalk, kurze Antworten und Anfragen, zu denen kein Skill passt, bekommen keinen.

Du findest es im Menü **⋯** von [Einstellungen → Skills](/settings?s=skills&find=Suggest%20skills%20that%20fit): **Passende Skills vorschlagen**, mit Häkchen, solange es eingeschaltet ist. Es ist eingeschaltet, sofern du es nicht ausschaltest. Es kommt nicht bei einer Sitzung, die weiterläuft, und nicht bei den Ausführungen einer App.

## Skills anhand von Schlüsselwörtern einbinden

Manche Modelle laden einen Skill nur selten von selbst. Für sie kann Custom einen Skill einbinden, wenn deine Nachricht seine Schlüsselwörter verwendet: Der Text des Skills kommt mit deiner Nachricht mit, und der Agent folgt ihm, wo es passt.

Du findest es im Menü **⋯** von [Einstellungen → Skills](/settings?s=skills&find=Bring%20skills%20in%20by%20keywords): **Skills anhand von Schlüsselwörtern einbinden**, mit Häkchen, solange es eingeschaltet ist. Es ist eingeschaltet, sofern du es nicht ausschaltest. Es betrifft nur Custom; Claude Code und Codex laden Skills selbst. Ist es ausgeschaltet, sieht Custom weiterhin seine Liste der Skills und lädt einen, wenn eine Aufgabe passt.

Wenn Schlüsselwörter einen Skill einbinden, erscheint unter deiner Nachricht in der Unterhaltung ein Label: **Skill research verwendet**, „eingebunden durch „research“ in deiner Nachricht“. Klicke darauf, um den Skill zu lesen.

### Wie Schlüsselwörter passen

- Ein Schlüsselwort passt auf ganze Wörter, unabhängig von der Groß- und Kleinschreibung: „research“ passt nicht auf „researchers“.
- Ein Schlüsselwort, das auf * endet, passt auch auf längere Wörter: „renovat*“ passt auf renovate und renovation; „debug*“ passt auf debugging.
- Nachrichten mit weniger als vier Wörtern binden nichts ein, sodass „ok, go on“ nie einen Skill lädt.
- Es werden höchstens zwei Skills gleichzeitig eingebunden: Diejenigen mit den meisten Schlüsselwörtern in deiner Nachricht kommen zuerst.
- Ein eingebundener Skill bleibt für diese Nachricht und die nächsten zwei, sodass ein Prozess wie erst nachfragen oder recherchieren über mehrere Durchgänge laufen kann. Die Skills einer neueren Nachricht ersetzen die älteren.
- Ein langer Skill wird gekürzt, damit er in das passt, was das Modell aufnehmen kann; der Agent bekommt gesagt, den Rest selbst zu laden.

Die integrierten Skills mit Schlüsselwörtern sind app-builder („make a template“, „make an app“, „automate“ …), clarify-first („plan a trip“, „business plan“, „renovat*“ …), clean-up („clean up after“, „leftover files“ …), decisions-log („while I'm away“, „overnight“ …), evidence-before-done („double-check“, „verify“ …), research („research“, „find sources“, „literature review“ …), troubleshooting („not working“, „keeps crashing“, „debug*“ …) und writing („draft a“, „proofread“, „cover letter“ …). Die meisten anderen haben auch ein paar, und die Dokument-Skills haben keine: Custom lädt sie, wenn eine Aufgabe passt. Die Schlüsselwörter eines Skills siehst du, wenn du ihn öffnest.

### Einem Skill Schlüsselwörter geben

Die Schlüsselwörter eines Skills stehen als Liste in den Zeilen am Anfang seiner SKILL.md, zum Beispiel `triggers: [weekly report, status update, standup]`. Ein Agent kann mit einem neuen Skill bis zu 12 Schlüsselwörter vorschlagen, jeweils 3 bis 40 Zeichen lang. Custom berücksichtigt auch Schlüsselwörter in Skills deiner eigenen Ordner und denen eines Projekts, da es auch diese liest.

## Eigene Skills von Claude Code und Codex

Claude Code und Codex lesen Skills auch aus eigenen Ordnern: aus deinen, die sie in jedem Ordner lesen, und aus denen eines Projekts, die sie nur dort lesen. Sie erscheinen auf der Seite „Skills“ unter **Eigene von Claude Code** und **Eigene von Codex** (der Filter **Claude Code und Codex** zeigt nur diese). Jede Zeile sagt, woher der Skill kommt:

- **diesen Ordner**: die eigenen Skills eines Projektordners, auf dem Tab „Skills“ dieses Projekts.
- **dieses Repository**: Codex-Skills, die mit dem Repository mitkommen.
- **Alle Ordner**: deine eigenen Skills, für jeden Ordner.
- **ein Plugin**: Skills, die mit einem der Plugins des Agenten mitkommen (siehe [Eigene Plugins von Claude Code und Codex](/guide/plugins#claude-codes-and-codexs-own-plugins)).
- **Darin eingebaut**: Skills, die mit Codex mitkommen.
- **Von einem Administrator festgelegt**: Skills, die ein Administrator für Codex eingerichtet hat.

Für Claude Code listet Einstellungen → Skills deine Skills auf (in `~/.claude/skills`); für Codex das, was Codex selbst für jeden Ordner meldet. Der Tab **Skills** eines Projekts listet auch die Skills aus dem Ordner des Projekts auf, mit Schaltern, die nur für dieses Projekt gelten. Wenn einige nicht gelesen werden konnten (Codex antwortet nicht, eine Skill-Datei ist nicht lesbar), steht darauf ein Hinweis in einer Zeile unter der Liste.

Schreibe einen mit **Neuer Skill** und wähle unter **Verfügbar für** entweder **Claude Code** oder **Codex** (siehe [Eigenen Skill schreiben](#write-a-skill-of-your-own)). Öffne einen Skill, um ihn zu lesen; mit **Veränderung** öffnest du seine SKILL.md in einem Editor: Ändere sie, klicke auf **Speichern** und dann auf **Fertig**. **Ordner unter „Dateien“ öffnen** zeigt den Ordner des Skills mit allen weiteren Dateien darin.

## Einen Agenten fragen

- „Welche Skills aus der Bibliothek haben Agenten verwendet, und wie oft?“
- „Zeig mir die Skill-Vorschläge, die auf mich warten, und was jeder davon ändern würde.“
- „Schalte den E-Mail-Skill für alle Agenten aus.“
- „Schreibe einen Skill für alle Agenten dazu, wie wir Rechnungen prüfen, anhand dieser drei Beispiele.“
- „Mach mir eine eigene Version des Recherche-Skills, die immer Seitenzahlen angibt.“
- „Entferne meinen Skill invoice-checks“ oder „Hol den Skill zurück, den ich gestern entfernt habe.“
- „Kopiere die Skills, die ich in anderen Agenten erstellt habe, in meine eigenen Skills, und liste sie mir vorher auf.“
- „Schalte für Custom das Einbringen von Skills über Stichwörter aus.“
- „Hör auf, zu Beginn neuer Sitzungen Skills vorzuschlagen.“
- „Schalte in meinem Projekt Shop-Website den Deploy-Skill von Claude Code aus und den Docker-Skill nur dort ein.“
