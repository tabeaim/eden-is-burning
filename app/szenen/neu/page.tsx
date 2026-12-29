"use client";

import { ScriptEditor } from "@/components/Script";
import { serializeScript, type ScriptLine } from "@/lib/script";
import { RichEditor } from "@/components/RichEditor";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { tierOf } from "@/lib/characters";
import { Toggle } from "@/components/Toggle";
import { LocationField, locationComplete } from "@/components/LocationField";
import { PageHeader } from "@/components/PageHeader";
import { CharacterPicker } from "@/components/CharacterPicker";
import { SceneHeaderField } from "@/components/SceneHeaderField";
import { AuNameField, auNames } from "@/components/AuNameField";
import { DatePicker } from "@/components/DatePicker";
import { PHONE_AREA, PHONE_LOCATION, phoneSceneTitle } from "@/lib/phone";
import { Icon } from "@/components/Icon";


// Pflichtfeld-Stern
function Req() {
  return <span className="text-accent">*</span>;
}

export default function NewScenePage() {
  const router = useRouter();
  const {
    addScene,
    addLocation,
    addPost,
    saveDraft,
    character,
    characters,
    npcs,
    scenes,
    currentPlayer,
    charactersOf,
    myNpcs,
    updateScene,
    addChapter,
    storyOf,
    chaptersOf,
    chaptersReady,
  } = useStore();
  // Telefonat statt Ort: keine Gegend/kein Ort nötig – die Szene spielt „am Telefon"
  const [phone, setPhone] = useState(false);

  const [title, setTitle] = useState("");
  // Die Gegend kommt vom gewählten Ort; nur bei einem neuen Ort wird sie abgefragt
  const [area, setArea] = useState("");
  const [locationName, setLocationName] = useState("");
  const [locationDescription, setLocationDescription] = useState("");
  const [locationCategory, setLocationCategory] = useState<string | null>(null);
  const [date, setDate] = useState("2021-11-23");
  const [time, setTime] = useState("");
  const [tw, setTw] = useState(false);
  const [au, setAu] = useState(false);
  const [auName, setAuName] = useState("");
  const [summary, setSummary] = useState("");
  const [headerUrl, setHeaderUrl] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  // Ohne eigenen Titel heißt ein Telefonat „A & B on the phone"
  const phoneTitle = phoneSceneTitle(
    selected.map((id) => character(id)).filter((c): c is NonNullable<typeof c> => !!c),
  );
  const [firstPost, setFirstPost] = useState("");
  const [firstCharId, setFirstCharId] = useState<string | null>(null);
  // Drehbuch-Format: Posts aus Regie- und Dialogzeilen statt Fließtext
  const [script, setScript] = useState(false);
  // Forum-Formatierung: Fließtext-Posts ohne Einzüge und Blocksatz
  const [forum, setForum] = useState(false);
  const [firstLines, setFirstLines] = useState<ScriptLine[]>([]);
  const firstContent = script ? serializeScript(firstLines) : firstPost.trim();

  // Zeitsprung (`?chapter=<Szene>`): die neue Szene wird das nächste Chapter
  // dieser Szene. Ort, Besetzung, AU usw. werden vorausgefüllt und lassen sich ändern.
  const [sourceId, setSourceId] = useState<string | null>(null);
  const source = chaptersReady ? scenes.find((s) => s.id === sourceId) : undefined;
  const sourceStory = storyOf(source);
  const nextChapter = sourceStory
    ? Math.max(0, ...chaptersOf(sourceStory.id).map((c) => c.chapter_no ?? 0)) + 1
    : 2;
  // vorheriges Chapter beim Erstellen abschließen
  const [closeSource, setCloseSource] = useState(true);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSourceId(new URLSearchParams(window.location.search).get("chapter"));
  }, []);
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (!source || prefilled) return;
    // einmalig vorausfüllen, sobald die Ausgangsszene geladen ist
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefilled(true);
    setPhone(source.location_area === PHONE_AREA);
    setArea(source.location_area);
    setLocationName(source.location_area === PHONE_AREA ? "" : source.location_name);
    setDate(source.inplay_date);
    setTw(source.trigger_warning);
    setAu(Boolean(source.au));
    setAuName(source.au_name ?? "");
    setScript(source.format === "script");
    setForum(Boolean(source.forum_format));
    setSelected(source.participant_ids);
  }, [source, prefilled]);

  // Eigene Charaktere: Main Characters und zugeordnete Supporting Characters –
  // beide dürfen eine Szene eröffnen
  const myChars = currentPlayer
    ? [...charactersOf(currentPlayer.id), ...myNpcs.filter((c) => tierOf(c) === "supporting")]
    : [];
  const myCharIds = new Set(myChars.map((c) => c.id));
  // Eigene Charaktere, die an dieser Szene teilnehmen (für den ersten Post)
  const eligibleFirst = myChars.filter((c) => selected.includes(c.id));
  const subtitle = phone ? "Eröffne ein Telefonat." : "Eröffne einen neuen Thread.";

  const firstChar =
    firstCharId && eligibleFirst.some((c) => c.id === firstCharId)
      ? firstCharId
      : eligibleFirst[0]?.id ?? null;

  // Pflicht: Titel, Ort, Datum, Beteiligte und der erste Post (als eigener Charakter)
  const valid =
    (phone
      ? date && selected.length > 0
      : title.trim() && locationComplete(area, locationName) && date && selected.length > 0) &&
    !!firstContent &&
    !!firstChar;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    create(false);
  }

  // `asDraft`: Der erste Post bleibt Entwurf – und mit ihm die ganze Szene. Sie
  // ist nur für mich sichtbar, bis ich den Post veröffentliche.
  function create(asDraft: boolean) {
    if (!valid || !firstChar) return;
    const loc = phone ? PHONE_LOCATION : locationName.trim();
    // Neuer Ort wird angelegt und ist durch diese Szene direkt "bespielt".
    if (!phone) addLocation(area, loc, locationDescription.trim() || null, locationCategory);
    const id = addScene({
      title: title.trim() || phoneTitle,
      location_area: phone ? PHONE_AREA : area,
      location_name: loc,
      inplay_date: date,
      inplay_time: time.trim(),
      status: "active",
      trigger_warning: tw,
      au,
      ...(au && auName.trim() ? { au_name: auName.trim() } : {}),
      participant_ids: selected,
      summary: summary.trim() || null,
      ...(headerUrl ? { header_url: headerUrl } : {}),
      ...(asDraft ? { draft: true } : {}),
      // nur mitschicken, wenn gewählt – die Spalte kommt mit schema-scene-format.sql
      ...(script ? { format: "script" as const } : {}),
      // ebenso (schema-scene-forum-format.sql)
      ...(forum ? { forum_format: true } : {}),
    });
    if (asDraft) saveDraft(id, firstChar, firstContent);
    else addPost(id, firstChar, firstContent);
    if (source) {
      addChapter(source.id, id);
      if (closeSource && source.status === "active") updateScene(source.id, { status: "closed" });
    }
    router.push(`/szenen/${id}`);
  }

  const field =
    "w-full bg-bg-primary border border-border-subtle rounded-md px-3 py-2 text-[0.875rem] text-text-primary outline-none focus:border-white/20";

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8">
      <PageHeader title={source ? "Neues Chapter" : "Neue Szene"} subtitle={source ? "Zeitsprung – die Geschichte geht weiter." : subtitle} width="max-w-6xl" />

      <form onSubmit={submit} className="flex flex-col gap-5 max-w-2xl">
        {source && (
          <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-bg-surface p-4 text-[0.875rem] text-text-secondary">
            <div className="flex items-start gap-2">
              <Icon name="book" size={16} className="mt-0.5 shrink-0 text-accent" />
              <span>
                Wird <span className="text-text-primary">Chapter {nextChapter}</span> von „
                {(sourceStory?.title ?? source.title).toLowerCase()}“
                {!sourceStory && (
                  <span className="text-text-tertiary">
                    {" "}– „{source.title.toLowerCase()}“ wird Chapter 1. Den Titel für alle Chapters kannst du danach in der Szene ändern.
                  </span>
                )}
                . Ort, Besetzung und AU sind übernommen und lassen sich ändern.
              </span>
            </div>
            {source.status === "active" && (
              <Toggle checked={closeSource} onChange={setCloseSource}>
                „{source.title.toLowerCase()}“ dabei abschließen
              </Toggle>
            )}
          </div>
        )}
        <SceneHeaderField value={headerUrl} onChange={setHeaderUrl} />

        <label className="text-[0.875rem] text-text-secondary">
          Titel {phone ? <span className="text-text-tertiary">(optional)</span> : <Req />}
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={phone ? phoneTitle : "z.B. Das Café und die Stille dazwischen"}
            className={`mt-1 ${field}`}
          />
        </label>

        <label className="text-[0.875rem] text-text-secondary">
          Zusammenfassung <span className="text-text-tertiary">(optional)</span>
          <input
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Worum geht es in dieser Szene?"
            className={`mt-1 ${field}`}
          />
        </label>

        <Toggle checked={phone} onChange={setPhone}>
          Telefonat – die Szene spielt am Telefon (kein Ort)
        </Toggle>

        <Toggle checked={script} onChange={setScript}>
          Drehbuch-Format
        </Toggle>

        <Toggle checked={forum} onChange={setForum}>
          Forum-Formatierung{" "}
          <span className="text-text-tertiary">– ohne Einzüge und Blocksatz; Standard der Szene, pro Post umschaltbar</span>
        </Toggle>

        {!phone && (
          <div className="text-[0.875rem] text-text-secondary">
            <div className="mb-1">
              Ort <Req />
            </div>
            <LocationField
              area={area}
              name={locationName}
              onChange={(a, n) => {
                setArea(a);
                setLocationName(n);
              }}
              description={locationDescription}
              onDescription={setLocationDescription}
              category={locationCategory}
              onCategory={setLocationCategory}
              nameRequired
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="text-[0.875rem] text-text-secondary">
            In-Game-Datum <Req />
            <DatePicker value={date} onChange={setDate} className="mt-1" />
          </div>
          <label className="text-[0.875rem] text-text-secondary">
            {phone ? "Uhrzeit" : "Tageszeit"}
            <input
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="Nachmittag"
              className={`mt-1 ${field}`}
            />
          </label>
        </div>

        <Toggle checked={tw} onChange={setTw}>
          Triggerwarnung anzeigen
        </Toggle>

        <Toggle checked={au} onChange={setAu}>
          <span className="italic">AU</span> – spielt in einem Alternate Universe (Nicht-Canon)
        </Toggle>
        {au && (
          <AuNameField value={auName} onChange={setAuName} names={auNames(scenes)} />
        )}

        <div>
          <div className="text-[0.875rem] text-text-secondary mb-2">
            Teilnehmende Charaktere <Req />{" "}
            <span className="text-text-tertiary">
              (Reihenfolge = Schreib-Reihenfolge)
            </span>
          </div>
          <CharacterPicker
            characters={[...characters, ...npcs]}
            selected={selected}
            onChange={setSelected}
            myCharIds={myCharIds}
          />
        </div>

        {/* Erster Post (Pflicht) – braucht einen eigenen Charakter in der Szene */}
        {eligibleFirst.length === 0 ? (
          <div className="text-[0.875rem] text-text-secondary">
            Erster Post <Req />
            <p className="mt-1 text-text-tertiary">
              Wähle oben einen eigenen Charakter aus, um den ersten Post zu schreiben.
            </p>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between text-[0.875rem] text-text-secondary mb-2">
              <span>
                Erster Post <Req />
              </span>
              {eligibleFirst.length > 1 && (
                <select
                  value={firstChar ?? ""}
                  onChange={(e) => {
                    // Dialogzeilen des bisherigen Charakters wechseln mit
                    setFirstLines((ls) =>
                      ls.map((l) => (l.k === "line" && l.who === firstChar ? { ...l, who: e.target.value } : l)),
                    );
                    setFirstCharId(e.target.value);
                  }}
                  className="bg-bg-primary border border-border-subtle rounded-md px-2 py-1 text-[0.8125rem] text-text-primary outline-none focus:border-white/20"
                >
                  {eligibleFirst.map((c) => (
                    <option key={c.id} value={c.id} className="bg-bg-surface">
                      als {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {script ? (
              <ScriptEditor
                lines={firstLines}
                onChange={setFirstLines}
                self={firstChar ? character(firstChar) : undefined}
                mine={myChars}
              />
            ) : (
              <RichEditor
                value={firstPost}
                onChange={setFirstPost}
                placeholder="Schreibe den ersten Post…"
                minHeight="min-h-[8rem]"
              />
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          {/* Abbrechen: zurück zur vorigen Ansicht (beim Chapter zur Ausgangsszene) */}
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) router.back();
              else router.push(source ? `/szenen/${source.id}` : "/szenen");
            }}
            className="mr-auto px-2 text-[0.8125rem] text-text-tertiary hover:text-text-primary"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={() => create(true)}
            disabled={!valid}
            title="Die Szene bleibt ein Entwurf und ist nur für dich sichtbar, bis du den ersten Post veröffentlichst"
            className="rounded-md border border-border-subtle px-4 py-2 text-[0.8125rem] text-text-secondary hover:text-text-primary disabled:opacity-40"
          >
            Als Entwurf speichern
          </button>
          <button
            type="submit"
            disabled={!valid}
            className="rounded-md bg-white/[0.1] hover:bg-white/[0.16] disabled:opacity-40 border border-border-subtle px-5 py-2 text-[0.8125rem] text-text-primary"
          >
            Szene erstellen
          </button>
        </div>
      </form>
    </div>
  );
}
