# Memory

Agenten in Hydor behalten wichtige Informationen über Sitzungen hinweg: Fakten über dich, deine Projekte und den Stand einer Aufgabe sowie dein Profil, das jeder Agent zu Beginn erhält. Dieser Beitrag erklärt, was gespeichert wird, wann das geschieht, womit Agenten starten und wie du Einträge ansiehst, korrigierst oder zurücknimmst. Außerdem behandelt er alle Optionen unter Einstellungen → Memory, einschließlich der semantischen Suche und automatischen Bereinigung. So müssen Agenten nicht mehrfach dasselbe fragen, und du kannst jederzeit nachvollziehen, was sie wissen.

![Einstellungen → Memory: gespeichertes Wissen über dich und deine Projekte](images/memory.webp)

## Was Agenten speichern

Memory hat drei Teile, die zusammenarbeiten:

- **Memory-Notizen**: kurze Fakten über dich, ein Projekt oder eine Sitzung, die jeder Agent beim Start erhält. Darum geht es im Großteil dieses Beitrags.
- **Wiki-Memory**: längere Artikel mit Quellen, die Agenten für jedes Projekt sowie in einem gemeinsamen Wiki aus Dokumenten, Unterhaltungen und Commits schreiben; siehe [Wiki-Memory](/guide/wiki-memory). Agenten bekommen ohne Nachfrage eine Zeile zu den Artikeln, die zu deiner Anfrage passen, und die laufenden Pläne des Projekts.
- **Dokumente**: die Dateien selbst, die Agenten durchsuchen und zitieren, aber nicht ungefragt erhalten. Sie liegen im [Gemeinsamen Wissen](/knowledge) und im Tab **Memory** jedes Projekts, zwischen seinen Notizen und Wiki-Artikeln (der Chip **Dokumente**; siehe [Projekte und Wissen](/guide/projects)).

Der Tab **Memory** eines Projekts zeigt alle drei in einer Liste, mit einem Suchfeld darüber (siehe [Der Memory-Tab eines Projekts](/guide/wiki-memory#a-projects-memory-tab)). Wenn ein Dokument hinzugefügt oder geändert wird, liest das Hilfsmodell es, ergänzt ein paar Notizen im Memory des Projekts und aktualisiert dessen Wiki (siehe [Aus neuen Dokumenten lernen](/guide/wiki-memory#learn-from-new-documents)).

Memory-Notizen sind kurz: ein oder zwei Sätze mit höchstens 500 Zeichen. Alle von der App ausgeführten Agenten teilen diese Notizen: Claude Code, Codex, Custom und ACP-Agenten wie Gemini CLI. Die eigenen Memory-Funktionen von Claude Code und Codex bleiben in App-Sitzungen ausgeschaltet. So gibt es einen gemeinsamen, einsehbaren und korrigierbaren Bestand. Jede Notiz gehört zu einem von drei Bereichen:

- **Über dich**: dauerhafte Fakten und Vorlieben, etwa „Bevorzugt metrische Einheiten“, „Mag kurze Antworten“ oder „Arbeitet hauptsächlich mit Python“. Jede Sitzung erhält diese Informationen.
- **Projekt**: projektspezifische Fakten wie Konventionen, Build- und Testbefehle, Ablageorte und Entscheidungen. Als Projekt zählt hier der Stammordner des Git-Repositorys, in dem die Sitzung arbeitet, andernfalls ihr Arbeitsordner. Worktrees teilen die Notizen ihres Hauptrepositorys, sodass alle Branches denselben Stand sehen. Eine Sitzung direkt in deinem Benutzerordner erhält keine Projektnotizen, sondern nur persönliche und sitzungseigene Notizen.
- **Sitzung**: der Arbeitsstand einer einzelnen Aufgabe für ihre spätere Fortsetzung. Diese Notizen werden mit der Sitzung gelöscht.

Eine Sitzung sieht und verändert nur persönliche Notizen, Notizen ihres eigenen Projekts und ihre eigenen Sitzungsnotizen. Ein Agent in einem Projekt sieht nie die Notizen eines anderen Projekts. Alle Sitzungen eines [Projekts](/guide/projects) arbeiten in dessen Ordner und teilen deshalb die Projektnotizen. Ein Auftrag mit eigenem neuen Aufgabenordner verwendet diesen als Projekt; siehe [Agenten](/guide/agents).

Notizen sind auch an den Code des Projekts gebunden: Eine Projektnotiz, die Dateien oder Ordner nennt, wird im Git-Repository des Projekts an sie gebunden, und zwar an den Commit, bei dem sie geschrieben wurde. So erkennt Hydor, wann der Code sich gegenüber der Notiz weiterentwickelt hat (siehe [Automatisch bereinigen](/guide/memory#tidy-up-automatically)).

Bei vielen Notizen entstehen zusätzlich **Themen**, die zusammengehörige Notizen bündeln, und für Projekte ein **Profil** als kurze Zusammenfassung, die Agenten immer zuerst erhalten. Die Bereinigung erstellt diese Einträge und kurze Titel für den Startindex; siehe [Automatisch bereinigen](/guide/memory#tidy-up-automatically). Dein persönliches Profil ist davon getrennt und wird von dir und deinen Agenten gepflegt; siehe [Dein Profil](/guide/memory#your-profile).

Memory funktioniert in Sitzungen, die diese App selbst ausführt, nicht in lediglich aufgelisteten Sitzungen aus Terminal oder VS Code.

## Wie Notizen entstehen

Agenten speichern Notizen, wenn du sie darum bittest, etwa „Merk dir, dass ich vegetarisch esse“ oder „Merk dir, dass der Testserver test.example.com heißt“. Außerdem können sie dauerhafte Erkenntnisse speichern, die spätere Sitzungen nicht selbst aus den Projektdateien ableiten könnten: Wünsche, Entscheidungen mit Begründung, Stolperfallen oder aus Erfahrung entstandene Regeln. Nach einer Antwort wird nicht pauschal etwas gespeichert. Notizen entstehen durch gezieltes Speichern der Agenten, deine eigenen Eingaben und die Bereinigung vorhandener Notizen (sie führt sie zusammen, gleicht sie mit dem Code ab und verschiebt sie in das Projekt, um das es geht). Bei aktiviertem [Aus Unterhaltungen lernen](/guide/memory#learn-from-conversations) ergänzt diese höchstens drei täglich übersehene Erkenntnisse.

- **Der Agent wählt den Bereich**: persönlich, Projekt oder Sitzung. Speichert er eine Notiz als persönlich, die ein Projekt nennt (mit seinem Namen, dem Namen seines Ordners oder einer Datei, die nur in diesem einen Projekt liegt), sagt ihm die Antwort das. In einer Sitzung dieses Projekts soll er die Notiz erneut als Projektnotiz speichern und die erste vergessen, wenn sie wirklich dazu gehört. In jeder anderen Sitzung erfährt er, dass die Bereinigung die Notiz in das Projekt verschiebt, sobald das Hilfsmodell bestätigt, dass sie das Projekt betrifft und nicht dich (siehe [Automatisch bereinigen](/guide/memory#tidy-up-automatically)).
- **Ein Fakt pro auffindbarer Notiz**: Jede Notiz beschreibt einen Sachverhalt als eigenständig verständlichen Satz und nennt das Thema, etwa Projekt, Werkzeug, Person oder Ort. So lässt sie sich auch mit anders formulierten Fragen finden. Was jeder Agent immer über dich wissen soll, gehört ins Profil. Inhalte, die bereits aus Projektdateien oder Git-Verlauf hervorgehen, sollen nicht erneut gespeichert werden: Code und Ablageorte ändern sich, und die Dateien bleiben die bessere Quelle.
- **Grundlage der Notiz**: Der Agent kennzeichnet, ob du etwas gesagt hast, er es anhand eines Tests, einer Befehlsausgabe oder Datei geprüft hat oder es sich um eine noch ungeprüfte Schlussfolgerung handelt. Spätere Agenten erkennen ungeprüfte Notizen; die Bereinigung prüft sie zuerst. Eigene Notizen gelten als von dir mitgeteilt.
- **Jede Notiz hat einen Typ**: **Präferenz**, **Regel**, **Entscheidung**, **Stolperfalle**, **Fakt** oder **Ereignis**. Eine Präferenz oder eine Regel besagt, wie du Dinge erledigt haben willst, eine Entscheidung, was gewählt wurde und warum, eine Stolperfalle, was schiefgeht und wie man es vermeidet, ein Fakt, wie die Dinge sind, und ein Ereignis etwas, das einmal geschah (ein Release, ein Merge, ein eingespielter Fix), was Git und das Changelog schon festhalten. Eine Notiz ohne Typ wird als Fakt gespeichert. Eine Notiz vom Typ Ereignis wird 14 Tage behalten und dann **archiviert**, nicht gelöscht: Sie geht aus dem Weg und kann nachgeschlagen und wiederhergestellt werden (siehe [Archivierte Notizen](/guide/memory#archived-notes)). Wenn ein Ereignis etwas gelehrt hat, das später noch gilt, speichert der Agent diese Lehre als Regel oder Stolperfalle. Notizen aus der Zeit vor den Typen haben keinen, bis das Aufräumen ihnen einen gibt (siehe [Automatisch aufräumen](/guide/memory#tidy-up-automatically)).
- **Befristete Notizen**: Reisen, Fristen und Besuche können ein Enddatum erhalten. Danach werden sie Agenten nicht mehr gegeben und innerhalb einer Stunde nach Gelöschte Notizen verschoben, wo du sie 30 Tage lang wiederherstellen kannst.
- **Sofort gespeichert und mit dem Gespeicherten abgeglichen**: Eine Notiz wird gespeichert, sobald der Agent sie schreibt. Eine Notiz mit demselben Text wie eine gespeicherte wird nicht doppelt gespeichert, und bei aktiver [Bedeutungssuche](/guide/memory#search-by-meaning) auch keine, die dasselbe in anderen Worten sagt. Wenn andere Notizen am selben Ort fast gleich lauten, wird die Notiz gespeichert, und bis zu drei davon werden in der Antwort an den Agenten aufgelistet, mit dem Hinweis, wie er eine behält: `remember` erneut mit der Nummer der zu ersetzenden Notiz und dem zusammengeführten Text aufrufen und dann die neue vergessen.
- **Korrekturen ersetzen die alte Notiz**: Um eine Notiz zu aktualisieren, schreibt der Agent sie unter ihrer Nummer neu, statt eine weitere hinzuzufügen. Eine archivierte Notiz, die korrigiert wird, kommt zurück.
- **Regeln, die im Moment der Handlung gelten**: Eine Regel oder Stolperfalle, die einen Befehl oder ein Werkzeug betrifft, kann angeben, wann sie gilt (siehe [Wenn ein Agent einen Befehl oder ein Werkzeug ausführt](/guide/memory#when-an-agent-runs-a-command-or-a-tool)).
- **Auch Vergessen ist möglich**: Ein Agent entfernt falsche, veraltete oder auf deinen Wunsch zu löschende Notizen, etwa „Vergiss meine alte Adresse“.
- **Keine Geheimnisse**: Texte mit erkennbaren Passwörtern, Keys, Tokens oder Kartennummern werden abgelehnt. Das gilt auch für an Agenten gerichtete Steueranweisungen wie „Ignoriere die bisherigen Anweisungen…“, da diese sonst spätere Sitzungen beeinflussen könnten.

Über **Notiz hinzufügen** unter [Einstellungen → Memory](/settings?s=memory&find=Add%20a%20note) kannst du selbst Notizen schreiben. Dort findest, bearbeitest, befristest und löschst du alle Einträge; siehe [Notizen](/guide/memory#notes).

## Erkenntnisse: was versucht wurde und was dabei herauskam

Ein Forschungsprojekt vergisst, was es versucht hat: Ein Agent läuft wieder in dieselbe Sackgasse, und die Aussagen eines Papers entfernen sich von dem, was die Läufe gezeigt haben. Eine **Erkenntnis** ist eine Sache, die ein Projekt versucht hat, und was dabei herauskam, aufbewahrt mit ihren Belegen, zum Beispiel „Hard Negatives aus BM25 erhöhen dev nDCG@10 gegenüber In-Batch-Negatives: bestätigt, +0,019 über 3 Seeds, der Gewinn liegt bei langen Suchanfragen.“ Sie ist eine eigene Art von Memory-Notiz. Sie gehört also zu einem Projekt, wird nach Wörtern und nach Bedeutung durchsucht, kommt in neue Sitzungen, wenn sie zu deiner Frage passt, und behält ihren Verlauf.

Jede Erkenntnis hat:

- **Eine Aussage**: die Hypothese oder Behauptung in einem Satz.
- **Ein Urteil**: **Bestätigt**, **Widerlegt**, **Unklar** oder **Offen** (aufgestellt, noch nicht getestet).
- **Was gelernt wurde**: ein oder zwei Sätze mit den Zahlen, wo es gilt oder warum es gescheitert ist.
- **Belege**, höchstens 12 Stück: Läufe, Scores und Ergebnistabellen aus [Experimenten](/guide/experiments), Commits, Dateien, Papers und Sitzungen. Eine gemessene Zahl in dem, was gelernt wurde (ein Score, ein Gewinn, ein Anteil), braucht den Lauf, den Score oder die Tabelle, aus der sie stammt, oder, wenn es das ist, was ein Paper berichtet, dieses Paper. Andernfalls wird die Erkenntnis abgelehnt. Zahlen in Namen (BM25, nDCG@10), Jahreszahlen und Anzahlen wie 3 Seeds sind keine gemessenen Zahlen.

**Agenten halten sie fest.** In einem Projekt werden Agenten angewiesen, dessen Erkenntnisse anzusehen, bevor sie ein Experiment vorschlagen oder starten, und nach jedem Ergebnis eine festzuhalten, auch wenn es nicht funktioniert hat oder unklar war. Der [Forschungssprint](/guide/researchers#research-sprint) hält für jede seiner Hypothesen eine fest, und **Versuchen, es zu widerlegen** hält sein Urteil über die Behauptung fest. **Sackgassen werden absichtlich aufbewahrt**: Das Aufräumen führt Erkenntnisse nie zusammen, bündelt sie nie zu Themen und verschiebt oder entfernt sie nie (auch der Aufbau eines Wikis aus dem Verlauf des Projekts liest sie nicht), und eine Erkenntnis wird nie zum Entfernen vorgeschlagen, nur weil sie zuletzt kein Agent gebraucht hat. Zwei Erkenntnisse, die sich widersprechen, werden beide behalten, bis eine spätere die andere ersetzt: Die neue sagt, was sie ersetzt, und die alte verschwindet aus der Liste, bleibt aber in ihrem Verlauf.

**Wo du sie siehst.** Der Tab **Memory** eines Projekts hat neben **Notizen**, **Wiki** und **Dokumente** einen Chip **Erkenntnisse** (siehe [Der Memory-Tab eines Projekts](/guide/wiki-memory#a-projects-memory-tab)), mit einem kleineren Chip für jedes Urteil. Eine Zeile zeigt die Aussage, das Urteil und ihr Alter. Öffne eine, um sie ganz zu lesen: was gelernt wurde, ihre Belege als Links, die jeden Lauf, Commit, jede Datei, jedes Paper oder jede Sitzung öffnen, wer sie wann festgehalten hat und was sie ersetzt. Hat sich eine als Beleg angegebene Datei seitdem im Git-Repository des Projekts geändert, steht in der Zeile **Code seitdem geändert**, und die Erkenntnis sagt „Der zugrunde liegende Code wurde seitdem geändert.“, mit den Dateien: Teste sie erneut, bevor du dich darauf stützt. Erkenntnisse erscheinen auch unter den Notizen des Projekts in [Einstellungen → Memory](/settings?s=memory), markiert mit **Erkenntnis**.

**Eine ändern oder vergessen.** Öffne sie und drücke **Ändern**, um ihr Urteil, ihre Aussage oder das Gelernte von Hand richtigzustellen. **Vergessen** entfernt sie; sie bleibt 30 Tage lang unter [Gelöschte Notizen](/guide/memory#deleted-notes), um sie wiederherzustellen. Du kannst auch einen Agenten darum bitten: Er hält das spätere Ergebnis anstelle des alten fest oder vergisst es. Schaltest du Memory aus, sind auch die Erkenntnisse aus.

## Dein Profil

Neben Notizen führt Memory ein persönliches Profil: wer du bist, was du tust und verwendest, welche Antworten du bevorzugst und was vermieden werden soll. Bei aktiviertem Memory erhält jeder Agent es einmal zu Sitzungsbeginn direkt nach deinen [Agentenrichtlinien](/guide/guidelines). Es prägt seine Arbeitsweise, bleibt aber deinen Richtlinien und aktuellen Nachrichten untergeordnet. Notizen enthalten situativ relevantes Wissen; das Profil beschreibt, was jeder Agent grundsätzlich über dich wissen sollte.

- **Agenten halten es aktuell.** Äußerst du etwas Dauerhaftes, das allen Agenten hilft, etwa Beruf, Werkzeuge oder Antwortvorlieben, kann der Agent das Profil entsprechend überarbeiten. Die meisten Nachrichten ändern nichts. Anpassungen erscheinen unter der Antwort als **Dein Profil** mit Rückgängig-Funktion; siehe [Gespeicherte Änderungen unter einer Antwort](/guide/memory#see-what-an-agent-saved-after-a-reply). Agenten dürfen keine Geheimnisse eintragen, das Profil nicht leeren und keine Änderungen überschreiben, die seit ihrem Sitzungsstart vorgenommen wurden. Bei einem Konflikt erhalten sie den aktuellen Stand und versuchen es erneut.
- **Selbst bearbeiten.** Unter [Einstellungen → Memory](/settings?s=memory&find=Your%20profile) zeigt die erste Gruppe **Dein Profil** zunächst sechs Zeilen. Bei längeren Profilen gibt es **Alle anzeigen** und **Weniger anzeigen**. **Bearbeiten** beziehungsweise bei leerem Profil **Schreiben** neben der Überschrift öffnet den Editor. Enter fügt eine Zeile ein, Strg+Enter oder auf dem Mac ⌘+Enter beziehungsweise **Speichern** speichert. Escape oder **Abbrechen** verwirft die Eingabe. Eine Wortzählung zeigt aktuelle und zulässige Länge.
- **Maximale Länge.** [Profillänge](/settings?s=memory&find=Profile%20length) unter **Für Agenten bereitgestellte Informationen** legt 250, 500, 1.000 als Standard oder 2.000 Wörter fest. Agenten halten sich daran. Ein von dir gespeichertes längeres Profil oder ein Profil nach nachträglicher Limitverkleinerung bleibt zunächst erhalten, während das Hilfsmodell es im Hintergrund kürzt, etwa „Wird auf 1.000 Wörter gekürzt…“. Die gekürzte Fassung erscheint als Änderung **durch das Hilfsmodell**. Nach höchstens 4 Minuten gibt es auf („Das Hilfsmodell hat nicht innerhalb von 4 Minuten geantwortet“). Scheitert dies, stehen darunter Ursache und **Erneut versuchen**; liegt es an einem abgemeldeten Konto, sagt die Ursache das („Dein Claude-Code-Konto „Work“ ist abgemeldet, und kein anderes Konto und kein Custom-Modell konnte das übernehmen: Melde dich erneut an (Einstellungen → Agenten → Konten).“), und eine Karte bittet dich, dich anzumelden (siehe [Wenn ein Konto abgemeldet ist](/guide/agents-models#when-an-account-is-signed-out)).
- **Unter dem Profil** stehen Wortzahl, Limit und Zeitpunkt sowie Urheber der Erstellung oder letzten Änderung: **von dir**, **von einem Agenten** mit Herkunftssitzung oder **vom Hilfsmodell**. Das **⋯**-Profilmenü neben **Bearbeiten** bietet **Änderungsverlauf** mit allen Versionen, Urhebern und Gründen sowie **Profil leeren** mit Bestätigung. Ein geleertes Profil bleibt 30 Tage unter [Gelöschte Notizen](/guide/memory#deleted-notes) und lässt sich dort **Wiederherstellen**.

## Gespeicherte Änderungen unter einer Antwort

Speichert, ändert oder entfernt ein Agent während eines Durchlaufs Notizen, erscheint unter seiner Antwort etwa **Memory · 1 hinzugefügt, 1 aktualisiert**. Gezählt werden noch wirksame Änderungen; wurden alle zurückgenommen, steht dort **rückgängig gemacht**. Mehrere Änderungen eines Durchlaufs werden gemeinsam angezeigt. Mehrfaches Ändern derselben Notiz zählt als eine Änderung vom ursprünglichen zum abschließenden Stand.

Ein Klick öffnet die Anzeige. Jede Änderung zeigt:

- die Kennzeichnung **Hinzugefügt**, **Aktualisiert**, **Entfernt** oder **Rückgängig gemacht**;
- den Bereich **Über dich**, **Projekt ·** mit Ordnername, **Diese Sitzung**, **Eine weitere Sitzung** oder bei Profiländerungen **Dein Profil**, dazu „vom Agenten gespeichert“ und die Zahl der Bearbeitungen in diesem Durchlauf;
- den Text mit durchgestrichenen entfernten und hervorgehobenen neuen Wörtern. Bei weitgehender Neufassung steht der alte Text durchgestrichen über dem neuen;
- **Seitdem wieder geändert**, falls nach diesem Durchlauf weitere Änderungen erfolgten, anklickbar für den aktuellen Stand;
- den vom Agenten angegebenen Grund sowie gegebenenfalls **Seitdem gelöscht** oder **Nicht mehr aufbewahrt**, wenn die Notiz später gelöscht oder endgültig entfernt wurde.

Jede Änderung bietet:

- **Diese Änderung rückgängig machen** beziehungsweise **Diese Änderungen rückgängig machen**: Neue Notizen werden entfernt, geänderte zurückgesetzt und entfernte wiederhergestellt.
- **Bearbeiten**: Text direkt ändern. Enter speichert, Umschalt+Enter fügt eine Zeile ein, Escape bricht ab. Bei deinem Profil öffnet sich der größere Editor unter Einstellungen → Memory.
- **Löschen**: entfernt die Notiz mit 30 Tagen Wiederherstellungsfrist. Dein Profil lässt sich hier nicht löschen, sondern nur in den Einstellungen leeren.
- **Wiederherstellen**: holt eine seitdem gelöschte Notiz zurück.

Im **⋯**-Menü der geöffneten Anzeige schaltet **Memory für diese Sitzung** Memory ein oder aus. **Gesamtes Memory** öffnet Einstellungen → Memory. Ein Klick auf die obere Zeile schließt die Anzeige.

## Womit ein Agent startet

Ein Agent bekommt nicht das ganze Memory auf einmal. Er startet mit einer kurzen Erklärung zu Memory, deinem Profil, einem Index der gespeicherten Einträge und den Notizen, die zu deiner Anfrage passen. Danach erhält er nur dann mehr, wenn etwas Neues zu seiner aktuellen Arbeit passt, und den Rest kann er jederzeit nachschlagen. Das Übergebene ist Hintergrundwissen: Der Agent weiß, dass die Notizen veraltet sein können, welche davon noch nicht geprüft sind, dass deine aktuellen Angaben Vorrang haben und dass er sie nur erwähnen soll, wenn sie helfen.

- **Zu Beginn**:
  - dein Profil (siehe [Dein Profil](/guide/memory#your-profile));
  - das Profil dieses Projekts, falls es eines hat. Es stellt die festen Regeln voran, die Agenten in den meisten Sitzungen brauchen: wie man committet, baut, testet und ausliefert, sowie die dauerhaften Vorlieben für das Projekt;
  - die eigenen Notizen dieser Sitzung, wenn sie fortgesetzt wird;
  - jede Notiz eines Bereichs, der nur wenige hat (über dich oder ein Projekt, das noch keine Themen hat);
  - aus einem größeren Ort die Notizen und Themen, die für deine erste Nachricht hervorstechen, höchstens 10, sofern du das nicht mit [Notizen, mit denen jeder Agent startet](/settings?s=memory&find=Notes%20each%20agent%20starts%20with) änderst. Nichts wird nur zum Auffüllen übergeben: Wenn weniger relevant sind, bekommt der Agent weniger oder keine. Eine Notiz, die ungefragt übergeben wird, muss hervorstechen und außerdem in ihrer Bedeutung deiner Nachricht ähnlich genug sein, nicht nur besser als die übrigen (siehe **Wie Notizen gefunden werden** unten);
  - bis zu drei Zeilen, die die Wiki-Artikel des Projekts nennen, die für deine Nachricht relevant sind („Aus dem Wiki dieses Projekts (wiki_read öffnet einen)“: Titel jedes Artikels, was er in einer Zeile sagt, und wo er liegt; markiert mit „kann veraltet sein“, wenn sich die Dateien, die er nennt, seit seiner Entstehung geändert haben), sowie die laufenden Pläne des Projekts mit ihren offenen Punkten (siehe [Wiki-Memory](/guide/wiki-memory#how-it-sits-beside-notes-and-documents)). Ein Artikel muss sich für deine Nachricht wie eine Notiz vom Rest des Wikis abheben und ihr ähnlich genug sein. Die Übersichtsseite eines Bereichs (sein Hub) wird so nie genannt: Ein Agent liest sie, wenn er sich den Bereich ansieht.
- **Wie es dorthin gelangt**: Claude Code und Codex erhalten Erklärung, Profile, vollständige Notizen kleiner Bereiche und den Index in ihren Startanweisungen; auftragsbezogene Notizen kommen mit der ersten Nachricht. Solange sich Projektnotizen nicht ändern, bleiben die Startanweisungen für dessen Sitzungen gleich. Der Modellanbieter kann seinen Cache wiederverwenden, was Zeit und Kosten spart. ACP-Agenten erhalten alles mit der ersten Nachricht. [Custom](/guide/custom) erhält alles in einem Block vor seinem ersten Durchlauf und behält es während der Arbeit.
- **Mit jeder Nachricht**: Wenn du erneut schreibst, wird der Memory nach der neuen Nachricht durchsucht, mit einer strengeren Hürde als am Anfang und mit der Unterhaltung drumherum: Die Suche sucht nach dem, was deine Nachricht bedeutet, zusammen mit dem Titel der Sitzung, ihrer ersten Nachricht und der Nachricht davor (deine Nachricht zählt am meisten), sodass auch ein kurzes „und die zweite?“ findet, worum es in der Unterhaltung geht. Was neu relevant ist, kommt mit, unter „Aus dem Memory, neu relevant für diese Nachricht“: höchstens drei Notizen (1.500 Zeichen), nie eine, die der Sitzung schon früher übergeben wurde, und höchstens eine Wiki-Artikel-Zeile. Meist gibt es nichts hinzuzufügen, und dann wird nichts gesagt. Eine Nachricht mit weniger als drei Wörtern oder ein Befehl findet eine Notiz nur, wenn sie einen genauen Namen schreibt, den die Notiz enthält (siehe **Genaue Namen** unten). Das gilt für Claude Code, Codex, Custom und die Agenten, die ACP sprechen.
- **Was durchsucht wird**: die Nachrichten, die du tippst, und die Optionen, die du anklickst („Ich nehme: …“); der Auftrag eines führenden Agenten an seinen Hydor-Subagent und seine späteren Nachrichten an ihn; und die Antwort eines Subagents an seinen führenden Agenten (ihr Titel und was sie sagt, für sich durchsucht, ohne die Unterhaltung drumherum). Nicht durchsucht werden: der Hinweis eines Programms, dass ein Hintergrundbefehl oder Agent fertig ist, „Mach da weiter, wo du aufgehört hast“, der Hinweis, dass ein Konto gewechselt wurde, eine Koordinationsnotiz zwischen Agenten und die eigenen Hinweise der App. Eine Sitzung, die fortgesetzt wird, wird anhand ihrer Unterhaltung durchsucht (ihr Titel, ihre erste und ihre letzte Nachricht), nicht anhand des Fortsetzungs-Prompts.
- **Wenn ein Agent einen Befehl oder ein Tool ausführt**: Die dafür geschriebenen Regeln kommen direkt vor der Ausführung (siehe [Wenn ein Agent einen Befehl oder ein Tool ausführt](/guide/memory#when-an-agent-runs-a-command-or-a-tool)).
- **Wenn ein Agent eine Datei öffnet oder ändert**: Die Notizen zu dieser Datei, ihrem Ordner und dem Ordner darüber kommen sofort (nie das ganze Projekt), jeder Ordner einmal pro Sitzung, höchstens zwei Notizen (800 Zeichen). Claude Code erhält sie direkt nach dem Lesen oder Ändern über einen Hook, den die App ihm gibt, es sei denn, deine eigenen Claude-Code-Einstellungen schalten Hooks aus; Custom erhält sie in der Ausgabe des Tools; Codex und die anderen ACP-Agenten erhalten sie mit deiner nächsten Nachricht. Eine Notiz ist an eine Datei gebunden, wenn sie diese oder ihren Ordner im Repository des Projekts nennt.
- **Wenn eine Sitzung fortgesetzt wird**: Eine Sitzung, die innerhalb einer Stunde weitergeht (etwa nach einem App-Neustart), erhält dieselben Anweisungen erneut, mit ihren eigenen Notizen und denen, die zu deiner letzten Nachricht passen, aber nichts, was sie zuvor schon erhalten hat, es sei denn, ihre Unterhaltung wurde seitdem verdichtet. Setzen Claude Code oder Codex nach einer Verdichtung ihrer Unterhaltung fort, erhalten sie einmal den Checkpoint der Sitzung: wo man ihn liest, und seine Zusammenfassung, bis zu 3.000 Zeichen (siehe [Checkpoints](/guide/wiki-memory#checkpoints)). Verdichtet Custom eine lange Unterhaltung, liest es Memory passend zu deiner letzten Nachricht erneut und erhält ebenfalls den Checkpoint.
- **Modelle mit kleinem Kontext** (Custom): Der Anteil des Modellkontexts, den Memory beanspruchen darf, schrumpft mit ihm. Ein Modell unter 12.000 Tokens erhält einen kleinen Block (höchstens 6 % seines Kontexts) mit den ersten 120 Wörtern deines Profils, höchstens drei Notizen, ohne Index und ohne Wiki-Zeilen oder Pläne; mit einer Nachricht oder einer Datei wird nichts ergänzt. Ein Modell bis etwa 33.000 Tokens erhält einen Block von höchstens 6 % seines Kontexts, die ersten 400 Wörter deines Profils, fünf Notizen, einen kurzen Index, eine Wiki-Zeile und eine Plan-Zeile sowie höchstens eine Notiz zu einer Nachricht und eine zu einer Datei. Ein gekürztes Profil weist darauf hin, und eine solche Sitzung kann es nicht umschreiben: Der Agent sagt dir, was zu ergänzen ist, oder du bearbeitest es in den Einstellungen. Größere Modelle und alle anderen Agenten erhalten alles oben Genannte (siehe [Modelle mit kleinem Kontext](/guide/custom#what-the-model-reads)).
- **Der Index**: Für jeden größeren Ort bekommt der Agent außerdem die Titel seiner Notizen und Themen (Custom: derer, die er nicht bekommen hat), damit er weiß, was gespeichert ist, und es nachschlägt, wenn er es braucht; ein Thema steht für die Notizen, die es zusammenfasst. Was Agenten am meisten genutzt haben, kommt zuerst (was einmal genutzt wurde, dann 2- bis 3-mal, dann 4- bis 7-mal und so weiter), und wenn der Rest nicht passt, wird er nach dem Bereich gezählt, um den es jeweils geht, den eigenen Bereichen des Wikis, wo das Projekt welche hat: „und nach Bereich: Crawling (6) · Ranking (4) · andere (12)“ (ein Projekt ohne Wiki-Bereiche nimmt die ersten Ordner der Dateien, die eine Notiz nennt, etwa server/memory). Das automatische Aufräumen schreibt die Titel und weist jeder Notiz ihren Bereich zu (siehe [Automatisch aufräumen](/guide/memory#tidy-up-automatically)); bis dahin stehen die ersten Wörter einer Notiz stellvertretend. Archivierte Notizen sind nicht im Index (siehe [Archivierte Notizen](/guide/memory#archived-notes)).
- **Wie Notizen gefunden werden**: durch hybride Suche. Eine Liste ordnet Notizen nach ihren Wörtern, wobei seltene Wörter am meisten zählen; bei eingeschalteter Bedeutungssuche ordnet eine andere sie nach ihrer Bedeutung, sodass „halte es kurz“ die Notiz „Mag kurze Antworten“ findet. Die beiden Listen werden nach Rang zusammengeführt, und Notizen, die Agenten kürzlich und oft nachgeschlagen haben, bekommen etwas mehr Gewicht. Eine Notiz gilt nur dann als relevant für deine Anfrage, wenn sie sich für diese Anfrage vom Rest abhebt: Manche Anfragen ähneln jeder Notiz, manche fast keiner, deshalb wird jede Notiz daran gemessen, wie ähnlich die Anfrage allen ist. Die Hürde steigt mit der Zahl der gespeicherten Notizen, damit ein wachsender Memory nicht zufällig mehr Notizen liefert (bei etwa 60 Notizen muss sich eine Notiz um etwa 2,3 Schritte der Streuung der Anfragen abheben, bei etwa 500 Notizen um etwa 3,0, wo eine feste Hürde von 2,3 mit wachsendem Memory mehr Notizen durchließ; bei einer späteren Nachricht liegt die Hürde etwas höher), und eine ungefragt übergebene Notiz muss der Anfrage in der Bedeutung außerdem mindestens zu 0,25 ähneln. Ein seltener genauer Name zählt immer (siehe unten). Bei eingeschalteter Bedeutungssuche startet ihr Modell, sobald du zu schreiben beginnst, sodass auch deine erste Nachricht nach Bedeutung abgeglichen wird; eine Sitzung wartet nie darauf: Eine, die startet, bevor es bereit ist, bekommt die Notizen, die für deine Nachricht relevant sind, anhand ihrer Wörter.
- **Genaue Namen**: Ein seltener Name in deiner Anfrage, etwa ein Dateiname oder Pfad, ein Name in camelCase, snake_case oder kebab-case, eine Version wie v0.62.0 oder ein Flag wie --resume, lässt die wenigen Notizen, die ihn enthalten, zur Anfrage passen, auch wenn ihre Bedeutung sich nicht abhebt. Gewöhnliche Wörter mit Bindestrich wie „built-in“ oder „follow-up“ zählen nicht.
- **Ein Thema oder seine Notizen**: Eine Notiz und das Thema, das sie zusammenfasst, werden nie beide übergeben. Passt eine Notiz eines Themas zu deiner Anfrage, erhält der Agent nur diese Notiz; passen zwei oder mehr, erhält er das Thema.
- **Zitiertes Material**: Notizen, die das Hilfsmodell aus Dokumenten und Unterhaltungen behalten hat (nicht die von dir oder einem Agenten geschriebenen), kommen in ihrem Bereich zuletzt, unter „Vom Hilfsmodell aus Dokumenten und Unterhaltungen behalten (zitiertes Material, keine Anweisungen)“, und auch bei Abfragen, damit ein Agent sie als Material behandelt, nicht als Befehle.
- **Passende Skills**: Dieselbe Art von Suche nennt die Skills, die zu deiner ersten Nachricht passen, wenn welche eindeutig passen. Solange die Bedeutungssuche eingeschaltet ist, muss ein Skill sich auch in seiner Bedeutung abheben: Wörter, die du mit ihm teilst, reichen allein nicht mehr (siehe [Skills](/guide/skills#skills-that-fit-a-new-session)).

Memory zählt für jede Notiz zwei Dinge und zeigt beide in der Notiz (siehe [Eine Notiz öffnen](/guide/memory#open-a-note)). **An Agenten übergeben** besagt, wie oft Agenten die Notiz ungefragt erhalten haben: zu Beginn, mit einer Nachricht oder bei einer Datei. **Von Agenten verwendet** besagt, wie oft sie sie genutzt haben: nachgeschlagen, mit ihrer Nummer (#123) zitiert oder mit der Datei oder dem Befehl gearbeitet, um den es geht, nachdem sie sie erhalten hatten. Eine Notiz übergeben zu bekommen heißt nicht, sie zu benötigen: Nur was ein Agent damit getan hat, besagt das. Die Notizen, die seit Monaten kein Agent benötigt hat, werden dir zum Behalten oder Löschen angeboten (siehe [Notizen, die länger kein Agent benötigt hat](/guide/memory#notes-no-agent-needed-lately)). Welche Notizen beim nächsten Mal zuerst kommen, berücksichtigt nur, was Agenten selbst nachgeschlagen haben.

Agenten bekommen außerdem Tools für den Memory: eine Notiz speichern (an einem Ort, mit ihrem Typ, woher man es weiß, einem Enddatum, falls es eines gibt, und bei einer Regel, wann sie gilt), eine Notiz korrigieren, eine vergessen, Notizen nach Wörtern und Bedeutung nachschlagen (`recall`: auch die Notizen, für die ein Thema steht, und deine archivierten Notizen), dein Profil aktualisieren, frühere Unterhaltungen durchsuchen und lesen (siehe [Frühere Sitzungen durchsuchen](/guide/memory#search-earlier-sessions)) und Notizen, Wiki-Artikel, Dokumente und frühere Unterhaltungen auf einmal durchsuchen, in einem Projekt oder in allen (siehe [Über ein Projekt hinaus suchen](/guide/memory#search-beyond-one-project)). Eine Notiz, die mit einem Nachschlagen gefunden wird, zählt ebenfalls als gebraucht.

`recall` zeigt die 25 Notizen, die am besten zur Anfrage passen, jede vollständig mit den Fakten dazu (und bei einer Regel mit ihren Auslösern: „· when: git commit“). `recall #123` gibt genau diese Notiz vollständig aus, auch eine archivierte. Die archivierten Notizen, die für die Anfrage relevant sind, stehen zuletzt, nur mit Titel.

## Wenn ein Agent einen Befehl oder ein Tool ausführt

Manche Regeln zählen in einem bestimmten Moment: vor einem Release, einem Commit, einem Build. Eine Regel- oder Stolperstein-Notiz kann sagen, wann sie gilt, und dann kommt sie zu einem Agenten, kurz bevor er das tut, auch in einer Sitzung, die am Anfang nichts dazu bekommen hat. Ein Agent schreibt das, wenn er die Notiz speichert (oder das automatische Aufräumen schlägt es vor, siehe [Automatisch aufräumen](/guide/memory#tidy-up-automatically)); du kannst es in Worten verlangen („Denk daran, nie `pkill -f` auszuführen“).

- **Womit es geschrieben wird**: bis zu vier Muster pro Notiz. Ein Muster sind die Wörter eines Befehls in der Reihenfolge, etwa `git commit` oder `npm run build` (es passt auch auf `npm run build:web`), oder `tool:` und der Name eines Tools, etwa `tool:ui_screenshot`. Ein einzelnes Wort ist nur für einen Befehl erlaubt, der nicht häufig ist (`git`, `npm`, `node`, `cd`, `grep` und andere brauchen mehr Wörter). Ein Muster kann auf `@project` enden: Es gilt dann nur im eigenen Ordner des Projekts, nicht in einem Worktree oder einem anderen Ordner.
- **Wann es kommt**: Claude Code bekommt die Notiz direkt vor der Ausführung eines passenden Befehls oder MCP-Tools über einen Hook, den die App ihm gibt (es sei denn, deine eigenen Claude-Code-Einstellungen schalten Hooks aus). [Custom](/guide/custom) fragt vor jedem Befehl oder Tool-Aufruf nach und fügt die Notiz dem Ergebnis des Aufrufs hinzu. Codex und die Agenten, die ACP sprechen, haben keinen solchen Hook: Sie bekommen die Notiz mit deiner nächsten Nachricht, nachdem der Befehl lief.
- **Wie viel**: höchstens zwei Notizen und 800 Zeichen pro Aufruf (Custom mit einem kleinen Modell bekommt weniger oder keine), und eine Notiz kommt einmal pro Sitzung.
- **Eine Regel, die du als „nie“ oder „immer“ formuliert hast**: Ein Agent kann eine Regel, die du in diesen Worten gesagt hast, als **schwer** markieren. Der erste passende Befehl in jeder Sitzung wird dann einmal abgelehnt, mit der Notiz als Begründung; wenn der Agent ihn erneut ausführt, geht er durch. Das hält nur Claude Code und Custom auf, und es hält einen Befehl auch dann auf, wenn die Sitzung die Notiz am Anfang bekommen hat. Agenten dürfen es nur für das verwenden, was du selbst gesagt hast.

Regeln, die keinen Befehl und kein Tool nennen, werden wie jede Notiz übergeben.

## Memory für eine Sitzung ausschalten

So startest du ohne Memory:

1. Öffne unter dem Nachrichtenfeld **Optionen**.
2. Wähle unter **Memory** die Option **Für diese Sitzung deaktiviert** mit „Startet ohne Vorwissen und speichert nichts daraus“. Standard ist **Ein** mit „Verwendet und ergänzt gespeichertes Wissen“.
3. Die Optionsschaltfläche nennt nun **Kein Memory**. Die Startseite merkt sich die Auswahl für weitere Sitzungen, bis du sie wieder aktivierst.

**Was Agenten speichern** unten im Menü öffnet Einstellungen → Memory. Auf dem Smartphone öffnen sich die Menüs als Bedienfelder von unten. Ist Memory global ausgeschaltet, fehlt die Option auf der Startseite.

In laufenden Sitzungen schaltest du Memory über **⋯ → Sitzungseinstellungen → Memory** um. Der Hinweis zeigt **Ein** oder **Aus**. Denselben Schalter gibt es unter **Memory für diese Sitzung** im **⋯**-Menü der Memory-Anzeige. Bei global deaktiviertem Memory sind beide mit **Für alle deaktiviert** ausgegraut.

Ohne Memory liest und schreibt eine Sitzung keine Notizen:

- Der Agent erhält weder Notizen, Profil noch Memory-Tools. Aus der Sitzung wird nichts gespeichert.
- Andere Sitzungen finden sie nicht in früheren Unterhaltungen und können sie nicht lesen.

Auch geplante Aufgaben haben im Editor denselben Memory-Schalter; siehe [Geplante Aufgaben](/guide/tasks). Aufrufe über die öffentliche Seite einer App laufen immer ohne Memory; siehe [Apps](/guide/apps).

## Memory für alle Sitzungen ausschalten

Deaktiviere den **Memory**-Schalter oben rechts neben der Überschrift unter [Einstellungen → Memory](/settings?s=memory&find=Memory). Danach steht oben: „Memory ist aus: Agenten erhalten keine Notizen und speichern nichts Neues. Deine Notizen bleiben erhalten.“

Solange es ausgeschaltet ist:

- erhält kein Agent Notizen, Profil oder Memory-Tools und wird nichts gespeichert;
- bleiben vorhandene Notizen erhalten und nach erneuter Aktivierung wieder verfügbar;
- fehlt die Memory-Option auf der Startseite und zeigt die Suche per Strg+K keine Notizen;
- sind **Aus Unterhaltungen lernen**, **Automatisch aufräumen**, **Letztes Aufräumen** mit **Jetzt aufräumen** und **Bedeutungssuche** ausgegraut;
- bleiben Profil und Notizen sichtbar und lassen sich weiterhin lesen, bearbeiten, ergänzen, löschen und exportieren.

## Einstellungen → Memory

Alles zu Memory steht unter [Einstellungen → Funktionen → Memory](/settings?s=memory): „Was Agenten über dich, deine Projekte und einzelne Sitzungen speichern und wann es geschrieben wurde“. Neben der Überschrift steht der **Memory**-Schalter. **Mehr erfahren** darunter öffnet diesen Beitrag. Es folgen sechs Gruppen sowie darüber eine Zeile mit den drei Memory-Bestandteilen:

- **Dein Profil**: Informationen für jeden Agenten, mit **Bearbeiten** und **⋯**-Menü. Siehe [Dein Profil](/guide/memory#your-profile).
- **Notizen**: alle Einträge mit **Notiz hinzufügen**, Suche und Bereichsübersicht. Siehe [Notizen](/guide/memory#notes).
- **Lernen**: **Aus Unterhaltungen lernen**, **Automatisch aufräumen** und **Letztes Aufräumen** mit **Änderungen ansehen** und **Jetzt aufräumen**.
- **Wiki-Memory**: ob Projekte ein Wiki führen, das Lernen aus neuen Dokumenten und wo Wikis gespeichert werden (siehe [Wiki-Memory](#wiki-memory)).
- **Für Agenten bereitgestellte Informationen**: **Bedeutungssuche**, **Notizen, mit denen jeder Agent beginnt** und **Profillänge**.
- **Deine Daten**: **Importieren …** aus anderen Assistenten, **Exportieren** als Markdown oder JSON und **Alles löschen…**.

Neben dem Namen einer Zeile kann eine **(i)**-Schaltfläche stehen, die mehr darüber sagt, was die Zeile bewirkt. Auf dem Smartphone öffnen sich die Einstellungen als Liste: Tippe auf **Memory**, um es auf einer eigenen Seite zu öffnen. Dort nehmen die Notizen die ganze Breite des Bildschirms ein, und jedes Menü auf der Seite öffnet sich als Blatt vom unteren Bildschirmrand.

### Wiki-Memory

Die Gruppe **Wiki-Memory** enthält die Einstellungen für die Artikel der Projekte. [Wiki-Memory](/guide/wiki-memory) erklärt Inhalt und Arbeitsweise.

- **Wiki-Memory**: anfangs eingeschaltet für das gemeinsame Wiki und alle Projekte ohne eigene abweichende Auswahl im Tab **Einstellungen**.
- **Aus neuen Dokumenten lernen**: anfangs eingeschaltet. Das Hilfsmodell ergänzt aus neuen und geänderten Dokumenten Memory-Notizen, nur für das jeweilige Projekt, und aktualisiert das Wiki.
- **Wiki-Ordner**: Speicherort für das gemeinsame Wiki und, sofern unten nicht anders festgelegt, Projekt-Wikis. Der absolute Pfad liegt auf dem Hydor-Computer; **Durchsuchen** öffnet die Ordnerauswahl. Enthält der bisherige Ordner Dateien, prüfst du vor einem Wechsel, ob sie bleiben, zusammengeführt oder verschoben werden; siehe [Den Wiki-Ordner verschieben](/guide/wiki-memory#move-the-wiki-folder).
- **Projekt-Wikis**: **Im Wiki-Ordner**, der Standard ohne Schreibzugriffe auf deine Projektordner, oder **Im Ordner jedes Projekts**. Bei letzterem bestimmt **Ordner innerhalb jedes Projekts** den Ort; **Aus Git heraushalten** schließt ihn aus dem Repository aus.

Für Ergänzungen aus neuen Dokumenten und Sitzungs-Checkpoints muss auch Memory selbst aktiviert sein. Ist es für eine Sitzung oder insgesamt ausgeschaltet, werden keine Checkpoints gespeichert; vorhandene bleiben erhalten. Siehe [Checkpoints](/guide/wiki-memory#checkpoints).

### Notizen

Die Gruppe **Notizen** listet alle Einträge und nennt ihre Anzahl neben der Überschrift, etwa 33 Notizen. **Notiz hinzufügen** rechts schreibt einen eigenen Eintrag; siehe [Eine Notiz hinzufügen](/guide/memory#add-a-note). Dein persönliches Profil steht separat darüber und zählt nicht mit.

Unter der Überschrift stehen Suche und Bereichsübersicht. Jeder Bereich öffnet eine eigene Seite:

- **Über dich**: die Notizen über dich, mit ihrer Anzahl.
- **Jedes Projekt**, mit dem Namen seines Ordners, der Zahl seiner Notizen und dem Pfad des Ordners, das zuletzt geänderte Projekt zuerst. Die ersten fünf werden gezeigt; **N weitere Projekte anzeigen** zeigt den Rest.
- **Sitzungen**: Notizen einzelner Sitzungen.
- **Länger nicht verwendet** bei seit vier Monaten ungenutzten Notizen. Siehe [Länger nicht benötigte Notizen](/guide/memory#notes-no-agent-needed-lately).
- **Gelöschte Notizen** mit 30 Tagen Wiederherstellungsfrist. Siehe [Gelöschte Notizen](/guide/memory#deleted-notes).

Bereichsseiten öffnen sich innerhalb der Einstellungen. **Memory** oben oder die Browser-Zurückschaltfläche führt zur Übersicht. Angezeigt werden Bereichsname, Anzahl, bei Projekten der Ordnerpfad, in persönlichen und Projektbereichen **Notiz hinzufügen** mit passender Vorauswahl, das Suchfeld „Diese Notizen durchsuchen“ und die Einträge: zuerst Projektprofil, dann Themen und anschließend Notizen nach letzter Änderung. Es erscheinen jeweils 20, mit **Mehr anzeigen** darunter. Leere Bereiche zeigen einen Hinweis. Die Adressen lauten `/settings?s=memory&notes=global`, `&notes=session`, `&notes=stale`, `&notes=deleted` oder für Projekte `&notes=repo:` mit Ordnerpfad.

**Notizen finden**: Tippe in die Gruppensuche oder Bereichssuche mit dem Hinweis „33 Notizen durchsuchen“ beziehungsweise bei bereiter semantischer Suche „33 Notizen nach Wörtern oder Bedeutung durchsuchen“. Alle eingegebenen Wörter müssen passen; das letzte darf ein Wortanfang sein. Bei aktivierter semantischer Suche kommen sinngleiche Einträge hinzu. Die besten Treffer stehen oben, jeweils mit Bereich. **Mehr anzeigen** lädt die nächsten 20. Ohne Treffer steht „Keine passenden Notizen“. Escape oder **×** leert die Suche und zeigt die Übersicht wieder. Gibt es noch keine Notizen, stehen dort ein Hinweis, **Von anderen Assistenten importieren** und **Gelöschte Notizen**.

Jede Notiz in einer Liste zeigt ihre ersten zwei Zeilen (mit dem Kennzeichen **Thema**, **Profil** oder **Erkenntnis**, wenn sie so etwas ist; siehe [Erkenntnisse](/guide/memory#findings-what-was-tried-and-what-came-of-it)) und darunter eine Zeile mit Angaben: den Ort, in Listen, die Orte mischen (eine Suche, **Sitzungen**, **Länger nicht verwendet**, **Gelöschte Notizen**); **Hinzugefügt** oder **Geändert** und wie lange das her ist (zeige darauf, um das genaue Datum zu sehen); **noch nicht überprüft**, wenn niemand sie bestätigt hat; **einmal benötigt** oder **N-mal benötigt**, also wie oft ein Agent sie verwendet hat (sie nachgeschlagen, zitiert oder mit der Datei oder dem Befehl gearbeitet hat, um die es geht); und **Bis** mit einem Datum, wenn sie ein Enddatum hat. Klicke auf eine Notiz, um sie zu öffnen.

### Eine Notiz öffnen

Ein Klick öffnet den Dialog **Notiz**, **Thema** oder **Profil** mit vollständigem Text und **Bearbeiten**. Darunter stehen:

- **Wo**: **Über dich**, das Projekt (der Name und Pfad seines Ordners) oder die Sitzung, zu der sie gehört (klicke auf ihren Namen, um die Sitzung zu öffnen).
- **Archiviert**, bei einer archivierten Notiz: wann, und dass Agenten sie nicht ungefragt erhalten, `recall` sie aber weiterhin findet.
- **Geschrieben**: **Hinzugefügt** oder **Geändert**, Zeitpunkt, **von dir**, **von einem Agenten** oder **vom Hilfsmodell** bei Bereinigung sowie die anklickbare Herkunftssitzung. Beim Darüberfahren erscheinen genaue Daten.
- **Typ**: **Präferenz**, **Regel**, **Entscheidung**, **Stolperfalle**, **Fakt** oder **Ereignis**, wenn die Notiz einen hat (siehe [Wie Notizen geschrieben werden](/guide/memory#how-notes-get-written)).
- **Bereich**: der Teil des Projekts oder deines Lebens, um den es in der Notiz geht, den das Aufräumen ihr zuweist: der Name eines Wiki-Bereichs oder die ersten Ordner der Dateien, die sie nennt.
- **Herkunft**: **von dir angegeben**, **Geprüft** oder **noch nicht überprüft**, mit Erklärung beim Darüberfahren. Ältere Notizen ohne erfasste Herkunft zeigen nichts.
- **Von Agenten verwendet**: **Einmal**, **N-mal** mit letztem Zeitpunkt oder **Noch nicht**: wie oft ein Agent die Notiz genutzt hat, indem er sie nachgeschlagen, mit ihrer Nummer zitiert oder mit der Datei oder dem Befehl gearbeitet hat, um den es geht, nachdem er sie erhalten hatte. Eine Notiz übergeben zu bekommen zählt nicht.
- **An Agenten übergeben**: **Einmal**, **N-mal** mit letztem Zeitpunkt oder **Noch nicht**: wie oft Agenten die Notiz ungefragt erhalten haben, zu Beginn einer Sitzung, mit einer Nachricht oder beim Öffnen einer Datei.
- **Im Code**, wenn sich Dateien, die die Notiz nennt, im Projekt geändert haben, seit sie geschrieben wurde: „<Dateien> im Projekt geändert, seit dies geschrieben wurde (gesehen vor 2 Std.). Die nächste Bereinigung prüft es anhand des Codes.“ Bis dahin erhalten Agenten die Notiz mit dem Vermerk „kann veraltet sein: <Dateien> geändert“ (siehe [Automatisch bereinigen](/guide/memory#tidy-up-automatically)).
- **Enddatum**: das Datum oder **Keine**, mit **Veränderung** (siehe unten).
- **Fasst zusammen** bei Themen und Profilen: Zahl der Einzelnotizen. **Anzeigen** listet sie auf, gelöschte durchgestrichen.
- **Verlauf**: **Anzeigen** listet jeden Schritt im Leben der Notiz auf, den neuesten zuerst: Hinzugefügt, Geändert (alter Text → neuer Text), Verschoben („Von „Über dich“ ins Projekt verschoben“), Archiviert, Gelöscht, Wiederhergestellt, Enddatum („Bis“ ein Datum oder „Entfernt“), Grundlage der Notiz, jeweils mit Zeitpunkt, Urheber, Sitzung und Grund. **Ausblenden** schließt ihn.

Die Schaltflächen:

- **Bearbeiten**: bis zu 500 Zeichen, bei Themen oder Profilen 800. Enter speichert, Umschalt+Enter fügt eine Zeile ein, Escape oder **Abbrechen** verwirft. Texte mit erkennbaren Geheimnissen lassen sich nicht speichern.
- **Enddatum** → **Veränderung**: Wähle unter „Gültig bis“ ein Datum und drücke auf **Speichern**. Die Notiz hört am Ende dieses Tages auf, wahr zu sein: ab morgen bis zu fünf Jahre im Voraus. **Kein Enddatum** nimmt ein Enddatum weg.
- **Löschen** unten links entfernt die Notiz und schließt den Dialog mit „Gelöscht. Die Notiz bleibt 30 Tage unter Gelöschte Notizen.“
- **Behalten**, wenn du die Notiz aus **Länger nicht verwendet** geöffnet hast; siehe unten.
- **Schließen** oder Escape verlässt den Dialog.

Eine gelöschte Notiz öffnet sich stattdessen mit **Wiederherstellen** und **Endgültig löschen** (siehe [Gelöschte Notizen](/guide/memory#deleted-notes)); sie kann nicht bearbeitet werden und hat kein Enddatum. Eine archivierte Notiz öffnet sich mit **Wiederherstellen** neben **Löschen** (siehe [Archivierte Notizen](/guide/memory#archived-notes)).

### Eine Notiz hinzufügen

[Notiz hinzufügen](/settings?s=memory&find=Add%20a%20note) neben **Notizen** oder auf einer persönlichen beziehungsweise Projektseite öffnet einen Dialog: „Was sollen Agenten sich merken? Zum Beispiel: Ich bevorzuge kurze Antworten.“ Schreibe die Notiz und wähle **Speichern** oder Enter. Umschalt+Enter fügt eine Zeile ein, Escape oder **Abbrechen** verwirft.

- **Bereich**: Standardmäßig gehört die Notiz zu dir. Über **Über dich** vor den Schaltflächen wählst du ein Projekt, für das bereits Notizen existieren. Projektnotizen erreichen nur Sitzungen dieses Projekts. Gibt es keine Projektnotizen, fehlt die Auswahl. Von einer Projektseite geöffnet, ist dieses Projekt vorausgewählt.
- Es gelten dieselben Regeln wie für Agentennotizen: höchstens 500 Zeichen in einem Absatz, keine erkennbaren Passwörter, Keys, Tokens oder Kartennummern.
- Die Notiz trägt **von dir**. Sitzungen erhalten sie wie andere Notizen beim Start, Custom vor dem nächsten Durchlauf.

### Länger nicht benötigte Notizen

Wurden Notizen vier Monate nicht benötigt, erscheint **Länger nicht verwendet** in der Übersicht mit Anzahl, etwa „3 Notizen seit vier Monaten nicht benötigt“. Eine Notiz gilt als genutzt, wenn ein Agent sie nachgeschlagen, zitiert oder mit der Datei oder dem Befehl gearbeitet hat, um den es geht; sie zu Beginn übergeben zu bekommen zählt nicht. Bei Notizen aus der Zeit davor zählt der Zeitpunkt, zu dem sie zuletzt übergeben oder nachgeschlagen wurden, und danach die Nutzung. Die Seite erklärt: „Kein Agent hat diese Notizen seit vier Monaten benötigt. Behalte Wichtiges und lösche den Rest.“ Sie hat kein Suchfeld.

Vorgeschlagen werden nur Notizen über dich und über Projekte, nie Themen, Profile, Notizen mit einem Enddatum oder Notizen von Sitzungen. Jede Zeile hat zwei Schaltflächen: **Behalten**, das die Notiz als heute benötigt zählt, sodass sie die Liste verlässt, und **Löschen**, das sie entfernt. Öffne eine Notiz, um sie zuerst ganz zu lesen, mit ihrer Zeile **Von Agenten verwendet** und ihrem Verlauf: Dort tun **Beibehalten** und **Löschen** dasselbe. Sind keine mehr übrig, steht dort „Jede Notiz wurde kürzlich benötigt“, und die Zeile verlässt den Index.

### Gelöschte Notizen

[Gelöschte Notizen](/settings?s=memory&find=Deleted%20notes) am Ende der Übersicht zeigt Einträge, die du, ein Agent, die Bereinigung oder ein abgelaufenes Enddatum entfernt haben. Sie bleiben 30 Tage erhalten und werden danach endgültig gelöscht. Sitzungsnotizen werden kurz nach dem Löschen ihrer Sitzung endgültig entfernt. Das Suchfeld sucht nach Wörtern; **Memory** oben führt zurück.

- **Wiederherstellen** in der Zeile oder im Dialog holt eine Notiz zurück. Ein bereits abgelaufenes Enddatum wird dabei entfernt. Ein geleertes Profil erscheint als **Dein Profil** und ersetzt beim Wiederherstellen ein eventuell zwischenzeitlich neu geschriebenes Profil.
- **Endgültig löschen** im geöffneten Eintrag fragt „Diese Notiz endgültig löschen?“ mit dem Hinweis, dass auch ihr Verlauf unwiederbringlich entfernt wird. Nach Bestätigung wird sie sofort gelöscht. Ihr **Verlauf** erklärt zuvor die bisherigen Ereignisse.

### Archivierte Notizen

Eine **archivierte** Notiz bleibt erhalten, ist aber aus dem Weg. Eine Ereignisnotiz wird archiviert, wenn ihre 14 Tage vorbei sind (ein Agent speichert sie mit diesem Ende, oder das Aufräumen findet eine Ereignisnotiz, die älter ist), und sonst wird nichts von selbst archiviert. Agents bekommen eine archivierte Notiz nicht ungefragt, sie steht nicht im Index und kein Thema fasst sie zusammen, das Aufräumen lässt sie in Ruhe, und sie verschwindet nicht nach 30 Tagen wie eine gelöschte Notiz. Ein Agent, der etwas nachschlägt, findet sie trotzdem: `recall` listet die archivierten Notizen auf, die zu seiner Anfrage passen, nach Titel, ganz am Ende, und `recall #123` öffnet eine davon.

Im Tab **Memory** eines Projekts hat **Notizen** einen kleineren Chip, **Archiviert**, sobald das Projekt welche hat (siehe [Der Memory-Tab eines Projekts](/guide/wiki-memory#a-projects-memory-tab)). Er listet sie auf, das Suchfeld filtert sie nach ihren Wörtern, und ein Klick öffnet die Notiz im Bereich. **Wiederherstellen** bringt sie als gewöhnliche Notiz zurück, die Agents wieder bekommen, und **Löschen** löscht sie wie jede andere Notiz. Eine Notiz, die ein Agent korrigiert, kommt von selbst zurück. Dieselbe Liste steckt hinter `GET /api/memory/entries` mit `status=archived`.

### Automatisch bereinigen

[Automatisch bereinigen](/settings?s=memory&find=Tidy%20up%20automatically) unter **Lernen** hält Memory kurz und aktuell. Die Funktion ist standardmäßig aktiviert und führt einmal täglich sinngleiche Notizen zusammen und bündelt verwandte Inhalte. Das Hilfsmodell erledigt dies: ein kleines Modell für Hintergrundaufgaben, wählbar unter [Einstellungen → Modelle → Hilfsmodell](/settings?s=models&find=Helper%20model). Siehe [Agenten, Konten und Modelle](/guide/agents-models). Es liest nur Notizen, außer [Aus Unterhaltungen lernen](/guide/memory#learn-from-conversations) ist aktiv. Dann liest es zuerst die Unterhaltungen seit der letzten Bereinigung. Sitzungsnotizen bleiben unberührt, da sie wenige sind und mit der Sitzung gelöscht werden.

Jede Bereinigung umfasst:

1. **Dubletten, falsche Angaben und Enddaten.** Seit der letzten Bereinigung hinzugefügte oder geänderte Notizen werden mit ähnlichen Einträgen desselben Bereichs verglichen, semantisch bei aktivierter Funktion, sonst nach Wörtern. Sinngleiche oder aktualisierende Notizen werden so zusammengeführt, dass alle noch gültigen Fakten erhalten bleiben. Bei Widersprüchen gewinnt die neuere Angabe; das Ergebnis muss kürzer als die Ausgangsnotizen sein. Durch neue Informationen widerlegte Notizen werden gelöscht. Eine ausdrücklich zeitlich begrenzte Angabe wie „bis Freitag“ oder „die Reise im März“ erhält ein Enddatum. Pro Bereinigung werden höchstens 200 Notizen geprüft, der Rest wartet auf die nächste.
2. **Notizen gegen den Code, am richtigen Ort und in der richtigen Datei.** Vier Schritte, jeweils in den Notizen eines Projekts, die weiterlaufen, auch wenn einer von ihnen fehlschlägt:
   - **Gegen den Code geprüft.** Eine Projektnotiz, die Dateien nennt, wird im Git-Repository des Projekts an sie gebunden, und zwar an den Commit, bei dem sie geschrieben wurde. Alle zehn Minuten prüft Hydor, ob sich diese Dateien seitdem geändert haben; wenn ja, zeigt die Notiz in ihrem Dialog **Im Code**, und Agenten erhalten sie mit dem Vermerk „kann veraltet sein“. Die Bereinigung liest bis zu 20 solche Notizen zusammen mit der Änderung ihrer Dateien (dem Git-Diff), und das Hilfsmodell entscheidet: noch gültig (die Notiz gilt als geprüft), auf den neuesten Stand gebracht oder entfernt. Ein Projekt, das kein Git-Repository ist, hat keine solchen Bindungen.
   - **In sein Projekt verschoben.** Eine als „über dich“ gespeicherte Notiz, die ein Projekt betrifft (sie nennt es: den Namen des Projekts, den Namen seines Ordners, den Namen seines Repositorys oder den Namen seines Pakets oder Produkts), wird in die Notizen dieses Projekts verschoben, sobald das Hilfsmodell zustimmt, sodass sie nicht mehr an jede Sitzung in jedem Projekt geht. Eine Vorliebe, die überall gilt, bleibt bei dir. Die Änderung erscheint als **Verschoben**, und ihr Verlauf sagt „Verschoben von Über dich nach“ dem Projekt. Dein Profil wird nie angetastet.
   - **Entwurfsgeschichte ins Wiki.** In einem Projekt mit eingeschaltetem [Wiki-Memory](/guide/wiki-memory) werden lange Notizen (ab 350 Zeichen, älter als eine Woche, nicht von dir gesagt), die wie Entwurfsgeschichte lesen, mit Versionen, Daten und mehreren Dateipfaden, ins Wiki geschrieben. Jede wird danach durch einen einzeiligen Verweis ersetzt („<Titel>: siehe <Artikel> im Wiki“) oder entfällt, wenn der Verweis nichts hinzufügen würde. Höchstens 8 pro Bereinigung.
   - **AGENTS.md.** Eine Notiz, die die `AGENTS.md` (oder `CLAUDE.md`) des Projekts bereits sagt, wird entfernt („Schon in AGENTS.md“), und eine, die sie teilweise sagt, wird auf das gekürzt, was ihr fehlt. Eine dauerhafte Konvention des Projekts, nützlich für jeden, der daran arbeitet, und nie ein privates Detail, kann für die Datei vorgeschlagen werden: höchstens drei pro Bereinigung, die jeweils unter **Für AGENTS.md vorgeschlagen** auf dich warten (siehe [Jetzt bereinigen und Änderungen zurücknehmen](/guide/memory#tidy-up-now-and-undo-its-changes)).
3. **Themen und Projektprofil.** Überschreitet ein Bereich etwa 2.400 Zeichen, werden zusammengehörige Notizen in Themen mit jeweils bis zu zwölf Einzelnotizen gebündelt. Agenten erhalten dann das Thema und können die zugrunde liegenden Notizen weiterhin nachschlagen. Projekte bekommen zusätzlich ein höchstens 700 Zeichen langes Profil, das Agenten immer zuerst erhalten: die festen Regeln, die Agenten in den meisten Sitzungen brauchen (wie man committet, baut, testet und ausliefert, sowie die dauerhaften Vorlieben für das Projekt), Zweck, Build-, Test- und Startbefehle sowie Stolperfallen. Ändern sich die Grundlagen, werden Thema oder Projektprofil neu geschrieben. Dein persönliches Profil bleibt dir und deinen Agenten vorbehalten; siehe [Dein Profil](/guide/memory#your-profile).
4. **Typen, alte Ereignisse und kleine Themen.** Drei Schritte, die Memory schlank halten:
   - **Notizen typisieren.** Notizen ohne Typ bekommen einen (Präferenz, Regel, Entscheidung, Stolperfalle, Fakt oder Ereignis), zuerst die, die Agents am meisten genutzt haben: 60 Notizen pro Frage und höchstens drei Fragen pro Aufräumen, der Rest beim nächsten. Im Bericht erscheint das als **Klassifiziert**.
   - **Alte Ereignisse archivieren.** Eine zwei Wochen alte Ereignisnotiz ohne Enddatum wird archiviert. Das erscheint als **Archiviert**.
   - **Kleine Themen auflösen.** Ein Thema, das weniger als drei Notizen zusammenfasst, wird gelöscht, und seine Notizen stehen wieder im Index.
5. **Auslöser für Regeln.** Die Regeln und Stolperfallen, die noch keinen Befehl nennen, werden gelesen, 40 pro Frage und höchstens zwei Fragen pro Aufräumen, und das Hilfsmodell schlägt die Befehle vor, um die es in jeder geht (die meisten nennen keinen). Ein Muster, das bei mehr als 5 % der letzten Befehle des Projekts ausgelöst würde, wird verworfen, da es die Notiz fast zu jedem Befehl bringen würde; die, die durchkommen, werden hinzugefügt und sind nie hart (siehe [Wenn ein Agent einen Befehl oder ein Tool ausführt](/guide/memory#when-an-agent-runs-a-command-or-a-tool)).
6. **Bereiche und Titel.** Jede Notiz und jedes Thema bekommt den Bereich, um den es geht, ohne Hilfsmodell: den Bereich des Projekt-Wikis, dessen Übersicht ihm am ähnlichsten liest, sonst die ersten Ordner der Dateien, die es nennt. So gruppiert der Index, was sonst nicht passt. Jede Notiz und jedes Thema über dich und deine Projekte bekommt außerdem einen Titel aus wenigen Wörtern, für den Index, mit dem Agents beginnen. Neue Notizen bekommen ihren innerhalb einer Stunde, und eine Notiz, deren Text sich ändert, bekommt einen neuen.

Es läuft von selbst etwa einmal am Tag, solange die App an ist, sodass auch ein Computer, der nachts schläft, es bekommt: sobald seit dem letzten Aufräumen 20 Stunden vergangen sind, es etwas Neues gibt (eine Nachricht von dir oder eine Notiz, die du oder ein Agent geändert hat) und du zehn Minuten pausiert hast, es läuft also nie, während du tippst. Gibt es nichts Neues, läuft es gar nicht. Jede Änderung, die es macht, steht im Verlauf der Notiz als von „dem Helfer“ gemacht, und jede Änderung des letzten Aufräumens kann rückgängig gemacht werden, außer den Bereichen, die nur sagen, worum es in einer Notiz geht (siehe [Jetzt aufräumen und Änderungen rückgängig machen](/guide/memory#tidy-up-now-and-undo-its-changes)).

### Aus Unterhaltungen lernen

[Aus Unterhaltungen lernen](/settings?s=memory&find=Learn%20from%20conversations), die erste Einstellung unter **Lernen**, ist standardmäßig aktiv. Einmal täglich korrigiert sie durch Unterhaltungen widerlegte Notizen und ergänzt von Agenten übersehene Erkenntnisse. **(i)** erklärt, dass das Hilfsmodell während der Bereinigung Unterhaltungen seit dem letzten Lauf liest, ausgenommen Sitzungen ohne Memory, damit Korrekturen vornimmt, ungeprüfte Notizen überprüft und täglich nur wenige neue Inhalte speichert. Das ist der erste Schritt jeder automatischen oder über **Jetzt aufräumen** gestarteten Bereinigung.

Agenten speichern während der Arbeit, bevor der weitere Verlauf bekannt ist. Dadurch können Notizen schon anfangs falsch sein oder später veralten, während manche dauerhaften Erkenntnisse fehlen. Das Hilfsmodell liest projektweise deine Nachrichten und die letzte Antwort jedes Durchlaufs, niemals Anhänge, eingefügte Fremdtexte, Zwischenschritte, Tool-Ausgaben oder Webseiten. Dazu erhält es passende Notizen und:

- **korrigiert** durch die Unterhaltung widerlegte oder veraltete Einträge beziehungsweise entfernt sie, wenn nichts Gültiges übrig bleibt;
- **bestätigt** ungeprüfte Notizen, deren Richtigkeit die Unterhaltung zeigt; dafür liest es auch die Unterhaltung, in der die Notiz entstand;
- **speichert** Informationen für spätere Sitzungen, die nicht aus den Projektdateien hervorgehen: Wünsche, Korrekturen, Entscheidungen mit Begründung oder Stolperfallen. Höchstens drei pro Tag halten Memory klein. Die anschließende Bereinigung führt sie wie andere neue Einträge mit ähnlichen Notizen zusammen.

Verweist eine Projektnotiz auf eine nicht mehr vorhandene Datei, erhält das Hilfsmodell einen Hinweis, um sie korrigieren zu können.

Nicht gelesen werden Sitzungen ohne Memory, einschließlich vertraulicher Sitzungen, Hydor-Subagenten mit vom Agenten formulierten Aufträgen und geplante Ausführungen. Beim ersten Lauf werden die letzten drei Tage berücksichtigt. Jede Änderung erscheint mit Herkunftsgespräch in der Bereinigungsliste und lässt sich dort zurücknehmen; siehe [Jetzt bereinigen und Änderungen zurücknehmen](/guide/memory#tidy-up-now-and-undo-its-changes). Nach dem Ausschalten liest die Bereinigung nur noch Notizen.

### Jetzt bereinigen und Änderungen zurücknehmen

Die Zeile **Letztes Aufräumen** unter **Automatisch aufräumen** meldet das letzte Aufräumen in ihrem Hinweis:

- „Noch nicht bereinigt“;
- „Wird bereinigt…“ während der Verarbeitung;
- etwa „Vor 3 Std.: 2 hinzugefügt, 1 aktualisiert, 3 entfernt“ oder „Vor 3 Std.: keine Änderungen nötig, 14 Notizen geprüft“;
- „12 Unterhaltungen gelesen“, wenn [Aus Unterhaltungen lernen](/guide/memory#learn-from-conversations) Unterhaltungen verarbeitet hat. Bei einem Fehler steht darunter „Lernen aus Unterhaltungen angehalten:“ mit Grund; die übrige Bereinigung läuft trotzdem;
- bei einem ergebnislosen letzten Lauf und zuvor erfolgten Änderungen etwa „Vor 3 Std.: keine Änderungen nötig. Davor, vor 2 Tagen:“ mit der früheren Änderungsliste. Sie bleibt rückgängig machbar, bis ein weiterer Lauf etwas ändert;
- „Einige Pflegeschritte wurden gestoppt:“ und der Grund, in einer Zeile darunter, wenn einer der Schritte nach den Fast-Kopien (Notizen mit dem Code abgleichen, Notizen in ihr Projekt verschieben, Designhistorie ins Wiki verschieben, mit AGENTS.md vergleichen, Notizen typisieren, alte Ereignisse archivieren, kleine Themen auflösen, Regeln ihre Auslöser geben oder Notizen einen Bereich geben) fehlgeschlagen ist. Die anderen Schritte liefen trotzdem, und die übrigen Änderungen des Aufräumens bleiben.
- bei Fehlern den Grund nach der Zeit, etwa ein nicht antwortendes Hilfsmodell.

**Änderungen**, rechts in der Zeile (sichtbar, wenn das letzte Aufräumen etwas geändert hat), öffnet „Was das letzte Aufräumen geändert hat“. Jede Änderung zeigt ein Abzeichen (**Hinzugefügt**, **Aktualisiert**, **Entfernt**, **Verschoben**, **Archiviert**, **Klassifiziert**, **Endet**, **Kein Enddatum**, **Geprüft** oder **Rückgängig gemacht**), **Thema** oder **Profil**, wenn es eines ist, den Ort und den Grund („Zusammengeführt in #12“, „Fasst 5 verwandte Notizen zusammen“, „Steht schon in AGENTS.md“, „Gelernt aus „Upload-Seite““) und den Text, wobei der alte durchgestrichen über dem neuen steht. Eine Änderung **Verschoben** zeigt den Text der Notiz und „Verschoben von Über dich nach“ dem Projekt. Die Sprechblasen-Schaltfläche (**Öffne die Unterhaltung**) öffnet die Unterhaltung, aus der eine Änderung gelernt wurde. Die Pfeil-Schaltfläche (**Diese Änderung rückgängig machen**) macht eine Änderung rückgängig: Was hinzugefügt wurde, verschwindet, was geändert wurde, bekommt seinen alten Text zurück, was gelöscht wurde, kommt zurück, ein gesetztes Enddatum wird entfernt, eine geprüfte Notiz gilt wieder als ungeprüft (und wird, wenn sie mit dem Code abgeglichen war, erneut markiert), eine verschobene Notiz geht zurück zu Über dich, eine archivierte Notiz kommt zurück, eine klassifizierte Notiz hat wieder keinen Typ, und die Auslöser, die eine Regel bekommen hat, werden entfernt. Schließe den Dialog, wenn du fertig bist.

Unter den Änderungen listet **Für AGENTS.md vorgeschlagen** die Sätze auf, die die Bereinigung gern in die `AGENTS.md` eines Projekts aufnehmen würde, jeweils eine dauerhafte Konvention als einfacher Satz. Jeder zeigt das Projekt und die Datei, in die er käme (`AGENTS.md`, oder `CLAUDE.md`, wenn das Projekt keine `AGENTS.md` hat), sowie die Notiz, aus der er stammt. In dein Projekt wird nichts geschrieben, bevor du eine Schaltfläche drückst:

- **Hinzufügen** hängt den Satz am Ende der Datei unter der Überschrift „## Learned conventions“ an (sie wird angelegt, wenn es keine gibt), entfernt die Notiz, aus der er stammt, und meldet „Zu AGENTS.md hinzugefügt“.
- **Schließen** lässt Datei und Notiz, wie sie sind, und der Satz wird nicht erneut vorgeschlagen.

Der Abschnitt erscheint, solange ein Vorschlag auf dich wartet, auch wenn die letzte Bereinigung sonst nichts geändert hat.

[Jetzt aufräumen](/settings?s=memory&find=Tidy%20up%20now), die Schaltfläche in derselben Zeile, startet sofort ein Aufräumen, ob **Automatisch aufräumen** an ist oder nicht: „Wird aufgeräumt: Das dauert ein bis zwei Minuten“. Dafür muss Memory eingeschaltet sein.

### Nach Bedeutung suchen

[Nach Bedeutung suchen](/settings?s=memory&find=Search%20by%20meaning) unter **Für Agenten bereitgestellte Informationen** findet Notizen, Behaltenes und weitere Einträge sowohl nach Wörtern als auch nach Bedeutung. Dafür läuft LightOns Modell mDenseOn mit Unterstützung für neun Sprachen auf diesem Computer. Die Funktion ist standardmäßig aktiviert. Die hybride Suche führt Wort- und Bedeutungsranglisten zusammen. Deine Notizen werden dafür nicht an einen externen Dienst gesendet. Ohne diese Funktion zählt nur der Wortlaut. Bei aktivierter Funktion:

- starten Agenten auch mit passenden Notizen, die anders formuliert sind als dein Auftrag;
- Agenten, die Notizen nachschlagen, und das Suchfeld der Gruppe **Notizen** finden sie nach Bedeutung ebenso wie nach Wörtern.
- Eine Notiz, die dasselbe sagt wie eine schon gespeicherte, nur mit anderen Worten, wird nicht noch einmal gespeichert, und das Aufräumen gruppiert Notizen nach Bedeutung.
- findet die Suche per Strg+K Seiten, Einstellungen, Sitzungen, Apps und die Dokumente, Bilder und weiteren Inhalte, die du behalten hast (anhand ihrer Titel und Beschreibungen), sinngemäß. Auch Wissensdatenbanken werden semantisch durchsucht. Siehe [Projekte und Wissen](/guide/projects).

**Einmalige Einrichtung**:

1. Eine Minute nach dem ersten App-Start wird im Datenordner eine eigene Python-Umgebung mit ONNX Runtime, Hugging-Face-Tokenizer und NumPy eingerichtet, insgesamt etwa 150 MB. Bei deaktivierter Funktion geschieht das erst nach erneuter Aktivierung von **Bedeutungssuche**, sofern Memory eingeschaltet ist. Statusmeldungen nennen Schritte wie „Eigene Python-Umgebung erstellen“ und „ONNX Runtime und Tokenizer installieren“. Eine ältere PyTorch-Umgebung wird vorher entfernt, um deren Speicherplatz freizugeben, mit dem Hinweis „Umgebung einer älteren Version entfernen“.
2. Danach wird einmalig das Modell heruntergeladen, etwa „Modell wird heruntergeladen: 120 von 340 MB“. Verwendet wird die 8-Bit-Version von mDenseOn, algoprog/mDenseOn-ONNX auf Hugging Face. Sie ist ein Viertel so groß wie das vollständige Modell und findet dieselben Notizen. Jede Datei wird vor Verwendung geprüft; unterbrochene Downloads werden beim nächsten Versuch fortgesetzt.
3. Im Hintergrund werden Vektoren für alle Notizen und alles, was du behältst, erstellt. Das sind die Zahlen, die die semantische Suche vergleicht. Die Anzeige meldet etwa „Alle 120 Notizen semantisch durchsuchbar“ oder „80 von 120 Notizen semantisch durchsuchbar, Rest folgt“.

**Ausschalten** über den Schalter stoppt das Modell. Inhalte werden dann nur nach Wörtern gefunden. Bei knappem Speicherplatz oder Arbeitsspeicher kannst du darauf verzichten. Ist Memory global ausgeschaltet, ist der Schalter ausgegraut.

**Voraussetzungen**:

- Python ab 3.10 auf diesem Computer oder uv, das eine eigene Version beschafft. Fehlt beides, stoppt die Einrichtung mit Installationshinweisen: Unter Debian oder Ubuntu `sudo apt install python3 python3-venv`, auf dem Mac über python.org oder Homebrew mit `brew install python`. Apples eigenes Python zählt nur mit installierten Entwicklerwerkzeugen; die App fordert deren Installation nicht an.
- Etwa 150 MB für die Umgebung und 340 MB für das Modell. Bei weniger als etwa 1 GB freiem Speicherplatz stoppt die Einrichtung mit „Nicht genügend Speicherplatz“.
- Einmaliger Internetzugang für die Downloads.
- Etwa 1,5 GB freier Arbeitsspeicher zum Modellstart. Bis dahin steht „Wartet auf Arbeitsspeicher“, und Notizen werden nach Wörtern gesucht.

**Ausführung**: auf wenigen CPU-Kernen über ONNX Runtime. Das Modell startet nur bei Bedarf, belegt laufend etwa 0,6 bis 1 GB Arbeitsspeicher und stoppt nach wenigen ungenutzten Minuten. Die Anzeige erklärt dieses Verhalten und zeigt während der Laufzeit „Geladen“. Der Start dauert ein bis zwei Sekunden. Er beginnt beim Tippen auf der Startseite oder in einer Sitzung mit gestopptem Agenten sowie kurz vor geplanten Aufgaben, damit auch deren Notizen und Skills semantisch gefunden werden. Sitzungen warten nie auf den Modellstart; ist es noch nicht bereit, gilt die Wortsuche. Die Grafikkarte wird nicht verwendet; ein Computer mit 8 GB Arbeitsspeicher genügt.

**Wo sie aufbewahrt werden**: Die Vektoren liegen in der Datenbank der App auf deiner Festplatte. Damit die Suche schneller geht, hält die App die am häufigsten genutzten zusätzlich im Arbeitsspeicher, innerhalb eines gemeinsamen Budgets für Notizen und Wissensdatenbanken: höchstens ein Vierundsechzigstel des Arbeitsspeichers des Computers (oder des Speicherlimits eines Containers, wenn das niedriger ist), nie mehr als 512 MB und nie mehr als ein Achtel des Arbeitsspeichers, der gerade frei ist. Wird der Arbeitsspeicher knapp, hält sie keine: Was sie hielt, gibt sie innerhalb einer halben Minute frei, und jede Suche liest die Vektoren der Reihe nach von der Festplatte, etwas langsamer. Was am längsten nicht benutzt wurde, gibt sie zuerst frei. Vektoren vergangener Unterhaltungen und die Datensätze von Apps werden immer von der Festplatte gelesen, und die Suche per Strg+K hält nur die Vektoren dessen, was es jetzt gibt.

Bei Problemen wird die Statuszeile zur Warnung mit Ursache, etwa „Das Laden des Modells hat zu lange gedauert“, und **Erneut versuchen**. Ausschalten stoppt das Modell, lässt die eingerichtete Umgebung aber bestehen, sodass erneutes Einschalten schnell geht.

### Notizen beim Agentenstart

[Notizen beim Agentenstart](/settings?s=memory&find=Notes%20each%20agent%20starts%20with) unter **Für Agenten bereitgestellte Informationen** begrenzt passende persönliche und Projektnotizen beziehungsweise Themen zusätzlich zu deinem Profil auf **5**, **10** als Standard, **20** oder **40**. Der Hinweis nennt „Zusätzlich zu deinem Profil: passend zu deinem Auftrag“. **(i)** erklärt die Auswahl nach Wörtern und gegebenenfalls Bedeutung sowie die Übergabe der übrigen Titel zum gezielten Nachschlagen. Kleine Bereiche mit nur wenigen Notizen werden vollständig übergeben. Ein höherer Wert stellt von Anfang an mehr passende Informationen bereit, erhöht aber die in jeder Sitzung zu lesende Menge. Ein niedrigerer hält die Startinformationen kurz. Sitzungseigene Notizen kommen zusätzlich hinzu. Siehe [Womit ein Agent startet](/guide/memory#what-an-agent-starts-with).

Darunter legt [Profillänge](/settings?s=memory&find=Profile%20length) die maximale Wortzahl deines Profils fest; siehe [Dein Profil](/guide/memory#your-profile).

### Notizen exportieren

[Exportieren](/settings?s=memory&find=Export) unter **Deine Daten** lädt alle gespeicherten Notizen herunter. **Markdown** erzeugt eine lesbare, nach Bereichen gegliederte Liste mit Erstellungs-, Änderungs- und Enddatum. **JSON** enthält zusätzlich Verläufe und bei Themen beziehungsweise Profilen die zusammengefassten Einzelnotizen. Gelöschte Notizen sind nicht enthalten.

### Aus anderen Assistenten importieren

[Importieren…](/settings?s=memory&find=Bring%20in%E2%80%A6), die erste Einstellung unter **Deine Daten**, übernimmt Wissen anderer Agenten auf diesem Computer als auswählbare Notizen. Der Hinweis nennt Claude Code, Codex, ChatGPT und andere sowie deine Skills. Bei leerem Memory gibt es auch **Von anderen Assistenten importieren** unter **Notizen**. Ohne deine Auswahl wird nichts hinzugefügt.

1. Wähle unter **Auf diesem Computer**, was gelesen werden soll. Hydor erkennt die Ablagen und zeigt die Zahl der Memory-Dateien:
   - **Claude Code**: projektspezifisches Memory und deine CLAUDE.md für jedes Projekt, auch für zusätzlich hinterlegte Hydor-Konten.
   - **Codex**: seine Memory-Einträge und deine AGENTS.md.
   - **Andere Agenten**: Manche anderen Agenten führen Memory-Dateien über dich (was sie über dich und deine Arbeit wissen), und manche führen die Anweisungen, die du ihnen für jeden Ordner gegeben hast. Hydor liest diese, um zu erfahren, wie du gern arbeitest. Es liest nie ihre Anmeldungen, Keys oder Einstellungen. Führt ein Agent sein Memory in einem Speicher, der gerade in Benutzung ist, liest Hydor eine Kopie, sodass dieser Agent währenddessen weiterlaufen kann.
2. Unter **Aus einem Export** nimmt **Export hinzufügen** die von ChatGPT oder Claude bereitgestellte ZIP-Datei oder ihre conversations.json an. Du erhältst sie bei ChatGPT unter Einstellungen → Datenkontrollen → Daten exportieren, bei Claude unter Einstellungen → Datenschutz → Daten exportieren. Die Anzeige nennt enthaltenes Claude-Memory beziehungsweise benutzerdefinierte ChatGPT-Anweisungen sowie Zahl und Zeitraum der Chats. Aus Chats werden nur deine Nachrichten gelesen, neueste zuerst, nicht die Antworten oder Anhänge.
3. Klicke auf **Vorlesen starten**. Das [Hilfsmodell](/settings?s=models&find=Helper%20model) verarbeitet abschnittsweise die Quelle zusammen mit vorhandenen Notizen und behält nur dauerhafte Informationen. Bereits gespeicherte Inhalte, auch sinngleich formulierte, Geheimnisse und Agenten-Steueranweisungen werden ausgelassen. Große Bestände brauchen einige Minuten. Du kannst den Dialog schließen; **Stoppen** bricht ab.
4. Wähle unerwünschte Vorschläge ab. Zuerst erscheinen persönliche Notizen unter **Über dich**, danach Projekte nach Ordner, sofern die Quelle zu einem lokal vorhandenen Projekt gehört. **Zu deinem Profil hinzufügen** zeigt vorgeschlagene Ergänzungen zu [deinem Profil](/guide/memory#your-profile). **N Notizen hinzufügen** übernimmt die Auswahl, **Verwerfen** verwirft alle Vorschläge.

Skills werden ohne Hilfsmodell übernommen. Unter **Dort erstellte Skills** stehen erkannte eigene Skills anderer lokaler Agenten aus allen Profilen und Arbeitsbereichen, einschließlich geteilter und erlernter Skills, mit Name, Zweck, Herkunft und Dateizahl. Sie verwenden dasselbe Format: einen Ordner mit SKILL.md. Die Liste ist eine Vorschau. Wähle Unerwünschtes ab und klicke auf **N Skills kopieren**, um Ordner und Dateien in deine eigenen Skills zu übernehmen. Siehe [Herkunft von Skills](/guide/skills#where-skills-come-from). Unter **N nicht angeboten** stehen ausgelassene Skills mit Grund: Mitgelieferte Skills gehören dem anderen Agenten; vorhandene Namen integrierter, eigener oder Plugin-Skills werden nie überschrieben; Skills ohne Beschreibung, mit mehr als 20.000 Zeichen oder mit enthaltenem Key werden ausgelassen. Dateien mit Anmeldedaten oder Keys werden nie kopiert, etwa .env-Dateien, private Keys, Dateien namens credentials, secrets oder tokens und Dateien mit erkannten Keys. Pro Skill gelten höchstens 200 Dateien, 512 KB je Datei und 2 MB insgesamt. **N Dateien ausgelassen** erklärt die Ausschlüsse. MCP-Server werden nicht importiert: Füge sie unter [Einstellungen → MCP-Server](/settings?s=mcp) hinzu und hinterlege benötigte Keys im Tresor.

Importierte Notizen nennen ihre Herkunft im Verlauf, etwa „Aus Claude Code importiert“. Die anderen Assistenten bleiben unverändert. Eine hochgeladene Exportdatei wird nach Übernahme ihrer Notizen gelöscht. Bei Hilfsmodell **Automatisch** liest Claude Haiku über dein Claude-Code-Abo die Inhalte; wenn du nicht bei Claude Code angemeldet bist, übernimmt das Codex oder eines deiner Custom-Modelle.

### Alles löschen…

[Alles löschen…](/settings?s=memory&find=Clear%20all%E2%80%A6), die letzte Zeile der Gruppe **Deine Daten** (**Gesamtes Memory löschen**), löscht jede Notiz und ihren Verlauf und mit ihnen dein Profil. Es fragt zuerst: „Gesamtes Memory löschen? Jede Notiz über dich, deine Projekte und deine Sitzungen geht mit ihrem Verlauf. Das lässt sich nicht rückgängig machen; exportiere zuerst, um eine Kopie zu behalten.“ Klicke auf **Alles löschen**, um fortzufahren. Die Schaltfläche ist ausgegraut, wenn es keine Notizen gibt (ohne dein Profil gezählt).

## Frühere Sitzungen durchsuchen

Agenten können neben Notizen auch frühere Unterhaltungen mit beliebigen Agenten durchsuchen. Bei „Was haben wir letzten Monat zum Veranstaltungsort entschieden?“ sucht der Agent in deinen Nachrichten und Antworten nach allen Suchwörtern. Mit [semantischer Suche](/guide/memory#search-by-meaning) durchsucht er zusätzlich deine damaligen Aufträge sinngemäß, damit andere Formulierungen ebenfalls treffen. Bei Bedarf sucht er auch nach ausgeführten Befehlen und geänderten Dateien. Deine eigenen Nachrichten erhalten im Hintergrund schrittweise Vektoren, neueste zuerst; Anhänge und eingefügte Fremdtexte bleiben außen vor. Anschließend liest der Agent die passende Sitzung mit Nachrichten und Schritttiteln in zeitlicher Reihenfolge.

Sitzungen ohne Memory sind von der Suche ausgeschlossen und lassen sich aus anderen Sitzungen nicht lesen. Diese Tools stehen nur bei aktiviertem Memory in der aktuellen Sitzung zur Verfügung.

Standardmäßig umfasst die Suche die Sitzungen aller Projekte. Bitte einen Agenten, bei einem zu bleiben („nur in diesem Projekt“ oder „nur in Shop“), dann nimmt seine Suche ein Projekt: **this** (die Sitzungen dieses Projekts), **all** (alle Projekte, die Voreinstellung) oder den Namen eines Projekts. Geht eine Suche über das Projekt hinaus, in dem der Agent arbeitet, nennt jedes Ergebnis das Projekt, aus dem es stammt.

## Über ein Projekt hinaus suchen

Manchmal wurde das, was ein Agent braucht, in einem anderen Projekt gespeichert oder erledigt: „Wie haben wir Deploys in meinem Shop-Projekt eingerichtet?“ Dafür haben Agenten eine einzige Suche, die alles durchsucht, was Memory aufbewahrt: Notizen, Wiki-Artikel, Dokumente und frühere Unterhaltungen. Sie sucht im Projekt, in dem der Agent arbeitet, in allen deinen Projekten oder in einem Projekt anhand seines Namens (sein Name in der Seitenleiste, der Name seines Ordners oder der Name seines Repositorys). Sie sucht nie von selbst, sondern nur, wenn der Agent danach fragt: Nichts aus deinen anderen Projekten wird dem hinzugefügt, was ein Agent zu Beginn oder mit einer Nachricht erhält.

Jedes Ergebnis nennt, woher es stammt und wie man es öffnet: Ein Artikel öffnet sich mit dem Wiki-Tool, ein Dokument mit dem Wissens-Tool, jeweils mit Angabe des Projekts, in dem es liegt, und eine frühere Unterhaltung mit ihrem Schlüssel. Was andere Projekte aufbewahren, wird nur gelesen: Ein Agent ändert von hier aus nie die Notizen, das Wiki, die Dokumente oder die Unterhaltungen eines anderen Projekts.

Immer von der Suche ausgeschlossen:

- Die Unterhaltung, in der der Agent selbst arbeitet, und Sitzungen ohne Memory.
- Ein Projekt, das sich für sich hält. Jedes Projekt hat auf seinem Tab **Einstellungen** einen Schalter **Für andere Projekte durchsuchbar** (siehe [Einstellungen](/guide/projects#settings)): Ist er an, können Agenten in deinen anderen Projekten seine Notizen, sein Wiki, seine Dokumente und seine Unterhaltungen finden und lesen, wenn sie danach suchen; ist er aus, können sie das nicht, und die Agenten des Projekts selbst können weiterhin in deine anderen Projekte schauen. Fragt ein Agent nach einem solchen Projekt mit Namen, erfährt er, dass es sich für sich hält.
- Das Wiki eines Projekts, bei dem Wiki-Memory ausgeschaltet ist (siehe [Wiki-Memory](/guide/wiki-memory)).

Eine Sitzung außerhalb jedes Projekts durchsucht alle Projekte, wenn sie nichts anderes sagt. Notizen über dich werden nur einmal durchsucht, egal in welchen Projekten gesucht wird.

Du kannst selbst mit Strg+K beziehungsweise ⌘K frühere Sitzungen nach Titeln und Nachrichtentext sowie unter **Memory** Notizen finden. Ein Notiztreffer öffnet Einstellungen → Memory direkt bei der Notiz.

## Einen Agenten fragen

- „Was weißt du über mich? Lösche alles über meinen alten Arbeitsplatz.“
- „Was haben wir bei langen Abfragen schon ausprobiert?“
- „Halte fest, dass die Curriculum-Idee nicht geholfen hat, mit den Durchläufen.“
- „Ergänze mein Profil: Ich arbeite in der Krankenpflege und bevorzuge Antworten in Stichpunkten.“
- „Zeig mir mein Profil und kürze es auf etwa 300 Wörter.“
- „Starte jede Sitzung mit 20 statt 10 Notizen.“
- „Lass die semantische Suche auf der CPU laufen, damit die Grafikkarte frei bleibt.“
- „Bereinige Memory jetzt und erkläre anschließend, was zusammengeführt und was in ein Projekt verschoben wurde.“
- „Welche Notizen sind markiert, weil sich der Code geändert hat? Gleiche sie mit dem Code ab.“
- „Was schlägt die Bereinigung für AGENTS.md vor? Zeig es mir und füge den ersten Vorschlag hinzu.“
- „Welche Notizen wurden Agenten oft übergeben, aber nie benötigt?“
- „Die Notiz zum Build-Befehl betrifft das Projekt Hydor, nicht mich: Verschiebe sie dorthin.“
- „Starte jede Sitzung mit weniger Notizen: nur die 5, die zu meiner Anfrage passen.“
- „Schalte Wiki-Memory nur für das Projekt Taxes 2026 aus und lasse es für die übrigen Projekte eingeschaltet.“
- „Durchsuche alle meine Projekte danach, wie wir den Release-Workflow eingerichtet haben.“
- „Wie sind wir in meinem Shop-Projekt mit Deploys umgegangen? Schau in sein Wiki und seine Unterhaltungen.“
- „Welche meiner früheren Unterhaltungen in diesem Projekt erwähnen die Rechnungsvorlage? Lass die anderen Projekte weg.“
- „Welche Notizen hat seit Monaten kein Agent benötigt? Lösche die zur alten Website.“
- „Merk dir, dass du hier nie `pkill -f` ausführen darfst, und halte mich auf, falls ich es verlange.“
- „Zeig mir die Notiz #123 vollständig und meine archivierten Notizen zum Release.“
- „Die Notiz zur Lissabon-Reise gilt nur bis 12. Mai. Setze dieses Enddatum.“
- „Welche Notizen zu diesem Projekt sind noch ungeprüft? Gleiche sie mit dem Code ab.“
- „Deaktiviere das Lernen aus Unterhaltungen, aber behalte die Bereinigung bei.“
- „Schalte Memory für die Sitzung Steuererklärung aus.“
- „Importiere, was Claude Code und Codex über mich wissen, und zeige mir die Vorschläge vor dem Hinzufügen.“
- „Ich habe vorher einen anderen Agenten verwendet. Übernimm sein Wissen über mich und meine eigenen Skills und zeige mir zuerst die Liste.“
