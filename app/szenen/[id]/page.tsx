"use client";

import { ScriptEditor, ScriptView, useScriptViewer, useSpeaker } from "@/components/Script";
import { cleanCopy } from "@/lib/cleanCopy";
import { isScript, parseScript, proseToScript, scriptPlain, scriptToProse, serializeScript, type ScriptLine } from "@/lib/script";
import { useOpenPlace } from "@/components/LocationCategoryPicker";
import { useMyPhone } from "@/components/phone/PhoneFrame";
import { use, useContext, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore, whoseTurn, type NewPostLock } from "@/lib/store";
import { areaName } from "@/lib/world";
import { escapeHtml, formatDateTime, formatInplayDate, formatInplayDateShort, joinNamesAnd, renderPost } from "@/lib/format";
import { countHits, highlightTerm } from "@/lib/highlight";
import { postHtml, signatureHtml } from "@/lib/html";
import { copyRich, useProseEditor } from "@/lib/editor";
import { FormatBar } from "@/components/RichEditor";
import { Toggle } from "@/components/Toggle";
import { useSetPageMeta } from "@/lib/page-meta";
import { SignatureText, signatureAlign } from "@/components/SignatureText";
import { SceneAvatarToggle, SceneCharacterCard } from "@/components/SceneCharacterCard";
import { SceneEditPanel } from "@/components/SceneEditPanel";
import { StatusBadge } from "@/components/StatusBadge";
import { ChapterMenu, SplitChapterBox, STORY_PANEL_EVENT, StoryPanelSlot } from "@/components/Chapters";
import { Icon } from "@/components/Icon";
import { CharacterBubble, LocationBubble } from "@/components/Bubble";
import { PHONE_AREA } from "@/lib/phone";
import { scenePlace } from "@/lib/chats";
import { tierOf } from "@/lib/characters";
import { AuTag } from "@/components/SceneCard";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LockDialog, LockedOverlay, LockNote } from "@/components/ContentLock";
import { CharacterSelect } from "@/components/CharacterSelect";
import type { Character, ContentLock, Post, PostDraft, Scene } from "@/lib/types";
import { useCharacterIn } from "@/lib/use-versions";
import { characterIn } from "@/lib/versions";
import { RichText } from "@/components/RichText";
import { SceneDownload } from "@/components/SceneDownload";
import { postBlocks, type ExportDoc } from "@/lib/sceneExport";

// Klassen des Fließtexts: Roman-Satz oder wie im Forum
const proseClass = (forum: boolean) => (forum ? "prose-serif prose-forum" : "prose-serif");
// Forum-Formatierung? Der Post entscheidet selbst, sonst gilt der Standard der Szene
const isForum = (scene: Pick<Scene, "forum_format"> | undefined, own: boolean | null | undefined) =>
  own ?? Boolean(scene?.forum_format);
// Schalter-Stellung → gespeicherter Wert: wie die Szene = leer (folgt ihr auch später)
const ownForum = (scene: Scene, on: boolean) => (on === Boolean(scene.forum_format) ? null : on);

function focusReplyEditor() {
  const el = document.getElementById("reply-box");
  el?.scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => document.getElementById("reply-editor")?.focus(), 350);
}

// Text eines Posts als HTML, in dem die Suche zählt – dieselbe Aufbereitung wie
// in der Anzeige. Je Post (und Formatierung) nur einmal berechnet.
const searchCache = { novel: new WeakMap<Post, string[]>(), forum: new WeakMap<Post, string[]>() };
function searchableHtml(post: Post, forum: boolean): string[] {
  const cache = forum ? searchCache.forum : searchCache.novel;
  let parts = cache.get(post);
  if (!parts) {
    const script = parseScript(post.content);
    parts = script ? script.map((l) => signatureHtml(l.text)) : [postHtml(post.content, forum)];
    cache.set(post, parts);
  }
  return parts;
}

// Feste Seitengröße: 10 Posts pro Seite.
const POSTS_PER_PAGE = 10;

function paginate(posts: Post[]): Post[][] {
  const pages: Post[][] = [];
  for (let i = 0; i < posts.length; i += POSTS_PER_PAGE) pages.push(posts.slice(i, i + POSTS_PER_PAGE));
  return pages.length ? pages : [[]];
}

// Welche Seitenzahlen die Navigation zeigt: erste, letzte und die aktuelle mit
// je einer Nachbarseite; Lücken werden zu „…“ (null). Fehlt nur eine Seite,
// steht sie selbst da statt der Pünktchen.
function pageList(current: number, count: number): (number | null)[] {
  const keep = new Set([0, count - 1, current - 1, current, current + 1]);
  const out: (number | null)[] = [];
  for (let i = 0; i < count; i++) {
    if (keep.has(i)) out.push(i);
    else if (keep.has(i - 1) && keep.has(i + 1)) out.push(i);
    else if (out[out.length - 1] !== null) out.push(null);
  }
  return out;
}

// Suche in der Szene: Begriff, Treffer aller Seiten und der gerade angesprungene
type SceneSearch = {
  term: string;
  setTerm: (term: string) => void;
  count: number;
  index: number; // -1 = noch keiner angesprungen
  go: (dir: 1 | -1) => void;
  close: () => void;
};

export default function ScenePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const store = useStore();
  const { scenes, character, player, postsOf, currentPlayer, charactersOf } =
    store;
  const [searchInput, setSearchInput] = useState("");
  // Markiert wird leicht verzögert, damit das Tippen in langen Szenen flüssig bleibt
  const searchTerm = useDeferredValue(searchInput);
  // aktueller Treffer: der n-te im Post; `jump` zählt die Sprünge (zum Hinscrollen)
  const [currentHit, setCurrentHit] = useState<{ postId: string; n: number } | null>(null);
  const [jump, setJump] = useState(0);
  const [page, setPage] = useState(0);
  const postsTop = useRef<HTMLDivElement>(null);
  // Seitenwechsel: an den Anfang der neuen Seite springen (sonst bliebe man unten)
  function goPage(i: number) {
    setPage(i);
    requestAnimationFrame(() => postsTop.current?.scrollIntoView({ block: "start" }));
  }
  // Antwortfeld erscheint erst nach Klick auf „Antworten"
  const [replyOpen, setReplyOpen] = useState(false);
  // Chapter-Menü unter den Posts: neue Szene als Chapter oder bestehende anhängen
  const [chapterMenu, setChapterMenu] = useState(false);
  const [closing, setClosing] = useState(false);
  // Dialog „Szene verstecken"
  const [lockingScene, setLockingScene] = useState(false);
  // Entwurf, der gerade im Antwortfeld weitergeschrieben wird
  const [draftId, setDraftId] = useState<string | null>(null);
  // große Avatare neben den Posts und Signaturen wegklappen (nur am Desktop),
  // pro Gerät gemerkt
  const [avatarsHidden, setAvatarsHidden] = useState(false);
  useEffect(() => {
    try {
      setAvatarsHidden(localStorage.getItem("eden:scene-avatars-hidden") === "1");
    } catch {
      /* ignore */
    }
  }, []);
  function toggleAvatars() {
    const hidden = !avatarsHidden;
    setAvatarsHidden(hidden);
    try {
      localStorage.setItem("eden:scene-avatars-hidden", hidden ? "1" : "0");
    } catch {
      /* ignore */
    }
  }
  const avatarToggle = { hidden: avatarsHidden, toggle: toggleAvatars };

  const scene = scenes.find((s) => s.id === id);
  // Charaktere so, wie sie in dieser Szene auftreten (AU- oder Szenen-Version)
  const characterHere = useCharacterIn(scene);
  const posts = scene ? postsOf(scene.id) : [];
  // Die Texte der Posts kommen erst beim Öffnen der Szene (siehe loadScenePosts)
  const { loadScenePosts, postsEpoch } = store;
  useEffect(() => {
    if (scene?.id) void loadScenePosts(scene.id);
  }, [scene?.id, postsEpoch, loadScenePosts]);
  const postsLoading = posts.some((p) => p.partial);
  const turnId = scene ? whoseTurn(scene, posts) : null;

  // Das Handy in der Navigation gehört dem eigenen Charakter dieser Szene – sind
  // mehrere dabei, dem, der dran ist (sonst bleibt ein schon gewählter von ihnen)
  const { myChars: phoneChars, stored: phoneOwner, setOwner: setPhoneOwner } = useMyPhone();
  const myHere = phoneChars.filter((c) => scene?.participant_ids.includes(c.id)).map((c) => c.id);
  const phoneFor = myHere.includes(turnId ?? "")
    ? turnId
    : myHere.includes(phoneOwner ?? "")
      ? phoneOwner
      : myHere[0];
  useEffect(() => {
    if (phoneFor && phoneFor !== phoneOwner) setPhoneOwner(phoneFor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phoneFor]);

  // Sub-Seite: Titel in den Banner-Header, die Daten als Untertitel-Zeile
  // (dort, wo auf anderen Seiten die Tagline/der Untertitel steht), plus das
  // gewählte Header-Bild der Szene.
  // Ort · Gegend · Datum, Tageszeit – was fehlt (Ortsname, Tageszeit), entfällt
  // samt Trenner; ohne Ortsnamen steht nur die Gegend da.
  const factsLine = scene
    ? [
        scene.location_name.trim(),
        scene.location_area === PHONE_AREA
          ? scene.location_name.trim()
            ? ""
            : scenePlace(scene)
          : scene.location_area && areaName(scene.location_area),
        [formatInplayDate(scene.inplay_date), scene.inplay_time.trim()].filter(Boolean).join(", "),
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;
  // Chapters: Oberszene › Chapter 1 · Chapter 2 als Breadcrumbs über dem Titel
  const story = store.chaptersReady ? store.storyOf(scene) : undefined;
  const crumbs = story
    ? {
        root: { label: story.title, event: STORY_PANEL_EVENT, title: "Oberszene ansehen und bearbeiten" },
        items: store.chaptersOf(story.id).map((c) => ({
          label: `Chapter ${c.chapter_no}`,
          href: `/szenen/${c.id}`,
          current: c.id === scene?.id,
          title: `${c.title} · ${formatInplayDateShort(c.inplay_date)}`,
        })),
      }
    : undefined;
  // Szene herunterladen (PDF, Word, Markdown, Text): erst beim Klick zusammengestellt
  const buildExport = (): ExportDoc => {
    const s = scene!;
    const names = s.participant_ids.map((cid) => characterHere(cid)?.name).filter(Boolean) as string[];
    // Dateiname: „Elliot & Mira – Szenenname – 3. März 2026 – Café Marlowe"
    const firstNames = s.participant_ids
      .map((cid) => characterHere(cid)?.name.split(" ")[0])
      .filter(Boolean) as string[];
    const fileTitle = [joinNamesAnd(firstNames), s.title, formatInplayDate(s.inplay_date), scenePlace(s)]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(" – ");
    return {
      title: s.title,
      fileTitle,
      meta: [
        ...(story ? [`${story.title} · Chapter ${s.chapter_no}`] : []),
        ...(factsLine ? [factsLine] : []),
        ...(names.length ? [`Mit ${names.join(", ")}`] : []),
        ...(s.au ? [`AU${s.au_name ? `: ${s.au_name}` : ""}`] : []),
      ],
      summary: s.summary,
      posts: posts.map((p) => ({
        author: characterHere(p.character_id)?.name ?? "Unbekannt",
        blocks: postBlocks(p.content, {
          hidden: p.hidden,
          forum: isForum(s, p.forum_format),
          speaker: (who, name) => (who && characterHere(who)?.name) || name?.trim() || "Jemand",
        }),
      })),
    };
  };
  useSetPageMeta(
    scene?.title.toLowerCase() ?? "Szene",
    factsLine,
    scene?.header_url ?? undefined,
    "max-w-6xl",
    scene?.status,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    crumbs,
  );

  // Szene als gesehen markieren (setzt das "neu"-Tag zurück) und – falls aus der
  // Post-Suche verlinkt (#post-<id>) – zum passenden Post springen und hervorheben.
  useEffect(() => {
    if (!scene || postsLoading) return;
    store.markSceneSeen(scene.id);
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q !== null) setSearchInput(q);
    const hash = window.location.hash;
    if (hash.startsWith("#post-")) {
      const anchorId = hash.slice(1); // "post-<id>"
      const postId = anchorId.replace(/^post-/, "");
      // Zielpost kann auf einer anderen Seite liegen -> dorthin blättern
      const pgs = paginate(postsOf(scene.id));
      if (q !== null) setCurrentHit({ postId, n: 0 });
      const pIdx = pgs.findIndex((pg) => pg.some((p) => p.id === postId));
      if (pIdx >= 0) setPage(pIdx);
      setTimeout(() => {
        const el = document.getElementById(anchorId);
        if (el) {
          // Suchtreffer: mittig + kurz umrahmt. Sprung zum neuesten Post: nur
          // hinscrollen, ohne Rahmen.
          const isSearchHit = params.has("q");
          el.scrollIntoView({ behavior: "smooth", block: isSearchHit ? "center" : "start" });
          if (isSearchHit) {
            el.classList.add("ring-2", "ring-accent", "rounded-lg");
            setTimeout(
              () => el.classList.remove("ring-2", "ring-accent", "rounded-lg"),
              2200,
            );
          }
        }
      }, 320);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene?.id, posts.length, postsLoading]);

  const sceneForum = scene?.forum_format;
  const hits = useMemo(
    () =>
      searchTerm.trim() && !postsLoading
        ? posts.flatMap((p) => {
            const n = searchableHtml(p, isForum({ forum_format: sceneForum }, p.forum_format)).reduce((sum, html) => sum + countHits(html, searchTerm), 0);
            return Array.from({ length: n }, (_, i) => ({ postId: p.id, n: i }));
          })
        : [],
    [posts, searchTerm, postsLoading, sceneForum],
  );
  const hitIndex = currentHit
    ? hits.findIndex((h) => h.postId === currentHit.postId && h.n === currentHit.n)
    : -1;
  // aktuellen Treffer umranden (auch nach dem Blättern)
  useEffect(() => {
    const marks = currentHit
      ? document.getElementById(`post-${currentHit.postId}`)?.querySelectorAll("mark.search-hit")
      : undefined;
    const el = marks?.[currentHit?.n ?? 0];
    document.querySelectorAll("mark.search-hit-current").forEach((m) => m.classList.remove("search-hit-current"));
    el?.classList.add("search-hit-current");
  }, [currentHit, hits, page]);
  useEffect(() => {
    if (jump) document.querySelector("mark.search-hit-current")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [jump]);

  // Die Adresse trägt die Suche aus der Übersicht (?q=…#post-…): sobald hier neu
  // gesucht oder geschlossen wird, fällt beides weg
  function changeSearch(term: string) {
    setSearchInput(term);
    setCurrentHit(null);
    if (new URLSearchParams(window.location.search).has("q")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }
  const search: SceneSearch = {
    term: searchInput,
    setTerm: changeSearch,
    count: hits.length,
    index: hitIndex,
    go: (dir) => {
      if (hits.length === 0) return;
      const next = hitIndex < 0 ? (dir > 0 ? 0 : hits.length - 1) : (hitIndex + dir + hits.length) % hits.length;
      const hit = hits[next];
      setPage(Math.floor(posts.findIndex((p) => p.id === hit.postId) / POSTS_PER_PAGE));
      setCurrentHit(hit);
      setJump((j) => j + 1);
    },
    close: () => changeSearch(""),
  };

  if (!scene) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-16 text-text-tertiary">
        Szene nicht gefunden.{" "}
        <Link href="/szenen" className="underline">
          Zur Übersicht
        </Link>
      </div>
    );
  }

  // Meine Charaktere: Main Characters und Nebenfiguren, die ich bespiele
  const myChars: Character[] = currentPlayer
    ? [...charactersOf(currentPlayer.id), ...store.myNpcs]
    : [];
  const myCharsInScene = myChars.filter((c) => scene.participant_ids.includes(c.id));
  const myTurn = !!turnId && myCharsInScene.some((c) => c.id === turnId);
  const isParticipant = myCharsInScene.length > 0;
  // Antworten darf jede*r mit einem eigenen Charakter – auch in fremden Szenen;
  // wer mit einem neuen Charakter schreibt, steigt damit in die Szene ein.
  // Über das Suchfeld erreichbar: alle Statist*innen (jede*r darf sie bespielen)
  const extras = store.npcs.filter((c) => tierOf(c) === "extra" && !myChars.includes(c));
  // Inhalt verstecken: ist die ganze Szene vor mir versteckt, steht statt der Posts
  // das Overlay da (und antworten geht nicht); sonst sehen alle anderen, vor wem
  const sceneLockedForMe = store.lockedForMe(scene.id);
  // Phasensperren: die Posts darin stehen einzeln da, für Ausgesperrte jeweils
  // mit Overlay. Läuft eine Phase noch (ohne Ende), geht antworten für sie nicht –
  // die eigenen Posts wären ja versteckt.
  const phases = store.phasesOf(scene.id);
  const phaseLockedForMe = phases.find(
    (l) => l.to_post_number == null && !!currentPlayer && l.hidden_from.includes(currentPlayer.id),
  );
  const canReply =
    scene.status === "active" &&
    !!currentPlayer &&
    !sceneLockedForMe &&
    !phaseLockedForMe &&
    myChars.length + extras.length > 0;
  const sceneId = scene.id;
  const participantIds = scene.participant_ids;

  const pages = paginate(postsLoading || sceneLockedForMe ? [] : posts);
  // Trennlinien: vor dem ersten und nach dem letzten Post jeder Phase
  const phaseStart = new Map<string, ContentLock>();
  const phaseEnd = new Map<string, ContentLock>();
  for (const l of phases) {
    const inside = posts.filter(
      (p) =>
        p.post_number >= (l.from_post_number ?? 0) && (l.to_post_number == null || p.post_number <= l.to_post_number),
    );
    if (inside[0]) phaseStart.set(inside[0].id, l);
    if (l.to_post_number != null && inside.length) phaseEnd.set(inside[inside.length - 1].id, l);
  }
  const phaseLine = (l: ContentLock, end: boolean) => (
    <div className={`flex items-center gap-3 ${end ? "mt-5" : "mb-5"}`}>
      <div className="h-px flex-1 border-t border-dashed border-accent/50" />
      {end ? (
        <span className="text-[0.75rem] text-text-tertiary">Ende der Sperre</span>
      ) : (
        <LockNote lock={l} />
      )}
      <div className="h-px flex-1 border-t border-dashed border-accent/50" />
    </div>
  );
  const safePage = Math.min(page, pages.length - 1);
  const pagePosts = pages[safePage] ?? [];

  // Meine Entwürfe zu dieser Szene (andere sieht man nie) – der älteste zuerst
  const myDrafts = store.drafts
    .filter((d) => d.scene_id === sceneId && character(d.character_id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const openDraft = replyOpen ? myDrafts.find((d) => d.id === draftId) : undefined;
  const lastPage = safePage === Math.max(0, pages.length - 1);

  function openReply(draft?: PostDraft) {
    setPage(Math.max(0, pages.length - 1));
    setDraftId(draft?.id ?? null);
    setReplyOpen(true);
    setTimeout(focusReplyEditor, 120);
  }
  // Zug an den nächsten Charakter in der Reihenfolge weitergeben
  function passTurn() {
    if (!turnId) return;
    const next = participantIds[(participantIds.indexOf(turnId) + 1) % participantIds.length];
    if (next && next !== turnId) store.updateScene(sceneId, { next_up: next });
  }
  function startClosing() {
    setClosing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const actionBtn =
    "flex items-center gap-1.5 rounded-md border border-border-subtle bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-[0.8125rem] text-text-secondary hover:text-text-primary";

  return (
    <div
      className="max-w-6xl mx-auto px-4 sm:px-8 pt-4 pb-8"
      data-avatars={avatarsHidden ? "hidden" : undefined}
    >
      <SceneAvatarToggle.Provider value={avatarToggle}>
      {/* Szenenkopf: Status + Charaktere + Aktions-Buttons, Datum/Ort/AU, Beschreibung */}
      <SceneHeader
        scene={scene}
        activeCharId={turnId}
        myTurn={myTurn}
        isParticipant={isParticipant}
        canReply={canReply}
        onReply={() => openReply()}
        onPassTurn={passTurn}
        closing={closing}
        setClosing={setClosing}
        search={search}
        onLock={() => setLockingScene(true)}
        download={
          !sceneLockedForMe && posts.length > 0 ? { build: buildExport, ready: !postsLoading } : undefined
        }
      />

      {/* Trennlinie zur Seite */}
      <div className="border-b border-border-subtle mb-4" />

      {lockingScene && <LockDialog sceneId={scene.id} onClose={() => setLockingScene(false)} />}

      {sceneLockedForMe && (
        <LockedOverlay
          lock={sceneLockedForMe}
          scene
          onEdit={store.isAdmin ? () => setLockingScene(true) : undefined}
        />
      )}


      {/* Trefferleiste der Post-Text-Suche */}
      {searchInput.trim() && <PostSearchBar search={search} />}

      {/* Posts (Ping-Pong), getrennt durch eine Akzentlinie */}
      <div ref={postsTop} className="flex scroll-mt-24 flex-col">
        {pagePosts.map((post, i) => {
          const c = characterHere(post.character_id);
          if (!c) return null;
          return (
            <div
              key={post.id}
              id={`post-${post.id}`}
              className={`scroll-mt-24 ${i > 0 ? "mt-7 pt-7 border-t border-accent/40" : "pt-2"}`}
            >
              {phaseStart.has(post.id) && phaseLine(phaseStart.get(post.id)!, false)}
              <PostRow
                post={post}
                character={c}
                player={player(c.player_id)}
                term={searchTerm}
                at={scene.inplay_date}
                scene={scene}
                myChars={myChars}
                extras={extras}
              />
              {phaseEnd.has(post.id) && phaseLine(phaseEnd.get(post.id)!, true)}
            </div>
          );
        })}
      </div>

      {postsLoading && !sceneLockedForMe && <p className="py-10 text-center text-[0.875rem] text-text-tertiary">Posts werden geladen …</p>}

      {/* Seitennavigation bei langen Szenen */}
      {pages.length > 1 && (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
          <button
            disabled={safePage === 0}
            onClick={() => goPage(safePage - 1)}
            className="rounded-md border border-border-subtle bg-white/[0.04] px-3 py-1.5 text-[0.8125rem] text-text-secondary hover:text-text-primary disabled:opacity-40"
          >
            ‹ Zurück
          </button>
          {pageList(safePage, pages.length).map((i, k) =>
            i === null ? (
              <span key={`gap-${k}`} className="px-1 text-[0.8125rem] text-text-tertiary">
                …
              </span>
            ) : (
            <button
              key={i}
              onClick={() => goPage(i)}
              className={`rounded-md px-3 py-1.5 text-[0.8125rem] ${
                i === safePage
                  ? "bg-accent text-black font-medium"
                  : "border border-border-subtle bg-white/[0.04] text-text-secondary hover:text-text-primary"
              }`}
            >
              {i + 1}
            </button>
            ),
          )}
          <button
            disabled={safePage === pages.length - 1}
            onClick={() => goPage(safePage + 1)}
            className="rounded-md border border-border-subtle bg-white/[0.04] px-3 py-1.5 text-[0.8125rem] text-text-secondary hover:text-text-primary disabled:opacity-40"
          >
            Weiter ›
          </button>
        </div>
      )}

      {/* Entwürfe: hängen unter der Szene, sieht nur, wer sie geschrieben hat */}
      {lastPage &&
        myDrafts
          .filter((d) => d.id !== openDraft?.id)
          .map((d) => (
            <DraftRow
              key={d.id}
              draft={d}
              scene={scene}
              canPublish={canReply}
              onEdit={() => openReply(d)}
            />
          ))}

      {/* Antwort-Editor – erst nach Klick auf „Antworten", auf der letzten Seite */}
      {canReply && replyOpen && lastPage && (
        <ReplyBox
          key={openDraft?.id ?? "new"}
          draft={openDraft}
          scene={scene}
          // Charaktere der Szene zuerst, dann die übrigen eigenen
          myChars={[...myCharsInScene, ...myChars.filter((c) => !myCharsInScene.includes(c))]}
          extras={extras}
          suggestedCharId={
            turnId && myCharsInScene.some((c) => c.id === turnId)
              ? turnId
              : (myCharsInScene[0] ?? myChars[0] ?? extras[0])?.id ?? null
          }
          onClose={() => setReplyOpen(false)}
        />
      )}

      {/* Aktionen unten wiederholt (wie im Szenenkopf) */}
      {/* Chapter-Menü (Zeitsprung) steht nur hier unten, auch bei geschlossenen Szenen */}
      {(scene.status === "active" ? canReply || isParticipant : store.chaptersReady && (isParticipant || store.isAdmin)) && (
        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          {scene.status === "active" && canReply && !replyOpen && (
            <button
              onClick={() => openReply()}
              title={myTurn ? "Du bist am Zug" : undefined}
              className={
                myTurn
                  ? "flex items-center gap-1.5 rounded-md border border-accent/70 bg-accent-soft px-3 py-1.5 text-[0.8125rem] text-text-primary"
                  : actionBtn
              }
            >
              <Icon name="message" size={14} /> Antworten
            </button>
          )}
          {scene.status === "active" && (myTurn || (store.isAdmin && !!turnId)) && scene.participant_ids.length > 2 && (
            <button onClick={passTurn} className={actionBtn} title="Zug weitergeben">
              <Icon name="arrow-right" size={14} /> Weitergeben
            </button>
          )}
          {scene.status === "active" && isParticipant && (
            <button onClick={startClosing} className={actionBtn}>
              <Icon name="check" size={14} /> Beenden
            </button>
          )}
          {store.chaptersReady && (isParticipant || store.isAdmin) && (
            <button
              onClick={() => setChapterMenu((o) => !o)}
              aria-expanded={chapterMenu}
              className={actionBtn}
              title="Neues Chapter anlegen oder eine bestehende Szene anhängen"
            >
              <Icon name="book" size={14} /> Chapter
              <Icon name="chevron-right" size={12} className={`transition-transform ${chapterMenu ? "-rotate-90" : "rotate-90"}`} />
            </button>
          )}
        </div>
      )}
      {chapterMenu && <ChapterMenu scene={scene} />}
      </SceneAvatarToggle.Provider>
    </div>
  );
}

// Szenenkopf: Status + Charaktere (aktiver markiert) links, Aktions-Buttons
// rechts (gleiche Höhe), darunter Datum/Ort/AU und Beschreibung. Nur teilnehmende
// Spieler·innen sehen die Buttons. Editier-/Beenden-Panel ersetzt den Kopf.
function SceneHeader({
  scene,
  activeCharId,
  myTurn,
  isParticipant,
  canReply,
  onReply,
  onPassTurn,
  closing,
  setClosing,
  search,
  onLock,
  download,
}: {
  scene: Scene;
  activeCharId: string | null;
  myTurn: boolean;
  isParticipant: boolean;
  canReply: boolean; // auch ohne eigenen Charakter in der Szene
  onReply: () => void;
  onPassTurn: () => void;
  closing: boolean;
  setClosing: (v: boolean) => void;
  search: SceneSearch;
  onLock: () => void;
  download?: { build: () => ExportDoc; ready: boolean };
}) {
  const {
    updateScene,
    locationsOf,
    isAdmin,
    isSubscribed,
    setSubscribed,
    currentPlayer,
    charactersOf,
    canLock,
    lockOf,
    lockedForMe,
  } = useStore();
  const character = useCharacterIn(scene);
  // Glocke: Szenen ohne eigenen Main Character lassen sich abonnieren (dann
  // zählen sie im Menü mit und klingeln). Mit eigenem Charakter ohnehin.
  const ownScene = !!currentPlayer && charactersOf(currentPlayer.id).some((c) => scene.participant_ids.includes(c.id));
  const subscribed = isSubscribed(scene.id);
  const bell = currentPlayer && !ownScene && (
    <button
      onClick={() => setSubscribed(scene.id, !subscribed)}
      title={subscribed ? "Abonniert – klicken zum Abbestellen" : "Szene abonnieren (Benachrichtigung und Ton bei neuen Posts)"}
      aria-label={subscribed ? "Szene abbestellen" : "Szene abonnieren"}
      aria-pressed={subscribed}
      className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md border border-border-subtle bg-white/[0.04] hover:bg-white/[0.08] ${
        subscribed ? "text-accent" : "text-text-tertiary hover:text-text-primary"
      }`}
    >
      <Icon name="bell" size={15} fill={subscribed ? "currentColor" : "none"} />
    </button>
  );
  // Ortsprofil zum Szenen-Ort (falls ein Eintrag existiert) → Ort anklickbar
  const loc = scene.location_name
    ? locationsOf(scene.location_area).find((l) => l.name === scene.location_name)
    : undefined;
  const openPlace = useOpenPlace();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const participants = scene.participant_ids
    .map((id) => character(id))
    .filter(Boolean) as Character[];

  function end() {
    updateScene(scene.id, {
      status: "closed",
      summary: draft.trim() || scene.summary || null,
    });
    setClosing(false);
  }

  if (editing) {
    return <SceneEditPanel scene={scene} onClose={() => setEditing(false)} />;
  }

  if (closing) {
    return (
      <div className="mb-6 rounded-xl border border-border-subtle bg-bg-surface p-4">
        <div className="text-[0.875rem] uppercase tracking-wider text-text-tertiary mb-2">
          Szene beenden – Zusammenfassung (ein Satz, optional)
        </div>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && end()}
          placeholder={scene.summary ?? "Worum ging es in dieser Szene?"}
          autoFocus
          className="w-full bg-bg-primary border border-border-subtle rounded-md px-3 py-2 text-[0.875rem] text-text-primary outline-none focus:border-white/20"
        />
        <div className="mt-3 flex items-center justify-end gap-3">
          <button
            onClick={() => setClosing(false)}
            className="text-[0.8125rem] text-text-tertiary hover:text-text-primary px-2"
          >
            Abbrechen
          </button>
          <button
            onClick={end}
            className="rounded-md bg-accent/90 hover:bg-accent text-black text-[0.8125rem] font-medium px-4 py-2"
          >
            Beenden
          </button>
        </div>
      </div>
    );
  }

  const btn =
    "flex items-center gap-1.5 rounded-md border border-border-subtle bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-[0.8125rem] text-text-secondary hover:text-text-primary";

  // Aktions-Buttons: ab `md` rechts oben neben den Charakteren, am Handy unter
  // Ort und Datum
  const actions = (
    <div className="flex flex-wrap items-center justify-end gap-2 md:flex-nowrap">
      {/* Antworten, Weitergeben, Beenden: auf dem Handy nur unter den Posts */}
      {canReply && (
        <button
          onClick={onReply}
          title={myTurn ? "Du bist am Zug" : undefined}
          className={`max-md:hidden ${
            myTurn
              ? "flex items-center gap-1.5 rounded-md border border-accent/70 bg-accent-soft px-3 py-1.5 text-[0.8125rem] text-text-primary"
              : btn
          }`}
        >
          <Icon name="message" size={14} /> Antworten
        </button>
      )}
      {/* Admins dürfen den Zug auch weitergeben, wenn gerade jemand anderes dran ist */}
      {scene.status === "active" && (myTurn || (isAdmin && !!activeCharId)) && scene.participant_ids.length > 2 && (
        <button onClick={onPassTurn} className={`max-md:hidden ${btn}`} title="Zug weitergeben">
          <Icon name="arrow-right" size={14} /> Weitergeben
        </button>
      )}
      {scene.status === "active" && isParticipant && (
        <button onClick={() => setClosing(true)} className={`max-md:hidden ${btn}`}>
          <Icon name="check" size={14} /> Beenden
        </button>
      )}
      {scene.status === "closed" && (isParticipant || isAdmin) && (
        <button
          onClick={() => updateScene(scene.id, { status: "active" })}
          className={btn}
        >
          <Icon name="flame" size={14} /> Wieder eröffnen
        </button>
      )}
      {/* Bearbeiten: Beteiligte und Admins – auch bei geschlossenen Szenen */}
      {(isParticipant || isAdmin) && (
        <button
          onClick={() => setEditing(true)}
          title="Szene bearbeiten"
          aria-label="Szene bearbeiten"
          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md border border-border-subtle bg-white/[0.04] text-text-tertiary hover:bg-white/[0.08] hover:text-text-primary"
        >
          <Icon name="edit" size={15} />
        </button>
      )}
      {bell}
      {/* Inhalt der ganzen Szene vor bestimmten Spieler*innen verstecken */}
      {canLock(scene.id, null) && (
        <button
          onClick={onLock}
          title={lockOf(scene.id, null) ? "Versteckt – ändern, vor wem" : "Szene vor bestimmten Spieler*innen verstecken"}
          aria-label="Szene verstecken"
          className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md border border-border-subtle bg-white/[0.04] hover:bg-white/[0.08] ${
            lockOf(scene.id, null) ? "text-accent" : "text-text-tertiary hover:text-text-primary"
          }`}
        >
          <Icon name="eye-off" size={15} />
        </button>
      )}
      {download && <SceneDownload build={download.build} ready={download.ready} />}
      <SceneSearchToggle search={search} />
    </div>
  );
  // Szene versteckt: Hinweis für alle anderen, vor wem – unter den Knöpfen
  const sceneLock = lockOf(scene.id, null);
  const lockNote = (className: string) =>
    sceneLock && !lockedForMe(scene.id) ? (
      <LockNote lock={sceneLock} onEdit={canLock(scene.id, null) ? onLock : undefined} className={className} />
    ) : null;

  return (
    <div className="mb-6">
      {/* Übersicht der Oberszene – klappt über die Breadcrumbs im Titel auf */}
      <StoryPanelSlot scene={scene} />
      {/* Status + Charaktere links, Aktions-Buttons rechts (gleiche Höhe). Ab `md`
          bleiben die Buttons immer rechts oben – viele Charaktere brechen links
          in sich um, statt die Buttons in die nächste Zeile zu schieben. */}
      <div className="flex flex-wrap items-start justify-between gap-3 md:flex-nowrap">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 md:flex-1">
        <StatusBadge status={scene.status} sceneId={scene.id} />
        {scene.draft && (
          <span
            title="Nur für dich sichtbar, bis du den ersten Post veröffentlichst"
            className="rounded bg-white/[0.06] px-2 py-0.5 text-[0.8125rem] uppercase tracking-wider text-text-secondary"
          >
            Entwurf
          </span>
        )}
        {scene.paused && (
          <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[0.8125rem] uppercase tracking-wider text-text-tertiary">
            pausiert
          </span>
        )}
        {scene.trigger_warning && (
          <span className="rounded-full bg-red-500/15 text-red-300/90 text-[0.8125rem] uppercase tracking-wider px-2 py-0.5">
            Triggerwarnung
          </span>
        )}
        {participants.map((c) => {
          const isTurn = scene.status === "active" && c.id === activeCharId;
          return (
            <CharacterBubble
              key={c.id}
              character={c}
              firstNameOnly
              tone={isTurn ? "accent" : undefined}
              trailing={isTurn && <Icon name="flame" size={12} className="text-accent" />}
            />
          );
        })}
        </div>

        <div className="ml-auto flex flex-col items-end gap-2 max-md:hidden md:shrink-0">
          {actions}
        </div>
      </div>

      {/* Ort als Bubble · Datum, Tageszeit (+ AU) */}
      <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.875rem] text-text-tertiary">
        {scenePlace(scene) && (
          <LocationBubble
            id={loc?.id}
            name={scenePlace(scene)}
            category={loc?.category}
            icon={scene.location_area === PHONE_AREA ? "phone" : scene.location_name.trim() ? undefined : "map"}
            // Ort ohne Eintrag (Import): Ortsseite beim Anklicken anlegen
            onClick={
              scene.location_area !== PHONE_AREA && scene.location_name.trim()
                ? () => openPlace(scene.location_area, scene.location_name.trim())
                : undefined
            }
          />
        )}
        {/* Datum gleich neben dem Ort, am Handy numerisch („27.11.2021") */}
        <span className="whitespace-nowrap">
          {scenePlace(scene) && "· "}
          <span className="md:hidden">{formatInplayDateShort(scene.inplay_date)}</span>
          <span className="max-md:hidden">{formatInplayDate(scene.inplay_date)}</span>
          {scene.inplay_time.trim() && `, ${scene.inplay_time.trim()}`}
        </span>
        {scene.au && (
          <span>
            · <AuTag scene={scene} />
          </span>
        )}
        {/* Desktop: „Versteckt vor …" rechts in derselben Zeile wie Ort und Datum */}
        {lockNote("ml-auto max-md:hidden")}
      </div>

      {/* Am Handy: Buttons unter Ort und Datum */}
      {/* Handy: Hinweis links in derselben Zeile wie die Knöpfe, spart eine Zeile */}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 md:hidden">
        {lockNote("mr-auto")}
        {actions}
      </div>

      {/* Beschreibungssatz */}
      {scene.summary && (
        <RichText html={scene.summary} className="mt-3 font-serif text-[0.875rem] italic text-text-secondary leading-relaxed" />
      )}
    </div>
  );
}

// Lupe ganz rechts neben den Aktions-Buttons: klappt beim Klick zu einem
// Suchfeld auf (durchsucht alle Posts der Szene, auch andere Seiten). Enter
// springt zum nächsten Treffer, Umschalt+Enter zum vorherigen, Esc schließt.
// Leer und ohne Fokus klappt das Feld wieder zur Lupe zusammen.
function SceneSearchToggle({ search }: { search: SceneSearch }) {
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const open = focused || !!search.term;
  return (
    <div
      className={`relative h-[30px] shrink-0 overflow-hidden rounded-md border transition-[width,background-color,border-color] duration-200 ease-out ${
        open
          ? "w-48 border-white/20 bg-bg-primary"
          : "w-[30px] border-border-subtle bg-white/[0.04] hover:bg-white/[0.08]"
      }`}
    >
      <button
        type="button"
        onMouseDown={(e) => open && e.preventDefault()}
        onClick={() => inputRef.current?.focus()}
        title="In der Szene suchen"
        aria-label="In der Szene suchen"
        tabIndex={open ? -1 : 0}
        className={`absolute inset-y-0 left-0 flex w-[28px] items-center justify-center ${
          open ? "text-text-tertiary" : "text-text-tertiary hover:text-text-primary"
        }`}
      >
        <Icon name="search" size={15} />
      </button>
      <input
        ref={inputRef}
        value={search.term}
        onChange={(e) => search.setTerm(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) search.go(e.shiftKey ? -1 : 1);
          else if (e.key === "Escape") {
            search.close();
            e.currentTarget.blur();
          }
        }}
        placeholder="In der Szene suchen…"
        aria-label="In der Szene suchen"
        tabIndex={open ? 0 : -1}
        className={`h-full w-full bg-transparent pl-[28px] pr-2 text-[16px] text-text-primary outline-none transition-opacity duration-200 sm:text-[0.8125rem] ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
    </div>
  );
}

// Trefferleiste: zählt die Treffer der ganzen Szene und springt zwischen ihnen.
function PostSearchBar({ search }: { search: SceneSearch }) {
  const none = search.count === 0;
  const btn = "flex h-6 w-6 items-center justify-center rounded-full hover:text-accent disabled:opacity-40";
  return (
    <div className="sticky top-2 z-10 mb-4 flex w-fit max-w-full items-center gap-2 rounded-full border border-border-subtle bg-bg-surface-2 py-1 pl-3 pr-1.5 text-[0.8125rem] leading-6 text-text-secondary shadow-lg">
      <span className="min-w-0 truncate text-text-primary">{search.term.trim()}</span>
      <span className="shrink-0 tabular-nums">
        {none ? "keine Treffer" : `${search.index + 1}/${search.count}`}
      </span>
      <span className="flex shrink-0 items-center">
        <button disabled={none} onClick={() => search.go(-1)} title="Vorheriger Treffer" aria-label="Vorheriger Treffer" className={btn}>
          <span className="inline-flex rotate-180">
            <Icon name="arrow-right" size={14} />
          </span>
        </button>
        <button disabled={none} onClick={() => search.go(1)} title="Nächster Treffer" aria-label="Nächster Treffer" className={btn}>
          <Icon name="arrow-right" size={14} />
        </button>
        <button onClick={search.close} title="Suche schließen" aria-label="Suche schließen" className={btn}>
          <Icon name="close" size={14} />
        </button>
      </span>
    </div>
  );
}

function PostRow({
  post,
  character,
  player,
  term,
  at,
  scene,
  myChars,
  extras,
}: {
  post: Post;
  character: Character;
  player?: ReturnType<typeof useStore>["players"][number];
  term?: string;
  at?: string; // Inplay-Datum der Szene (Alter der Charaktere zu diesem Zeitpunkt)
  scene: Scene;
  myChars: Character[]; // eigene Charaktere (Main Characters und Nebenfiguren)
  extras: Character[]; // Statist*innen, die ich (noch) nicht bespiele
}) {
  const {
    addQuote,
    currentPlayer,
    isAdmin,
    updatePost,
    deletePost,
    canWriteAs,
    charactersOf,
    myNpcs,
    updateScene,
    updateCharacter,
    lockOf,
    phaseAt,
    lockedForMe,
    canLock,
    chaptersReady,
  } = useStore();
  // „Ab hier neues Chapter" (im Bearbeiten-Dialog, nicht beim ersten Post)
  const [splitting, setSplitting] = useState(false);
  // Inhalt verstecken: vor mir versteckt → Overlay statt Text; sonst ein Hinweis,
  // vor wem (siehe components/ContentLock.tsx)
  const myLock = post.hidden ? lockedForMe(post.scene_id, post) : undefined;
  const postLock = lockOf(post.scene_id, post.id);
  // beginnt hier eine Phasensperre? (Augen-Symbol dann ebenfalls orange)
  const phaseHere = !!phaseAt(post.scene_id, post.post_number);
  const mayLock = canLock(post.scene_id, post.id);
  const [locking, setLocking] = useState(false);
  // Drehbuch-Format: der Post besteht aus Regie- und Dialogzeilen (siehe lib/script.ts)
  const script = useMemo(() => parseScript(post.content), [post.content]);
  const viewer = useScriptViewer(post.scene_id);
  const speaker = useSpeaker(viewer);
  const [editLines, setEditLines] = useState<ScriptLine[]>([]);
  // Beim Bearbeiten umschaltbar: wandelt den Post in Drehbuch bzw. Fließtext um
  const [editScript, setEditScript] = useState(false);
  // Buch- oder Forum-Formatierung: eigene Wahl des Posts, leer = wie die Szene
  const forum = isForum(scene, post.forum_format);
  const [editOwnForum, setEditOwnForum] = useState<boolean | null>(null);
  const editForum = isForum(scene, editOwnForum);
  const plainSpeaker = useSpeaker(undefined); // Vornamen, unabhängig von Handy-Kontakten
  // Vorschau beim Bearbeiten (HTML des Fließtext-Felds; Drehbuch liest die Zeilen direkt)
  const [editPreview, setEditPreview] = useState<string | null>(null);
  // Eigene Posts – oder als Admin alle – dürfen bearbeitet/gelöscht werden.
  const canModify = !!currentPlayer && (canWriteAs(character.id) || isAdmin);
  const wrapRef = useRef<HTMLDivElement>(null);
  const proseRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLDivElement>(null);
  const [quoteBtn, setQuoteBtn] = useState<{ outside: boolean; y: number; h: number; text: string } | null>(
    null,
  );
  const [editing, setEditing] = useState(false);
  // Beim Bearbeiten wählbar: als welcher Charakter der Post erscheint
  const [editCharId, setEditCharId] = useState(character.id);
  useProseEditor(editRef, editing);
  // Offene Vorschau läuft beim Schreiben mit (auch bei Formatierung über die Toolbar)
  const editPreviewOpen = editing && editPreview !== null;
  useEffect(() => {
    const el = editRef.current;
    if (!editPreviewOpen || !el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const obs = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => setEditPreview(el.innerHTML), 120);
    });
    obs.observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
    return () => {
      obs.disconnect();
      clearTimeout(timer);
    };
  }, [editPreviewOpen]);
  const [copied, setCopied] = useState(false);
  // Avatare/Signaturen ein-/ausklappen (Zustand liegt auf der Szenenseite)
  const avatars = useContext(SceneAvatarToggle);

  // Ganzen Post kopieren: nur Absätze, Kursiv und Fett – ohne Schriftart, Größe
  // und Farbe, damit Word & Co. die eigene Schrift nehmen (siehe lib/cleanCopy.ts)
  async function copy() {
    const plain = script ? scriptPlain(script, (l) => speaker(l).name) : "";
    const clean = !script && proseRef.current ? cleanCopy(proseRef.current) : null;
    const ok = script
      ? await copyRich(plain.split("\n").map((l) => `<p>${escapeHtml(l)}</p>`).join(""), plain)
      : clean
        ? await copyRich(clean.html, clean.text)
        : await copyRich(renderPost(post.content), "");
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  // Markierten Text normal kopieren (Cmd+C / Rechtsklick): ebenfalls bereinigt
  function onCopy(e: React.ClipboardEvent) {
    const root = proseRef.current;
    const sel = window.getSelection();
    if (script || !root || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return; // über mehrere Posts: wie gehabt
    const { html, text } = cleanCopy(root, range);
    if (!text) return;
    e.preventDefault();
    e.clipboardData.setData("text/html", html);
    e.clipboardData.setData("text/plain", text);
  }

  // Bei Textauswahl im Post „Zitat hinzufügen" anbieten. Die Auswahl selbst bleibt
  // stehen und lässt sich ganz normal kopieren (Tastatur oder Rechtsklick).
  function onMouseUp(e: React.MouseEvent) {
    if (e.button !== 0) return; // Rechtsklick auf die Auswahl: Browser-Menü, nichts ändern
    const sel = window.getSelection();
    const text = sel?.toString().trim() ?? "";
    if (
      !text ||
      !sel ||
      !sel.anchorNode ||
      !proseRef.current?.contains(sel.anchorNode) ||
      !wrapRef.current
    ) {
      setQuoteBtn(null);
      return;
    }
    const range = sel.getRangeAt(0);
    // erste sichtbare Zeile der Auswahl (die Gesamt-Box kann am Ende der Vorzeile
    // beginnen); daran richtet sich der Knopf aus
    const rect =
      Array.from(range.getClientRects()).find((r) => r.width > 1) ?? range.getBoundingClientRect();
    const wrap = wrapRef.current.getBoundingClientRect();
    // Knopf rechts neben dem Textblock auf Höhe der Auswahl, damit er keinen Text
    // verdeckt. Nur wenn rechts kein Platz ist (schmale Fenster), an den rechten
    // Rand oberhalb der Auswahl.
    setQuoteHover(false);
    setQuoteBtn({
      outside: window.innerWidth - wrap.right >= 56,
      y: rect.top - wrap.top,
      h: rect.height,
      text,
    });
  }

  // Der Zitat-Knopf verschwindet wieder, sobald nichts mehr im Post markiert ist,
  // und spätestens nach ein paar Sekunden (solange die Maus nicht darauf steht)
  const [quoteHover, setQuoteHover] = useState(false);
  useEffect(() => {
    if (!quoteBtn) return;
    const onSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.anchorNode || !proseRef.current?.contains(sel.anchorNode)) setQuoteBtn(null);
    };
    document.addEventListener("selectionchange", onSelection);
    const timer = quoteHover ? undefined : setTimeout(() => setQuoteBtn(null), 4000);
    return () => {
      document.removeEventListener("selectionchange", onSelection);
      clearTimeout(timer);
    };
  }, [quoteBtn, quoteHover]);

  function saveQuote() {
    if (!quoteBtn) return;
    addQuote(post.id, quoteBtn.text);
    setQuoteBtn(null);
    setQuoteHover(false);
  }

  function startEdit() {
    setQuoteBtn(null);
    setSplitting(false);
    setEditing(true);
    setEditCharId(character.id);
    setEditScript(!!script);
    setEditOwnForum(post.forum_format ?? null);
    setEditPreview(null);
    if (script) return setEditLines(script);
    setTimeout(() => {
      if (editRef.current) {
        editRef.current.innerHTML = post.content;
        editRef.current.focus();
      }
    }, 0);
  }

  // Auswahl beim Bearbeiten: eigene Charaktere; der bisherige bleibt immer drin
  // (z.B. wenn Admins einen fremden Post bearbeiten)
  const editMains = myChars.filter((c) => !c.is_npc);
  const editOptions = editMains.some((c) => c.id === character.id) ? editMains : [character, ...editMains];
  const editSearch = [...myChars.filter((c) => c.is_npc), ...extras].filter((c) => c.id !== character.id);
  const editChar = [...editOptions, ...editSearch].find((c) => c.id === editCharId) ?? character;

  // Format beim Bearbeiten wechseln: der Inhalt wird mit umgewandelt
  function convertEdit(toScript: boolean) {
    if (toScript) {
      setEditLines(proseToScript(editRef.current?.innerHTML ?? "", editChar.id));
    } else if (editRef.current) {
      editRef.current.innerHTML = scriptToProse(editLines, editChar.id, (l) => plainSpeaker(l).name);
    }
    setEditScript(toScript);
  }

  function saveEdit() {
    const newChar = editChar.id !== character.id ? editChar : null;
    if (newChar) {
      // wie beim Antworten: Statist*in wird mitbespielt, neuer Charakter steigt ein
      if (currentPlayer && tierOf(newChar) === "extra" && !(newChar.co_owner_ids ?? []).includes(currentPlayer.id)) {
        updateCharacter(newChar.id, { co_owner_ids: [...(newChar.co_owner_ids ?? []), currentPlayer.id] });
      }
      if (!scene.participant_ids.includes(newChar.id)) {
        updateScene(scene.id, { participant_ids: [...scene.participant_ids, newChar.id] });
      }
    }
    updatePost(
      post.id,
      editScript ? serializeScript(editLines) || post.content : (editRef.current?.innerHTML || post.content),
      newChar?.id,
      editOwnForum !== (post.forum_format ?? null) ? editOwnForum : undefined,
    );
    setEditing(false);
  }

  const [confirmDelete, setConfirmDelete] = useState(false);
  function remove() {
    setConfirmDelete(true);
  }

  // Gleiches Objekt über Renderings hinweg: React fasst das HTML dann nicht an und
  // die Textauswahl geht beim Einblenden des Zitat-Knopfs nicht verloren.
  const html = useMemo(
    () => ({ __html: highlightTerm(postHtml(post.content, forum), term ?? "") }),
    [post.content, forum, term],
  );
  const card = <SceneCharacterCard character={character} player={player} at={at} />;
  if (post.hidden) {
    return (
      <div className="post-row relative">
        <div className="mb-1 flex items-center justify-end">
          <span className="text-[0.75rem] text-text-tertiary">gepostet {formatDateTime(post.created_at)}</span>
        </div>
        <div className="post-layout flex flex-col md:flex-row gap-3 md:gap-7 items-start">
          {card}
          {locking && <LockDialog sceneId={post.scene_id} post={post} onClose={() => setLocking(false)} />}
          {myLock ? (
            // Admins, die sich selbst ausgesperrt haben, können hier wieder entsperren
            <LockedOverlay lock={myLock} onEdit={isAdmin ? () => setLocking(true) : undefined} />
          ) : (
            // Sperre (noch) nicht geladen: neutral, ohne Grußbotschaft
            <div className="post-box flex-1 min-w-0 py-10 text-center text-[0.875rem] text-text-tertiary">
              <Icon name="lock" size={16} className="mx-auto mb-2" />
              Dieser Post ist vor dir versteckt.
            </div>
          )}
        </div>
      </div>
    );
  }
  const prose = editing ? (
    <div className="flex-1 min-w-0">
      {/* Vorschau: so, wie der Post nach dem Speichern aussieht */}
      {editPreview !== null && (
        <div className="mb-4 rounded-lg border border-accent/30 bg-bg-primary/40 p-4">
          <div className="mb-3 text-[0.875rem] uppercase tracking-wider text-accent">Vorschau</div>
          {editScript ? (
            <ScriptView lines={parseScript(serializeScript(editLines)) ?? []} viewer={viewer} />
          ) : (
            <div
              className={`${proseClass(editForum)} text-text-primary`}
              dangerouslySetInnerHTML={{
                __html: postHtml(editPreview, editForum) || "<span style='opacity:.5'>(noch nichts geschrieben)</span>",
              }}
            />
          )}
        </div>
      )}
      {/* Charakter-Auswahl und Drehbuch-Schalter in einer Zeile. Drehbuch-Posts:
          die Sprecher*innen stehen an den Zeilen, daher keine Auswahl */}
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        {!editScript && editOptions.length + editSearch.length > 1 ? (
          <div>
            <div className="text-[0.875rem] uppercase tracking-wider text-text-tertiary">Gepostet als</div>
            <div className="mt-1">
              <CharacterSelect
                characters={editOptions}
                value={editChar.id}
                onChange={setEditCharId}
                hint={(c) => (scene.participant_ids.includes(c.id) ? null : "steigt neu ein")}
                search={{ placeholder: "SC oder Statist*in …", characters: editSearch }}
              />
            </div>
          </div>
        ) : (
          <span />
        )}
        <div className="mb-1 flex flex-wrap items-center gap-x-5 gap-y-2">
          {!editScript && (
            <Toggle checked={editForum} onChange={(on) => setEditOwnForum(ownForum(scene, on))}>
              Forum-Formatierung
            </Toggle>
          )}
          <Toggle checked={editScript} onChange={convertEdit}>
            Drehbuch
          </Toggle>
        </div>
      </div>
      {!editScript && editChar.id !== character.id && !scene.participant_ids.includes(editChar.id) && (
        <div className="-mt-2 mb-3 text-[0.8125rem] text-accent">steigt neu in die Szene ein</div>
      )}
      {editScript && (
        <ScriptEditor
          lines={editLines}
          onChange={setEditLines}
          self={editChar}
          mine={currentPlayer ? [...charactersOf(currentPlayer.id), ...myNpcs] : []}
        />
      )}
      {/* Fließtext-Feld bleibt gemountet (Umwandeln liest und schreibt es) */}
      <div className={editScript ? "hidden" : undefined}>
        <FormatBar target={editRef} className="mb-2" />
        <div
          ref={editRef}
          contentEditable
          suppressContentEditableWarning
          lang="de"
          spellCheck
          className={`reply-editor ${proseClass(editForum)} w-full min-h-[120px] rounded-md border border-border-subtle bg-bg-primary px-4 py-3 text-text-primary outline-none focus:border-white/20`}
        />
      </div>
      {!splitting && (
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        {chaptersReady && post.post_number > 1 && (
          <button
            onClick={() => setSplitting(true)}
            title="Diesen Post und alle danach in ein neues Chapter verschieben"
            className="mr-auto flex items-center gap-1.5 rounded-md border border-border-subtle bg-white/[0.04] px-3 py-1.5 text-[0.8125rem] text-text-secondary hover:bg-white/[0.08] hover:text-text-primary"
          >
            <Icon name="book" size={14} /> Ab hier neues Chapter
          </button>
        )}
        <button
          onClick={() => setEditing(false)}
          className="px-2 text-[0.8125rem] text-text-tertiary hover:text-text-primary"
        >
          Abbrechen
        </button>
        <button
          onClick={() => setEditPreview((p) => (p === null ? (editRef.current?.innerHTML ?? "") : null))}
          className={`rounded-md border border-border-subtle px-4 py-1.5 text-[0.8125rem] transition-colors ${
            editPreview !== null
              ? "bg-accent-soft border-accent/50 text-text-primary"
              : "bg-white/[0.04] hover:bg-white/[0.08] text-text-secondary hover:text-text-primary"
          }`}
        >
          {editPreview !== null ? "Vorschau aus" : "Vorschau"}
        </button>
        <button
          onClick={saveEdit}
          className="rounded-md bg-accent/90 hover:bg-accent px-4 py-1.5 text-[0.8125rem] font-medium text-black"
        >
          Speichern
        </button>
      </div>
      )}
      {splitting && (
        <SplitChapterBox
          scene={scene}
          post={post}
          beforeSplit={saveEdit}
          onCancel={() => setSplitting(false)}
        />
      )}
    </div>
  ) : (
    <div
      ref={wrapRef}
      className="post-box relative flex-1 min-w-0 select-text"
      onMouseUp={onMouseUp}
      onCopy={onCopy}
    >
      {script ? (
        <div ref={proseRef}>
          <ScriptView lines={script} viewer={viewer} term={term} />
        </div>
      ) : (
        <div
          ref={proseRef}
          className={`${proseClass(forum)} text-text-primary`}
          dangerouslySetInnerHTML={html}
        />
      )}
      {/* Signatur des Charakters (Einstellungen → Meine Charaktere): Text und/oder Bild.
          Bei Drehbuch-Posts nicht – da spricht nicht ein Charakter allein. */}
      {!script && character.profile?.signature_text && (
        <SignatureText
          html={character.profile.signature_text}
          align={character.profile.signature_align}
          className="post-signature mt-6 select-none"
        />
      )}
      {!script && character.profile?.signature_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={character.profile.signature_url}
          alt=""
          loading="lazy"
          draggable={false}
          className={`post-signature ${character.profile.signature_text ? "mt-2" : "mt-6"} ${signatureAlign(character.profile.signature_align).image} block max-w-full select-none`}
        />
      )}
      {quoteBtn && (
        <div
          // neben dem Text: mittig auf Höhe der markierten Zeile
          style={{ top: quoteBtn.outside ? quoteBtn.y + quoteBtn.h / 2 : quoteBtn.y }}
          className={`absolute z-20 flex items-center rounded-md border border-border-subtle bg-bg-surface-2 p-1 text-text-secondary shadow-lg ${
            quoteBtn.outside ? "left-full ml-3 -translate-y-1/2" : "right-0 -mt-1 -translate-y-full"
          }`}
          onMouseEnter={() => setQuoteHover(true)}
          onMouseLeave={() => setQuoteHover(false)}
        >
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={saveQuote}
            title="Zitat hinzufügen"
            aria-label="Zitat hinzufügen"
            className="flex items-center rounded p-1 hover:text-accent"
          >
            <Icon name="quote" size={14} />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="post-row group/post relative">
      {locking && <LockDialog sceneId={post.scene_id} post={post} onClose={() => setLocking(false)} />}
      {postLock && !editing && (
        // links neben der (nur beim Hovern sichtbaren) Aktionsleiste, immer sichtbar
        <LockNote
          lock={postLock}
          onEdit={mayLock ? () => setLocking(true) : undefined}
          className={script ? "mb-1" : "absolute left-0 top-0 z-10 h-6"}
        />
      )}
      {confirmDelete && (
        <ConfirmDialog
          title="Post löschen?"
          text={`Der Post von ${character.name} wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.`}
          confirmLabel="Post löschen"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            deletePost(post.id);
          }}
        />
      )}
      {!editing && (
        // Drehbuch-Posts (ohne Charakter-Karte): Mit Maus schwebt die Leiste im
        // Abstand über dem Post, statt oben Platz zu belegen oder Text zu verdecken
        <div
          className={`mb-1 -mr-1 flex items-center justify-end gap-0.5 transition-opacity focus-within:opacity-100 group-hover/post:opacity-100 [@media(hover:hover)]:opacity-0 ${
            script
              ? "[@media(hover:hover)]:absolute [@media(hover:hover)]:right-0 [@media(hover:hover)]:bottom-full [@media(hover:hover)]:z-10 [@media(hover:hover)]:mb-0.5 [@media(hover:hover)]:rounded-md [@media(hover:hover)]:bg-bg-primary [@media(hover:hover)]:pl-2"
              : ""
          }`}
        >
          {/* wann der Post wirklich geschrieben wurde (nicht das Inplay-Datum) */}
          <span className="mr-1.5 text-[0.75rem] text-text-tertiary">gepostet {formatDateTime(post.created_at)}</span>
          {avatars && (
            <button
              onClick={avatars.toggle}
              title={avatars.hidden ? "Avatare ausklappen" : "Avatare einklappen"}
              aria-label={avatars.hidden ? "Avatare ausklappen" : "Avatare einklappen"}
              className="hidden rounded p-1 text-text-tertiary md:inline-block hover:bg-white/[0.06] hover:text-accent"
            >
              <Icon name="chevron-right" size={14} className={avatars.hidden ? "" : "rotate-180"} />
            </button>
          )}
          <button
            onClick={copy}
            title={copied ? "Kopiert" : "Post kopieren (Absätze, Kursiv, Fett – ohne Schriftart)"}
            aria-label="Post kopieren"
            className={`rounded p-1 hover:bg-white/[0.06] hover:text-accent ${copied ? "text-accent" : "text-text-tertiary"}`}
          >
            <Icon name={copied ? "check" : "copy"} size={14} />
          </button>
          {mayLock && (
            <button
              onClick={() => setLocking(true)}
              title={
                postLock || phaseHere
                  ? "Versteckt – ändern, vor wem"
                  : "Post (oder alles ab hier) vor bestimmten Spieler*innen verstecken"
              }
              aria-label="Post verstecken"
              className={`rounded p-1 hover:bg-white/[0.06] hover:text-accent ${postLock || phaseHere ? "text-accent" : "text-text-tertiary"}`}
            >
              <Icon name="eye-off" size={14} />
            </button>
          )}
          {canModify && (
            <>
              <button
                onClick={startEdit}
                title="Post bearbeiten"
                className="rounded p-1 text-text-tertiary hover:bg-white/[0.06] hover:text-accent"
              >
                <Icon name="edit" size={14} />
              </button>
              <button
                onClick={remove}
                title="Post löschen"
                className="rounded p-1 text-text-tertiary hover:bg-white/[0.06] hover:text-red-400"
              >
                <Icon name="trash" size={14} />
              </button>
            </>
          )}
        </div>
      )}
      <div className="post-layout flex flex-col md:flex-row gap-3 md:gap-7 items-start">
        {/* Drehbuch-Format: nur die Zeilen, ohne die große Charakter-Karte */}
        {!script && card}
        {prose}
      </div>
    </div>
  );
}

// Post veröffentlichen (aus dem Antwortfeld oder aus einem Entwurf)
function usePublish(scene: Scene) {
  const { addPost, updateScene, updateCharacter, currentPlayer } = useStore();
  return (c: Character, html: string, lock?: NewPostLock, ownFormat?: boolean | null) => {
    // Als Statist*in antworten heißt: sie (zeitweise) bespielen
    if (currentPlayer && tierOf(c) === "extra" && !(c.co_owner_ids ?? []).includes(currentPlayer.id)) {
      updateCharacter(c.id, { co_owner_ids: [...(c.co_owner_ids ?? []), currentPlayer.id] });
    }
    // Mit einem neuen Charakter antworten heißt: in die Szene einsteigen
    if (!scene.participant_ids.includes(c.id)) {
      updateScene(scene.id, { participant_ids: [...scene.participant_ids, c.id] });
    }
    addPost(scene.id, c.id, html, lock, ownFormat);
    setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }), 50);
  };
}

// Entwurf unter der Szene: sieht aus wie ein Post, gestrichelt umrandet und nur
// für die Person sichtbar, die ihn geschrieben hat.
function DraftRow({
  draft,
  scene,
  canPublish,
  onEdit,
}: {
  draft: PostDraft;
  scene: Scene;
  canPublish: boolean; // Szene aktiv
  onEdit: () => void;
}) {
  const { player, deleteDraft, deleteScene, drafts } = useStore();
  const character = useCharacterIn(scene);
  const router = useRouter();
  const publish = usePublish(scene);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Entwurfs-Szene: mit ihrem letzten Entwurf verschwindet auch die Szene
  const lastOfDraftScene =
    !!scene.draft && drafts.filter((d) => d.scene_id === scene.id).length <= 1;
  const c = character(draft.character_id);
  const forum = isForum(scene, draft.forum_format);
  const html = useMemo(() => ({ __html: postHtml(draft.content, forum) }), [draft.content, forum]);
  const script = useMemo(() => parseScript(draft.content), [draft.content]);
  const viewer = useScriptViewer(scene.id);
  if (!c) return null;
  const btn =
    "flex items-center gap-1.5 rounded-md border border-border-subtle bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-[0.8125rem] text-text-secondary hover:text-text-primary";
  return (
    <div className="mt-7 rounded-xl border border-dashed border-border-strong p-4 sm:p-5">
      {confirmDelete && (
        <ConfirmDialog
          title="Entwurf löschen?"
          text={
            lastOfDraftScene
              ? `Der Entwurf für ${c.name} wird endgültig gelöscht – und mit ihm die Szene „${scene.title.toLowerCase()}“, die noch ein Entwurf ist. Das lässt sich nicht rückgängig machen.`
              : `Der Entwurf für ${c.name} wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.`
          }
          confirmLabel={lastOfDraftScene ? "Entwurf und Szene löschen" : "Entwurf löschen"}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            if (!lastOfDraftScene) return deleteDraft(draft.id);
            router.push("/szenen");
            deleteScene(scene.id);
          }}
        />
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="text-[0.8125rem] text-text-tertiary">
          <span className="mr-2 rounded bg-white/[0.06] px-2 py-0.5 uppercase tracking-wider text-text-secondary">
            Entwurf
          </span>
          nur für dich sichtbar · gespeichert {formatDateTime(draft.updated_at)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canPublish && (
            <button onClick={onEdit} className={btn}>
              <Icon name="edit" size={14} /> Weiterschreiben
            </button>
          )}
          {canPublish && (
            <button
              onClick={() => {
                publish(c, draft.content, undefined, draft.forum_format);
                deleteDraft(draft.id);
              }}
              className="flex items-center gap-1.5 rounded-md border border-accent/70 bg-accent-soft px-3 py-1.5 text-[0.8125rem] text-text-primary"
            >
              <Icon name="check" size={14} /> Veröffentlichen
            </button>
          )}
          <button
            onClick={() => setConfirmDelete(true)}
            className="flex items-center gap-1.5 rounded-md border border-red-400/40 px-3 py-1.5 text-[0.8125rem] text-red-300 hover:bg-red-400/10"
          >
            <Icon name="trash" size={14} /> Löschen
          </button>
        </div>
      </div>
      <div className="post-layout flex flex-col md:flex-row gap-3 md:gap-7 items-start">
        {!script && <SceneCharacterCard character={c} player={player(c.player_id)} at={scene.inplay_date} />}
        {script ? (
          <div className="post-box min-w-0 flex-1">
            <ScriptView lines={script} viewer={viewer} />
          </div>
        ) : (
          <div className={`${proseClass(forum)} min-w-0 flex-1 text-text-primary`} dangerouslySetInnerHTML={html} />
        )}
      </div>
    </div>
  );
}

function ReplyBox({
  draft,
  scene,
  myChars,
  extras,
  suggestedCharId,
  onClose,
}: {
  draft?: PostDraft; // ein gespeicherter Entwurf wird weitergeschrieben
  scene: Scene;
  myChars: Character[]; // alle eigenen Charaktere – auch die (noch) nicht in der Szene
  extras: Character[]; // Statist*innen, die ich (noch) nicht bespiele – per Suche wählbar
  suggestedCharId: string | null;
  onClose: () => void;
}) {
  const { character, player, players: lockPlayers, saveDraft, deleteDraft, canLockNewPost } = useStore();
  const publish = usePublish(scene);
  // Gleich beim Veröffentlichen vor bestimmten Spieler*innen verstecken
  const [newLock, setNewLock] = useState<NewPostLock>({ hiddenFrom: [], message: "" });
  const [pickingLock, setPickingLock] = useState(false);
  const [activeCharId, setActiveCharId] = useState<string | null>(draft?.character_id ?? suggestedCharId);
  const [preview, setPreview] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  useProseEditor(editorRef);
  // Drehbuch-Format: Zeilen-Editor statt Fließtext. Die Szene gibt nur den Start vor,
  // jeder Post lässt sich umschalten (Szenen dürfen gemischt sein).
  const [script, setScript] = useState(() => (draft ? parseScript(draft.content) !== null : isScript(scene)));
  // Ebenso Buch- oder Forum-Formatierung: leer = wie die Szene
  const [ownFormat, setOwnFormat] = useState<boolean | null>(draft?.forum_format ?? null);
  const forum = isForum(scene, ownFormat);
  const viewer = useScriptViewer(scene.id);
  const [lines, setLines] = useState<ScriptLine[]>(
    () => parseScript(draft?.content) ?? [{ k: "line", who: draft?.character_id ?? suggestedCharId, text: "" }],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!draft) setActiveCharId(suggestedCharId);
  }, [suggestedCharId, draft]);
  // Entwurf ins Feld legen (einmal beim Öffnen – das Feld gehört danach dem Browser)
  useEffect(() => {
    if (draft && editorRef.current && !parseScript(draft.content)) editorRef.current.innerHTML = draft.content;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function togglePreview() {
    setPreview((p) => (p === null ? (script ? serializeScript(lines) : (editorRef.current?.innerHTML ?? "")) : null));
  }

  // Offene Vorschau läuft beim Schreiben mit (auch bei Formatierung über die Toolbar)
  const previewOpen = preview !== null;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (previewOpen && script) setPreview(serializeScript(lines));
  }, [previewOpen, script, lines]);
  useEffect(() => {
    const el = editorRef.current;
    if (!previewOpen || script || !el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const obs = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => setPreview(el.innerHTML), 120);
    });
    obs.observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
    return () => {
      obs.disconnect();
      clearTimeout(timer);
    };
  }, [previewOpen, script]);

  const baseChar = activeCharId ? character(activeCharId) : myChars[0];
  const activeChar = baseChar ? characterIn(baseChar, scene) : undefined;

  function send() {
    const html = script ? serializeScript(lines) : (editorRef.current?.innerHTML ?? "");
    const text = script ? html : (editorRef.current?.textContent?.trim() ?? "");
    if (!activeChar || !text) return;
    publish(activeChar, html, newLock.hiddenFrom.length > 0 ? newLock : undefined, ownFormat);
    if (draft) deleteDraft(draft.id);
    if (editorRef.current) editorRef.current.innerHTML = "";
    onClose();
  }

  // Als Entwurf speichern: hängt unter der Szene, nur für mich sichtbar
  function keepDraft() {
    const html = script ? serializeScript(lines) : (editorRef.current?.innerHTML ?? "");
    const text = script ? html : (editorRef.current?.textContent?.trim() ?? "");
    if (!activeChar || !text) return;
    saveDraft(
      scene.id,
      activeChar.id,
      html,
      draft?.id,
      ownFormat !== (draft?.forum_format ?? null) ? ownFormat : undefined,
    );
    onClose();
  }

  return (
    <div id="reply-box" className="mt-10 rounded-xl border border-border-subtle bg-bg-surface p-5">
      {/* Vorschau des Posts (wie er unter dem letzten Post erscheinen würde) */}
      {preview !== null && activeChar && (
        <div className="mb-6 rounded-lg border border-accent/30 bg-bg-primary/40 p-4">
          <div className="mb-3 text-[0.875rem] uppercase tracking-wider text-accent">
            Vorschau
          </div>
          <div className="post-layout flex flex-col md:flex-row gap-3 md:gap-7 items-start">
            {!script && (
              <SceneCharacterCard
                character={activeChar}
                player={player(activeChar.player_id)}
              />
            )}
            {script ? (
              <div className="min-w-0 flex-1">
                <ScriptView lines={parseScript(preview) ?? []} viewer={viewer} />
              </div>
            ) : (
              <div
                className={`${proseClass(forum)} min-w-0 flex-1 text-text-primary`}
                dangerouslySetInnerHTML={{
                  __html:
                    postHtml(preview, forum) ||
                    "<span style='opacity:.5'>(noch nichts geschrieben)</span>",
                }}
              />
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5">
          <div>
            <div className="text-[0.875rem] uppercase tracking-wider text-text-tertiary">
              Antwort als
            </div>
            <div className="mt-1">
              {myChars.length + extras.length > 1 ? (
                <CharacterSelect
                  // In der Liste nur die Main Characters; Nebenfiguren über die Suche darunter
                  characters={myChars.filter((c) => !c.is_npc)}
                  value={activeChar?.id ?? null}
                  onChange={(id) => {
                    // Dialogzeilen des bisherigen Charakters wechseln mit
                    setLines((ls) =>
                      ls.map((l) => (l.k === "line" && l.who === activeChar?.id ? { ...l, who: id } : l)),
                    );
                    setActiveCharId(id);
                  }}
                  hint={(c) => (scene.participant_ids.includes(c.id) ? null : "steigt neu ein")}
                  // Suche: Supporting Characters, denen ich zugeordnet bin, und alle Statist*innen
                  search={{ placeholder: "SC oder Statist*in …", characters: [...myChars.filter((c) => c.is_npc), ...extras] }}
                />
              ) : (
                <div className="text-[0.875rem] text-text-primary">{activeChar?.name}</div>
              )}
            </div>
          </div>
        </div>
        {/* Pro Post umschaltbar; der jeweils andere Text bleibt erhalten */}
        <div className="mb-1 flex flex-wrap items-center gap-x-5 gap-y-2">
          {!script && (
            <Toggle checked={forum} onChange={(on) => setOwnFormat(ownForum(scene, on))}>
              Forum-Formatierung
            </Toggle>
          )}
          <Toggle
            checked={script}
            onChange={(on) => {
              setScript(on);
              setPreview(null);
            }}
          >
            Drehbuch
          </Toggle>
        </div>
      </div>
      {activeChar && !scene.participant_ids.includes(activeChar.id) && (
        <div className="-mt-2 mb-3 text-[0.8125rem] text-accent">steigt neu in die Szene ein</div>
      )}

      {script && (
        // Drehbuch-Format: Regie- und Dialogzeilen statt Fließtext
        <ScriptEditor lines={lines} onChange={setLines} self={activeChar} mine={myChars} />
      )}
      {/* Fließtext-Feld bleibt beim Umschalten gemountet, damit nichts verloren geht */}
      <div className={script ? "hidden" : undefined}>
        {/* Formatierungs-Toolbar */}
        <FormatBar target={editorRef} className="mb-2" />

        <div
          id="reply-editor"
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          lang="de"
          spellCheck
          data-placeholder={`Schreibe als ${activeChar?.name}…`}
          className={`reply-editor ${proseClass(forum)} min-h-[160px] w-full rounded-md border border-border-subtle bg-bg-primary px-4 py-3 text-[0.9375rem] leading-[1.9] text-text-primary outline-none focus:border-white/20`}
        />
      </div>

      {pickingLock && (
        <LockDialog
          sceneId={scene.id}
          initial={newLock}
          onPick={(hiddenFrom, message) => setNewLock({ hiddenFrom, message })}
          onClose={() => setPickingLock(false)}
        />
      )}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
        <span className="mr-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.875rem] text-text-tertiary">
          {canLockNewPost && (
            <button
              onClick={() => setPickingLock(true)}
              title="Den Post gleich beim Veröffentlichen vor bestimmten Spieler*innen verstecken"
              className={`inline-flex items-center gap-1 text-[0.8125rem] hover:text-accent ${
                newLock.hiddenFrom.length > 0 ? "text-accent" : "text-text-tertiary"
              }`}
            >
              <Icon name="eye-off" size={14} />
              {newLock.hiddenFrom.length > 0
                ? `Versteckt vor ${newLock.hiddenFrom
                    .map((id) => lockPlayers.find((p) => p.id === id)?.username)
                    .filter(Boolean)
                    .join(", ")}`
                : "Verstecken vor …"}
            </button>
          )}
          <span>
            {draft
              ? "Entwurf – nur für dich sichtbar"
              : script
                ? ""
                : "Formatierung wird beim Einfügen übernommen"}
          </span>
        </span>
        <button
          onClick={onClose}
          className="px-2 text-[0.8125rem] text-text-tertiary hover:text-text-primary"
        >
          Abbrechen
        </button>
        <button
          onClick={togglePreview}
          className={`rounded-md border border-border-subtle px-4 py-2 text-[0.8125rem] transition-colors ${
            preview !== null
              ? "bg-accent-soft border-accent/50 text-text-primary"
              : "bg-white/[0.04] hover:bg-white/[0.08] text-text-secondary hover:text-text-primary"
          }`}
        >
          {preview !== null ? "Vorschau aus" : "Vorschau"}
        </button>
        <button
          onClick={keepDraft}
          title="Hängt unter der Szene, bleibt aber nur für dich sichtbar, bis du ihn veröffentlichst"
          className="rounded-md border border-border-subtle bg-white/[0.04] px-4 py-2 text-[0.8125rem] text-text-secondary transition-colors hover:bg-white/[0.08] hover:text-text-primary"
        >
          {draft ? "Entwurf speichern" : "Als Entwurf speichern"}
        </button>
        <button
          onClick={send}
          className="rounded-md bg-white/[0.1] hover:bg-white/[0.16] border border-border-subtle px-5 py-2 text-[0.8125rem] text-text-primary transition-colors"
        >
          {draft ? "Veröffentlichen" : "Senden"}
        </button>
      </div>
    </div>
  );
}
