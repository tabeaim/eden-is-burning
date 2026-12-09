"use client";

import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { playerImage } from "@/lib/avatar";
import { Bubble } from "./Bubble";
import { Icon } from "./Icon";
import type { ContentLock } from "@/lib/types";

// Inhalt verstecken (schema-content-locks.sql): ein Post oder eine ganze Szene
// bleibt sichtbar, nur der Text ist vor bestimmten Spieler*innen verborgen. Sie
// sehen stattdessen `LockedOverlay` mit der Grußbotschaft; alle anderen einen
// kleinen Hinweis (`LockNote`), vor wem er versteckt ist.

// Dialog: Spieler*innen wählen und eine Grußbotschaft schreiben. Alle abwählen
// und speichern hebt eine bestehende Sperre auf.
// - mit `post`: nur diesen Post oder ab diesem Post alle folgenden (Phase)
// - ohne `post`: die Szenen-Sperre (ganze Szene oder eine bestehende Phase)
// - mit `onPick`: für einen Post, der erst noch geschrieben wird – speichert nichts,
//   gibt nur die Auswahl zurück (`initial` = bisherige Auswahl)
type Scope = "post" | "phase" | "scene";
export function LockDialog({
  sceneId,
  post,
  onClose,
  onPick,
  initial,
}: {
  sceneId: string;
  post?: { id: string; post_number: number } | null;
  onClose: () => void;
  onPick?: (hiddenFrom: string[], message: string) => void;
  initial?: { hiddenFrom: string[]; message: string };
}) {
  const { players, currentPlayer, isAdmin, lockOf, setLock } = useStore();
  const postLock = post ? lockOf(sceneId, post.id) : undefined;
  const sceneLock = lockOf(sceneId, null);
  const phaseFrom = sceneLock?.from_post_number ?? null;
  // Ausgangslage: die passende bestehende Sperre
  const [scope, setScope] = useState<Scope>(() =>
    onPick
      ? "post"
      : post
        ? !postLock && sceneLock && phaseFrom === post.post_number
          ? "phase"
          : "post"
        : phaseFrom != null
          ? "phase"
          : "scene",
  );
  // Bestehende Sperre zum gewählten Umfang (Phase und ganze Szene teilen sich den
  // Platz der Szenen-Sperre)
  const existing = onPick
    ? undefined
    : scope === "post"
      ? postLock
      : scope === "phase"
        ? sceneLock?.from_post_number != null && (!post || sceneLock.from_post_number === post.post_number)
          ? sceneLock
          : undefined
        : sceneLock?.from_post_number == null
          ? sceneLock
          : undefined;
  const [selected, setSelected] = useState<string[]>(
    () => initial?.hiddenFrom ?? existing?.hidden_from ?? [],
  );
  const [message, setMessage] = useState(() => initial?.message ?? existing?.message ?? "");
  const [filter, setFilter] = useState("");
  function pickScope(next: Scope) {
    setScope(next);
    const target =
      next === "post"
        ? postLock
        : next === "phase"
          ? sceneLock?.from_post_number != null && (!post || sceneLock.from_post_number === post.post_number)
            ? sceneLock
            : undefined
          : sceneLock?.from_post_number == null
            ? sceneLock
            : undefined;
    setSelected(target?.hidden_from ?? []);
    setMessage(target?.message ?? "");
  }
  // Ersetzt die neue Szenen-Sperre eine andere (ganze Szene ↔ Phase ↔ andere Phase)?
  const replaces =
    !onPick && scope !== "post" && sceneLock && !existing
      ? sceneLock.from_post_number == null
        ? "ersetzt die Sperre der ganzen Szene"
        : `ersetzt die Sperre ab Post ${sceneLock.from_post_number}`
      : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Wählbar: alle freigeschalteten Spieler*innen außer mir, alphabetisch. Admins
  // dürfen sich (zum Testen) auch selbst aussperren – sie stehen dann vorn.
  const options = useMemo(
    () =>
      players
        .filter((p) => p.approved !== false && (isAdmin || p.id !== currentPlayer?.id))
        .sort((a, b) =>
          a.id === currentPlayer?.id ? -1 : b.id === currentPlayer?.id ? 1 : a.username.localeCompare(b.username, "de"),
        ),
    [players, currentPlayer, isAdmin],
  );
  const q = filter.trim().toLowerCase();
  const shown = q ? options.filter((p) => p.username.toLowerCase().includes(q)) : options;

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }
  // Speichern geht, sobald sich etwas geändert hat. Alle abgewählt: Speichern hebt
  // die Sperre auf (alle sehen wieder alles); ohne Sperre braucht es eine Auswahl.
  const before = existing?.hidden_from ?? initial?.hiddenFrom ?? [];
  const beforeMessage = existing?.message ?? initial?.message ?? "";
  const changed =
    existing || (initial && initial.hiddenFrom.length > 0)
      ? selected.length !== before.length ||
        selected.some((id) => !before.includes(id)) ||
        message.trim() !== beforeMessage.trim()
      : selected.length > 0;
  function save() {
    if (onPick) onPick(selected, message);
    else if (scope === "post" && post) setLock(sceneId, post.id, selected, message);
    else setLock(sceneId, null, selected, message, scope === "phase" ? (post?.post_number ?? phaseFrom) : null);
    onClose();
  }
  function lift() {
    if (onPick) onPick([], "");
    else if (existing) setLock(sceneId, existing.post_id, [], "");
    onClose();
  }

  const title = onPick
    ? "Neuen Post verstecken"
    : scope === "post"
      ? "Post verstecken"
      : scope === "phase"
        ? "Szene ab hier verstecken"
        : "Szene verstecken";
  const scopes: { key: Scope; label: string }[] = onPick
    ? []
    : post
      ? [
          { key: "post", label: "Nur dieser Post" },
          { key: "phase", label: `Ab diesem Post (${post.post_number})` },
        ]
      : phaseFrom != null
        ? [
            { key: "phase", label: `Ab Post ${phaseFrom}` },
            { key: "scene", label: "Ganze Szene" },
          ]
        : [];
  return (
    <div onClick={onClose} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-md flex-col rounded-xl border border-border-subtle bg-bg-surface p-5 shadow-2xl shadow-black/70"
      >
        <div className="flex items-center gap-2 font-serif text-[1rem] text-text-primary">
          <Icon name="eye-off" size={16} className="text-accent" />
          {title}
        </div>
        {scopes.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {scopes.map((o) => (
              <Bubble key={o.key} onClick={() => pickScope(o.key)} tone={scope === o.key ? "accent" : "default"}>
                {o.label}
              </Bubble>
            ))}
          </div>
        )}
        <p className="mt-2 text-[0.875rem] leading-relaxed text-text-secondary">
          {onPick
            ? "Der Post ist vom Veröffentlichen an vor den gewählten Spieler*innen versteckt – sie sehen nur, dass es ihn gibt."
            : scope === "post"
              ? "Der Post bleibt in der Szene stehen, aber die gewählten Spieler*innen sehen seinen Text nicht – auch nicht in Suche und Zitaten."
              : scope === "phase"
                ? "Ab diesem Post sehen die gewählten Spieler*innen keinen Text mehr – auch nicht von neuen Posts, bis die Sperre aufgehoben wird. Was davor steht, bleibt sichtbar."
                : "Die Szene bleibt in allen Listen, aber die gewählten Spieler*innen sehen keinen ihrer Posts – auch nicht in Suche und Zitaten."}
        </p>
        {replaces && <p className="mt-1 text-[0.8125rem] text-accent">Speichern {replaces}.</p>}

        <div className="mt-4 text-[0.875rem] uppercase tracking-wider text-text-tertiary">Verstecken vor</div>
        {options.length > 8 && (
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Spieler*in suchen …"
            className="mt-2 w-full rounded-md border border-border-subtle bg-bg-primary px-3 py-1.5 text-[0.875rem] text-text-primary outline-none focus:border-white/20"
          />
        )}
        <div className="mt-2 flex min-h-0 flex-wrap gap-1.5 overflow-y-auto">
          {shown.map((p) => {
            const on = selected.includes(p.id);
            return (
              <Bubble
                key={p.id}
                onClick={() => toggle(p.id)}
                tone={on ? "accent" : "default"}
                title={on ? "Wieder sichtbar machen" : "Verstecken"}
                leading={
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={playerImage(p)} alt="" className="h-5 w-5 rounded-full object-cover" />
                }
              >
                {p.id === currentPlayer?.id ? `${p.username} (ich, zum Testen)` : p.username}
                {on && <Icon name="eye-off" size={12} className="text-accent" />}
              </Bubble>
            );
          })}
          {shown.length === 0 && (
            <span className="text-[0.8125rem] text-text-tertiary">Niemand gefunden.</span>
          )}
        </div>

        <label className="mt-4 block text-[0.875rem] text-text-secondary">
          Grußbotschaft <span className="text-text-tertiary">(optional)</span>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="z. B. Hier steckt ein Spoiler für euren Plot drin – nicht böse sein, ihr erfahrt es bald!"
            className="mt-1 w-full resize-y rounded-md border border-border-subtle bg-bg-primary px-3 py-2 text-[0.875rem] text-text-primary outline-none focus:border-white/20"
          />
        </label>
        <p className="mt-1 text-[0.75rem] text-text-tertiary">
          Steht für die Ausgesperrten anstelle des Texts, zusammen mit deinem Namen.
        </p>

        <div className="mt-4 flex items-center justify-end gap-3">
          {(existing || (initial && initial.hiddenFrom.length > 0)) && (
            <button
              onClick={lift}
              className="mr-auto text-[0.8125rem] text-text-tertiary hover:text-text-primary"
            >
              Für alle sichtbar machen
            </button>
          )}
          <button onClick={onClose} className="px-2 text-[0.8125rem] text-text-tertiary hover:text-text-primary">
            Abbrechen
          </button>
          <button
            onClick={save}
            disabled={!changed}
            className="rounded-md bg-accent/90 px-4 py-1.5 text-[0.8125rem] font-medium text-black hover:bg-accent disabled:opacity-40"
          >
            {existing || onPick ? "Speichern" : "Verstecken"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Schein-Absätze hinter dem Overlay: keine echten Inhalte (die kommen gar nicht
// erst an), nur Balken in wechselnder Länge – je Post immer gleich
function fakeLines(seed: string, count: number): number[] {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return Array.from({ length: count }, (_, i) => {
    h = (h * 1103515245 + 12345) >>> 0;
    // jede fünfte Zeile endet einen Absatz (kürzer)
    return (i + 1) % 5 === 0 ? 35 + (h % 30) : 82 + (h % 18);
  });
}

// Was die Ausgesperrten anstelle des Texts sehen
// Mit `onEdit` (nur Admins, die sich selbst ausgesperrt haben) steht ein Knopf
// darunter, um die Sperre zu ändern oder aufzuheben.
// `scene`: ganze Szene; `phase`: Szene ab einem Post (steht unter dem letzten
// sichtbaren Post)
export function LockedOverlay({
  lock,
  scene = false,
  phase = false,
  onEdit,
}: {
  lock: ContentLock;
  scene?: boolean;
  phase?: boolean;
  onEdit?: () => void;
}) {
  const { player } = useStore();
  const author = lock.created_by ? player(lock.created_by) : undefined;
  const lines = useMemo(() => fakeLines(lock.id, scene ? 16 : 9), [lock.id, scene]);
  return (
    <div
      className={`post-box relative flex-1 min-w-0 overflow-hidden ${scene ? "min-h-[22rem]" : "min-h-[15rem]"}`}
    >
      <div aria-hidden className="pointer-events-none select-none space-y-[0.95rem] py-2 blur-[2.5px]">
        {lines.map((w, i) => (
          <div
            key={i}
            style={{ width: `${w}%` }}
            className={`h-[0.55rem] rounded-full bg-white/[0.09] ${(i + 1) % 5 === 0 ? "mb-7" : ""}`}
          />
        ))}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,var(--bg-primary)_25%,transparent_80%)] px-6 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-accent/50 bg-accent-soft text-accent shadow-[0_0_28px_var(--accent-soft)]">
          <Icon name="lock" size={18} />
        </div>
        <div className="mt-3 text-[0.75rem] uppercase tracking-[0.2em] text-text-tertiary">
          {phase
            ? "Ab hier ist die Szene für dich nicht sichtbar"
            : scene
              ? "Diese Szene ist für dich nicht sichtbar"
              : "Dieser Post ist für dich nicht sichtbar"}
        </div>
        {lock.message ? (
          <figure className="mt-3 max-w-md">
            <blockquote className="prose-serif whitespace-pre-line italic text-text-primary">
              „{lock.message}“
            </blockquote>
            {author && (
              <figcaption className="mt-1.5 text-[0.8125rem] text-text-secondary">
                – {author.username}
              </figcaption>
            )}
          </figure>
        ) : (
          <p className="mt-2 max-w-sm text-[0.875rem] text-text-secondary">
            {author ? `${author.username} hat den Inhalt vor dir versteckt.` : "Der Inhalt ist vor dir versteckt."}
          </p>
        )}
        {onEdit && (
          <button
            onClick={onEdit}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-white/[0.04] px-3 py-1.5 text-[0.8125rem] text-text-secondary hover:bg-white/[0.08] hover:text-text-primary"
          >
            <Icon name="eye-off" size={14} /> Sperre ändern (Admin)
          </button>
        )}
      </div>
    </div>
  );
}

// Hinweis für alle anderen: vor wem der Inhalt versteckt ist. Mit `onEdit`
// anklickbar (öffnet den Dialog).
export function LockNote({ lock, onEdit, className = "" }: { lock: ContentLock; onEdit?: () => void; className?: string }) {
  const { player } = useStore();
  const names = lock.hidden_from.map((id) => player(id)?.username).filter(Boolean).join(", ");
  const label = `Versteckt vor ${names || "niemandem"}${
    lock.from_post_number != null ? ` ab Post ${lock.from_post_number}` : ""
  }`;
  const cls = `inline-flex items-center gap-1 text-[0.75rem] text-text-tertiary ${className}`;
  return onEdit ? (
    <button onClick={onEdit} title="Ändern, vor wem das versteckt ist" className={`${cls} hover:text-accent`}>
      <Icon name="eye-off" size={13} />
      {label}
    </button>
  ) : (
    <span className={cls} title={lock.message ? `Grußbotschaft: ${lock.message}` : undefined}>
      <Icon name="eye-off" size={13} />
      {label}
    </span>
  );
}
