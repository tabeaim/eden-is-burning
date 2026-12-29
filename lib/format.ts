const MONTHS_DE = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

// "2021-11-22" -> "22. November 2021"
export function formatInplayDate(iso: string): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  if (!y || !m || !d) return iso;
  return `${d}. ${MONTHS_DE[m - 1]} ${y}`;
}

// "2021-11-22" -> "Mo, 22. November 2021" (Timeline)
const WEEKDAYS_DE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
export function formatInplayDateWeekday(iso: string): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  if (!y || !m || !d) return iso;
  return `${WEEKDAYS_DE[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${formatInplayDate(iso)}`;
}

// "2021-11-28" -> "So, 28.11.2021" (Timeline am Handy)
export function formatInplayDateWeekdayShort(iso: string): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  if (!y || !m || !d) return iso;
  return `${WEEKDAYS_DE[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${formatInplayDateShort(iso)}`;
}

// "2021-11-22" -> "22.11.2021" (für kompakte Zeilen)
export function formatInplayDateShort(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}

// Freitext-Tageszeit („22:10", „Nachmittag", „früher Abend") als Minuten seit
// Mitternacht – nur zum Sortieren. Ohne (erkennbare) Angabe: -1.
const DAYTIMES: [string, number][] = [
  ["vormittag", 10 * 60],
  ["nachmittag", 15 * 60],
  ["mitternacht", 24 * 60 - 1],
  ["mittag", 12 * 60],
  ["morgen", 7 * 60],
  ["abend", 19 * 60],
  ["nacht", 23 * 60],
];
export function inplayTimeRank(time: string | null | undefined): number {
  const t = (time ?? "").trim().toLowerCase();
  if (!t) return -1;
  const clock = t.match(/(\d{1,2})[:.](\d{2})/) ?? t.match(/(\d{1,2})()\s*uhr/);
  if (clock) return Math.min(23, parseInt(clock[1], 10)) * 60 + (parseInt(clock[2], 10) || 0);
  const hit = DAYTIMES.find(([word]) => t.includes(word));
  if (!hit) return -1;
  return hit[1] + (t.includes("früh") ? -90 : t.includes("spät") ? 90 : 0);
}

// In-Game-Reihenfolge (aufsteigend): Datum, dann Tageszeit. Einträge ohne Uhrzeit
// stehen am Anfang ihres Tages; bei Gleichstand entscheidet das Anlegen.
export function compareInplay(
  a: { inplay_date: string; inplay_time?: string | null; created_at?: string },
  b: { inplay_date: string; inplay_time?: string | null; created_at?: string },
): number {
  return (
    a.inplay_date.localeCompare(b.inplay_date) ||
    inplayTimeRank(a.inplay_time) - inplayTimeRank(b.inplay_time) ||
    (a.created_at ?? "").localeCompare(b.created_at ?? "")
  );
}

type InplayItem = {
  inplay_date: string;
  inplay_time?: string | null;
  created_at?: string;
  chat_id?: string | null;
  story_id?: string | null;
  chapter_no?: number | null;
};

// Wie compareInplay, aber mit Blick auf die ganze Liste:
// - Eine Szene ohne Tageszeit steht hinter den SMS-Szenen (mit chat_id)
//   desselben Tages – meist schreiben die Charaktere sich, um sich dann zu
//   treffen. Szenen mit Tageszeit sortieren wie sonst nach ihrer Zeit.
// - Chapters einer Oberszene bleiben in ihrer Reihenfolge: Jedes Chapter zählt
//   mindestens so spät wie das Chapter davor.
// Jeder Eintrag bekommt dafür einen festen Sortierschlüssel (so bleibt die
// Reihenfolge widerspruchsfrei).
export function inplayComparator<T extends InplayItem>(items: readonly T[]) {
  const lastSms = new Map<string, number>();
  for (const it of items) {
    if (!it.chat_id) continue;
    const r = inplayTimeRank(it.inplay_time);
    lastSms.set(it.inplay_date, Math.max(lastSms.get(it.inplay_date) ?? -1, r));
  }
  const rank = (it: InplayItem) => {
    const r = inplayTimeRank(it.inplay_time);
    if (r !== -1 || it.chat_id) return r;
    const sms = lastSms.get(it.inplay_date);
    return sms === undefined ? -1 : sms + 0.5;
  };
  type Key = { date: string; rank: number; anchor: string; no: number };
  const keys = new Map<InplayItem, Key>();
  for (const it of items)
    keys.set(it, { date: it.inplay_date, rank: rank(it), anchor: it.created_at ?? "", no: 0 });
  const stories = new Map<string, T[]>();
  for (const it of items) {
    if (!it.story_id) continue;
    const list = stories.get(it.story_id) ?? [];
    list.push(it);
    stories.set(it.story_id, list);
  }
  for (const list of stories.values()) {
    list.sort((a, b) => (a.chapter_no ?? 0) - (b.chapter_no ?? 0));
    const anchor = list.map((x) => x.created_at ?? "").sort()[0];
    let prev: Key | null = null;
    for (const it of list) {
      const k = keys.get(it)!;
      if (prev && (k.date < prev.date || (k.date === prev.date && k.rank < prev.rank))) {
        k.date = prev.date;
        k.rank = prev.rank;
      }
      k.anchor = anchor;
      k.no = it.chapter_no ?? 0;
      prev = k;
    }
  }
  const keyOf = (it: InplayItem): Key =>
    keys.get(it) ?? { date: it.inplay_date, rank: rank(it), anchor: it.created_at ?? "", no: 0 };
  return (a: InplayItem, b: InplayItem): number => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    return (
      ka.date.localeCompare(kb.date) ||
      ka.rank - kb.rank ||
      ka.anchor.localeCompare(kb.anchor) ||
      ka.no - kb.no ||
      (a.created_at ?? "").localeCompare(b.created_at ?? "")
    );
  };
}

// Zeitpunkt numerisch, z.B. "22.11.2021, 14:30" (für kompakte Zeilen)
export function formatDateTimeShort(iso: string): string {
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(dt.getDate())}.${p(dt.getMonth() + 1)}.${dt.getFullYear()}, ${p(dt.getHours())}:${p(dt.getMinutes())}`;
}

// Absoluter Zeitpunkt mit Datum + Uhrzeit, z.B. "22. November 2021, 14:30 Uhr"
export function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return iso;
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  return `${dt.getDate()}. ${MONTHS_DE[dt.getMonth()]} ${dt.getFullYear()}, ${hh}:${mm} Uhr`;
}

// Italic-Markdown (*wort*) -> Prosa-HTML mit <em>
export function renderProse(text: string): string {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped.replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Wie renderProse, markiert aber zusätzlich die als Zitat gehighlighteten
// Textstellen mit <mark>.
export function renderProseWithHighlights(
  text: string,
  quoteTexts: string[],
): string {
  let html = renderProse(text);
  for (const q of quoteTexts) {
    const needle = renderProse(q.trim());
    if (!needle) continue;
    const idx = html.indexOf(needle);
    if (idx !== -1) {
      html =
        html.slice(0, idx) +
        `<mark>${needle}</mark>` +
        html.slice(idx + needle.length);
    }
  }
  return html;
}

// Post-Inhalt rendern: HTML wird durchgelassen (der Editor speichert HTML),
// und das alte Italic-Markdown (*wort*) der Seed-Posts wird zu <em> konvertiert.
export function renderPost(content: string): string {
  return content.replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

// Szenentext wie im Roman setzen: ein einfacher Umbruch beginnt einen neuen
// Absatz mit Erstzeileneinzug (der erste Absatz nicht), ein doppelter lässt eine
// Leerzeile – danach geht es wie nach einem Abschnittswechsel ohne Einzug weiter.
// Eine Zeile nur aus *, ~ oder # (z. B. „***") wird zum zentrierten Szenenwechsel,
// auch danach ohne Einzug. Gestaltung: .prose-serif in globals.css.
const PARA_BREAK = /((?:<br\s*\/?>(?:\s|&nbsp;)*)+)/i;
const SCENE_BREAK = /^(?:\s|&nbsp;)*(?:[*~#](?:\s|&nbsp;)*){3,}$/;

// Im Editor als Text getipptes HTML („<center>…</center>") steht im gespeicherten
// Inhalt maskiert (&lt;center&gt;). Solche Tags werden wieder zu echtem HTML –
// entschärft wird danach (siehe postHtml in lib/html.ts). Ein „<3" o. Ä. bleibt Text.
// Typografische Anführungszeichen im Tag (vom Editor beim Tippen gesetzt:
// <a href=„…“>) werden wieder zu geraden, damit Attribute wie href greifen.
const TYPED_TAG = /&lt;(\/?[a-z][a-z0-9]*(?:\s[^<>]*?)?\/?)&gt;/gi;
export function decodeTypedHtml(html: string): string {
  return html.replace(
    TYPED_TAG,
    (_, inner: string) =>
      `<${inner
        .replace(/&nbsp;/g, " ")
        .replace(/&quot;|[„“”″]/g, '"')
        .replace(/[‚‘’′]/g, "'")}>`,
  );
}

const BLOCK_TAG =
  /^<\/?(?:center|div|p|blockquote|h[1-6]|ul|ol|li|table|thead|tbody|tr|td|th|hr|pre)\b/i;

export function renderNovel(content: string): string {
  const html = decodeTypedHtml(
    content
      // Zeilen aus dem Editor als <div>/<p>: in Umbrüche übersetzen
      .replace(/<(div|p)>/gi, "<br>")
      .replace(/<\/(div|p)>/gi, ""),
  );
  const parts = html.split(PARA_BREAK); // Text, Umbrüche, Text, Umbrüche, …
  let out = "";
  let started = false; // schon ein Absatz gesetzt?
  let afterBreak = false; // zuletzt ein Szenenwechsel – der setzt seinen eigenen Abstand
  let gap = false; // seit dem letzten Absatz ein doppelter Umbruch?
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i % 2 === 1) {
      if ((part.match(/<br/gi) ?? []).length >= 2) gap = true;
      continue;
    }
    const text = part.replace(/<[^>]+>/g, "");
    if (!text.replace(/&nbsp;/g, " ").trim() && !/<img/i.test(part)) {
      // Zeile nur aus (getippten) Tags, z. B. „<center>": die Tags übernehmen, ohne
      // eigenen Absatz
      const tags = part.split(/(<[^>]+>)/).filter((seg) => seg.startsWith("<"));
      if (tags.length) {
        out += tags.join("");
        if (tags.some((t) => BLOCK_TAG.test(t))) afterBreak = true;
      }
      continue;
    }
    if (SCENE_BREAK.test(text)) {
      out += '<span class="scene-break">&#42; &#42; &#42;</span>';
      started = afterBreak = true;
      gap = false;
      continue;
    }
    // Vor und nach Block-Tags (<center>, <div align=…>, <blockquote> …) bricht der
    // Browser die Zeile selbst – ein zusätzlicher Umbruch wäre eine Leerzeile.
    if (afterBreak || BLOCK_TAG.test(part.match(/^\s*(<[^>]+>)/)?.[1] ?? "")) out += part;
    else if (!started) out += part;
    else if (gap) out += `<br><br>${part}`;
    else out += `<br><span class="para-indent"></span>${part}`;
    started = true;
    afterBreak = BLOCK_TAG.test(part.match(/(<[^>]+>)\s*$/)?.[1] ?? "");
    gap = false;
  }
  return renderPost(out);
}

// Szenentext wie in einem Forum-Post (Szenen mit `forum_format`): jede Zeile und
// jede Leerzeile steht so da, wie sie getippt wurde – ohne Einzüge, und Zeilen wie
// „***" bleiben einfach Text.
export function renderForum(content: string): string {
  // 1. In Zeilen zerlegen. Der Editor speichert Zeilen als <div>/<p> ohne Attribute,
  //    leere als <div><br></div>; Blöcke mit Attributen (Ausrichtung …) bleiben stehen.
  const hasContent = (s: string) =>
    /<img/i.test(s) || !!s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
  const lines: string[] = [];
  let cur = "";
  const endLine = () => {
    lines.push(cur);
    cur = "";
  };
  const plainBlock: boolean[] = []; // offene <div>/<p>: ohne Attribute?
  for (const seg of content.split(/(<[^>]+>)/)) {
    const tag = seg.match(/^<(\/?)(br|div|p)\b([^>]*)>$/i);
    if (!tag) {
      cur += seg;
      continue;
    }
    if (tag[2].toLowerCase() === "br") {
      endLine();
      continue;
    }
    if (!tag[1]) plainBlock.push(!tag[3].trim());
    const plain = tag[1] ? (plainBlock.pop() ?? true) : plainBlock[plainBlock.length - 1];
    if (!plain) cur += seg;
    else if (hasContent(cur)) endLine();
  }
  if (cur) endLine();

  // 2. Getipptes HTML umsetzen und die Zeilen wieder verbinden. Vor und nach
  //    Block-Tags bricht der Browser selbst um – dort kein zusätzliches <br>.
  const out = lines.map((line) => {
    const html = decodeTypedHtml(line);
    // „***" schützen, sonst macht renderPost aus dem Text dazwischen Kursivschrift
    return SCENE_BREAK.test(html.replace(/<[^>]+>/g, "")) ? html.replace(/\*/g, "&#42;") : html;
  });
  const isEmpty = (s: string) => !hasContent(s) && !/<[^>]+>/.test(s);
  while (out.length && isEmpty(out[0])) out.shift();
  while (out.length && isEmpty(out[out.length - 1])) out.pop();
  let html = "";
  out.forEach((line, i) => {
    if (i > 0) {
      const prev = out[i - 1];
      const afterBlock = BLOCK_TAG.test(prev.match(/(<[^>]+>)\s*$/)?.[1] ?? "");
      const beforeBlock = !isEmpty(prev) && BLOCK_TAG.test(line.match(/^\s*(<[^>]+>)/)?.[1] ?? "");
      if (!afterBlock && !beforeBlock) html += "<br>";
    }
    html += line;
  });
  return renderPost(html);
}

export { escapeHtml };

export function placeholderImg(seed: string, w = 400, h = 600) {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/${w}/${h}`;
}

// "vor 2 Stunden" / "gerade eben" – relative Zeit auf Deutsch
export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `vor ${h} ${h === 1 ? "Stunde" : "Stunden"}`;
  const d = Math.floor(h / 24);
  return `vor ${d} ${d === 1 ? "Tag" : "Tagen"}`;
}

// Liegt der Zeitpunkt innerhalb der letzten N Stunden?
export function withinHours(iso: string, hours: number): boolean {
  return Date.now() - new Date(iso).getTime() <= hours * 3600 * 1000;
}

// Namen aufzählen: zwei mit „&", mehr mit Kommas („A & B", „A, B, C")
export function joinNames(names: string[]): string {
  return names.length === 2 ? names.join(" & ") : names.join(", ");
}

// Wie `joinNames`, aber immer mit „&" vor dem letzten Namen („A, B & C") – in
// den Szenen- und Chat-Karten
export function joinNamesAnd(names: string[]): string {
  return names.length <= 2 ? names.join(" & ") : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}

// Erster Buchstabe groß (Beschäftigung u. Ä.): „barkeeper" -> „Barkeeper"
export function capFirst(s: string | null | undefined): string {
  const t = (s ?? "").trimStart();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}
