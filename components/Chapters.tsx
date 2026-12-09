"use client";

// Chapters: mehrere Szenen einer Oberszene (z. B. nach einem Zeitsprung). Jedes
// Chapter ist eine eigene Szene; die Oberszene hat einen eigenen Titel.
// Daten und Aktionen im Store (`storyOf`, `chaptersOf`, `addChapter` …),
// Tabelle: supabase/schema-scene-chapters.sql.

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { formatInplayDateShort } from "@/lib/format";
import type { Scene, SceneStory } from "@/lib/types";
import { Icon } from "./Icon";
import { SuggestInput } from "./SuggestInput";

const field =
  "w-full bg-bg-primary border border-border-subtle rounded-md px-3 py-2 text-[0.875rem] text-text-primary outline-none focus:border-white/20";
const smallBtn =
  "flex items-center gap-1.5 rounded-md border border-border-subtle bg-white/[0.04] px-2.5 py-1 text-[0.8125rem] text-text-secondary hover:bg-white/[0.08] hover:text-text-primary disabled:opacity-40";

// Faktenzeile der Szenen-Boxen (wie das AU): Buch-Icon, „Chapter 2" und der
// Titel der Oberszene in Kursiv
export function ChapterTag({ scene }: { scene: Scene }) {
  const { storyOf } = useStore();
  const story = storyOf(scene);
  if (!story) return null;
  return (
    <span title={`Chapter ${scene.chapter_no ?? "?"} von „${story.title}“`} className="inline-flex items-center gap-1 align-bottom">
      <Icon name="book" size={14} />
      <span>
        Chapter {scene.chapter_no ?? "?"} · <span className="italic">{story.title.toLowerCase()}</span>
      </span>
    </span>
  );
}

// Szenensuche (Titel), z. B. um eine Szene als Chapter anzuhängen
export function SceneSearchField({
  exclude,
  onPick,
  placeholder,
}: {
  exclude: (scene: Scene) => boolean;
  onPick: (sceneId: string) => void;
  placeholder: string;
}) {
  const { scenes, storyOf } = useStore();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = q
    ? scenes
        .filter((s) => !exclude(s) && s.title.toLowerCase().includes(q))
        .sort((a, b) => b.inplay_date.localeCompare(a.inplay_date))
        .slice(0, 8)
    : [];
  return (
    <SuggestInput
      value={query}
      onChange={setQuery}
      placeholder={placeholder}
      suggestions={matches.map((s) => {
        const story = storyOf(s);
        return {
          key: s.id,
          label: s.title.toLowerCase(),
          hint: [formatInplayDateShort(s.inplay_date), story && `Chapter ${s.chapter_no} · ${story.title.toLowerCase()}`]
            .filter(Boolean)
            .join(" · "),
        };
      })}
      onPick={(id) => {
        setQuery("");
        onPick(id);
      }}
    />
  );
}

// Leiste über dem Szenenkopf: Titel der Oberszene (öffnet die Übersicht) und
// die Chapters als Nummern – das aktuelle hervorgehoben
export function ChapterBar({ scene }: { scene: Scene }) {
  const { storyOf, chaptersOf, chaptersReady } = useStore();
  const [open, setOpen] = useState(false);
  const story = storyOf(scene);
  if (!chaptersReady || !story) return null;
  const chapters = chaptersOf(story.id);
  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.875rem] text-text-tertiary">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          title="Oberszene ansehen und bearbeiten"
          className="flex min-w-0 items-center gap-1.5 hover:text-text-primary"
        >
          <Icon name="book" size={15} />
          <span className="truncate font-serif text-[1rem] text-text-secondary">{story.title.toLowerCase()}</span>
          <Icon name="chevron-right" size={14} className={`transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          {chapters.map((c) => (
            <Link
              key={c.id}
              href={`/szenen/${c.id}`}
              title={`${c.title} · ${formatInplayDateShort(c.inplay_date)}`}
              className={`rounded-md px-2.5 py-1 text-[0.8125rem] ${
                c.id === scene.id
                  ? "bg-accent font-medium text-black"
                  : "border border-border-subtle bg-white/[0.04] text-text-secondary hover:text-text-primary"
              }`}
            >
              Chapter {c.chapter_no}
            </Link>
          ))}
        </div>
      </div>
      {open && <StoryPanel story={story} scene={scene} onClose={() => setOpen(false)} />}
    </div>
  );
}

// Übersicht der Oberszene: Titel und Zusammenfassung bearbeiten, Chapters
// umsortieren, lösen und weitere Szenen anhängen. Darf jede*r.
function StoryPanel({ story, scene, onClose }: { story: SceneStory; scene: Scene; onClose: () => void }) {
  const { chaptersOf, updateStory, moveChapter, removeChapter, addChapter } = useStore();
  const [title, setTitle] = useState(story.title);
  const [summary, setSummary] = useState(story.summary ?? "");
  const chapters = chaptersOf(story.id);
  const changed = title.trim() !== story.title || (summary.trim() || null) !== (story.summary ?? null);

  function save() {
    if (!title.trim()) return;
    updateStory(story.id, { title: title.trim(), summary: summary.trim() || null });
  }

  return (
    <div className="mt-3 flex flex-col gap-4 rounded-xl border border-border-subtle bg-bg-surface p-5">
      <div className="text-[0.875rem] uppercase tracking-wider text-text-tertiary">Oberszene</div>

      <label className="text-[0.875rem] text-text-secondary">
        Titel für alle Chapters <span className="text-accent">*</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={`mt-1 ${field}`} />
      </label>
      <label className="text-[0.875rem] text-text-secondary">
        Zusammenfassung <span className="text-text-tertiary">(optional)</span>
        <input
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Worum geht es über alle Chapters hinweg?"
          className={`mt-1 ${field}`}
        />
      </label>

      <div className="text-[0.875rem] text-text-secondary">
        Chapters
        <ol className="mt-2 flex flex-col gap-1.5">
          {chapters.map((c, i) => (
            <li
              key={c.id}
              className={`flex items-center gap-3 rounded-md border px-3 py-2 ${
                c.id === scene.id ? "border-accent/50 bg-accent-soft" : "border-border-subtle bg-bg-primary"
              }`}
            >
              <span className="w-[5.5rem] shrink-0 text-[0.8125rem] text-text-tertiary">Chapter {c.chapter_no}</span>
              <Link href={`/szenen/${c.id}`} className="min-w-0 flex-1 truncate font-serif text-text-primary hover:text-accent">
                {c.title.toLowerCase()}
              </Link>
              <span className="shrink-0 text-[0.8125rem] text-text-tertiary max-sm:hidden">
                {formatInplayDateShort(c.inplay_date)}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveChapter(c.id, -1)}
                  disabled={i === 0}
                  title="Nach vorn"
                  aria-label="Chapter nach vorn"
                  className={smallBtn}
                >
                  <Icon name="chevron-right" size={13} className="-rotate-90" />
                </button>
                <button
                  type="button"
                  onClick={() => moveChapter(c.id, 1)}
                  disabled={i === chapters.length - 1}
                  title="Nach hinten"
                  aria-label="Chapter nach hinten"
                  className={smallBtn}
                >
                  <Icon name="chevron-right" size={13} className="rotate-90" />
                </button>
                <button
                  type="button"
                  onClick={() => removeChapter(c.id)}
                  title="Szene aus der Oberszene lösen – sie bleibt als eigene Szene erhalten"
                  className={smallBtn}
                >
                  Lösen
                </button>
              </span>
            </li>
          ))}
        </ol>
        {chapters.length <= 2 && (
          <p className="mt-2 text-[0.8125rem] text-text-tertiary">
            Bleibt nach dem Lösen nur ein Chapter übrig, löst sich die Oberszene auf.
          </p>
        )}
      </div>

      <div className="text-[0.875rem] text-text-secondary">
        Szene als Chapter anhängen
        <SceneSearchField
          exclude={(s) => s.story_id === story.id}
          onPick={(id) => addChapter(scene.id, id)}
          placeholder="Szenentitel eintippen …"
        />
        <p className="mt-1 text-[0.8125rem] text-text-tertiary">
          Sie kommt ans Ende und übernimmt das AU der Oberszene.
        </p>
      </div>

      <div className="flex items-center justify-end gap-3">
        <button onClick={onClose} className="px-2 text-[0.8125rem] text-text-tertiary hover:text-text-primary">
          Schließen
        </button>
        <button
          onClick={save}
          disabled={!changed || !title.trim()}
          className="rounded-md border border-border-subtle bg-white/[0.1] px-5 py-2 text-[0.8125rem] text-text-primary hover:bg-white/[0.16] disabled:opacity-40"
        >
          Speichern
        </button>
      </div>
    </div>
  );
}
