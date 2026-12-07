# Jobs

Unter „Jobs“ findest du die lange Arbeit deiner Sitzungen im Hintergrund in einer durchsuchbaren Liste: Trainingsläufe, Indexierung, Downloads und Subagents. Für jeden Job siehst du, wie lange er schon läuft, wie weit er ist und wie lange er ungefähr noch braucht, was auf den Start wartet und worauf, und wie abgeschlossene Jobs geendet haben. Du kannst die Ausgabe lesen und den Job dort stoppen. Außerdem kannst du einen Agenten bitten, eine Sache nach der anderen auszuführen.

![Die Jobs-Seite mit Suche, Statusfiltern und aufklappbaren Projektgruppen](images/jobs.webp)

## Was Jobs anzeigt

Klicke in der Leiste auf **Jobs** oder öffne [Jobs](/jobs). Auf dem Smartphone findest du die Seite unten in der Schublade bei den Werkzeugen. Eine Zahl auf dem Symbol zeigt, wie viele Jobs gerade laufen.

Ein Job ist eines der folgenden:

- eine Hintergrundaufgabe einer deiner Sitzungen: ein Befehl, ein Monitor (eine Überwachung eines Logs oder eines Programms) oder ein Subagent des Programms des Agenten selbst, etwa von Claude Code. Sitzungen, die du außerhalb von Hydor ausführst, in VS Code oder in einem Terminal, zeigen ihre Jobs ebenfalls an;
- Arbeit, die ein Agent als Job gestartet oder von selbst weiterlaufen lassen hat (siehe [Wie Agenten Arbeit hierher bringen](#how-agents-put-work-here));
- ein [SLURM-Job](#slurm-jobs), den ein Agent abgeschickt hat, auf diesem Computer oder auf einem Cluster, den er über ssh erreicht;
- ein Durchlauf aus [Experimente](/guide/experiments), der läuft oder in seiner Warteschlange wartet;
- ein Hydor-Subagent, eine Sitzung, die eine andere Sitzung für einen Teil ihrer Aufgabe gestartet hat, solange er arbeitet (siehe [Subagents](/guide/sessions#subagents)).

Gib etwas in **Jobs suchen** ein, um Arbeit nach Name, Sitzung, Projekt, Tag, Befehl, Job-ID oder Cluster zu finden. Du kannst auch nach Status, Warteschlangengrund, Fortschritt oder der letzten Ausgabezeile suchen. Jedes Wort kann aus einem anderen Teil des Jobs stammen. Zum Beispiel findet `unity evaluation` eine Evaluation anhand des Clusters, auf dem sie läuft.

**Aktiv** ist die Startansicht. Sie zeigt laufende Jobs, wartende Jobs und Server. Öffne das Statusmenü, um nur eine dieser Gruppen zu sehen, wähle **Abgeschlossen** oder **Fehlgeschlagen** für frühere Jobs oder **Alle**. Wenn du suchst, bevor du einen Status auswählst, wird in **Alle** gesucht. Mit **Alle Projekte** und **Alle Tags** kannst du jede Ansicht eingrenzen. Die Seite aktualisiert sich von selbst.

## In Arbeit

Jobs sind nach Projekt gruppiert. Jede Projektüberschrift zeigt, wie viel Arbeit dort läuft oder wartet. Klicke auf die Überschrift, um das Projekt ein- oder auszuklappen. Jobs ohne Projekt stehen unter **Kein Projekt**. Die Zahl in der Leiste zählt laufende Jobs ohne Server.

Eine Jobzeile zeigt Name und Status sowie, falls verfügbar, die Sitzung. Fehlt ein Sitzungstitel, kann eine Befehlsvorschau zeigen, was ausgeführt wird. Klicke auf die Zeile, um [das Panel des Jobs](#a-jobs-panel-and-stop) mit dem vollständigen Sitzungstitel, Befehl und Ausgabe zu öffnen.

Das Menü **⋯** enthält **Details und Ausgabe**, **Sitzung öffnen** (**Lauf öffnen** bei einem Durchlauf aus Experimente), **Tags bearbeiten …**, **Zu Server verschieben** oder **Zu Läuft verschieben** (siehe [Server](#servers)) sowie **Stoppen**, wenn der Job gestoppt werden kann.

## Läuft

Ein laufender Job zeigt, wie lange er schon läuft („läuft seit 12 Min. 05 Sek.“). Wenn der Job angibt, wie weit er ist, gibt es einen Fortschrittsbalken mit einer Prozentangabe; zeige auf den Balken, um den eigenen Zählstand des Jobs zu sehen, etwa „Schritt 120/500“. Gibt es keine verbleibende Zeit anzuzeigen, steht dieser Zählstand unter dem Balken.

### Verbleibende Zeit

Gibt es einen Anhaltspunkt, steht in der Zeile „noch etwa 1 Std. 12 Min.“. Die App nimmt den ersten der folgenden Anhaltspunkte, den sie hat:

1. die verbleibende Zeit, die der Job selbst ausgegeben hat, wie es viele Fortschrittsbalken tun;
2. wie schnell sein Fortschritt bisher vorangekommen ist;
3. die Schätzung, die der Agent beim Start des Jobs angegeben hat;
4. wie lange derselbe Befehl im selben Ordner zuvor gebraucht hat, wenn er in der letzten Woche gut beendet wurde.

Zeige auf die Zeit, um zu sehen, welcher es ist; das Fenster des Jobs nennt ihn ebenfalls. **(geschätzt)** daneben bedeutet, dass es nur ein grober Wert ist: eine einzelne Fortschrittsmessung, die Schätzung des Agenten oder ein früherer Durchlauf. Ist ein Job länger gelaufen als erwartet, steht stattdessen **länger als geschätzt**. Gibt es keinen Anhaltspunkt, wird keine Zeit angezeigt.

## In der Warteschlange

Ein Job in der Warteschlange ist noch nicht gestartet. Seine Zeile sagt, warum:

- **Wartet auf** und die Namen anderer Jobs: Der Job startet, sobald alle erfolgreich beendet sind. Klicke auf einen Namen, um den Job zu öffnen. Das Panel eines Jobs, auf den andere warten, zeigt **Dann** und die nachfolgenden Jobs;
- **Als Nächstes in der Warteschlange** und der Name der Warteschlange oder ihr Platz, etwa „3. in der Warteschlange gpu“: Eine Warteschlange führt jeweils einen Job aus, in der Reihenfolge ihres Eintreffens, über alle deine Sitzungen hinweg. Der Erste in der Reihe wartet unter Umständen noch auf einen anderen Job, und die dahinter warten ebenfalls;
- **Wartet auf eine freie GPU** oder **Wartet auf einen freien Platz**: Ein Durchlauf aus Experimente wartet auf Platz (siehe [Wie die Warteschlange auswählt](/guide/experiments#how-the-queue-chooses));
- ein [SLURM-Job](#slurm-jobs) sagt, warum sein Cluster ihn zurückhält, etwa „In der Warteschlange des Clusters: Andere Jobs kommen zuerst (Priority)“.

Haben die Jobs davor Schätzungen, steht dort auch, wann er starten sollte, etwa „startet in etwa 40 Min.“.

**Stoppen** bei einem Job in der Warteschlange bedeutet, dass er nie startet, und die Jobs, die auf ihn warten, ebenso wenig. Schlägt ein Job, auf den ein anderer wartet, fehl oder wird gestoppt, startet auch der wartende nie.

## Server

Manche Befehle enden nie von selbst: ein Entwicklungsserver, ein Web- oder API-Server, ein Notebook oder ein Modellserver, den eine Sitzung im Hintergrund laufen gelassen hat. Jobs erkennt sie an ihrem Befehl und zeigt sie zusammen mit ihrem Projekt an. Wähle **Server** im Statusmenü, um nur Server zu sehen. Sie laufen, bis du sie stoppst, mit **Stoppen** wie bei jedem anderen Befehl. Sie zählen nicht zu den laufenden Jobs, und die Ansicht **Zeitleiste** lässt sie aus. Sobald einer endet, kommt er unter **Abgeschlossen**.

Arbeit, die ein Agent [von selbst weiterlaufen ließ](#how-agents-put-work-here), steht ebenfalls hier, wenn ihr Befehl nach einem Server oder einem Worker aussieht: ein Entwicklungsserver, `http.server`, ein Befehl mit `--port` oder einer, in dem das Wort serve, server, worker oder daemon vorkommt. Ein solcher Job hält seine Sitzung nicht mehr beschäftigt: Die Sitzung kann abgeschlossen werden, während der Server weiterläuft.

Unter Linux erkennt Hydor Server auch daran, wo sie auf Verbindungen warten. Ein Prozess, der nach dem Ende seines Elternprozesses weiterläuft und TCP-Verbindungen nur auf diesem Computer (Loopback) annimmt, erscheint unter **Server**, etwa ein Vorschau-Proxy.

Du kannst einen Job selbst zwischen laufenden Jobs und Servern verschieben. Für einen laufenden Job (einen, den Hydor gefunden hat, den ein Agent mit `job adopt` hinzugefügt hat, der mit `job` gestartet wurde oder ein SLURM-Job) wählst du **Zu „Server“ verschieben** im Menü **⋯** oder im Panel. Er bleibt hier, hält seine Sitzung aber nicht mehr beschäftigt. **Zu „Läuft“ verschieben** stellt ihn wieder zu den laufenden Jobs und er zählt wieder mit. Das geht ohne Rückfrage und lässt sich mit einem Klick rückgängig machen.

## Abgeschlossen

**Abgeschlossen** zeigt bis zu 500 Jobs der letzten 7 Tage, nach Projekt gruppiert und innerhalb jedes Projekts vom neuesten zum ältesten sortiert, unter **Heute**, **Gestern** oder dem jeweiligen Datum. **Mehr Jobs anzeigen** zeigt mehr vom Verlauf dieses Projekts. Jeder Eintrag zeigt, wie und wann er endete. Öffne den Job, um die Laufzeit zu sehen:

- **Fertig**: Er wurde gut beendet;
- **Fehlgeschlagen**, mit seinem Exit-Code, wenn es einen gibt (die Zahl, mit der ein Programm endet; alles außer 0 bedeutet, dass etwas schiefgegangen ist);
- **Angehalten**: Du oder ein Agent habt ihn gestoppt;
- **Nie gestartet** und der Grund, etwa dass ein Job, auf den er wartete, fehlgeschlagen ist;
- **Beendet**: Arbeit, die schon lief, als sie zu Jobs hinzugefügt wurde, oder die Hydor von selbst laufend gefunden hat, ist beendet, und niemand hat gesehen, ob es gut ging.

Wähle **Fehlgeschlagen**, um nur Fehler zu sehen. **Aus dieser Liste entfernen** im Menü **⋯** einer Zeile entfernt einen Job. **Verlauf leeren** fragt nach, bevor alle abgeschlossenen Jobs entfernt werden, auch wenn Filter sie ausblenden. Deine Sitzungen und Durchläufe aus Experimente bleiben erhalten.

## Tags

Ein Tag sagt, um welche Art von Arbeit es sich handelt, etwa `experiments` oder `data-collection`, damit du auf einen Blick siehst, was läuft, und dir jeweils eine Art von Arbeit ansehen kannst. Tags benennen nie ein Projekt oder ein Thema; deine Sitzungen und Projekte werden neben jedem Job ohnehin angezeigt. Ein Job hat bis zu 3 Tags, in Kleinbuchstaben mit Bindestrichen zwischen den Wörtern: „Data collection“ wird als `data-collection` gespeichert. Das Menü **Alle Tags** filtert nach dem ersten Tag.

Es gibt neun grobe Arten von Arbeit, und fast alles passt zu einer davon:

- `experiments`: Training, Auswertung, Parameterdurchläufe und Benchmarks;
- `data-collection`: Crawlen, Scrapen, Herunterladen, Abfragen von Diensten, Beschriften oder Erzeugen von Daten;
- `data-processing`: Bereinigen, Konvertieren, Indexieren und Einbetten von Daten;
- `development`: Schreiben oder Ändern von Code, Dokumenten oder Übersetzungen und deren Überprüfung;
- `builds`: Bauen, Kompilieren und Paketieren;
- `tests`: Testsuiten, Typprüfungen und Linting;
- `deployment`: Ausliefern, Veröffentlichen und Betreiben von Servern;
- `analysis`: Recherche, Berichte, Diagramme und Statistik;
- `maintenance`: Backups, Aufräumen und Updates.

Jede Arbeit wird für sich getaggt: Sie übernimmt nie den Tag ihrer Sitzung, sodass der Build, die Tests und der Download einer Sitzung jeweils unter ihrer eigenen Art stehen. Du musst selbst nichts taggen:

- Der Agent, der einen Job startet, taggt ihn und verwendet einen bereits genutzten Tag, wann immer die Arbeit dazu passt, damit dieselbe Art von Arbeit unter einem Namen bleibt. Sag, welchen Tag du möchtest, und der Agent verwendet ihn;
- Ein Durchlauf aus [Experimente](/guide/experiments) wird immer mit `experiments` getaggt;
- Jede andere Arbeit ohne Tag (die Hintergrundbefehle einer Sitzung, ihre Subagents und Server, ein Job, der ohne Tag gestartet wurde) wird vom [Hilfsmodell](/settings?s=models&find=Helper%20model) getaggt, das sich Namen, Art und Befehl dieser Arbeit ansieht und aus denselben Tags auswählt. Das geschieht im Hintergrund, daher kann ein solcher Tag einen Moment nach der Arbeit erscheinen. Bei einer [vertraulichen Sitzung](/guide/sessions#keep-a-session-confidential) wird es nie gefragt, und die Umgebungsvariable `HYDOR_JOBS_TAGGER=0` schaltet es aus.

Die groben Tags haben eigene Farben, überall dieselben.

### Tags ändern

Du kannst die Tags jedes Jobs ändern, egal wer ihn getaggt hat. Wähle **Tags bearbeiten …** im Menü **⋯** des Jobs oder klicke auf den Stift neben den Tags in seinem Fenster. Gib die Tags durch Kommas getrennt ein oder klicke unter **Tags zur Auswahl** auf welche (zuerst die verwendeten Tags, dann die groben), dann auf **Speichern**. Der Dialog sagt, wer den Job bisher getaggt hat: „Der Agent, der ihn gestartet hat, hat ihn getaggt.“, „Du hast ihn getaggt.“, „Das Hilfsmodell hat ihn getaggt. Ändere es, wenn es falsch ist.“ oder, bei einem Durchlauf aus Experimente, „Durchläufe aus Experimente werden mit experiments getaggt.“

Speichere ein leeres Feld, um zu entfernen, was du festgelegt hast. Der Job hat dann keinen eigenen Tag, und das Hilfsmodell kann ihn wie oben erneut taggen.

### Einen Tag ansehen

Öffne **Alle Tags** und wähle ein Tag, um Liste und Zeitleiste zu filtern. **Ohne Tag** zeigt [die Arbeit ohne Tag](/jobs?untagged=1). Wähle **Alle Tags**, um den Tagfilter zu entfernen.

Der gewählte Tag ist Teil der Seitenadresse, sodass du sie als Lesezeichen speichern oder an dein Smartphone senden kannst. Um einen Job anhand eines beliebigen seiner Tags zu finden, gib den Tag in **Jobs suchen** ein.

## Jobs eines Projekts ansehen

Öffne **Alle Projekte**, um Projekte mit Jobs und die Anzahl ihrer laufenden oder wartenden Jobs zu sehen. Wähle ein Projekt oder **Kein Projekt**, um Jobs ohne Projekt zu sehen. Bei der Auswahl eines Projekts wird der Tagfilter zurückgesetzt. Danach kannst du ein Tag wählen, das in diesem Projekt verwendet wird. Klicke auf die Projektüberschrift, um das Projekt ein- oder auszuklappen.

Das gewählte Projekt ist ebenfalls Teil der Adresse der Seite (`?project=` und seine ID, oder `?project=none`), sodass du ein Lesezeichen setzen kannst. Zu den Jobs einer [Gruppe](/guide/projects#bring-projects-together-in-a-group) gehören die der Projekte, die sie zusammenführt. Solange ein Projekt laufende oder wartende Jobs oder weiterlaufende Server hat, zeigt seine eigene Seite sie unter [Übersicht](/guide/projects#overview).

Ein Job gehört zum Projekt seiner Sitzung. Gibt es keines (seine Sitzung gehört zu keinem Projekt oder er hat keine Sitzung, etwa ein Job, den du aus deinem eigenen Terminal gestartet hast, oder ein Durchlauf, den du auf der Seite Experimente gestartet hast), gehört er zu dem Projekt, in dessen Ordner er läuft. Liegt der Ordner eines Projekts in dem eines anderen, bekommt das innere Projekt ihn. Eine Gruppe und ein Projekt, dessen Ordner dein Home-Ordner oder ein ganzer Datenträger ist, bekommen auf diese Weise nie Jobs. Das Fenster eines Jobs nennt sein **Projekt**.

## Die Ansicht „Zeitleiste“

Wechsle oben rechts zwischen **Liste** und **Zeitleiste**; die App merkt sich deine Wahl in diesem Browser. Die Zeitleiste zeichnet für jeden Job, der läuft oder wartet, einen Balken entlang der Uhr, mit einem Punkt in der Farbe seines Tags vor dem Namen. Die Menüs **Alle Tags**, **Alle Projekte** und **Jobs suchen** schränken sie wie die Liste ein:

- **Bisher gelaufen** ist durchgezogen, und **Geschätzt** ist der gestreifte Teil dahinter;
- Jobs in der Warteschlange (**In der Warteschlange**) sind gestrichelt, dort, wo sie starten sollten;
- ein Balken mit **Keine Schätzung** blendet aus;
- die mit **Jetzt** markierte Linie ist die Gegenwart, und dünne Linien verbinden einen Job mit denen, die auf ihn warten.

Ein Job über seiner Schätzung wird bernsteinfarben. Zeige auf einen Balken, um Zustand und Zeiten zu lesen, und klicke darauf, um das Fenster des Jobs zu öffnen. Auf einem schmalen Bildschirm scrollt das Diagramm seitlich, und die Namen bleiben stehen. Die abgeschlossenen Jobs stehen darunter aufgelistet.

## Das Panel eines Jobs und Stoppen

Das Panel öffnet sich über der rechten Seite der Seite (auf einem Smartphone über dem ganzen Bildschirm). Oben stehen der Name des Jobs, sein Zustand, seine Tags, **Sitzung öffnen** (oder **Lauf öffnen**) und **Stoppen**. Darunter steht, was über den Job bekannt ist, etwa seine Sitzung, sein Projekt und sein Ordner, wann er gestartet ist, wie viel Zeit ihm noch bleibt und warum diese Schätzung gilt, worauf er wartet und wie er beendet wurde. Danach folgt sein Befehl, mit einer Schaltfläche, die ihn kopiert.

**Ausgabe** zeigt das Ende dessen, was der Job ausgegeben hat. Solange er läuft, wird die Ansicht alle paar Sekunden aktualisiert; die neuesten Zeilen bleiben sichtbar, sofern du nicht nach oben scrollst. Bei einem Subagent werden seine Schritte aufgelistet. Bei einem [SLURM-Job](#slurm-jobs) ist es das Ende seiner Ausgabedatei, von seinem Cluster gelesen. Manche Jobs, etwa Hydor-Subagents, die Hintergrundaufgaben von Codex und SLURM-Array-Jobs, haben hier keine Ausgabe: Nutze **Sitzung öffnen**.

Ein Job, der läuft, hat dort auch **Zu „Server“ verschieben** (**Zu „Läuft“ verschieben**, wenn er unter **Server** steht; siehe [Server](#servers)). Bei Arbeit, die Hydor von selbst laufend gefunden hat, steht im Fenster: „Läuft von selbst weiter: Der Agent seiner Sitzung hat es laufen lassen“.

**Stoppen** fragt zuerst nach und beendet dann den Job: Ein Job oder ein Befehl wird angehalten, ein SLURM-Job wird auf seinem Cluster abgebrochen, ein Lauf von Experimente wird so gestoppt wie auf seiner eigenen Seite, und die Sitzung eines Hydor-Subagents wird gestoppt. **Stoppen** beendet bei Arbeit, die von selbst laufend gefunden wurde, die ganze Prozessgruppe, wenn sie eine anführt (wie bei Arbeit, die mit `setsid` gestartet wurde), sonst nur den einen Prozess; läuft er nach 10 Sekunden noch, wird er erzwungen beendet. Was der Job bis dahin erledigt hat, bleibt erhalten. Arbeit, die in einer Sitzung außerhalb von Hydor läuft, und die Hintergrundaufgaben von Codex können von hier aus nicht gestoppt werden, deshalb haben sie kein **Stoppen**.

## Wie Agenten Arbeit hierher bringen

Du musst nichts einrichten. Eine Hintergrundaufgabe, die eine Sitzung startet, erscheint hier von selbst. Jede Sitzung, die die App startet, hat außerdem einen Befehl namens `job`. Agenten sind angewiesen, ihn für lange Arbeit zu nutzen (alles, was länger als etwa zehn Minuten dauert), damit sie hier mit einem Namen, einem Tag für die Art der Arbeit, ihrem Fortschritt und der verbleibenden Zeit erscheint (siehe [Vier Befehle, die jeder Agent hat](/guide/agents#four-commands-every-agent-has)).

Sag einfach in eigenen Worten, was du willst, den Rest erledigt der Agent:

- **Nacheinander**: „Führe die Auswertung aus, nachdem der Index-Build fertig ist“. Der zweite Job wartet auf den ersten und startet nie, wenn der erste fehlschlägt;
- **Einer nach dem anderen**: „Stelle diese Sweeps in eine Warteschlange“. Jobs mit demselben Warteschlangennamen kommen abwechselnd an die Reihe;
- **Wie lange es dauern soll**: Ein Agent kann seine eigene Schätzung angeben. Sie gilt, bis der Fortschritt des Jobs mehr aussagt;
- **Welche Art von Arbeit es ist**: „Markiere den Crawl mit dem Tag data-collection“. Agenten können auch die verwendeten Tags und die noch nicht verwendeten allgemeinen Tags auflisten und die Tags jedes Jobs nachträglich ändern;
- **Bereits laufende Arbeit**: „Zeige das Training, das du vorhin gestartet hast, unter Jobs“. Der Agent fügt es hinzu, ohne es neu zu starten (`job adopt`); das ist unter Windows nicht verfügbar. Wenn es endet, steht dort **Beendet**, weil niemand sagen kann, wie es verlaufen ist.

Arbeit, die ein Agent von selbst weiterlaufen lässt, braucht nichts von dir und nichts vom Agenten, denn Hydor findet sie. Jeder Prozess, den ein Agent startet, wird als der seiner Sitzung markiert. Überlebt einer den Befehl des Agenten und löst sich aus dessen Prozessbaum (gestartet mit `setsid`, `nohup` oder einem abschließenden `&`, auch in Befehlen, die deine gespeicherten Schlüssel verwenden), fügt Hydor den obersten davon als Job dieser Sitzung zu Jobs hinzu. Er trägt den Namen seines Befehls, mit seinem Ordner und, wenn er in eine gewöhnliche Datei schreibt, mit seiner Ausgabe. Agenten wird das gesagt, sie wissen also, dass solche Arbeit von selbst hier erscheint. Wenn er endet, steht dort **Beendet**, weil niemand sagen kann, wie es verlaufen ist; einer, der innerhalb einer Minute nach dem Finden endet, hinterlässt keine Zeile unter **Abgeschlossen**. Das funktioniert unter Linux und macOS. Nicht gefunden wird Arbeit, die über ssh auf einem anderen Computer gestartet wurde (SLURM-Jobs werden anders gefunden, siehe unten), in einem Container oder als systemd-Dienst, Arbeit, die vor dieser Funktion gestartet wurde, und Hilfsprogramme, die absichtlich im Hintergrund bleiben, etwa gpg-agent, ssh-agent, die eigene Hintergrundpflege von git und die gemeinsam genutzten Verbindungen von ssh. Ein Server oder Worker, der so gefunden wird, kommt unter [Server](#servers).

Solange ein Job, den eine Sitzung gestartet hat, noch wartet oder läuft (einer, den sie mit `job` ausgeführt hat, Arbeit, die sie von selbst weiterlaufen ließ, ein SLURM-Job, den sie abgeschickt hat, oder ein Lauf von Experimente, den sie gestartet hat), ist diese Sitzung nicht abgeschlossen: Ihr Punkt pulsiert weiter blau und ihr Status lautet „Arbeitet · 1 im Hintergrund“, auch nachdem ihr Agent angehalten hat, und ihre Meldung **Abgeschlossen** kommt erst, wenn der Job endet. Server unter **Server** halten sie nicht beschäftigt. Ein Hydor-Subagent, dessen Job läuft, zählt für seinen Lead als laufender Subagent. Die Stopp-Schaltfläche neben ihrem Nachrichtenfeld lässt diese Jobs weiterlaufen: Stoppe sie hier.

Wenn die App nicht erreichbar ist, während ein Agent einen Job startet, wird der Befehl trotzdem ausgeführt; er erscheint dann nur nicht hier.

### SLURM-Jobs

SLURM ist das Programm, mit dem viele Rechencluster die Arbeit einreihen, und `sbatch` ist der Befehl, der einen Job dorthin schickt. Schickt ein Agent mit `sbatch` einen Job ab, auf diesem Computer oder auf einem Cluster, den er über ssh erreicht, findet Hydor ihn in dem, was der Agent ausgeführt hat, und verfolgt ihn als Job dieser Sitzung. Du und der Agent müssen nichts tun.

- Hydor nimmt die Nummer des Jobs aus dem, was der Befehl ausgegeben hat, und prüft sie auf dem Cluster. Hat der Befehl keine Nummer ausgegeben, nimmt es deine Jobs, die während der Laufzeit des Befehls in die Warteschlange dieses Clusters gekommen sind; ein Job, den du in denselben Minuten selbst dorthin geschickt hast, würde also auch aufgelistet. Ein Probelauf (`sbatch --test-only`) oder ein Befehl, der nur eine Datei liest, deren Name auf `.sbatch` endet, ist kein Job.
- Er steht unter dem Namen, den SLURM für ihn hat. Seine Zeile und **Wo** in seinem Fenster nennen seine Nummer und den Cluster, etwa „SLURM 4815162 auf hpc“. Während er wartet, steht dort, warum, und wann SLURM ihn zu starten erwartet, wenn SLURM das sagt. Eine verbleibende Zeit hat ein Job nur, wenn der Agent eine Schätzung angegeben hat.
- Hydor fragt den Cluster etwa einmal pro Minute, über ssh mit den Schlüsseln und der `~/.ssh/config` dieses Computers, und fragt nie nach einem Passwort. Der Cluster muss also von diesem Computer aus über ssh erreichbar sein, ohne dass etwas einzutippen ist. Von den Optionen im ssh-Befehl des Agenten bleiben nur der Port und der Benutzername erhalten.
- Er endet als **Fertig**, **Fehlgeschlagen** oder **Angehalten**, mit dem Grund, etwa dem Zeitlimit des Clusters oder zu wenig Speicher. Sagt der Cluster nicht mehr, wie es verlaufen ist, endet er als **Beendet**.
- Ist der Cluster nicht erreichbar, bleibt der Job so, wie er zuletzt gesehen wurde, und seine Zeile und sein Fenster sagen das und warum („hpc ist zum Prüfen nicht erreichbar:“). Hydor versucht es erneut, in Abständen von höchstens fünf Minuten, und gibt nach 3 Tagen auf: Der Job zeigt dann **Beendet**.
- Ein Array-Job (`--array`) ist ein einziger Job: Er läuft, solange eine seiner Aufgaben läuft, und schlägt fehl, wenn eine davon fehlschlägt, mit der Angabe, wie viele.
- **Stoppen** bricht ihn auf dem Cluster ab, so wie `scancel`.
- Die Läufe, die [Experimente](/guide/experiments) an einen Cluster schickt, werden dort verfolgt und nicht zweimal aufgelistet.

Manche Jobs werden außerhalb von Hydors Sicht abgeschickt, zum Beispiel von einem Skript, das keine Nummern ausgibt, nachdem es schon zurückgekehrt ist, oder aus deinem eigenen Terminal. Ein Agent fügt sie mit `job slurm` und ihren Nummern hinzu, nachdem er geprüft hat, dass sie auf dem Cluster sind: Sag „Füge den Cluster-Job 4815162 auf hpc zu Jobs hinzu“.

## Einen Agenten fragen

- „Führe die Auswertung als Job aus, nachdem der Index-Build fertig ist.“
- „Markiere den Crawl mit dem Tag data-collection.“
- „Zeig mir nur die Experimente, die gerade laufen.“
- „Was läuft gerade in meinem Projekt Thesis?“
- „Zeige das Training, das du vorhin gestartet hast, unter Jobs.“
- „Schicke das Training an den Cluster und sag mir, wenn es fertig ist.“
- „Füge die Cluster-Jobs 4815162 und 4815163 auf hpc zu Jobs hinzu.“
- „Führe diese drei Sweeps einer nach dem anderen in einer Warteschlange aus.“
- „Was läuft noch, und wann ist es fertig?“
- „Stoppe den Download und führe stattdessen die Tests als Job aus.“
- „Warum ist der letzte Build fehlgeschlagen? Sieh dir die Ausgabe seines Jobs an.“
- „Welche meiner Sitzungen hat etwas laufen lassen?“
- „Warum wird diese Unterhaltung noch als aktiv angezeigt, obwohl der Agent schon geantwortet hat?“
