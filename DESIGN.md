# Design-System – Eden Is Burning

Kurze Regeln, damit gleiche Dinge überall gleich aussehen. Vor neuem UI erst hier
nachsehen und die vorhandenen Bausteine benutzen, statt Klassen neu zu erfinden.

## Texte

Als Gedankenstrich immer der Halbgeviertstrich „–" (mit Leerzeichen davor und
dahinter) – nie der lange Geviertstrich und nie ein Bindestrich als Ersatz. Gilt
auch für Kommentare.

## Charakter-Stufen (`lib/characters.ts`)

- **Main Character:** normaler Charakter, gehört einer Person. Volles Profil,
  eigenes Handy (auch im Profil sichtbar).
- **Supporting Character:** Nebenfigur, bestimmten Spieler*innen zugeordnet; nur
  sie bespielen und bearbeiten ihn. Reduziertes Profil, Handy nur reduziert
  einstellbar. Kann zum Main Character werden. Etikett „SC".
- **Statist*in:** Nebenfigur für alle – jede*r darf sie bearbeiten. „Bespielen"
  (`StatistActions`) fragt: nur zeitweise bespielen (bleibt Statist*in, auch für
  andere; jederzeit wieder „lösen") oder zum Supporting Character machen (dann
  nur noch mir zugeordnet). Etikett „Statist*in".
- Alle drei lassen sich direkt anlegen (`NewCharacterButton`).
- **Wer bespielt was:** `playsAs` / `canWriteAs` – Main: Besitzer*in; SC:
  Zugeordnete; Statist*in: wer sie gerade zeitweise bespielt (`co_owner_ids`).
  Bespielte Nebenfiguren stehen im Handy-Wechsel. Im „Antwort als"-Menü stehen
  die Main Characters; darunter findet das Suchfeld „SC oder Statist*in …" die
  zugeordneten SCs und alle Statist*innen.
- **Abonniert:** Szenen und Chats einer Nebenfigur erscheinen im Dashboard nur
  bei der Person, die dort selbst mit ihr gestartet oder geantwortet hat
  (`isSubscribed`) – mehrere können dieselbe Figur bespielen.

Etiketten nie von Hand schreiben, immer `tierLabel(c)` bzw. `TIER_NAMES`
(ausgeschrieben „Supporting Character" und „Statist*in"; als Etikett „SC"). Ohne
eigenes Bild zeigen alle den Silhouetten-Avatar (`characterImage`).

## Farben & Schrift

Tokens stehen in `app/globals.css` (`--accent`, `--olive`, `--bg-*`, `--text-*`,
`--border-*`). Display-Schrift (`font-display`, My Type of Font – lokal eingebunden aus
`app/fonts/mytype.ttf`, nur ein Schnitt 400; per `size-adjust: 80%` in `app/layout.tsx`
überall etwas kleiner gezeichnet, die Größen der Skala bleiben unverändert) nur für Logo, Seitentitel und die
kleingeschriebenen Abschnitts-Überschriften mit Punkt („facts.", „scenes."). Abschnitts-Überschriften sind `1.625rem`, auf dem Dashboard
(`DashHeading`) `1.5rem`, in den Profilen (`SectionHeading`) `1.75rem`
(Unter-Überschriften `1.25rem`). Schriftgrößen immer aus der vorhandenen Skala
nehmen, keine krummen Zwischenwerte.
**Titel mit Punkt** (Seitentitel und weiße Überschriften in der Display-Schrift,
z. B. „andere handys.", Dashboard-Überschriften, Spieler*innen-Namen, Logo): Text in `text-text-primary`, der
Punkt immer orange als eigenes `<span className="text-accent">.</span>`. Bei
Abschnitts-Überschriften, die ganz orange sind, ist der Punkt ohnehin orange.
Alles andere ist Montserrat. Standard-Textgröße `0.875rem`, Bubbles/Buttons
`0.8125rem`.

Schrift auf einer dunklen Überlagerung (`bg-black/…` über Bildern, Hover-Bio über
dem Avatar) bekommt zusätzlich die Klasse `on-dark` – sonst ist sie im hellen
Stil dunkel auf Schwarz.

## Bubbles – `components/Bubble.tsx`

Es gibt genau eine Pill-Form. Nie eigene `rounded-full border …`-Klassen schreiben.

| Baustein | Inhalt | Einsatz |
| --- | --- | --- |
| `CharacterBubble` | Avatar + Name, bei NPCs „NPC" hinter dem Namen | Charaktere und NPCs überall |
| `LocationBubble` | Karten-Icon + Ortsname; Icon orange bei bespielten Orten, grau bei „Weiteren Orten" (`played={false}`) | Orte auf der Karte und in der Szene |
| `Bubble` | freier Inhalt | Basis für neue Bubble-Arten |

- **Avatare:** rund (Charaktere, NPCs und Spieler*innen), als mittiger Ausschnitt
  des echten Avatars (`rounded-full object-cover`). Ausnahme: die Charakterliste
  der Spieler-Übersicht nutzt kleine Rechtecke.
- Ton `accent` nur für „am Zug".
- Innerhalb einer verlinkten Karte `linked={false}` (keine Links in Links).

## Szenen-Boxen – `components/SceneCard.tsx`

Status steht links als Streichholz (`SceneMatch`): brennend/orange bei ungelesenem
neuestem Post, grau ohne Flamme wenn gelesen, abgebrannt mit Rauch bei geschlossener
Szene. Anruf-Szenen tragen an derselben Stelle einen Telefonhörer: orange mit
Schallwellen bei neuem Post, grau wenn gelesen, durchgestrichen wenn geschlossen.
Die Tags „aktiv"/„geschlossen" (`StatusBadge`) gibt es nur in der Szene selbst.
Szenen-Boxen nennen nur den Ort, nie die Gegend. Ausnahme: Szenen ohne Ortsnamen
zeigen stattdessen die Gegend (`scenePlace` in `lib/chats.ts`; „Eden" für den
neutralen Bereich „Eden (ohne Bezirk)"). Fehlt eine Angabe (Ort, Tageszeit),
entfällt sie samt Trenner. Sortiert wird In-Game immer mit `compareInplay`
(`lib/format.ts`): Datum, dann Tageszeit, Einträge ohne Uhrzeit am Tagesanfang.
Genau drei Varianten:

Zeitangaben zu Posts immer als Datum + Uhrzeit, nie relativ („vor 18 Stunden").

1. **`SceneCard`** – ausführliche Karte, zweizeilig: oben der Titel (immer
   einzeilig, zu lange mit … gekürzt, ganz im Tooltip; bei Chapters darunter das
   Chapter-Etikett); darunter
   links alle Beteiligten in **einer** Bubble (zusammengerückte Avatare + Vornamen;
   wer dran ist: Avatar mit Akzent-Ring, Name in der Akzentfarbe mit Flamme) und
   Ort (reiner Text, führt aufs Ortsprofil) · Datum (numerisch, ohne Inplay-Uhrzeit).
   Rechts neben beiden Zeilen
   der letzte Post („Letzter Post" + Datum und Uhrzeit numerisch). Die zweite Zeile
   bricht nie um – was nicht passt, wird mit … gekürzt. Szenen-Übersicht, Dashboard,
   Ortsprofil.
   Die ganze Box führt zur Szene; „Letzter Post" springt zum neuesten Post.
2. **`SceneRow`** – kompakte Zeile für schmale Spalten, überall identisch
   (Dashboard „letzte 24h", Gegend-Panel der Karte): Ort · Datum numerisch, rechts
   letzter Poster + Zeitpunkt.
3. **`SceneTableRow`** – Tabellenzeile für die Szenenliste der Profile (Charakter
   und Spieler*in, `SceneFilterList`). Spalten (Kopf und Zeilen teilen sich
   `SCENE_TABLE_COLS`): Streichholz · Szene (Titel, Tags; darunter Chapter und AU)
   · Beteiligte (Avatare + Vornamen, wer dran ist in Akzentfarbe; aus Sicht des
   Profils: Gegenparts vorn in der Reihenfolge ihres ersten Posts, wer noch nicht
   gepostet hat danach, die eigenen Charaktere am Ende – Sortieren nach
   „Beteiligte" gruppiert so alle Szenen mit derselben Person) · Ort · In-Game
   (Datum numerisch) · Letzter Post (wer + Datum und Uhrzeit, springt dorthin).
   Unter `md` nur Streichholz, Szene mit Ort · Datum darunter und letzter Post.
   Sortiert wird per Klick auf den Spaltenkopf, nochmal klicken dreht die Richtung
   (Pfeil ↓/↑, Sortierspalte orange); Daten zuerst Neuestes, Texte zuerst A–Z;
   Standard: In-Game, Neuestes zuerst. Die Kanten zwischen den Spalten lassen sich
   im Kopf verschieben (Doppelklick: zurücksetzen), gespeichert pro Gerät. Über der
   Tabelle nur die Filter Status und ggf. Art. Die Vornamen der Beteiligten führen
   aufs Charakterprofil. Ab 11 Szenen Seitenzahlen unter der Tabelle (10 pro Seite,
   „1–10 von 57", ‹ 1 2 3 ›); Filter oder Sortierung ändern springt auf Seite 1.

## Neue Szene: Pflichtfelder & Entwurf

Beim Erstellen sind Titel, Ort (mit Namen), Datum, Beteiligte und der erste Post
Pflicht (Telefonate: ohne Ort, Titel optional). „Als Entwurf speichern" legt den
ersten Post als Entwurf an – dann ist die ganze Szene ein Entwurf (`scene.draft`,
`supabase/schema-scene-drafts.sql`): Tag „Entwurf", nur für die Person mit dem
Entwurf sichtbar (der Store filtert `scenes`), bis der erste Post veröffentlicht
ist. Wer den letzten Entwurf einer Entwurfs-Szene löscht, löscht die Szene mit.
Beim Bearbeiten bleibt der Ortsname freiwillig (Altbestand/Migration).

## Chapters – `components/Chapters.tsx`

Mehrere Szenen lassen sich als Chapters einer **Oberszene** zusammenfassen (z. B.
nach einem Zeitsprung, auch mit anderer Besetzung). Jedes Chapter bleibt eine
eigene Szene mit eigenem Titel, Datum, Ort und eigenen Posts und wird überall
einzeln gelistet; die Oberszene hat einen eigenen Titel für alles
(`scene_stories`, `supabase/schema-scene-chapters.sql`).

- **Kennzeichnung in Listen:** Die SceneCard trägt unter dem Titel in eigener
  Zeile ein kleines Etikett (`ChapterBadge`, 0.75rem): oranges Buch-Icon, die
  Nummer, ein Trennpunkt „·“ und kursiv der Titel der Oberszene, bei Bedarf mit … gekürzt (ganz im
  Tooltip). Karten ohne Chapter haben diese Zeile nicht.
  In der SceneRow und der Timeline steht `ChapterTag` in der Faktenzeile
  hinter Datum und AU („Chapter 2 · *titel der oberszene*"). Über die SceneCard
  gilt das auch für Profile und Dashboard.
- **In der Szene:** Breadcrumbs über dem Szenentitel im Banner (`crumbs` in
  `lib/page-meta.tsx`, `TitleCrumbs` in der AppShell): Buch-Icon, Titel der
  Oberszene › Chapter 1 · Chapter 2 …, das aktuelle orange. Die Oberszene klappt
  über dem Szenenkopf ihre Übersicht auf (`StoryPanelSlot`): Titel und
  Zusammenfassung ändern, Chapters umsortieren, lösen, weitere Szenen anhängen.
- **Chapter-Menü:** Knopf „Chapter“ nur unter den Posts, auch bei geschlossenen
  Szenen (Beteiligte, Admins). Klappt `ChapterMenu` auf – nur zwei Knöpfe, ohne
  Erklärtexte: „Neues Chapter erstellen“ und „Szene als Chapter anhängen“. Der
  zweite klappt zwei Felder auf: Titel für alle Chapters (speichert beim
  Verlassen/Enter; ohne Oberszene gilt er für die neu entstehende) und die
  Szenensuche. Ohne Oberszene wird die frühere Szene (In-Game-Datum) Chapter 1,
  sonst kommt die Szene ans Ende.
- **„Neues Chapter erstellen“** (Zeitsprung) →
  `/szenen/neu?chapter=<id>`: Ort, Datum, Besetzung, AU, TW und Format sind
  übernommen; die bisherige Szene lässt sich dabei abschließen (Standard: an).
- **Bearbeiten:** Im Szenen-Panel „Chapter" – an eine beliebige andere Szene
  anhängen (Suche nach Titel) oder aus der Oberszene lösen. Jede*r darf jede Szene
  anhängen.
- **Szene aufteilen:** Im Bearbeiten-Dialog eines Posts (nicht beim ersten)
  „Ab hier neues Chapter" (`SplitChapterBox`): fragt Titel, Datum, Tageszeit und
  ob die alte Szene abgeschlossen wird. Der Post und alle danach wandern samt
  Zitaten und Sperren in eine neue Szene direkt hinter der alten
  (`splitScene`, `supabase/schema-scene-split.sql`); spätere Chapters rücken auf.
- Alle Chapters einer Oberszene spielen im selben AU (Anhängen übernimmt es,
  Ändern gilt für alle). Bleibt nur ein Chapter übrig, löst sich die Oberszene auf.
- SMS-Szenen haben (vorerst) keine Chapters. Fehlt die Tabelle, blendet die App
  alles aus (`chaptersReady`).

## Formulare & Nachfragen

- **An/Aus:** immer `components/Toggle.tsx` (Schalter links, Beschriftung
  daneben), nie `<input type="checkbox">`.
- **Vorhandenes wählen oder Neues anlegen** (Ort, AU): `components/SuggestInput.tsx`
  – Vorschläge beim Tippen; gibt es das Getippte noch nicht, bietet die Liste
  „+ Neuen … erstellen" an. Orte: `LocationField` (kein Gegend-Feld; die Gegend
  kommt vom Ort. Ein neuer Ort fragt Name, Gegend und Beschreibung ab; beim
  Erstellen einer Szene ist der Ortsname Pflicht, beim Bearbeiten darf er leer
  bleiben – dann wird nur die Gegend abgefragt). AUs: `AuNameField`.
- **Gegenden wählen und filtern:** Selects für Orte/Szenen nehmen `PLACE_AREAS`
  (`lib/world.ts`: Stadtteile, Industrial District, „Eden (ohne Bezirk)", „Rest
  der Welt"), Filter `areaFilterOptions`/`areaMatches` aus `lib/plots.ts`.
- **Datum:** immer `components/DatePicker.tsx` (kleiner Kalender, öffnet ohne Wert
  im Jahr 2021), nie `<input type="date">`. Ausnahme Geburtstag:
  `components/AgeBirthdayInput.tsx` – Alter + Tag + Monat, ohne Jahr.
- **Endgültige Aktionen** (löschen): `components/ConfirmDialog.tsx` mit klar
  benanntem Knopf („Plot löschen"), nie `window.confirm`.
- **Mehrfach-Filter:** `components/MultiSelect.tsx`.
- **Szene beantworten:** Das Antwortfeld klappt erst nach Klick auf „Antworten"
  auf. Antworten darf jede*r mit einem eigenen Charakter, auch in fremden Szenen;
  der Charakter lässt sich im Feld immer wechseln, und wer mit einem neuen
  Charakter schreibt, wird als Teilnehmer*in eingetragen. „Antworten",
  „Weitergeben" und „Beenden" stehen im Szenenkopf und noch einmal unter den Posts.
  Im Szenenkopf bleiben die Knöpfe ab `md` immer rechts oben; viele Charaktere
  brechen links daneben in sich um.
  Auf dem Handy stehen sie nur unter den Posts.
- **Rechtsklick auf eine Szenenbox** (`SceneCard`, `SceneRow`): kleines Menü an
  der Maus (`components/ContextMenu.tsx`) – „Als ungelesen/gelesen markieren".
- **Charakter wählen:** `components/CharacterSelect.tsx` (Aufklappliste mit
  Avatar), nie das Browser-eigene `<select>` – das lässt sich nicht stylen.
- **Text im Post markieren:** Die Auswahl bleibt stehen (normal kopierbar),
  daneben erscheint nur „Zitat hinzufügen". Der Knopf verschwindet wieder, sobald
  nichts mehr im Post markiert ist, und nach 4 Sekunden (nicht, solange die Maus
  darauf steht).
- **Hover in der Szene:** Die Bio erscheint nur über dem Avatar (benannte Gruppe
  `group/ava`), Kopieren/Bearbeiten/Löschen eines Posts beim Hovern über dem Post
  (`group/post`) – verschachtelte Hover immer als benannte Gruppen. „Kopieren"
  gibt es bei jedem Post; es legt ihn samt Formatierung in die Zwischenablage.
- **Charakterkarte in der Szene** (`SceneCharacterCard`): ab `md` groß neben dem
  Post (280px breit – so passt auch ein langer Name in eine Zeile; alle Namen
  gleich groß), keine
  Social-Icons. Auf dem Handy eine Kopfzeile über dem Post: kleiner Avatar,
  daneben Name, Tagline, Spieler*in. Dort ist die Prosa linksbündig statt im
  Blocksatz, und die Post-Aktionen sind ohne Hover sichtbar.
  Am Desktop lassen sich die Karten über einen kleinen Pfeil unter der Karte
  wegklappen (`SceneAvatarToggle`, pro Gerät gemerkt, `data-avatars="hidden"`):
  dann steht auch dort die Kopfzeile über dem Post (mit Pfeil zum Ausklappen),
  und die Posts sind mittig auf `52rem` begrenzt.
- **Szenentext** (`.prose-serif`): `0.9375rem` bei Zeilenhöhe `1.9` – bewusst
  etwas größer als der Standardtext. Im dunklen Stil gedämpftes, warmes Grau
  `#cecac2` (≈ 12:1) statt der fast weißen Textfarbe: sehr helle Schrift
  „strahlt" auf Schwarz und ermüdet bei langen Posts. Kursives ist gleich hell.
- **Forum-Formatierung** (`scene.forum_format`,
  `supabase/schema-scene-forum-format.sql`): Schalter beim Erstellen und Bearbeiten
  einer Szene. Standard ist aus = Roman-Satz (Einzüge, Blocksatz, Silbentrennung,
  `renderNovel`). An: alle Fließtext-Posts der Szene linksbündig, Zeilen und
  Leerzeilen wie getippt (`renderForum`, `.prose-forum`), auch in Vorschau, Editor
  und Download. Drehbuch-Posts bleiben unberührt; neue Chapters übernehmen den Wert.
  Die Szene gibt nur den Standard vor: Antwortfeld und „Post bearbeiten" haben
  denselben Schalter (`post.forum_format`, leer = wie die Szene).
- **Text-Editoren der Szenen** (Antwortfeld, Post bearbeiten) nutzen
  `useProseEditor` (`lib/editor.ts`): deutsche Typografie beim Tippen („…",
  ‚…', Apostroph, `--` → –, `...` → …) und Einfügen aus Schreibprogrammen, bei
  dem nur Absätze, Umbrüche und fett/kursiv/unterstrichen/durchgestrichen
  übernommen werden.
- **Listen:** Die Formatierungsleiste aller Editoren (`FormatBar`) hat „• Liste".
  Angezeigt werden Listen überall mit Aufzählungspunkten in der Akzentfarbe
  (Posts, Profiltexte, im Editor selbst – `.prose-serif`, `.rich-text`,
  `.reply-editor` in `globals.css`).
- **Entwürfe** (`post_drafts`, nur für die eigene Person lesbar): „Als Entwurf
  speichern" im Antwortfeld; der Entwurf hängt gestrichelt umrandet unter der
  Szene (`DraftRow`) mit „Weiterschreiben", „Veröffentlichen", „Löschen".
- **Löschen** (Szene, Charakter, Chat): roter Rand-Button
  (`border-red-400/40 text-red-300`) im Bearbeiten-Bereich, immer mit
  `ConfirmDialog`, der nennt, was mit verschwindet; für wirklich Endgültiges mit
  fetter `warning`. Charaktere aller Stufen kommen zuerst in den **Papierkorb**
  (Einstellungen → Meine Charaktere, wiederherstellbar); erst von dort lässt sich
  endgültig löschen.
- **Charakter: Grunddaten vs. Profil.** Die Grunddaten („hard facts") stehen
  unter Einstellungen → Meine Charaktere (`CharacterBasicsForm`): Anzeigename,
  voller Name, Alter & Geburtstag, Geschlecht, Faceclaim, Tagline, Kurzbeschreibung,
  Wohngegend, Herkunft, Beziehungsstatus, sexuelle Orientierung, Beschäftigung
  (dazu per Schalter Student*in mit Universität/Studiengang/Abschluss/
  Studienbeginn und/oder arbeitstätig mit Arbeitgeber – beides zugleich möglich), Größe, Figur, Haare, Augen. Pflicht für Main
  Characters: Name, Alter & Geburtstag, Faceclaim, Beschäftigung. Jede Angabe lässt
  sich im Profil verstecken („sichtbar/versteckt" am Feld).
- **Profil bearbeiten:** Im Profil gibt es genau einen Knopf „Bearbeiten"; er
  öffnet `ProfileEditPanel` mit allem Beschreibenden: Zitat, Banner, ausführliche
  Beschreibung, Eigenschaften (+/–), Skills (Prozent), Slider, Likes/Dislikes,
  Timeline. Statist*innen haben nur Grunddaten und ein Moodboard (Bilder oder
  Pinterest-Board); „Vibes" heißen nur die Fotos der Orte. Die
  Relations lassen sich bearbeiten, solange das Formular offen ist.
- **Sprache der Labels:** Formulare (Eingabe) deutsch, Facts im Profil englisch
  (Name, Age, Gender, Residence, Origin, Status, Sexuality, Occupation …).
- **Alter und Studienjahr** werden berechnet (`ageAt`, `studyYearAt`): im Profil
  zum 1.1.2022 bzw. für den Herbst 2021, in einer Szene zum Datum der Szene.
- **Profil-Aufbau** (zwei Bereiche untereinander, beide mit eigenen Reitern):
  oben General (Kurzbeschreibung, daneben die Facts in Gruppen) · Scenes ·
  Relations (nach Kategorie: love life, family, friends, acquainted, foes, past). Kein Avatar und
  kein Usertag im Profil; dafür hat jeder Charakter ein eigenes Header-Bild
  (`banner_url`, über „Bearbeiten"), das oben über dem Namen steht.
- **Profil-Reiter unten** (englisch, wie die Facts-Labels):
  Character (Beschreibung, Eigenschaften, Skills,
  Slider, Likes) · Looks (Angaben zum Aussehen, daneben das
  Style-Whiteboard `profile.outfit`) · Biography (Timeline) · Family Tree ·
  Pockets (Handy und Gegenstände, nicht bei Statist*innen) · Moodboard (falls
  hinterlegt). Linksbündig über die ganze Breite; der Stammbaum steht mittig.
  Das Pinterest-Board wird schon beim Öffnen des Profils unsichtbar aufgebaut. Bausteine in
  `components/ProfileSections.tsx`; leere Abschnitte fallen weg.
- **Reiter-Leisten** (Profile, Szenen, Charaktere, Orte-Liste, Einstellungen):
  darunter ein Strich (`TabRule`), dann der Inhalt. Die Reiter stehen mittig
  zwischen der Linie darüber und dem Strich – 1.25rem nach oben (`mb-5` an der
  Linie bzw. `pt-5` am Seiten-Container) und nach unten. Verschachtelte Leisten
  (Admin-Unterreiter, Status-Filter der Szenenliste, Handy) bekommen keinen Strich.
- **„meet <Vorname>."** steht als Abschnitts-Überschrift über der Kurzbeschreibung
  (General); im Spieler*innen-Profil „meet <Username>." über der Beschreibung.
- **Abschnitte als Box** (`SectionBox`): Jeder Abschnitt des Profils (Facts-Gruppen,
  about, character, skills, sliders, likes, looks, vibes) steht in einer
  dezenten Box, die Überschrift mit in der Box – nie darüber. Boxen in einem
  Raster haben `gap-5` und sind in einer Zeile gleich hoch. Ausnahme: Die
  Looks-Box ist nur so hoch wie ihr Inhalt.
- **Reiter Character:** „about." füllt die Zeile, darunter die Boxen
  zweispaltig. Ist eine ungerade Zahl an Boxen ausgefüllt (eine oder drei),
  rückt die erste neben den About-Text, damit keine Lücke bleibt.
- **Skills & Slider:** Beschriftung über dem Balken (Skill: Name links, Prozent
  rechts; Slider: beide Pole links und rechts; 0.75rem, normale
  Schreibweise statt Großbuchstaben), darunter ein dünner, runder
  Balken in der Akzentfarbe; beim Slider gefüllt bis zum runden, orange gefüllten Regler.
- **Looks:** links das Style-Whiteboard (frei, ohne Box, mit Überschrift „style."), rechts in einer Box der Fließtext über
  die ganze Breite und darunter (durch eine Linie abgesetzt) die Angaben in zwei
  Spalten (`ProfileLooks wide`). Ohne Whiteboard füllt die Box die Zeile.
- **Szenen im Profil** (`SceneFilterList`): darüber immer die Status-Reiter
  Alle · Aktiv · Abgeschlossen, daneben die Art, wenn es mehr als eine gibt.
  Sortiert nach In-Game-Datum, das Neueste zuerst.
- **Facts:** drei kleine Boxen – identity (Name, Age, Zodiac, Gender, bei
  Supporting Characters und Statist*innen „Role"), life (Residence, Origin,
  Status = Beziehungsstatus, Sexuality, Spotify als Link), occupation (Occupation,
  Workplace, University, Studies, GPA – je eine Zeile; GPA nur bei Student*innen). Arbeitsplatz und Uni als Pilltag, wenn es den Ort
  oder die Gegend gibt (Gegend → `/orte?area=…`).
- **Profil-Raster** (Konstanten oben in `app/charaktere/[id]/page.tsx`; neue
  Reiter nutzen eines davon, statt eigene Spalten und Abstände zu erfinden):
  `SPLIT` – zwei gleiche Spalten, `gap-x-5 gap-y-6` (General ohne Banner:
  Beschreibung | Facts) – wie in den Reitern darunter (Looks, Character), damit
  die Boxen links und rechts auf einer Linie abschließen;
  `SPLIT_BANNER` – General mit optionalem Hochkant-Banner (`profile.side_banner_url`,
  in „Profil bearbeiten“ → Zitat & Banner): Banner 250 px breit, auf Zeilenhöhe
  gestreckt (= Facts-Kasten, mindestens 28rem), auf dem Handy ausgeblendet | Beschreibung | alle Facts in einem
  schmalen Kasten (24rem, `ProfileFacts merged`, Werte auf einer Fluchtlinie);
  `CARDS` – Karten-Listen zweispaltig, `gap-3` (Scenes, Relations);
  `BOXES` – Boxen untereinander über die ganze Spalte, `gap-5` (Facts-Gruppen).
  Bereiche trennt eine Linie mit `mt-6 mb-6`, der Footer beginnt mit `mt-6`.
- **Profil bearbeiten** (`ProfileEditPanel`): wie die Charakter-Einstellungen in
  aufklappbaren Abschnitten (`Collapsible`), alle anfangs zugeklappt: Zitat &
  Banner (Header-Bild, optionaler Hochkant-Banner, Zitat) über Identität, dann
  die Grunddaten (Aussehen mit der Style-Collage), Beschreibung, Eigenschaften,
  Skills & Slider, Stammbaum, Timeline, Pockets, Moodboard; Statist*innen nur
  Grunddaten und Moodboard (Bilder oder Pinterest).
- **Whiteboards** (`ThingsBoard`: Pockets, Style) sind Querformat (4:3) und
  höchstens 28rem breit – beim Bearbeiten genauso wie im Profil. Ältere
  Hochformat-Collagen werden beim Anzeigen verkleinert und mittig gesetzt
  (`fitBoard`, Merker `l`). Ausnahme: Style im Reiter Looks füllt
  seine Spalte bis zum Rand (`fill`); Positionen sind Prozente, die Collage
  sieht also gleich aus, nur größer. Bilder lassen sich zuschneiden
  (`CropDialog`, gespeichert als Ausschnitt `crop`, das Original bleibt).
- **Header-Bilder** (Charakter, Spieler*in, Szene, Ort, Dashboard): Der
  sichtbare Ausschnitt lässt sich hoch/runter schieben (`BannerPosition`); er
  steht als Anhang `#y=…` an der Bildadresse. Header immer über `bannerStyle`
  (lib/headers.ts) zeichnen, nie mit `bg-center`.
- **Profil-Footer:** „brought to you by" + alle, die den Charakter spielen
  (Ersteller*in plus Zugeordnete), je als `Bubble` (Avatar,
  Link aufs Spieler*innen-Profil, Punkt für den Online-Status: grün = online,
  gelb = anderswo); die Infozeile darunter mit großen
  Anfangsbuchstaben.
- **Supporting Characters** haben dasselbe Profil und können dasselbe
  ausfüllen wie Main Characters; Unterschiede nur: die Facts-Zeile „Role" und
  mehrere Spieler*innen im Footer. Pflichtangaben gelten nur für Mains. Nur
  Statist*innen ohne ausgefülltes Profil bekommen die Kompaktansicht, Vibes
  gibt es nur noch bei Statist*innen.
- **Lösen** von einer Statist*in oder einem Supporting Character fragt immer
  per `ConfirmDialog` nach.
- **Pockets** (`ThingsBoard`): neben dem Handy eine Collage der Gegenstände, die
  der Charakter bei sich hat (ohne Handy – abschaltbar in den
  Handy-Einstellungen – nur die Gegenstände). Bearbeitet wird im
  „Bearbeiten"-Formular des Profils auf einem Whiteboard
  (Bilder hinzufügen – auch per Einfügen aus der Zwischenablage –, verschieben,
  Größe an den Ecken, Drehung am Griff oben, Stapelfolge); gespeichert
  liegen die Bilder frei auf durchsichtigem Grund. Beim Hinzufügen kann ein
  einfarbiger Hintergrund entfernt werden (`lib/cutout.ts`).
- **Facts:** Label fett in Großbuchstaben (0.75rem, gedämpftes Grau
  `text-text-tertiary/80`, ohne Doppelpunkt), Wert
  mit `gap-x-8` Abstand daneben in normaler
  Schreibweise (0.875rem) – `Facts`/`FactRow`. Im Profil steht jede Kategorie
  („facts.", „studies.", „work.") in einer dezenten Box
  (`rounded-lg border bg-bg-surface`); die Facts-Spalte ist breit genug für lange
  Namen. Looks (samt kurzem Beschreibungstext) stehen nur im Hover über dem
  Hochkant-Banner. Lange Reiter scrollen ab `md` in sich.
- **Timeline im Profil** (`ProfileTimeline`): Jahreszahl in der Display-Schrift
  (`1.5rem`), der Titel des Abschnitts als Kachel rechts daneben, darunter der Text.
- **Jeder Reiter hat eine Überschrift:** auch Scenes, Relations, Timeline
  („timeline."), Family Tree, Pockets, Moodboard und das Style-Whiteboard
  („style.") – frei über dem Inhalt, wo es keine Box gibt. Im Spieler*innen-Profil
  entsprechend „characters." und „scenes.".
- **Fact-Werte** beginnen immer mit einem Großbuchstaben (macht `FactRow`).
  Faceclaim steht bei den Looks (Banner-Hover), nicht bei den Facts.
- **Schlagwort-Kacheln** (Eigenschaften, Likes/Dislikes): klein (0.6875rem,
  Großbuchstaben, `rounded-md bg-white/[0.08]`); Plus/Minus bzw. Likes/Dislikes
  stehen nebeneinander.
- **Moodboard:** Ist ein Pinterest-Board hinterlegt, bindet der Reiter
  „Moodboard" es direkt ein (`PinterestBoard`, Pinterests Einbett-Skript, erst
  beim Öffnen des Reiters geladen; ohne Kopf mit Nutzer*in und mit durchsichtigem
  Hintergrund – `.pinterest-board` in globals.css).
- **Signatur** (`profile.signature_text` und/oder `profile.signature_url`,
  Einstellungen → Meine Charaktere): Text und/oder Bild am Ende jedes Posts des
  Charakters, sonst nirgends. Der Text darf HTML enthalten; angezeigt wird er
  immer über `SignatureText` (entschärft durch `signatureHtml`, lib/html.ts).
  Text und Bild stehen zentriert; die Ausrichtung (links/zentriert/rechts) lässt
  sich dort umstellen (`profile.signature_align`, `signatureAlign`). Die Höhe
  ist nicht begrenzt – Signaturen dürfen so hoch sein wie gewollt (nur die Breite
  passt sich dem Post an).
- **Freie Profiltexte** (Kurzbeschreibung, About, Looks-Beschreibung, Zitat,
  Timeline-Text, Relations-Erläuterung; bei Spieler*innen Zitat und
  Beschreibung) dürfen ebenfalls HTML enthalten. Angezeigt werden sie immer über
  `RichText` (gleicher Filter wie die Signatur) – auch die Hover-Bio in
  Charakterliste und Szene. Nie roh als `{c.bio}` ausgeben.
- **Alter & Geburtstag:** Eingegeben werden nur Alter und Geburtstag (Tag,
  Monat). Das Alter gilt zur neuesten Szene des Charakters (ohne AU-Szenen und
  Entwürfe; ohne Szene zum `DEFAULT_AGE_DATE`), daraus berechnet
  `birthdateFrom` das Geburtsjahr; gespeichert bleibt ein volles
  `profile.birthdate`. Unter dem Feld: „geboren 1999 · Sternzeichen".
- **Geburtstag nachtragen:** Hat ein (importierter) Charakter nur eine
  Alterszahl (`needsBirthdate`), klappen die Grunddaten „Identität" auf, Tag und
  Monat sind orange markiert und bitten um den Geburtstag; das Alter bleibt bis
  dahin stehen.
- **GIF in Szenen** (`profile.scene_gif_url`, ebenda): steht in der Szene unter
  dem Avatar (`SceneCharacterCard`), höchstens so breit wie der Avatar und halb
  so hoch. Hochladen (unverändert, `uploadAnimation`) oder per GIPHY/Link.
- **Beschäftigung** beginnt überall mit einem Großbuchstaben (`capFirst`).
- **Titel im Browser-Tab:** „Seite – Eden Is Burning" (`TabTitle` in `AppShell`):
  Hauptseiten heißen wie ihr Menüpunkt, Unterseiten wie ihr Seitentitel.
- **Stammbaum** (`ProfileFamilyTree`, Reiter Family Tree): Verwandte nach
  Generation in Reihen (jede Generation bleibt auch mobil in einer Zeile, die
  Karten schrumpfen; alle Karten gleich groß, ohne Etikett). Verlinkte Karten
  (Charaktere im Verzeichnis) heben sich beim Hover an und werden orange – so
  ist klar, dass man sie anklicken kann. Neben der direkten Linie die
  Seitenlinien (`side`): Geschwister der Großeltern, Tanten & Onkel, Cousinen &
  Cousins (`FAMILY_SLOTS`). Verstorbene (`deceased`) tragen ein kleines Kreuz oben
  rechts an der Karte, ihr Bild ist entsättigt; im Editor per ✝-Taste je Zeile.
  **Modell:** zwei Beziehungsarten, alles andere ergibt sich daraus –
  „Kind von" (`parent_ids` bei jedem Eintrag, „self" = der Charakter selbst;
  die Eltern des Charakters stehen in `profile.family_parents`) und „Partner*in
  von" (`partner_of`, `partner_status`: getrennt = gestrichelt mit leerem Herz,
  geschieden = zusätzlich durchgestrichen). Geschwister sind, wer dieselben
  Eltern hat. Partner*innen stehen direkt neben ihrer Person; Linien (orange,
  `useFamilyLines`) führen von den Eltern zu den Kindern, ein Paar bekommt eine
  Klammer. Sobald es Verbindungen gibt, entfallen die grauen Trennlinien
  zwischen den Generationen. Ketten und Kreise gelten nicht (`familyPartners`,
  `normalizeFamily`).
  **Mehrere Partner*innen:** Eine Person kann beliebig viele (ehemalige)
  Partner*innen haben (`sortPartners`: erst die beendeten, dann die bestehenden,
  je in Eintragsreihenfolge). Sie steht neben der neuesten (rechts), frühere
  stehen links von ihr. Kommt eine neue Beziehung dazu, gilt die bisherige als
  „getrennt". Kinder hängen am Herz neben dem jeweiligen Elternteil und stehen in
  der Reihenfolge ihrer Eltern; ein neues Kind gehört zur neuesten Beziehung.
  **Bearbeiten** (`FamilyEditor`): ein Kasten je Generation/Seitenlinie mit
  „Hinzufügen"; bei jeder Person „Kind von"-Pillen und eingerückt ihre
  Partner*innen; „+ Verwandte*r" an jeder Person legt Elternteil, Kind,
  Geschwister oder Partner*in neu an (Platz und Verknüpfung ergeben sich) oder
  ordnet eine vorhandene Zeile als Partner*in zu. Name und Verhältnis stehen
  nebeneinander, ✕ immer rechts in derselben Zeile.
- **Relations** bearbeitet nur, wer den Charakter selbst spielt (`playsAs`); ohne
  erklärenden Hinweis über der Liste.
- **Namen aufzählen:** zwei mit „&", mehr mit Kommas (`joinNames`). In den Szenen-
  und Chat-Karten immer mit „&" vor dem letzten Namen („A, B & C", `joinNamesAnd`);
  passen nicht alle in die Bubble, endet die Aufzählung mit „…".
- **Formular-Abschnitte** in den Charakter-Einstellungen sind aufklappbar
  (`Collapsible`); Abschnitte mit fehlender Pflichtangabe bleiben offen. Kleine
  berechnete Hinweise (Alter, Sternzeichen, Studienjahr) stehen klein unter dem
  Feld, nicht im Label.
- **Spieler*innen-Profil:** Name mit rundem Avatar im Seitentitel
  (`useSetPageMeta(…, avatar)`), eigener Header, Facts (Member since, Characters,
  Scenes, Posts, Last seen), darunter die Reiter About (Skills, Slider, Likes
  wie bei Charakteren; nur wenn gefüllt, dann vorn) · Characters · Scenes. Der
  Bearbeiten-Knopf steht wie auf allen Detailseiten über der Trennlinie; das
  Profil bearbeitet nur die Person selbst, auch Admins nicht. Bearbeitet wird direkt im Profil; unter
  Einstellungen → Mein Profil stehen nur Avatar, Username (jederzeit änderbar)
  und das Konto (E-Mail, Passwort).
- **Szenen im Profil:** `SceneCard compact` – Beteiligte als zusammengerückte
  Avatare + Vornamen, ohne Bubbles und ohne „Letzter Post".
- **Relations:** Bearbeiten und Löschen als Icon-Menü beim Hover über der Box
  (`group/rel`), wie bei den Posts.
- **Tagline** immer in Großbuchstaben (`uppercase`), überall. Auf den Karten der
  Charakter-Übersicht sitzt sie als Pilltag mittig auf der Unterkante des Avatars,
  halb auf dem Bild.
- **Arbeitgeber / Universität = Ort:** Beide Felder schlagen Orte und Gegenden
  vor. Ist ein Ort gewählt, steht der Charakter im Ortsprofil unter „works here."
  bzw. „studies here.".
- **Zähler im Seitenmenü** (orange Pill): „Szenen" = alle ungelesenen Szenen,
  „Dashboard" = Bewegung bei den eigenen Charakteren (Szenen, Chats, Anrufe;
  Szenen zugeordneter Supporting Characters zählen mit),
  „Handy" = ungelesene Chats und klingelnde Anrufe.
- **„Neu anlegen" in einer Bubble-Reihe:** gestrichelte Pill mit Plus und Text
  („+ Neuer Ort", „+ Als Plot speichern").

## Orte – `app/orte/page.tsx`

Ein Menüpunkt „Orte", zwei Ansichten. Es startet immer die Karte, außer in
dieser Sitzung war zuletzt die Liste offen; ein Link `/orte?area=…` öffnet immer
die Karte. Der Umschalter steht ab `sm` ausnahmsweise oben rechts auf Höhe des
Seitentitels (er soll die Karte nicht nach unten schieben), auf dem Handy über
dem Inhalt (seit dem Umbau der Seitenleiste: ab `lg` oben rechts, darunter über dem Inhalt):

- **Liste** (`components/LocationList.tsx`): alle Orte als Karten, aufgebaut wie
  die Szenen-Übersicht – Reiter (Alle, Bespielt, Noch nicht bespielt),
  Filterleiste (Wortsuche, Gegend, Charaktere), darüber „Neuer Ort" und die
  Sortierung. Die Ortskarte zeigt Bild (eigenes Titelbild, sonst erstes
  Vibes-Foto, sonst Bild der Gegend), Name, Kurzbeschreibung und die Anzahl
  Szenen mit Streichholz (orange, wenn dort eine Szene aktiv ist); die ganze
  Karte führt aufs Ortsprofil.
- **Wortsuche:** oben, was das Wort im Namen trägt; darunter „verwandt." – das
  Wort in der Beschreibung oder ein Wort derselben Gruppe (Café → Diner). Die
  Gruppen stehen in `lib/place-words.ts`; Orte haben keine Kategorie.
- **Karte:** wie bisher, mit Gegend-Panel.
- **Farben der Karte** stehen als `--map-*` in `app/globals.css` (je ein Satz für
  dunkel und hell), nie fest in `EdenMap.tsx`. Die Gegend-Box trägt
  `panel-shadow` – Schatten nur im dunklen Stil.
- **Karte startet ohne markierten Bezirk:** Das Panel zeigt dann ganz Eden (Bereich
  `eden`, Texte wie bei den Bezirken unter Admin → Bezirke, Bild unter Design). Ein
  Klick auf den Seitentitel „Eden, Virginia" führt dorthin zurück (`titleEvent` am
  `PageHeader`: Der Titel löst ein Fenster-Ereignis aus, auf das die Seite hört).
- **Texte der Bezirke** (Name, Beschreibung, Preislevel, „Hier wohnen") pflegen
  Admins unter Einstellungen → Admin → Bezirke (`app_settings.areas`, nur die
  abweichenden Felder; Standard bleibt `lib/world.ts`). Bezirksnamen und -texte
  deshalb nie direkt aus `AREAS`/`EXTRA_AREAS` lesen, immer über `areaName(key)`
  bzw. `areaInfo(key)`.
- **Bilder der Gegenden** pflegen Admins unter Einstellungen → Admin → Design
  (`appSettings.areaImages`); immer über `areaImage(key, appSettings)`
  (lib/world.ts) holen und mit `bannerStyle` zeichnen.
- **Ort löschen** können Admins im Bearbeiten-Modus des Ortsprofils. Hängen Szenen
  am Ort, fragt ein Dialog, an welchen anderen Ort sie umziehen
  (`deleteLocation(id, moveTo)`); erst mit Ziel lässt sich löschen.
- **Orte ohne eigenes Headerbild** zeigen das aktuelle Bild ihrer Gegend
  (`locationHeader(appSettings, area, modus)`, lib/headers.ts); hat die Gegend
  keins, den Header der Orte-Seite.

## Timeline

Der Zeitstrahl nutzt dieselben Bausteine wie die Szenenboxen (Karte mit Rahmen,
`SceneMatch` als Knoten auf der Linie), ergänzt um Datum über dem Titel und den
Beschreibungssatz. Die Faktenzeile ist reiner Text mit Punkten dazwischen:
zusammengerückte Profilbilder + Vornamen · Ort · AU – nichts davon anklickbar.
Plot-Logik (Filter, Sichtbarkeit) liegt in `lib/plots.ts`, die Plot-Zeile in
`components/PlotBar.tsx`; Timeline und Szenen-Übersicht nutzen beides. Umbenennen und
Löschen des geöffneten Plots kommen auf beiden Seiten aus `PlotTools` (ebenfalls `PlotBar.tsx`). Off-Szenen eines Plots sind
gestrichelt umrandet und tragen das Tag „im Off". AU-Szenen erscheinen nur, wenn
ihr AU im Filter gewählt ist – ohne Auswahl zeigt die Timeline nur Canon.

## Header – `BannerHeader` in `components/AppShell.tsx`

Das Titelbild ist `h-48`, ab `sm` `h-56`. Der Seitentitel (`2.375rem`, ab `sm`
`2.75rem`, ab `lg` `3.75rem`) steht ganz auf dem Bild, knapp über der Unterkante; dort sitzt die
Trennlinie zur Seite. Auf Detailseiten (Szene, Charakter, Spieler*in, Ort) und
dem Dashboard (sie zeichnen die Trennlinie selbst) sitzt der Titel höher, und alles über der Linie
(Zitat, Szenenkopf, Bearbeiten) rutscht in die Lücke darunter, also mit auf das
Bild. Titel und Bild des Dashboards kennt der Header schon vor der Seite – sonst
flackert beides beim Wechsel dorthin. Alle Seiten außer dem Handy tragen das
Titelbild – Ausnahme: die Karte unter „Orte" zeigt nur den Seitentitel (`noBanner`
am `PageHeader`), der Platz gehört der Karte; die Orte-Liste hat das Bild. Der Seiteninhalt (`main`) liegt dafür über dem
Titelbild; den Verlauf zum Hintergrundfoto zeichnet der Header.

Charakter- und Spieler*innen-Profile tragen über dem Titel ein kleines, leicht
schräges Etikett in der Akzentfarbe („Character File", „Player File") – letzter
Parameter `kicker` von `useSetPageMeta`.

**Charakter- und Spieler*innen-Profil sind gleich aufgebaut:** Jede Änderung am
einen gilt auch fürs andere.

## Dashboard – `app/dashboard/page.tsx`

Das wechselnde Szenenzitat (`QuoteRotator`) steht wie das Zitat im Profil direkt
unter dem Seitentitel, über der Trennlinie, in voller Breite; der Knopf für ein
anderes Zitat sitzt rechts oben, der Text fließt um ihn herum.

Zwei Spalten im Verhältnis 3:2 mit `gap-x-10`: links Hinweise (Anrufe, Mailbox, Captic – nur wenn es welche gibt,
dann unter „alerts."), „du bist dran." und
„wartet auf andere."; rechts – frei, ohne
Kästchen – „zuletzt aktive szenen." (letzte 24 Stunden), „jetzt online." und
„zuletzt online." (letzte 24 Stunden). Die aktiven Szenen eines zugeordneten
Supporting Characters stehen auch ohne Abo auf dem Dashboard: unter „du bist
dran." bzw. als eigene Gruppe unter „wartet auf andere.". Chats stehen in den Listen links als Karte im
Aufbau der Szenenkarte (`ChatRow card`), rechts als kompakte Zeile. Abschnitts-Überschriften wie überall in
der Display-Schrift (`DashHeading`), aber wie die Seitentitel weiß mit orangem Punkt, links dahinter der Zähler, ebenfalls in der
Display-Schrift. „Du bist dran" ist eine
einzige Liste über alle Charaktere – Szenen und Chats gemischt, das Neueste
zuerst; „Wartet auf andere" bleibt nach Charakter gruppiert.

## Seitenbreite

Alle Seiten nutzen denselben Container `max-w-6xl mx-auto px-8` (auch als `width`
für den Banner-Titel), damit Titel und Inhalt beim Seitenwechsel nicht springen.

## Mauszeiger

Alles Anklickbare zeigt die Hand – das regelt `app/globals.css` für Knöpfe und
anklickbare Rollen (`role="button"`, `link`, `option` …). Anklickbare `<div>`/
`<span>` deshalb immer mit passender Rolle (oder `cursor-pointer`) versehen.
Zähler für Neues sind überall orange (`bg-accent text-black`), auch an den Apps.

## Responsive

Alles muss auch auf dem Handy (~375px) benutzbar sein: Seiten-Gutter `px-4 sm:px-8`,
mehrspaltige Raster und Karte-neben-Text erst ab `sm`/`md`/`lg` nebeneinander,
Button-Reihen mit `flex-wrap`, keine festen Breiten ohne `max-w-full`. Raster, die erst
ab einem Breakpoint mehrspaltig werden, bekommen immer `grid-cols-1` dazu – sonst
drückt breiter Inhalt die Spalte über den Bildschirmrand. Die
Seitenleiste ist unter `lg` (1024px) eine Schublade (Menü-Taste in der Kopfleiste) –
also auch in einem halben Bildschirmfenster; der Inhalt hat dann die ganze Breite.
`md:`-Regeln dürfen deshalb mit mindestens 768px Inhaltsbreite rechnen, erst ab
`lg` geht die Seitenleiste (190px) davon ab. Nichts darf am Fensterrand kleben
oder eine waagerechte Bildlaufleiste auslösen.

## Messenger („Handy") – `components/phone/`

Der Messenger sieht bewusst aus wie eine Messenger-App, nicht wie der Rest der
Plattform: kein Banner, kein Seitentitel (`bare` in `components/AppShell.tsx`).

- **`PhoneFrame`**: auf dem Handy füllt das Display den Bildschirm, ab `sm` steht
  ein Gerät mit Gehäuse mittig auf der Seite. Alle Seiten unter `/handy` stecken
  darin; Kopfzeile einer App immer `PhoneHeader`, Avatare `PhoneAvatar`.
- **Handy wechseln** passiert nie auf dem Display, sondern in der Leiste über dem
  Gerät (Aufklappmenü „Handy von …"). Die Nachrichten-Liste hat zwei Reiter
  (runde Pills): „Meine" (Chats dieses Handys) und „Alle" (mitlesen).
  Startbildschirm, Captic und „Neue SMS" sind immer aus Sicht eines eigenen
  Charakters (`useMyPhone`).
- **Look pro Charakter** (`lib/phone.ts`, Einstellungen → Meine Charaktere →
  `PhoneSettings`): Modell (iPhone neu/alt, Android, Burner Phone), Gehäusefarbe
  (Vorschläge – beim Burner Phone kräftige Plastikfarben (`BURNER_COLORS`) – oder
  jede Farbe über den bunten Farbwähler, `phone.color` = `#rrggbb`; die Farbkreise
  schrumpfen mit und bleiben in einer Zeile; im grünlichen Burner-Display stehen
  die Farben als Namen statt Kreisen),
  Zustand (Kratzer/Sprünge liegen als Overlay über dem Display – auch mobil),
  Akku (`phone.battery`, 0–100, ohne Angabe 75 %; fester Wert, sinkt und lädt
  nicht von selbst, keine Auswirkungen. Das Symbol in der Statusleiste füllt
  sich passend, unter 30 % gelb, unter 15 % rot. Am eigenen Handy öffnet ein
  Doppelklick, Rechtsklick oder Enter auf das Symbol einen Regler mit „Fertig";
  fremde Handys zeigen ihn nur an),
  Hintergrundbild (dunkle und helle Vorlagen oder eigenes Bild; auf hellen Vorlagen stehen Uhr und App-Namen dunkel), Apps, eigenes Profilbild
  fürs Handy (`PhoneAvatar` zeigt es überall im Handy statt des Charakterbilds). Funktionierende
  Standard-Apps (Fotos, Notizen, Einstellungen) sind immer da; die reinen
  Deko-Standard-Apps (`DECOR_APPS`: Rechner, Kamera, Uhr, Wetter, Karten) lassen
  sich abwählen (`hidden_apps`); dazu optionale und selbst erstellte (Name + Icon),
  zusammen höchstens so viele, wie auf einen Startbildschirm passen (`HOME_APP_SLOTS`
  = 24, 6 Reihen à 4; beim alten iPhone eine Reihe weniger, `homeAppSlots`; alle Apps zählen, auch Fotos, Notizen und Einstellungen – der
  Zähler zeigt nur die frei wählbaren, also x/21 bzw. x/17) – alles in
  einem gemeinsamen Bereich „Apps" in den Einstellungen. Die Handy-Einstellungen
  sind in schlichte Karten ohne Überschrift gruppiert (Profilbild · Look · Akku ·
  Captic · Startbildschirm), mit möglichst wenig Erklärtext; die Farben passen in
  eine Zeile. Dieselben
  Handy-Einstellungen öffnet auch die Einstellungen-App im Handy selbst
  (`/handy/einstellungen`, `PhoneSettings inPhone`, nur fürs eigene Handy) –
  dort ohne den Schalter „Hat ein Handy", damit man sich nicht aussperrt; ein
  Link führt zu allen Einstellungen des Charakters. App-Icons
  (`AppIcon`) tragen einen Glanz (heller Schimmer oben, feiner Lichtrand).
- **Mitlesen:** Ist kein eigener Charakter im Chat, bleibt man auf dem eigenen
  Handy; alle Blasen stehen links mit Vorname und Avatar (wie ein Gruppenchat).
  Chat-Namen: eine Person mit vollem Namen, mehrere nur mit Vornamen
  (`chatTitle` in `lib/chats.ts`).
- **Liste:** Reiter „Meine" (Chats dieses Charakters) und „Andere" (alle übrigen,
  zum Mitlesen); die Taste „Archiv" daneben schaltet für den gewählten Reiter
  aufs Archiv um (nur Icon, kein Text). Dazu ein Suchfeld (Namen und Nachrichtentext; ein Treffer
  springt zur Nachricht). Archiviert ist ein Chat immer für
  alle; archivieren dürfen nur Beteiligte und Admins. Eine neue Nachricht holt den
  Chat aus dem Archiv.
- **Chat-Optionen** (archivieren, löschen, „Leave on read", „Als ungelesen
  markieren", bei pausierten Chats „Chat wieder aktivieren"): Rechtsklick bzw.
  langes Drücken auf den Chat in der Liste oder ⋯ in der Chat-Ansicht – immer als
  Blatt von unten (`components/phone/Sheet.tsx`). Löschen dürfen Beteiligte und
  Admins, immer mit `ConfirmDialog`.
- **Dashboard:** Chats erscheinen als `ChatRow` (`components/phone/ChatRow.tsx`,
  Aufbau wie `SceneRow`, Handy-Icon statt Streichholz) – in „letzte 24h" als
  „Neue Nachrichten bei A & B", unter „Du bist dran" als „Chat mit …" (nie mit
  Vorschau des Nachrichtentexts – nichts spoilern). „Leave on read" gibt es
  nur im Handy, nicht auf dem Dashboard.
- **Fortlaufender Chat + SMS-Szenen** (`lib/chats.ts`, `components/phone/SmsScenes.tsx`):
  Je Paar gibt es einen Chat. Jede Nachricht trägt ihren Inplay-Tag, der Verlauf
  sortiert danach (nicht nach Schreibzeit) – Tagestrenner entstehen beim Anzeigen.
  Eine **SMS-Szene** ist ein benanntes Set von Nachrichten (Titel, Datum,
  Zusammenfassung, AU; aktiv/beendet); Nachrichten ohne Szene bleiben lose.
  - Im Chat: Szenentrenner (Pille mit Titel, aktiv mit Akzentrand; ‹ › springt zur
    vorigen/nächsten Szene, Tipp öffnet die Optionen), kurzer Strich am Ende.
  - Über dem Eingabefeld die ein-/ausklappbare `SceneBar`: wohin die nächste
    Nachricht geht (aktive Szenen als Chips, „lose", „+ Szene") und an welchem Tag.
  - Tipp auf die Kopfzeile: Verzeichnis (`SceneDirectory`) zum Springen. Beim
    Scrollen blendet oben kurz ein, wo man ist.
  - Nachricht antippen → „Markieren": mehrere zu einer Szene zusammenfügen, einer
    bestehenden zuordnen, lösen oder auf einen anderen Tag legen. Bereich: am
    Rechner Umschalt-Klick auf erste und letzte Nachricht, am Handy „Bereich".
  - „Leave on read" in einer SMS-Szene beendet sie; am Chat steht dann „left on
    read". Nach Mitternacht (Uhrzeit springt vom Abend auf den Morgen) beginnt
    von selbst der nächste Inplay-Tag.
  - Außerhalb des Handys sind SMS-Szenen Szenen (`smsScenes` im Store, Ort „per
    SMS"): `SceneCard`/`SceneRow` in Szenenübersicht und Timeline, dort Filter
    „Art" (Szene · Anruf · SMS; die Szenenübersicht zeigt zunächst nur Szenen).
    In den Profilen (Charakter, Spieler*in) `SceneFilterList` mit Pills für Art
    und Status. Im Dashboard eine `ChatRow` je Strang (jede
    aktive Szene mit ihrem Titel, die losen Nachrichten als „Chat mit …").
  - **Gruppenchats** (ab drei Beteiligten): „Neue SMS" mit mehreren
    Empfänger*innen, Name optional (sonst die Vornamen, `chatName`). Fremde
    Blasen tragen Vorname und Avatar wie beim Mitlesen. ⋯ → „Gruppe bearbeiten"
    (Name, Person hinzufügen). Je Zusammensetzung gibt es einen Chat.
  - Chat-Liste: eine Zeile je Person, nie mit Vorschau des Texts (Spoiler) und
    ohne Szenentitel: „Neue Nachricht" bzw. „Zuletzt: …".
  - Gelöschte Charaktere: Chats bleiben bestehen, der Name steht durchgestrichen
    (`ChatNameText`, `GONE_CLASS` – wie in den Szenen). Statist*innen haben kein
    Handy (`hasPhone`).
- **Captic ist optional** (An/Aus-Schalter in `PhoneSettings`); das Profil wird
  in der App auf dem Handy bearbeitet.
- **Telefon** (`/handy/telefon` Anrufliste, `/handy/kontakte` Kontakte; im Dock, „Neuer
  Anruf" im Seitenmenü führt zu den Kontakten): Anrufliste und Kontakte als Reiter unten. Aus den Kontakten:
  „anklingeln" (Inplay-Datum + Uhrzeit Pflicht) oder „Telefonszene erstellen".
  Ein eingehender Anruf liegt als Karte über dem Startbildschirm
  (`IncomingCall`, Annehmen/Ablehnen); nach dem Annehmen wird nach einer Szene
  gefragt. Angenommene Anrufe mit Szene verlinken aus der Anrufliste dorthin.
- **Telefonszenen** sind normale Szenen (Zusammenfassung, Timeline, Plots):
  Häkchen „Telefonat" im Neue-Szene-Formular bzw. beim Bearbeiten – dann ohne
  Gegend/Ort (`location_area: "phone"`, Ort „am Telefon" mit Handy-Icon in der
  Orts-Bubble) und ohne eigenen Titel „A & B on the phone". Vom Handy aus
  (Anruf-Dialog, nach dem Annehmen) entsteht die Szene direkt, nur mit
  optionalem Titel (`useCreatePhoneScene`).
- **Buttons im Handy:** Dialoge und Formulare nutzen die normalen Buttons des
  Design-Systems (`rounded-md`, Primär-Aktion `bg-accent/90 text-black`). Runde,
  farbige Knöpfe nur dort, wo das Handy selbst simuliert wird (Annehmen/Ablehnen,
  Senden, Dock).
- **Kontakte** (`ContactList`): oben die „Favoriten" (nur von Hand gesetzt, ohne
  farbige Hinterlegung), darunter alphabetisch die
  relevanten Kontakte – wer schon Kontakt hatte (Szene, Chat, Anruf, eigener
  Kontakt-Eintrag) oder von Hand als relevant markiert ist. Rechtsklick bzw.
  langes Drücken auf einen Kontakt setzt Favorit und „relevant". Die Pill neben
  dem Suchfeld schaltet zwischen „Relevante" und „Alle"; die Suche findet immer
  alle. Je Kontakt: anrufen
  (Zeile), Nachricht schreiben, bearbeiten. Jeder Kontakt lässt sich je Handy
  umbenennen und mit Foto versehen: Der Name gilt überall auf diesem Handy
  (`contactName`/`chatTitle(…, owner)`), das Foto nur bei Kontakten und Anrufen
  (`ContactAvatar`) – im Messenger immer `PhoneAvatar`.
- **Profilbilder im Handy** führen per Klick immer aufs Charakterprofil
  (`PhoneAvatar`/`ContactAvatar`; `link={false}` nur für reine Anzeige).
- **Dashboard** nennt Charaktere immer mit echtem Namen, nie mit Kontaktnamen.
- **Langes Drücken** ersetzt am Handy den Rechtsklick (`useLongPress`).
- **Handy wechseln:** Das Aufklappmenü zeigt nur Vornamen und je Handy einen
  orangen Zähler, wenn dort etwas Neues wartet (Punkt an der Taste, wenn es ein
  anderes Handy betrifft).
- **Anrufliste:** Oben die Favoriten als Schnellwahl (Profilbild + Name, Tipp
  öffnet den Anruf-Dialog). Abgelehnte und verpasste (eingehend, vom Anrufenden
  abgebrochen) Anrufe stehen rot. Der Anruf-Dialog schlägt Datum und Uhrzeit vor:
  5 Minuten nach der letzten Nachricht des Charakters (`suggestCallTime`).
  Rechtsklick auf einen Eintrag: „Anruf abbrechen" (eigener,
  klingelnder) und „Aus der Anrufliste löschen" (nur auf diesem Handy).
- **Andere Handys** (`/handy/andere`, „👀" in der Leiste über dem Gerät):
  immer aus Sicht des Handys, das ich gerade in der Hand habe. Oben der
  Zurück-Link mit Namen („‹ Alexanders Handy"), neben dem Titel bei mehreren
  Charakteren der Chip „aus Sicht von …" ▾ (`OwnerPicker`, derselbe wie in der
  Leiste über dem Gerät). Oben nach Relevanz für diesen Charakter sortiert: zuerst
  Favoriten dieses Handys, dann wer mit ihm schreibt oder telefoniert (zuletzt
  aktiv vorn), dann gemeinsame Szenen (nach Anzahl), dann sonst unter „Relevante"
  (von Hand hinzugefügt oder mit eigenem Kontakt-Eintrag), dann „neu dabei"
  (letzte 14 Tage). Alle übrigen stehen
  alphabetisch darunter im eingeklappten „Weitere · 5" (Stil wie die aufklappbaren
  Abschnitte der Karte: ›, Großbuchstaben, grau). Der Seitentitel „andere handys."
  steht in der Schrift einer Abschnitts-Überschrift, aber weiß mit orangem Punkt. Wer in diesem Handy aus „Relevante" entfernt wurde
  (`not_relevant`), rutscht zu den übrigen (außer Favoriten). Kacheln zeigen das
  Kontaktfoto und den Kontaktnamen dieses Handys (`ContactAvatar`,
  `contactShortName`; sonst Profilbild und Vorname, mittig; die Suche findet
  beide Namen), darunter das Datum der letzten Interaktion mit dem
  gewählten Handy-Charakter (SMS, Anruf oder Post in einer gemeinsamen Szene;
  ohne Interaktion keine Zeile). Die eigenen
  anderen Charaktere stehen mit in der Liste (nur das gerade gewählte Handy
  fehlt); bei ihnen führt „Dieses Handy nehmen" direkt auf ihr Handy. Die Suche
  zeigt alle Treffer in einer Liste (Relevante zuerst). Ein Handy öffnet groß als
  `PhonePreview`, senkrecht mittig, mit gleichem Abstand (`gap-4`) zwischen Kopf,
  Gerät, Buttons und „Schließen". Über dem Gerät nur „Handy von …" (Name führt
  aufs Profil) und „3 / 8"; ‹ › stehen links und rechts neben dem Gerät, am
  Handy-Bildschirm klein neben dem Zähler (auch Pfeiltasten) und blättern durch die Liste, aus
  der es geöffnet wurde. Unter dem Gerät die normalen Buttons (`btn`): „SMS schreiben"
  (`SMS_TO_KEY`) und „Anrufen" (`CALL_TO_KEY` öffnet den Anruf-Dialog) aus dem
  eigenen Handy. Kein eigener Captic-Knopf – Captic öffnet man über die App im Gerät.
- **Handy im Charakterprofil** (Reiter „Handy", `PhonePreview`): Look,
  Startbildschirm, Anrufliste und Kontaktliste nur zum Ansehen (`PhoneFrame preview`,
  `PhoneHome readOnly`) – nichts ist bearbeitbar, nur Telefonszenen sind verlinkt.
- **Eingehender Anruf zuerst:** „Handy" im Seitenmenü öffnet das Handy des
  gerade angerufenen Charakters, die Anruf-Karte liegt über dem Startbildschirm.
  „Später reagieren" (nur Text) stellt sie zurück – der Anruf klingelt weiter und
  bleibt in der Telefon-App erreichbar. Einen eigenen klingelnden Anruf bricht
  man per Rechtsklick in der Anrufliste ab („abgebrochen").
- **Handy folgt dem Chat:** Öffnet man den Chat eines anderen eigenen Charakters,
  wechselt das Handy dauerhaft zu ihm.
- **Klingeln:** alles, was einen eingehenden Anruf meldet (Dashboard-Zeile,
  Banner im Display, Zähler im Menü, Telefon-App), vibriert mit `.phone-ring`
  (globals.css).
- **Gelesen/ungelesen:** Das Handy-Icon der `ChatRow` ist orange bei neuen
  Nachrichten und grau, sobald der Chat geöffnet wurde (wie das Streichholz).
- **Nachrichtentext ist markier- und kopierbar** – die Blase ist deshalb kein
  `<button>`; ist Text markiert, öffnen weder Klick noch Rechtsklick das Blatt.
- **Burner Phone:** altes Tastenhandy, nur SMS (kein Captic, keine Apps, keine
  GIFs/Fotos). Das Display stellt per `.phone-burner` (globals.css) die
  Farb-Tokens auf Graustufen um, darüber liegt ein grünes LCD-Overlay – im
  Burner-Display deshalb keine festen Farben verwenden.
- **Startbildschirm** (`/handy`): kein Datum, nur Apps. Angedeutete Apps sind
  reine Deko (`AppIcon` ohne Link) – Ausnahmen „Einstellungen", die in die
  Charakter-Einstellungen führt, sowie „Notizen" und „Fotos" (siehe unten); echte Apps (Telefon, Nachrichten, Captic)
  stehen im Dock. Die Home-Leiste unten (bzw. der
  Home-Button des alten Modells) führt immer dorthin zurück. Auf dem eigenen
  Handy lassen sich die Apps per Ziehen umsortieren (`phone.app_order`, neu
  gewählte Apps landen hinten). Ohne eigene Reihenfolge stehen Einstellungen,
  Notizen und Fotos vorne, dann die Deko-Apps, dann gewählte und eigene. „Im Spiel versteckt" (Knopf mit durchgestrichenem Auge in jeder gewählten
  App-Pille der Handy-Einstellungen, keine eigene Liste; `phone.secret_apps`) heißt nur: der Charakter hat die App versteckt. Alle
  Spieler*innen sehen sie weiter, auch bei fremden Handys – abgedunkelt mit
  durchgestrichenem Auge unten rechts (`AppIcon secret`).
- **Sortieren per Ziehen** (`useDragSort`, `lib/useDragSort.ts`): Startbildschirm-Apps,
  Notizen und Fotos. Maus: festhalten und ziehen, ein einfacher Klick öffnet
  weiterhin. Touch: kurz halten (350 ms), bis sich das Element hebt, dann ziehen –
  normales Wischen scrollt. Das gezogene Element folgt dem Finger, die anderen
  rücken live nach; gespeichert wird einmal beim Loslassen. „Ordnen" mit Pfeilen
  bleibt als Alternative (und zum Löschen).
- **Notizen** (`/handy/notizen`, `phone.notes`): Liste mit Titel und erster
  Zeile, Stift oben rechts legt eine neue an, Antippen öffnet sie zum Schreiben
  (gespeichert wird laufend beim Tippen, leere Notizen verschwinden) – kein
  zweiter „Neue Notiz"-Knopf unter der Liste. Löschen: Mülleimer in der offenen Notiz oder „Ordnen"
  (↑ ↓ verschieben, ✕ löschen), immer mit `ConfirmDialog`.
- **Fotos** (`/handy/fotos`, `phone.photos`): Dreier-Raster, Plus oben rechts lädt
  mehrere auf einmal hoch (`PHOTOS_PER_UPLOAD`, insgesamt `PHOTOS_MAX`, neueste
  vorne); Strg+V / Cmd+V fügt Bilder aus der Zwischenablage ein (Hinweis nur im leeren Album und als Tooltip am Plus, keine Textzeile unter den Fotos). Antippen öffnet die Großansicht im Display mit ‹ ›, Zähler und
  Bildunterschrift; Mülleimer oben rechts löscht. „Ordnen": ‹ › verschieben,
  ✕ löschen (beides mit `ConfirmDialog`).
  Beides liegt im Handy des Charakters (`characters.phone`) – keine eigene Tabelle.
  Das Fotos-Icon auf dem Startbildschirm zeigt das neueste Foto. Fremde Handys
  (`PhonePreview`: Charakterprofil, „Andere Handys") zeigen Notizen und Fotos
  zum Ansehen, ohne Bearbeiten, ebenso die Anrufliste: Einträge führen zur Szene
  bzw. öffnen die Mailbox-Nachricht (für alle lesbar).
- **Captic** (`/handy/captic`, `components/phone/captic/`, `lib/captic.ts`):
  fiktives Foto-Netzwerk, immer aus Sicht des Charakters, dessen Handy man in der
  Hand hat. Leiste unten: Feed · Entdecken · Neuer Beitrag · Mein Profil; die
  Ansichten liegen als Stapel übereinander (Pfeil oben links = eine zurück).
  - **Feed:** oben die Story-Zeile (eigene Story mit Plus, dann gefolgte Profile
    mit Story), darunter eigene Beiträge und die der gefolgten Profile – sonst
    niemand.
  - **Avatare in Captic** immer `CapticAvatar` (eigenes Captic-Profilbild, sonst
    Handy-, sonst Charakterbild; änderbar unter „Profil bearbeiten"). Hat der
    Charakter eine Story, liegt überall ein Ring darum: orange und langsam
    pulsierend, bis man sie angesehen hat, danach grau. Ein Klick auf einen
    Avatar mit Ring öffnet die Story (auch das kleine Bild am Kommentar); der
    Name daneben führt aufs Captic-Profil.
  - **Stories** (`CapticStories.tsx`): Klick aufs Profilbild (Story-Zeile oder
    Profil) zeigt sie bildschirmfüllend im Display (links antippen = zurück,
    sonst weiter, läuft von selbst); der Text steht als dunkle Glas-Blase über
    dem Bild. Anlegen über das eigene Profilbild mit kleinem Plus
    (`OwnStoryAvatar`) – in der Story-Zeile und im eigenen Profil.
  - **Aktivitäten** (Glocke oben rechts): neue Likes, Kommentare, Follower,
    Verlinkungen, Markierungen und Kommentar-Likes (`captic_events`). Neues zeigt sich als oranger Zähler an Glocke, Captic-App,
    Handy-Wechsel und „Handy" im Menü sowie im Dashboard als „Neue Aktivität auf
    Captic" je Charakter. Der Dashboard-Hinweis verschwindet beim Öffnen der
    Aktivitäten; ungelesen (Punkt, Zähler) bleibt ein Eintrag, bis er angeklickt
    wurde oder „Alle gelesen" gedrückt ist (`read_marks`). Eigene Aktionen
    zählen nie.
  - **Verlinkungen** (`CapticMentions.tsx`): „@nutzername" in Bildunterschrift und
    Kommentar führt aufs Profil. Beim Tippen von „@" kommen Vorschläge (Nutzer-
    oder Charaktername); ein getippter Charaktername wird beim Abschicken in den
    Nutzernamen umgewandelt. Wer verlinkt wird, bekommt eine Aktivität.
  - **Markierungen auf dem Bild** (`tags` am Beitrag, Lage als Anteil 0–1): beim
    Posten/Bearbeiten „Personen markieren" → Stelle antippen → Profil wählen.
    Am Beitrag erscheinen die Namen beim Hovern, auf Touch-Geräten über das
    Personen-Zeichen unten links (`TagLayer`); der Name führt aufs Profil. Wer
    markiert wird, bekommt eine Aktivität.
  - **Kommentare liken:** kleines Herz rechts am Kommentar (Captic-Pink, Zahl
    davor); die Person, die kommentiert hat, bekommt eine Aktivität.
  - **Doppelklick** bzw. doppeltes Antippen auf das Bild liket (Herz ploppt auf).
  - **Profil:** Beiträge im Dreier-Raster (quadratisch; Videos/GIFs als Standbild
    mit Zeichen). Eigenes Profil: „Profil bearbeiten" (Nutzername, Bio, Follower-
    und Gefolgt-Zahl frei wählbar – leer zählt, wer in der App wirklich folgt).
    Zahlen versteht `parseCount` auch als „3,4k", „12 Tsd." oder „1,2 Mio";
    angezeigt werden sie wie beim Vorbild, immer abgerundet (`formatCount`:
    „999", „3,4k", „125k", „1,2 Mio.").
    Neue Beiträge nur über das Plus in der Leiste unten.
    Fremdes Profil: „Folgen" (Captic-Pink) / „Gefolgt" (grau).
  - **Beitrag** (`CapticPostCard`): Bild, GIF oder kurzes Video (läuft stumm los,
    Antippen schaltet den Ton), Bildunterschrift, Like-Zahl (frei gesetzt + Herzen
    anderer Charaktere), optionales Inplay-Datum, Kommentare mit Emojis. Im Feed
    die letzten zwei Kommentare, alle in der Einzelansicht. Bearbeiten/Löschen
    über ⋯ als Blatt von unten (eigene Beiträge; Admins: alle).
  - **Neuer Beitrag** (`CapticCompose`): Fotos werden mit `CropDialog`
    zugeschnitten (Formate Quadrat/4:5/Quer) und nur der Ausschnitt hochgeladen;
    GIFs per Datei oder GIF-Suche. Video-Upload ist wegen des Speicherplatzes
    abgeschaltet (`VIDEO_UPLOAD` in `CapticCompose`).
  - **Ortsangabe:** optionales Feld „Ort" beim Beitrag (frei, mit Vorschlägen aus
    den Orten der Welt); steht klein unter dem Nutzernamen über dem Bild.
  - **Privates Profil:** Schalter unter „Profil bearbeiten". Beiträge, Stories
    und Highlights sehen dann nur Follower und die eigene Spielerin
    (`canSeeCaptic`); alle anderen sehen Kopf und Hinweis „Dieses Profil ist
    privat", am Avatar liegt kein Story-Ring. „Folgen" wird zu „Angefragt"
    (nochmal drücken zieht zurück); die Anfrage steht oben in den Aktivitäten mit
    „Annehmen" (Akzentfarbe) / „Ablehnen" (grau). Wer schon folgt, bleibt Follower;
    wird das Profil wieder öffentlich, gelten offene Anfragen als angenommen.
  - **Story-Highlights** (`CapticHighlights.tsx`, Tabelle `captic_highlights`):
    Kreise unter der Bio (im eigenen Profil mit „Neu" davor), öffnen den
    Story-Viewer; dort führt der Stift ins Bearbeiten (Name, Titelbild, Stories
    mit optionalem Inplay-Datum, Löschen). Die Stories liegen als Kopie im
    Highlight und bleiben, auch wenn die Story gelöscht wird.
  - Captic-Pink (`CAPTIC_PINK`) nur für Herz, „Folgen" und „Posten".
- **Sprechblasen:** eigene rechts in `bg-accent text-black`, fremde links in
  `bg-bg-surface-2`; nur die letzte Blase einer Folge hat die spitze Ecke. Bis zu
  drei Emojis ohne Text stehen groß ohne Blase. Reaktionen hängen als kleine Pills
  unter der Blase.
- **Doppelklick** bzw. doppeltes Antippen auf eine eigene Nachricht öffnet direkt
  „Bearbeiten" (das Blatt nach einfachem Tippen kommt dafür eine Viertelsekunde
  später). In Captic öffnet Doppelklick auf Zahlen, Name oder Bio des eigenen
  Profils „Profil bearbeiten", auf die eigene Bildunterschrift „Bearbeiten".
- **Antippen oder Rechtsklick** auf eine Nachricht öffnet ein Blatt von unten
  (Reaktionen, Antworten, Kopieren, Bearbeiten, Löschen) – keine Hover-Menüs,
  damit es mobil gleich funktioniert. Bearbeiten und Löschen nur bei eigenen
  Nachrichten (Admins: alle).
- **Eingabe:** immer `Composer`; Emoji-, GIF- und Plus-Feld klappen darunter auf
  wie eine Tastatur. Eingabefelder im Handy haben mobil `text-[16px]` (sonst zoomt
  iOS hinein).
- **Zeit:** nie die echte. Jeder Chat beginnt mit einem Tagestrenner
  (Inplay-Datum, Pflicht bei „Neue SMS"; weitere über Plus → „Inplay-Datum").
  Jede Nachricht trägt eine Inplay-Uhrzeit, automatisch geschätzt: letzte fremde
  Nachricht lesen + kurze Pause + eigene tippen (`estimateReplyTime`), wächst beim
  Tippen mit. Die Sekunden laufen über den ganzen Verlauf weiter, so schieben
  auch viele kurze Nachrichten die Uhr (etwa drei kurze pro Minute); eine von
  Hand gesetzte Uhrzeit ist der neue Ausgangspunkt. Über dem Eingabefeld steht sie eingeklappt als kleiner Chip
  („🕐 23:42 · auto"); aufgeklappt lässt sie sich per Zeitfeld oder
  +1/+3/+9/+24 von Hand setzen, „✨ Automatisch" schaltet zurück.

## Alter

Im Profil und in den Listen (Charaktere, Spieler*innen, Beziehungen) steht das
Alter am Datum der neuesten Szene des Charakters (ohne AU-Szenen und Entwürfe,
`useCurrentAge`); ohne Szene am festen Stichtag `DEFAULT_AGE_DATE`. In einer
Szene gilt wie bisher deren eigenes Datum.

## Detailseiten (Szene, Charakter, Ort)

- Aktions-Buttons („Bearbeiten") rechts **über** der Trennlinie; die Seite zeichnet
  die Linie selbst (`ownsDivider` in `components/AppShell.tsx`).
- Button-Stil: `rounded-md border border-border-subtle bg-white/[0.04] px-3 py-1.5
  text-[0.8125rem]`; Primär-Aktion `bg-accent/90 text-black`.
- Abschnitte mit `font-display lowercase text-[1.625rem] text-accent` überschreiben;
  leere Abschnitte ausblenden statt Platzhaltertext zu zeigen.
- **Fakten** („facts.", „looks.", Steckbrief der Karte): immer `Facts` + `FactRow`
  aus `components/Facts.tsx` – graues Label fett in Großbuchstaben (`0.75rem`) samt
  Doppelpunkt, Wert daneben (`0.875rem`), lange Werte brechen um. Nie eigene
  `<dl>`-Klassen schreiben. Keine eckigen Tags.
- **Leere Reiter werden nicht angezeigt** (global): Steckt hinter einem Reiter (noch)
  nichts, weil nichts ausgefüllt oder vorhanden ist, gibt es ihn nicht – im
  Charakterprofil (Scenes, Relations, Character, Looks, Biography, Family Tree,
  Pockets), im Spieler*innen-Profil (About, Characters, Scenes), in der
  Charakterübersicht, der Szenenübersicht und den Nachrichten am Handy. Bleibt nur
  ein Reiter, entfällt die Leiste; ist der gewählte Reiter weg, gilt der erste
  vorhandene. Neue Reiter prüfen vorher, ob sie Inhalt haben (siehe
  `hasCharacterContent`/`hasLooksContent` im Charakterprofil). „Neu anlegen"-Knöpfe
  hängen nicht an einem ausgeblendeten Reiter. Im Spieler*innen-Profil stehen unter
  den Reitern keine Überschriften.
- **Tabs:** runde Pills wie in der Szenen-Übersicht (aktiv `bg-accent text-black`).
  Reiter-Reihen: `flex flex-wrap gap-x-1.5 gap-y-2.5` – brechen sie (mobil) um,
  stehen die Zeilen etwas weiter auseinander als die Pills nebeneinander.
- **Suche in der Szene:** Lupen-Button ganz rechts neben den Aktions-Buttons im
  Szenenkopf (gleiche Größe wie die Glocke); beim Klick klappt er animiert zu einem
  Suchfeld auf, leer und ohne Fokus wieder zu. Sucht in allen Posts der Szene, auch auf anderen Seiten; die
  Trefferleiste über den Posts (Pfeile, Schließen) ist dieselbe wie nach einem Treffer
  aus der Szenen-Übersicht. Markiert wird mit `highlightTerm` (lib/highlight.ts).
- **Personen-Karten** („characters & npcs." am Ort): `CharacterBubble` +
  Faktenzeile als reiner Text mit Punkten (Alter · Beruf · Beziehung), Buttons
  rechts oben, Erläuterung darunter.
- **Relations im Charakterprofil:** gleiche Karte, aber statt der Bubble links ein
  eckiger Avatar (`h-20 w-20 rounded-md object-cover`), daneben Name, Faktenzeile,
  Buttons und Erläuterung.
- **Charakterprofil:** Kein Avatar und kein Usertag; oben das eigene Header-Bild.
  Das Pinterest-Board steht im Reiter „Moodboard".

## Admin (Einstellungen → Admin)

- **Nur für Admins**, als Reiter neben „Mein Profil" usw. (`components/admin/`).
  Alles in aufklappbaren Abschnitten (`Collapsible`): Spieler*innen &
  Freischaltungen · Main Characters · Supporting Characters · Statist*innen ·
  Orte · Szenen & Plots · Handy-Apps · Design · Papierkorb; oben eine
  Zahlenübersicht. Lange Listen sind noch einmal eingeklappt (Szenen, Plots).
  Szenen zeigen ihre Charaktere und lassen sich beenden, wieder aktivieren und
  löschen; bei Plots sind Name und Filter (Charaktere, Spieler*innen, Gegend, AU)
  änderbar. Löschen-Knöpfe heißen „Löschen", nicht „✕".
- **Einstellungen**, Reiter in dieser Reihenfolge: Meine Charaktere · Darstellung ·
  Meine Daten (Avatar, Username, Konto; Knopf „Zum Profil") · Admin.
- **Fremde Charakterprofile bearbeiten Admins nur hier**, nicht im Profil:
  `canEditCharacter` kennt keine Admin-Ausnahme mehr. In der Verwaltung öffnet
  „Profil", „Grunddaten", „Handy" und „Besitz & Stufe" je Charakter dieselben
  Formulare wie in den eigenen Einstellungen.
- **Design** (`app_settings`, Zeile `app`, SQL: `supabase/schema-app-settings.sql`,
  schreiben nur Admins): der Standard-Farbmodus der App (dunkel/hell) und je Stil
  (dunkel/hell) ein Standard-Banner (`appSettings.standardHeader`, gilt überall
  ohne eigenes Bild) und ein Header-Bild pro Seite, inkl. Ausschnitt-Regler. Eigene
  Header von Szenen, Orten, Charakteren und Spieler*innen haben Vorrang.
  Ein neues Bild im Standard-Banner-Feld ist erst ein Entwurf
  (`standardHeaderDraft`, zum Ausprobieren von Bild und Ausschnitt); erst
  „Überschreiben…" übernimmt es nach Nachfrage (`ConfirmDialog`) und entfernt die
  Seiten-Bilder des Stils. Eigene Banner von Szenen, Profilen, Dashboards und
  Orten bleiben immer erhalten. Keine
  Farbauswahl: Die Akzentfarbe gehört zum jeweiligen Stil.
- **Konto löschen** (SQL: `supabase/schema-delete-player.sql`): eigenes Konto unter
  Mein Profil (Passwort zur Bestätigung), das anderer unter Admin → Spieler*innen.
  Hat die Person **nichts erstellt** (keine Charaktere, Orte, Plots, Chats),
  verschwindet sie ohne Spur. Sonst bleibt eine **Hülle** (`players.deleted_at`): Login
  und Profil sind weg, nur der Username bleibt; Charaktere, Szenen und Posts bleiben
  bestehen. Admins entfernen unter „Gelöschte Konten" **alle Spuren** (Charaktere mit
  Posts, Zitaten, Chats, Anrufen und die Hülle) mit `purge_player`. Der letzte Admin ist
  geschützt.
- **Gelöschte Charaktere** (Papierkorb): Wer einen Charakter löscht, legt ihn in den
  Papierkorb. Er verschwindet aus Listen, Szenen-Auswahl und Handy, bleibt aber in
  Szenen und Posts mit durchgestrichenem Namen stehen (gleiche Kennzeichnung wie bei
  gelöschten Konten, siehe unten) und lässt sich nicht mehr bearbeiten. **Den
  Papierkorb sehen nur Admins** (Einstellungen → Admin → Papierkorb): Sie stellen
  wieder her oder löschen endgültig. Spieler*innen sehen ihn nicht.
- **Gelöschte Konten in der Oberfläche:** `players` (Store) enthält nur aktive
  Spieler*innen, `deletedPlayers` die Hüllen, `player(id)` findet beide. Name der
  Spieler*in ausgegraut ohne Pilltag und Link (`GONE_PLAYER_CLASS`, überall wo ein
  `Bubble` mit Username stünde: Profil-Footer, Charakterkarten, Szenenkarten);
  Charaktername durchgestrichen und abgeschwächt (`GONE_CLASS`, `useCharacterGone`; gilt auch
  für Charaktere im Papierkorb):
  im Seitentitel (`deleted` in `PageMeta`), in `CharacterBubble`, in der
  Szenen-Charakterkarte und in der Charakterübersicht. Es gibt kein Spieler*innen-Profil
  mehr, nur die Charakterprofile. Main Characters gelten als gelöscht, wenn ihre
  Besitzer*in weg ist, Supporting Characters erst, wenn alle Zugeordneten weg sind,
  Statist*innen nie (`ownerGone`).
- Gefährliche Aktionen (sperren, Admin entziehen, löschen, Stufe ändern)
  fragen immer per `ConfirmDialog` nach.
- **Alter Egos** (Seitenleiste) zeigen auch zugeordnete Supporting Characters, mit
  kleinem „SC"-Tag.

## Farbmodi (dunkel / hell)

- **Dunkel** ist der Standard und das Design, auf dem alles andere in dieser Datei
  beruht. **Hell** ist ein zweiter Stil mit Creme-Tönen und sandigem Orange (nach dem
  Vorbild klassischer Foren); Schrift, Abstände, Radien und alle Bausteine bleiben
  gleich. Es gibt nur diese zwei Modi.
- **Umschalten** per `data-theme="light"` am `<html>` (siehe `lib/theme.tsx`,
  `ThemeProvider`, `useTheme`): wer in Einstellungen → Darstellung selbst gewählt hat
  (pro Gerät), behält das; sonst gilt der Standard aus Admin → Design. Ein Skript im
  Layout setzt den Modus vor dem ersten Zeichnen.
- **Farben nur über Tokens** (`globals.css`, Block `html[data-theme="light"]`):
  `--bg-primary #fbf5ea`, `--bg-sidebar #dcd8c6`, `--bg-surface #f1ebdd`,
  `--bg-surface-2 #e7dfcc`, Text `#17140f`, `--accent #e8a95a`. Neue Komponenten
  nutzen weiter `bg-bg-surface`, `text-text-primary`, `border-border-subtle`,
  `bg-accent` usw. und funktionieren dann in beiden Modi. Weiße Überlagerungen
  (`bg-white/[0.04]`, `border-white/20`, `hover:bg-white/[0.08]`) sind erlaubt: Im
  hellen Stil ist `--color-white` dunkel getönt. Schwarze Schrift auf `bg-accent` bleibt.
- **Akzent als Schrift** (`text-accent`, `hover:text-accent`) nutzt im hellen Stil
  `--accent-ink` (kräftigeres Orange), weil das helle Orange auf Creme zu blass wäre.
- **Header** je Stil: Ohne eigenes Bild gilt der Standard-Banner der Admins
  (`fallbackHeader`), ohne den `standardHeader(segment, modus)` – das
  gemeinsame Standardbild `public/headers/standard.webp` mit je Stil und Seite
  eigenem Ausschnitt (nur für unbekannte Seiten noch die generierte Vorlage);
  Admins hinterlegen je Stil eigene Bilder.
- **Texteditoren für gestaltete Seiten** (Profiltexte von Charakteren und
  Spieler*innen, Timeline, Relations, Ortsbeschreibung, Bezirksbeschreibung,
  Info-Seiten): immer `RichEditor` (components/RichEditor.tsx) mit derselben Leiste
  wie der Post-Editor (fett, kursiv, unterstrichen, größer, kleiner), nie ein
  nacktes `<textarea>`. Die Leiste selbst ist `FormatBar` (auch im Post-Editor:
  Antworten, Post bearbeiten, erster Post). „Größer/Kleiner" ändern die Schrift je
  Klick um ein Zehntel der Grundgröße (`stepFontSize`, lib/editor.ts), relativ zur
  aktuellen Größe der Auswahl. Ohne Speichern-Knopf `CommitRichEditor` (speichert beim
  Verlassen). Angezeigt wird mit `RichText`; für Tooltips, Suche, Zähler und
  gekürzte Vorschauen `plainText()` (lib/html.ts). Der Editor steht nie in einem
  `<label>` (ein Klick auf die Beschriftung würde sonst „Fett" auslösen).
- **Info-Seiten** (`appSettings.infoPages`, lib/info.ts): Admins legen sie in der
  Info-Übersicht an („Neue Seite") und bearbeiten sie auf der Seite selbst
  (Titel, Icon, Kurztext der Karte, Inhalt als Text/HTML über `RichText`,
  Reihenfolge, Löschen). Eine Route für alle: `app/info/[slug]`.
- **Hintergrund der Seiten** je Stil (`appSettings.background`, Admin → Design):
  eigenes Bild und Deckkraft. Er liegt als feste Ebene `body::before` hinter dem
  Inhalt (`--page-bg`, `--page-bg-opacity`, gesetzt von `PageBackground` in der
  AppShell); Standard ist dunkel das Wellenbild, hell kein Bild. Szenen, Charakter- und
  Spieler*innen-Profile ohne eigenes Bild zeigen den aktuellen Header ihrer Rubrik
  (`defaultHeader(appSettings, "szenen" | "charaktere" | "spieler", modus)`), auch
  in den Vorschauen beim Anlegen und Bearbeiten.
- Bewusst dunkel bleiben die Grafiken: Karte (`EdenMap`) und Handy-Gehäuse.
