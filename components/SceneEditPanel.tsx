"use client";

import { SceneHeaderField } from "./SceneHeaderField";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { PHONE_AREA, PHONE_LOCATION } from "@/lib/phone";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Toggle } from "@/components/Toggle";
import { LocationField, locationComplete } from "@/components/LocationField";
import { Icon } from "@/components/Icon";
import { CharacterPicker } from "@/components/CharacterPicker";
import { AuNameField, auNames } from "@/components/AuNameField";
import { DatePicker } from "@/components/DatePicker";
import { SceneVersions } from "@/components/VersionEditor";
import { SceneSearchField } from "@/components/Chapters";
import type { Scene } from "@/lib/types";

const field =
  "w-full bg-bg-primary border border-border-subtle rounded-md px-3 py-2 text-[0.875rem] text-text-primary outline-none focus:border-white/20";

function Req() {
  return <span className="text-accent">*</span>;
}

// Editiermodus einer bestehenden Szene (analog zu "Neue Szene").
export function SceneEditPanel({
  scene,
  onClose,
}: {
  scene: Scene;
  onClose: () => void;
}) {
  const {
    updateScene,
    deleteScene,
    addLocation,
    characters,
    npcs,
    scenes,
    posts,
    currentPlayer,
    charactersOf,
    chaptersReady,
    storyOf,
    chaptersOf,
    addChapter,
    removeChapter,
  } = useStore();
  // Chapters: aus der Oberszene lösen oder an eine andere Szene anhängen (beim Speichern)
  const story = storyOf(scene);
  const [detach, setDetach] = useState(false);
  const [attachTo, setAttachTo] = useState<string | null>(null);
  const attachTarget = scenes.find((s) => s.id === attachTo);
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const postCount = posts.filter((p) => p.scene_id === scene.id).length;

  const [title, setTitle] = useState(scene.title);
  const [summary, setSummary] = useState(scene.summary ?? "");
  const [area, setArea] = useState<string>(scene.location_area);
  const [locationName, setLocationName] = useState(scene.location_name);
  const [locationDescription, setLocationDescription] = useState("");
  const [locationCategory, setLocationCategory] = useState<string | null>(null);
  // Telefonat: keine Gegend/kein Ort, die Szene spielt „am Telefon"
  const [phone, setPhone] = useState(scene.location_area === PHONE_AREA);
  const [date, setDate] = useState(scene.inplay_date);
  const [time, setTime] = useState(scene.inplay_time);
  const [tw, setTw] = useState(scene.trigger_warning);
  const [au, setAu] = useState(Boolean(scene.au));
  const [auName, setAuName] = useState(scene.au_name ?? "");
  const [headerUrl, setHeaderUrl] = useState(scene.header_url ?? "");
  const [script, setScript] = useState(scene.format === "script");
  const [forum, setForum] = useState(Boolean(scene.forum_format));
  const [selected, setSelected] = useState<string[]>(scene.participant_ids);

  const myChars = currentPlayer ? charactersOf(currentPlayer.id) : [];
  const myCharIds = new Set(myChars.map((c) => c.id));
  const valid =
    title.trim() && (phone || locationComplete(area)) && date && selected.length > 0;

  function save() {
    if (!valid) return;
    const loc = phone ? PHONE_LOCATION : locationName.trim();
    if (!phone) addLocation(area, loc, locationDescription.trim() || null, locationCategory);
    updateScene(scene.id, {
      title: title.trim(),
      location_area: phone ? PHONE_AREA : area,
      location_name: loc,
      inplay_date: date,
      inplay_time: time.trim(),
      trigger_warning: tw,
      au,
      // au_name nur mitschicken, wenn es etwas zu setzen oder zu löschen gibt
      ...(au && auName.trim()
        ? { au_name: auName.trim() }
        : scene.au_name
          ? { au_name: null }
          : {}),
      header_url: headerUrl || null,
      // Format nur anfassen, wenn es sich ändert (Spalte: schema-scene-format.sql)
      ...(script !== (scene.format === "script") ? { format: script ? ("script" as const) : null } : {}),
      // ebenso (Spalte: schema-scene-forum-format.sql)
      ...(forum !== Boolean(scene.forum_format) ? { forum_format: forum } : {}),
      participant_ids: selected,
      summary: summary.trim() || null,
    });
    // Alle Chapters spielen im selben AU: Änderungen am AU gelten für alle
    const newAuName = au ? auName.trim() || null : null;
    if (story && !detach && (au !== Boolean(scene.au) || newAuName !== (scene.au_name ?? null))) {
      for (const c of chaptersOf(story.id))
        if (c.id !== scene.id) updateScene(c.id, { au, au_name: newAuName });
    }
    if (story && detach) removeChapter(scene.id);
    if (attachTo) addChapter(attachTo, scene.id);
    onClose();
  }

  return (
    <div className="mb-8 rounded-xl border border-border-subtle bg-bg-surface p-5 flex flex-col gap-4">
      <div className="text-[0.875rem] uppercase tracking-wider text-text-tertiary">
        Szene bearbeiten
      </div>

      <SceneHeaderField value={headerUrl} onChange={setHeaderUrl} />

      <label className="text-[0.875rem] text-text-secondary">
        Titel <Req />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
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

      <Toggle
        checked={phone}
        onChange={(on) => {
          setPhone(on);
          // zurück zu einem echten Ort: Ort neu wählen
          if (!on && area === PHONE_AREA) {
            setArea("");
            setLocationName("");
          }
        }}
      >
        Telefonat – die Szene spielt am Telefon (kein Ort)
      </Toggle>

      {!phone && (
        <div className="text-[0.875rem] text-text-secondary">
          <div className="mb-1">
            Ort <span className="text-text-tertiary">(Name optional, die Gegend genügt)</span>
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
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="text-[0.875rem] text-text-secondary">
          In-Game-Datum <Req />
          <DatePicker value={date} onChange={setDate} className="mt-1" />
        </div>
        <label className="text-[0.875rem] text-text-secondary">
          Tageszeit
          <input
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={`mt-1 ${field}`}
          />
        </label>
      </div>

      <Toggle checked={tw} onChange={setTw}>
        Triggerwarnung anzeigen
      </Toggle>

      {/* Format: nur der Start beim Schreiben – jeder Post lässt sich umschalten */}
      <Toggle checked={script} onChange={setScript}>
        Drehbuch-Format{" "}
        <span className="text-text-tertiary">– Standard beim Schreiben, pro Post umschaltbar</span>
      </Toggle>

      {/* Buch-Formatierung aus: Standard für alle Fließtext-Posts ohne eigene Wahl */}
      <Toggle checked={forum} onChange={setForum}>
        Forum-Formatierung{" "}
        <span className="text-text-tertiary">– ohne Einzüge und Blocksatz; Standard der Szene, pro Post umschaltbar</span>
      </Toggle>

      <Toggle checked={au} onChange={setAu}>
        <span className="italic">AU</span> – Alternate Universe
      </Toggle>
      {au && <AuNameField value={auName} onChange={setAuName} names={auNames(scenes)} />}

      {chaptersReady && (
        <div className="text-[0.875rem] text-text-secondary">
          Chapter
          {story && !detach ? (
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span className="text-text-tertiary">
                Chapter {scene.chapter_no} von „{story.title.toLowerCase()}“
                {chaptersOf(story.id).length > 1 && ` (${chaptersOf(story.id).length} Chapters)`}
              </span>
              <button
                type="button"
                onClick={() => setDetach(true)}
                className="rounded-md border border-border-subtle bg-white/[0.04] px-2.5 py-1 text-[0.8125rem] text-text-secondary hover:bg-white/[0.08] hover:text-text-primary"
              >
                Aus der Oberszene lösen
              </button>
            </div>
          ) : attachTarget ? (
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span className="text-text-tertiary">
                Wird das nächste Chapter von „{(storyOf(attachTarget)?.title ?? attachTarget.title).toLowerCase()}“
              </span>
              <button
                type="button"
                onClick={() => setAttachTo(null)}
                className="text-[0.8125rem] text-text-tertiary hover:text-text-primary"
              >
                Rückgängig
              </button>
            </div>
          ) : (
            <>
              {detach && (
                <div className="mt-1 text-text-tertiary">
                  Wird beim Speichern aus „{story?.title.toLowerCase()}“ gelöst.{" "}
                  <button type="button" onClick={() => setDetach(false)} className="hover:text-text-primary underline">
                    Rückgängig
                  </button>
                </div>
              )}
              {!detach && (
                <div className="mt-1">
                  <SceneSearchField
                    exclude={(s) => s.id === scene.id}
                    onPick={setAttachTo}
                    placeholder="Als Chapter an eine andere Szene anhängen – Titel eintippen …"
                  />
                  <p className="mt-1 text-[0.8125rem] text-text-tertiary">
                    Gehört die Szene schon zu einer Oberszene, kommt diese dazu; sonst entsteht eine neue.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <SceneVersions scene={{ ...scene, au, au_name: au ? auName.trim() || null : null, inplay_date: date }} participantIds={selected} />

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

      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          onClick={() => setConfirmDelete(true)}
          className="mr-auto flex items-center gap-1.5 rounded-md border border-red-400/40 px-3 py-1.5 text-[0.8125rem] text-red-300 hover:bg-red-500/10"
        >
          <Icon name="trash" size={14} /> Szene löschen
        </button>
        <button
          onClick={onClose}
          className="text-[0.8125rem] text-text-tertiary hover:text-text-primary px-2"
        >
          Abbrechen
        </button>
        <button
          onClick={save}
          disabled={!valid}
          className="rounded-md bg-white/[0.1] hover:bg-white/[0.16] disabled:opacity-40 border border-border-subtle px-5 py-2 text-[0.8125rem] text-text-primary"
        >
          Speichern
        </button>
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Szene löschen?"
          text={`„${scene.title.toLowerCase()}“ wird mit allen ${postCount} Posts und ihren Zitaten endgültig gelöscht. Das lässt sich nicht rückgängig machen.`}
          confirmLabel="Szene löschen"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            router.push("/szenen");
            deleteScene(scene.id);
          }}
        />
      )}
    </div>
  );
}
