// Drehbuch-Format: reduzierte Darstellung einer Szene (v.a. Anrufe). Ein Post
// besteht aus Zeilen – Regieanweisungen und Dialog. Der Post-Text (`content`)
// ist dann JSON statt HTML; `parseScript` erkennt das.
import type { Scene } from "./types";

export type ScriptLine =
  | { k: "dir"; text: string } // Regieanweisung
  // Dialog: `who` = Charakter-ID (auch Nebenfiguren, die nicht Teil der Szene
  // sind), sonst ein frei eingetragener Name; `tone` = wie es klingt (z. B. „verschlafen")
  | { k: "line"; who?: string | null; name?: string | null; tone?: string | null; text: string };

export const isScript = (scene: Pick<Scene, "format"> | null | undefined) => scene?.format === "script";

export function parseScript(content: string | null | undefined): ScriptLine[] | null {
  if (!content?.startsWith('{"script":')) return null;
  try {
    const lines = (JSON.parse(content) as { script: unknown }).script;
    return Array.isArray(lines) ? (lines as ScriptLine[]) : null;
  } catch {
    return null;
  }
}

// Leere Zeilen fallen beim Speichern weg; ohne Inhalt bleibt "" (nichts zu senden)
export function serializeScript(lines: ScriptLine[]): string {
  const kept = lines
    .map((l): ScriptLine => {
      if (l.k !== "line") return { ...l, text: l.text.trim() };
      const { tone, ...rest } = l;
      const t = tone?.trim();
      return { ...rest, ...(t ? { tone: t } : {}), text: l.text.trim() };
    })
    .filter((l) => l.text);
  return kept.length ? JSON.stringify({ script: kept }) : "";
}

// Als reiner Text (Kopieren): „(Regie)" bzw. „Name (Klang): Text"
export function scriptPlain(lines: ScriptLine[], nameOf: (line: ScriptLine & { k: "line" }) => string): string {
  return lines.map((l) => (l.k === "dir" ? `(${l.text})` : `${nameOf(l)}${l.tone ? ` (${l.tone})` : ""}: ${l.text}`)).join("\n");
}

// ── Bestehende Posts umwandeln ────────────────────────────────────────────
// Fließtext → Drehbuch: jeder Absatz wird eine Zeile. Absätze, die ganz in
// Anführungszeichen stehen, werden Dialog von `self`, alles andere Regie.
// Läuft nur im Browser (braucht das DOM).
const QUOTE_OPEN = /^[„"“»«‚‘']/;
const QUOTE_CLOSE = /[“"”«»‘’']$/;
export function proseToScript(html: string, self: string | null): ScriptLine[] {
  const root = document.createElement("div");
  root.innerHTML = html.replace(/<br\s*\/?>/gi, "\n");
  // Absatzgrenzen als Zeilenumbruch markieren, dann am Text entlang trennen
  for (const b of root.querySelectorAll("p, div, blockquote, h1, h2, h3, h4, li")) {
    b.before("\n");
    b.after("\n");
  }
  return (root.textContent ?? "")
    .split("\n")
    .map((t) => t.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((t): ScriptLine =>
      t.length > 1 && QUOTE_OPEN.test(t) && QUOTE_CLOSE.test(t)
        ? { k: "line", who: self, name: self ? null : "", text: t.slice(1, -1).trim() }
        : { k: "dir", text: t },
    );
}

// Drehbuch → Fließtext: Regie als normaler Absatz, Dialog in „…"; spricht
// jemand anderes als `self`, steht der Name davor.
export function scriptToProse(
  lines: ScriptLine[],
  self: string | null,
  nameOf: (line: ScriptLine & { k: "line" }) => string,
): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return lines
    .filter((l) => l.text.trim())
    .map((l) => {
      const text = esc(l.text.trim());
      if (l.k === "dir") return `<p>${text}</p>`;
      const said = QUOTE_OPEN.test(l.text.trim()) ? text : `„${text}“`;
      const tone = l.tone?.trim() ? `<em>${esc(l.tone.trim())}</em>` : "";
      if (l.who && l.who === self) return `<p>${said}${tone ? ` – ${tone}` : ""}</p>`;
      return `<p>${esc(nameOf(l))}${tone ? ` (${tone})` : ""}: ${said}</p>`;
    })
    .join("");
}
