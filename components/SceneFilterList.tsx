"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Scene } from "@/lib/types";
import { SCENE_KINDS, newestMessage, sceneKind, scenePlace, type SceneKind } from "@/lib/chats";
import { SCENE_TABLE_COLS, SceneTableRow } from "./SceneCard";
import { inplayComparator } from "@/lib/format";
import { useStore } from "@/lib/store";

type Status = "all" | "active" | "closed";
const STATUS: [Status, string][] = [
  ["all", "Alle"],
  ["active", "Aktiv"],
  ["closed", "Abgeschlossen"],
];
const KIND_PLURAL: Record<SceneKind, string> = { scene: "Szenen", call: "Anrufe", sms: "SMS" };

// Spalten der Tabelle (ohne die feste Status-Spalte vorn). `desc`: erste
// Sortierrichtung beim Anklicken – Daten neueste zuerst, Texte A–Z. `mobile`:
// Spalte bleibt auch unter md sichtbar.
type Col = "title" | "cast" | "place" | "inplay" | "activity";
const COLS: { key: Col; label: string; desc: boolean; mobile?: boolean }[] = [
  { key: "title", label: "Szene", desc: false, mobile: true },
  { key: "cast", label: "Beteiligte", desc: false },
  { key: "place", label: "Ort", desc: false },
  { key: "inplay", label: "In-Game", desc: true },
  { key: "activity", label: "Letzter Post", desc: true, mobile: true },
];
// Standardbreiten in px; gespeichert wird pro Gerät, als Anteile (fr), damit die
// Tabelle immer die ganze Breite füllt
const DEFAULT_WIDTHS = [300, 220, 150, 90, 140];
const MIN_WIDTH = 64;
const WIDTHS_KEY = "eden.sceneTable.widths";
// Ab so vielen Szenen wird die Tabelle in Seiten geteilt
const PAGE_SIZE = 10;

function savedWidths(): number[] {
  if (typeof window === "undefined") return DEFAULT_WIDTHS;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(WIDTHS_KEY) ?? "null");
    if (Array.isArray(saved) && saved.length === DEFAULT_WIDTHS.length && saved.every((n) => typeof n === "number" && n > 0))
      return saved;
  } catch {}
  return DEFAULT_WIDTHS;
}

const pill = (active: boolean) =>
  `rounded-full px-3.5 py-1.5 text-[0.8125rem] transition-colors ${
    active
      ? "bg-accent text-black font-medium"
      : "bg-white/[0.04] text-text-secondary hover:text-text-primary"
  }`;

// Szenenliste der Profile (Charakter, Spieler*in) als Tabelle. Darüber einfache
// Filter – Status (Alle · Aktiv · Abgeschlossen) und Art (Szenen · Anrufe · SMS,
// mehrere wählbar, nur wenn es mehr als eine gibt). Sortiert wird per Klick auf
// den Spaltenkopf (nochmal klicken dreht die Richtung um), Standard: In-Game,
// das Neueste zuerst. Die Spaltenbreiten lassen sich an den Kanten im Kopf
// verschieben (Doppelklick setzt zurück) und bleiben pro Gerät gespeichert.
export function SceneFilterList({ scenes, ownIds = [] }: { scenes: Scene[]; ownIds?: string[] }) {
  const { postsOf, chatMessages, character } = useStore();
  const [kinds, setKinds] = useState<SceneKind[]>([]);
  const [status, setStatus] = useState<Status>("all");
  const [sort, setSort] = useState<{ col: Col; desc: boolean }>({ col: "inplay", desc: true });
  const [page, setPage] = useState(0);
  const [widths, setWidths] = useState<number[]>(savedWidths);
  const headRefs = useRef<(HTMLElement | null)[]>([]);
  const present = SCENE_KINDS.filter((k) => scenes.some((s) => sceneKind(s) === k.value));

  // Kante zwischen Spalte i und i+1 ziehen: die beiden tauschen Breite, der Rest
  // bleibt stehen. Gerechnet wird in gemessenen px.
  const startResize = (i: number) => (e: ReactPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const px = headRefs.current.map((el, n) => el?.getBoundingClientRect().width ?? widths[n]);
    const x0 = e.clientX;
    let next = px;
    const move = (ev: PointerEvent) => {
      const total = px[i] + px[i + 1];
      const a = Math.min(Math.max(px[i] + ev.clientX - x0, MIN_WIDTH), total - MIN_WIDTH);
      next = px.map((w, n) => (n === i ? a : n === i + 1 ? total - a : w));
      setWidths(next);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.cursor = "";
      try {
        localStorage.setItem(WIDTHS_KEY, JSON.stringify(next.map((w) => Math.round(w))));
      } catch {}
    };
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const resetWidths = () => {
    setWidths(DEFAULT_WIDTHS);
    try {
      localStorage.removeItem(WIDTHS_KEY);
    } catch {}
  };

  // Zeitpunkt der letzten Aktivität: neuester Post / neueste Nachricht, sonst die
  // Erstellung der Szene
  const lastActive = (s: Scene): string => {
    if (s.chat_id)
      return newestMessage(chatMessages.filter((m) => m.scene_id === s.id))?.created_at ?? s.created_at;
    const posts = postsOf(s.id);
    return posts.length ? posts[posts.length - 1].created_at : s.created_at;
  };
  // Beteiligte aus Sicht des Profils: die Gegenparts vorne – wer zuerst in der
  // Szene gepostet hat zuerst, wer noch nicht gepostet hat danach (in Zugfolge) –,
  // die eigenen Charaktere (ownIds) am Ende. So sortiert „Beteiligte" alle Szenen
  // mit derselben Person zusammen.
  const own = new Set(ownIds);
  const castIds = (s: Scene): string[] => {
    const authors = s.chat_id
      ? chatMessages
          .filter((m) => m.scene_id === s.id && m.kind !== "date")
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((m) => m.character_id)
      : postsOf(s.id).map((p) => p.character_id);
    const firstAt = (id: string) => {
      const n = authors.indexOf(id);
      return n === -1 ? Infinity : n;
    };
    const others = s.participant_ids
      .filter((id) => !own.has(id))
      .map((id, n) => ({ id, n }))
      .sort((a, b) => firstAt(a.id) - firstAt(b.id) || a.n - b.n)
      .map((x) => x.id);
    return [...others, ...s.participant_ids.filter((id) => own.has(id))];
  };
  const casts = new Map(scenes.map((s) => [s.id, castIds(s)]));
  const castOf = (s: Scene) =>
    (casts.get(s.id) ?? []).map((id) => character(id)?.name.split(" ")[0] ?? "").join(" ");
  const byText = (f: (s: Scene) => string) => (a: Scene, b: Scene) =>
    f(a).localeCompare(f(b), "de", { sensitivity: "base" });
  const compareInplay = inplayComparator(scenes);
  const compare: Record<Col, (a: Scene, b: Scene) => number> = {
    title: byText((s) => s.title),
    cast: byText(castOf),
    place: byText(scenePlace),
    inplay: compareInplay,
    activity: (a, b) => (active.get(a.id) ?? "").localeCompare(active.get(b.id) ?? ""),
  };

  const filtered = scenes.filter(
    (s) => (kinds.length === 0 || kinds.includes(sceneKind(s))) && (status === "all" || s.status === status),
  );
  const active = new Map(sort.col === "activity" ? filtered.map((s) => [s.id, lastActive(s)]) : []);
  const shown = [...filtered].sort((a, b) => {
    const r = compare[sort.col](a, b);
    // bei Gleichstand In-Game, das Neueste zuerst
    return (sort.desc ? -r : r) || compareInplay(b, a);
  });

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  const cols = `1.75rem ${widths.map((w) => `minmax(0,${w}fr)`).join(" ")}`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap gap-1.5">
          {STATUS.map(([key, label]) => (
            <button key={key} aria-pressed={status === key} onClick={() => {
                setStatus(key);
                setPage(0);
              }} className={pill(status === key)}>
              {label}
            </button>
          ))}
        </div>
        {present.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {present.map((k) => (
              <button
                key={k.value}
                aria-pressed={kinds.includes(k.value)}
                onClick={() => {
                  setKinds((cur) => (cur.includes(k.value) ? cur.filter((x) => x !== k.value) : [...cur, k.value]));
                  setPage(0);
                }}
                className={pill(kinds.includes(k.value))}
              >
                {KIND_PLURAL[k.value]}
              </button>
            ))}
          </div>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="text-[0.875rem] text-text-tertiary">Keine Szenen für diese Filter.</p>
      ) : (
        <div
          role="table"
          style={{ ["--scene-cols" as string]: cols }}
          className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
        >
          <div
            role="row"
            className={`border-b border-border-subtle px-3 py-1.5 text-[0.6875rem] uppercase tracking-wider text-text-tertiary ${SCENE_TABLE_COLS}`}
          >
            <span role="columnheader" aria-label="Status" />
            {COLS.map((c, i) => {
              const active = sort.col === c.key;
              return (
                <span
                  key={c.key}
                  role="columnheader"
                  aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
                  ref={(el) => {
                    headRefs.current[i] = el;
                  }}
                  className={`relative min-w-0 ${c.mobile ? "" : "hidden md:block"} ${
                    c.key === "activity" ? "text-right md:text-left" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSort((cur) => (cur.col === c.key ? { col: c.key, desc: !cur.desc } : { col: c.key, desc: c.desc }));
                      setPage(0);
                    }}
                    title={`Nach „${c.label}" sortieren`}
                    className={`max-w-full truncate py-1 uppercase tracking-wider transition-colors hover:text-text-primary ${
                      active ? "text-accent" : ""
                    }`}
                  >
                    {c.label}
                    <span className={`ml-1 inline-block w-2 ${active ? "" : "invisible"}`}>{sort.desc ? "↓" : "↑"}</span>
                  </button>
                  {/* Griff zum Verschieben der Kante zur nächsten Spalte (nur ab md) */}
                  {i < COLS.length - 1 && (
                    <span
                      role="separator"
                      aria-orientation="vertical"
                      title="Spaltenbreite verschieben (Doppelklick: zurücksetzen)"
                      onPointerDown={startResize(i)}
                      onDoubleClick={resetWidths}
                      className="group/resize absolute -right-4 top-0 z-10 hidden h-full w-4 cursor-col-resize touch-none justify-center md:flex"
                    >
                      <span className="h-full w-px bg-border-subtle transition-colors group-hover/resize:bg-accent" />
                    </span>
                  )}
                </span>
              );
            })}
          </div>
          {visible.map((s) => (
            <SceneTableRow key={s.id} scene={s} castIds={casts.get(s.id)} />
          ))}
        </div>
      )}
      {pages > 1 && <Pager page={current} pages={pages} onPage={setPage} total={shown.length} />}
    </>
  );
}

// Seitenzahlen unter der Tabelle: Pfeile vor/zurück, dazwischen die Seiten; bei
// vielen Seiten nur erste, letzte und die um die aktuelle, Lücken als …
function Pager({
  page,
  pages,
  total,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (n: number) => void;
}) {
  const nums: (number | null)[] = [];
  for (let n = 0; n < pages; n++) {
    if (n === 0 || n === pages - 1 || Math.abs(n - page) <= 1) nums.push(n);
    else if (nums[nums.length - 1] !== null) nums.push(null);
  }
  const btn = (active: boolean) =>
    `flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-[0.8125rem] tabular-nums transition-colors ${
      active ? "bg-accent font-medium text-black" : "text-text-secondary hover:bg-white/[0.04] hover:text-text-primary"
    }`;
  return (
    <nav aria-label="Seiten" className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <span className="text-[0.8125rem] text-text-tertiary">
        {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} von {total}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Vorherige Seite"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
          className={`${btn(false)} disabled:opacity-30 disabled:hover:bg-transparent`}
        >
          ‹
        </button>
        {nums.map((n, i) =>
          n === null ? (
            <span key={`gap${i}`} className="px-1 text-text-tertiary">
              …
            </span>
          ) : (
            <button
              key={n}
              type="button"
              aria-current={n === page ? "page" : undefined}
              onClick={() => onPage(n)}
              className={btn(n === page)}
            >
              {n + 1}
            </button>
          ),
        )}
        <button
          type="button"
          aria-label="Nächste Seite"
          disabled={page === pages - 1}
          onClick={() => onPage(page + 1)}
          className={`${btn(false)} disabled:opacity-30 disabled:hover:bg-transparent`}
        >
          ›
        </button>
      </div>
    </nav>
  );
}
