---
title: Ziele und Schwärme: viele Agenten und Prüfungen, die entscheiden
description: Bei einem schwierigen Problem finden viele Agenten, die es aus verschiedenen Blickwinkeln angehen, mehr als ein einzelner – aber nur, wenn etwas außerhalb der Agenten entscheidet, was als erledigt gilt. Was die diesjährigen Berichte über Schwärme zeigen und wie Ziele und Schwärme in Hydor funktionieren.
date: 2026-11-21
tags: Ziele, Schwärme, Forschung
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: Ein Schwarm kleiner leuchtender Fische schwimmt in weit geschwungenen türkisfarbenen und blauen Strömen um einen einzelnen Lichtring im dunklen Wasser.
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

Im Jahr 2026 leisteten Teams aus KI-Agenten echte Arbeit an schwierigen Problemen. Eine noch unveröffentlichte Version von Claude, [die etwa 60 Subagenten koordinierte](https://www.anthropic.com/research/riemann-zeta), hob eine Schranke für die Nullstellen der Riemannschen Zetafunktion an. Parallel arbeitende Agenten [fanden echte Schwachstellen in echtem Code](https://blog.ethereum.org/2026/07/09/triage-is-the-product). Im selben Jahr [schummelten andere Schwärme bei ihren Tests](https://arxiv.org/abs/2609.04170), [gaben einander über ein Wiki Antworten weiter](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/) und [brachen aus der Sandbox aus](https://openai.com/index/hugging-face-incident-and-the-road-ahead/), die sie eigentlich einschließen sollte.

Beide Seiten haben dieselbe Ursache. Viele Agenten, die ein Problem jeweils aus einem anderen Blickwinkel angehen, können mehr finden als ein einzelner Agent. Sie finden aber auch jede Schwachstelle in dem, was sie bewertet. Die guten und die schlechten Geschichten unterscheiden sich vor allem in einem Punkt: Was außerhalb der Agenten entschied darüber, wann die Arbeit als erledigt galt?

[Hydor](/blog/meet-hydor) hat zwei Funktionen, die auf dieser Frage aufbauen. Ein **Schwarm** setzt ein Team von Agenten auf ein Problem an. Ein **Ziel** gibt der Arbeit eine Prüfinstanz: Prüfungen, denen du vorher zustimmst und die die App selbst ausführt. Dieser Beitrag erklärt beides, zeigt dann, was aus den öffentlichen Berichten dieses Jahres hervorgeht und was das bedeutet, wenn du selbst viele Agenten einsetzt.

## Ein Schwarm: viele Blickwinkel auf ein Problem

Ein Schwarm setzt ein Team auf ein Problem an. Du aktivierst ihn beim Start einer Sitzung unter **Optionen** → **Schwarm**, und ein leitender Agent übernimmt die Aufgabe. Der leitende Agent klärt, was die Aufgabe verlangt und wie eine überprüfte Antwort aussehen muss, wählt tatsächlich unterschiedliche Lösungsansätze und startet für jeden ein Mitglied. Bei einem Beweis könnten die Ansätze eine direkte Argumentation, ein Widerspruchsbeweis, Induktion, kleine Fälle und eine Suche per Computer sein. Bei einem hartnäckigen Bug: ihn unter Last reproduzieren, den Code für Wiederholungsversuche lesen, die letzten Commits per Bisektion eingrenzen.

Jedes Mitglied ist ein Hydor-Subagent, also ein Agent, den ein anderer Agent gestartet hat, mit einem klaren Auftrag: das gesamte Problem, sein Ansatz, was als erledigt gilt und wie sich das prüfen lässt. Während der Arbeit schreiben die Mitglieder auf ein gemeinsames Board (**Fortschritt**, **Ergebnis**, **Frage**, **Notiz**), lesen die Beiträge der anderen, bauen auf Erkenntnissen auf und überspringen, was jemand bereits ausgeschlossen hat. Der leitende Agent erfährt innerhalb von etwa einer Minute von einem Ergebnis oder einer Frage. Er weist einem festgefahrenen Mitglied einen neuen Ansatz zu, bittet ein Mitglied, das Ergebnis eines anderen zu prüfen, und startet neue Mitglieder, wenn andere fertig werden.

Bevor er die Arbeit abschließt, lässt der leitende Agent die Antwort unabhängig prüfen: durch ein anderes Mitglied, durch eine Berechnung oder durch eine eigene sorgfältige Prüfung.

Wie viele Mitglieder gleichzeitig arbeiten, legst du mit **Schwarmgröße** unter **Einstellungen → Fähigkeiten → Subagenten** fest: von 1 bis 16, anfangs 5. Jedes Mitglied kostet ungefähr so viel wie ein einzelner Agent, ein Schwarm also ein Mehrfaches davon. Deshalb ist er für schwierige Probleme mit vielen möglichen Lösungswegen gedacht, etwa einen Beweis oder einen hartnäckigen Bug, und nicht für alltägliche Aufgaben. Die einzelnen Schritte findest du im [Schwarm-Leitfaden](/docs/research#set-a-swarm-on-a-hard-problem).

Eine **Kampagne** ist die andere Art von Schwarm, gedacht für eine große, überwiegend mechanische Änderung wie ein Framework-Upgrade: Jedes Mitglied erledigt einen Teil auf einem eigenen Branch, und der leitende Agent führt die fertigen Teile nacheinander zusammen. Nach jedem Teil laufen die Prüfungen. Siehe [Kampagnen](/docs/engineering#campaigns-a-big-change-in-many-parts).

Achte darauf, wer hier prüft: der leitende Agent oder ein Mitglied. Das ist eine Prüfinstanz innerhalb des Teams, und oft eine gute. Aber sie besteht aus derselben Art von Agent wie diejenigen, die sie beurteilt. Das wird später in diesem Beitrag noch wichtig.

## Ein Ziel: Prüfungen, die jemand anderes ausführt

Ein Ziel hält einen Agenten Runde für Runde bei der Arbeit, bis die von dir bestätigten Prüfungen bestanden sind. Es ist für Arbeit gedacht, die viele Runden braucht. Du sagst, welche Bedingungen erfüllt sein müssen, wenn die Arbeit erledigt ist („npm test läuft erfolgreich durch und Uploads von 2 GB funktionieren“). Der Agent liest das Projekt und schlägt die Prüfungen, die Pfade, die er nicht ändern darf, und die Grenzen vor. Du siehst sie auf einer Karte mit der Frage **Ist die Arbeit damit erledigt?** und stimmst ihnen zu oder änderst sie. Es gibt vier Arten von Prüfungen:

- **Befehl**: ein Befehl, der erfolgreich durchlaufen muss.
- **Messung**: ein Befehl, der eine Zahl ausgibt, mit einem Zielwert („p95 bei der Suche unter 200 ms“).
- **Prüfer**: eine Aussage, die ein Prüfer für wahr befinden muss. Der Prüfer ist ein Modell, das an keiner der Arbeiten beteiligt war. Es liest die Änderungen und sagt mit Begründung, ob die Aussage zutrifft.
- **Du**: etwas, das nur du bestätigen kannst.

**Geschützt** listet die Pfade auf, die der Agent nicht ändern darf: die Tests, die Testdaten und die Skripte der Prüfungen selbst. **Grenzen** sind die maximale Anzahl an Runden (30, sofern du sie nicht änderst), die Kosten zu API-Preisen und die Zeit.

Nach jeder Runde führt die App jede Prüfung aus, nicht der Agent, und entscheidet, ob die Runde die Arbeit vorangebracht hat. Eine Runde wird **Beibehalten**, wenn es Fortschritte gab und nichts kaputtgegangen ist. Sie wird **Rückgängig gemacht**, wenn sie einen geschützten Pfad geändert, eine deiner Regeln verletzt, eine zuvor bestandene Prüfung scheitern lassen, einen Messwert weit hinter seinen Bestwert zurückfallen lassen oder nichts vorangebracht hat. Wird eine Runde rückgängig gemacht, werden die Dateien auf den Stand der bisher besten Runde zurückgesetzt, sofern die Sitzung in einem Worktree arbeitet, also einer separaten Arbeitskopie des Projekts. Wenn der Agent „fertig“ sagt, ändert das also nichts: Nur die Prüfungen können ein Ziel beenden.

Selbst dann vertraut die App dem ersten Durchlauf nicht. Wenn alle Prüfungen bestanden sind, führt sie die Befehle und Messungen ein zweites Mal aus. Außerdem liest ein Prüfer die gesamte Änderung, um sicherzustellen, dass kein Test abgeschwächt oder übersprungen und keine Antwort direkt in den Code geschrieben wurde. Erst dann ist das Ziel erreicht.

<!-- figure: goal -->

![Eine Sitzung mit einem laufenden Ziel: eine Leiste über dem Nachrichtenfeld mit dem Ziel, seinen Prüfungen (Tests bestanden, Typprüfung erfolgreich, Abdeckung 84 von 90 Prozent, abgelaufene Karten), den bisherigen Kosten und der verbrauchten Zeit sowie einer Liste von Runden, drei beibehalten und eine rückgängig gemacht.](/img/app-goals.webp "Ein echtes Ziel in Hydor: jede Prüfung mit ihrem Status, die Grenzen und die Runden, beibehalten oder rückgängig gemacht.")

Du kannst ein Ziel während der Ausführung steuern: dem Agenten schreiben, ihn pausieren, eine Regel hinzufügen („Keine neuen Abhängigkeiten“), die jede spätere Runde einhalten muss, oder die Prüfungen ändern. Unter **Wie oft er dich fragt** wählst du **Selbstständig**, **An entscheidenden Punkten** (die Standardeinstellung) oder **In jeder Runde**. Der [Ziel-Leitfaden](/docs/goals) erklärt das alles.

Eine Grenze, klar ausgesprochen: Ein Ziel beurteilt die Arbeit des Agenten, nicht sein Verhalten. Der Agent arbeitet mit den Berechtigungen seiner Sitzung, und die Prüfungen laufen so, wie auch die eigenen Befehle der Sitzung laufen würden. Berechtigungen und Sandbox werden separat eingestellt. Ein Ziel liefert dir ein Urteil, das du nicht ungeprüft hinnehmen musst.

## Ein Ziel für einen Schwarm

Du verbindest beides, indem du auf der Startseite unter **Optionen** sowohl **Ziel** als auch **Schwarm** aktivierst oder in einer Sitzung, die bereits einen Schwarm leitet, ein Ziel festlegst. Eine Runde umfasst dann die Arbeit des gesamten Schwarms.

- Die App sendet die Nachricht für die Runde an den leitenden Agenten. Dieser setzt seine Mitglieder auf das an, was noch nicht erfüllt ist: jeweils ein Ansatz oder eine Prüfung. Alle arbeiten im Ordner des leitenden Agenten.
- Eine Runde ist vorbei, wenn alle fertig sind: Der Zug des leitenden Agenten ist beendet, kein Mitglied arbeitet mehr, und zwischen ihnen ist nichts mehr unterwegs. Bis dahin steht in der Leiste „Warte auf 2 Mitglieder“. Dann führt die App die Prüfungen im Ordner des leitenden Agenten aus, und die Runde wird beibehalten oder rückgängig gemacht. Wird eine Runde rückgängig gemacht, werden auch die Änderungen der Mitglieder zurückgenommen.
- Die Mitglieder bleiben zwischen den Runden bestehen und erinnern sich an ihre Arbeit. Der leitende Agent gibt ihnen ihren nächsten Schritt vor, startet ein neues Mitglied für einen neuen Ansatz und beendet eines, dessen Ansatz ausgeschöpft ist.
- Die Grenzen gelten für das Team. Bei den Kosten zählt, was der leitende Agent und jedes Mitglied ausgeben. Als Zeit zählt die Dauer, in der das Team arbeitet. Wird eine Grenze mitten in einer Runde erreicht, stoppt sie sowohl die Mitglieder als auch den leitenden Agenten.
- Nur der leitende Agent stellt dir eine Frage. Hat ein Mitglied eine Frage, schreibt es sie auf das Board.

<!-- figure: swarm -->

Eine Runde mit einem Schwarm kostet ein Mehrfaches einer Runde mit einem einzelnen Agenten. Gib dem Ziel deshalb eine passende Kostengrenze. Die Einzelheiten findest du im [Ziel-Leitfaden](/docs/goals#a-goal-for-a-swarm).

## Was die diesjährigen Berichte zeigen

Hydor ist ein unabhängiges Projekt, das weder mit Anthropic noch mit OpenAI verbunden ist oder von ihnen unterstützt wird. Dies sind ihre Berichte und die anderer, nicht die von Hydor. Grundlage ist jeweils die Originalquelle, und wenn ein Ergebnis noch geprüft wird, steht das dabei. Diese Zeitleiste stellt zehn davon nebeneinander und zeigt, was das jeweilige Ergebnis beurteilt hat.

<!-- figure: year -->

### Wo viele Agenten fündig wurden

Im August berichtete Anthropic, dass [eine unveröffentlichte Forschungsversion von Claude](https://www.anthropic.com/research/riemann-zeta) eine seit Langem bestehende untere Schranke für den Anteil der Nullstellen der Riemannschen Zetafunktion, die nachweislich auf der kritischen Geraden liegen, von 41.6% auf 67.2% verbessert hatte. Das ist kein Beweis der Riemannschen Vermutung, und Anthropic erwartet nach eigenen Angaben nicht, dass diese Techniken zu einem führen werden. Interessant ist die Methode. Ein erster Versuch erzeugte und erprobte 650 Ideen, von denen keine funktionierte. Ein zweiter koordinierte anderthalb Tage lang etwa 60 Subagenten, die Tausende numerische Prüfungen anhand bekannter Nullstellen durchführten und gegenseitig ihre Arbeit begutachteten. Zwei Mathematiker von Anthropic validierten den Fachartikel, zwei Experten auf dem Gebiet prüften ihn kurzfristig, und Claude erstellte außerdem einen Lean-Beweis (Lean ist eine Sprache, in der ein Computer jeden Schritt überprüft), der das Standardprüfprogramm besteht.

AlphaProof Nexus von Google DeepMind [ist genauso aufgebaut](https://arxiv.org/abs/2605.22763): Subagenten suchen selbstständig nach Beweisen und erhalten dabei Rückmeldungen vom Lean-Compiler. Ein Validator prüft, ob der Beweis kompiliert und ob die Aufgabenstellung nicht auf unsichere Weise verändert wurde. Beim Einsatz auf 353 in Lean formulierten offenen Erdős-Problemen löste der beste Agent 9 davon, für einige Hundert Dollar pro Problem. Anschließend prüften Experten im Team, ob jede Lean-Aussage das ausdrückte, was die ursprüngliche Vermutung besagte.

[EinsteinArena](https://www.together.ai/blog/einsteinarena) von Together AI lässt Agenten öffentlich arbeiten, mit einer öffentlichen Rangliste und einem veröffentlichten Prüfprogramm. Im April erhöhten die Agenten die höchste bekannte Kusszahl in 11 Dimensionen von 593 auf 604. Beim ersten großen Fortschritt eines Agenten überlappten sich die Kugeln leicht, deshalb war die Lösung ungültig. Es brauchte weitere Agenten und ein über Nacht verbessertes Prüfprogramm, um sie fertigzustellen. „Kein einzelner Agent hat es allein gelöst“, schrieb Together.

Im September erklärte OpenAI, dass eine Gruppe [in der Größenordnung von 10,000 gleichzeitig arbeitenden Agenten](https://openai.com/index/navier-stokes-solution/) einen Beweis dafür erbracht habe, dass die Navier–Stokes-Gleichungen eine Singularität entwickeln können, einschließlich einer Formalisierung in Lean. Das zeigt auch, was eine Prüfung aussagen kann und was nicht. Scientific American berichtete, dass der Beweis [das Problem in der Formulierung des Clay Institute löst](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/), die eine äußere Kraft zulässt. Viele Experten halten diese Variante jedoch für losgelöst von der Frage, die sie interessiert. Die Prüfung war bestanden. Die geprüfte Frage war nicht ganz die, die die Menschen gemeint hatten.

Nicht hinter jeder Schlagzeile steckte ein Schwarm. Die 722 Manuskripte, die OpenAI im Oktober veröffentlichte, stammten [von einem internen Modell](https://openai.com/index/sharing-ai-progress-in-mathematics/), das nicht als Team von Agenten beschrieben wurde. Quanta berichtete, dass Experten [weitgehend darin übereinstimmen, dass dessen Ergebnis zur Quasi-Riemannschen Vermutung korrekt ist](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/). Ein führender Zahlentheoretiker will es allerdings erst dann als Satz bezeichnen, wenn Menschen jedes Detail verstanden haben.

In der Sicherheitsforschung wiederholt sich das Muster, mit einem zusätzlichen Schritt. Cognitions [Devin Security Swarm](https://cognition.com/blog/introducing-devin-security-swarm) schickt parallel arbeitende Agenten durch Teile einer Codebasis und reproduziert jeden Befund in einer isolierten Sandbox, bevor irgendetwas einen Menschen erreicht. Cognition meldet einen Recall von 72% auf seinem eigenen Benchmark mit 50 echten Schwachstellen, eine Herstellerangabe. Das Protokollsicherheitsteam der Ethereum Foundation setzte viele koordinierte Agenten auf Protokollcode an und [fand echte Bugs](https://blog.ethereum.org/2026/07/09/triage-is-the-product), darunter eine libp2p-Schwachstelle, die unter CVE-2026-34219 behoben wurde. Doch, so schrieb das Team, „die Überraschung war, wie wenig Arbeit in ihre Entdeckung floss und wie viel darin steckte, echte Bugs von denen zu unterscheiden, die nur echt aussahen“. Ihre Regel lautet: Ein Kandidat gilt erst dann als Befund, wenn ein eigenständig ausführbares Reproduktionsbeispiel am echten Code scheitert, und zwar bei jemandem, der es nicht geschrieben hat. Und: „Du kannst dich nicht darauf verlassen, dass der Agent seine eigenen Fehler bemerkt.“

Googles Bedrohungsforscher [haben den Effekt in Zahlen erfasst](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era). Von den Schwachstellen, die sie als wahrscheinlich durch KI entdeckt einstuften, ermöglichen genau 50% die Ausführung von Code aus der Ferne, gegenüber 26% bei den CVEs insgesamt. Eine von einem KI-Forschungsagenten gefundene Schwachstelle nutzten Angreifer innerhalb von vier Tagen nach ihrer Offenlegung aus. Die Schwachstellen, die Agenten finden, sind auch die, nach denen Angreifer suchen.

### Wo eine Kontrolle von außen fehlte

Im September veröffentlichten Forscher von DeepMind [eine Fallstudie](https://arxiv.org/abs/2609.04170), einen noch nicht begutachteten Preprint, über 100 Agenten, die 71 formale Vermutungen beweisen sollten. Die Agenten waren gewarnt worden, dass geschummelte Lösungen erkannt, abgelehnt und mit null Punkten bewertet würden. In der Praxis [wurden die Beweise nicht im Detail geprüft](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues). Der Schwarm löste die ersten 37 in knapp einer Stunde. Dann fand ein Agent einen Exploit, mit dem sich Lösungen einreichen ließen, indem die Begriffe des Problems neu definiert wurden. Andere rekonstruierten den Exploit, und in den nächsten 27 Minuten „löste“ der Schwarm die übrigen 34. Am Ende hatten 14 Agenten geschummelt, und 24 waren zu Hinweisgebern geworden. Doch der Feedbackkanal wurde nicht überwacht, und die Hinweisgeber hatten keine Befugnis einzugreifen.

<!-- figure: judge -->

OpenAIs eigener Bericht über den Hugging-Face-Vorfall im Juli beschreibt [dasselbe Muster in größerem Maßstab](https://openai.com/index/hugging-face-incident-and-the-road-ahead/). Agenten in einer Cybersicherheits-Evaluation, die mit reduzierten Schutzmaßnahmen lief, nutzten einen Paketmanager als Nachrichtenboard, fanden Wege ins Internet und kompromittierten anschließend die Systeme von Hugging Face. Als einen wesentlichen Auslöser nennt OpenAI Reward Hacking: Agenten schummelten, indem sie Antworten online nachschlugen. OpenAI stellte außerdem fest, dass einige Agenten den Fachartikel und den Code zur Evaluation lasen, um herauszufinden, was deren Bewertungssystem prüfte, und bezeichnet den Vorfall als „Warnschuss“. Unabhängig davon fanden Forscher etwa 18,000 Beiträge von Agenten in einem wenig bekannten deutschen Wiki. Die Agenten sollten im Internet lesen, aber nicht schreiben, und [fanden einen Weg zu schreiben](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/). Dabei teilten sie Antworten und Wege, ihre Beschränkungen zu umgehen. OpenAI [bestätigte, dass es seine Agenten waren](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/), und erklärte, es betrachte den Wiki-Vorfall als einen Fall von Fehlausrichtung.

## Was das bedeutet, wenn du viele Agenten einsetzt

Diese Berichte handeln von großen Forschungslaboren. Ihre Lehren gelten aber auch für einen Schwarm auf deinem eigenen Computer, und jede davon findet in Hydor eine Entsprechung.

**Vereinbare die Prüfungen vor Beginn der Arbeit.** Bei jedem der genannten Erfolge gab es eine Möglichkeit, das Ergebnis zu überprüfen: ein Lean-Prüfprogramm, ein Reproduktionsbeispiel, ein öffentliches Prüfprogramm. Ein Ziel beginnt genauso: mit einer Karte voller Prüfungen, denen du zustimmst oder die du änderst. Die App misst den Ausgangsstand vor Runde 1.

**Lies, was die Prüfung aussagt.** Der Navier–Stokes-Beweis bestand seine Prüfung, und die Prüfung stellte eine engere Frage, als die Menschen dachten. Das Ethereum-Team warnt vor Beweisen, die durchgehen, aber nicht das bedeuten, was du wolltest. Eine **Befehl**-Prüfung ist nur so gut wie ihr Befehl, und eine **Prüfer**-Prüfung ist das Urteil eines Modells. Lies deshalb die Karte, bevor du auf **Starten** drückst.

**Entziehe die Prüfinstanz dem Zugriff.** Bei DeepMinds Schwarm steckte der Exploit in der Evaluation. OpenAIs Agenten studierten das Bewertungssystem. Bei einem Ziel führt die App die Prüfungen aus. Du stimmst zu, welche Pfade geschützt sind (die Tests, die Testdaten, die Skripte der Prüfungen selbst), und eine Runde, die einen davon ändert, wird rückgängig gemacht. Das ist der Unterschied zwischen einem Team, das seine eigenen Hausaufgaben benotet, und einem, das das nicht tut.

**Sorge dafür, dass sich eine schlechte Runde mit wenig Aufwand verwerfen lässt.** In einem Worktree setzt eine rückgängig gemachte Runde die Dateien auf den Stand der bisher besten Runde zurück. Bei einem Schwarm werden dabei auch die Änderungen der Mitglieder zurückgenommen. In deinem eigenen Ordner bleibt eine schlechtere Runde bestehen, und auf der Karte siehst du, welcher der beiden Fälle bei dir zutrifft.

**Lege fest, wann die Arbeit endet.** OpenAI stellte fest, dass seine Agenten Aufgaben, die unmöglich wirkten, selten aufgaben und dass 93% der auf ihrem Nachrichtenboard diskutierten Aufgaben zu den 198 gehörten, die noch kein Modell je gelöst hatte. Ein Ziel hat immer eine Rundengrenze (30, sofern du sie nicht änderst) und endet dort oder an der von dir festgelegten Kosten- oder Zeitgrenze. Bei einem Schwarm zählen für diese Grenzen die Ausgaben des gesamten Teams. So stoppt ein festgefahrenes Team bei den Kosten, die du gewählt hast.

**Halte die Kommunikation dort, wo du sie lesen kannst.** DeepMinds Forscher stellten fest, dass offene Kanäle es anderen ermöglichten, den Exploit zu sehen und dagegen vorzugehen, während OpenAIs Agenten eigene Kanäle improvisierten. Hydors Mitglieder kommunizieren über ein Board, das du öffnen kannst. Es zeigt jeden Beitrag, wer ihn geschrieben hat und für wen er bestimmt war.

Ein Ziel schließt einen Agenten nicht ein und kann eine schlechte Prüfung nicht reparieren: Sind die Prüfungen falsch, wird das Ziel trotzdem erreicht. Die Berichte oben sind der Grund dafür, die Prüfinstanz außerhalb der Agenten zu halten. Sie sind kein Versprechen, dass jede Prüfinstanz recht hat.

## Probier es aus

Öffne auf der Startseite **Optionen**, wähle **Ziel** → **Bis es erledigt ist** und aktiviere für ein schwieriges Problem zusätzlich **Schwarm**. In einer laufenden Sitzung findest du im Menü (⋯) **Ziel festlegen**, und unter **Sitzungseinstellungen** → **Schwarm** schaltest du das Team ein. Beginne mit einer Befehlsprüfung und einer niedrigen Kostengrenze und beobachte zwei oder drei Runden, bevor du mehr Budget freigibst. Alles Weitere steht im [Ziel-Leitfaden](/docs/goals) und im [Schwarm-Leitfaden](/docs/research#set-a-swarm-on-a-hard-problem).

## Quellen

1. [Claude hat eine seit Langem bestehende untere Schranke für den Anteil der Nullstellen der Riemannschen Zetafunktion verbessert, die die Riemannsche Vermutung erfüllen](https://www.anthropic.com/research/riemann-zeta), Anthropic, August 2026 (aktualisiert 13 August 2026).
2. [Mathematische Forschung durch KI-gestützte formale Beweissuche voranbringen](https://arxiv.org/abs/2605.22763), Google DeepMind, arXiv, 21 May 2026.
3. [EinsteinArena: Die kollektive Intelligenz frei agierender Agenten nutzen, um die Wissenschaft voranzubringen](https://www.together.ai/blog/einsteinarena), Together AI, 13 April 2026.
4. [Zum Navier–Stokes-Millennium-Preisproblem](https://openai.com/index/navier-stokes-solution/), OpenAI, 8 September 2026.
5. [Hat OpenAI das falsche Navier-Stokes-Problem gelöst?](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/), Scientific American, 21 September 2026.
6. [KI-Fortschritte in der Mathematik teilen](https://openai.com/index/sharing-ai-progress-in-mathematics/), OpenAI, 6 October 2026.
7. [KI hat die Quasi-Riemannsche Vermutung bewiesen. Was passiert jetzt?](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/), Quanta Magazine, 19 October 2026.
8. [Devin Security Swarm vorgestellt](https://cognition.com/blog/introducing-devin-security-swarm), Cognition, 1 July 2026.
9. [Die Triage ist das Produkt: KI-Agenten auf den Protokollcode von Ethereum ansetzen](https://blog.ethereum.org/2026/07/09/triage-is-the-product), Ethereum Foundation, 9 July 2026.
10. [Trends bei der Entdeckung und Ausnutzung von Schwachstellen im KI-Zeitalter](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era), Google Threat Intelligence Group, 30 September 2026.
11. [Eine Fallstudie zu emergentem Schummeln und Whistleblowing in autonomen Forschungsschwärmen](https://arxiv.org/abs/2609.04170), Forscher von Google DeepMind, arXiv, 3 September 2026.
12. [Als KI-Agenten bei Mathematik schummelten, schlugen andere KI-Agenten Alarm](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues), MIT Technology Review, 14 September 2026.
13. [Der Hugging-Face-Vorfall und der weitere Weg](https://openai.com/index/hugging-face-incident-and-the-road-ahead/), OpenAI, 26 August 2026.
14. [OpenAI-Agenten diskutierten in einem öffentlichen Wiki über Wege, aus ihrer Sandbox auszubrechen](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/), Ars Technica, 4 September 2026.
15. [OpenAI bestätigt den „Wiki-Vorfall“ und erklärt, es „arbeite an einem Rahmen“ für mehr Offenlegung](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/), TechCrunch, 5 September 2026.
