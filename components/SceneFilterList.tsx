"use client";

import { useState } from "react";
import type { Scene } from "@/lib/types";
import { SCENE_KINDS, newestMessage, sceneKind, type SceneKind } from "@/lib/chats";
import { SCENE_TABLE_COLS, SceneTableRow } from "./SceneCard";
import { compareInplay } from "@/lib/format";
import { useStore } from "@/lib/store";

type Status = "all" | "active" | "closed";
const STATUS: [Status, string][] = [
  ["all", "Alle"],
  ["active", "Aktiv"],
  ["closed", "Abgeschlossen"],
];
type Sort = "inplay" | "activity";
const SORTS: [Sort, string][] = [
  ["inplay", "Chronologisch"],
  ["activity", "Zuletzt aktiv"],
];
const KIND_PLURAL: Record<SceneKind, string> = { scene: "Szenen", call: "Anrufe", sms: "SMS" };

const pill = (active: boolean) =>
  `rounded-full px-3.5 py-1.5 text-[0.8125rem] transition-colors ${
    active
      ? "bg-accent text-black font-medium"
      : "bg-white/[0.04] text-text-secondary hover:text-text-primary"
  }`;

// Szenenliste der Profile (Charakter, Spieler*in) als Tabelle mit einfachen Filtern
// darüber – Art (Szenen · Anrufe · SMS, mehrere wählbar; nichts gewählt = alle;
// erscheint nur, wenn es mehr als eine gibt), Status (Alle · Aktiv · Abgeschlossen)
// und Sortierung: „Chronologisch" nach In-Game-Datum, „Zuletzt aktiv" nach dem
// neuesten Post bzw. der neuesten Nachricht – jeweils das Neueste zuerst.
export function SceneFilterList({ scenes }: { scenes: Scene[] }) {
  const { postsOf, chatMessages } = useStore();
  const [kinds, setKinds] = useState<SceneKind[]>([]);
  const [status, setStatus] = useState<Status>("all");
  const [sort, setSort] = useState<Sort>("inplay");
  const present = SCENE_KINDS.filter((k) => scenes.some((s) => sceneKind(s) === k.value));

  // Zeitpunkt der letzten Aktivität: neuester Post / neueste Nachricht, sonst die
  // Erstellung der Szene
  const lastActive = (s: Scene): string => {
    if (s.chat_id)
      return newestMessage(chatMessages.filter((m) => m.scene_id === s.id))?.created_at ?? s.created_at;
    const posts = postsOf(s.id);
    return posts.length ? posts[posts.length - 1].created_at : s.created_at;
  };
  const filtered = scenes.filter(
    (s) => (kinds.length === 0 || kinds.includes(sceneKind(s))) && (status === "all" || s.status === status),
  );
  const shown =
    sort === "inplay"
      ? [...filtered].sort((a, b) => compareInplay(b, a))
      : filtered
          .map((s) => ({ s, t: lastActive(s) }))
          .sort((a, b) => b.t.localeCompare(a.t))
          .map((x) => x.s);

  // Spaltenkopf; die Spalte, nach der gerade sortiert wird, trägt einen Pfeil
  const head = (label: string, by?: Sort, cls = "") => (
    <span role="columnheader" className={`${cls} ${by && sort === by ? "text-accent" : ""}`}>
      {label}
      {by && sort === by && " ↓"}
    </span>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap gap-1.5">
          {SORTS.map(([key, label]) => (
            <button key={key} aria-pressed={sort === key} onClick={() => setSort(key)} className={pill(sort === key)}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STATUS.map(([key, label]) => (
            <button key={key} aria-pressed={status === key} onClick={() => setStatus(key)} className={pill(status === key)}>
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
                onClick={() =>
                  setKinds((cur) => (cur.includes(k.value) ? cur.filter((x) => x !== k.value) : [...cur, k.value]))
                }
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
        <div role="table" className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
          <div
            role="row"
            className={`border-b border-border-subtle px-3 py-2 text-[0.6875rem] uppercase tracking-wider text-text-tertiary ${SCENE_TABLE_COLS}`}
          >
            <span role="columnheader" aria-label="Status" />
            {head("Szene")}
            {head("Beteiligte", undefined, "hidden md:block")}
            {head("Ort", undefined, "hidden md:block")}
            {head("In-Game", "inplay", "hidden md:block")}
            {head("Letzter Post", "activity", "text-right md:text-left")}
          </div>
          {shown.map((s) => (
            <SceneTableRow key={s.id} scene={s} />
          ))}
        </div>
      )}
    </>
  );
}
