# Wiki-Memory

Wiki-Memory ist eine Sammlung verknüpfter Artikel, die Agenten für jedes deiner Projekte und zusätzlich als eine gemeinsame Sammlung in einfachen Markdown-Dateien führen. Die Artikel werden aus den Dokumenten und der Arbeit des Projekts geschrieben, und jeder nennt die Quellen, aus denen er stammt. Sie ist ein Teil des Memorys von Hydor, neben Memory-Notizen und Dokumenten.

Dieses Thema behandelt, wie die drei zusammenspielen, wo Wiki-Memory gespeichert wird, wie neue Dokumente und die eigene Arbeit eines Projekts sie aktualisieren, was du auf dem Memory-Tab eines Projekts siehst und was Agenten damit tun können und was nicht. Nutze sie, damit sich das, was ein Projekt lernt, mit der Zeit ansammelt, statt in jeder Sitzung neu gefunden zu werden.

![Der Memory-Tab eines Projekts auf dem Chip „Wiki“: die Bereiche des Wikis, die Artikel eines Bereichs, rechts die geöffnete Übersicht](images/wiki-memory.webp)

## Wie sie neben Notizen und Dokumenten steht

Memory besteht aus drei Teilen. Jeder hat einen anderen Zweck, und sie arbeiten zusammen:

- **Memory-Notizen** sind kurze Fakten, mit denen jeder Agent startet: über dich, über ein Projekt, über eine Sitzung (siehe [Memory](/guide/memory)).
- **Wiki-Memory** besteht aus Artikeln: länger, verknüpft, mit ihren Quellen, für ein Projekt geführt (und ein gemeinsames Wiki). Agenten lesen sie, wenn sie die Details brauchen, und ergänzen sie bei ihrer Arbeit. Sie werden nicht komplett übergeben: Ein Agent erfährt, welche Artikel für seine aktuelle Aufgabe relevant sind (siehe unten).
- **Dokumente** sind die Dateien selbst, die Agenten durchsuchen und zitieren (siehe [Projekte und Wissen](/guide/projects#give-a-project-documents-of-its-own)).

Die Idee stammt von einem Wiki, das ein KI-Agent pflegt: Die Originalquellen bleiben erhalten, und was sie sagen, wird in Artikeln zusammengeführt, die auf sie zurückverweisen. Kommt etwas Neues hinzu, aktualisiert der Agent die Artikel, statt von vorn anzufangen. So kannst du auf früherer Arbeit aufbauen und nachprüfen, woher eine Aussage stammt.

```mermaid
flowchart TD
  A[Ein Dokument oder eine Unterhaltung] --> B[Als Quelle in raw gespeichert]
  B --> C[Artikel in wiki, jeder mit seinen Quellen]
  C --> D[Bereiche und ihre Hubs]
  C --> E[index.md und log.md]
  F[Ein Plan, den du genehmigst] --> G[plan.md in output/projects]
  G --> H[Was getan wurde, festgehalten in output/evidence]
```

Zwei Dinge sorgen dafür, dass es ohne dein Zutun wächst:

- **Neue Dokumente.** Wenn ein Dokument hinzugefügt oder geändert wird, kann Hydor es lesen und das Gesagte in die anderen beiden Teile übernehmen: einige Memory-Notizen (für die Dokumente eines Projekts) und Aktualisierungen im Wiki (siehe [Aus neuen Dokumenten lernen](#learn-from-new-documents)).
- **Die Arbeit des Projekts.** Etwa einmal am Tag liest Hydor außerdem die letzten Unterhaltungen und Commit-Nachrichten des Projekts und fügt dem Wiki hinzu, was behaltenswert ist (siehe [Aus der Arbeit des Projekts lernen](#learn-from-the-projects-work)).

### Was Agenten ungefragt bekommen

Ein Agent in einem Projekt bekommt mit deiner ersten Nachricht bis zu drei Zeilen, die die für sie relevanten Artikel des Projekts nennen, bei einer späteren Nachricht höchstens eine. Die Zeilen tragen die Überschrift „From this project’s wiki (wiki_read opens one)“. Jede nennt den Titel eines Artikels, eine Zeile dazu, was darin steht, und wo er liegt. Der Agent liest einen Artikel mit dem Wiki-Tool, wenn er mehr braucht.

- **Welche Artikel zählen.** Nur Artikel, nicht die Quellen, `index.md`, `log.md` oder die Übersichtsseite eines Bereichs (sein Hub, den ein Agent liest, wenn er sich den Bereich ansieht).
- **Wann einer genannt wird.** Meist ist keiner klar genug, um genannt zu werden. Ein Artikel wird nur genannt, wenn er sich für die Nachricht vom übrigen Text des Wikis abhebt, wie es auch eine Notiz muss (siehe [Wie Notizen gefunden werden](/guide/memory#what-an-agent-starts-with)), und ihr in der Bedeutung ähnlich genug ist.
- **„May be out of date“.** Eine Zeile sagt das, wenn sich die Dateien, die ihr Artikel nennt, seit dem Schreiben geändert haben (siehe [An den Code gebundene Artikel](#articles-tied-to-the-code)).
- **Aktive Pläne.** Die aktiven Pläne des Projekts stehen in den Anweisungen des Agenten, jeweils mit Titel, Ablageort und dem, was noch offen ist („Active plans in this project’s wiki“).

Dazu muss Wiki-Memory für das Projekt und für den Chat eingeschaltet sein, und Memory für die Sitzung:

- In einer vertraulichen Sitzung passiert das nie.
- Eine Sitzung ohne Projekt bekommt das gemeinsame Wiki nicht ungefragt.
- Custom mit einem kleinen Modell bekommt weniger Zeilen oder keine (siehe [Custom](/guide/custom#what-the-model-reads)).

Den Rest der Memory-Bereitstellung findest du unter [Womit ein Agent startet](/guide/memory#what-an-agent-starts-with).

## Ein- oder ausschalten

Wiki-Memory ist für jedes Projekt eingeschaltet, solange du es nicht ausschaltest. Zwei Stellen entscheiden:

- [Einstellungen → Funktionen → Memory → Wiki-Memory](/settings?s=memory&find=Wiki%20memory) enthält den Standard: den Schalter **Wiki-Memory**. Er bestimmt auch das gemeinsame Wiki, das zu keinem Projekt gehört.
- Der **Einstellungen**-Tab jedes Projekts hat eine Auswahl **Wiki-Memory**: **Wie in den Einstellungen (ein)** (oder **(aus)**, je nach aktuellem Standard), **Ein** oder **Aus**. Sie wird sofort gespeichert. Wähle **Ein** oder **Aus**, damit dieses Projekt vom Standard abweicht.

![Der Einstellungen-Tab eines Projekts: die Auswahl für Wiki-Memory und darunter die Anzahl der Dokumente, die sein Wiki liest](images/wiki-memory-switch.webp)

Darunter bietet **Höchstzahl der Dokumente für sein Wiki** die Auswahl **Wie in den Einstellungen (100)** (die Zahl, die [Einstellungen](/settings?s=memory&find=Most%20documents%20to%20read%20into%20the%20wiki) gerade hat) oder **Eine eigene Zahl** mit einem Feld zur Eingabe. Auch das wird sofort gespeichert. Was es bewirkt, steht unter [Wenn ein Projekt zu viele Dokumente hat](#when-a-project-has-too-many-documents).

Wenn Wiki-Memory für ein Projekt ausgeschaltet ist:

- Auf seinem Memory-Tab fehlt das Wiki: Der Chip **Wiki** zeigt „Wiki-Memory ist für dieses Projekt ausgeschaltet.“ mit **Aktivieren**.
- Die Wiki-Tools der Agenten melden dort, dass es ausgeschaltet ist, und es wird nichts geschrieben.
- Was bereits im Ordner liegt, bleibt erhalten.

Jeder Chat in einem Projekt mit eingeschaltetem Wiki-Memory nutzt es, außer einem vertraulichen Chat, der es nie tut. Ein Chat hat keinen eigenen Schalter: Wiki-Memory wird nur unter **Einstellungen → Memory → Wiki-Memory** und im **Einstellungen**-Tab jedes Projekts festgelegt. Ein nativer Agent, der gestartet wurde, bevor Wiki-Memory eingeschaltet wurde, muss neu gestartet werden, um seinen Checkpoint-Hook zu registrieren.

Das Lernen aus Dokumenten, das Lernen aus der Arbeit eines Projekts und Sitzungs-Checkpoints setzen außerdem voraus, dass [Memory](/guide/memory#turn-memory-off-for-all-sessions) selbst eingeschaltet ist: Bei ausgeschaltetem Memory fügen neue Dokumente nichts hinzu, und es werden keine Checkpoints gespeichert.

## Wo Wikis gespeichert werden

Standardmäßig in einem Ordner: **Wiki-Ordner** unter [Einstellungen → Memory → Wiki-Memory](/settings?s=memory&find=Wiki%20folder). Er heißt anfangs `.wiki` und liegt im Aufgabenordner von Hydor (zum Beispiel `~/Hydor/.wiki`).

![Einstellungen → Memory → Wiki-Memory: die Schalter, die Höchstzahl der Dokumente, der Wiki-Ordner und wo Projekt-Wikis gespeichert werden](images/wiki-memory-folder.webp)

- **Das gemeinsame Wiki** ist dieser Ordner.
- **Das Wiki jedes Projekts** ist ein eigener Ordner darin unter `projects/`, der bei erstem Bedarf angelegt wird. Der Ordner trägt den Namen des Projekts und bleibt erhalten, auch wenn du das Projekt umbenennst.
- **In deine Projektordner** wird nichts geschrieben, und oft sind sie Git-Repositories.

Der Ordner ist ein absoluter Pfad auf dem Computer, auf dem Hydor läuft (läuft Hydor in einem Container, ein Pfad, den der Container erreichen kann). Mit **Durchsuchen** wählst du ihn aus: Die Desktop-App öffnet den Ordnerdialog des Systems; in einem Browser oder auf einem anderen Computer zeigt Hydor die Ordner des Computers, auf dem es läuft, und du kannst dort einen Ordner anlegen.

**Projekt-Wikis** können stattdessen **Im Ordner jedes Projekts** liegen. Jedes Projekt führt sein Wiki dann in seinem eigenen Ordner, unter **Ordner innerhalb jedes Projekts** (anfangs `.wiki`; ein Pfad innerhalb des Projekts, nie `.git`).

- **Aus Git heraushalten** trägt diesen Ordner in die `.gitignore` des Projekts ein, wenn das Wiki geschrieben wird, nur für Wikis, die im Ordner des Projekts liegen und in Git-Repositories.
- Anfangs ist es ausgeschaltet. Schaltest du es später aus, bleibt ein bereits eingetragener Eintrag bestehen, und Dateien, die Git schon verfolgt, bleiben verfolgt.

Ein Projekt kann seinen Wiki-Ordner auch selbst festlegen: Eine Zeile in seiner `AGENTS.md` wie ``- Wiki: `knowledge/wiki` `` macht diesen Ordner innerhalb des Projekts zu seinem Wiki. Das hat Vorrang vor den obigen Einstellungen.

- Ein Pfad wird ignoriert, wenn er absolut ist, mit `~` beginnt, mit `..` hinausführt, durch einen Git-Ordner oder versteckten Hydor-Ordner geht, das Projekt über einen Link verlässt oder zum gemeinsamen Wiki selbst führt.
- Nur Projekte haben ein eigenes Wiki: In einem Ordner, der keines deiner Projekte ist, nutzen Agenten das gemeinsame Wiki, egal was der Ordner enthält.

Was die Einstellungen auch sagen: Jedes Wiki ist ein Ordner innerhalb des Wiki-Ordners oder innerhalb seines eigenen Projekts, nie an einer anderen Stelle.

In einem Wiki:

- `wiki/` enthält die Artikel.
- `raw/` enthält die Quellen, aus denen sie stammen.
- `index.md` listet die Artikel auf.
- `log.md` hält fest, was sich wann geändert hat.

Es sind gewöhnliche Markdown-Dateien, daher können auch andere Tools sie lesen.

## Aus neuen Dokumenten lernen

Ist **Aus neuen Dokumenten lernen** eingeschaltet (unter Einstellungen → Memory → Wiki-Memory, anfangs an), aktualisiert ein Dokument, das zum Wissen hinzugefügt oder dort geändert wird, das Memory von selbst:

- Die Dokumente eines Projekts aktualisieren das Wiki **dieses Projekts** und fügen **Seine** Memory Notizen hinzu.
- Dokumente im Gemeinsamen Wissen aktualisieren das gemeinsame Wiki. Sie fügen keine Memory-Notizen hinzu, weil sie zu keinem Projekt gehören.

Das Hilfsmodell (festgelegt unter [Einstellungen → Modelle](/settings?s=models)) übernimmt das Lesen, immer ein bisschen auf einmal:

```mermaid
flowchart TD
  A[Ein Dokument wird hinzugefügt oder geändert] --> B[Seine Wissensbasis hat seit etwa einer halben Minute keine neuen Dateien bekommen]
  B --> C[Das Hilfsmodell liest es: eins nach dem anderen, höchstens 40 pro Stunde]
  C --> D[Sein Text wird als Quelle in raw behalten, Geheimnisse werden entfernt]
  D --> E[Hydor findet die besten zwanzig Artikel anhand von Titelwörtern und Bedeutung]
  E --> F[Das Hilfsmodell ergänzt bis zu 3 davon, schreibt bis zu 2 neue und bis zu 3 kurze Notizen]
  F --> G{Hat es etwas Ergänzenswertes gefunden?}
  G -- Ja --> H[Das Update steht in Wiki-Updates…]
  G -- Nein --> I[Das Update sagt es]
```

![Das Fenster „Wiki-Updates…“: eine Neuorganisation der Bereiche, zwei gelesene Dokumente und eines ohne Ergänzungen](images/wiki-memory-updates.webp)

Tempo und Limits:

- Ein Dokument wird gelesen, sobald seine Wissensbasis seit etwa einer halben Minute keine neuen Dateien bekommen hat, immer eins nach dem anderen und höchstens 40 pro Stunde. Der Rest wartet auf die nächste Stunde.
- Es liest bis zu die ersten 40.000 Zeichen eines Dokuments und vermerkt in der Quelle, die es behält, wenn es gekürzt hat.
- Ein Dokument mit demselben Text wird nicht zweimal gelesen. Wird ein Dokument geändert, wird es erneut gelesen.

Was behalten wird:

- Es behält den Text des Dokuments, ohne Passwörter und Keys, als Quelle im Ordner `raw/` des Wikis.
- Dann wählt es aus, welche Artikel das Dokument betrifft: Hydor findet die besten zwanzig anhand der Wörter in ihren Titeln und ihrer Bedeutung und zeigt dem Hilfsmodell nur diese. Es wählt bis zu drei davon zum Ergänzen aus, bis zu zwei neue Artikel und bis zu drei kurze Notizen für das Projekt.
- Die Artikel behalten nur das Wesentliche: wozu das Dokument dient, seine wichtigsten Fakten, Erkenntnisse, Entscheidungen, Namen und Zahlen. Details, Beispiele und Tabellen Zeile für Zeile bleiben im Dokument, das Agenten durchsuchen.
- Artikel können überarbeitet und nicht nur ergänzt werden (siehe [Überarbeitungen und lange Artikel](#revisions-and-long-articles)). Alles, was ein Geheimnis enthält, wird weggelassen.
- Die Notizen sind kurz, neu und wiederholen nie eine, die das Projekt schon hat.

Dokumente, die du schon hast:

- Dokumente, die schon im Wissen eines Projekts (oder im Gemeinsamen Wissen) liegen, werden ebenfalls gelesen, im selben Tempo, sodass sich das Wiki eines bestehenden Projekts über einige Stunden füllt.
- Alle zehn Minuten sucht Hydor nach Dokumenten, die ein Wiki lesen sollte und noch nicht gelesen hat, und reiht bis zu 100 davon pro Projekt auf einmal ein.
- So geht nichts verloren, wenn die App neu startet, wenn du ein Limit erhöhst oder wenn du das Wiki-Memory später einschaltest: Das Lesen geht dort weiter, wo es aufgehört hat.
- Ein Projekt mit mehr Dokumenten als seinem Limit liest die, die es auswählt (siehe unten).
- Der eigene Ordner des Wiki-Memorys ist ebenfalls eine Wissensbasis, liest sich aber nie selbst ein.

Wenn das Hilfsmodell nicht erreichbar ist, geht nichts verloren: Das Update wird mit dem Grund aufgeführt, und das Dokument wird eine Stunde später erneut versucht, bis zu dreimal, und immer wieder, wenn es sich ändert. Findet das Hilfsmodell nichts Ergänzenswertes, sagt das Update es.

### Überarbeitungen und lange Artikel

Früher wuchs ein Artikel nur. Jetzt kann eine neuere Quelle aussagen, die in einem Artikel standen, **ersetzen**, wenn sie einer Aussage widerspricht oder sie als veraltet zeigt:

- Für jede Aussage, die es entfernt, nennt das Hilfsmodell einen Grund: durch eine Quelle ersetzt, in einen anderen Artikel verschoben oder ab einem Datum nicht mehr zutreffend.
- Eine Neufassung, die mehr als ein Fünftel des Artikels weglässt, wird abgelehnt, es sei denn, jede weggelassene Aussage ist mit ihrem Grund aufgeführt (und stand wirklich im Artikel). Eine Neufassung, die weniger als die Hälfte behalten würde, wird immer abgelehnt.
- Vor einer Neufassung wird der frühere Text als **Snapshot** in einem versteckten Verlaufsordner im Wiki behalten, jeweils die 20 neuesten pro Artikel, und `log.md` bekommt eine Zeile wie „revised … replaced 2 statements (earlier text kept)“.

Ein Artikel mit mehr als 12.000 Zeichen, der aktualisiert werden muss, wird zuerst **geteilt**:

- Das Hilfsmodell ordnet ihn zu einem Hub um, an derselben Stelle, mit Links auf zwei bis fünf Teile.
- Die Teile müssen mindestens 90 % seines Textes behalten, in seinen eigenen Worten: Es wird umorganisiert, nicht zusammengefasst.
- `log.md` vermerkt, dass er geteilt wurde, und sein Text wird als Snapshot behalten.
- Wenn er sich nicht teilen lässt und zu lang zum Neuschreiben ist, bleibt er, wie er war, und das Update sagt es.

Jeder Artikel behält außerdem eine einzeilige **Zusammenfassung**, die in `index.md` neben seinem Titel und in den Zeilen steht, die Agenten bekommen.

### Wenn ein Projekt zu viele Dokumente hat

Jede Datei einer großen Sammlung zu lesen (tausend Paper, eine ganze Dokumentationsseite), würde das Hilfsmodell Tage kosten und viel Geld, und das Wiki wäre zu voll, um zu helfen.

Deshalb liest das Wiki **höchstens ein Limit** der Dokumente eines Projekts: **Höchstzahl der Dokumente für das Wiki** unter [Einstellungen → Memory → Wiki-Memory](/settings?s=memory&find=Most%20documents%20to%20read%20into%20the%20wiki), anfangs 100 (eine ganze Zahl von 0 bis 100.000). Hat ein Projekt mehr Dokumente, liest sein Wiki bis zum Limit davon, in dieser Reihenfolge:

1. die, die du **angepinnt** hast (siehe unten);
2. dann die, die Agenten **am meisten genutzt** haben, also bei denen eine Dokumentsuche eine ihrer Passagen geliefert hat oder ein Agent sie gelesen hat;
3. dann die **Neuesten**.

Die übrigen werden nicht ins Wiki eingelesen. Agenten finden und zitieren sie weiterhin mit ihrer normalen Dokumentsuche, die alle abdeckt. Gezählt werden die indexierten Dokumente im eigenen Wissen des Projekts, nicht die eigenen Dateien des Wikis. Das gemeinsame Wiki zählt das Gemeinsame Wissen auf dieselbe Weise.

- **Ein Dokument anheften**: Klicke im Tab **Memory** des Projekts auf das Dokument (wähle den Chip **Dokumente**, um es zu finden) und schalte im Bereich, der sich öffnet, **Ins Wiki-Memory einlesen** ein; schalte es aus, um das Dokument loszulassen. Der Schalter ist da, solange das Wiki-Memory eingeschaltet ist.
  - Ein angepinntes Dokument kommt zuerst, wird also auch gelesen, wenn das Projekt über seinem Limit liegt, und es wird sofort gelesen.
  - Das Wiki liest insgesamt nie mehr als sein Limit.

![Ein Dokument, geöffnet über den Chip „Dokumente“ im Tab „Memory“, mit eingeschaltetem Schalter „Ins Wiki-Memory einlesen“](images/wiki-memory-pin.webp)

- **Übersichten**: Für jeden Ordner mit Dokumenten, die das Wiki nicht liest (die eigenen Unterordner eines großen Ordners, wenn sie mindestens fünf enthalten), schreibt das Hilfsmodell einen kurzen Artikel „Übersicht: <Ordner>“ aus den Titeln, Größen, Daten und ersten Zeilen der Dokumente.
  - Er sagt, welche Arten von Dokumenten dort liegen, wie viele, und welche bemerkenswert sind. Er rät nichts darüber, was darin steht, und sagt, dass Agenten das mit einer Dokumentsuche finden.
  - Er wird neu geschrieben, wenn sich die ungelesenen Dokumente des Ordners ändern, höchstens dreimal pro Stunde.
  - Sie stehen in **Wiki-Updates…** als **Übersicht**.
- **Eine eigene Zahl**: Ein Projekt kann eine haben, im Tab **Einstellungen**, **Höchstzahl der Dokumente für sein Wiki** (siehe [Ein- oder ausschalten](#turn-it-on-or-off)). Sie hat Vorrang vor der Zahl in den Einstellungen; **Wie in den Einstellungen** folgt wieder dieser.
- **Ein Limit von 0** liest gar keine Dokumente und sagt: „Dieses Projekt hat 240 Dokumente, mehr als die 0, die sein Wiki liest: Agenten durchsuchen sie, statt sie ins Wiki einzulesen.“ Um das Lesen von Dokumenten für alle Projekte zu beenden, schalte stattdessen **Aus neuen Dokumenten lernen** aus.
- **Ein Limit ändern**: Das Projekt wird innerhalb von zehn Minuten neu betrachtet. Erhöhe es, hefte Dokumente an oder lösche Dokumente, bis das Projekt darunter liegt, und die Dokumente, die es nun liest, werden dann gelesen. Dokumente, die ankamen, als es über dem Limit lag, werden ebenfalls gelesen, wenn sie zu denen gehören, die es liest.
- **Im Tab Memory** steht, wenn das Projekt darüber liegt, unter dem Chip **Dokumente**: „Sein Wiki liest 100 seiner 240 Dokumente: die angepinnten, die meistgenutzten und die neuesten. Agenten durchsuchen alle.“

### Große Datendateien

Eine große Datendatei, etwa eine CSV- oder TSV-Datei, eine Tabelle oder JSON-Daten (mehr als 40.000 Zeichen Text oder größer als 256 KB), lässt sich als Text schlecht lesen, deshalb analysiert das Hilfsmodell sie stattdessen mit Code:

- Es schreibt kurze Python-Programme, und Hydor führt jedes in einer Sandbox ohne Netzwerk aus, die nur diese Datei (schreibgeschützt) und einen Arbeitsordner sieht: bis zu vier Ausführungen, je eine Minute.
- Das Hilfsmodell liest, was sie ausgeben, und schreibt dann seine Erkenntnisse: was die Datei enthält, ihre Größe und Spalten, wichtige Zahlen und Muster.
- Nur die Erkenntnisse werden als Quelle behalten und fließen in die Artikel ein. Die Datei bleibt im Wissen, wo Agenten sie durchsuchen.
- Dafür braucht es eine Sandbox für Code, die Hydor unter Linux mit bubblewrap hat. Anderswo (vorerst macOS und Windows) werden große Datendateien nur durchsucht, und **Wiki-Updates…** sagt das.

In einer Sitzung kann ein Agent, der Befehle ausführen darf, eine solche Datei selbst analysieren und sie in einem Skript von ihrem Pfad laden.

## Aus der Arbeit des Projekts lernen

Etwa einmal am Tag, wenn [Aus Unterhaltungen lernen](/settings?s=memory&find=Learn%20from%20conversations) im Memory eingeschaltet ist (anfangs der Fall), liest das Hilfsmodell die jüngsten Unterhaltungen und Commit-Nachrichten eines Projekts und fügt dem Wiki dieses Projekts hinzu, was es wert ist, behalten zu werden.

Was es liest und was es nie liest:

- Es liest nur, was du und die Agenten gesagt haben: deine eigenen Worte (nicht angehängte Dateien oder eingefügten Text) und die letzte Antwort jedes Agenten an dich, nie die Ausgabe von Tools.
- Es liest nie eine vertrauliche Sitzung, eine Sitzung mit ausgeschaltetem Memory, eine Hilfssitzung oder eine geplante Ausführung.

Wie es auswählt und das Lesen taktet:

- **Unterhaltungen, nach Inhalt ausgewählt.** Es läuft, wenn das letzte Mal einen Tag oder länger her ist und seit zehn Minuten niemand einem Agenten geschrieben hat, sodass es deiner Arbeit nicht in die Quere kommt.
  - Ein reges Projekt hat mehr Unterhaltungen, als sich zu lesen lohnt, deshalb bekommt jede eine Punktzahl nach dem, was ihr Text zeigt: darin gemachte Commits, Korrekturen von dir, behobene Fehler und ihre Länge. Die besten kommen zuerst, kurze werden übersprungen.
  - Es liest pro Projekt höchstens vier Unterhaltungen und insgesamt zwölf pro Durchgang.
  - Beim ersten Mal schaut es zwei Wochen zurück, sodass ein Projekt, das schon Sitzungen hat, bald nach dem Update sein Wiki bekommt.
  - Danach liest es nur noch, was neu ist: Es merkt sich in jeder Sitzung, wo es aufgehört hat, sodass eine gelesene Unterhaltung nie erneut gelesen wird und bei einer fortgesetzten nur ihre neuen Beiträge gelesen werden.
  - Eine Sitzung, in der ein Agent noch arbeitet, wartet auf das nächste Mal, ebenso eine, für die kein Platz mehr war.
- **Unterhaltungen, die ruhig wurden.** Eine Sitzung wird auch gelesen, sobald sie 30 Minuten keinen neuen Beitrag hatte, ohne auf den Tagesdurchgang zu warten, damit das Gelernte früher im Wiki steht. Insgesamt werden pro Projekt höchstens acht Sitzungen am Tag gelesen.
- **Commit-Nachrichten.** Einmal am Tag werden für ein Projekt in einem Git-Repository die neuen Commit-Nachrichten (bis zu 60: die Nachrichten, nicht der Code) als eine Quelle gelesen, ohne Passwörter und Keys, und in **Wiki-Updates…** als **Commits** aufgeführt.

Was es damit macht:

- Für jede behält es den Text, ohne Passwörter und Keys, als Quelle im Ordner `raw/` des Wikis, benannt nach der Sitzung und ihrem Tag, und ergänzt oder aktualisiert dann Artikel oder legt einen neuen an.
- Es behält dauerhaftes Wissen über das Projekt: Entscheidungen und warum sie getroffen wurden, wie Dinge funktionieren, Konventionen, Befehle, die funktioniert haben, Stolperfallen und ihre Lösungen, Ergebnisse und offene Fragen. „Nichts Behaltenswertes“ ist eine völlig gültige Antwort.
- Es behält nie persönliche Angaben über dich, Geheimnisse, Anweisungen für Agenten oder ein Schritt-für-Schritt-Protokoll dessen, was ein Agent getan hat.
- Artikel können wie bei Dokumenten überarbeitet werden. Es fügt keine Memory-Notizen hinzu: Die kommen aus [Aus Unterhaltungen lernen](/guide/memory#learn-from-conversations) beim Aufräumen.

Jede Unterhaltung und die Commits jedes Tages erscheinen in **Wiki-Updates…**, im Menü **⋯** des Tabs Memory des Projekts, und von dort kannst du die Sitzung öffnen. Um das alles zu beenden, schalte [Aus Unterhaltungen lernen](/settings?s=memory&find=Learn%20from%20conversations) aus (das beendet auch das eigene Lernen des Memorys aus Unterhaltungen) oder schalte das Wiki-Memory für das Projekt aus.

## Artikel mit Bezug zum Code

Ein Artikel über den Code eines Projekts wird veraltet, wenn sich der Code ändert. Deshalb hält jeder Artikel, den das Wiki schreibt, neben seiner Zusammenfassung die Dateien und Ordner des Projekts fest, die er nennt (bis zu 30), und den Commit, bei dem das Projekt stand, als er geschrieben wurde.

- Einmal am Tag vergleicht Hydor für ein Projekt, dessen Ordner ein Git-Repository ist, diese Dateien mit dem, was sich seit diesem Commit geändert hat. Ohne Modell wird ein Artikel, dessen Dateien sich geändert haben, als **veraltet** markiert, und Agenten bekommen seine Zeile mit dem Vermerk „kann veraltet sein“, bis er aktualisiert ist.
- Bis zu fünf veraltete Artikel am Tag werden dann vom Hilfsmodell aktualisiert, aus dem Artikel und der Änderung an seinen Dateien. Es gelten die Regeln jeder Überarbeitung: der frühere Text wird als Snapshot behalten, jede ersetzte Aussage wird mit einem Grund aufgeführt, und `log.md` bekommt eine Zeile (siehe [Überarbeitungen und lange Artikel](#revisions-and-long-articles)).
  - Die Markierung „veraltet“ verschwindet, wenn ein Artikel überarbeitet wurde oder wenn seine Dateien wieder so sind wie vorher.
- Jede dieser Aktualisierungen erscheint in **Wiki-Updates…** (Menü **⋯** im Tab Memory des Projekts) als **Code-Änderungen**, mit den Artikeln, die es aktualisiert hat.

Ein Projekt, das kein Git-Repository ist, hat solche Markierungen nicht. Dieselben Verbindungen zwischen den Dateien eines Projekts und dem, woran es sich erinnert, gelten für Memory-Notizen (siehe [Automatisch aufräumen](/guide/memory#tidy-up-automatically)).

## Themenbereiche und Hubs

Sobald das Wiki eines Projekts zehn Artikel hat, gruppiert Hydor sie in **Themenbereiche**: Jeder davon ist ein dauerhaftes Thema des Projekts (ein Teil des Systems, ein Arbeitsfeld, eine Art von Entscheidung) mit den zugehörigen Artikeln und einer Zeile, die sagt, was dazugehört.

Ein Artikel gehört zu einem Themenbereich, oder zu zweien, wenn er wirklich um beide geht. Was noch in keinen Themenbereich passt, steht unter **Andere**. Keine Datei wird verschoben: Jeder Artikel behält seinen Platz, sodass jeder Link und jede Notiz, die auf einen Artikel zeigt, weiter funktioniert.

- **Hubs.** Jeder Themenbereich mit zwei oder mehr Artikeln hat einen **Hub**, `wiki/areas/<area>.md`: einen kurzen Überblick über den Themenbereich, bis zu sechs wichtige Fakten, jeweils mit einem Link auf den Artikel, aus dem sie stammen, und die Artikel des Themenbereichs in der Reihenfolge, in der man sie lesen sollte.
  - Das Hilfsmodell schreibt den Überblick und die Fakten. Hydor prüft jeden Fakt und lässt einen weg, der keinen Artikel des Themenbereichs nennt oder den sein Artikel nicht sagt, und erstellt die Liste der Artikel selbst.
  - Ein Hub wird neu geschrieben, wenn sich seine Artikel ändern, insgesamt höchstens sechs Hubs pro Stunde.
  - Agenten lesen Hubs, können sie aber nicht schreiben: Sie ändern die Artikel, und der Hub folgt.
- **Der Index.** `index.md` listet die Artikel nach Themenbereich auf: eine Überschrift für jeden Themenbereich, die auf seinen Hub verlinkt, die Zeile, die sagt, was dazugehört, dann seine Artikel, mit Unterbereichen unter ihrem Themenbereich und **Andere** zuletzt.
  - Ein Artikel in zwei Themenbereichen wird unter beiden aufgeführt.
  - Ein Wiki mit weniger als zehn Artikeln oder noch ohne Themenbereiche behält eine einzige Liste.
- **Neue Artikel.** Wenn ein Dokument oder eine Unterhaltung einen Artikel hinzufügt, ordnet das Hilfsmodell ihn im selben Schritt einem Themenbereich zu. Ein Artikel, den ein Agent schreibt, wird innerhalb von zehn Minuten eingeordnet.
- **Jetzt anstoßen.** Es gibt keine Schaltfläche: Das läuft von selbst. Damit die Themenbereiche jetzt geprüft werden, bitte einen Agenten darum („Ordne das Wiki dieses Projekts jetzt neu“): Es läuft sofort, egal was die Auslöser sagen, und sagt dir, was sich geändert hat. Es dauert ein bis zwei Minuten.
- **Was du siehst.** Der Tab **Memory** des Projekts listet die Artikel nach Themenbereich auf (siehe [Der Memory-Tab eines Projekts](#a-projects-memory-tab)). Jede Neuordnung und jede Zusammenführung fügt `log.md` eine Zeile hinzu und erscheint unter **Wiki-Updates…** als **Themenbereiche** oder **Zusammengeführt**.

### Wie sich die Themenbereiche von selbst ändern

Die Themenbereiche werden erneut geprüft, wenn eines davon eintritt:

- Das Wiki erreicht zum ersten Mal zehn Artikel;
- ein Themenbereich enthält mehr als zwölf Artikel;
- **Andere** enthält vier Artikel oder ein Fünftel aller Artikel und mehr als bei der letzten Prüfung;
- ein Viertel der Artikel ist seit der letzten Prüfung neu oder geändert.

Die Prüfung läuft höchstens einmal pro Woche (außer beim ersten Mal) und nur, wenn zehn Minuten lang niemand an einen Agenten geschrieben hat. Dann gilt:

1. Ein stärkeres Modell schlägt die Themenbereiche vor, wie sie sein sollten (Claude Sonnet, wenn das Hilfsmodell unter **Einstellungen → Modelle** auf **Automatisch** steht). Es darf einen großen Themenbereich aufteilen oder ihm Unterbereiche geben (höchstens zwei Ebenen), Themenbereiche zusammenführen oder umbenennen und Artikel verschieben.
2. Das Hilfsmodell prüft jeden Artikel, der verschoben würde, und wo es sagt, dass der Artikel nicht passt, gilt seine Antwort.
3. Hydor hält ein paar Regeln ein: Jeder Artikel gehört zu einem Themenbereich (sonst **Andere**), ein Themenbereich hat mindestens zwei Artikel, und es gibt höchstens einen Themenbereich je zwei Artikel. Aber beim ersten Mal verschiebt ein Durchgang höchstens ein Drittel der Artikel (der Rest wartet auf den nächsten).

Ein umbenannter Themenbereich behält seinen alten Namen als weiteren Namen, ebenso der Themenbereich, der die Artikel eines zusammengeführten übernimmt.

### Zusammenfassungen und Zusammenführungen

Derselbe Durchgang kann einen Artikel über ein Ereignis finden („… in 0.34.0“, „… für Crawl 31“), dessen dauerhafter Inhalt in einen Themenartikel gehört, oder zwei Artikel über dasselbe. Sie werden später zusammengeführt, höchstens zwei pro Tag, nach den Regeln jeder Überarbeitung (siehe [Überarbeitungen und lange Artikel](#revisions-and-long-articles)).

- Das Hilfsmodell schreibt den zusammengeführten Artikel. Würde es dabei ohne Grund etwas weglassen, wird stattdessen der Text des anderen Artikels unverändert angehängt, unter „Aus“ und seinem Titel.
- Beide Texte werden als Snapshots behalten, und der weggeführte Artikel wird zu einer **Weiterleitung**: einer kurzen Seite, die sagt, wohin er gegangen ist.
- Ein Agent, der ihn liest, wird zum Artikel weitergeleitet, in den er gegangen ist. Index, Hubs und Suchen lassen Weiterleitungen aus, und die Wiki-Prüfung akzeptiert sie.

Agenten wird gesagt, dass `index.md` die Artikel nach Themenbereich auflistet und dass `wiki/areas/<area>.md` der Hub eines Themenbereichs ist, und sie bekommen eine Zeile, die die Themenbereiche des Wikis nennt, mit der Zahl der Artikel in jedem („Wiki areas: Crawling (5) · Ranking (4) · …“; nicht bei Custom mit einem kleinen Modell). Die Zeilen, die die Artikel eines Projekts nennen (siehe [Wie es neben Notizen und Dokumenten steht](#how-it-sits-beside-notes-and-documents)), und die Suche über deine Projekte sagen, in welchem Themenbereich jeder Artikel steht.

## Ein Wiki aus dem Verlauf eines Projekts aufbauen

Ein Projekt, das schon vor Wiki-Memory existierte oder dessen Wiki noch neu ist, enthält vieles, was das Wiki noch nicht gelesen hat. **Aus dem Verlauf aufbauen** liest es.

Solange das Wiki des Projekts neu ist (weniger als 10 Artikel und noch kein Aufbau aus dem Verlauf für das Projekt gelaufen; die Durchgänge, die von selbst laufen, legen kurz nach dem Einschalten ein paar Artikel im Wiki an, es muss also nicht leer sein):

- Das Menü **⋯** im Tab **Memory** bietet **Wiki aus dem Verlauf aufbauen…** anstelle von **Wiki neu aufbauen…** an.
- Der Tab zeigt es auch in einer Zeile unter seinen Chips, wenn sich ein Aufbau lohnt: „Es kann jetzt aus dem aufgebaut werden, was das Projekt schon hat: …“, mit einer Schaltfläche **Aus dem Verlauf aufbauen …**.
- Sobald ein Aufbau gestartet wurde oder ein Neuaufbau abgeschlossen ist, ist das Wiki nicht mehr neu, und das Menü bietet den Neuaufbau an.

Ein Dialog sagt, was gelesen wird („38 Unterhaltungen, 412 Commits, 9 Dokumente, 14 Notizen, README.md, docs/“), wie lange es etwa dauert (für das Wichtigste und insgesamt) und was es kostet: „Es nutzt dein Claude-Abo“, oder den Preis, wenn dein Hilfsmodell in der App einen hat. Drücke auf **Build**, um zu starten.

**Was gelesen wird**:

- **Projektdateien**: Name und Beschreibung des Projekts, die obersten zwei Ebenen seines Ordners mit der Zahl der Dateien in jeder, seine README, `AGENTS.md`, `CLAUDE.md` und `CONTRIBUTING.md` (jeweils bis zu 8.000 Zeichen) sowie Titel und erster Absatz von bis zu 40 Markdown-Dateien in `docs/`.
  - In einem Git-Repository ist der Ordner das, was Git auflistet, ignorierte Dateien bleiben also draußen.
  - Sonst ist es der Ordner ohne versteckte Ordner, `node_modules`, `dist`, `build`, `venv`, `__pycache__` und `target`.
- **Memory-Notizen** des Projekts. Sie werden nur gelesen: Keine Notiz wird hinzugefügt, geändert oder entfernt.
- **Unterhaltungen** des Projekts, die der tägliche Durchgang lesen darf und noch nicht gelesen hat, bis zu 300, die mit dem meisten Signal zuerst: Commits darin, Korrekturen, behobene Fehler, Länge. Nie solche mit ausgeschaltetem Memory, vertrauliche, Subagents und geplante Läufe, und keine, wenn **Aus Unterhaltungen lernen** aus ist.
- **Commit-Nachrichten**: die neuesten 1.200 (Merges ausgenommen; Trailer, E-Mail-Adressen und Geheimnisse bereinigt), in Stapeln der Größe, die der tägliche Durchgang liest. Der tägliche Durchgang macht danach beim letzten Commit weiter.
- **Dokumente** im Wissen des Projekts, die das Wiki nicht gelesen hat, ausgewählt wie bei jedem Projekt (die angehefteten, die meistgenutzten und die neuesten, bis zum Limit; siehe [Wenn ein Projekt zu viele Dokumente hat](#when-a-project-has-too-many-documents)).

So läuft es ab:

1. Das Wichtigste kommt zuerst: die Projektdateien, die Notizen und die 10 Unterhaltungen mit dem meisten Signal (bei weniger als zehn Unterhaltungen kommen die neuesten Commits dazu).
2. Sobald diese gelesen sind, findet sich ein Agent im Wiki bereits zurecht.
3. Die übrigen Unterhaltungen, die restlichen Commits und die Dokumente folgen im Hintergrund.
4. Wenn alles gelesen ist, werden die Themenbereiche geordnet, die Hubs geschrieben und die Duplikate, die das parallele Lesen erzeugt hat, zusammengeführt (siehe [Themenbereiche und Hubs](#areas-and-hubs)).

**Wiki-Updates…** zeigt den Aufbau als eine Zeile („Aufbau aus dem Verlauf: 12 von 48 Quellen“, danach, was entstanden ist). Kann das Hilfsmodell den Großteil des Wichtigsten oder mehr als die Hälfte der Quellen nicht lesen, schlägt der Aufbau fehl und sagt das. Nach einem Neustart der App geht er dort weiter, wo er aufgehört hat. Fortschritt, **Stoppen** und **Fortfahren** sind im [nächsten Abschnitt](#update-rebuild-or-restore-the-wiki) beschrieben. Agenten wird gesagt, dass es Wiki-Memory erst gibt, wenn das Wiki des Projekts einen Artikel hat.

Bei einer neuen Sitzung in einem Projekt, dessen Wiki noch neu ist, wird zuerst gefragt, ob es aufgebaut werden soll, damit der Agent das Projekt von Anfang an kennt: Eine Karte unter deiner Nachricht bietet **Memory erstellen, dann starten** an, das baut das Wichtigste auf und sendet deine Nachricht, sobald das gelesen ist, während der Rest im Hintergrund weiter aufgebaut wird. Siehe [Das Memory eines Projekts aufbauen, bevor der Agent startet](/guide/sessions#build-a-projects-memory-before-the-agent-starts).

## Das Wiki aktualisieren, neu aufbauen oder wiederherstellen

Das Wiki hält sich über Stunden und Tage selbst aktuell. Wenn du es jetzt willst oder es neu geschrieben haben möchtest, hat das Menü **⋯** im Tab **Memory** des Projekts dafür drei Einträge: **Wiki jetzt aktualisieren**, **Wiki neu aufbauen…** und **Früheres Wiki wiederherstellen…**.

![Das Menü ⋯ im Memory-Tab eines Projekts: Wiki jetzt aktualisieren, Wiki neu aufbauen, Wiki-Updates, Einen Agenten bitten und der Rest](images/wiki-memory-menu.webp)

- Solange das Wiki neu ist, ersetzt **Wiki aus dem Verlauf aufbauen…** den Neuaufbau.
- **Früheres Wiki wiederherstellen…** erscheint, sobald es ein früheres Wiki gibt.
- Sie sind da, solange Wiki-Memory eingeschaltet ist.

So laufen sie ab:

- Pro Wiki läuft jeweils nur eines.
- Ein Aufbau oder Neuaufbau liest mehrere Quellen gleichzeitig: drei bei **Automatisch**, vier mit einem Modell über eine API, eine mit einem Modell auf diesem Computer oder in deinem Netzwerk. Jeder Artikel wird gegen das geschrieben, was er enthält, wenn er an der Reihe ist, sodass zwei Quellen zum selben Thema einander nie überschreiben.
- Das langsame Tempo der täglichen und ruhigen Durchgänge, des Commit-Durchgangs und der Dokumentenwarteschlange gilt für das, was von selbst läuft: Ein Aufbau oder Neuaufbau, den du startest, läuft so schnell, wie seine Helfer es schaffen, und jene Durchgänge lassen das Projekt in Ruhe, solange er läuft.

### Zusehen, stoppen, fortfahren

Während ein Aufbau, Neuaufbau oder Update läuft, zeigt eine Zeile unter den Chips des Tabs **Memory**, was gerade geschieht:

- ein Titel und ein Balken;
- die Schritte: ein Haken für das Erledigte, ein Punkt mit „4 von 10“ für den, der gerade gelesen wird, ein Kreis für die späteren (ein Aufbau listet das Wichtigste und den Rest in einer Zeile, „Später, im Hintergrund: …“);
- was gerade gelesen wird und wie lange es etwa noch dauert.

Die Schaltflächen:

- **Stoppen** fragt „Stoppen? Was geschrieben ist, bleibt; du kannst später fortfahren.“ Nach dem Stopp zeigt das Panel „Gestoppt bei 23 von 48“, und **Fortfahren** macht von dort aus weiter (bei einem Aufbau oder Neuaufbau; ein gestoppter Neuaufbau behält sein Archiv, **Früheres Wiki wiederherstellen…** funktioniert also weiterhin).
- Ein fehlgeschlagener Auftrag sagt, warum, und **Erneut versuchen** macht weiter und liest noch einmal, was das Hilfsmodell nicht lesen konnte. Ein abgeschlossener sagt, was er erstellt hat.
- **Details** öffnet die Schritte und schließt sie wieder.
- Die Zeile bleibt mit ihrer Schaltfläche **Schließen**, bis du sie schließt. Auf einem Smartphone sind die Schaltflächen in voller Breite.

### Was jedes davon macht

- **Wiki jetzt aktualisieren** erledigt sofort, was sonst warten würde. Es kostet, was das später kosten würde: ein paar Aufrufe des Hilfsmodells, mehr, wenn viel wartete. Es:
  - liest die Dokumente des Projekts, die auf ihre Reihe warten, seine noch nicht gelesenen Unterhaltungen (mit denselben Limits und denselben ausgelassenen Sitzungen wie der tägliche Durchgang) und seine neuen Commits;
  - bringt die Artikel auf den neuesten Stand, die vom Code als veraltet markiert wurden (bis zu zehn), dazu jeden Hub, dessen Artikel sich geändert haben, und die eingereihten Zusammenführungen (bis zu fünf);
  - prüft die Themenbereiche erneut (siehe [Themenbereiche und Hubs](#areas-and-hubs)).
- **Wiki neu aufbauen…** schreibt das ganze Wiki neu. Ein Dialog sagt, was gelesen wird und was es kostet, bevor etwas passiert. Drücke auf **Neu aufbauen**, um zu starten. Ein neues Wiki wird aufgebaut, nicht neu aufgebaut. **Wiki-Updates…** zeigt es als eine Zeile **Neu aufbauen** mit ihrem Fortschritt.
  - **Der Dialog** sagt:
    - wie viele Quellen es sind und welche davon die Dateien des Projekts, seine Commits, seine Dokumente und Unterhaltungen, die das Wiki nie gelesen hat, und seine Notizen sind;
    - wie lange es etwa dauert;
    - wie viele Aufrufe des Hilfsmodells es etwa sind (zwei pro Quelle, dann die Themenbereiche und einer pro Hub) und wie viel Text;
    - den Preis, wenn dein Hilfsmodell in der App einen hat (bei **Automatisch** wird die Nutzung deines Claude-Kontos verwendet).
  - **Bevor es startet**, wird das aktuelle Wiki archiviert (seine Artikel, Index, Log und Themenbereiche). Die letzten drei Archive werden behalten, und immer das Wiki, wie es vor seinem ersten Neuaufbau war. Die Quellen, Pläne und Memory-Notizen werden nie angetastet.
  - **Was gelesen wird**, ein paar auf einmal, in dieser Reihenfolge: die Projektdateien, frisch erstellt; die Quellen, die es in `raw/` behält, die ältesten zuerst; die Dokumente und Unterhaltungen, die das Wiki nie gelesen hat; und die Memory-Notizen des Projekts, frisch erstellt. Dann werden die Themenbereiche geordnet und die Hubs geschrieben.
    - Die Quellen in `raw/` sind der Text seiner Dokumente, seiner Unterhaltungen und der aus dem Memory verschobenen Notizen.
    - Die Commit-Nachrichten sind die Ausnahme: Es liest sie frisch aus dem Repository, alle, wie es ein Aufbau tut.
  - **Damit nichts verloren geht**: Ein Artikel, den keine Quelle stützt (einer, den ein Agent aus dem Nichts geschrieben und behalten hat), wird ebenfalls gelesen, ebenso jeder Artikel des früheren Wikis, den kein neuer Artikel abdeckt. Das Hilfsmodell behält von jeder Quelle nur das Wichtige und lässt womöglich ein Thema weg.
    - Jedes davon fügt etwa zwei Aufrufe des Hilfsmodells hinzu, weshalb der Dialog auch sagt, wie lange es höchstens dauern kann.
  - **Links funktionieren weiter**: Jeder alte Artikel, der wegfällt, wird zu einer Weiterleitung auf den neuen Artikel, der enthält, was er sagte (sonst auf den Index), sodass Notizen und Links, die ihn nennen, weiterhin irgendwohin führen.
- **Früheres Wiki wiederherstellen…** (vorhanden, sobald es ein Archiv gibt) listet die archivierten Wikis mit Datum und Zahl der Artikel auf. **Wiederherstellen** spielt eines zurück; das Wiki, wie es jetzt ist, wird zuerst archiviert, sodass du auf demselben Weg dorthin zurückkehren kannst. Es wird abgelehnt, solange das Wiki neu aufgebaut oder aktualisiert wird.

Agenten können dasselbe tun, wenn du sie darum bittest („Baue das Wiki dieses Projekts aus seinen Quellen neu auf“): Sie nutzen dieselben Schritte, und die App fragt dich vorher auf einer Karte.

## Der Memory-Tab eines Projekts

Öffne die Details eines Projekts (klicke in der Seitenleiste der Sitzungen auf den Namen des Projekts) und öffne den Tab **Memory**. Er ersetzt die Tabs „Wissen“ und „LLM Wiki“ früherer Versionen, und seine Zahl addiert die Notizen, Artikel, Dokumente und Erkenntnisse. Er ist eine einzige Liste von allem, woran sich das Projekt erinnert, mit einem Bereich daneben, der alles öffnet, was du anklickst.

![Der Memory-Tab eines Projekts auf „Alle“: das Suchfeld mit „Hinzufügen“ und ⋯, die Chips mit ihren Zahlen, die Liste der Notizen und Wiki-Artikel und der Bereich daneben](images/wiki-memory-tab.webp)

### Der obere Bereich

Ein Suchfeld, „Notizen, Wiki, Dokumente und Erkenntnisse durchsuchen“ (auf dem Smartphone **Memory durchsuchen**), durchsucht auf einmal die Notizen und Erkenntnisse des Projekts, die Artikel und Quellen seines Wikis und seine eigenen Dokumente: nach Wörtern und, wenn die [Bedeutungssuche](/guide/memory#search-by-meaning) aktiviert ist, auch nach Bedeutung. Es durchsucht nie das Memory eines anderen Projekts und nie das Gemeinsame Wissen. Daneben:

- **Hinzufügen** enthält **Eine Notiz…**, **Dateien…** und **Ein Ordner, der aktuell gehalten wird…** (der Ordner wird dort gelesen, wo er liegt, und das Projekt bleibt auf dem neuesten Stand; siehe [Ordner auf diesem Computer hinzufügen](/guide/projects#add-a-folder-on-this-computer)).
- **⋯** enthält die Aufgaben des Wikis und alles andere, was der Tab kann:
  - **Wiki jetzt aktualisieren**, **Wiki aus dem Verlauf aufbauen…** (für ein neues Wiki; sonst **Wiki neu aufbauen…**), **Früheres Wiki wiederherstellen…** und **Wiki-Updates…**.
  - **Einen Agenten bitten:** mit **Wiki prüfen**, **Quelle hinzufügen** und **Plan übernehmen**: Jeder Eintrag startet im Projekt eine Sitzung mit dieser Bitte.
  - **Dokumente erneut lesen**, **Ordner des Wikis öffnen**, **Memory-Einstellungen** (der Tab **Einstellungen** des Projekts) und **Gelöschte Notizen** (die Notizen, die du oder die App entfernt haben, unter Einstellungen → Memory).
  - Die Einträge des Wikis sind vorhanden, solange das Wiki-Memory aktiviert ist. Siehe [Das Wiki aktualisieren, neu aufbauen oder wiederherstellen](#update-rebuild-or-restore-the-wiki).

Du kannst auch Dateien oder einen Ordner an eine beliebige Stelle des Tabs ziehen: Sie werden den Dokumenten des Projekts hinzugefügt.

### Die Chips

**Alle**, **Notizen**, **Wiki**, **Dokumente** und **Erkenntnisse** zeigen, wie viele Einträge sie jeweils enthalten, und mit **Neueste zuerst** oder **A bis Z** legst du die Reihenfolge fest. Wähle einen Chip, um die Liste einzugrenzen:

- **Notizen** hat kleinere Chips für diejenigen, die welche enthalten: **Du hast es gesagt** (was du einem Agenten gesagt oder selbst geschrieben hast), **Noch nicht überprüft** (die Schlussfolgerung eines Agenten, die noch niemand bestätigt hat), **Themen** (Notizen, die andere zusammenfassen) und **Endet bald**.
  - Sobald das Projekt archivierte Notizen hat, listet ein letzter Chip, **Archiviert**, sie auf (Ereignisnotizen nach 14 Tagen; siehe [Archivierte Notizen](/guide/memory#archived-notes)).
  - Das Suchfeld filtert diese Liste nach Wörtern, und mit **Wiederherstellen** bei einer Notiz holst du sie zurück. Archivierte Notizen gehören nicht zu **Alle**.
- **Wiki** hat seine Themenbereiche, dann **Quellen** und **Pläne**. Ein Themenbereich listet zuerst seine Übersicht (seinen Hub: was er abdeckt und seine wichtigsten Fakten), dann seine Artikel (siehe [Themenbereiche und Hubs](#areas-and-hubs)). Ein Wiki ohne Themenbereiche zeigt seine Artikel in einer einzigen Liste.
- **Dokumente** zeigt die Ordner, die das Projekt liest, jeweils mit einem ×, das das Lesen beendet (nach einer Rückfrage; der Ordner selbst bleibt unberührt), und **Ordner hinzufügen**.
  - In einer Gruppe nennt „Auch durchsucht:“ die Projekte, deren Dokumente die Gruppe ebenfalls durchsucht.
  - Wenn das Projekt mehr Dokumente hat, als sein Wiki liest, steht das dort: „Sein Wiki liest 100 seiner 340 Dokumente: die angehefteten, die am meisten genutzten und die neuesten. Agenten durchsuchen alle.“ (siehe [Wenn ein Projekt zu viele Dokumente hat](#when-a-project-has-too-many-documents)).
- **Erkenntnisse**, was das Projekt ausprobiert hat und was dabei herauskam, hat kleinere Chips nach Urteil: **Bestätigt**, **Widerlegt**, **Unklar** und **Öffnen** (siehe [Erkenntnisse](/guide/memory#findings-what-was-tried-and-what-came-of-it)).

Auf dem Smartphone scrollt der ganze Tab, damit die Liste den Bildschirm für sich hat, und jede Chip-Reihe ist eine Zeile, die seitlich scrollt: Ein Rand, hinter dem weitere Chips folgen, blendet aus. Wenn du von dem, was du geöffnet hast, zurückgehst, steht die Liste dort, wo du sie verlassen hast.

### Die Liste

Alles steht in einer Liste, die neuesten zuerst. Das Profil des Projekts steht zuerst, angeheftet („Projektprofil · Jeder Agent hier liest es zuerst“). Jede Art von Zeile sagt ihre eigenen Dinge:

- **Eine Anmerkung** zeigt ihren kurzen Titel und eine Zeile wie „Notiz · du hast es gesagt · einmal verwendet · endet 26. Nov. · vor 3 Std.“.
- **Ein Thema** sagt „Thema · fasst 7 Notizen zusammen“.
- **Ein Wiki-Artikel** sagt „Wiki · sein Themenbereich · wann er geändert wurde“.
- **Ein Dokument** sagt „Dokument · 12 Passagen · 2,1 MB · gestern gelesen“ (in Rot: „konnte nicht gelesen werden“).
- **Eine Erkenntnis** zeigt ihre Aussage, ihr Urteil, ihr Alter und, wenn sich der darunterliegende Code geändert hat, „Code seitdem geändert“.

### Der Bereich daneben

Klicke auf eine Zeile, und sie öffnet sich rechts (auf dem Smartphone nimmt sie den Platz der Liste ein, mit **‹ Memory** zum Zurückgehen):

- Eine **Notiz** hat **Bearbeiten**, ihre Fakten (Geschrieben, Typ, Themenbereich, Woher es bekannt ist, Von Agenten benötigt, An Agenten gegeben, Enddatum mit **Ändern** und ihr Verlauf) und **Löschen**. Ein Thema listet außerdem die Notizen auf, die es zusammenfasst; jede öffnet sich dort. Siehe [Memory](/guide/memory).
- Ein **Wiki-Artikel** wird vollständig gelesen, mit seinem Themenbereich und dem Zeitpunkt seiner letzten Änderung. Seine Links zu anderen Artikeln öffnen sich an Ort und Stelle, ebenso seine Quellen, die darunter aufgelistet sind. Ein Artikel, der mit einem anderen zusammengeführt wurde, öffnet diesen. Das Wiki ist hier schreibgeschützt: Agenten schreiben es.
- Eine **Erkenntnis** zeigt ihre Aussage, was gelernt wurde, ihre Belege als Links, wer sie festgehalten hat, wann und was sie ersetzt, mit **Ändern** und **Vergessen** (siehe [Erkenntnisse](/guide/memory#findings-what-was-tried-and-what-came-of-it)).
- Ein **Dokument** nennt, woher es stammt, sein Format und seine Größe, seine Passagen und wann es gelesen wurde. **Öffnen** öffnet die Datei. **Entfernen** (nur bei Dateien, die du hinzugefügt hast) fragt zuerst nach und löscht dann die Kopie, die Hydor aufbewahrt hat.
  - Solange das Wiki-Memory aktiviert ist, heftet der Schalter **Ins Wiki-Memory einlesen** das Dokument an: Das Wiki liest es immer, auch über das Limit des Projekts hinaus (siehe [Wenn ein Projekt zu viele Dokumente hat](#when-a-project-has-too-many-documents)).

![Ein Wiki-Artikel im Bereich geöffnet: sein Text mit Links zu anderen Artikeln und seinen darunter aufgelisteten Quellen](images/wiki-memory-article.webp)

Wenn nichts geöffnet ist, sagt der Bereich, was Agenten bekommen: „Agenten in <Projekt> starten mit dessen Profil und dessen Notizen und lesen seine 12 Wiki-Artikel und 40 Dokumente, wenn eine Aufgabe sie braucht“, mit je einer Zeile zu Notizen, Wiki und Dokumenten.

### Zeilen unter den Chips

Wenn es etwas zu sagen gibt, erscheint eine Zeile mit:

- einer Wiki-Aufgabe (ein Aufbau, ein Neuaufbau oder ein Update) mit ihrem Fortschritt, der verbleibenden Zeit, **Stoppen**, **Fortfahren** oder **Erneut versuchen** und **Details**;
- dem Angebot, das Wiki aus dem Verlauf aufzubauen, mit **Aus dem Verlauf aufbauen …**;
- „Das Wiki konnte zuletzt aus 2 Quellen nichts lernen: …“ mit **Ansehen**, das **Wiki-Updates…** öffnet (eine Quelle, die ein späterer Versuch gut gelesen hat, zählt nicht mehr);
- einem Hinweis, während sich die Bedeutungssuche selbst einrichtet.

### Wiki-Updates

**Wiki-Updates…** listet auf, was neue und geänderte Dokumente, die Unterhaltungen des Projekts, seine Commits und sein Code zuletzt bewirkt haben, die neuesten zuerst, bis zu 20. Jede Zeile nennt, woher sie stammt:

- das Dokument;
- **Sitzung:** und der Titel der Sitzung (klicke darauf, um die Sitzung zu öffnen);
- **Commits:** und der gelesene Bereich;
- **Code-Änderungen** für Artikel, die aktualisiert wurden, nachdem sich die Dateien des Projekts geändert hatten (siehe [Artikel, die an den Code gebunden sind](#articles-tied-to-the-code));
- **Übersicht:** und der Name eines Ordners, für eine Übersicht über Dokumente, die das Wiki nicht liest;
- **Themenbereiche:** und was sich bei der Neuordnung der Themenbereiche geändert hat („Crawling in Fetching und Index aufgeteilt; 6 Artikel verschoben“), mit den verschobenen Artikeln;
- **Zusammengeführt:** und welcher Artikel in welchen überging;
- **Neu aufbauen:** und wie weit ein Neuaufbau gekommen ist, dann was er erzeugt hat.

Dann nennt jede Zeile, wie lange es her ist, die Artikel, die sie hinzugefügt oder geändert hat, wie viele Notizen sie hinzugefügt hat, oder „Nichts hinzuzufügen“, oder warum sie nichts getan hat oder was schiefgelaufen ist. Klicke auf einen Artikel, um ihn zu lesen.

### Wenn nichts da ist

- Ein Projekt, das sich noch an nichts erinnert, sagt „Noch nichts gespeichert“, mit **Notiz hinzufügen** und **Dateien hinzufügen**.
- Der Chip **Wiki** eines Projekts mit deaktiviertem Wiki-Memory sagt „Wiki-Memory ist für dieses Projekt deaktiviert.“ mit **Aktivieren**. Ist es aktiviert und noch nichts gespeichert, steht dort: „Noch nichts hier. Agenten ergänzen das Wiki bei der Arbeit, und neue Dokumente aktualisieren es.“
- Der Chip **Dokumente** ohne Dokumente ist eine Ablagefläche, mit **Ordner hinzufügen, der aktuell gehalten wird**.
- Der Chip **Erkenntnisse** ohne Einträge erklärt, was Erkenntnisse sind und dass Agenten sie bei der Arbeit festhalten.

### Links und der Tab „Übersicht“

Ein Link auf `/projects/<id>/memory?part=notes`, `?part=wiki`, `?part=documents` oder `?part=findings` öffnet den Tab mit dem entsprechend gewählten Chip; ohne `part` mit **Alle**.

Ob die Sitzungen des Projekts auch das Gemeinsame Wissen durchsuchen, ist ein Schalter im Tab **Einstellungen** des Projekts, **Auch das geteilte Wissen durchsuchen**, direkt vor **Für andere Projekte durchsuchbar** (siehe [Einem Projekt eigene Dokumente geben](/guide/projects#give-a-project-documents-of-its-own)). Der eigene Suchindex des Wikis, eine Wissensdatenbank namens „Project wiki“, wird nicht unter den Dokumenten aufgeführt.

Die Karte **Memory** im Tab „Übersicht“ fasst alles zusammen („12 Notizen · 8 Artikel · 5 Dokumente“).

## Was Agenten damit tun können

In einem Projekt bekommt ein Agent einige Tools für das Wiki des Projekts, und keine für ein anderes:

- Er kann sehen, wo das Wiki liegt und ob etwas darin ist, und einen Artikel oder eine Quelle lesen. Ihm wird ungefragt gesagt, welche Artikel für deine Frage relevant sind (siehe [Wie es neben Notizen und Dokumenten steht](#how-it-sits-beside-notes-and-documents)).
- Er kann einen Text oder ein Dokument als Quelle behalten (eine Dokumentdatei bis 20 MiB, unverändert behalten, mit ihrem Text daneben; der Text kann unvollständig sein) und Artikel, `index.md` und `log.md` schreiben.
  - Um eine Datei zu ändern, muss er sie zuerst gelesen haben, damit zwei Schreibende einander nicht überschreiben.
  - Eine Quelle kann er nicht mehr schreiben, sobald sie behalten ist.
- Er kann die Artikel prüfen: ob die Quellen, die sie auflisten, und die Links zwischen ihnen existieren.
- Er kann „das gemeinsame Wiki“ nennen, um stattdessen in diesem zu arbeiten, wenn es aktiviert ist.
- Er findet, was in einem Wiki steht, mit seiner gewöhnlichen Dokumentsuche, sodass eine Antwort den Artikel zitieren kann, und mit der Wiki-Suche, die flexibler ist (siehe unten).
- Er kann nur einen Abschnitt eines Artikels (anhand seiner Überschrift) oder einen Zeilenbereich lesen statt der ganzen Datei, mit nummerierten Zeilen. Eine Seite, die in eine andere eingefaltet wurde (eine Weiterleitung), wird bis zu ihrem neuen Ziel verfolgt.
- Er kann das Wiki eines anderen Projekts lesen, nur lesend, anhand des Namens dieses Projekts: seine Artikel, Quellen und wo es liegt.
  - Ein Projekt, das für sich bleibt (sein Schalter **Für andere Projekte durchsuchbar** ist aus) oder bei dem Wiki-Memory aus ist, lehnt das ab.
  - Das Schreiben bleibt den eigenen Agenten jedes Projekts vorbehalten: Kein Tool schreibt in das Wiki eines anderen Projekts, und die Plan-Tools funktionieren nur in dem Projekt, in dem sie sind.
  - Die Suche über deine Projekte hinweg (siehe [Suche über ein Projekt hinaus](/guide/memory#search-beyond-one-project)) nennt diese Artikel, jeweils mit dem Projekt, in dem sie liegen.

### Das Wiki durchsuchen

Ein Agent hat eine eigens für das Wiki gemachte Suche, `wiki_search`, und jedes Ergebnis sagt genau, wo es liegt: der Artikel, der Abschnitt mit seinen Zeilen und wie man es mit dem Wiki-Tool öffnet. Er kann auf vier Arten suchen:

| Art | Was sie findet |
| --- | --- |
| **Wörter und Bedeutung** | Beides zusammen: die Standardeinstellung, so wie die Dokumentsuche funktioniert. |
| **Worte** | Nur Wörter. |
| **Exakter Text** | Den Text, wie er geschrieben ist (Groß- und Kleinschreibung bleibt unberücksichtigt, außer er verlangt es anders), mit den Zeilen um jeden Treffer, wie bei `grep`. |
| **Muster** | Ein regulärer Ausdruck, jeweils eine Zeile. Ein ungültiges Muster wird mit der Begründung abgelehnt. |

Er kann außerdem eingrenzen, was er durchsucht:

- Er kann nach Bereichen, ganzen Artikeln oder einzelnen Abschnitten suchen.
- Er kann sich auf einen Bereich beschränken (anhand seines Namens, seiner ID oder eines alten Namens, Unterbereiche eingeschlossen) oder auf einen Ordner oder ein Namensmuster wie `wiki/crawl-*`.
- Er kann in den Artikeln suchen (Standard), in den in `raw/` behaltenen Quellen oder in den Plänen und Belegen in `output/`.
- Mit **Projekt** durchsucht er das Wiki eines anderen Projekts oder aller, jedoch nur derjenigen, die für andere Projekte offen sind, wie es die Suche über deine Projekte erlaubt.

Eine Antwort enthält höchstens 10.000 Zeichen und höchstens 50 Ergebnisse. Sie schaut nie in versteckte Ordner, in zurückgezogene Artikel oder auf eine Seite, die nur auf eine andere verweist. Sie dient nur zum Lesen, braucht also kein OK von dir, und wie die anderen Wiki-Tools ist sie in einer vertraulichen Sitzung oder in einem Chat mit ausgeschaltetem Wiki-Memory nicht vorhanden.

### Pläne

Bitte einen Agenten, einen Plan zu übernehmen (einen, den du ihm gibst, oder ein Dokument, das schon im Wiki liegt), und er zeigt dir den genauen Text, wohin er kommt (`output/projects/<name>/plan.md` im Wiki des Projekts), sein Ausführungsregister (was umgesetzt, bereitgestellt und abgenommen ist, jeweils als eigener Zustand, mit Beleg oder dem, was es blockiert) und die bereits vorhandenen Pläne, und wartet auf dein OK.

```mermaid
flowchart TD
  A[Du bittest einen Agenten, einen Plan zu übernehmen] --> B[Er zeigt den Text, wohin er kommt, das Register und die vorhandenen Pläne]
  B --> C{Sagst du OK?}
  C -- Nein --> D[Nichts wird geschrieben]
  C -- Ja --> E[plan.md wird in output/projects geschrieben]
  E --> F[Die Arbeit wird erledigt, nichts startet von selbst]
  F --> G[Was erledigt, bereitgestellt oder abgenommen wurde, wird in output/evidence festgehalten]
  E --> H[Eine Änderung zeigt den alten Text, den neuen Text und den Grund]
  H --> I{Sagst du OK?}
  I -- Ja --> J[Der alte Text wird als Snapshot behalten, der neue Text wird geschrieben]
  I -- Nein --> K[Der Plan bleibt, wie er ist]
```

- **Einen Plan ändern.** Um einen Plan zu ändern, zeigt der Agent den alten und den neuen Text und den Grund und wartet erneut. Der alte Text wird zuerst als gewöhnliche Snapshot-Datei mit ihrer Prüfsumme behalten (das funktioniert auch auf Netzlaufwerken), sodass jede frühere Fassung erhalten bleibt, und die Identität des Plans und die Nummern seiner Arbeitspunkte bleiben bestehen.
- **Genehmigen ist nicht Starten.** Einen Plan oder eine Änderung daran zu genehmigen, startet nie seine Umsetzung.
- **Wer wo schreiben darf.** Kein anderes Tool kann in `output/projects/` schreiben, egal wie eine Datei heißt: Pläne ändern sich nur auf diesem Weg. Was erledigt, bereitgestellt oder abgenommen wurde, wird in `output/evidence/<plan>/` mit dem gewöhnlichen Wiki-Schreiben festgehalten, und nichts dort ist je ein Plan.
- **Wo du ihn siehst.** Ein Plan wird schreibgeschützt im Tab Memory angezeigt, unter **Pläne** beim Chip **Wiki**.

### Was er nicht kann

- In das Wiki eines anderen Projekts schreiben.
- Versteckte Dateien und Ordner, Git- und Archivordner, zurückgezogene oder archivierte Artikel oder einen Link, der aus dem Wiki hinausführt, lesen oder schreiben.
- Text mit Passwörtern oder Keys darin behalten.
- Wiki-Memory in einer vertraulichen Sitzung überhaupt verwenden.

Bitte den Agenten, das Wiki zu prüfen, und er meldet eine einfache Problemliste; dafür ändert er die Dateien nicht.

## Checkpoints

Wenn Wiki-Memory und Memory beide aktiviert sind, kann der Custom-Agent von Hydor einen Checkpoint einer Sitzung speichern, wenn er seinen eigenen Kontext verdichtet, um danach daran anzuknüpfen. Es gibt einen Checkpoint pro Sitzung, der jedes Mal überschrieben wird, im Ordner des gemeinsamen Wikis. Er enthält eine geschwärzte Zusammenfassung oder nur das Ereignis: nie ein vollständiges Transkript.

So entsteht ein Checkpoint:

- **Claude Code und Codex.** Hydor versucht einen Checkpoint, wenn du die Verdichtung in Hydor startest und, wenn sein nativer Hook registriert ist, vor der automatischen Verdichtung. Vorhandene oder versteckte Hooks, Plugins, Richtlinien oder eine nicht verfügbare Hook-Erkennung können die Registrierung verhindern.
- **Die Zusammenfassung.** Kurz vor einer automatischen Verdichtung gehen die letzten Nachrichten der Sitzung an das Hilfsmodell, das die Zusammenfassung schreibt, was bis zu etwa 14 Sekunden dauern kann. Die Verdichtung wartet darauf und läuft ohne Checkpoint weiter, wenn es länger dauert. Ein Checkpoint kann nur Metadaten enthalten, wenn keine Zusammenfassung verfügbar ist.
- **Codex-Hooks.** Hydor vertraut nur seinem eigenen Hook (ein exakter Befehl, den es selbst erstellt hat und der nur an diese Sitzung übergeben wird). Einem Hook von dir wird auf diese Weise nie vertraut, und Hydor sucht ihn einmal pro Codex-Version statt bei jedem Start.
- **Fehlschläge.** Sieh dir die Details der Sitzung an, um ihr letztes Ergebnis zu sehen. Ein fehlgeschlagener Checkpoint stoppt die Verdichtung nicht.
- **Memory ausschalten.** Memory für eine Sitzung oder ganz auszuschalten verhindert Checkpoints und ihre Verwendung; bestehende bleiben erhalten.

Hydor nutzt den Checkpoint, um eine Sitzung fortzusetzen:

- Wenn du eine Claude-Code- oder Codex-Sitzung fortsetzt, nachdem ihr Kontext verdichtet wurde, enthält die erste Nachricht, die sie bekommt, den Checkpoint: wo er zu lesen ist und seine Zusammenfassung, einmalig bis zu 3.000 Zeichen.
- Custom bekommt nach der Verdichtung seiner eigenen Unterhaltung den Checkpoint, wobei Memory für deine neueste Nachricht erneut gelesen wird. Sein Anteil richtet sich nach seinem Modell: höchstens 8 % des Kontexts des Modells und nie mehr als 16.000 Zeichen, mit dem Hinweis, wo der Rest zu lesen ist (siehe [Womit ein Agent startet](/guide/memory#what-an-agent-starts-with)).

## Den Wiki-Ordner verschieben

Wenn der aktuelle **Wiki-Ordner** Dateien enthält, öffnet das Ändern eine Prüfung. Du kannst sie dort lassen, wo sie sind, oder verschieben.

- Wenn der neue Ordner ebenfalls Dateien enthält, kannst du die beiden Ordner zusammenführen oder das Ziel ersetzen, und bei Dateien, die in beiden vorkommen, die der Quelle, die des Ziels oder die nach Änderungszeit ältere behalten.
- Hydor behält von jedem ursprünglichen Ordner eine vollständige Kopie als verstecktes Backup daneben und zeigt, wo sie liegt. Der alte Ordner wird behalten, nicht gelöscht.
- Pausiere in der Zwischenzeit andere Programme, die in einen der beiden Ordner schreiben, und aktualisiere jedes andere Tool, das auf den alten Pfad eingestellt ist.
- Wenn du den Ordner des gemeinsamen Wikis verschiebst, werden die darin liegenden Projekt-Wikis mitverschoben. Den Ordner innerhalb eines Projekts zu ändern, verschiebt keine Dateien eines Projekts.

## Einen Agenten fragen

- „Ist Wiki-Memory für dieses Projekt aktiviert? Schalte es nur für das Projekt Steuern 2026 aus.“
- „Schalte Wiki-Memory für jedes Projekt außer meiner Abschlussarbeit ein.“
- „Lege das Wiki jedes Projekts in einem eigenen Ordner namens `.wiki` ab und nimm es aus Git heraus.“
- „Übernimm diesen Plan in das Wiki des Projekts.“
- „Verschiebe den Wiki-Ordner nach ~/Notizen/wiki.“
- „Hör auf, meine neuen Dokumente in Memory einzulesen.“
- „Warum liest das Wiki dieses Projekts meine Dokumente nicht? Wie viele hat es?“
- „Lass das Wiki im Projekt Papers bis zu 300 Dokumente lesen und bei den anderen bei den 100 bleiben.“
- „Warum ist das Wiki dieses Projekts noch leer?“
- „Was haben meine letzten Dokumente zum Wiki dieses Projekts beigetragen?“
- „Aus welchen Unterhaltungen hat das Wiki dieses Projekts diese Woche gelernt?“
- „Füge dieses Paper zum Wiki des Projekts hinzu und schreibe dann in einem Artikel, was darin über Retrieval steht.“
- „Prüfe das Wiki dieses Projekts auf kaputte Links und fehlende Quellen.“
- „Durchsuche das Wiki nach dem exakten Text `NATIVE_INDEX_DEDUP` und zeig mir die Zeilen darum herum.“
- „Welche Abschnitte des Wikis behandeln den Crawl-Memory-Guard? Lies den ersten.“
- „Finde jeden Artikel im Bereich Evaluation, der Leakage erwähnt.“
- „Suche in den Quellen, wo wir das 260-GiB-Budget zum ersten Mal erwähnt haben.“
- „Durchsuche die Wikis aller meiner Projekte danach, wie Deploys gemacht werden.“
- „Hefte das Methods-Paper an, damit das Wiki es immer liest.“
- „Durchsuche die Notizen, das Wiki und die Dokumente dieses Projekts danach, was wir zum Caching entschieden haben.“
- „Warum liest das Wiki 100 von meinen 240 Dokumenten? Welche liest es?“
- „Welche Artikel im Wiki dieses Projekts sind als veraltet markiert, und warum?“
- „Was hat das Wiki diese Woche aus den Commits dieses Projekts gelernt?“
- „Zeig mir, was sich im Architektur-Artikel bei der Überarbeitung geändert hat und was er ersetzt hat.“
- „Organisiere das Wiki dieses Projekts jetzt neu.“
- „Welche Bereiche hat das Wiki dieses Projekts, und was liegt noch unter Sonstiges?“
- „Lies mir den Hub des Bereichs Crawling vor.“
- „Welche Artikel wurden diese Woche im Wiki dieses Projekts zusammengeführt, und wohin sind sie gegangen?“
- „Aktualisiere das Wiki dieses Projekts jetzt.“
- „Was würde es kosten, das Wiki dieses Projekts aus seinen Quellen neu aufzubauen?“
- „Baue das Wiki aus seinen Quellen neu auf und sag mir dann, was sich geändert hat.“
- „Baue das Wiki dieses Projekts aus seiner Historie auf.“
- „Stoppe den laufenden Wiki-Job und setze ihn morgen fort.“
- „Stelle das Wiki so wieder her, wie es vor dem Neuaufbau war.“
