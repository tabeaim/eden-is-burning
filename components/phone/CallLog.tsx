"use client";

import type { Character, PhoneCall } from "@/lib/types";
import { useStore } from "@/lib/store";
import { contactName } from "@/lib/phone";
import { formatInplayDateShort } from "@/lib/format";
import { plainText } from "@/lib/html";
import { RichText } from "@/components/RichText";
import { ContactAvatar } from "./PhoneFrame";

// Bausteine der Anrufliste – für das eigene Handy (`PhoneApp`) und zum Ansehen
// fremder Handys (`PhonePreview`).

const when = (c: Pick<PhoneCall, "inplay_date" | "inplay_time">) =>
  [formatInplayDateShort(c.inplay_date), c.inplay_time].filter(Boolean).join(", ");

export const dialogWrap = "absolute inset-0 z-20 overflow-y-auto bg-black/55 p-3 pt-12";
export const dialogBox = "rounded-2xl border border-border-subtle bg-bg-surface-2 p-4";
export const callRow = "flex w-full items-center gap-3 px-3 py-2.5 text-left";

// Alle Anrufe eines Handys, neueste zuerst, ohne die dort gelöschten
export function phoneCalls(calls: PhoneCall[], owner: Character): PhoneCall[] {
  const hidden = owner.phone?.hidden_calls ?? [];
  return calls
    .filter((c) => (c.caller_id === owner.id || c.callee_id === owner.id) && !hidden.includes(c.id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// Inhalt eines Eintrags (gehört in ein Element mit `callRow`)
export function CallEntry({
  owner,
  call: c,
  hasScene,
  canLeave = false,
}: {
  owner: Character;
  call: PhoneCall;
  hasScene: boolean;
  canLeave?: boolean; // darf noch auf die Mailbox sprechen
}) {
  const { character } = useStore();
  const outgoing = c.caller_id === owner.id;
  const other = character(outgoing ? c.callee_id : c.caller_id);
  const status =
    c.status === "accepted"
      ? "angenommen"
      : c.status === "declined"
        ? "abgelehnt"
        : c.status === "cancelled"
          ? outgoing
            ? "abgebrochen"
            : "verpasst"
          : "klingelt …";
  // abgelehnt und verpasst stehen rot in der Liste
  const missed = c.status === "declined" || (c.status === "cancelled" && !outgoing);
  return (
    <>
      {other && <ContactAvatar owner={owner} character={other} size={44} />}
      <span className="min-w-0 flex-1 border-b border-border-subtle pb-2.5">
        <span className="flex items-baseline gap-2">
          <span
            className={`min-w-0 flex-1 truncate text-[0.9375rem] font-semibold ${
              missed ? "text-red-300" : "text-text-primary"
            }`}
          >
            {contactName(owner, other)}
          </span>
          <span className="shrink-0 text-[0.75rem] text-text-tertiary">{when(c)}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-2 text-[0.8125rem] text-text-tertiary">
          <span className="min-w-0 flex-1 truncate">
            {outgoing ? "↗ ausgehend" : "↙ eingehend"} · {status}
          </span>
          {hasScene && <span className="shrink-0 text-accent">Zur Szene ›</span>}
          {canLeave && !c.voicemail && <span className="shrink-0 text-accent">Mailbox ›</span>}
        </span>
        {/* auf die Mailbox gesprochen: eine Zeile, antippen zeigt alles */}
        {c.voicemail && (
          <span className="mt-0.5 block truncate text-[0.8125rem] text-text-secondary">
            „{plainText(c.voicemail)}“
          </span>
        )}
      </span>
    </>
  );
}

// Mailbox-Nachricht in voller Länge
export function VoicemailDialog({ owner, call, onClose }: { owner: Character; call: PhoneCall; onClose: () => void }) {
  const { character } = useStore();
  const caller = character(call.caller_id);
  return (
    <div className={dialogWrap} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={dialogBox}>
        <div className="flex items-center gap-3">
          {caller && <ContactAvatar owner={owner} character={caller} size={48} />}
          <div className="min-w-0">
            <div className="truncate text-[1rem] font-semibold text-text-primary">
              {call.caller_id === owner.id
                ? `An ${contactName(owner, character(call.callee_id))}`
                : contactName(owner, caller)}
            </div>
            <div className="text-[0.8125rem] text-text-tertiary">Mailbox · {when(call)}</div>
          </div>
        </div>
        <p className="mt-3 whitespace-pre-wrap break-words text-[0.9375rem] leading-relaxed text-text-primary">
          „<RichText inline html={call.voicemail ?? ""} />“
        </p>
        <div className="mt-4 flex justify-end">
          <button onClick={onClose} className="px-2 text-[0.8125rem] text-text-tertiary hover:text-text-primary">
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
