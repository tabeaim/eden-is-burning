"use client";

import { useOpenPlace } from "./LocationCategoryPicker";
import { PHONE_AREA } from "@/lib/phone";
import Link from "next/link";
import { useContextMenu } from "./ContextMenu";
import { characterImage } from "@/lib/avatar";
import { useCharacterIn } from "@/lib/use-versions";
import { joinNamesAnd } from "@/lib/format";
import { useStore, whoseTurn } from "@/lib/store";
import {
  formatDateTimeShort,
  formatInplayDateShort,
} from "@/lib/format";
import type { Character, Scene } from "@/lib/types";
import { chatHref, newestMessage, sceneHref, sceneKind, scenePlace } from "@/lib/chats";
import { Icon } from "./Icon";
import { Bubble } from "./Bubble";
import { ChapterBadge, ChapterTag } from "./Chapters";

// Szenen-Boxen – es gibt genau drei Varianten (siehe DESIGN.md):
//  1. SceneCard – ausführliche Karte: Szenen-Übersicht, Dashboard, Ortsprofil
//  2. SceneRow  – kompakte Zeile für schmale Spalten (Dashboard „letzte 24h", Karte)
//  3. SceneTableRow – Tabellenzeile (Szenenliste der Profile)
// Alle tragen links das Streichholz als Status (statt „aktiv"/„geschlossen"-Tags).

// Status als Streichholz: brennt orange, solange der neueste Post ungelesen ist;
// sonst grau und ohne Flamme; bei geschlossenen Szenen abgebrannt mit Rauch.
// Anruf-Szenen tragen stattdessen einen Telefonhörer (klingelt bei neuem Post,
// durchgestrichen, wenn geschlossen), SMS-Szenen eine Sprechblase wie in der
// Szenenübersicht.
export function SceneMatch({ scene, size = 20 }: { scene: Scene; size?: number }) {
  const { isSceneNew, isChatFresh } = useStore();
  const closed = scene.status === "closed";
  const unread =
    !closed && (scene.chat_id ? isChatFresh(scene.chat_id, scene.id) : isSceneNew(scene.id));
  const kind = sceneKind(scene);
  const call = kind === "call";
  const sms = kind === "sms";
  // Hörer und Sprechblase wirken bei gleicher Größe wuchtiger als das schlanke
  // Streichholz (Sprechblase im Verhältnis wie in der Szenenübersicht: 26 zu 38)
  const iconSize = call ? Math.round(size * 0.7) : sms ? Math.round(size * 0.68) : size;
  return (
    <span
      title={`${call ? "Anruf · " : sms ? "SMS · " : ""}${closed ? "geschlossen" : unread ? "aktiv · neuer Post" : "aktiv"}`}
      className={`shrink-0 ${unread ? "text-accent" : "text-text-tertiary"} ${
        closed ? "opacity-70" : ""
      }`}
    >
      {call || sms ? (
        <span className="flex items-center justify-center" style={{ width: size, height: size }}>
          <Icon
            name={sms ? "message" : closed ? "call-ended" : unread ? "call-ringing" : "call"}
            size={iconSize}
          />
        </span>
      ) : (
        <Icon name={closed ? "match-burnt" : unread ? "match-lit" : "match"} size={size} />
      )}
    </span>
  );
}

// Alternate Universe in der Faktenzeile: AU-Icon (gespaltener Zeitstrahl) + Name
// des AUs in Kursiv; ohne Namen steht „AU".
export function AuTag({ scene }: { scene: Scene }) {
  if (!scene.au) return null;
  return (
    <span title="Alternate Universe" className="inline-flex items-center gap-1 align-bottom">
      <Icon name="au" size={14} />
      <span className="italic">{scene.au_name || "AU"}</span>
    </span>
  );
}

// Die ganze Box führt zur Szene (Titel-Link, über die Box gestreckt); einzelne
// Stellen darin können eigene Ziele haben (z.B. „Letzter Post" → neuester Post).
// Rechtsklick auf eine Szenenbox: gelesen/ungelesen umschalten (nur wenn die
// Szene Posts hat – sonst gibt es nichts zu lesen).
function useSceneMenu(scene: Scene) {
  const { isSceneNew, markSceneSeen, markSceneUnread, postsOf } = useStore();
  const hasPosts = postsOf(scene.id).length > 0;
  return useContextMenu(
    !hasPosts
      ? []
      : isSceneNew(scene.id)
        ? [{ label: "Als gelesen markieren", onClick: () => markSceneSeen(scene.id) }]
        : [{ label: "Als ungelesen markieren", onClick: () => markSceneUnread(scene.id) }],
  );
}

const STRETCHED = "after:absolute after:inset-0 after:content-['']";

// Letzter Beitrag einer Szene und wohin er führt – bei SMS-Szenen die zuletzt
// geschriebene Nachricht im Chat auf dem Handy.
export function useLastEntry(scene: Scene) {
  const { postsOf, chatMessages } = useStore();
  if (scene.chat_id) {
    const last = newestMessage(chatMessages.filter((m) => m.scene_id === scene.id));
    return {
      posts: [],
      last: last ?? null,
      lastHref: last ? chatHref(scene.chat_id, last.id) : "",
      what: "Letzte Nachricht",
      none: "Noch keine Nachricht",
    };
  }
  const posts = postsOf(scene.id);
  const last = posts.length ? posts[posts.length - 1] : null;
  return {
    posts,
    last,
    lastHref: last ? `/szenen/${scene.id}#post-${last.id}` : "",
    what: "Letzter Post",
    none: "Noch kein Post",
  };
}

// Ort in der Faktenzeile: bleibt reiner Text, führt aber aufs Ortsprofil. Orte
// ohne eigenen Eintrag (Altbestand, Import) bekommen ihn beim Anklicken. Ohne Ortsnamen steht
// die Gegend da; fehlt auch die, entfällt die Angabe samt Trennpunkt.
function SceneLocation({ scene, sep = true }: { scene: Scene; sep?: boolean }) {
  const { locationsOf } = useStore();
  const openPlace = useOpenPlace();
  const place = scenePlace(scene);
  if (!place) return null;
  const dot = sep ? " · " : null;
  const loc = scene.location_name
    ? locationsOf(scene.location_area).find((l) => l.name === scene.location_name)
    : undefined;
  if (!loc && scene.location_name.trim() && scene.location_area !== PHONE_AREA)
    return (
      <>
        <button
          type="button"
          onClick={() => openPlace(scene.location_area, scene.location_name.trim())}
          title="Ortsseite anlegen und öffnen"
          className="relative z-10 hover:text-accent hover:underline"
        >
          {place}
        </button>
        {dot}
      </>
    );
  if (!loc)
    return (
      <>
        {place}
        {dot}
      </>
    );
  return (
    <>
      <Link
        href={`/orte/${loc.id}`}
        title="Zum Ortsprofil"
        className="relative z-10 hover:text-accent hover:underline"
      >
      {scene.location_name}
      </Link>
      {dot}
    </>
  );
}

// Ausführliche Karte, zweizeilig: Streichholz, Titel; darunter links alle Beteiligten
// in einer Bubble (wer dran ist, ist markiert) und Ort · Datum; rechts daneben der letzte Post mit Datum und
// Uhrzeit (Klick springt zum neuesten Post).
export function SceneCard({
  scene,
  href,
  muted = false,
  compact = false,
}: {
  scene: Scene;
  href?: string; // abweichendes Ziel, z.B. Sprung zu einem Suchtreffer
  muted?: boolean;
  // Reduziert (Charakterprofil): Beteiligte nur als zusammengerückte Avatare +
  // Vornamen, ohne Bubbles und ohne die Zeile zum letzten Post
  compact?: boolean;
}) {
  const character = useCharacterIn(scene);
  const participants = scene.participant_ids
    .map((id) => character(id))
    .filter(Boolean) as Character[];
  const { posts, last: lastPost, lastHref, what, none } = useLastEntry(scene);
  const { onContextMenu, menu } = useSceneMenu(scene);
  // wer am Zug ist (nur in aktiven Szenen markiert)
  const turnId = scene.status === "active" ? whoseTurn(scene, posts) : null;
  const info = (
    <div className="truncate text-[0.875rem] text-text-tertiary">
      <SceneLocation scene={scene} />
      {formatInplayDateShort(scene.inplay_date)}
      {scene.au && (
        <>
          {" · "}
          <AuTag scene={scene} />
        </>
      )}
    </div>
  );

  return (
    <div
      onContextMenu={onContextMenu}
      className={`relative flex items-center gap-4 rounded-xl border border-border-subtle px-4 py-3.5 transition-colors hover:bg-white/[0.03] ${
        muted ? "bg-bg-surface/60" : "bg-bg-surface"
      }`}
    >
      {menu}
      {/* Streichholz groß, vertikal mittig über die ganze Karte */}
      <SceneMatch scene={scene} size={38} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          {/* Titel immer einzeilig, zu lange werden mit … gekürzt (ganz im Tooltip) */}
          <h3 className="min-w-0 truncate font-serif text-[1rem] text-text-primary leading-tight" title={scene.title}>
            <Link href={href ?? sceneHref(scene)} className={STRETCHED}>
              {scene.title.toLowerCase()}
            </Link>
          </h3>
          <div className="flex shrink-0 items-center gap-1.5">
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
              <span className="text-[0.8125rem] uppercase tracking-wider text-red-300/80">
                TW
              </span>
            )}
          </div>
        </div>

        {/* Chapter einer Oberszene: Etikett in eigener Zeile unter dem Titel */}
        {scene.story_id && (
          <div className="mt-1 flex min-w-0">
            <ChapterBadge scene={scene} />
          </div>
        )}

        {compact ? (
          <>
            <div className="mt-1">{info}</div>
            <div className="mt-2 flex items-center gap-2 text-[0.8125rem] text-text-tertiary">
              <span className="flex shrink-0 -space-x-2">
                {participants.map((c) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={c.id}
                    src={characterImage(c)}
                    alt=""
                    className="h-6 w-6 rounded-full object-cover ring-2 ring-bg-surface"
                  />
                ))}
              </span>
              <span className="min-w-0 truncate">{joinNamesAnd(participants.map((c) => c.name.split(" ")[0]))}</span>
            </div>
          </>
        ) : (
          // Zweite Zeile: alle Beteiligten in einer Bubble und Ort · Datum – bricht
          // nicht um; was nicht passt, wird mit … gekürzt
          <div className="mt-2 flex min-w-0 items-center gap-3">
            <Bubble
              className="min-w-0 max-w-[65%] shrink-0 whitespace-nowrap"
              leading={
                <span className="flex shrink-0 -space-x-1.5">
                  {participants.map((c) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={c.id}
                      src={characterImage(c)}
                      alt=""
                      className={`h-5 w-5 rounded-full object-cover ring-2 ${
                        c.id === turnId ? "ring-accent" : "ring-bg-surface"
                      }`}
                    />
                  ))}
                </span>
              }
            >
              {/* „A, B & C" – immer ein & vor dem letzten Namen; was nicht passt,
                  endet mit … Wer dran ist: Name in der Akzentfarbe mit Flamme */}
              <span className="min-w-0 truncate">
              {participants.map((c, n) => (
                <span key={c.id} className={c.id === turnId ? "text-accent" : undefined}>
                  {n > 0 && n === participants.length - 1 && <span className="text-text-secondary">&amp;&nbsp;</span>}
                  {c.name.split(" ")[0]}
                  {c.id === turnId && <Icon name="flame" size={12} className="ml-0.5 inline-block align-[-0.1em]" />}
                  {participants.length > 2 && n < participants.length - 2 && (
                    <span className="text-text-secondary">,</span>
                  )}
                  {n < participants.length - 1 && " "}
                </span>
              ))}
              </span>
            </Bubble>
            <div className="min-w-0 flex-1 truncate">{info}</div>
          </div>
        )}
      </div>
      {/* rechts, über beide Zeilen: der letzte Post (Klick springt dorthin) */}
      {!compact && (
        <div className="shrink-0 text-right text-[0.8125rem] leading-snug text-text-tertiary">
          {lastPost ? (
            <Link
              href={lastHref}
              title="Zum neuesten Beitrag springen"
              className="group/last relative z-10 block hover:text-accent"
            >
              <div className="text-text-secondary group-hover/last:text-accent group-hover/last:underline">{what}</div>
              <div className="group-hover/last:underline">{formatDateTimeShort(lastPost.created_at)}</div>
            </Link>
          ) : (
            none
          )}
        </div>
      )}
    </div>
  );
}

// Kompakte Zeile, überall gleich aufgebaut: Streichholz, Titel, Ort · Datum
// (numerisch); rechts wer zuletzt gepostet hat und wann (Klick springt zum
// neuesten Post).
export function SceneRow({ scene }: { scene: Scene }) {
  const character = useCharacterIn(scene);
  const { last: lastPost, lastHref } = useLastEntry(scene);
  const lastChar = lastPost ? character(lastPost.character_id) : undefined;
  const { onContextMenu, menu } = useSceneMenu(scene);

  return (
    <div
      onContextMenu={onContextMenu}
      className="relative flex items-center gap-3 rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2.5 hover:bg-white/[0.03] transition-colors"
    >
      {menu}
      <SceneMatch scene={scene} size={24} />
      <div className="min-w-0 flex-1">
        <div className="font-serif text-[0.875rem] text-text-primary truncate">
          <Link href={sceneHref(scene)} className={STRETCHED}>
            {scene.title.toLowerCase()}
          </Link>
        </div>
        <div className="text-[0.875rem] text-text-tertiary truncate">
          <SceneLocation scene={scene} />
          {formatInplayDateShort(scene.inplay_date)}
          {scene.story_id && (
            <>
              {" · "}
              <ChapterTag scene={scene} />
            </>
          )}
        </div>
      </div>
      {lastPost && (
        <Link
          href={lastHref}
          title="Zum neuesten Beitrag springen"
          className="group/last relative z-10 shrink-0 text-right text-[0.875rem]"
        >
          {lastChar && (
            <div className="text-text-secondary group-hover/last:text-accent group-hover/last:underline">
              {lastChar.name.split(" ")[0]}
            </div>
          )}
          <div className="text-text-tertiary group-hover/last:text-accent group-hover/last:underline">
            {formatDateTimeShort(lastPost.created_at)}
          </div>
        </Link>
      )}
    </div>
  );
}

// Tabellenzeile (Szenenliste in Charakter- und Spieler*innen-Profil): eine Szene pro
// Zeile, die Spalten stehen in SCENE_TABLE_COLS und gelten auch für den Tabellenkopf
// in SceneFilterList. Unter md bleiben Streichholz, Titel (darunter Ort · Datum) und
// der letzte Post.
// Ab md kommen die Spaltenbreiten aus der CSS-Variable --scene-cols, die
// SceneFilterList setzt (Breiten sind dort verschiebbar).
export const SCENE_TABLE_COLS =
  "grid grid-cols-[1.75rem_minmax(0,1fr)_auto] md:grid-cols-(--scene-cols) items-center gap-x-4";

// castIds: Reihenfolge der Beteiligten (Gegenpart zuerst, siehe SceneFilterList);
// ohne Angabe die Zugfolge der Szene.
export function SceneTableRow({ scene, castIds }: { scene: Scene; castIds?: string[] }) {
  const character = useCharacterIn(scene);
  const participants = (castIds ?? scene.participant_ids)
    .map((id) => character(id))
    .filter(Boolean) as Character[];
  const { posts, last, lastHref, none } = useLastEntry(scene);
  const lastChar = last ? character(last.character_id) : undefined;
  const turnId = scene.status === "active" ? whoseTurn(scene, posts) : null;
  const { onContextMenu, menu } = useSceneMenu(scene);
  const date = formatInplayDateShort(scene.inplay_date);

  return (
    <div
      role="row"
      onContextMenu={onContextMenu}
      className={`relative border-b border-border-subtle px-3 py-2.5 transition-colors last:border-b-0 hover:bg-white/[0.03] ${SCENE_TABLE_COLS}`}
    >
      {menu}
      <span role="cell" className="flex justify-center">
        <SceneMatch scene={scene} size={24} />
      </span>

      {/* Titel, darunter Chapter, AU und Tags; mobil zusätzlich Ort · Datum */}
      <div role="cell" className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate font-serif text-[0.9375rem] leading-tight text-text-primary" title={scene.title}>
            <Link href={sceneHref(scene)} className={STRETCHED}>
              {scene.title.toLowerCase()}
            </Link>
          </span>
          {scene.draft && (
            <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-px text-[0.6875rem] uppercase tracking-wider text-text-secondary">
              Entwurf
            </span>
          )}
          {scene.paused && (
            <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-px text-[0.6875rem] uppercase tracking-wider text-text-tertiary">
              pausiert
            </span>
          )}
          {scene.trigger_warning && (
            <span className="shrink-0 text-[0.6875rem] uppercase tracking-wider text-red-300/80">TW</span>
          )}
        </div>
        {(scene.story_id || scene.au) && (
          <div className="mt-0.5 truncate text-[0.8125rem] text-text-tertiary">
            {scene.story_id && <ChapterTag scene={scene} />}
            {scene.story_id && scene.au && " · "}
            {scene.au && <AuTag scene={scene} />}
          </div>
        )}
        <div className="mt-0.5 truncate text-[0.8125rem] text-text-tertiary md:hidden">
          <SceneLocation scene={scene} />
          {date}
        </div>
      </div>

      {/* Beteiligte: Avatare + Vornamen, wer dran ist in der Akzentfarbe */}
      <div role="cell" className="hidden min-w-0 items-center gap-2 text-[0.8125rem] text-text-secondary md:flex">
        <span className="flex shrink-0 -space-x-1.5">
          {participants.map((c) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={c.id}
              src={characterImage(c)}
              alt=""
              className={`h-5 w-5 rounded-full object-cover ring-2 ${c.id === turnId ? "ring-accent" : "ring-bg-surface"}`}
            />
          ))}
        </span>
        <span className="min-w-0 truncate">
          {/* Namen führen aufs Charakterprofil (liegen über dem Zeilen-Link) */}
          {participants.map((c, n) => (
            <span key={c.id}>
              {n > 0 && (n === participants.length - 1 ? " & " : ", ")}
              <Link
                href={`/charaktere/${c.id}`}
                title={c.name}
                className={`relative z-10 hover:text-accent hover:underline ${c.id === turnId ? "text-accent" : ""}`}
              >
                {c.name.split(" ")[0]}
              </Link>
            </span>
          ))}
        </span>
      </div>

      <div role="cell" className="hidden min-w-0 truncate text-[0.8125rem] text-text-tertiary md:block">
        <SceneLocation scene={scene} sep={false} />
      </div>
      <div role="cell" className="hidden text-[0.8125rem] tabular-nums text-text-tertiary md:block">
        {date}
      </div>

      {/* Letzter Beitrag: wer und wann – Klick springt dorthin */}
      <div role="cell" className="text-right text-[0.8125rem] leading-snug md:text-left">
        {last ? (
          <Link
            href={lastHref}
            title="Zum neuesten Beitrag springen"
            className="group/last relative z-10 block"
          >
            {lastChar && (
              <div className="truncate text-text-secondary group-hover/last:text-accent group-hover/last:underline">
                {lastChar.name.split(" ")[0]}
              </div>
            )}
            <div className="tabular-nums text-text-tertiary group-hover/last:text-accent group-hover/last:underline">
              {formatDateTimeShort(last.created_at)}
            </div>
          </Link>
        ) : (
          <span className="text-text-tertiary">{none}</span>
        )}
      </div>
    </div>
  );
}
