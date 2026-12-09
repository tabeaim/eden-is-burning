"use client";

// Chapters: mehrere Szenen einer Oberszene (z. B. nach einem Zeitsprung). Jedes
// Chapter ist eine eigene Szene; die Oberszene hat einen eigenen Titel.
// Daten und Aktionen im Store (`storyOf`, `chaptersOf`, `addChapter` …),
// Tabelle: supabase/schema-scene-chapters.sql.

import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { formatInplayDateShort } from "@/lib/format";
import type { Post, Scene, SceneStory } from "@/lib/types";
import { Icon } from "./Icon";
import { SuggestInput } from "./SuggestInput";
import { DatePicker } from "./DatePicker";
import { Toggle } from "./Toggle";
import { useRouter } from "next/navigation";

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

// Kleines Etikett unter dem Titel der Szenen-Karten: Buch-Icon, Nummer und der
// Oberszenen-Titel (bei Bedarf mit … gekürzt, ganz im Tooltip). Bewusst knapp, damit es
// neben AU, TW & Co. Platz hat.
export function ChapterBadge({ scene }: { scene: Scene }) {
  const { storyOf } = useStore();
  const story = storyOf(scene);
  if (!story) return null;
  return (
    <span
      title={`Chapter ${scene.chapter_no ?? "?"} von „${story.title}“`}
      className="relative z-10 inline-flex min-w-0 max-w-full items-center gap-1 whitespace-nowrap rounded bg-white/[0.06] px-1.5 py-px font-sans text-[0.75rem] leading-snug text-text-tertiary"
    >
      <Icon name="book" size={11} className="shrink-0 text-accent" />
      <span className="shrink-0">{scene.chapter_no ?? "?"}</span>
      {/* Anfang des Oberszenen-Titels, mit … gekürzt */}
      <span className="min-w-0 truncate italic">{story.title.toLowerCase()}</span>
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

// Die Chapters stehen als Breadcrumbs über dem Szenentitel (Banner, siehe
// `crumbs` in lib/page-meta.tsx). Ein Klick auf die Oberszene dort schickt dieses
// Ereignis; die Übersicht klappt dann über dem Szenenkopf auf.
export const STORY_PANEL_EVENT = "eden:story-panel";

export function StoryPanelSlot({ scene }: { scene: Scene }) {
  const { storyOf, chaptersReady } = useStore();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const toggle = () => setOpen((o) => !o);
    window.addEventListener(STORY_PANEL_EVENT, toggle);
    return () => window.removeEventListener(STORY_PANEL_EVENT, toggle);
  }, []);
  const story = storyOf(scene);
  if (!chaptersReady || !story || !open) return null;
  return (
    <div className="mb-6">
      <StoryPanel story={story} scene={scene} onClose={() => setOpen(false)} />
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
    <div className="flex flex-col gap-4 rounded-xl border border-border-subtle bg-bg-surface p-5">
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

// „Ab hier neues Chapter" im Bearbeiten-Dialog eines Posts: Dieser Post und alle
// danach wandern in eine neue Szene, die direkt hinter dieser als Chapter steht
// (Ort, Besetzung, AU, TW und Format übernommen). `beforeSplit` speichert
// vorher die Änderungen am Post.
export function SplitChapterBox({
  scene,
  post,
  beforeSplit,
  onCancel,
}: {
  scene: Scene;
  post: Post;
  beforeSplit: () => void;
  onCancel: () => void;
}) {
  const { splitScene, postsOf, storyOf } = useStore();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(scene.inplay_date);
  const [time, setTime] = useState("");
  const [closeOld, setCloseOld] = useState(true);
  const count = postsOf(scene.id).filter((p) => p.post_number >= post.post_number).length;
  const story = storyOf(scene);

  function split() {
    if (!title.trim() || !date) return;
    beforeSplit();
    const id = splitScene(scene.id, post.id, { title: title.trim(), inplay_date: date, inplay_time: time.trim(), closeOld });
    if (id) router.push(`/szenen/${id}`);
  }

  return (
    <div className="mt-3 flex flex-col gap-4 rounded-xl border border-border-subtle bg-bg-surface p-4 text-[0.875rem] text-text-secondary">
      <div className="flex items-start gap-2">
        <Icon name="book" size={16} className="mt-0.5 shrink-0 text-accent" />
        <span>
          Dieser Post und {count > 1 ? `die ${count - 1} danach wandern` : "nichts weiter – er wandert allein"} in ein neues
          Chapter direkt hinter „{scene.title.toLowerCase()}“
          {story ? ` (Oberszene „${story.title.toLowerCase()}“)` : " – die Szene wird dabei zu Chapter 1"}. Ort,
          Besetzung und AU werden übernommen.
        </span>
      </div>
      <label>
        Titel des neuen Chapters <span className="text-accent">*</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="z.B. Drei Wochen später"
          autoFocus
          className={`mt-1 ${field}`}
        />
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          In-Game-Datum <span className="text-accent">*</span>
          <DatePicker value={date} onChange={setDate} className="mt-1" />
        </div>
        <label>
          Tageszeit
          <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="Nachmittag" className={`mt-1 ${field}`} />
        </label>
      </div>
      {scene.status === "active" && (
        <Toggle checked={closeOld} onChange={setCloseOld}>
          „{scene.title.toLowerCase()}“ abschließen
        </Toggle>
      )}
      <div className="flex items-center justify-end gap-3">
        <button type="button" onClick={onCancel} className="px-2 text-[0.8125rem] text-text-tertiary hover:text-text-primary">
          Abbrechen
        </button>
        <button
          type="button"
          onClick={split}
          disabled={!title.trim() || !date}
          className="rounded-md bg-accent/90 px-4 py-1.5 text-[0.8125rem] font-medium text-black hover:bg-accent disabled:opacity-40"
        >
          Chapter erstellen
        </button>
      </div>
    </div>
  );
}

// Chapter-Menü unter den Posts: eine neue Szene als nächstes Chapter anlegen
// (Zeitsprung) oder eine bestehende Szene als Chapter anhängen. Hat die Szene
// noch keine Oberszene, entsteht eine – die beiden Szenen nach In-Game-Datum
// geordnet.
export function ChapterMenu({ scene, onClose }: { scene: Scene; onClose: () => void }) {
  const { addChapter, storyOf, updateStory, scenes } = useStore();
  const [done, setDone] = useState<string | null>(null);
  const story = storyOf(scene);
  const added = scenes.find((s) => s.id === done);
  // Über-Name aller Chapters (Titel der Oberszene). Gibt es noch keine
  // Oberszene, gilt er für die, die beim Anhängen entsteht.
  // null = unverändert (zeigt den aktuellen Titel der Oberszene)
  const [draft, setDraft] = useState<string | null>(null);
  const title = draft ?? story?.title ?? "";
  const titleChanged = !!story && !!title.trim() && title.trim() !== story.title;

  return (
    <div className="mt-3 flex flex-col gap-4 rounded-xl border border-border-subtle bg-bg-surface p-4 text-[0.875rem] text-text-secondary">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>Eine neue Szene nach einem Zeitsprung – Ort, Besetzung und AU werden übernommen.</span>
        <Link href={`/szenen/neu?chapter=${scene.id}`} className={smallBtn}>
          <Icon name="book" size={14} /> Neues Chapter erstellen
        </Link>
      </div>
      <div className="border-t border-border-subtle pt-4">
        Titel für alle Chapters <span className="text-text-tertiary">(Oberszene{story ? "" : ", optional"})</span>
        <div className="mt-1 flex gap-2">
          <input
            value={title}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && titleChanged && updateStory(story!.id, { title: title.trim() })}
            placeholder={story ? undefined : `z.B. ${scene.title.toLowerCase()}`}
            className={field}
          />
          {story && (
            <button
              type="button"
              onClick={() => updateStory(story.id, { title: title.trim() })}
              disabled={!titleChanged}
              className="shrink-0 rounded-md border border-border-subtle bg-white/[0.1] px-4 text-[0.8125rem] text-text-primary hover:bg-white/[0.16] disabled:opacity-40"
            >
              Speichern
            </button>
          )}
        </div>
        {!story && (
          <p className="mt-1 text-[0.8125rem] text-text-tertiary">
            Leer gelassen, heißt die Oberszene wie diese Szene.
          </p>
        )}
      </div>
      <div>
        Bestehende Szene als Chapter anhängen
        <div className="mt-1">
          <SceneSearchField
            exclude={(s) => s.id === scene.id || (!!story && s.story_id === story.id)}
            onPick={(id) => {
              addChapter(scene.id, id, { byDate: true, title });
              setDone(id);
            }}
            placeholder="Szenentitel eintippen …"
          />
        </div>
        <p className="mt-1 text-[0.8125rem] text-text-tertiary">
          {story
            ? `Sie kommt ans Ende von „${story.title.toLowerCase()}“ und übernimmt deren AU.`
            : "Beide Szenen werden Chapters einer neuen Oberszene, nach In-Game-Datum geordnet."}
        </p>
        {added && (
          <p className="mt-2 text-accent">
            „{added.title.toLowerCase()}“ ist jetzt Chapter {added.chapter_no}.
          </p>
        )}
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={onClose} className="px-2 text-[0.8125rem] text-text-tertiary hover:text-text-primary">
          Schließen
        </button>
      </div>
    </div>
  );
}
