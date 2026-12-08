# Agenten, Konten und Modelle

Hydor führt mehrere KI-Agenten aus: Claude Code, Codex, Custom (der eigene Agent der App, für jedes Modell) und weitere Agenten mit ACP-Unterstützung, etwa Gemini CLI, OpenCode, Qwen Code, Goose, Grok Build oder Antigravity CLI (Googles Agent für deinen Google-KI-Tarif). Dieses Thema erklärt, worin sie sich unterscheiden, wie ihre Programme installiert und aktuell gehalten werden, wie du sie anmeldest (auch mit mehr als einem Konto) und woher die Modelle von Custom kommen: von OpenRouter, von Ollama, aus Hugging-Face-Modellen, die auf diesem Computer laufen, oder von jedem OpenAI-kompatiblen Endpunkt.

![Den Agenten auf der Startseite auswählen: Claude Code, Codex oder Custom](images/agents-models.webp)

## Welchen Agenten sollte ich verwenden?

Ein Agent ist das Programm, das in einer Sitzung die Arbeit erledigt: Es liest deine Nachricht, nutzt Werkzeuge (Dateien, Befehle, das Web) und antwortet. Das Modell ist die KI dahinter. Jeder Agent hier bekommt dieselbe Unterstützung von der App (Websuche, den Browser, Memory, Skills, deine Verbindungen), aber sie unterscheiden sich darin, woher ihre Modelle kommen.

- **Claude Code** (Anthropic). Läuft mit deinem Claude-Tarif oder rechnet über ein Anthropic-API-Konto ab. Seine Modelle stammen von Anthropic (Opus, Sonnet, Haiku). Es hat eigene Nutzungslimits, die die [Seite „Nutzung“](/usage) anzeigt.
- **Codex** (OpenAI). Läuft mit deinem ChatGPT-Tarif. Seine Modelle stammen von OpenAI. Auch hier gibt es Nutzungslimits, die auf der Seite „Nutzung“ angezeigt werden. Codex ist in der App enthalten.
- **Custom**, der eigene Agent der App. Er nutzt die Modelle deiner Claude-, ChatGPT- und Grok-Tarife (über die Anmeldungen von Claude Code, Codex und Grok Build) sowie jedes Modell, das du unter [Einstellungen → Agenten → Modelle](/settings?s=models) hinzufügst: Modelle über OpenRouter, Modelle auf diesem Computer (mit Ollama oder vLLM) oder jeder OpenAI-kompatible Endpunkt. Verwende ihn für offene Modelle, günstigere Modelle oder Modelle, die deinen Computer nie verlassen. Siehe [Custom, der eigene Agent der App](/guide/custom).
- **Agenten mit ACP-Unterstützung**: Gemini CLI, OpenCode, Qwen Code, Goose, Kimi CLI, Auggie, Grok Build (xAIs Coding-Agent mit den Grok-Modellen), Antigravity CLI (Googles Coding-Agent, mit deinem Google-KI-Tarif) und weitere oder ein eigener Befehl. ACP (das Agent Client Protocol) ist eine gemeinsame Art, wie eine App mit einem Agentenprogramm spricht. Jeder meldet sich einmal an und nutzt seine eigenen Modelle: die meisten in ihrem eigenen Programm, Grok Build und Antigravity CLI unter [Einstellungen → Agenten → Konten](/settings?s=accounts), wo sie von Anfang an aufgelistet sind: **Anmelden** richtet sie ein. Seit dem 18. Juni 2026 bedient Gemini CLI Google AI Pro und Ultra (oder Gemini Code Assist für Einzelpersonen) nicht mehr: Für diese Tarife ist Googles Terminal-Agent Antigravity CLI (siehe [Antigravity CLI](#antigravity-cli)). Gemini CLI bleibt für einen Gemini-API-Key oder eine Lizenz für Gemini Code Assist Standard oder Enterprise.

Was jeder in der App kann:

- Ziele (die App hält den Agenten Runde für Runde bei der Arbeit, bis Prüfungen, auf die ihr euch geeinigt habt, erfüllt sind; siehe [Ziele](/guide/goals)): jeder Agent, Claude Code, Codex, Custom und die anderen ACP-Agenten. Ein `/goal`, das du in einem Claude-Code- oder Codex-Chat eingibst, ist das eigene, einfachere Ziel dieses Programms. Forks (eine Kopie der Sitzung ab einer früheren Antwort): Claude Code, Codex und Custom. Die anderen ACP-Agenten nicht.
- **Fortsetzen in…** (die Unterhaltung an einen anderen Agent übergeben): von jedem Agent zu jedem anderen (Claude Code, Codex, Custom, Antigravity CLI, Grok Build oder ein anderer hinzugefügter Agent), direkt im Menü **Modell** der Sitzung oder im Sitzungsmenü (⋯).
- Aufwand (wie intensiv das Modell nachdenkt): Claude Code, Codex, Grok Build und Antigravity CLI sowie jeder andere ACP-Agent, dessen Modelle ihn anbieten.
- Mehr als ein Konto und Kontowechsel bei einem Limit: Claude Code, Codex und Grok Build. Tarif-Nutzungslimits auf der Seite „Nutzung“: diese drei sowie Antigravity CLI, deren Limits gelesen werden, wenn du hinschaust (sie hat nur eine Anmeldung und läuft nur in Sitzungen, die du startest, und als Subagent: siehe [Antigravity CLI](#antigravity-cli)).
- Leistungsstufen, **Automatisch** und ein Haupt-Agent, der Subagenten auf günstigeren Stufen koordiniert: Claude Code, Codex, Custom, Grok Build und Antigravity CLI (siehe [Leistungsstufen: ein Modell für jede Art von Aufgabe](#tiers-a-model-for-each-kind-of-job)). Eine Sitzung eines anderen ACP-Agenten behält ihr eigenes Modell.
- Zurücksetzen von Limits und API-Guthaben bei einem Limit: nur Claude Code und Codex.

## Agent und Modell für eine neue Sitzung auswählen

Auf der Startseite (`/`) zeigt die Zeile unter dem Nachrichtenfeld, wer die Arbeit erledigt.

1. Klicke auf **Ausführungsumgebung**. Die Liste zeigt **Claude Code** („Anthropic · Claude-Abo oder API-Key“), **Codex** („OpenAI · ChatGPT-Abo oder API-Key“), **Custom** („Beliebiges Modell: OpenRouter, Ollama, vLLM“) und jeden Agenten, den du unter Einstellungen → Weitere Agenten hinzugefügt hast („ACP-Agent · “ und sein Befehl; bei Grok Build steht „xAI · Grok-Abo oder API-Key“ und bei Antigravity CLI „Google · Google-AI-Abo (Gemini)“). Ganz unten öffnet **Abo verknüpfen** die Einstellungen → Konten, **Modelle für Custom** die Einstellungen → Modelle, und **Agenten hinzufügen oder verwalten** öffnet die Einstellungen → Weitere Agenten.
2. Klicke auf **Modell** und wähle eines aus. **Automatisch**, ganz oben und zu Beginn ausgewählt, lässt die Leistungsstufen entscheiden: Am besten, und Max, wenn sich das Problem als zu schwer erweist (siehe [Leistungsstufen: ein Modell für jede Art von Aufgabe](#tiers-a-model-for-each-kind-of-job)). Darunter zeigt die Liste nur die eigenen Modelle dieses Agenten. Das Standardmodell des Agenten ist mit „Standard“ markiert. Ältere Versionen eines Modells verbergen sich hinter einer Zeile wie „2 ältere Modelle“; klicke darauf, um sie zu sehen. Bei mehr als acht Modellen steht oben ein Feld **Modelle suchen**: Tippe ein paar Buchstaben und drücke die Eingabetaste, um den ersten Treffer zu übernehmen. Wenn der Agent nicht wie von der App gewünscht gestartet ist, um seine Modelle zu liefern, sagt das Menü es mit den eigenen Worten des Agenten zur Ursache, und **Erneut versuchen** fragt noch einmal an.
3. Unter **Optionen** findest du **Aufwand** (für Agenten und Modelle, die ihn haben: Standard, Niedrig, Mittel, Hoch und so weiter; zu Grok Build siehe [Aufwand bei Grok Build](#effort-for-grok-build)) und **Berechtigungen** (was der Agent ohne Nachfrage tun darf). Auch mit Shift+Tab im Nachrichtenfeld wechselst du die Berechtigungen.

Die Startseite merkt sich, was du für jeden Ort, an dem du arbeitest, ausgewählt hast (jedes Projekt, jeden Ordner und **Neuer Aufgabenordner**), auf jedem Gerät: Modell, Aufwand und Berechtigungen jedes Programms kommen dort so zurück, wie du sie verlassen hast (siehe [Was sich die Startseite merkt](/guide/sessions#what-the-start-page-remembers)).

Ein ACP-Agent außer Custom zeigt seine Auswahl für **Modell** und **Berechtigungen** erst nach seiner ersten Sitzung: Sie listet, was der Agent beim letzten Mal angeboten hat. Grok Build und Antigravity CLI sind die Ausnahmen: Ihre Modelle (mit den jeweils möglichen Aufwandsstufen) und ihre Berechtigungsmodi erscheinen, sobald sie eingerichtet sind, weil die App ihre Programme nach den Modellen fragt und die Modi kennt.

Wenn **Optionen** → **Vertraulich** aktiviert ist, ist **Ausführungsumgebung** auf **Custom** gesetzt und **Modell** listet nur die Modelle auf diesem Computer oder in deinem privaten Netzwerk, die besten davon zuerst: siehe [Eine Sitzung vertraulich halten](/guide/sessions#keep-a-session-confidential).

Auf einem Smartphone öffnet sich jedes dieser Menüs als Sheet vom unteren Bildschirmrand.

## Modelle mitten in einer Sitzung wechseln

In einer Sitzung stehen Modell, Aufwand und Berechtigungen unter dem Nachrichtenfeld. Sie bilden einen Chip, der etwa „Opus 5.5 · Hoch · Plan“ lautet: Klicke darauf für **Modell**, **Aufwand** und **Berechtigungen**.

Wähle ein anderes Modell, und die Sitzung läuft damit weiter:

- Claude Code wechselt sofort.
- Codex verwendet das neue Modell ab seinem nächsten Zug.
- Custom verwendet es ab seinem nächsten Schritt, auch mitten in einem Zug.
- Ein anderer ACP-Agent wechselt, wenn er eine Auswahl an Modellen anbietet.

Der **Aufwand** der Sitzung funktioniert genauso. Wähle einen, und der laufende Agent nutzt ihn ab seinem nächsten Zug. Wenn das Modell, zu dem du wechselst, den bisherigen Aufwand nicht unterstützt, zeigt die Auswahl den Standard dieses Modells, und das Modell läuft damit.

Das Modellmenü startet mit den Modellen des Agents der Sitzung, und zwar aller seiner angemeldeten Konten zusammen, da ein Tarif ein Modell haben kann, das ein anderer nicht hat; bei einer vertraulichen Sitzung listet es nur die auf diesem Computer oder in deinem privaten Netzwerk. In jeder anderen Sitzung (außer einer reinen Browser-Sitzung) kannst du über die Tabs oben im Menü **Modell** – und über **Modelle suchen** – auch ein Modell eines anderen Programms wählen (**Claude Code**, **Codex**, **Custom**, **Antigravity CLI**, **Grok Build** oder einen anderen hinzugefügten Agent), genau wie über das Menü der Sitzung (⋯) → **Fortsetzen in**. Wählst du ein Modell eines anderen Programms, setzt deine nächste Nachricht die Unterhaltung mit diesem Programm in derselben Sitzung fort; Claude Code und Codex erscheinen nur, wenn du dort angemeldet bist. Eine gestoppte Sitzung macht mit dem Modell weiter, das sie zuletzt verwendet hat, es sei denn, du wählst vor dem Senden ein anderes.

## Aufwand bei Grok Build

Die Modelle von Grok unterstützen einen Denkaufwand, dieselbe Auswahl, die dir Claude Code und Codex bieten:

- Grok 4.6 (und neuere Modelle, die dasselbe anbieten): **xhigh**, **high**, **medium** oder **low**. **Hoch** ist der Standard.
- Grok 4.5: **high**, **medium** oder **low**.

Wähle auf der Startseite unter **Ausführungsumgebung** **Grok Build**, dann **Optionen** → **Aufwand**: Er listet die Aufwandsstufen des gewählten Modells, mit **Standard**. Sie erscheinen, sobald Grok Build hinzugefügt ist, noch vor der ersten Sitzung. Eine laufende Grok-Build-Sitzung ändert ihren Aufwand in ihrer eigenen Auswahl **Aufwand** (der Chip unter dem Nachrichtenfeld), und auch eine [App](/guide/apps) nimmt beim Ausführen einen an. Wenn du eine Sitzung zu einem Modell wechselst, das den bisherigen Aufwand nicht unterstützt (xhigh bei Grok 4.5), zeigt die Auswahl den Standard dieses Modells, und damit läuft das Modell.

Das gilt nicht nur für Grok: Jeder andere Agent mit ACP-Unterstützung, dessen Modelle Aufwandsstufen anbieten, bekommt dieselbe Auswahl **Aufwand**.

## Leistungsstufen: ein Modell für jede Art von Aufgabe

Agenten wählen Modelle nach Leistungsstufe statt nach Namen: **Schnell** für kleine, sehr klare Aufgaben, deren Ergebnis sich prüfen lässt, **Standard** für klare Aufgaben mittlerer Größe, **Am besten** für den Haupt-Agenten einer Sitzung, der plant, Subagenten koordiniert und ihre Arbeit prüft, und **Max** für die schwierigsten Probleme. Der größte Teil einer Aufgabe besteht aus klaren Teilen, die ein günstigeres Modell gut erledigt, daher kostet eine Sitzung so weniger, ohne dass das Ergebnis schlechter wird: Das stärkste Modell im Raum plant die Arbeit trotzdem und prüft sie.

Auf der Startseite öffnet **Modell** mit **Automatisch**: Die Sitzung startet mit Am besten (dasselbe **Automatisch** startet die Sitzungen einer [Geplanten Aufgabe](/guide/tasks#model-effort-permissions-and-other-options), und eine [App](/guide/apps) kann mit einer Leistungsstufe statt mit einem Modell nach Namen denken). Ihr Haupt-Agent übergibt klare Teile an Subagenten mit Standard und Schnell und kann sich selbst auf Max setzen, wenn ein Problem schwieriger ist, als Am besten bewältigen kann (eine Korrektur, die zweimal gescheitert ist, eine Ursache, die er nicht findet, ein Beweis); eine Zeile in der Unterhaltung sagt das, mit Begründung. Eine Anfrage geht nicht allein wegen ihres Wortlauts an Max: Am besten löst das meiste, was schwierig klingt, günstiger. Wähle stattdessen ein Modell nach Namen, und die Sitzung denkt mit diesem; ihre Subagenten bekommen weiterhin Leistungsstufen. Ein Agent von dir kann stattdessen mit einer Leistungsstufe denken (siehe [Womit ein Agent denkt: Leistungsstufen](/guide/agents#what-an-agent-thinks-with-tiers)).

[Einstellungen → Agenten → Modelle → Leistungsstufen](/settings?s=models&find=Tiers) legt fest, was jede Stufe für jedes Programm bedeutet: eine Zeile je Stufe, mit einem Schalter neben dem Titel der Gruppe, um das Programm zu wählen (**Claude Code**, **Codex** oder **Custom** und, sobald sie zu deinen Agenten gehören, **Grok Build** und **Antigravity CLI**; bei mehr als drei hat der Schalter die erste Zeile der Gruppe für sich allein), und in jeder Zeile ein Modell und, für jedes Programm außer Custom, ein Aufwand. Das (i) einer Stufe sagt mehr dazu. Zu Beginn ist bei Claude Code Schnell Haiku, Standard Sonnet, Am besten Opus und Max das neueste Fable; bei Codex ist Schnell Luna, Standard Terra, Am besten Sol und Max Astra (bei einem Tarif ohne eines davon das nächstliegende, das er anbietet, mit mehr Aufwand für die höhere Stufe, wo sich zwei ein Modell teilen); bei Grok Build sind alle vier Stufen das neueste Grok, mit low, medium, high und xhigh als Aufwand, soweit es sie annimmt (ein Mini-Modell, wo der Tarif eines hat, ist Schnell; eines namens Fast wird nie gewählt, da es dasselbe Modell zum doppelten Preis ist); bei Antigravity CLI ist Schnell Gemini 4 Hydrogen mit low, Standard Gemini 4 Neon mit medium, Am besten Gemini 4 Neon mit high und Max Gemini 4 Carbon mit high (bei einem Tarif ohne eines davon das nächstliegende, das er anbietet, mit mehr Aufwand für die höhere Stufe, wo sich zwei ein Modell teilen, und mit Hydrogen allein alle vier mit jeweils mehr Aufwand); die Stufen von Custom füllen sich selbst: Eine Stufe, die du in Ruhe lässt, nimmt das neueste Modell ihrer Art aus den Modellen, die Custom hat. Aus deinem Claude-Tarif sind das Haiku für Schnell, Sonnet für Standard, Opus für Am besten und das neueste Fable für Max; sonst aus deinem ChatGPT-Tarif Luna, Terra, Sol und Astra; sonst aus den Modellen deines Grok-Tarifs (das neueste Grok und für Schnell ein Mini-Modell, wo es eines gibt); sonst aus den Modellen, die du hinzugefügt hast und die nicht auf diesem Computer laufen (OpenRouter, ein Endpunkt), deren Namen eine dieser Familien nennen. Ein Modell auf diesem Computer wird nie für dich gewählt, weil sein Name nicht verrät, wie stark es ist, und ein kleines Modell (Haiku, Luna) wird nie zu Am besten: Mit nur kleinen oder lokalen Modellen bleiben die Stufen leer, bis du wählst, und eine Custom-Sitzung behält dann das Modell, das sie gewählt hat. Sobald Am besten ein Modell nennt, bietet die Startseite **Automatisch** für Custom an, und seine Sitzungen koordinieren Subagenten (Hydor-Subagenten, wie in jeder Sitzung). Auf dem Tab **Custom** kannst du für eine Stufe jedes seiner Modelle nennen (siehe [Woher die Modelle von Custom kommen](#where-customs-models-come-from)). Ein Claude Code oder Codex, bei dem du nicht angemeldet bist, ist im Schalter ausgegraut, mit einer Zeile, die sagt, dass es **Nicht eingerichtet** ist, und einer Schaltfläche **Einrichten**; der Abschnitt öffnet sich beim ersten Programm, das du verwenden kannst. Die dafür gespeicherten Stufen bleiben, wie sie sind, für den Fall, dass du dich anmeldest. Eine Stufe, die du in Ruhe lässt, folgt dem neuesten Modell ihrer Art beim jeweiligen Programm. **Zurück zu den Standardeinstellungen** im Menü **⋯** neben dem Titel stellt sie wieder her, auch die Auswahl von Custom.

Zwei Schalter in der Gruppe **Modellstufen in Sitzungen** unter den Leistungsstufen legen fest, wie Sitzungen sie nutzen:

- **Subagenten koordinieren** (zu Beginn an): Der Haupt-Agent einer Sitzung soll planen, klare Teile an Subagenten mit günstigeren Stufen übergeben und ihre Arbeit prüfen, und ein Subagent, der ohne Stufe angefordert wird, bekommt Standard. Ist der Schalter aus, arbeiten Agenten allein, sofern sie sich nicht anders entscheiden, und die Startseite und das Aufgabenformular haben kein Automatisch.
- **Max für schwierige Probleme** (zu Beginn an): Ein Haupt-Agent auf Automatisch darf sich selbst auf Max setzen, wenn ein Problem für Am besten zu schwer ist. Ist der Schalter aus, bleiben Sitzungen auf Automatisch bei Am besten.

## Agentenprogramme installieren und aktualisieren sich selbst

Claude Code, Codex, Gemini CLI, Grok Build und die anderen sind Programme auf diesem Computer. Du musst sie nicht von Hand installieren. Antigravity CLI kommt mit Googles eigenem Installationsprogramm, das bei der Anmeldung ausgeführt wird (siehe [Antigravity CLI](#antigravity-cli)). Es aktualisiert sich selbst.

Öffne [Einstellungen → Agenten → Konten](/settings?s=accounts&find=Agent%20programs) und sieh dir die Gruppe **Agentenprogramme** an. Sie listet Claude Code, Codex, Gemini CLI, OpenCode, Qwen Code, Auggie, Grok Build und die Agenten, die einen ACP-Adapter brauchen, jeweils mit der Version, die die Sitzungen ausführen, und der Herkunft:

- **deine eigene Installation**: Du hast es selbst installiert (bei Grok Build auch mit dem eigenen Installer von xAI, der es in `~/.grok/bin` ablegt).
- **von der App installiert**: Die App hat es in ihrem eigenen Ordner installiert.
- **In der App enthalten**: Codex wird mit der App ausgeliefert.
- **Nicht installiert: Wird bei der ersten Nutzung automatisch installiert**: fehlt. Klicke auf **Installieren**, um es jetzt zu holen.

Eine Zeile sagt außerdem „… ist erschienen“, wenn eine neuere Version verfügbar ist. Die Zeile von Codex ergänzt „deins im Terminal: …“, wenn du auch ein eigenes Codex hast: Die Sitzungen führen das der App aus, und ein Terminal führt deins aus.

Ein fehlendes Programm installiert sich außerdem beim ersten Bedarf selbst: Claude Code, wenn du dich dort anmeldest oder eine Claude-Code-Sitzung startest, ein ACP-Agent, wenn du ihn unter Einstellungen → Agenten → Weitere Agenten hinzufügst oder eine Sitzung mit ihm startest, und Grok Build, wenn du dafür auf **Anmelden** klickst. Die App installiert sie mit npm in ihren eigenen Ordner, du brauchst also keine Administratorrechte.

Goose, Kimi CLI und einige andere Agenten stehen nicht in dieser Liste: Installiere sie selbst (Einstellungen → Agenten → Weitere Agenten zeigt, wo du sie bekommst). Antigravity CLI steht auch nicht darin: **Anmelden** unter Konten installiert es. Ein Agent, der einen ACP-Adapter braucht, installiert sich in zwei Teilen, dem Adapter und dem Agenten selbst; die Liste zeigt für beide eine Zeile.

## Agentenprogramme aktuell halten

Wenn [**Automatisch aktualisieren**](/settings?s=accounts&find=Update%20automatically) eingeschaltet ist, die letzte Zeile unter **Agentenprogramme** (die Option ist standardmäßig an, solange du sie nicht ausschaltest), bringt die App jedes Agentenprogramm einmal am Tag auf die neueste Version. Der erste Durchlauf findet etwa zehn Minuten nach dem Start der App statt.

- Die Kopien, die die App installiert hat, werden mit npm in ihrem eigenen Ordner aktualisiert. Codex wechselt zu einer Kopie, die neuer ist als die mit der App gelieferte.
- Deine eigenen Installationen werden mit ihrem eigenen Updater aktualisiert: `claude update` für Claude Code, `codex update` für Codex (die Version, die dein Terminal startet), `opencode upgrade` für OpenCode, `grok update` für Grok Build.
- Gemini CLI, Qwen Code, Auggie, Grok Build oder ein Agent mit ACP-Adapter, die du mit `npm install -g` installiert hast, werden mit npm aktualisiert, sofern dein Benutzer in diesen Ordner schreiben darf. Alles, was auf anderem Weg installiert wurde, musst du so aktualisieren, wie du es installiert hast.
- Claude Code folgt seiner eigenen Release-Linie: der stabilen, wenn in den Einstellungen `"autoUpdatesChannel": "stable"` steht, sonst der neuesten.
- Wenn du die eigenen Updates von Claude Code mit `DISABLE_AUTOUPDATER=1` ausgeschaltet hast (das Docker-Image tut das), aktualisiert die App dein Claude Code ebenfalls nicht von selbst. **Jetzt aktualisieren** tut es trotzdem.

Die App behält eine neue Version erst, wenn sie so funktioniert, wie die Sitzungen sie nutzen. Claude Code muss beim Start einer Sitzung antworten und seine Modelle auflisten, Codex muss seinen App-Server starten und seine Modelle auflisten, und die übrigen müssen starten und ihre Version nennen. Dafür ist keine Anmeldung nötig, und dein Tarif wird nicht beansprucht. Jedes Programm hat eine Minute Zeit zu antworten, und es zählt nur die Zeit, in der der Computer wach ist. Ein Mac, der mitten in der Prüfung in den Ruhezustand geht, verbraucht die Minute also nicht. Ein Programm, das beim ersten Mal langsam antwortet (ein Mac sieht ein neues Programm erst durch, bevor es zum ersten Mal läuft), wird mit zwei weiteren Minuten neu gestartet und scheitert nur, wenn es auch dann nicht antwortet. Eine Version, die scheitert, wird rückgängig gemacht:

- Eine von der App installierte Kopie oder eine deiner eigenen, die sie mit npm aktualisiert hat, geht auf die vorherige Version zurück.
- Bei deinem eigenen Claude Code laufen die Sitzungen weiter mit der vorherigen Version, die der Installer von Claude Code neben der neuen aufbewahrt. Der Befehl `claude` im Terminal bleibt auf der neuen. In der Zeile steht „… did not work here“.
- Eine gescheiterte Version wird nicht von selbst erneut versucht, die nächste aber schon, und **Jetzt aktualisieren** versucht sie erneut.

Unter dieser Zeile steht, wann die App zuletzt nachgesehen hat, etwa „Up to date · checked 2h ago“, mit **Jetzt prüfen**, um erneut nachzusehen. Wenn neuere Versionen verfügbar sind, steht das dort, mit **Jetzt aktualisieren**, um alle auf einmal zu installieren (es gibt keine Schaltfläche pro Programm). Während der Aktualisierung zeigt die App, welches Programm gerade dran ist. Die Zeilen darunter sagen, was das letzte Update geändert hat, etwa „Claude Code 2.1.308 → 2.1.316“, oder warum eine Version nicht installiert werden konnte.

Laufende Sitzungen machen mit der Version weiter, mit der sie gestartet sind. Neue Sitzungen nutzen die neue. Ist **Automatisch aktualisieren** ausgeschaltet, sieht die App trotzdem einmal am Tag nach und zeigt, was verfügbar ist, installiert aber nichts, bis du auf **Jetzt aktualisieren** klickst.

## Bei Claude Code, Codex und Grok Build anmelden

Claude Code und Codex brauchen eine Anmeldung, bevor sie arbeiten können, ebenso Grok Build und Antigravity CLI: Sie sind hier von Anfang an aufgelistet, du musst sie also nicht erst unter Weitere Agenten hinzufügen (siehe [Gemini CLI, OpenCode und andere ACP-Agenten hinzufügen](#add-gemini-cli-opencode-and-other-acp-agents)). Öffne [Einstellungen → Agenten → Konten](/settings?s=accounts) (auf dem Smartphone sind die Einstellungen eine Liste von Bereichen: tippe unter „Agenten“ auf **Konten**; der Titel oben bringt dich zurück). Die Gruppe **Konten** (ihr (i) erklärt, dass jede Zeile die Anmeldung eines Agenten ist, die seine Sitzungen nutzen, dass du dich bei einem anmeldest, um ihn zu den Agenten hinzuzufügen, mit denen du eine Sitzung starten kannst, und dass du ein weiteres Abonnement hinzufügen kannst, zum Beispiel ein berufliches und ein privates: Jede Sitzung startet mit einem Konto, das noch Nutzung übrig hat, oder mit dem, das du auswählst) listet Claude Code, Codex, Grok Build und Antigravity CLI in dieser Reihenfolge auf, jeweils mit allen seinen Konten: seinem eigenen (dem, bei dem das Programm in einem Terminal angemeldet ist) und denen, die du hinzugefügt hast. Sie sind alle gleichrangig; die angemeldeten stehen zuerst. Jedes zeigt E-Mail, Tarif und Anmeldemethode oder in Rot „Nicht angemeldet“ oder das, was schiefgegangen ist; ein noch nicht verknüpftes Grok Build oder Antigravity CLI zeigt „xAI · Grok-Abo oder API-Key“ bzw. „Google · Google-AI-Abo (Gemini)“, mit einer Schaltfläche **Anmelden**. Ein abgemeldetes eigenes Konto eines Programms, bei dem ein anderes seiner Konten angemeldet ist, zeigt dezent „Nicht angemeldet und auch nicht nötig: Sitzungen verwenden deine anderen Konten“.

So meldest du dich an:

1. Klicke neben dem Agenten auf **Anmelden**.
2. Wähle die Methode:
   - Claude Code: **Claude-Abonnement** (dein Claude-Tarif) oder **Konsole (API-Abrechnung)** (ein Anthropic-API-Konto).
   - Codex: **Gerätecode** oder **Browserumleitung**.
   - Grok Build: nichts zu wählen, die Anmeldung läuft immer über einen Code.
3. Klicke auf **Anmeldelink abrufen**.
4. Folge den Schritten, die der Dialog zeigt:
   - Claude Code: Öffne den Link (**Anmeldeseite öffnen**), genehmige den Zugriff in deinem Browser, füge dann den Code, den die Seite zeigt, in **Code von der Seite einfügen** ein und klicke auf **Anmeldung abschließen**.
   - Codex, Gerätecode: Öffne den Link auf einem beliebigen Gerät, melde dich bei ChatGPT an und gib den einmaligen Code ein, den der Dialog zeigt. Der Dialog bemerkt von selbst, wenn du fertig bist.
   - Codex, Browserumleitung: Nach der Anmeldung versucht dein Browser, eine „localhost“-Seite zu öffnen, und scheitert. Kopiere die Adresse dieser Seite, füge sie in **localhost-Adresse aus deinem Browser einfügen** ein und klicke auf **Anmeldung abschließen**.
   - Grok Build: Du bekommst einen Link und einen einmaligen Code. Öffne den Link auf einem beliebigen Gerät, melde dich mit deinem Grok-Konto an und bestätige den Code (**2. Bestätige diesen Code**). Es wird nichts zurückgefügt: Der Dialog bemerkt von selbst, wenn du fertig bist. Wenn Grok Build nicht auf diesem Computer ist, steht im Dialog zuerst „Grok Build wird zuerst installiert: Das dauert ein bis zwei Minuten.“

Wenn es klappt, siehst du „Claude Code is signed in“ (oder Codex, oder Grok Build). Wenn es scheitert, sagt der Dialog warum; klicke auf **Erneut versuchen**. Wenn du dich bei Grok Build oder Antigravity CLI schon einmal über ein Terminal angemeldet hast, verknüpft **Anmelden** es nur („Already signed in“). Eine abgeschlossene Anmeldung fügt den Agenten zu denen hinzu, mit denen du eine Sitzung starten kannst.

Antigravity CLI, der Agent von Google für deinen Google-KI-Tarif, hat in derselben Gruppe eine eigene Zeile **Antigravity CLI**. Seine Anmeldung funktioniert genauso, mit einem Code zum Zurückeinfügen, und installiert zuerst das Programm von Google, wenn es nicht vorhanden ist: siehe [Antigravity CLI](#antigravity-cli).

Nach der Anmeldung heißt die Schaltfläche **Konto wechseln**: Sie startet dieselbe Anmeldung für ein anderes Konto (bei Grok Build mit einem neuen Code). **Abmelden** findest du im Menü **⋯** der Zeile: Es meldet das Programm nach deiner Bestätigung auf diesem Computer ab, für jedes Terminal und jeden Editor, die es nutzen.

Wenn du eine Grok-Build-Sitzung startest, während es abgemeldet ist, steht auf der Seite der neuen Sitzung „Grok Build ist nicht angemeldet. Melde dich an, dann startet die Sitzung.“ und die Anmeldung öffnet sich; sobald du sie abschließt, startet die Sitzung. Wird Grok Build mitten in einer Sitzung abgemeldet, bittet dich ein Banner über ihrem Nachrichtenfeld, dich anzumelden, und die Sitzung geht danach weiter (siehe [Wenn ein Konto abgemeldet ist](#when-an-account-is-signed-out)). Ein xAI-API-Key in `XAI_API_KEY` in der Umgebung der Agenten funktioniert für Grok Build anstelle eines Abonnements.

Die Willkommenstour (über **Hilfe** in der Seitenleiste) fragt, welche Agenten und Modelle du nutzen möchtest (darunter Claude, ChatGPT, Grok und Google AI (Gemini)), und führt dich in einem Schritt ebenfalls durch diese Anmeldungen.

## Ein zweites Konto hinzufügen (beruflich und privat)

Du kannst mehr als ein Konto für Claude Code, Codex oder Grok Build anmelden, zum Beispiel einen beruflichen und einen privaten Tarif. Hydor startet jede Sitzung mit dem Konto mit der meisten verbleibenden Nutzung oder mit dem, das du auswählst.

1. Öffne [Einstellungen → Agenten → Konten](/settings?s=accounts&find=Accounts).
2. Klicke neben dem Titel der Gruppe **Konten** auf **Konto hinzufügen**.
3. Wähle **Claude Code**, **Codex** oder **Grok Build** (Antigravity CLI wird nie angeboten: Es hat nur eine Anmeldung, siehe [Antigravity CLI](#antigravity-cli)), gib einen Namen ein (bis zu 40 Zeichen, etwa „Arbeit“ oder „Persönlich“) und klicke auf **Hinzufügen und anmelden**.
4. Der Anmeldedialog für das neue Konto öffnet sich. Melde dich an, wie oben beschrieben.

Jedes hinzugefügte Konto meldet sich für sich an und behält seinen eigenen Sitzungsverlauf. Deine Einstellungen, Anweisungen, Skills und Plugins werden mit dem eigenen Konto des Programms geteilt, Änderungen gelten also für beide. Bei Claude Code gilt ein Ordner, dem du mit dem eigenen Konto vertraut hast, auch für ein hinzugefügtes Konto als vertrauenswürdig, sodass in dessen Sitzungen die eigenen Berechtigungsregeln des Ordners gelten. Seine Sitzungen erhalten auch die MCP-Server, die du zu Claude Code hinzugefügt hast, für deine gesamte Arbeit und für den Ordner; bei einem Server, bei dem du dich im Browser anmeldest, ist diese Anmeldung weiterhin für jedes Konto nötig. Zwei Konten desselben Agenten können nicht denselben Namen haben.

Ein hinzugefügtes Grok-Build-Konto hat einen eigenen Ordner mit seiner Anmeldung und dem eigenen Sitzungsverlauf von Grok. Es teilt die eigenen Einstellungen von Grok Build: Konfiguration, Regeln (`AGENTS.md`), Skills, Plugins und MCP-Anmeldungen.

Jedes hinzugefügte Konto hat eine eigene Zeile mit **Anmelden** oder **Konto wechseln**; in seinem Menü **⋯** findest du **Abmelden**, **Umbenennen** und **Entfernen**:

- **Umbenennen** fragt nach einem neuen Namen.
- **Abmelden** meldet das Konto ab. Eine Sitzung, die mit ihm läuft, wechselt mit deiner nächsten Nachricht zu einem anderen Konto (wenn **Bei erreichtem Limit das Konto wechseln** aktiviert ist) oder kann nicht arbeiten, bis sich das Konto wieder anmeldet.
- **Entfernen** nimmt das Konto aus der App. Seine Sitzungen verschwinden aus der Liste, ihr Verlauf bleibt aber auf der Festplatte, es sei denn, du setzt zusätzlich das Häkchen bei **Auch die Anmeldung und den Verlauf seiner Sitzungen löschen**. Ein Konto kannst du nicht entfernen, solange Sitzungen damit laufen: Stoppe sie zuerst.

Die [Seite „Nutzung“](/usage) zeigt für jedes hinzugefügte Konto von Claude Code, Codex oder Grok Build eine Karte mit den jeweils eigenen Limits.

## Das Konto wählen, mit dem eine Sitzung läuft

Wenn der gewählte Agent zwei oder mehr Konten zur Auswahl hat, zeigen die **Optionen** der Startseite eine Zeile **Konto** (ein abgemeldetes eigenes Konto eines Programms wird weggelassen, sobald du ein weiteres hinzugefügt hast). Klicke darauf:

- **Automatisch** („Das Konto mit der meisten verbleibenden Nutzung“) ist die erste Zeile und die Voreinstellung. Hydor startet jede Sitzung mit einem angemeldeten Konto, das für ihr Modell noch Nutzung übrig hat, das am wenigsten genutzte zuerst. Laufende Sitzungen zählen ein wenig mit, sodass Sitzungen, die du gemeinsam startest, auf deine Konten verteilt werden. Konten mit Tarif kommen zuerst, dann kostenlose Tarife, dann Konten ohne Tarifgrenzen (Abrechnung nach Nutzung). Ein abgemeldetes Konto wird nie verwendet, ebenso keines, dessen Tarif das Modell abgelehnt hat. Wenn alle Konten ihr Limit erreicht haben, startet die Sitzung mit dem Konto, das zuerst zurückgesetzt wird (eine Claude-Code-Sitzung kann stattdessen mit API-Guthaben weiterlaufen, siehe unten).
- Jedes Konto hat unter seinem Namen eine Zeile: wie viel seiner Nutzung verbraucht ist („49 % verbraucht“), „Limit erreicht · wird in 2 Tagen zurückgesetzt“, „Keine Tarifgrenzen“ oder „Nicht angemeldet“ (dieses kannst du nicht auswählen). Das eigene Konto eines Programms ist mit seiner E-Mail benannt oder mit „Claude Codes eigenes Konto“, solange seine E-Mail nicht bekannt ist; die anderen haben die Namen, die du ihnen gegeben hast.
- **Konten verwalten** öffnet Einstellungen → Agenten → Konten.

Wähle ein Konto, und neue Sitzungen dieses Agenten starten dort, solange es sie übernehmen kann; die Startseite merkt sich die Wahl, an jedem Ort gleich. Ist es abgemeldet oder aufgebraucht, übernimmt ein anderes (wenn **Bei erreichtem Limit das Konto wechseln** aktiviert ist, siehe unten). Ist diese Einstellung aus, gibt es kein **Automatisch**: Eine Sitzung startet mit dem Konto, das du gewählt hast, sonst mit dem ersten angemeldeten, und bleibt dort.

Hydor-Subagenten laufen ebenfalls auf Automatisch, ebenso Arbeit, die von selbst startet, etwa Geplante Aufgaben. Wenn du für eine Sitzung ein Konto gewählt hast, laufen die Hydor-Subagenten, die sie auf ihrem eigenen Programm selbst startet, mit diesem.

Sobald sein Agent zwei oder mehr Konten hat, zeigt eine Sitzung oben in der Sitzung den Namen ihres Kontos mit einem Personensymbol. Erreicht dieses Konto ein Nutzungslimit, betrifft der Limit-Hinweis über dem Nachrichtenfeld dieses Konto. Auf der Startseite erscheint der Hinweis bei Automatisch nur, wenn jedes angemeldete Konto sein Limit erreicht hat, und betrifft das Konto, das als Erstes wieder verfügbar ist; abgemeldete Konten zählen nicht.

Um eine Sitzung selbst auf ein anderes Konto zu verschieben, klicke auf den **Konto**-Chip der Sitzung und wähle eines aus (er listet die Konten, ohne Automatisch). Das funktioniert bei Sitzungen von Claude Code, Codex und Grok Build und gilt ab deiner nächsten Nachricht. Der Grok-Verlauf einer Grok-Build-Sitzung wandert mit; kann Grok sie unter dem anderen Konto nicht wieder öffnen, beginnt sie dort neu, mit einem Hinweis.

## Alle Konten nutzen: bei erreichtem Limit wechseln

Bei zwei oder mehr Konten für denselben Agenten nutzt die App alle: Neue Sitzungen starten auf einem Konto mit verbleibender Nutzung, und wenn bei einem Konto die Nutzung aufgebraucht ist, geht deine Arbeit mit einem anderen weiter. Öffne [Einstellungen → Agenten → Konten](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) und suche **Bei erreichtem Limit das Konto wechseln** in der Gruppe **Nutzungslimit erreicht** unter **Konten**, die erscheint, sobald du irgendein Konto hinzugefügt hast, auch eines für Grok Build (ihr (i) erklärt, dass neue Sitzungen auf dem Konto starten, das noch am meisten Nutzung übrig hat, und dass die Sitzung, wenn die Nutzung des Kontos einer Sitzung aufgebraucht oder das Konto abgemeldet ist, zu einem anderen Konto dieses Agenten mit verbleibender Nutzung wechselt und weitermacht). Die Option ist von Anfang an eingeschaltet und funktioniert, auch wenn kein Browser geöffnet ist. Schalte sie dort aus, wenn du das Konto lieber selbst wählst: Dann gibt es kein **Automatisch**, und keine Sitzung wechselt von selbst das Konto.

- Wenn ein Zug stoppt, weil das Konto der Sitzung sein Nutzungslimit erreicht hat, wählt die App ein anderes angemeldetes Konto desselben Agenten, das noch Nutzung übrig hat (das am wenigsten genutzte), verschiebt die Sitzung samt Verlauf dorthin und sendet „… reached its usage limit, so this session now runs on …. Continue where you left off.“ Ein kurzer Hinweis am unteren Bildschirmrand sagt, zu welchem Konto sie gewechselt ist.
- Die Subagenten, die eine Claude-Code-Sitzung im Hintergrund ausführt, machen ebenfalls weiter. Die, die noch arbeiten, wenn das Limit eintritt, stoppen bei ihrem nächsten Schritt, ihre Arbeit bleibt erhalten, und die App wartet auf sie (höchstens zwei Minuten), bevor sie die Sitzung verschiebt. Die Nachricht nennt sie dann, und der Agent setzt jeden dort fort, wo er aufgehört hat. Erreichen nur die Subagenten ein Limit (eines allein für ihr Modell), wird die Sitzung verschoben, sobald ihr Zug beendet ist und keiner von ihnen mehr arbeitet.
- Hydor-Subagenten (die Sitzungen, die ein Agent startet, um einen Teil seiner Arbeit zu erledigen) sind eigene Sitzungen, daher wechselt jeder von selbst, wenn ein Limit seinen Zug stoppt. Der Agent, der ihn gestartet hat, erfährt, dass er weitermacht und nicht, dass er gescheitert ist, und bekommt seine Antwort, wenn er fertig ist.
- Alle Konten eines Programms zählen, das eigene und die, die du hinzugefügt hast. Konten von Claude Code übernehmen von Konten von Claude Code, Codex von Codex, Grok Build von Grok Build. Antigravity CLI hat keine anderen Konten, zu denen gewechselt werden könnte, daher gilt das dort nie (siehe [Antigravity CLI](#antigravity-cli)).
- Ein Grok-Build-Konto ist am Limit, wenn die Nutzung seines Tarifs für den Zeitraum (in der Regel eine Woche) aufgebraucht ist und weder Prepaid-Guthaben noch Pay-as-you-go übrig ist. Die Sitzung wechselt dann zu einem anderen angemeldeten Grok-Konto mit verbleibender Nutzung (dem am wenigsten genutzten) und macht mit „… reached its usage limit, so this session now runs on …“ weiter. Ein kurzes Rate-Limit (eine Anfragespitze) verschiebt nichts: Es geht von selbst vorüber. Der Limit-Hinweis über dem Nachrichtenfeld erscheint auch bei Grok-Sitzungen.
- Ein Ziel, das die App steuert, gehört der App und läuft deshalb auf dem neuen Konto weiter. Ein Ziel, das in Codex als `/goal` eingegeben wurde, wandert mit der Sitzung und läuft weiter.
- Es zählt die Nutzung, die für das Modell der Sitzung übrig ist. Ein Limit nur für ein Modell, etwa ein Wochenlimit für Fable, hält nur Sitzungen mit diesem Modell auf: Eine Sitzung mit Sonnet oder Opus wechselt trotzdem zu einem Konto, das nur seinen Fable-Anteil aufgebraucht hat. Ein Konto, dessen Plan das Modell der Sitzung nicht enthält, wird für sie übergangen (Claude Code sagt dann, das Modell „requires usage credits“, wie Fable bei einem Pro-Plan): Die Sitzung wechselt zu einem Konto, dessen Plan das Modell enthält, oder wartet, bis das erste davon zurückgesetzt wird, und der Hinweis sagt „Der Plan von … enthält … nicht“.
- Wenn Claude Code deine Anfrage wegen eines Abrechnungsproblems mit dem Abo abbricht (es kann das Abo des Kontos nicht nutzen, meist weil eine Zahlung überfällig ist), wird der Durchlauf als fehlgeschlagen markiert, und dieses Konto wird von da an übergangen, auch nach einem Neustart: Keine Sitzung wechselt zu ihm und keine startet darauf. Es wird wieder verwendet, sobald seine Nutzung wieder die Limits des Tarifs zeigt (nachdem du bezahlt oder verlängert hast), sobald ein Durchlauf darauf durchkommt oder wenn du dich erneut dort anmeldest oder es für eine Sitzung auswählst; andernfalls wird es spätestens nach einem Tag erneut versucht. Mit **Bei erreichtem Limit das Konto wechseln** setzt Hydor deine letzte Anfrage über ein anderes angemeldetes Konto mit Claude-Abo fort, wenn dort für das Modell noch Kontingent verfügbar ist. Hat keines Kontingent frei, setzt sich die Sitzung mit **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** von selbst auf dem ersten wieder verfügbaren Konto fort, und ihr Hinweis nennt, wann; der Agent, der einen Hydor-Subagent gestartet hat, erfährt, dass dieser weitermacht, und nicht, dass er fehlgeschlagen ist. Kann Hydor nicht wechseln, bleibt der Abrechnungsfehler in der Sitzung sichtbar.
- Wenn alle Konten am Limit sind, wird nichts verschoben (außer **Bei erreichtem Limit API-Guthaben verwenden** ist eingeschaltet, unten, für Claude Code). Ist **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** eingeschaltet, macht die Sitzung weiter, wenn das erste Konto zurückgesetzt wird, und zwar auf diesem Konto. Der Limit-Hinweis auf der Startseite nennt dann dieses Konto und wann es zurückgesetzt wird („Work wird zuerst zurückgesetzt, in 3 Std. 36 Min“). Das gilt auch für Grok-Build-Sitzungen. Mehr dazu unter [Nutzung, Limits und Kosten](/guide/usage#continue-sessions-automatically-after-a-limit).
- Kurz nachdem das Limit eines Kontos zurückgesetzt wurde, liest die App dessen Nutzung erneut, bevor sie entscheidet, wohin eine wartende Sitzung geht. Die Sitzung wechselt dorthin daher sofort, statt an das Konto weitergeschickt zu werden, an dessen Limit sie noch hängt.
- Sitzungen, die von allein wechseln, gehen nacheinander: Hat ein Konto wieder Nutzung, während mehrere Sitzungen warten, wechselt jede erst, sobald in der Nutzung dieses Kontos zu sehen ist, was die vorige verbraucht hat. Haben die dorthin gewechselten Sitzungen etwa die Hälfte des Spielraums verbraucht, den das Konto bei der ersten von ihnen hatte, nimmt es keine weiteren mehr auf, solange sie arbeiten, damit sie Raum zum Weitermachen haben. Die anderen warten auf das nächste Konto, das wieder frei wird, und ihr Hinweis sagt, warum („Work 3 hat noch Nutzung übrig, reserviert für die 4 Sitzungen, die dorthin gewechselt sind.“). Eine Nachricht, die du an eine wartende Sitzung schickst, oder eine neue Sitzung, die du startest, wird davon nie zurückgehalten.
- Lässt sich eine Sitzung nicht verschieben, sagt ein kurzer Hinweis am unteren Bildschirmrand, warum, und die Sitzung bleibt auf ihrem Konto: Ist **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** eingeschaltet, macht sie weiter, wenn dieses Konto zurückgesetzt wird. Eine Kopie ihres Verlaufs, die eine frühere Verschiebung im anderen Konto hinterlassen hat, hält die Verschiebung nicht auf: Der Verlauf ersetzt diese Kopie, und was in der Kopie anders ist, kommt in den **Papierkorb** auf der Dateiseite.
- Eine neue Sitzung auf einem von dir gewählten Konto, das am Limit oder abgemeldet ist, startet stattdessen auf einem mit verbleibender Nutzung (wenn keines mehr Nutzung übrig hat, auf dem Konto, das zuerst zurückgesetzt wird, damit sein Hinweis angibt, wann es dort weitergeht). Eine Nachricht, die du an eine Sitzung sendest, deren Konto am Limit oder abgemeldet ist, verschiebt die Sitzung zuerst, damit die Nachricht nicht abgewiesen wird; ein Fork tut das ebenfalls. Mit deiner Nachricht erfährt der Agent, dass er jetzt auf einem Konto mit verbleibender Nutzung läuft, damit er nicht auf das Zurücksetzen des alten Kontos wartet, und welche seiner Subagenten weitermachen können.
- Sitzungen, die in VS Code oder in einem Terminal geöffnet sind, bleiben auf ihrem Konto.
- Zurücksetzungen von Limits (Codex-Reset-Guthaben, Claude-Reset-Gutschriften) und API-Guthaben gibt es weiterhin nur für Claude Code und Codex.
- Die eigenen kurzen Fragen der App an Claude Code oder Codex (das Hilfsmodell auf **Automatisch**, die schnellen Modellschritte einer App, Commit-Nachrichten, Pull-Request-Beschreibungen, Befehlsvorschläge) gehen zuerst an deine angemeldeten Konten mit verbleibender Nutzung und dann weiter an das nächste, wenn eines nicht antworten kann. Wenn weder Claude Code noch Codex antworten kann, springt eines deiner Custom-Modelle ein (siehe [Wenn ein Konto abgemeldet ist](#when-an-account-is-signed-out)).

## Wenn ein Konto abgemeldet ist

Ein Konto von Claude Code, Codex oder Grok Build kann abgemeldet werden: Seine Anmeldung ist abgelaufen oder wurde widerrufen, und das Programm meldet „Not logged in · Please run /login“ oder „401 Unauthorized“. Hydor liest das vom Programm selbst ab (von dessen Status und dessen Nutzung) und weiß es daher, bevor eine Nachricht abgewiesen wird. Ein abgemeldetes Konto wird übersprungen, bis es wieder angemeldet ist, hier oder in einem Terminal (die App bemerkt es innerhalb weniger Minuten, solange sie geöffnet ist). Eine widerrufene Anmeldung kann für das Programm noch angemeldet aussehen: Wird sie abgelehnt, wird das Konto 15 Minuten lang übersprungen und dann erneut versucht. Die App umgeht das, wo es geht, und bittet dich nur dann, dich erneut anzumelden, wenn nichts anderes die Aufgabe übernehmen konnte. (Bei einem Claude Code oder Codex, bei dem du dich hier nie angemeldet hast, bittet sie dich, dich anzumelden, ohne „erneut“, und Hydor startet weder dessen Sitzungen noch dessen Hydor-Subagenten: Stattdessen sagt es, warum.)

**Sitzungen mit Grok Build und Antigravity CLI.** Wird eine davon mitten in einem Durchgang wegen der Anmeldung abgewiesen, stoppt die Sitzung, und ein Banner über ihrem Nachrichtenfeld zeigt „<Konto> ist abgemeldet“ mit einer Schaltfläche **Anmelden**; sobald du angemeldet bist, geht sie von selbst weiter. Eine Sitzung mit Antigravity CLI tut das nur, wenn du die Anmeldung selbst abgeschlossen hast, im Dialog der Aufforderung oder in den Einstellungen; bemerkt Hydor eine Anmeldung nur, verschwindet die Aufforderung, und die Sitzung zeigt „Antigravity CLI funktioniert wieder. Sende eine Nachricht, um weiterzumachen.“, denn Hydor sendet Antigravity CLI keine Nachricht, die du nicht gesendet hast. Antigravity CLI hat kein anderes Konto, auf das es ausweichen könnte, und seine Zeile unter Konten zeigt es als abgemeldet an; eine Grok-Build-Sitzung kann mit deiner nächsten Nachricht auch zu einem anderen angemeldeten Konto wechseln, wenn **Bei erreichtem Limit das Konto wechseln** eingeschaltet ist. Wenn du eine Sitzung startest, während ihr Konto abgemeldet ist, steht auf der Seite der neuen Sitzung „Antigravity CLI ist nicht angemeldet. Melde dich an, dann startet die Sitzung.“ (oder Grok Build) und dieselbe Anmeldung öffnet sich; sobald du sie abschließt, startet die Sitzung. Schließt du die Anmeldung stattdessen, wartet deine Nachricht im Feld der Startseite.

- **Deine Sitzungen.** Wenn das Konto einer Sitzung abgemeldet ist und [Bei erreichtem Limit das Konto wechseln](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) eingeschaltet ist (das ist von Anfang an so), wechselt die Sitzung mit ihrem gesamten Verlauf zu einem anderen angemeldeten Konto desselben Agenten, das noch Nutzung übrig hat. Eine Nachricht, die du sendest, oder ein Fork verschiebt sie zuerst, damit sie nicht abgewiesen wird; nach einem abgewiesenen Durchgang von Claude Code oder Codex wechselt die Sitzung und macht dort weiter. Ein kurzer Hinweis am unteren Bildschirmrand lautet „<Sitzung>: <Konto> ist abgemeldet, daher geht es mit <anderes Konto> weiter“, und dem Agent wird mitgeteilt: „… is signed out, so this session now runs on …. Continue where you left off.“
- **Wenn eine Sitzung nicht wechseln kann.** Ist **Bei erreichtem Limit das Konto wechseln** ausgeschaltet oder hat kein anderes Konto dieses Agents noch Nutzung übrig, stoppt die Sitzung. Ein Banner über ihrem Nachrichtenfeld zeigt „<Konto> ist abgemeldet“ und „Diese Sitzung geht weiter, sobald du dich erneut anmeldest.“ mit einer Schaltfläche **Anmelden**. Sobald du wieder angemeldet bist, hier oder in einem Terminal, geht die Sitzung von selbst weiter, und dem Agent wird mitgeteilt: „Signed in again. Continue where you left off.“
- **Hintergrundarbeit.** Die kleinen Aufgaben des [Hilfsmodells](/settings?s=models&find=Helper%20model) auf **Automatisch** (Sitzungstitel, Memory-Notizen, Kürzen von [deinem Profil](/guide/memory#your-profile), schnelle Modellschritte einer App, Commit-Nachrichten, Pull-Request-Beschreibungen …) überspringen ein abgemeldetes Konto. Zuerst werden die angemeldeten Konten von Claude Code gefragt, die mit verbleibender Nutzung vor denen am Limit, danach die von Codex auf dieselbe Weise. Ein Programm, bei dem du nicht angemeldet bist, wird gar nicht erst gestartet. Wenn weder Claude Code noch Codex antworten können (abgemeldet, am Limit oder nicht installiert), übernimmt eines deiner **Custom**-Modelle die Aufgabe: das Modell, das die Stufe **Schnell** von Custom in [Einstellungen → Agenten → Modelle → Leistungsstufen](/settings?s=models&find=Tiers) nennt (danach **Standard**, und für die seltenen größeren Aufgaben **Am besten**, dann **Max**), oder sonst das günstigste Modell, das du hinzugefügt hast (ein Modell auf diesem Computer gilt als kostenlos). Die Modelle eines verknüpften Grok-Tarifs zählen ebenfalls, da sie über Grok Build antworten, ein anderes Programm als diese beiden. Ist also nur ein Grok-Tarif verknüpft, läuft diese Arbeit darauf. Es werden höchstens zwei versucht. Was es kostet, wird wie die Nutzung jedes Custom-Modells gezählt.
- **Die Aufforderung zur Anmeldung.** Nur wenn nichts die Arbeit übernehmen konnte und ein Konto abgemeldet war, erscheint auf jeder Seite unten rechts eine Karte (auf einem Smartphone über dem Nachrichtenfeld). Ihr Titel lautet „Erneut bei Claude Code anmelden“ (oder Codex, Grok Build oder Antigravity CLI; „Bei Claude Code anmelden“, wenn du dich hier nie dort angemeldet hast), darunter „<Konto> ist abgemeldet.“ (der Name oder die E-Mail-Adresse des Kontos oder „das eigene Konto von Claude Code“), und sie nennt den Grund: „Hintergrundarbeit braucht es (Kürzen deines Profils), und kein anderes Konto und kein Custom-Modell konnte sie übernehmen.“ oder, bei einer Sitzung, die sie gestoppt hat, „… geht weiter, sobald du dich anmeldest.“ **Anmelden** öffnet denselben Anmeldedialog wie [Einstellungen → Agenten → Konten](/settings?s=accounts). **Nicht jetzt** blendet die Karte für eine Stunde aus; eine Sitzung, die deswegen stoppt, zeigt die Karte erneut, und das Banner in dieser Sitzung bleibt. Solange eine Sitzung, die sie gestoppt hat, auf dem Bildschirm ist, fragt stattdessen das Banner über ihrem Nachrichtenfeld, und die Karte lässt ihm den Platz. Es werden höchstens zwei Karten gleichzeitig angezeigt, dann führt „+N weitere“ zu Einstellungen → Agenten → Konten. Eine Karte verschwindet, sobald das Konto wieder angemeldet ist, über die Karte, in den Einstellungen oder in einem Terminal (die App bemerkt es innerhalb weniger Minuten, solange sie geöffnet ist). Eine Anmeldung bei Antigravity CLI in einem Terminal wird so nicht bemerkt: nutze **Anmelden** auf der Karte. Sie verschwindet auch, sobald die Hintergrundarbeit auf andere Weise wieder erledigt wird (ein anderes Konto oder ein Custom-Modell antwortet). Wenn sowohl Claude Code als auch Codex abgemeldet sind, wird nur nach Claude Code gefragt, das zuerst antwortet.

Dein Profil zeigt es ebenfalls: Wenn das Kürzen fehlgeschlagen ist, weil ein Konto abgemeldet ist, steht der Grund darunter („Dein Claude-Code-Konto „Work“ ist abgemeldet, und kein anderes Konto und kein Custom-Modell konnte das übernehmen: Melde dich erneut an (Einstellungen → Agenten → Konten).“ oder „Claude Code ist abgemeldet, und kein anderes Konto und kein Custom-Modell konnte das übernehmen: …“ für das eigene Konto des Programms, solange seine E-Mail-Adresse nicht bekannt ist), und die Karte erscheint.

**Wenn Google dich bittet, das Konto zu bestätigen.** Google kann das verlangen, bevor Antigravity CLI wieder funktioniert. Seine Sitzungen lassen sich weiterhin öffnen, aber auf eine Nachricht kommt nur „Verification Required“ zurück. Hydor liest dann einmal mit Antigravity CLI die Nutzung deines Tarifs, woher auch die Seite von Google stammt, und fragt dich in der Sitzung: Ein Banner über ihrem Nachrichtenfeld zeigt „Google bittet dich, dieses Konto zu bestätigen, bevor Antigravity CLI wieder funktioniert.“ und „Diese Sitzung geht weiter, sobald du das getan hast.“, mit **Konto bestätigen**, das die Seite von Google öffnet, und **Erneut prüfen**. Auf anderen Seiten sagt eine Karte dasselbe, zusätzlich mit **Nicht jetzt**. Sobald du das Konto bestätigt hast, drücke **Erneut prüfen** in der Aufforderung: Wenn Antigravity CLI wieder funktioniert, verschwindet die Aufforderung, die Sitzung geht sofort weiter, und dem Agent wird mitgeteilt: „Account verified. Continue where you left off.“ Eine Prüfung an anderer Stelle (das Öffnen der [Seite „Nutzung“](/usage), ihr **Aktualisieren** oder **Erneut prüfen** auf ihrer Karte) entfernt nur die Aufforderung, und die Sitzung zeigt „Antigravity CLI funktioniert wieder. Sende eine Nachricht, um weiterzumachen.“ Solange Google noch fragt, steht in einem Hinweis „Google bittet dich weiterhin, dieses Konto zu bestätigen“. Auch eine neue Anmeldung, etwa mit einem anderen Konto, entfernt die Aufforderung, und die Sitzung geht weiter.

## API-Guthaben verwenden, wenn jedes Konto am Limit ist

Wenn du einen Anthropic-API-Key hast (von [console.anthropic.com](https://console.anthropic.com) → API keys), können deine Claude-Code-Sitzungen damit weitermachen, wenn jedes Claude-Code-Konto sein Nutzungslimit erreicht hat, anstatt zu stoppen. Das kostet Geld: Die Sitzung wird von Anthropic zu API-Preisen abgerechnet, solange sie so läuft, und ist nicht durch dein Abo abgedeckt.

1. Öffne [Einstellungen → Agenten → Konten](/settings?s=accounts&find=Use%20API%20credit%20at%20a%20limit). Klicke in der Zeile eines Claude-Code-Kontos unter **Konten** (das eigene Konto des Programms oder ein Konto, das du hinzugefügt hast) auf **⋯** und dann auf **API-Key hinzufügen…**.
2. Füge den Key unter **Anthropic-API-Key** ein und klicke auf **Key speichern**. Die App prüft ihn bei Anthropic und speichert ihn verschlüsselt auf diesem Computer. Die Zeile zeigt dann ein Label **API-Guthaben**. **API-Key ändern…** ersetzt ihn, und **API-Key entfernen** löscht ihn.
3. Schalte **Bei erreichtem Limit API-Guthaben verwenden** in der Gruppe **Nutzungslimit erreicht** ein (das (i) dort erklärt, dass Sitzungen, wenn jedes Claude-Code-Konto sein Nutzungslimit erreicht hat, weitermachen und über den Anthropic-API-Key eines Kontos abgerechnet werden, anstatt zu stoppen, und dass die Option ausgeschaltet ist, bis du sie einschaltest). Sie wird angezeigt, sobald Claude Code angemeldet ist oder du ein Claude-Code-Konto hinzugefügt hast.

Was dann passiert:

- Wenn das Konto einer Claude-Code-Sitzung sein Nutzungslimit erreicht, versucht die App zuerst, was **Bei erreichtem Limit das Konto wechseln** tut: ein anderes Konto mit übriger Nutzung. Nur wenn keines mehr etwas übrig hat und die Einstellung eingeschaltet ist, macht die Sitzung mit Abrechnung über den API-Key weiter.
- Die Sitzung bleibt bei ihrem eigenen Konto, ihr Verlauf wechselt also nicht. Hat dieses Konto keinen Key, wird der Key eines anderen Claude-Code-Kontos verwendet.
- Die Sitzung zeigt oben neben ihrem Konto ein Label **API-Guthaben**. Fahre mit der Maus darüber, um den Grund zu sehen.
- Wenn ein Tarif wieder Nutzung hat, kehrt die Sitzung nach dem Ende ihres nächsten Durchgangs dorthin zurück: zu ihrem eigenen Konto oder zu einem anderen mit übriger Nutzung. Du musst nichts tun.
- Wenn die App die Nutzung eines Kontos nicht lesen kann, verlagert sie deine Arbeit nie auf die API-Abrechnung.
- Codex ist nicht betroffen: Es hat kein API-Guthaben.

## Gemini CLI, OpenCode und andere ACP-Agenten hinzufügen

Öffne [Einstellungen → Agenten → Weitere Agenten](/settings?s=agents&find=Agents%20that%20speak%20ACP).

- **Deine Agenten** (sie erscheinen neben Claude Code und Codex, wenn du eine Sitzung startest) listet zuerst Custom auf, dann die Agenten, die du hinzugefügt hast. Bei jedem steht ein Häkchen, wenn sein Programm hier installiert ist, sonst ein Kreuz und „nicht installiert“.
- **Agenten mit ACP-Unterstützung** (installiere einen, melde dich einmal in seiner eigenen CLI an und füge ihn dann hier hinzu) listet die bekannten Agenten auf, die du noch nicht hinzugefügt hast: Gemini CLI, OpenCode, Qwen Code, Goose, Kimi CLI, Auggie, Grok Build, Antigravity CLI und weitere. Die installierten stehen zuerst. Bei einer Zeile mit „Nicht installiert“ steht, wie du den Agenten bekommst. Die Liste zeigt die ersten nicht installierten; mit **Alle anzeigen** siehst du die übrigen.

So fügst du einen hinzu:

1. Klicke am Ende seiner Zeile auf **Hinzufügen**. Die Schaltfläche ist hervorgehoben, wenn das Programm schon installiert ist.
2. Wenn die App weiß, wie sie ihn installiert (Gemini CLI, OpenCode, Qwen Code, Auggie, Grok Build und die Agenten, die einen ACP-Adapter brauchen), installiert sie ihn jetzt im Hintergrund. Goose, Kimi CLI und die übrigen installierst du selbst, mit dem Befehl oder der Adresse in ihrer Zeile. Antigravity CLI wird installiert, wenn du dich dort anmeldest.
3. Melde dich einmal im Programm des Agenten an: Öffne das [Terminal](/terminal), führe seinen Befehl aus (zum Beispiel `gemini`) und folge seiner Anmeldung. Wenn du das überspringst, sagt dir eine Sitzung: „Gemini CLI ist nicht angemeldet. Führe gemini einmal in einem Terminal aus und melde dich dort an, dann versuche es erneut.“ Grok Build und Antigravity CLI sind die Ausnahmen: Sie melden sich unter [Einstellungen → Agenten → Konten](/settings?s=accounts) an, und nach **Hinzufügen** von einem der beiden hat der Hinweis unten auf dem Bildschirm eine Schaltfläche **Anmelden**, die dorthin führt.

Gemini CLI ist für einen Gemini-API-Key oder eine Gemini-Code-Assist-Standard- oder -Enterprise-Lizenz gedacht; seine Voreinstellung hier startet es mit `--acp`. Seit dem 18. Juni 2026 bedient es Google AI Pro und Ultra (oder Gemini Code Assist für Einzelpersonen) nicht mehr: Nutze für diese Tarife die Antigravity CLI.

Der Agent erscheint jetzt in der Liste **Ausführungsumgebung** auf der Startseite.

Um einen hinzugefügten Agenten zu ändern, klicke auf **Bearbeiten**. Um ihn zu entfernen, öffne sein Menü **⋯**, wähle **Entfernen** und bestätige: Seine Sitzungen bleiben in der Liste, aber um sie fortzusetzen, muss der Agent wieder eingerichtet sein. Custom ist eingebaut: Seine Zeile sagt „Eingebaut: Modelle von OpenRouter, Ollama und vLLM, in Einstellungen → Modelle“ und hat statt Bearbeiten und Entfernen eine Schaltfläche **Modelle**.

### Grok Build

**Grok Build** ist der Coding-Agent von xAI (das Programm `grok`). Klicke unter [Einstellungen → Agenten → Konten](/settings?s=accounts) in seiner Zeile **Grok Build** auf **Anmelden**, mehr ist nicht nötig (**Hinzufügen** in seiner Zeile hier funktioniert ebenfalls): Die App installiert es beim ersten Bedarf aus npm (`@xai-official/grok`) oder nutzt ein bereits vorhandenes, auch eines aus dem eigenen Installer von xAI in `~/.grok/bin`. Danach erscheint es unter **Agentenprogramme** und wird zusammen mit den anderen aktuell gehalten. Hydor führt es über ACP aus, mit den eigenen Tools der App, den Genehmigungskarten und den Modellen von Grok.

**Berechtigungen.** Eine Sitzung hat unter **Optionen** **Fragen**, **Änderungen akzeptieren** und **Bypass**, wie bei Claude Code (siehe [Was die Berechtigungsmodi bedeuten](/guide/sessions#what-each-permissions-mode-means)).

Die Anmeldung unterscheidet sich von den anderen ACP-Agenten: nicht im Terminal, sondern unter [Einstellungen → Agenten → Konten](/settings?s=accounts), wo seine Zeile **Grok Build** von Anfang an vorhanden ist (siehe [Claude Code, Codex und Grok Build anmelden](#sign-claude-code-codex-and-grok-build-in)). Dort kannst du auch weitere Grok-Konten hinzufügen.

### Antigravity CLI

**Antigravity CLI** ist der Coding-Agent von Google für das Terminal (das Programm `agy`) und derjenige, der mit deinem Google-AI-Tarif funktioniert. Seit dem 18. Juni 2026 bedient Gemini CLI Google AI Pro und Ultra (oder Gemini Code Assist für Einzelpersonen) nicht mehr. Gemini CLI bleibt für einen Gemini-API-Key oder eine Gemini-Code-Assist-Standard- oder -Enterprise-Lizenz.

**Installation.** Google verlangt, dass andere Apps das Programm weder bündeln noch verändern und dass es mit Googles eigenem Installationsprogramm installiert wird. Deshalb kommt die App ohne es, und wenn `agy` nicht auf diesem Computer ist, führt **Anmeldelink abrufen** in der Zeile **Antigravity CLI** unter [Einstellungen → Agenten → Konten](/settings?s=accounts) zuerst Googles Installationsprogramm unverändert im Hintergrund aus: „Antigravity CLI wird zuerst mit Googles Installationsprogramm installiert: Das dauert ein bis zwei Minuten.“ Du musst nichts öffnen oder eintippen. Es legt `agy` in `~/.local/bin` ab (unter Windows in `%LOCALAPPDATA%\agy\bin`), und wenn du den Dialog schließt, läuft es trotzdem zu Ende. Wenn es nicht klappt, sagt der Dialog, warum, und zeigt den Befehl, den du selbst ausführen kannst; **Seite von Google** im Dialog sagt mehr. Auch seine Zeile in [Einstellungen → Agenten → Weitere Agenten](/settings?s=agents&find=Agents%20that%20speak%20ACP) zeigt den Befehl. Unter macOS und Linux lautet er:

```
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

Unter Windows in PowerShell:

```
irm https://antigravity.google/cli/install.ps1 | iex
```

Es aktualisiert sich selbst und gehört deshalb nicht zu den **Agentenprogrammen**, die die App aktuell hält.

**Anmelden.** [Einstellungen → Agenten → Konten](/settings?s=accounts) zeigt von Anfang an eine Zeile **Antigravity CLI** mit einer eigenen Anmeldung (wenn du dich in einem Terminal bereits bei `agy` angemeldet hast, verknüpft **Anmelden** es nur, und eine abgeschlossene Anmeldung fügt es zu den Agenten hinzu, mit denen du eine Sitzung starten kannst):

1. Klicke auf **Anmelden**, dann auf **Anmeldelink abrufen**. Ist Antigravity CLI noch nicht installiert, dauert das zuerst ein bis zwei Minuten.
2. Klicke auf **1. Öffne diesen Link**: Das ist die Anmeldeseite von Google. Melde dich mit deinem Google-Konto an, einem privaten mit Google AI Pro, Ultra, Plus oder dem kostenlosen Tarif von Antigravity. Die Seite zeigt dann einen Code.
3. Füge den Code in **2. Füge den Code von der Seite ein** ein (oder die ganze Adresse der Seite, auf der du landest) und klicke auf **Anmeldung abschließen**.

Die Zeile zeigt dann die E-Mail-Adresse und, sobald eine Sitzung geöffnet wurde, den Tarif (zum Beispiel Google AI Pro). **Abmelden** im Menü **⋯** der Zeile meldet Antigravity CLI auf diesem Computer ab, für jedes Programm, das es nutzt. In der Terminal-App erledigt `hydor accounts sign-in antigravity` dieselbe Anmeldung. Wenn du eine Sitzung startest, während es abgemeldet ist, bietet die Seite der neuen Sitzung die Anmeldung an und startet die Sitzung, sobald du sie abschließt; wird es mitten in einer Sitzung abgemeldet, bittet sie dich dort, dich anzumelden. Google kann dich auch bitten, das Konto zu bestätigen, bevor das Programm wieder funktioniert (siehe [Wenn ein Konto abgemeldet ist](#when-an-account-is-signed-out)).

**Modelle und Aufwand.** Auf der Startseite und in einer Sitzung listet **Modell** die eigenen Modelle der Antigravity CLI (Gemini-4-Modelle, Claude-Modelle und weitere, die dein Tarif bietet) und **Aufwand** (auf der Startseite unter **Optionen**) die Denkstufen des gewählten Modells, etwa low, medium, high und xhigh. Die Orchestrators von Google (ein Modell, das plant, gepaart mit Hydrogen, das die Arbeit erledigt) fehlen im Menü: Das übernehmen die [Leistungsstufen](#tiers-a-model-for-each-kind-of-job) mit Subagenten, die du sehen, öffnen und stoppen kannst. Eine Sitzung, die auf einem läuft, behält ihn. **Berechtigungen** hat **Fragen**, **Änderungen akzeptieren**, **Auto**, **Plan** und **Bypass**, wie bei Claude Code: In **Bypass** fragt sie nie (siehe [Was die Berechtigungsmodi bedeuten](/guide/sessions#what-each-permissions-mode-means)). Ihre Genehmigungskarten funktionieren wie bei anderen ACP-Agenten, und die eigenen Tools der App (Suche, Seiten, Subagenten) laufen ohne Nachfrage, wie bei Claude Code und Codex. Die Antigravity CLI zeigt ihrem Modell nur einen Teil einer langen Tool-Liste, deshalb gibt Hydor ihr die wichtigsten direkt (darunter Subagenten, Websuche, der Browser und die Computersteuerung) und dazu eines, `call_tool`, das alle anderen erreicht.

**Automatisch und Subagenten.** **Modell** steht auf **Automatisch**, wie bei Claude Code und Codex: Eine Sitzung, die du startest, denkt mit Am besten (zu Beginn Gemini 4 Neon mit high), übergibt klar abgegrenzte Teile an Hydor-Subagenten auf Standard (Gemini 4 Neon mit medium) und Schnell (Gemini 4 Hydrogen mit low) und kann sich selbst auf Max (Gemini 4 Carbon mit high) verschieben. Ihre Subagenten laufen ebenfalls auf Antigravity CLI, mit deinem Tarif und im Berechtigungsmodus der Sitzung: Sie fragen dich vor Befehlen, wenn sie es tut, und nie in **Bypass**. Ihre Antworten kommen von selbst zu ihr zurück. Hat das Limit des Tarifs sie gestoppt, warten sie in der Warteschlange über dem Nachrichtenfeld, bis du **Fortsetzen** drückst.

**Was die Bedingungen von Google hier bedeuten.** Seit dem 30. November 2026 erlauben die [Bedingungen von Google](https://antigravity.google/terms) (Punkt 6), die unveränderte Antigravity CLI in der Oberfläche einer anderen App auszuführen (über ACP, wie Hydor es tut), als Subagent eines anderen Agenten und headless. Nicht erlaubt sind ihre Anmeldung in anderer Software, das Programm als reines Modell hinter einem anderen Agenten sowie das Teilen oder Bündeln eines Tarifs unter Personen: Google kann dann den Antigravity-Zugriff sperren (du kannst Einspruch einlegen, und das Google-Konto ist nicht betroffen). Sobald es eingerichtet ist, sagt die App unter seiner Zeile: „Google erlaubt die Antigravity CLI in Sitzungen anderer Apps und als Subagent. Hydor beschränkt sie auf Sitzungen, die du startest, und ihre Subagenten, mit einer Anmeldung: keine Zeitpläne, nichts anderes, was von selbst startet.“ In Hydor heißt das:

- **Nur eine Anmeldung.** Google unterstützt keinen Wechsel zwischen Konten, deshalb kannst du keine weiteren Antigravity-CLI-Konten hinzufügen: **Konto hinzufügen** bietet es nicht an, und **Bei erreichtem Limit das Konto wechseln** gilt nie für es.
- **Sitzungen, die du startest, und ihre Subagenten.** Die Startseite, die Terminal-App, eine Chat-App (Telegram und ähnliche) und freihändige Sprache können eine starten, und es kann ein weiteres Modell eines [Arena](/guide/research#compare-models-in-the-arena)-Vergleichs sein, den du startest. Eine Antigravity-CLI-Sitzung koordiniert eigene Subagenten; eine Sitzung auf einem anderen Programm übergibt ihm nur dann einen Teil, wenn du ihn beim Namen nennst („lass Antigravity CLI das prüfen“). Ein Zeitplan, ein Lauf einer [App](/guide/apps) oder alles andere, was von selbst startet, wird abgelehnt: „Die Antigravity CLI läuft in Sitzungen, die du startest, und darin als Subagent, aber nicht in Arbeit, die von selbst startet (Zeitpläne, Apps): Hydor beschränkt deinen Google-AI-Plan auf das, was Googles Bedingungen nennen. Wähle dafür einen anderen Agenten.“
- **Keine eigenen Nachrichten der App, außer für die Arbeit ihrer Subagenten.** Was der Agent einer Sitzung dort angefordert hat, wird von selbst gesendet: der Auftrag und die Nachrichten, die seine Subagenten bekommen, die Antworten, die sie zurückschicken, und die Meldung, dass Läufe, die er in Experimente gestartet hat, zu Ende sind, damit er mit dem weitermacht, worauf er gewartet hat. Googles Bedingungen nennen sowohl Apps über ACP als auch Subagenten als erlaubt; bevor sie umgeschrieben wurden, hatten Googles Mitarbeitende solche Antworten in einem persönlichen Tarif als unzulässig bezeichnet ([ihre Antwort auf GitHub](https://github.com/google-antigravity/antigravity-cli/issues/1993), 30. November 2026). Wenn du sie lieber nicht haben willst, schalte **Subagenten koordinieren** in [Einstellungen → Modelle → Leistungsstufen](/settings?s=models&find=Lead%20with%20subagents) aus: Ihre Sitzungen arbeiten dann allein, es sei denn, du bittest um Subagenten. Was die App sonst senden würde (die Antwort einer App, eine Erinnerung), erscheint in der Sitzung als Hinweis: „Nicht gesendet: Hydor startet in deinem Google-AI-Plan keine eigenen Züge, deshalb erhält die Antigravity CLI nur die Nachrichten, die du sendest, die Antworten ihrer Subagenten und das Ende ihrer Läufe in Experimente. Um es weiterzugeben, sende es selbst:“ gefolgt vom Text. Was du selbst tust (eine Karte beantworten, einen Key speichern, deine Stimme), kommt weiterhin bei ihm an.
- **Weitermachen nach einem Limit.** Der eine Zug, den es von allein macht: Eine Sitzung, die du gestartet hast und die durch das Limit ihres Plans gestoppt wurde, macht nach dem Zurücksetzen weiter, wie die jedes Agenten, wenn **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** aktiviert ist (ein Subagent darauf ebenso), oder zu der Zeit, die du mit **Beim Zurücksetzen fortsetzen** festlegst. Siehe [Nutzung, Limits und Kosten](/guide/usage#what-happens-when-you-hit-a-limit).
- **Nicht an andere Modelle verliehen.** Seine Modelle werden weder in Custom noch dem Hilfsmodell angeboten, weil die Bedingungen nicht erlauben, dass sein Programm als reines Modell hinter einem anderen Agenten dient.

Für Arbeit ohne Aufsicht, etwa Zeitpläne und Apps, ist ein Gemini-API-Key mit Gemini CLI der richtige Weg.

Seine Nutzung erscheint als Karte auf der [Nutzungsseite](/usage), mit E-Mail-Adresse, Tarif und einer Anzeige für jedes Limit, gelesen, wenn du sie ansiehst: siehe [Die Limits eines Tarifs lesen](/guide/usage#read-a-plans-limits).

### Einen eigenen Agenten hinzufügen

Jedes Programm, das ACP spricht, kann hier laufen.

1. Klicke neben dem Titel von **Deine Agenten** auf **Eigenen Agenten hinzufügen**.
2. Fülle aus:
   - **Name**: wie er in den Listen erscheint, zum Beispiel „Gemini CLI“.
   - **Befehl**: das Programm, das gestartet wird, zum Beispiel `gemini`, oder ein vollständiger Pfad.
   - **Argumente**: was es im ACP-Modus startet, zum Beispiel `--acp`.
   - **Umgebung (optional, NAME=value pro Zeile)**: Einstellungen, die das Programm braucht, etwa eine Variable für einen API-Key.
3. Klicke auf **Speichern**.

Der Befehl muss den Agenten im ACP-Modus starten, sodass er über Standardeingabe und Standardausgabe kommuniziert.

### Agenten, die du in ihrem eigenen Programm einrichtest

Einige Agenten in der Liste sind Programme, die du selbst einrichtest, und ein paar Dinge unterscheiden sich von denen, die die App für dich installiert:

- Ihre Zeile in **Weitere Agenten** zeigt den Befehl oder die Adresse, mit der du sie installierst. Die App führt kein Skript aus dem Web für dich aus (nur Googles Installationsprogramm, wenn du dich bei Antigravity CLI anmeldest): Installiere sie selbst, im [Terminal](/terminal) oder so, wie es die Zeile sagt.
- Melde dich einmal im Programm des Agenten an, ebenfalls im Terminal (führe zum Beispiel seinen Befehl aus und folge seiner Anmeldung, oder wähle dort sein Modell). Von da an startet die App ihn. Er behält seine eigenen Sitzungen und sein Memory in seinem eigenen Ordner, und seine Genehmigungskarten sind die, die er selbst anbietet.
- Einer von ihnen verbindet sich mit einem eigenen Gateway: Richte es zuerst mit dem Einrichtungsbefehl des Agenten ein und lass das Gateway laufen.
- Wenn ein Agent ACP nicht selbst spricht, braucht er einen ACP-Adapter. Die App installiert den Adapter zusammen mit dem Agenten, beide mit npm in ihrem eigenen Ordner, ohne ihre Installationsskripte auszuführen. Ein Agent, den du selbst installiert hast, wird verwendet, wenn er im PATH liegt.
- Ein Agent, der keine MCP-Server annimmt, arbeitet nur mit seinen eigenen Tools: Die Tools der App (Seiten, Suche …) erreichen ihn nicht, und die Sitzung sagt das beim Start. Die Richtlinien der App, Memory-Notizen und Skills bekommt er trotzdem mit der ersten Nachricht.

### Was ACP-Agenten hier können und was nicht

Die App öffnet eine Sitzung im Ordner, den du wählst, zeigt die Nachrichten und Schritte des Agenten und fragt dich, wann immer der Agent um Erlaubnis bittet. Manches funktioniert anders als bei Claude Code und Codex:

- Nachrichten, die du sendest, während er arbeitet — und **Jetzt senden** bei einer Nachricht in der Warteschlange — gehen in den laufenden Durchlauf ein: Custom, Antigravity CLI, Grok Build und Hermes steuern den Durchlauf direkt, ohne ihn abzubrechen, und Agenten, die nur eine Anfrage gleichzeitig zulassen, stoppen den aktuellen Schritt und machen sofort mit deiner Nachricht weiter.
- Ein Agent, der frühere Sitzungen nicht wieder öffnen kann, beginnt neu, wenn du eine alte fortsetzt, ohne die Unterhaltung davor. Die Sitzung sagt das. Dasselbe passiert, wenn ein Agent eine Sitzung früher wieder öffnen konnte und es nicht mehr kann: Er macht mit einem Hinweis neu weiter, statt zu scheitern.
- Bilder, die du anhängst, erreichen ihn nur, wenn er Bilder akzeptiert.
- Forks und Übergaben sind nicht verfügbar (Custom hat Forks). Ziele sind es: Die eigene Schleife der App steuert sie für jeden Agenten.
- Antigravity CLI läuft nur in Sitzungen, die du startest, und als Subagent, mit einer Anmeldung (siehe [Antigravity CLI](#antigravity-cli)).
- Die Tools der App (Seiten, Suche, Memory …) erreichen einen Agenten als MCP-Server: per Adresse, wenn der Agent das akzeptiert, sonst über ein kleines Programm, das die App für ihn startet. Ein Agent, der sie so benennt, wie die App sie kennt (Grok Build und Antigravity CLI tun das), nutzt sie ohne Nachfrage. Ein Agent, der keines davon annimmt, arbeitet nur mit seinen eigenen Tools, bekommt aber trotzdem die Richtlinien, Memory-Notizen und Skills.

## Prüfen, ob deine Agenten so arbeiten, wie Hydor es erwartet

Agent-Programme werden oft aktualisiert, und ein Update kann etwas wegnehmen, worauf sich Hydor verlässt (vor dem Schreiben einer Datei nachfragen, ein Bild lesen, eine Sitzung wieder aufnehmen), oder etwas hinzufügen, das Hydor noch nicht nutzt. [Einstellungen → Agenten → Agenten prüfen](/settings?s=agentchecks) lässt jedes hier installierte Agent-Programm dieselben kurzen Prüfungen durchlaufen und markiert jede Stelle, an der eines von dem abweicht, was Hydor von ihm erwartet.

Jedes Programm durchläuft diese Prüfungen in einer eigenen Scratch-Kopie von Hydor, in der keine deiner Sitzungen, Projekte oder Memory-Notizen liegen, mit seinem günstigsten Modell und dem niedrigsten Aufwand. Custom läuft auf dem Modell, das du für seine Quick-Stufe gewählt hast, wenn dieses Modell aus deinem Claude- oder Codex-Abo kommt. Seine Modelle, die einen Schlüssel brauchen, werden nicht geprüft, weil die Prüfungen deine Schlüssel nie kopieren; die Zeile sagt das:

- **Startet und antwortet**: Es startet eine Sitzung und antwortet auf eine kurze Nachricht.
- **Tool von Hydor**: Es nutzt eines von Hydors eigenen Tools und meldet, was es zurückgab.
- **Fragt um Genehmigung**: Es fragt nach, bevor es eine Datei schreibt, und schreibt sie, sobald du erlaubst. Die Sitzung wird zuerst in den Modus versetzt, der nachfragt, und die Prüfung wartet, bis die Sitzung das bestätigt; lässt sich dieser Modus nicht setzen, wird die Prüfung nicht versucht und nicht als Fehlschlag gezählt. Die Nachricht sagt ihm, es solle um Genehmigung bitten, wenn es sie braucht; ein Programm, dessen Modell weder fragt noch schreibt (es gibt auf), wird ebenfalls nicht geprüft, und das ist keine Abweichung von dem, was Hydor erwartet.
- **Respektiert eine Ablehnung**: Es lässt die Datei ungeschrieben, wenn du Nein sagst, und macht weiter. Sie läuft im selben Modus.
- **Liest ein Bild**: Es betrachtet ein kleines Bild und nennt seine Farbe.
- **Stoppt mitten in der Runde**: Es bricht eine lange Antwort auf Wunsch ab und nimmt die nächste Nachricht an.
- **Macht nach einem Neustart weiter**: Nach einem Neustart von Hydor und dem Programm weiß es noch, was ihm gesagt wurde. Die Prüfung wartet zuerst, bis die Sitzung ihre frühere Unterhaltung wieder zeigt, und liest nur die Antwort auf ihre eigene Nachricht.
- **Forks**: Eine Kopie der Unterhaltung kennt das, was davor kam. Nennt die Kopie das Codewort zuerst nicht, wird sie ein weiteres Mal gefragt.
- **Meldet die Nutzung**: Es sagt, was seine Runden verbraucht haben.
- **Wechselt das Modell** und **Wechselt den Aufwand**: Es wechselt mitten in einer Sitzung zu einem anderen Modell oder einem anderen Aufwand und antwortet weiterhin.

Jede Prüfung wird danach beurteilt, was geschehen ist, nie danach, was das Programm über sich sagt: Die Datei ist da oder nicht, die Antwort nennt die Farbe, das Tool erscheint in der Unterhaltung.

### Sehen, was ein Lauf kostet, und ihn starten

1. Öffne [Einstellungen → Agenten → Agenten prüfen](/settings?s=agentchecks). **Was dieser Lauf kostet, vor dem Start** zeigt, wie viele Modellaufrufe der Lauf macht, wie viele Tokens er liest und schreibt, was das etwa zu API-Preisen ergibt und wie lange er höchstens dauern darf (ein Lauf dauert ein paar Minuten). Die gelesenen Tokens enthalten die zwischengespeicherten: Jeder Aufruf liest die eigenen Anweisungen des Programms und Hydors Tools erneut, deshalb ist die Zahl groß. Wurde ein Programm schon einmal geprüft, sind die Zahlen das, was sein letzter Lauf wirklich verbraucht hat. Claude Code, Codex, Grok Build und Antigravity CLI laufen über ihre Abos; bei ihnen sind die Dollarbeträge das, was dieselben Tokens zu API-Preisen kosten würden.
2. Entferne bei einem Programm den Haken, um es aus dem Lauf zu nehmen; die Zahlen passen sich an.
3. Klicke auf **Prüfungen ausführen**. Die Seite sagt, bei welchem Programm und welcher Prüfung sie gerade ist. **Stoppen** beendet den Lauf und alle Programme, die er gestartet hat. Nichts vom Lauf bleibt in deinen Sitzungen oder im eigenen Verlauf der Programme zurück: Hydor lässt die Sitzungen einer Prüfung aus deiner Liste heraus, solange sie läuft, und entfernt sie, wenn sie endet oder gestoppt wird (außer du behältst den Scratch-Ordner mit `--keep`). Zuerst wartet Hydor, bis jedes Programm des Laufs wirklich beendet ist, denn ein Programm kann beim Beenden noch einmal seinen Verlauf schreiben; der Lauf sagt, wie viele Dateien und Ordner er entfernt hat. Was ein abgebrochener Lauf hinterlassen hat, wird beim Start des nächsten Laufs und kurz nach dem Start der App entfernt.

### Das Ergebnis lesen

**Ergebnis** ist eine Tabelle mit einer Zeile für jedes Programm und einer Spalte für jede Prüfung: ✓ es funktioniert, ✗ es funktioniert nicht, – das Programm kann es nicht (oder Hydor bietet es für dieses Programm nicht an) und · nicht versucht (eine frühere Prüfung, die es braucht, wurde nicht bestanden). Eine Zelle mit einem Ring weicht von dem ab, was Hydors Code über dieses Programm sagt. Klicke auf eine Zelle, um zu sehen, was geschehen ist und was Hydor sagt. Die Abweichungen stehen unter der Tabelle, jede von einer von drei Arten:

- **Funktioniert nicht**: Hydor erwartet es, und es hat nicht funktioniert.
- **Nicht vorhanden**: Hydor erwartet es, und das Programm sagt, dass es es nicht kann.
- **Funktioniert über das hinaus, was Hydor anbietet**: Es funktioniert, obwohl Hydor es für dieses Programm nicht anbietet (etwa ein Fork von Gemini CLI).

Ein Programm, das nicht installiert, nicht angemeldet oder nicht eingerichtet ist, sagt das in seiner Zeile. Unter der Tabelle steht, was der Lauf verbraucht hat. **Frühere Läufe** behält die letzten zwölf, jeden als Tabelle zu öffnen.

### Jede Woche laufen lassen

Schalte **Jede Woche prüfen** ein, damit die Prüfungen am gewählten **Tag und Uhrzeit** von selbst laufen. Ist **Nur nach einem Update eines Programms** an, wird eine Woche übersprungen, in der weder Hydor noch ein Programm eine neue Version hat. Findet ein wöchentlicher Lauf eine Abweichung, die der Lauf davor nicht hatte, oder eine, die verschwunden ist, oder ein Programm, das sich aktualisiert hat, legt er dazu eine Notiz in deinen [Posteingang](/inbox), die sie auflistet; **Schließen** legt die Notiz weg. **Weglassen** überspringt Programme, die du nicht prüfen willst. Der wöchentliche Lauf nutzt deine Abos, deshalb ist er aus, bis du ihn einschaltest.

## Woher die Modelle von Custom kommen

Custom führt die Modelle deiner Claude-, ChatGPT- und Grok-Tarife aus, Modelle auf diesem Computer und Modelle in der Cloud, mit denselben Tools, Skills und MCP-Servern wie die anderen Agenten. Wähle Custom auf der Startseite, dann das Modell. Sie kommen aus drei Quellen:

- **Deine Abos**: die Modelle deiner Claude-, ChatGPT- und Grok-Tarife, über die Anmeldungen von Claude Code, Codex und Grok Build auf diesem Computer. Es gibt nichts einzurichten außer der Anmeldung: Wenn Claude Code angemeldet ist, bietet das Menü **Modell** von Custom Claude Opus, Fable, Sonnet und Haiku an (immer das jeweils neueste), wenn Codex mit ChatGPT angemeldet ist, die Modelle, die dein ChatGPT-Tarif aufführt (zum Beispiel GPT-6 Luna), und wenn Grok Build bei einem Grok-Tarif angemeldet ist, die Modelle, die Grok dafür aufführt. Verliert ein Programm sein letztes angemeldetes Konto, verschwinden seine Modelle aus dem Menü, bis du eines anmeldest, und ein Codex, das mit einem API-Key statt mit ChatGPT angemeldet ist, stellt keine zur Verfügung, ebenso Grok Build mit einem xAI-API-Key. Sie verbrauchen die Nutzung deines Tarifs, keinen API-Key und kein Geld pro Token, deshalb zeigt eine Custom-Sitzung mit ihnen für diese Schritte $0 (Grok Build macht bei jedem Schritt außerdem einen kleinen Aufruf für einen Titel, auf deinem Tarif). Die Modelle von Grok nehmen keine Bilder an: Sie werden ihnen beschrieben. Google erlaubt das für Google-AI-Pläne nicht: Nutze die Antigravity CLI in einer Sitzung. Das Menü **Aufwand** bietet für jedes die Stufen an, die sein Programm dafür aufführt; solange **Standard** gewählt ist, gilt die des Programms. Die angemeldeten Konten des Programms mit verbleibender Nutzung werden zuerst gefragt, wie bei anderen einmaligen Arbeiten: Ein Konto, das sein Nutzungslimit erreicht hat oder abgemeldet ist, gibt den Schritt an dein nächstes Konto weiter (wenn **Bei erreichtem Limit das Konto wechseln** eingeschaltet ist). Die Modelle von Claude Code und Codex sind die aller ihrer angemeldeten Konten zusammen. Eine [vertrauliche Sitzung](/guide/sessions#keep-a-session-confidential) verwendet sie nie, weil sie auf Servern von Anthropic, OpenAI oder xAI laufen. Wie sie antworten, steht unter [Custom](/guide/custom#what-custom-is-and-when-to-use-it).
- **Auf diesem Computer**: hier installierte Modelle (Ollama, vLLM) und Endpunkte in deinem Netzwerk.
- **In der Cloud**: OpenRouter, Endpunkte anderswo und die Cloud-Modelle von Ollama.

Du kannst sie überall wählen, wo Modelle von Custom wählbar sind: auf der Startseite, im Modellmenü einer Sitzung, bei den Leistungsstufen von Custom, beim Hilfsmodell und beim Modell eines Agenten oder einer App.

[Einstellungen → Agenten → Modelle](/settings?s=models) enthält alles, was die Modelle von Custom brauchen. Die Seite hat sieben Teile, von oben nach unten:

- **Hilfsmodell**: das Modell für die kleinen Aufgaben der App.
- **Leistungsstufen**: ein Modell für jede Art von Aufgabe (siehe [Leistungsstufen: ein Modell für jede Art von Aufgabe](#tiers-a-model-for-each-kind-of-job)).
- **Deine Abos**: je eine Zeile für Claude Code, Codex und Grok Build, mit den Modellen, die es Custom leiht. Eine Zeile sagt „Abgemeldet: Melde dich erneut an, um diese Modelle zu nutzen“ mit einem Link zu **Konten**, „Nicht auf diesem Computer installiert“ oder, bei einem noch nicht verknüpften Grok Build, „Noch nicht verknüpft: Melde dich an, um seine Modelle zu nutzen“ mit einer Schaltfläche **Konten**.
- **Auf diesem Computer**: was dieser Computer hat, und die hier installierten Modelle.
- **Modell von Hugging Face hinzufügen**: offene Modelle suchen, prüfen und installieren.
- **OpenRouter**: Hunderte Modelle über einen Key, in drei Gruppen: dein Key, die Modelle, die du hinzugefügt hast, und eine Suche, um weitere hinzuzufügen.
- **Modelllaufzeitumgebungen und Endpunkte**: Ollama, vLLM, andere OpenAI-kompatible Server und ein Hugging-Face-Token.

Im Menü **Modell** von Custom sind die Modelle unter **Deine Abos**, **Auf diesem Computer** und **In der Cloud** gruppiert, und jede Zeile sagt, worüber es läuft: „Claude Code“, „Codex“, „Grok Build“, „OpenRouter“, „Ollama“, „vLLM“ oder der Name eines Endpunkts. Fahre mit der Maus über ein Modell, um zu sehen, wo es läuft und wie viel es auf einmal liest, zum Beispiel „OpenRouter · 128K Kontext“ oder „vLLM, auf diesem Computer · 32K Kontext · startet bei Gebrauch“. Die Listen aktualisieren sich jede Minute von selbst.

## Das Hilfsmodell auswählen

Das Hilfsmodell erledigt kleine Aufgaben neben deinen Sitzungen, außerhalb jeder Unterhaltung:

- jede neue Sitzung anhand deiner Anfrage benennen (ihr Titel in der Seitenleiste);
- Schritte im Auto-Modus von Custom überprüfen und die Prüfungen eines Ziels beurteilen, die ein Prüfer als erfüllt bewerten muss (ein Prüfer ist ein Modell, das nichts von der Arbeit gemacht hat; in einer vertraulichen Sitzung ist es ein Modell auf diesem Computer);
- das Memory etwa einmal am Tag aufräumen, aus den Unterhaltungen seither lernen und Notizen für den Index betiteln, mit dem Agenten starten;
- eine Frage zu einer Webseite beantworten, die der Browser geöffnet hat;
- die Filter (Websites, Daten, Arten von Seiten, Sprachen) herauslesen, die die Wörter einer Websuche festlegen, bevor Naget Search sucht (siehe [Wie Agenten im Web suchen](/guide/web#how-agents-search-the-web));
- Bilder für ein Custom-Modell beschreiben, das sie nicht sehen kann;
- eine Commit-Nachricht, die Beschreibung eines Pull-Requests und seinen Leseleitfaden, einen Terminalbefehl aus deinen Worten und den Code von Zeichnungen und Diagrammen schreiben;
- eine lange Antwort eines Hydor-Subagents zusammenfassen;
- aus einer Sitzung eine App oder eine Geplante Aufgabe entwerfen;
- den freihändigen Sprachmodus.

Öffne [Einstellungen → Agents → Modelle](/settings?s=models&find=Helper%20model) und klicke in der Gruppe **Hilfsmodell** auf das Menü **Modell** (das (i) listet die kleinen Aufgaben auf):

- **Automatisch** (die Voreinstellung): Claude Haiku über Claude Code oder Codex, wenn Claude Code nicht antworten kann. Nur die Programme, bei denen du angemeldet bist, werden gefragt: Eines, bei dem du nicht angemeldet bist, wird nie gestartet. Die angemeldeten Konten mit verbleibender Nutzung werden zuerst gefragt; erreicht ein Konto sein Nutzungslimit, geht die Frage an das nächste (bei eingeschaltetem **Bei erreichtem Limit das Konto wechseln**), und ein abgemeldetes Konto wird übergangen. Kann keines der beiden Programme antworten oder bist du bei keinem angemeldet, übernimmt eines deiner Custom-Modelle die Aufgabe (das Modell, das die Leistungsstufe **Schnell** von Custom nennt, dann **Standard**, sonst das günstigste, das du hinzugefügt hast; die Modelle deiner Claude- und ChatGPT-Abos werden hier übersprungen, da sie über dieselben zwei Programme laufen, aber die Modelle eines verknüpften Grok-Abos zählen, da Grok Build ein anderes Programm ist). Eine lange Frage geht zuerst an ein Modell, das sie vollständig lesen kann. Nur wenn nichts es erledigen konnte, bittet dich eine Karte, dich erneut bei einem Programm anzumelden, das du hier genutzt hast (siehe [Wenn ein Konto abgemeldet ist](#when-an-account-is-signed-out)); wenn du keines von beiden je eingerichtet und kein Modell hinzugefügt hast, sagt der Fehler, dass du eines in [Einstellungen → Modelle](/settings?s=models) hinzufügen oder Claude Code oder Codex einrichten sollst. Wenn nichts antwortet, nennt der Fehler für jedes den Grund: „You've hit your weekly limit“, ein Modell, das dein Codex-Abo nicht anbietet …
- Jedes der Modelle von Custom, gruppiert wie im Menü **Modell** von Custom (**Deine Abos**, **Auf diesem Computer** und **In der Cloud**), mit dem Weg, über den es kommt (Claude Code, Codex, OpenRouter, Ollama, vLLM oder der Name eines Endpunkts) und „verarbeitet Bilder“ bei denen, die Bilder sehen können. Auch ein Modell deines Claude-, ChatGPT- oder Grok-Abos kann das Hilfsmodell sein: Es antwortet über Claude Code, Codex oder Grok Build auf die Nutzung deines Abos.

Über Claude Code oder Codex kann Automatisch keine Bilder ansehen; wenn du bei keinem von beiden angemeldet bist, fragt es eines deiner Custom-Modelle, das Bilder verarbeitet. Wenn du Custom mit einem Modell verwendest, das keine Bilder verarbeitet, wähle ein Hilfsmodell, das Bilder verarbeitet, sonst kann Custom deine Bilder nicht beschreiben lassen.

## Sehen, was dieser Computer ausführen kann

Der Abschnitt **Auf diesem Computer** unter [Einstellungen → Agents → Modelle](/settings?s=models&find=On%20this%20machine) beginnt mit einer Übersicht über diesen Computer:

- **Grafik**: die Grafikkarten (GPUs) und ihr Speicher; bei einem Mac mit Apple Silicon sein Chip („Apple M3 Max“, dessen Grafik sich den Speicher mit dem Computer teilt); oder „No GPU“ (Modelle laufen dann auf dem Prozessor).
- **Arbeitsspeicher und Speicherplatz**: der Arbeitsspeicher des Computers, gesamt und frei, und der freie Platz auf der Festplatte mit dem Platz, den die installierten Modelle belegen.
- **Läuft mit**: ob **Ollama** und **vLLM** installiert sind, mit ihren Versionen, oder ein Link zur Installation.
- Bei einer Grafikkarte, wie groß ein Modell sein darf: „Fits about 30B parameters at 4-bit on one GPU“ (bei einem Mac: „Fits about 40B parameters at 4-bit“). Parameter sind ein Maß für die Größe eines Modells; 4-Bit ist eine verbreitete komprimierte Form, die etwa ein Viertel des Speichers braucht.

Darunter:

- **Downloads in progress**, jeweils mit Fortschrittsbalken, wie viel schon erledigt ist und ob er für Ollama oder vLLM ist. Mit **Abbrechen** stoppst du einen. Bei einem fehlgeschlagenen oder abgebrochenen steht der Grund, dazu **Schließen**.
- **Installed models** (die ersten paar, dann **Alle anzeigen**), jeweils mit ihrer Laufzeitumgebung (Ollama oder vLLM), Größe, Details (etwa Größe und Komprimierung bei Ollama-Modellen), „Verarbeitet Bilder“, wo es zutrifft, und ob es läuft.
  - Ein vLLM-Modell hat **Starten** und **Stoppen**. Es startet von selbst, wenn eine Sitzung es zum ersten Mal verwendet (der erste Start dauert ein bis zwei Minuten), auf der Grafikkarte mit dem meisten freien Speicher (mit 8-Bit, wenn es dort sonst nicht passen würde), oder verteilt auf 2, 4 oder 8 Karten, wenn keine einzelne Karte genug Platz hat („running on GPUs 1, 2“); auf einem Mac auf seinem Apple Silicon. Es läuft weiter, auch wenn die App neu startet, bis du auf **Stoppen** klickst. Wenn es nicht starten kann, steht der Grund darunter.
  - **Entfernen** im **⋯**-Menü des Modells löscht nach deiner Bestätigung die Dateien des Modells von diesem Computer. Du kannst es später wieder installieren.

Wenn noch keine vorhanden sind: „No models here yet: add one from Hugging Face below.“

## Ein Modell von Hugging Face hinzufügen

Hugging Face ist die wichtigste Website für offene Modelle. Die Gruppe [Add a model from Hugging Face](/settings?s=models&find=Add%20a%20model%20from%20Hugging%20Face) (für diesen Computer vorgeschlagen oder die gesamte Website durchsuchen) schlägt einige vor, durchsucht die Website und sagt dir, bevor etwas heruntergeladen wird, wie jedes Modell auf diesem Computer laufen würde.

### Für diesen Computer vorgeschlagen

Vor der Suche listet die Gruppe die Modelle auf, die die App empfiehlt und die auf diesem Computer laufen, je nachdem, was er hat:

- **LFM3-VL 2B** (Liquid AI): klein und schnell, und es liest Bilder. Läuft auf fast jedem Computer.
- **Gemma 4 12B** (Google): ein leistungsfähiger Allrounder, der Bilder liest, für einen Computer mit guter Grafikkarte.
- **Flint** (Recursive): für Coding-Agenten gemacht, für einen Mac mit Apple Silicon und 32 GB oder mehr.
- **GLM-5.3 Flash** (Z.ai): eines der stärksten offenen Modelle, für einen Server mit mehreren großen Grafikkarten.

Jedes zeigt, ob es hier gut oder langsam läuft, wie es laufen würde („vLLM at 8-bit, on GPU 0“, „vLLM, split across 2 GPUs“, „vLLM, on Apple silicon“), seine Downloadgröße und **Installieren**. **Hier am besten geeignet** kennzeichnet das stärkste, das gut läuft. Sie laufen standardmäßig mit vLLM; ein Computer weder mit NVIDIA-Grafikkarte noch mit Apple Silicon bekommt stattdessen die Ollama-Version des kleinen Modells. Eine Warnung folgt, wenn das, womit sie laufen, noch nicht eingerichtet ist („vLLM is not set up“, „Ollama is not running“): siehe [Ollama, vLLM oder einen anderen Endpunkt verbinden](#connect-ollama-vllm-or-another-endpoint). Die Zeile **2 more for bigger computers** (oder wie viele es eben sind) zeigt die übrigen, mit dem, was jedes braucht. Die Willkommenstour schlägt dieselben vor.

### Suchen und filtern

1. Tippe in **Hugging Face durchsuchen oder org/name einfügen** einen Namen wie `qwen3`, den vollständigen Namen eines Modells (`org/name`) oder seine huggingface.co-Adresse. Bevor du tippst, schlägt das Feld einige Namen vor oder **Am häufigsten heruntergeladene ansehen**.
2. Grenze die Liste mit den Filtern ein (du kannst sie kombinieren):
   - **Läuft hier gut**: nur Modelle, die auf diesem Computer gut laufen würden.
   - **GGUF · Ollama**: Modelle im GGUF-Format, die Ollama ausführt.
   - **vLLM**: Modelle im safetensors-Format, die vLLM auf einer Grafikkarte ausführt.
   - **Verarbeitet Bilder**: Modelle, die auch Bilder lesen.
3. Ändere die Reihenfolge mit dem Menü rechts: **Am häufigsten heruntergeladen**, **Im Trend**, **Am häufigsten positiv bewertet** oder **Neueste**.

Du bekommst bis zu 40 Modelle, zunächst die ersten acht und **Alle anzeigen** für den Rest. Ein Modell, das du mit vollem Namen angegeben hast, steht zuerst, auch wenn die Suche es nicht auflistet, und mit der Eingabetaste wird es sofort überprüft.

Jede Zeile zeigt den Hersteller und den Namen, die Form (**GGUF** oder **vLLM**), **Bilder**, wenn es Bilder verarbeitet, **Zugriffsbeschränkt**, wenn sein Hersteller zuerst die Annahme von Bedingungen verlangt, seine Größe in Parametern, Downloads in den letzten 30 Tagen, Likes und wann es zuletzt geändert wurde.

### Die erste Einschätzung

Unter jedem Modell gibt ein farbiges Label eine erste Einschätzung allein anhand seiner Größe:

- **Runs well with vLLM** oder **Runs well with Ollama**, mit grober Geschwindigkeit („about 40 tokens/s“; ein Token ist ein Wortstück): Es passt in den Speicher deiner Grafikkarte.
- **Auf dem Prozessor, langsam** oder **Auf dem Prozessor sehr langsam**: Es passt nur in den Arbeitsspeicher des Computers und läuft daher auf dem Prozessor. Das kann nur Ollama.
- **Zu groß für diesen Computer**: Es passt nicht, oder der Download passt nicht auf die Festplatte.
- **At 4-bit with Ollama: runs well…**: Das Modell ist, wie es gespeichert ist, zu groß, aber seine komprimierte 4-Bit-Version würde mit Ollama gut laufen.

Fahre mit der Maus über das Label, um die Zahlen dahinter zu sehen.

### Vor dem Download überprüfen

Klicke bei einem Modell auf **Überprüfen**, um genau zu sehen, wie es hier laufen würde. Das Panel zeigt seine Größe, wie viel es auf einmal liest (sein Kontext), ob es Bilder verarbeitet, und dann:

- Bei einem GGUF-Modell: „Runs with Ollama“ und jede verfügbare Größe (kleinere Dateien tauschen etwas Qualität gegen Geschwindigkeit und Speicher), die kleinste zuerst. Jede Zeile nennt ihre Einschätzung, den benötigten Speicher, etwa wie schnell es laufen würde, und die Downloadgröße, mit einer Schaltfläche **Installieren**. Installieren ist ausgegraut, solange Ollama hier nicht läuft, oder bei einer Größe, die zu groß ist.
- Bei einem vLLM-Modell: „Runs with vLLM, which starts it on a GPU when a session uses it“, dieselben Angaben, Hinweise darauf, welche Grafikkarte es verwenden würde, und eine Schaltfläche **Herunterladen**. Wenn vLLM nicht installiert ist oder dein vLLM diese Art von Modell noch nicht ausführen kann, steht das dort, und wenn es eine GGUF-Version gibt, wird stattdessen **überprüfen** dafür angeboten.
- Bei allem anderen: „No weights this app can run (safetensors for vLLM, GGUF for Ollama).“

Die Zahlen gehen von einer Unterhaltung von bis zu etwa 32.000 Tokens aus, der Länge, die ein Modell auf diesem Computer bekommt. **Schließen** klappt das Panel zu.

### Installieren und was dann passiert

Klicke auf **Installieren** (Ollama) oder **Herunterladen** (vLLM). Der Download erscheint mit seinem Fortschritt unter **Auf diesem Computer**. Wenn er fertig ist, erscheint das Modell im Menü **Modell** von Custom. Ein abgebrochener vLLM-Download macht beim erneuten Versuch dort weiter, wo er aufgehört hat. Ein vLLM-Modell, das für keine einzelne Grafikkarte groß genug ist, wird beim Start mit 8-Bit (FP8) gespeichert, was den Speicher für seine Gewichte bei geringem Verlust halbiert (Karten ab NVIDIAs RTX-30-Serie und A100); passt es dann immer noch nicht, wird es auf mehrere Karten verteilt, sofern sie zusammen genug Platz haben.

### Zugriffsbeschränkte und private Modelle

Manche Hersteller verlangen zuerst die Annahme ihrer Bedingungen; ihre Modelle zeigen **Zugriffsbeschränkt**. Akzeptiere die Bedingungen auf der Seite des Modells auf huggingface.co und füge dann ein Hugging-Face-Token hinzu (siehe [Hugging-Face-Token](#hugging-face-token)). Auch private Modelle brauchen das Token.

## Modelle über OpenRouter verwenden

OpenRouter (openrouter.ai) gibt dir Hunderte Modelle vieler Hersteller über einen Key, bezahlt pro Nutzung.

### Deinen Key hinzufügen

1. Hol dir einen Key auf openrouter.ai (die Links im Abschnitt führen dorthin).
2. Klicke in [Einstellungen → Agents → Modelle](/settings?s=models&find=OpenRouter) in der Zeile **Dein OpenRouter-Key** auf **Key hinzufügen**, füge ihn im Dialog in **Dein OpenRouter-Key: sk-or-…** ein und klicke auf **Speichern**.

Die Zeile zeigt dann **Verbunden mit OpenRouter** mit Anfang und Ende deines Keys. **Key entfernen** im **⋯**-Menü der Zeile vergisst den Key. Der Key bleibt auf dem Server und wird nie wieder angezeigt.

Du kannst ihn auch hinzufügen, wenn er zum ersten Mal gebraucht wird: Ein Agent, der ohne Key ein Bild, eine Zeichnung, ein Video oder einen Ton erzeugen will, fragt auf einer Karte in der Unterhaltung danach ([Wenn ein Agent den OpenRouter-Key braucht](/guide/documents-voice#when-an-agent-needs-the-openrouter-key)), und die KI-Tools der Editoren fragen in ihrem Dialog. In beiden Fällen wird er hier gespeichert.

### Vorgeschlagene Modelle

Vor der Suche listet **Vorgeschlagen** in der Gruppe **OpenRouter-Modelle hinzufügen** vier Modelle für Custom auf, jeweils mit Begründung: **GPT-6 Luna** (Fast and cheap), **Grok 4.7** (Good, with fewer refusals), **GPT-6.1 Sol** (Better) und **Claude Opus 5.5** (Best overall). **Hinzufügen** legt eines in die Auswahlmenüs. Für Bilder, Musik, Stimmen und Videos sind die Auswahl der App Seedream 5.0 Pro (und Flash, schneller und günstiger), Lyria 3 Pro, Seed Audio 1.0 und Seedance 2.5: siehe [Einstellungen → Funktionen → Bilder, Video und Audio](/settings?s=images).

### Den Katalog durchsuchen

Tippe in derselben Gruppe in **OpenRouter durchsuchen: deepseek, qwen, claude…**, oder klicke auf einen der vorgeschlagenen Namen oder auf **Neueste ansehen**. Filter:

- **Tool-Aufrufe**: Modelle, die Tools nativ aufrufen, so wie Custom sie am besten nutzt (Beste Übereinstimmung stellt diese zuerst).
- **Verarbeitet Bilder**
- **Schlussfolgern**: Modelle, die nachdenken, bevor sie antworten.
- **Kostenlos**

Das Menü rechts sortiert die Ergebnisse: **Beste Übereinstimmung** (während du nach Namen suchst), **Neueste**, **Günstigstes** oder **Größter Kontext**. Du bekommst bis zu 50 Modelle, zunächst die ersten acht und **Alle anzeigen** für den Rest.

Jedes Modell zeigt seinen Hersteller, Namen und Labels: **Neueste** (immer die neueste Version des Herstellers), **Neu** (in den letzten drei Wochen gelistet), **Kostenlos**, **Schlussfolgern**, **Bilder** und **Keine nativen Tools** (Custom beschreibt dann seine Tools in den Anweisungen und liest seine Aufrufe aus seinem Text). Darunter: wie viel es auf einmal liest („128K context“), seine längste Antwort („16K out“), sein Preis pro Million Tokens ein und aus, der Monat, in dem es gelistet wurde, eine kurze Beschreibung und sein OpenRouter-Name.

### Modelle zu den Auswahlmenüs hinzufügen

Klicke bei einem Modell auf **Hinzufügen**. Seine Zeile zeigt dann **Hinzugefügt**, und das Modell erscheint in der Gruppe **Deine OpenRouter-Modelle** („In the model pickers“) über der Suche und im Menü **Modell** von Custom. Klicke auf das × bei einem von ihnen, um es aus den Menüs zu nehmen. Solange du nicht mindestens eines hinzugefügt hast, bietet OpenRouter keine Modelle an („Add at least one model to use OpenRouter.“).

### Aufwand bei OpenRouter-Modellen

Ein Modell, das nachdenkt, bietet im Menü **Aufwand** die Stufen an, die OpenRouter für dieses Modell aufführt, aus **Keine** (kein Nachdenken), **Minimal**, **Niedrig**, **Mittel**, **Hoch**, **Xhigh** und **Max**. Custom fordert einen mittleren Aufwand an, solange **Standard** gewählt ist, und sonst den Aufwand, den du wählst. Ein Modell, bei dessen Stufen die mittlere fehlt, behält seine eigene Voreinstellung, und ein Modell, das keine Stufen aufführt, hat keine Einstellung **Aufwand** und wird mit mittlerem Aufwand angefragt.

## Ollama, vLLM oder einen anderen Endpunkt verbinden

Die Gruppe **Modelllaufzeitumgebungen und Endpunkte** verbindet die Programme, auf denen Modelle laufen. Du öffnest sie unter [Einstellungen → Agents → Modelle](/settings?s=models&find=Runtimes%20and%20endpoints).

### Ollama

Ollama ist ein kostenloses Programm, das Modelle auf deinem Computer ausführt, auf der Grafikkarte oder dem Prozessor. In seiner Zeile steht „läuft“ mit der Version oder „läuft nicht unter dieser Adresse“ mit einem Link **Ollama installieren**. Die Adresse lautet `http://127.0.0.1:11434`, solange du sie nicht änderst: Gib im Feld eine andere ein, dann erscheint daneben **Speichern**. Jedes Modell in diesem Ollama erscheint in der Modellliste von Custom, auch solche, die du außerhalb der App geladen hast.

### vLLM

vLLM ist ein schneller Server für Modelle auf NVIDIA-Grafikkarten und der Weg, auf dem Modelle von Hugging Face hier standardmäßig laufen. Ein Modell, das für eine Karte zu groß ist, läuft darauf mit 8 Bit oder verteilt auf 2, 4 oder 8 Karten. Auf einem Mac läuft vLLM auf Apple Silicon mit seinem Metal-Plugin (vllm-metal). Die App findet es selbstständig im PATH oder in einer conda- oder venv-Umgebung und zeigt seine Version und seinen Speicherort an. Wenn dort „nicht gefunden (pip install vllm), oder gib den Befehl an“ steht, installiere es oder gib den vollständigen Pfad zu seinem Befehl `vllm` im Feld ein und klicke auf **Speichern** (die Schaltfläche erscheint, sobald du etwas eingibst). Lass das Feld leer, damit die App selbst sucht.

### Andere OpenAI-kompatible Endpunkte

Viele Programme und Dienste antworten genauso wie die API von OpenAI: LM Studio, der Server von llama.cpp, andere Anbieter. So fügst du einen hinzu:

1. Klicke neben dem Titel der Gruppe auf **Endpunkt hinzufügen**.
2. Gib im Dialog einen **Name**n, die Adresse (zum Beispiel `http://localhost:1234/v1`) und einen **Key (optional)** ein.
3. Klicke auf **Hinzufügen**.

Der Endpunkt erscheint als Zeile mit seiner Adresse und der Anzahl der Modelle, die er anbietet. Seine Modelle erscheinen in der Liste von Custom als „Modell (Name)“. Mit dem × entfernst du ihn. Wenn du einen weiteren Endpunkt mit demselben Namen hinzufügst, ersetzt er den ersten.

Klicke unter der Zeile auf **Funktionen der Modelle festlegen**, um seine Modelle zu sehen, jedes mit zwei Auswahlmöglichkeiten: **Verarbeitet Bilder** und **Denkaufwand**. Jede steht auf **Automatisch**, **Ja** oder **Nein**. Ein Modell, das nachdenkt, hat eine dritte, **Aufwandsstufen**. Ein Modell, das Bilder verarbeitet, bekommt Screenshots und Bilder als Bilder, während ein Modell, das das nicht kann, eine Beschreibung davon erhält (siehe [Bilder für Modelle, die nicht sehen](/guide/custom#images-for-models-that-dont-see)). Ein Modell, das nachdenkt, bietet seine Stufen im Menü **Aufwand** an (Low, Medium und High, sofern du keine anderen festlegst), und Custom sendet die gewählte als `reasoning_effort`, die Einstellung, die OpenAI-kompatible Server annehmen (solange **Standard** gewählt ist, wird nichts gesendet). **Automatisch** folgt dem, was der Endpunkt über das Modell sagt, und das Menü zeigt, was das ist: Server, die ihre Modelle beschreiben (im Stil von OpenRouter, Mistral und andere), geben es mit ihrer Modellliste an, und bei einem LiteLLM-Gateway fragt Hydor mit demselben Key auch dessen Modellinformationen ab. Ein Endpunkt, der nichts dazu sagt, zählt als Nein: Stelle bei den Modellen, von denen du weißt, dass sie Bilder verarbeiten oder nachdenken, **Ja** ein. Was du einstellst, bleibt erhalten, wenn du den Endpunkt erneut hinzufügst.

Um die Stufen eines Modells zu ändern, klicke daneben auf **Aufwandsstufen**. Hake unter `none`, `minimal`, `low`, `medium`, `high`, `xhigh` und `max` die an, die es annimmt, oder gib unter **Weitere Stufe** eine andere ein, die der Endpunkt annimmt, und klicke auf **Hinzufügen** (ein Wort; mindestens eine Stufe bleibt angehakt). **low, medium und high verwenden** stellt die üblichen drei wieder her. Welche Stufen ein Modell annimmt, entscheidet sein Server: Lehnt er eine ab, sendet Custom die Anfrage noch einmal ohne sie, und das Modell läuft mit seinem eigenen Standard.

Eine [vertrauliche Sitzung](/guide/sessions#keep-a-session-confidential) darf einen Endpunkt verwenden, dessen Adresse dieser Computer oder dein privates Netzwerk ist: `localhost`, `127.0.0.1`, `::1`, `10.…`, `192.168.…`, `172.16.…` bis `172.31.…` oder ein Name, der auf `.local` endet. Jede andere Adresse gilt als online, selbst wenn sie zu deinem eigenen Server führt: Verwende stattdessen dessen private Adresse. Dasselbe gilt für die Adresse von Ollama, und die Cloud-Modelle von Ollama (ihre Namen enden auf „cloud“) gelten immer als online.

### Hugging-Face-Token

Mit einem [Hugging-Face-Token](/settings?s=models&find=Hugging%20Face%20token) kann die App geschützte oder private Modelle herunterladen (in der Zeile steht „Nur für geschützte oder private Modelle“). Erstelle einen in den Einstellungen deines Hugging-Face-Kontos, klicke auf **Token hinzufügen**, füge ihn in den Dialog ein (er beginnt mit `hf_`) und klicke auf **Speichern**. Die Zeile zeigt dann seinen Anfang und sein Ende, mit **Token entfernen** in ihrem Menü **⋯**.

## Einen Agent fragen

- „Welche Agent-Programme sind hier installiert? Installiere Gemini CLI.“
- „Sind Claude Code und Codex auf dem neuesten Stand? Aktualisiere sie jetzt.“
- „Füge OpenCode zu meinen Agents hinzu.“
- „Wo verknüpfe ich mein Grok-Abo mit Hydor?“
- „Zeig mir, wie ich meinen Google-AI-Pro-Tarif über Antigravity CLI verknüpfe.“
- „Ist Antigravity CLI hier installiert, und bin ich dort angemeldet?“
- „Warum kann eine geplante Aufgabe Antigravity CLI nicht verwenden?“
- „Lass Antigravity CLI diese Änderung prüfen.“
- „Welche Modelle bedeuten Schnell, Standard, Am besten und Max für Antigravity CLI und Grok Build?“
- „Füge ein zweites Grok-Konto für die Arbeit hinzu und starte meine nächste Sitzung damit.“
- „Welches meiner Claude-Konten hat noch die meiste Nutzung übrig?“
- „Lass Hydor das Konto für meine neuen Claude-Code-Sitzungen wieder selbst wählen.“
- „Starte meine nächste Grok-Sitzung mit dem Aufwand xhigh.“
- „Biete für das gpt-Modell meines Gateway-Endpunkts die Aufwandsstufen low, high und xhigh an.“
- „Wie viel von meinem Grok-Tarif ist diese Woche noch übrig?“
- „Nutze alle meine Grok-Konten: Wenn eines sein Limit erreicht, mach mit einem anderen weiter.“
- „Füge Gemini CLI und Goose zu meinen Agents hinzu und sag mir, was ich noch installieren muss.“
- „Finde ein Modell auf Hugging Face, das auf diesem Computer gut läuft und Bilder verarbeitet, prüfe es und installiere die beste Größe.“
- „Füge das neueste DeepSeek-Modell von OpenRouter zu meinen Modellen hinzu.“ (sobald dein OpenRouter-Key eingerichtet ist)
- „Mach das Hilfsmodell zu einem, das Bilder verarbeitet.“
- „Nutze das Sonnet aus meinem Claude-Tarif in einer Custom-Sitzung und zeig mir, was es kostet.“
- „Welche meiner Abos stellen ihre Modelle für Custom bereit? Mach das neueste Modell meines Grok-Abos zum Hilfsmodell.“
- „Stoppe das laufende vLLM-Modell, um die Grafikkarte freizugeben.“
- „Nutze alle meine Claude-Konten: Wenn eines sein Limit erreicht, mach mit einem anderen weiter.“
- „Wenn alle meine Claude-Konten aufgebraucht sind, mach mit meinem API-Guthaben weiter.“
- „Welches Modell verwendet jede Leistungsstufe für Claude Code und Codex? Lass Max für Claude Code Opus bedeuten.“
- „Welche Modelle verwenden die Leistungsstufen von Custom, und warum ist Am besten leer?“
- „Warum bittet mich Hydor, mich erneut bei Claude Code anzumelden?“
- „Mein Claude-Code-Konto ist abgemeldet: Welche meiner Sitzungen warten darauf, und können sie mit einem anderen Konto weitermachen?“
- „Claude Code hat mit einem Abrechnungsfehler abgebrochen. Kann diese Sitzung über ein anderes meiner Claude-Abos weiterlaufen?“
- „Stelle meine Antigravity-CLI-Sitzung auf Bypass.“
- „Prüfe, ob jeder installierte Agent noch so arbeitet, wie Hydor es erwartet, und sag mir vorher, was es kostet.“
- „Welches meiner Agent-Programme weicht laut der letzten Prüfung von dem ab, was Hydor erwartet?“
- „Führe die Agentenprüfung jeden Montag um 3 Uhr morgens aus, aber nur, wenn etwas aktualisiert wurde.“
- „Lass Goose bei der Agentenprüfung weg.“
