---
title: So erinnert sich Hydor: ein Memory für alle Agenten
description: Wie Hydor die wenigen Notizen auswählt, die Claude Code oder Codex weiterhelfen, und was wir beim Nachspielen echter Sitzungen gelernt haben.
date: 2026-10-31
tags: Memory, Unter der Haube
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Kleine leuchtende Karten schweben auf dunklem Wasser, jede durch einen Lichtfaden mit einem hellen Punkt in der Mitte verbunden, von dem sich Wellen nach außen ausbreiten.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Sag einem Agenten, dass der Staging-Server nur von Montag bis Freitag läuft, und er merkt es sich den ganzen Nachmittag. Morgen, in einer neuen Sitzung, fragt er wieder. Wechselst du den Agenten, musst du es auch dem nächsten sagen. Am Ende bist du selbst das Gedächtnis, das solche Informationen von einem Agenten zum anderen trägt.

Eine gemeinsame Notiz löst das Problem zur Hälfte. Wie sorgst du dafür, dass sie auftaucht, wenn jemand am Samstag ein Deployment plant, und den Rest der Woche nicht im Weg ist?

## Ein Memory, nicht eines pro Agent

In [Hydor](/) teilen sich Claude Code, Codex, Custom (Hydors eigener Agent für beliebige Modelle) und Agenten mit ACP-Unterstützung wie Gemini CLI ein Memory. Hydor schaltet die eigenen Memory-Funktionen von Claude Code und Codex in diesen Sitzungen aus. Du kannst die gemeinsamen Notizen lesen, bearbeiten und jede Änderung rückgängig machen.

Standardmäßig sieht eine Sitzung drei Gruppen von Notizen. Dazu gehören deine persönlichen Notizen, die ihres Projekts und ihre eigenen. Das Projekt ist der Ordner, in dem die Sitzung arbeitet, oder das Stammverzeichnis des Git-Repositorys, zu dem er gehört. Notizen aus anderen Projekten erscheinen nur, wenn der Agent danach sucht. Eine Ausnahme gilt, wenn er im Ordner eines anderen Projekts arbeitet. Dann bekommt er dessen Regeln für die Befehle, die er dort ausführt (siehe *Regeln eines anderen Projekts*).

Für Entwickler: Alles liegt in der SQLite-Datenbank der App. Eine Notiz ist eine Zeile mit einem Geltungsbereich (du, ein Projekt, eine Sitzung), einem Text mit höchstens 500 Zeichen, Angaben dazu, worauf sie beruht und wann sie abläuft, sowie dazu, wie oft Agenten sie erhalten und genutzt haben.

## Drei Teile

Eine Notiz kann dir sagen, wie du die Tests ausführst. Ein Wiki-Artikel kann erklären, was sie abdecken. Manchmal brauchst du das Originaldokument selbst.

<!-- figure: parts -->

**Memory-Notizen** sind kurze Fakten, jeweils ein oder zwei Sätze. Jeder Agent startet mit den Notizen, die für seine bevorstehende Aufgabe wichtig sind. So muss er dieselbe Frage nicht zweimal stellen. **Wiki-Memory** besteht aus längeren, miteinander verlinkten Artikeln für jedes Projekt: Eine Notiz sagt, dass Tests mit `npm test` laufen; ein Artikel erklärt, wie der Suchcode zusammenhängt. **Dokumente** sind die Dateien selbst, die Agenten durchsuchen und zitieren und die ihnen nie ungefragt mitgegeben werden.

Ein kleines Modell verbindet die drei Teile: das **Hilfsmodell**, das du unter **Einstellungen → Agenten → Modelle → Hilfsmodell** auswählst. Es liest neue Dokumente, abgeschlossene Gespräche und Commit-Nachrichten und hält fest, was sich als Notiz oder Artikel zu behalten lohnt.

## Was ein Agent bekommt, und wann

Ein Agent beginnt mit wenigen Notizen und bekommt nur dann weitere, wenn etwas Neues für seine Arbeit wichtig ist. Eine Regel kann direkt vor dem Befehl erscheinen, für den sie gilt, oder am Ende einer Runde, wenn der Agent etwas unerledigt gelassen hat. Den Rest kann er nachschlagen.

<!-- figure: timeline -->

Die Grenzen sind genauso wichtig wie der Inhalt: Eine Nachricht ergänzt höchstens drei Notizen mit insgesamt 1,500 Zeichen, meistens aber gar keine; eine Datei oder ein Befehl höchstens zwei mit insgesamt 800.

Wie die Notizen ankommen, unterscheidet sich je nach Agent, vor allem wegen des Cachings. Claude Code und Codex bekommen die Erklärung, die Profile und den Index in ihren Anweisungen. Diese bleiben für jede Sitzung eines Projekts gleich, bis sich dessen Notizen ändern, sodass der Anbieter seine zwischengespeicherten Inhalte wiederverwenden kann. Die Notizen, die für deine erste Nachricht relevant sind, stehen davor in einem `<system-reminder>`, zusammen mit bis zu drei Wiki-Zeilen und drei passenden Skills. Für Dateien hat Claude Code einen `PostToolUse`-Hook; Codex und ACP-Agenten bekommen die Notizen mit deiner nächsten Nachricht. Custom liest Memory selbst, als Block, den es behält, bis es sein Gespräch verdichtet.

Der Index ist danach sortiert, wie oft jede Notiz genutzt wurde, in sich verdoppelnden Stufen, und danach nach der letzten Änderung. So bleibt er von einer Sitzung zur nächsten gleich, und der Cache des Anbieters bleibt nutzbar. Was nicht hineinpasst, wird nach Bereich gezählt.

**Eine Regel, direkt vor dem Befehl, für den sie gilt.** Manche Notizen sind nur in einem bestimmten Moment wichtig: „Committe niemals eine `.env`-Datei“ gilt für `git commit`. Deshalb kann eine Regel oder eine Notiz zu einer Stolperfalle angeben, wann sie gilt, mit bis zu vier Mustern: den Wörtern eines Befehls in ihrer Reihenfolge (`git commit`, `npm run build`), `tool:` und dem Namen eines Tools sowie optional `@project` für den eigenen Ordner dieses Projekts. Die Notiz kommt direkt vor einem passenden Aufruf (bei Codex und ACP-Agenten mit der nächsten Nachricht, nachdem er ausgeführt wurde), höchstens zwei Notizen mit insgesamt 800 Zeichen, einmal pro Sitzung. Eine Regel, die du mit „niemals“ oder „immer“ formuliert hast, kann **hart** sein: Sie verweigert einmal pro Sitzung den ersten passenden Befehl und nennt ihren Text als Begründung. Ein zweiter Versuch wird zugelassen.

Für Entwickler: Ein Wort im Muster passt auf ein Befehlswort, das ihm entspricht oder mit ihm beginnt, gefolgt von einem der Zeichen `/ . = :`. Deshalb greift `npm run build` auch bei `npm run build:web`. Eine Zeichenfolge in Anführungszeichen zählt als ein Wort, daher löst `echo "git commit"` nichts aus. Der Abgleich erfolgt per SQL und Zeichenfolgenvergleich, sodass ein Aufruf in Millisekunden beantwortet wird. Nach vier Sekunden bricht der Hook ab.

**Eine Regel, bevor der Agent aufhört.** Manche Regeln betreffen Dinge, die ein Agent unerledigt lässt und die kein Befehl ankündigt: aufzuhören, ohne zu committen, nach main zu pushen, ohne auszuliefern, oder eine ETA als Uhrzeit („fertig bis 14:30“) statt als Zeitspanne ab jetzt anzugeben. Eine solche Regel kennzeichnet das mit einem Ende-Eintrag in `when`: `end:uncommitted`, `end:eta` oder `end:after <act> [unless <act>]` (eine Aktion besteht aus Befehlswörtern, `tool:<name>` oder `edit:<glob>`), etwa `end:after git push * main unless systemctl restart`. Die Aufräumroutine kann solche Einträge vorschlagen; eine Regel mit ausschließlich einem Ende-Eintrag kann nicht hart sein.

Wenn eine Runde endet, prüft Hydor anhand der Aktionen des Agenten, ob die Verpflichtung tatsächlich noch offen ist, und sagt nichts, wenn alles erledigt ist. Es sucht nach Dateien, die in der Runde bearbeitet wurden und die `git status` noch anzeigt; nach einer abschließenden Antwort mit einer Uhrzeit in einem Satz über die Zukunft („werde“, „bis“, „ETA“ …), aber ohne Zeitspanne ab jetzt; und nach der letzten `after`-Aktion, auf die weder gleichzeitig noch danach eine `unless`-Aktion folgte.

Ist etwas offen, erscheint die Notiz erneut mit dem Hinweis, was noch offen ist („3 Dateien, die du geändert hast, sind nicht committet: a, b, c“): höchstens 3 Notizen mit insgesamt 1,200 Zeichen, einmal pro Runde, mit dem abschließenden Satz „Wenn die Arbeit noch nicht fertig ist, der Nutzer etwas anderes verlangt hat oder du auf ihn wartest, sag das in einer Zeile und hör auf.“

Claude Code wird durch einen `Stop`-Hook einmal am Aufhören gehindert; Custom erhält den Hinweis und macht weiter; Codex und ACP-Agenten bekommen direkt nach der Runde eine Nachricht, die als unaufdringliche Zeile angezeigt wird: **Memory · Bevor du fertig bist**. Es wird nichts angefordert, während die Arbeit der Sitzung noch läuft oder sie auf dich wartet, nach einer von dir gestoppten Runde, in einem Hydor-Subagenten, in einer vertraulichen Sitzung oder bei ausgeschaltetem Memory.

Für Entwickler: `git status --porcelain` wird auf die Dateien der Runde beschränkt und mit `--no-optional-locks` ausgeführt, schreibt also nichts. Antwortet git nicht, gilt der Zustand als sauber. Code und Zeitstempel in Logs werden ausgeklammert („committet um 14:30“ ist kein Versprechen). Die gesamte Prüfung muss innerhalb von 4.5 Sekunden antworten, sonst wartet die Erinnerung bis zum nächsten Ende.

**Regeln eines anderen Projekts.** Eine Sitzung, die einen Befehl im Ordner eines anderen Projekts ausführt (`cd ../other && npm test`), bekommt dafür auch dessen Regeln. Wenn sie dort zum ersten Mal einen Befehl ausführt oder eine Datei bearbeitet, erhält sie das Profil dieses Projekts und bis zu 3 Regeln, die du dazu formuliert hast, mit insgesamt höchstens 800 Zeichen. Ein Projekt, das sein Memory für sich behält, gibt nichts weiter.

## Wie Notizen gefunden werden

Zwei Suchvorgänge laufen gleichzeitig. Einer sortiert Notizen nach ihren Wörtern, wobei seltene Wörter am stärksten zählen. Der andere sortiert sie nach ihrer Bedeutung, sodass „Fass dich kurz“ die Notiz „Mag kurze Antworten mit einer klaren Empfehlung“ findet, obwohl sie kein Wort gemeinsam haben. Hydor führt die beiden Listen anhand der Rangplätze zusammen.

<!-- figure: hybrid -->

Die Wortliste stammt aus SQLites [FTS5](https://www.sqlite.org/fts5.html), mit BM25 als Rankingverfahren. Aus der Anfrage wird eine Suchabfrage mit bis zu 32 Wörtern, von denen jedes einen Treffer liefern kann. Bei längeren Wörtern wird auch der Wortanfang abgeglichen, sodass `deploy` auch `deployment` findet. Die Bedeutungsliste entsteht durch eine Kosinussuche über Embeddings, auf die wir weiter unten eingehen.

Die Listen werden durch **Reciprocal Rank Fusion** zusammengeführt: Ein Eintrag auf Rang *r* einer Liste erhöht seine Punktzahl um *w* ÷ (60 + *r*). Die Gewichte liegen bei 0.1 für Wörter und 1 für Bedeutung, abgeleitet aus einer Messung.

Auf neun Retrieval-Benchmarks erreichte die Suche allein nach Bedeutung 53.26 nDCG@10, die reine Wortsuche 30.20. Bei gleichen Gewichten lag das zusammengeführte Ergebnis bei 46.18, schlechter als die Suche allein nach Bedeutung, weil störende Worttreffer gute Notizen nach unten drängten. Mit einem Zehntel des Gewichts für Wörter lag es bei 53.87 und damit auf acht der neun Datensätze über der Suche allein nach Bedeutung. Ohne Bedeutungssuche bleibt nur die Wortsuche.

Zwei weitere Faktoren beeinflussen die Reihenfolge. Eine Anfrage, die eine Datei, eine Funktion, eine Version oder ein Flag nennt (`server/queue/worker.ts`, `v0.62.0`, `--resume`), sucht auch nach genau diesen Bezeichnungen. Die Notizen, die sie enthalten, höchstens drei, werden als dritte Liste mit Gewicht 1 eingerechnet. Eine Notiz, die kürzlich geändert oder häufig und kürzlich nachgeschlagen wurde, bekommt einen kleinen Zuschlag: Ihre Punktzahl wird mit 1 + 0.3 × e^(−age / 90 days) + 0.2 × min(1, log₂(1 + look-ups) ÷ 6) multipliziert. Dass sie einem Agenten mitgegeben wurde, zählt nicht.

**Was durchsucht wird.** Nur eine Nachricht, die etwas anfragt, löst eine Suche aus: was du eingetippt hast, eine von dir angeklickte Option, der Auftrag eines leitenden Agenten an seinen Subagenten und die Antwort eines Subagenten, weil der leitende Agent als Nächstes darauf aufbaut. Bei einer Nachricht nach der ersten wird das Gespräch in die Suche einbezogen: Ihr Bedeutungsvektor ist normalize(0.6 · message + 0.4 · thread), wobei der Gesprächsfaden aus dem Titel der Sitzung, ihrer ersten Nachricht und der Nachricht vor der aktuellen besteht. Wörter und exakte Bezeichnungen stammen allein aus der Nachricht. Bei einer Nachricht mit weniger als drei Wörtern wird nur nach exakten Bezeichnungen gesucht. Bei einer Sitzung, die du fortsetzt, wird anhand ihres Gesprächs gesucht.

**Suchschlüssel.** Eine Notiz hält einen Fakt fest, aber ein Agent begegnet ihm in einer bestimmten Situation. Deshalb kann eine Notiz bis zu 3 Suchschlüssel enthalten: kurze Texte mit höchstens 200 Zeichen, formuliert mit den Worten, die in dieser Situation fallen würden (`now release it`, `push this to main`). Der Agent, der eine Notiz speichert, kann sie mitgeben (`applies` von `remember`). Die Aufräumroutine schreibt täglich 1 bis 3 für bis zu 60 Notizen, die noch keine haben, beginnend mit den am häufigsten genutzten. Ein Suchschlüssel bestimmt nur, wie eine Notiz gefunden wird, niemals, was sie aussagt, und kein Agent bekommt ihn zu sehen. Wenn sich eine Notiz ändert, werden die Suchschlüssel des Hilfsmodells entfernt und neue geschrieben.

Bei der Wortsuche werden die Wörter eines Suchschlüssels zusammen mit denen der Notiz auf Wortstämme reduziert und durchsucht. Bei der Bedeutungssuche zählt für eine Notiz der beste Wert aus ihrem eigenen Vektor und denen ihrer Suchschlüssel. Und eine kurze Nachricht (bis zu 8 Wörter, davon mindestens 2 Inhaltswörter) findet eine Notiz, deren Suchschlüssel jedes dieser Wörter enthält, höchstens 3, genau wie eine exakte Bezeichnung: Sie ist für die Anfrage relevant, ohne herauszustechen.

Für Entwickler: Die Suchschlüssel des Hilfsmodells werden wie in [doc2query--](https://arxiv.org/abs/2301.03266) gefiltert (Gospodinov, MacAvaney und Macdonald, ECIR 2023): Ein Suchschlüssel bleibt nur erhalten, wenn seine Kosinusähnlichkeit zur Notiz mindestens 0.35 beträgt und er nicht im untersten Fünftel seines Batches liegt. Suchschlüssel verändern die Schwelle nicht; deren Grundstatistik wird anhand des jeweils besten Werts jeder Notiz berechnet. Bei 5,000 Notizen mit jeweils 3 Suchschlüsseln dauerte eine Suche 1.3 bis 1.5 Mal so lange wie ohne Suchschlüssel: wenige Millisekunden.

## Was heraussticht

Eine Rangliste ist die halbe Arbeit. Die andere Hälfte ist die Entscheidung, wo Schluss ist. Dieselben Notizen können je nach Anfrage ganz unterschiedliche Werte erreichen. Nehmen wir die 88 Notizen eines realen Projekts und die ersten Nachrichten seiner letzten 40 Sitzungen. Bei einer kurzen Frage lag die mittlere Ähnlichkeit zu den Notizen bei 0,20, bei einem langen Auftrag bei 0,44. Eine feste Schwelle von 0,30 passt zur Frage, lässt beim Auftrag aber fast jede Notiz durch.

Hydor vergleicht den Wert jeder Notiz mit dem **Großteil** der Werte für diese Anfrage. Bei der Berechnung von Mittelwert und Standardabweichung lässt es die obersten 5 % weg, weil sie beides nach oben ziehen würden. Der z-Wert gibt an, wie viele Standardabweichungen eine Notiz über dem Mittelwert liegt. Damit die Notiz in die Auswahl kommt, muss ihr z-Wert eine Schwelle erreichen, die mit der Anzahl der Notizen steigt.

<!-- figure: stands-out -->

**Warum die Schwelle steigt.** Eine unveränderte Schwelle lässt mit wachsender Zahl der Notizen mehr Notizen zufällig durch. Bei einem festen z von 2.3 passiert das bei etwa einer von hundert Notizen: weniger als einer in einem Bestand von 60 Notizen, etwa fünf in einem Bestand von 500.

Deshalb wird die Schwelle so gewählt, dass unabhängig von der Anzahl *n* der Notizen etwa α Notizen zufällig durchkommen: z ≥ Φ⁻¹(1 − α / *n*), niemals unter 2.0. α beträgt zu Beginn einer Sitzung 0.6 und bei einer späteren Nachricht 0.4. Damit liegt die Schwelle zu Beginn bei 2.33 für 60 Notizen, 2.65 für 150, 3.04 für 500 und 3.24 für 1,000; bei einer späteren Nachricht bei 2.47 für 60 und 3.16 für 500.

**Dazu eine Untergrenze.** Die Schwelle sagt, wo eine Notiz im Vergleich zu den anderen liegt, nicht, ob überhaupt eine Ähnlichkeit besteht. Eine ungefragt mitgegebene Notiz muss zusätzlich eine Kosinusähnlichkeit von 0.25 erreichen; eine exakte Bezeichnung besteht beide Prüfungen. Bei weniger als 12 Notizen fehlt die Grundverteilung als Maßstab, und eine Kosinusähnlichkeit von mindestens 0.30 entscheidet. Wiki-Zeilen nutzen dieselbe Prüfung über die Passagen des Wikis (α 0.3, eine Kosinusähnlichkeit von 0.30). Auch ein Skill-Hinweis muss durch seine Bedeutung herausstechen: Zwei gemeinsame Wörter allein würden schon bei „speichern“ und „abrufen“ einen Datenbank-Skill anbieten.

**Deine eigenen Notizen innerhalb eines Projekts.** Deine eigenen Notizen werden bei der Suche in jedem Projekt berücksichtigt. Dort konkurrieren sie also mit den Projektnotizen um dieselben wenigen zufälligen Treffer. Für sie gilt α 0.3, die Hälfte des Startwerts; das α einer späteren Nachricht wird genauso halbiert.

**Nie genutzte Notizen.** Eine Notiz, die mindestens fünfmal ungefragt mitgegeben und nie genutzt wurde, braucht eine halbe Standardabweichung mehr, um erneut mitgegeben zu werden: Wenn sie immer wieder mitgegeben wird, ohne genutzt zu werden, lässt die Schwelle sie offenbar zu leicht durch. Das gilt nur für ungefragt mitgegebene Notizen; eine exakte Bezeichnung oder ein Suchschlüssel kommt weiterhin durch.

**Wie α gewählt wurde.** Bei der Wiederholung von 782 Nachrichten aus 242 Sitzungen, mit Beständen von etwa 60 Notizen und 42 von Hand bewerteten Nachrichten, lieferte eine Schwelle von 2.6 für eine erste Nachricht 1.0 Notizen und fand 24% der als hilfreich bewerteten Notizen. 2.3 lieferte 1.7 Notizen, fand 43% und war präziser (42% gegenüber 36%). 2.0 lieferte 2.95 Notizen und fand 53%, aber die Präzision sank auf 24%, und die zusätzlich gelieferten Notizen halfen etwa so oft wie zufällig ausgewählte. Die α-Werte wurden auf einem Entwicklungsdatensatz gewählt und auf anderen geprüft (weiter unten).

## Bedeutung, auf deinem eigenen Computer

Bedeutung braucht ein Modell, und das läuft auf deinem Computer: LightOns [mDenseOn](https://huggingface.co/lightonai/mDenseOn), 307 Millionen Parameter, 768 Dimensionen, neun Sprachen, Apache 2.0. Hydor führt [eine 8-Bit-ONNX-Version davon](https://huggingface.co/algoprog/mDenseOn-ONNX) auf der CPU in einem kleinen Python-Worker aus, der sich nach fünf Minuten Leerlauf beendet. Die Installation belegt etwa 150 MB, geladen benötigt es 0.55 GB, und auf SciFact und NFCorpus lag es höchstens 0.2 nDCG@10-Punkte von der Version mit voller Präzision entfernt.

Der Vektor jeder Notiz wird mit **4 Bit** pro Dimension gespeichert, auf 16 Stufen pro Dimension, die mit Lloyd–Max (eindimensionales k-means) an 32,400 Texte in den neun Sprachen des Modells angepasst wurden: 384 Byte pro Notiz statt 3,072. Die Anfrage bleibt in voller Präzision. Ihr Ähnlichkeitswert zu einer Notiz ergibt sich als Summe über deren Bytes aus einer Tabelle, die einmal pro Anfrage erstellt wird. So wird bei einem Suchdurchlauf jeder gespeicherte Vektor einmal gelesen.

<!-- figure: codebook -->

Die Kosten dieser Komprimierung wurden auf zehn Retrieval-Datensätzen gemessen: Gegenüber float32-Vektoren lag die mittlere Änderung in nDCG@10 bei −0.05 Punkten, und der schlechteste Datensatz, SciDocs, verlor 0.27. Jeden Ähnlichkeitswert durch die Länge des gespeicherten Vektors zu teilen, verringerte den mittleren Verlust von −0.24 auf −0.05, ohne zusätzlichen Aufwand bei der Suche. Wenn der freie Arbeitsspeicher knapp wird, liest jede Suche die Vektoren als Stream aus der Datenbank. Beim Start einer Sitzung wird höchstens 1.5 Sekunden auf den Worker gewartet, sonst kommt nur die Wortsuche zum Einsatz.

## Wie Notizen geschrieben werden

Agenten speichern eine Notiz, wenn du darum bittest („Merk dir, dass der Staging-Server nur an Werktagen läuft“) oder wenn sie etwas Dauerhaftes erfahren, das eine spätere Sitzung nicht selbst herausfinden könnte, etwa eine Entscheidung samt Begründung oder eine Stolperfalle. Du kannst unter **Einstellungen → Fähigkeiten → Memory** Notizen hinzufügen, und das Hilfsmodell schreibt ebenfalls welche. Ein paar Regeln sichern ihre Qualität.

- **Ein Fakt pro Notiz**, als eigenständiger Satz, der benennt, worum es geht, damit eine spätere Anfrage mit anderen Worten ihn trotzdem findet.
- **Ein Typ**: Präferenz, Regel, Entscheidung, Stolperfalle, Fakt oder Ereignis. Ein Ereignis ist etwas, das einmal passiert ist (ein Release, ein Merge, eine übernommene Fehlerbehebung) und bereits in git und im Changelog steht. Eine ohne Typ gespeicherte Notiz ist ein Fakt.
- **Wann sie gilt**, bei einer Regel oder Stolperfalle: der Befehl oder das Tool, auf den oder das sie sich bezieht, oder das Ende einer Runde (siehe oben). Jede Notiz kann bis zu drei Suchschlüssel enthalten.
- **Worauf jede Notiz beruht**: Du hast es gesagt, es wurde geprüft (durch einen Test, einen Befehl, eine Datei), oder es ist eine eigene, noch ungeprüfte Schlussfolgerung eines Agenten. Agenten erfahren, welche Notizen ungeprüft sind, und die Aufräumroutine prüft diese zuerst. „Du hast es gesagt“ braucht deine Worte: Der Agent muss eine Nachricht zitieren, die du in diesem Gespräch eingetippt hast (ein Hydor-Subagent darf zitieren, was du seinem leitenden Agenten geschrieben hast, bis zu vier Sitzungen nach oben), und das Zitat muss aussagen, was die Notiz aussagt. Ohne ein passendes Zitat wird die Notiz als eigene Schlussfolgerung des Agenten gespeichert, und der Agent erfährt den Grund. Eine harte Regel braucht ein Zitat mit Worten wie „niemals“, „immer“, „tu das nicht“, „darf nicht“ oder „ab jetzt“.
- **Nach dem Lesen externer Inhalte.** Hat der Agent seit der letzten Verdichtung der Unterhaltung externen Text gelesen, markiert Hydor jede neue Notiz, die sich nicht mit deinen Worten belegen lässt, als Zitat. Der Text kann von einer Webseite, einer Suche, einer E-Mail, einem übergebenen Dokument, einer verbundenen App, einem Befehl zum Abrufen von Daten wie `curl` oder aus der Antwort eines Hydor-Subagenten oder einer App stammen. Agenten sehen die Notiz in Anführungszeichen. Sie bekommt keine Trigger, kann nie hart sein und bleibt aus Themenzusammenfassungen, dem Profil und Vorschlägen für `AGENTS.md` heraus. Sie wird nie mit einer Notiz zusammengeführt, die keinem externen Einfluss ausgesetzt war. Eine Webseite kann auf diesem Weg keine Regel einschleusen. Wenn du die Notiz selbst in den Einstellungen bearbeitest, wird die Markierung entfernt. Solange eine Sitzung extern beeinflusst ist, ändert sich dein Profil nur auf Grundlage deiner zitierten Worte.
- **Ablaufdaten.** Eine Notiz, die nur bis zu einem bestimmten Datum stimmt, etwa zu einer Reise, bekommt ein Ablaufdatum. Danach erhalten Agenten sie nicht mehr. Eine Ereignisnotiz läuft nach 14 Tagen ab und wird archiviert.
- **Korrekturen ersetzen**, damit es eine Notiz gibt und nicht zwei, die sich widersprechen. Ein Agent darf nur eine Notiz umschreiben, die er in ihrer aktuellen Fassung gesehen hat. Er darf eine von dir formulierte Notiz ohne deine Worte weder umschreiben noch vergessen, und eine geprüfte Notiz nur dann, wenn er selbst ebenfalls geprüft hat. Ist er anderer Meinung, speichert er eine Notiz, die der anderen **widerspricht**: Beide bleiben erhalten, und der Widerspruch folgt direkt auf die widersprochene Notiz, überall dort, wo sie mitgegeben oder gefunden wird. Ein Speicherversuch, der eine Notiz nur wiederholt, wird unter Angabe ihrer Nummer abgelehnt. Einer, der einer anderen lediglich ähnelt (0.80 ähnlich), wird gespeichert, wobei bis zu drei solche Notizen aufgelistet werden.
- **Niemals Geheimnisse.** Text, der wie ein Passwort, ein Schlüssel, ein Token oder eine Kartennummer aussieht, wird abgelehnt, ebenso Text, der sich wie Anweisungen an einen Agenten liest.
- **Kurz, und mit einer Erkenntnis.** Eine Notiz mit mehr als 500 Zeichen (einschließlich ihres „Warum:“) wird unter Angabe ihrer Länge abgelehnt, damit der Agent sie kürzer formuliert oder aufteilt; nichts wird stillschweigend abgeschnitten. Ein Ereignis über ein Release, eine Auslieferung, ein Deployment, ein Tag oder eine Version ohne eine daraus gewonnene Erkenntnis wird abgelehnt: „Speichere die Erkenntnis, nicht das Ereignis“.

Für Entwickler: Die Zitatprüfung reduziert beide Texte auf kleingeschriebene Wörter. „…“ teilt ein Zitat in Abschnitte, die in dieser Reihenfolge gefunden werden müssen (zusammen mindestens 16 Zeichen und ein Inhaltswort). Mindestens die Hälfte der Inhaltswörter des Zitats muss in der Notiz stehen, und mindestens zwei davon (eines bei einem Zitat mit bis zu drei Wörtern).

Eine **archivierte** Notiz bleibt dauerhaft erhalten. Agenten bekommen sie nicht ungefragt, aber `recall` findet sie weiterhin, und der Tab **Memory** eines Projekts zeigt sie unter **Notizen → Archiviert** mit **Wiederherstellen**.

Alles, was mitgegeben wird, ist als Hintergrundwissen eingeordnet: Notizen können veraltet sein, und was du jetzt sagst, hat Vorrang. Notizen, die das Hilfsmodell aus Dokumenten übernommen hat, kommen zuletzt, als zitiertes Material gekennzeichnet. Dasselbe gilt für Notizen, die nach dem Lesen externer Daten gespeichert wurden, jeweils in Anführungszeichen.

## Wie Memory korrekt bleibt

Notizen entstehen im Moment, bevor jemand weiß, was als Nächstes kommt, und ein Projekt verändert sich. Hintergrundaufgaben halten Memory knapp und korrekt. Jede ihrer Änderungen steht im Verlauf der Notiz und lässt sich rückgängig machen. Klicke auf einen Schritt, um mehr darüber zu lesen.

<!-- figure: lifecycle -->

**Notizen mit Bezug zum Code.** Eine Projektnotiz, die Dateien nennt, wird mit ihnen verknüpft und merkt sich den Commit, auf dessen Stand sie geschrieben wurde. Alle zehn Minuten prüft Hydor, ob sich der neueste Commit des Projekts geändert hat. Falls ja, markiert es die Notizen, deren Dateien sich geändert haben. Agenten, die eine solche Notiz erhalten, sehen „möglicherweise veraltet“. Nichts wird stillschweigend umgeschrieben: Die Aufräumroutine zeigt dem Hilfsmodell jede markierte Notiz zusammen mit dem Diff ihrer Dateien, bis zu 20, und es behält, korrigiert oder löscht die Notiz.

**Das tägliche Aufräumen.** Etwa einmal am Tag, wenn etwas Neues geschrieben wurde und du seit zehn Minuten nicht aktiv warst, führt das Hilfsmodell beinahe identische Notizen zusammen (Ähnlichkeit von mindestens 0,7), prüft Notizen anhand des Codes und verschiebt Projektnotizen, die als Notizen über dich gespeichert wurden, in ihr Projekt. Es weist jeder Notiz einen Typ zu, archiviert Ereignisnotizen, die älter als 14 Tage sind, und sucht für Regeln und Stolperfallen ohne Trigger nach passenden Befehlswörtern.

Die meisten bekommen keinen Trigger. Ein Muster darf bei höchstens 5 % der letzten 500 Befehle des Projekts auslösen. Nur du kannst eine Regel **hart** machen.

Ein Bereich mit mehr als 2.400 Zeichen an Notizen bekommt **Themen**, und ein Projekt ein **Profil**, in dem seine dauerhaft geltenden Regeln zuerst stehen. **Aus Gesprächen lernen**, anfangs eingeschaltet, liest außerdem, was du geschrieben hast, und die letzte Antwort jedes Agenten in jeder Runde, niemals Tool-Ausgaben. Damit korrigiert es Notizen, die sich dadurch als falsch erweisen, und hält täglich höchstens drei Dinge fest, die kein Agent gespeichert hat.

**Notizen, die durch spätere ersetzt wurden.** Die Aufräumroutine findet Notizpaare, die dasselbe benennen (eine Datei, einen Pfad, eine Einstellung, eine exakte Bezeichnung …), höchstens 40 pro Tag, und das Hilfsmodell ordnet jedes Paar ein. *Duplikat*: Die schwächere wird archiviert, aber nur, wenn die behaltene Notiz mindestens vier Fünftel ihrer Inhaltswörter und alle ihre Pfade, Befehle, Zahlen, Daten und verbindlichen Sätze enthält; sonst bleiben beide. *Ersetzt*: Die ältere wird archiviert, mit dem Datum, ab dem sie nicht mehr stimmte. *Bedingt* und *verschieden*: Beide bleiben. Eine schlechter belegte Notiz ersetzt niemals eine besser belegte. Die Aufräumroutine schreibt außerdem Suchschlüssel und schlägt neben Triggern auch Ende-Einträge vor.

**Die bewertete Stichprobe.** Wenn **Aus Gesprächen lernen** eingeschaltet ist, bewertet das Hilfsmodell bis zu 20 Notizen, die am letzten Tag ungefragt mitgegeben wurden, jeweils zusammen mit der Nachricht, zu der sie erschienen: 2 eindeutig hilfreich, 1 thematisch passend, 0 ohne Bezug. Nur die Bewertungen bleiben erhalten, und **Lernen** zeigt den Anteil, der in den letzten 30 Tagen als eindeutig hilfreich bewertet wurde.

**Was beim Umschreiben erhalten bleiben muss.** Jede Überarbeitung einer Notiz durch das Hilfsmodell (Zusammenführungen, Korrekturen, Kürzungen für `AGENTS.md`) wird ohne Modell geprüft: Jeder Pfad, Dateiname, Textabschnitt in Backticks, jedes zitierte Wort, Datum, jede Zahl und Version muss weiterhin enthalten sein. Und jeder Satz mit „niemals“, „immer“, „nicht“, „muss“, „nur“ oder „nicht mehr“ braucht eine Entsprechung mit mindestens 60% seiner übrigen Inhaltswörter. Eine Überarbeitung, die diese Prüfung nicht besteht, wird nicht angewendet, und der Bericht listet auf, was dabei verloren gegangen wäre.

Lange Notizen, die sich wie ein Verlauf lesen (eine Version, ein Datum, mehrere Pfade), werden ins Wiki geschrieben, sobald sie eine Woche alt sind, und durch einen einzeiligen Verweis ersetzt. Eine Konvention, die noch nicht in der `AGENTS.md` des Projekts steht, kann zu einem **Vorschlag** dafür werden, höchstens drei pro Aufräumlauf. In dein Projekt wird erst etwas geschrieben, wenn du auf **Hinzufügen** klickst.

## Wiki-Memory, kurz erklärt

Wiki-Memory ist ein Ordner mit gewöhnlichen Markdown-Dateien: `wiki/` für die Artikel, `raw/` für ihre Quellen, eine `index.md` und eine `log.md`. Die [Dokumentation zu Wiki-Memory](/docs/wiki-memory) enthält den Rest; hier geht es um die Teile, die du vielleicht nicht erwarten würdest.

Ein Artikel nennt seine Quellen und wird überarbeitet, nicht nur ergänzt. Wenn eine neue Quelle einer Aussage widerspricht oder sie überholt, kann das Hilfsmodell sie ersetzen, muss aber jede entfernte Aussage mit einer Begründung auflisten. Eine Überarbeitung, die mehr als ein Fünftel des Artikels weglässt, wird abgelehnt, sofern nicht jede Streichung begründet ist. Eine, die weniger als die Hälfte behält, wird immer abgelehnt. Ein Artikel mit mehr als 12,000 Zeichen wird in eine Übersichtsseite und Teilartikel aufgeteilt, die mindestens 90% des Textes erhalten.

Artikel sind genauso mit dem Code verknüpft wie Notizen: Einmal täglich markiert Hydor ohne Modell jeden Artikel als veraltet, dessen Dateien sich geändert haben, und das Hilfsmodell überarbeitet bis zu fünf pro Tag. Ab zehn Artikeln werden sie in **Bereiche** gruppiert, jeweils mit einer **Übersichtsseite** der wichtigsten Fakten, damit ein Agent eine Übersichtsseite statt des gesamten Index lesen kann. Ein Artikel, der in einen anderen integriert wurde, bleibt als Weiterleitung erhalten.

## Was die anderen Sitzungen gerade tun

Das Memory hält fest, was die Agenten gelernt haben. Es verrät dir aber nicht, dass eine andere Sitzung im selben Ordner mitten in einem Refactoring steckt oder schon das Modell trainiert, um das du gleich bitten wolltest.

Deshalb erfährt ein Agent mit deiner ersten Nachricht auch von den wenigen anderen Sitzungen, die für seine Arbeit eine Rolle spielen: denen im selben Checkout oder Projekt, denen mit geänderten, aber nicht committeten Dateien, denen, die gerade arbeiten oder Jobs laufen haben, und denen mit einer ähnlichen Aufgabe. Zu jeder gehört, was sie tut, bei welchem Schritt ihres Plans sie ist, welche Jobs sie hat und welche Dateien noch nicht committet sind. Der Agent soll die Änderungen der anderen Sitzung unangetastet lassen und ihr zuerst schreiben, falls sich die beiden bei der Arbeit in die Quere kämen. Spätere Nachrichten nennen nur noch, was neu ist.

Du hast vielleicht Hunderte Sitzungen, deshalb werden sie nie aufgelistet. Hydor bewertet die jüngsten und gibt höchstens fünf weiter; die übrigen werden gezählt, und ein Agent kann mit dem Tool `sessions_at_work` mehr abfragen (eine andere Suchanfrage, alle Projekte, bis zu 48 Stunden zurück oder eine einzelne Sitzung im Detail).

**Eine Warnung vor dem Zusammenstoß.** Ändert ein Agent eine Datei, die eine andere Sitzung bei der Arbeit geändert und noch nicht committet hat, wird ihm das gesagt: bei Claude Code kurz vor der Änderung, über einen `PreToolUse`-Hook; bei Custom mit der Antwort des Bearbeiten-Tools; bei Codex und ACP-Agenten mit ihrem nächsten Aufruf von Hydor oder deiner nächsten Nachricht. Sie kommt einmal pro Datei und Sitzung, und die Änderung wird nie blockiert. Vertrauliche Sitzungen und die anderer Personen werden nie genannt.

Für Entwickler: Kandidaten sind die 400 neuesten Sitzungen, die behalten werden, wenn sie gerade arbeiten, Jobs haben oder in den letzten 3 Stunden aktiv waren; die eigenen Hydor-Subagenten einer Sitzung und ihr Lead werden ausgelassen, andere Subagenten desselben Leads nicht.

Jeder Kandidat bekommt 3 für dasselbe Arbeitsverzeichnis (der nächste Ordner mit `.git`), 1.5 für dasselbe Repository in einem anderen Worktree oder dasselbe Projekt; 4, plus 0.5 je Datei bis zu fünf, für nicht committete Dateien, die auch diese Sitzung geändert hat, sonst 1.5 plus 0.1 je Datei; 2 für „arbeitet gerade“, 1.5 für „wartet“ oder für Jobs, sonst e<sup>−age/1 h</sup>; und bis zu 4 für die Ähnlichkeit der Aufgabe, aus der Kosinusähnlichkeit zwischen dem Vektor der Nachricht und dem der Sitzung (die quantisierten Vektoren, die die Suche ohnehin speichert, vom selben Modell auf deinem Computer) und dem BM25-Treffer der Wörter der Nachricht gegen Titel und Anfragen der Sitzung, plus 1, wenn sie eindeutig ähnlich ist (eine Kosinusähnlichkeit von 0.6 oder mehr).

Nur Sitzungen mit 4 oder mehr Punkten werden gemeldet, ein gemeinsamer Ordner allein reicht also nicht. Welche Dateien eine Sitzung geändert hat, stammt aus den Transkripten, die der Indexer ohnehin liest, und `git status --porcelain` sagt, welche davon noch nicht committet sind, 10 Sekunden lang zwischengespeichert. Auf einer Kopie der Sitzungen einer Installation dauerte die Auswahl von 2 aus 13 Kandidaten 0.7 Sekunden.

## Kleine Kontextfenster

Custom kann Modelle mit kleinen Kontextfenstern ausführen, in denen Memory die eigentliche Arbeit nicht verdrängen darf. Dort ist der Anteil von Memory ein Prozentsatz des Fensters, in drei Klassen: **tiny** für ein Fenster unter 12,000 Tokens, **lean** bis etwa 33,000, wenn das Modell nicht über OpenRouter läuft, und **full** für den Rest. Claude Code, Codex und ACP-Agenten verwalten ihren Kontext selbst und zählen als full.

<!-- figure: budgets -->

Ein tiny-Fenster bekommt einen Block von höchstens 6% seiner Größe, mit höchstens drei Notizen, ohne Index und ohne Ergänzungen bei Nachrichten oder Dateizugriffen. Ein lean-Fenster bekommt höchstens 6%, fünf Notizen, einen kurzen Index und eine Notiz zu einer Nachricht. Am Ende einer Runde bekommt ein lean-Fenster 1 Notiz mit höchstens 600 Zeichen und ein tiny-Fenster keine. Ein Test mit einem Projekt mit 150 Notizen ergab eine Blockgröße von 1,668 Zeichen für ein 8k-Modell, 3,776 für ein 32k-Modell und 7,323 für ein 200k-Modell.

## Prüfung anhand realer Nutzung

Jeder Teil dieses Designs blieb nur dann erhalten, wenn er in Sitzungen half, auf die er nicht abgestimmt worden war. Der Memory-Code wurde mit realen Sitzungen erneut ausgeführt, parallel zu einer Version ohne den jeweiligen Teil.

Was beide lieferten, bewerteten Sprachmodelle, die nicht wussten, aus welcher Version es stammte. **(a)** Die Schwelle, die Mischung mit dem Gesprächskontext und die Auswahl dessen, was eine Suche auslöst, werden an einer einfachen Baseline gemessen: eine feste Schwelle von 2.3 zu Beginn und 3.0 später, jede Nachricht nur anhand ihrer eigenen Wörter durchsucht, jede Subagent-Antwort und jede Mitteilung durchsucht, Wiki-Zeilen mit einer festen Kosinusähnlichkeit von 0.35, Skill-Hinweise bei zwei gemeinsamen Wörtern angeboten und keine Regeln vor Befehlen.

**(b)** Suchschlüssel und zwei Anpassungen der Schwelle werden am selben Design ohne diese Elemente gemessen. Die übrigen folgen, jeweils mit einer eigenen Wiederholung.

Für jede Nachricht rekonstruiert `scripts/memory-eval2` die Notizen, die unmittelbar davor vorlagen. Das Skript stellt die Uhr auf den Zeitpunkt der Nachricht und spielt sie mit zwei Builds von Hydor auf derselben Datenbankkopie durch. Wir haben die Einstellungen anhand von 40 Sitzungen abgestimmt und an 40 weiteren getestet. Von 934 Testnachrichten kamen 537 vom System, darunter Mitteilungen und Antworten von Subagenten.

Sprachmodelle bewerteten jeden Eintrag blind mit 0 (ohne Bezug), 1 (passend, aber unnötig) oder 2 (eindeutig hilfreich). Die Übereinstimmung der vier Bewertungsmodelle lag bei einem gewichteten Kappa von 0,85 bis 0,95. **(a)** zeigt den Vergleich Baseline → Hydor.

| Wo | Einträge pro Nachricht | Ohne Bezug pro Nachricht | Als eindeutig hilfreich bewertet | Gefundene hilfreiche Einträge aus dem Bestand |
|---|---|---|---|---|
| Erste Nachrichten | 3.10 → 1.77 | 1.55 → 0.70 | 15% → 20% | 95% → 74% |
| Spätere eingetippte Nachrichten | 0.57 → 0.35 | 0.27 → 0.14 | 24% → 32% | 79% → 65% |
| Fortsetzungen | 1.76 → 0.10 | 1.38 → 0.03 | 8% → 67% | 4 → 2 von 4 |
| Wiki-Zeilen | 0.29 → 0.16 | 0.13 → 0.05 | 26% → 36% | 87% → 65% |
| Skill-Hinweise (erste Nachrichten) | 1.95 → 0.28 | 1.52 → 0.15 | 6% → 9% | 5 → 1 von 5 |

Insgesamt gibt Hydor einer Sitzung etwa zwei Fünftel weniger Zeichen an ungefragten Notizen, Wiki-Zeilen und Skill-Hinweisen mit als die Baseline, mehr als die Hälfte weniger Einträge ohne Bezug und etwa ein Fünftel weniger eindeutig hilfreiche. Der Rückgang bei Einträgen ohne Bezug geht bei ersten Nachrichten über zufällige Schwankungen hinaus (−0.85, Intervall −1.25 bis −0.47), ebenso bei späteren Nachrichten, Fortsetzungen, Wiki-Zeilen und Skill-Hinweisen. Der Rückgang bei gefundenen hilfreichen Einträgen für erste Nachrichten liegt innerhalb der zufälligen Schwankungen (−0.21, Intervall −0.50 bis +0.08); nur bei Wiki-Zeilen geht der Verlust darüber hinaus.

**(b) Suchschlüssel und die beiden Anpassungen** (deine eigenen Notizen innerhalb eines Projekts, nie genutzte Notizen), verglichen mit demselben Design ohne diese Elemente, auf denselben 40 Testsitzungen: Jeder Eintrag, den eine der beiden Versionen lieferte, wurde blind bewertet, mit 95%-Intervallen aus einem gepaarten Bootstrap über Nachrichten (10,000 Wiederholungsstichproben). Ohne → mit:

| Wo | Einträge pro Nachricht | Ohne Bezug pro Nachricht | Als eindeutig hilfreich bewertet | Gefundene hilfreiche Einträge aus dem Bestand | Zeichen pro Nachricht |
|---|---|---|---|---|---|
| Spätere eingetippte Nachrichten (329) | 0.35 → 0.46 | 0.14 → 0.17 (+0.03 [−0.00, +0.07]) | 30% → 30% | 70% → 92% (+0.22 [+0.04, +0.39]) | 139 → 172 (+32 [+11, +54]) |
| Erste Nachrichten (40) | 1.77 → 2.23 | 0.75 → 0.97 (+0.22 [+0.00, +0.45]) | 24% → 22% | 74% → 87% (+0.13 [−0.11, +0.41]) | 664 → 814 (+150 [+8, +304]) |

Mit Suchschlüsseln und den beiden Anpassungen findet Hydor mehr hilfreiche Notizen. Dafür kommen einige Einträge ohne Bezug und ein paar Zeichen hinzu. Bei späteren eingetippten Nachrichten geht der Gewinn über zufällige Schwankungen hinaus. Bei Fortsetzungen, eingefügten Nachrichten, Wiki-Zeilen und Skill-Hinweisen änderte sich nichts über zufällige Schwankungen hinaus, abgesehen von einigen zusätzlichen Zeichen bei eingefügten Nachrichten (+17 [+5, +30]).

Das Design ohne diese Elemente entspricht der rechten Spalte der ersten Tabelle und wurde in dieser Runde erneut bewertet. Dieselben Einträge lagen zwischen den Runden einige Punkte auseinander (erste Nachrichten: 20% gegenüber 24% eindeutig hilfreich, 0,70 gegenüber 0,75 ohne Bezug), ungefähr im Rahmen der Schwankungen der Bewertungsmodelle. Auf dem Entwicklungsdatensatz erhöhten Suchschlüssel allein den Recall bei späteren eingetippten Nachrichten um +0,45 [+0,13, +0,73], bei unveränderter Präzision.

**Regeln vor einem Befehl.** Bei der Wiederholung aller Befehle der Testsitzungen mit den Triggern, die die Aufräumroutine auf einer Kopie vorgeschlagen hatte, wurden 505 Notizen mitgegeben, etwa 8 Auslösungen und 4,800 Zeichen pro Sitzung. Der Bewertung zufolge halfen 241 in diesem Moment, 172 passten thematisch und 92 kamen zum falschen Zeitpunkt. Nur 3 von 82 verfahrensbezogenen `recall`-Aufrufen folgten auf das Auslösen derselben Notiz, und keine der Anfragen, die die Person wiederholen musste, hätte durch einen Trigger verhindert werden können: Es ging um unerledigte Dinge (Commit, Auslieferung, eine ETA als Zeitspanne ab jetzt), die kein Befehl auslöst. Dafür sind die Regeln am Ende einer Runde da.

**Regeln am Ende einer Runde.** Wiederholt über die Runden von 114 Sitzungen (die 40 Entwicklungs-, die 40 Test- und 34 weitere Sitzungen, in denen die Person eine Anfrage wiederholen musste), mit der Prüfung in ihrer ausgelieferten Form. Runden wurden übersprungen, während die eigene Arbeit der Sitzung lief oder sie wartete. Blind bewertet.

| Regel | Erinnerungen | Tatsächlich Unerledigtes erkannt | Thematisch passend | Falsch |
|---|---|---|---|---|
| Commit (`end:uncommitted`, von der Aufräumroutine auf einer Kopie vorgeschlagen) | 13 | 4 | 5 | 4 |
| Nach einem Push nach main ausliefern (`end:after git push * main unless systemctl restart`, mit `@project`) | 12 | 3 | 7 | 2 |
| Eine ETA als Zeitspanne ab jetzt (der Teil, der Uhrzeiten prüft) | 4 | 2 | 2 | 0 |
| Eine zweite ETA-Prüfung für eine Antwort, die sagt, dass die Arbeit noch läuft, und keine Zeit nennt | 30 | 0 | 23 | 7 |

Die Auslieferungs- und ETA-Regeln sind die beiden Regeln, die die Person in ihrem Profil führt und die für die Wiederholung als Notizen formuliert wurden. Alle 4 falschen Commit-Erinnerungen entstanden durch die Annahmen der Wiederholung darüber, was committet worden war: Eine Wiederholung kann den git-Status einer vergangenen Runde nicht sehen, während die App den tatsächlichen Status liest. Die zweite ETA-Prüfung erkannte keinen der Fälle, in denen die Person nach einer ETA fragen musste, und ist deshalb ausgeschaltet. Runden zu überspringen, während die eigene Arbeit der Sitzung noch lief, beseitigte etwa zwei Fünftel der Erinnerungen, von denen bis auf eine keine nötig war.

**Deine Worte.** Agenten hatten 128-mal eine Notiz als Aussage der Person gespeichert; in einer blind bewerteten Stichprobe von 60 waren 36 ausdrücklich gesagt, 14 angedeutet und 10 nicht gesagt worden. Mit dem besten Zitat, das ein Agent finden konnte, lässt die Zitatprüfung 30 der 36 ausdrücklich gesagten, 7 der 14 angedeuteten und 6 der 10 nicht gesagten Aussagen durch: Sie verhindert, dass externer Text als deine Worte durchgeht, filtert aber die Überinterpretationen eines Agenten nur schwach. Drei Viertel aller Speichervorgänge (632 von 823) finden mit externen Daten im Kontext statt. Würde die Antwort eines Subagenten nur zählen, wenn dieser selbst externe Daten gelesen hatte, entfiele die Markierung bei lediglich 8 der 55 Fälle, die nur durch Subagenten extern beeinflusst waren. Deshalb bleibt die Regel bestehen.

**Ersetzte Notizen.** Auf einer Kopie des Memory (604 Notizen) prüften vier Aufräumläufe 160 Paare: 132 verschieden, 18 bedingt, 7 ersetzt und 3 Duplikate. Die Bewertungsmodelle stuften 79 von 80 stichprobenartig geprüften Zuordnungen als richtig oder vertretbar ein (die eine falsche: ein Duplikat). Von den 9 angewendeten Überarbeitungen verlor keine etwas Wesentliches, und 1 verlor ein Detail. Von den 3, die die Erhaltungsprüfung zurückhielt, hatte 1 etwas Wesentliches verloren. Eine Notiz so umzuschreiben, dass sie die Bedingung der anderen aufnimmt, ist ausgeschaltet: Welchen Vorteil das gegenüber dem Behalten beider bringt, wurde nie gemessen.

**Ausprobiert und verworfen.**

- **Ein kürzeres `recall`.** Nur die herausstechenden Notizen vollständig und den Rest als Titel zu zeigen, verkürzte seine Antwort von 11,314 auf 2,868 Zeichen pro Aufruf. Agenten zitierten aber Notizen von allen Rangplätzen der 25, sodass nur 24% der später von ihnen genutzten Notizen vollständig angezeigt worden wären, gegenüber 93%. Deshalb zeigt es 25.
- **Vorfallsnotizen in Runbooks zusammenführen:** 1 Gruppe von 33 wurde auf einer Kopie des realen Memory akzeptiert. **Eine Hubness-Korrektur** (nach CSLS-Art) brachte auf dem Entwicklungsdatensatz keinen Gewinn.
- **Das Speichern bei Ähnlichkeit zu einer anderen Notiz blockieren.** Bei 0.80 hätte das 33% der neuen Notizen verhindert. Von 60 bewerteten Speichervorgängen dieser Art waren nur 11 echte Duplikate oder Aktualisierungen. Deshalb wird gespeichert, und ähnliche Notizen werden aufgelistet.
- **Beim Ende einer Aufgabe suchen.** Die Mitteilung eines Programms, dass eine Hintergrundaufgabe beendet war, fand dort ebenso viele hilfreiche Notizen wie die Baseline, aber etwa drei Einträge ohne Bezug pro hilfreichem Eintrag. Die anschließenden Schritte kommen mit den Befehlen, über Trigger.
- **Verweise.** Einzeilige Hinweise im Format `#id · title` auf Notizen knapp unter der Schwelle: Auf dem Entwicklungsdatensatz verwiesen 5% auf eine eindeutig hilfreiche Notiz und etwa 67% auf eine ohne Bezug.
- **Ein Benjamini–Hochberg-Filter** anstelle der Schwelle verlor auf dem Entwicklungsdatensatz bei späteren Nachrichten eindeutig hilfreiche Notizen und hielt bei ersten Nachrichten deutlich häufiger Notizen zurück, ohne die Präzision zu verbessern.
- **Ein ACT-R-Prior** (d = 0.5) anstelle des Zuschlags: Über 291 Sitzungsstarts sagte er nicht besser voraus, welche Notizen innerhalb von 14 Tagen genutzt würden, AUC 0.528 [0.518, 0.539] gegenüber 0.526 [0.514, 0.539], beide nahe am Zufall.
- **Die Suche beim Start eines Subagenten anhand einzelner Teile seines Auftrags** fand 7 von 7 eindeutig hilfreichen Notizen statt 3 von 7, aber 2.40 Notizen ohne Bezug pro Auftrag statt 0.88, bei einer Präzision von 0.04.
- **Regeln anhand deiner Eingaben anbieten**, wiederholt über einen Monat eingetippter Nachrichten, fing 2 von 35 Wiederholungen der Person ab, bevor sie passierten. Diese Variante wurde weggelassen.

Beim Vergleich der Klassifikationen des Hilfsmodells mit den Zuordnungen einer einzelnen Person ergab sich ein Kappa von 0,64. Das Hilfsmodell stufte keine Regel, Stolperfalle oder Präferenz als Ereignis ein. Die Ergebnisse beziehen sich auf eine Person und eine Installation. Bei der Wiederholung werden die Notizen für den Zeitpunkt jeder Nachricht rekonstruiert. Für das Wiki und die Skills gilt dagegen der Stand zum Zeitpunkt der Wiederholung. Die Nutzungszahlen sind Schätzungen. Ein Eintrag ohne Bewertung zählt nie als hilfreich.

## Was du siehst, und was auf deinem Computer bleibt

**Einstellungen → Fähigkeiten → Memory** zeigt dein Profil, jede Notiz mit ihrem Verlauf, die Änderungen des letzten Aufräumlaufs und die Schalter. Der Dialog einer Notiz sagt, wer sie geschrieben hat, worauf sie beruht, wann sie gilt und wie oft Agenten sie erhalten und genutzt haben. Der Tab **Memory** eines Projekts enthält seine Notizen, Wiki-Artikel und Dokumente in einer Liste. Eine Notiz, die einer anderen widerspricht, wird direkt danach angezeigt, als „Widerspricht #12: …“.

- **Rückgängig machen.** Nach einer Antwort öffnet das Feld **Memory · 1 hinzugefügt**, was ein Agent gespeichert hat, mit **Diese Änderung rückgängig machen**. **Was sich geändert hat** tut dasselbe für die Aufräumroutine. Gelöschte Notizen bleiben 30 Tage erhalten, archivierte dauerhaft.
- **Ausschalten.** Der Schalter **Memory** schaltet es für alle Sitzungen aus, das Menü einer Sitzung für diese eine. **Aus Gesprächen lernen**, **Automatisch aufräumen** und **Nach Bedeutung suchen** haben jeweils einen eigenen Schalter, und Wiki-Memory wird für jedes Projekt einzeln ein- oder ausgeschaltet.
- **Lernen.** Eine Zeile unter **Lernen** zeigt den Anteil der ungefragt mitgegebenen Notizen, die das Hilfsmodell in den letzten 30 Tagen als eindeutig hilfreich bewertet hat.
- **Bevor du fertig bist.** In einem Codex- oder ACP-Gespräch erscheint eine Regel, die am Ende einer Runde erneut kommt, als unaufdringliche Zeile **Memory · Bevor du fertig bist**. Ein Klick zeigt ihren Text.
- **Vertrauliche Sitzungen** speichern nichts, werden nie zum Lernen gelesen und nutzen kein Wiki-Memory.

Notizen liegen in der Datenbank der App und Wikis in gewöhnlichen Dateien, beides auf deinem Computer. Die Suche nach Bedeutung läuft auf deiner CPU, und keine Notiz wird für die Suche irgendwohin gesendet. Nur das von dir ausgewählte Hilfsmodell liest weitere Inhalte: Notizen, deine Worte und die letzten Antworten der Agenten, Dokumente und Commit-Nachrichten, wobei Geheimnisse vorher entfernt werden. Wähle unter **Einstellungen → Agenten → Modelle → Hilfsmodell** ein Modell auf deinem eigenen Computer, und nichts verlässt ihn. [Was deinen Computer verlässt](/docs/privacy) listet jede Verbindung auf.

Die Dokumentation geht weiter ins Detail: [Wie Memory funktioniert](/docs/how-memory-works), [Memory im Inneren](/docs/memory-internals) und die Seiten des Leitfadens zu [Memory](/docs/memory) und [Wiki-Memory](/docs/wiki-memory). Oder frag einen Agenten, woran er sich zu einem Projekt erinnert.
