// Szene herunterladen: als PDF, Word (.docx – öffnet auch Pages), Markdown oder
// reiner Text. Alles entsteht im Browser, ohne Zusatzbibliothek: die Posts werden
// in Absätze mit Kursiv/Fett/Unter-/Durchstreichung zerlegt (wie beim Kopieren,
// siehe lib/cleanCopy.ts) und daraus jedes Format eigens gesetzt.

import { escapeHtml } from "./format";
import { postHtml, signatureHtml } from "./html";
import { parseScript } from "./script";

export type Run = { text: string; i: boolean; b: boolean; u: boolean; s: boolean };
// Absatz; `indent` = Erstzeileneinzug wie im Roman (Folgeabsatz ohne Leerzeile)
export type Block =
  | { k: "p"; runs: Run[]; indent: boolean; center?: boolean }
  | { k: "gap" } // Leerzeile
  | { k: "break" }; // Szenenwechsel (* * *)

export interface ExportPost {
  author: string;
  blocks: Block[];
}

export interface ExportDoc {
  title: string;
  // Name der Datei (und Titel in den Dokument-Eigenschaften):
  // „Charakter & Charakter – Szene – Datum – Ort"
  fileTitle: string;
  meta: string[]; // Ort · Datum, Mitspielende …
  summary?: string | null;
  posts: ExportPost[];
}

export type ExportFormat = "pdf" | "docx" | "md" | "txt";

export const EXPORT_FORMATS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: "pdf", label: "PDF", hint: ".pdf" },
  { id: "docx", label: "Word / Pages", hint: ".docx" },
  { id: "md", label: "Markdown", hint: ".md" },
  { id: "txt", label: "Text", hint: ".txt" },
];

// ---------------------------------------------------------------------------
// Post-Inhalt → Absätze

const plain = (): Omit<Run, "text"> => ({ i: false, b: false, u: false, s: false });
const BLOCK_TAGS = /^(p|div|center|blockquote|h[1-6]|ul|ol|li|table|tr|pre|hr)$/;

function htmlToBlocks(html: string): Block[] {
  if (!html.trim() || typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const blocks: Block[] = [];
  let cur: Run[] = [];
  let brs = 0; // Umbrüche seit dem letzten Text
  let center = false;

  const endPara = () => {
    if (cur.some((r) => r.text.trim())) {
      const last = blocks[blocks.length - 1];
      // Einzug nur für einen Folgeabsatz direkt nach einem Absatz (wie im Roman)
      blocks.push({ k: "p", runs: cur, indent: last?.k === "p" && !center && !last.center, center });
    }
    cur = [];
  };
  const flushBreaks = () => {
    if (brs === 0) return;
    endPara();
    if (brs >= 2 && blocks.length && blocks[blocks.length - 1].k === "p") blocks.push({ k: "gap" });
    brs = 0;
  };

  const walk = (node: Node, fmt: Omit<Run, "text">) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? "").replace(/\s+/g, " ");
      if (!text) return;
      if (!text.trim() && cur.length === 0) return;
      flushBreaks();
      cur.push({ text, ...fmt });
      return;
    }
    if (!(node instanceof Element)) return;
    const tag = node.tagName.toLowerCase();
    if (tag === "br") {
      brs++;
      return;
    }
    if (tag === "img") return;
    if (node.classList.contains("para-indent")) return;
    if (node.classList.contains("scene-break")) {
      brs = 0;
      endPara();
      blocks.push({ k: "break" });
      return;
    }
    const style = (node.getAttribute("style") ?? "").toLowerCase();
    const weight = style.match(/font-weight\s*:\s*(\w+)/)?.[1];
    const next = {
      i: fmt.i || /^(i|em|cite)$/.test(tag) || /font-style\s*:\s*(italic|oblique)/.test(style),
      b:
        fmt.b ||
        /^(b|strong|h[1-6])$/.test(tag) ||
        weight === "bold" ||
        weight === "bolder" ||
        (!!weight && Number(weight) >= 600),
      u: fmt.u || /^(u|ins)$/.test(tag) || /text-decoration[^;]*underline/.test(style),
      s: fmt.s || /^(s|strike|del)$/.test(tag) || /text-decoration[^;]*line-through/.test(style),
    };
    const block = BLOCK_TAGS.test(tag);
    const wasCenter = center;
    if (block) {
      brs = 0;
      endPara();
      if (tag === "center" || node.getAttribute("align") === "center" || /text-align\s*:\s*center/.test(style))
        center = true;
    }
    for (const child of Array.from(node.childNodes)) walk(child, next);
    if (block) {
      brs = 0;
      endPara();
      center = wasCenter;
    }
  };
  for (const child of Array.from(doc.body.childNodes)) walk(child, plain());
  endPara();
  while (blocks.length && blocks[blocks.length - 1].k === "gap") blocks.pop();

  for (const bl of blocks) if (bl.k === "p") bl.runs = mergeRuns(bl.runs);
  return blocks;
}

// Nachbarstücke gleicher Formatierung zusammenlegen, Ränder säubern
function mergeRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (last && last.i === r.i && last.b === r.b && last.u === r.u && last.s === r.s) last.text += r.text;
    else out.push({ ...r });
  }
  if (out.length) {
    out[0].text = out[0].text.trimStart();
    out[out.length - 1].text = out[out.length - 1].text.trimEnd();
  }
  return out.filter((r) => r.text);
}

// Ein Post → Absätze. Drehbuch-Posts: „(Regie)" kursiv, Dialog als „Name (Klang): Text".
export function postBlocks(
  content: string,
  opts: { hidden?: boolean; forum?: boolean; speaker: (id: string | null | undefined, name: string | null | undefined) => string },
): Block[] {
  if (opts.hidden) return [{ k: "p", runs: [{ text: "[Versteckter Inhalt]", ...plain(), i: true }], indent: false }];
  const script = parseScript(content);
  if (!script) {
    const blocks = htmlToBlocks(postHtml(content, opts.forum));
    // Szene ohne Buch-Formatierung: auch in der Datei keine Einzüge
    return opts.forum ? blocks.map((b) => (b.k === "p" ? { ...b, indent: false } : b)) : blocks;
  }
  const out: Block[] = [];
  for (const l of script) {
    const runs = htmlToBlocks(signatureHtml(l.text)).flatMap((b, i) =>
      b.k === "p" ? (i > 0 ? [{ text: " ", ...plain() }, ...b.runs] : b.runs) : [],
    );
    if (l.k === "dir") {
      out.push({
        k: "p",
        runs: mergeRuns([
          { text: "(", ...plain(), i: true },
          ...runs.map((r) => ({ ...r, i: true })),
          { text: ")", ...plain(), i: true },
        ]),
        indent: false,
      });
    } else {
      const name = opts.speaker(l.who, l.name) + (l.tone ? ` (${l.tone})` : "") + ": ";
      out.push({ k: "p", runs: mergeRuns([{ text: name, ...plain(), b: true }, ...runs]), indent: false });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Text und Markdown

const runsText = (runs: Run[]) => runs.map((r) => r.text).join("");

function blocksText(blocks: Block[], para: (b: Block & { k: "p" }) => string, breakLine: string): string {
  let out = "";
  blocks.forEach((b, i) => {
    if (b.k === "gap") return;
    if (i > 0) out += blocks[i - 1].k === "gap" || b.k === "break" || blocks[i - 1].k === "break" ? "\n\n" : "\n";
    out += b.k === "break" ? breakLine : para(b);
  });
  return out;
}

export function toTxt(d: ExportDoc): string {
  const head = [d.title.toUpperCase(), ...d.meta, ...(d.summary ? ["", d.summary] : [])].join("\n");
  const posts = d.posts.map(
    (p) => `${p.author}\n${"–".repeat(Math.min(p.author.length, 40))}\n\n${blocksText(p.blocks, (b) => runsText(b.runs), "* * *")}`,
  );
  return [head, ...posts].join("\n\n\n") + "\n";
}

const mdEscape = (s: string) => s.replace(/([\\`*_~<>])/g, "\\$1").replace(/^(\s*)([#>+-]|\d+\.)(\s)/, "$1\\$2$3");

function mdRuns(runs: Run[]): string {
  return runs
    .map((r) => {
      const [, lead, core, trail] = r.text.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
      if (!core) return r.text;
      let t = mdEscape(core);
      if (r.u) t = `<u>${t}</u>`;
      if (r.s) t = `~~${t}~~`;
      if (r.b) t = `**${t}**`;
      if (r.i) t = `*${t}*`;
      return lead + t + trail;
    })
    .join("");
}

export function toMd(d: ExportDoc): string {
  const head = [`# ${mdEscape(d.title)}`, "", ...d.meta.map((m) => `*${mdEscape(m)}*  `)];
  if (d.summary) head.push("", `> ${mdEscape(d.summary)}`);
  const posts = d.posts.map((p) => {
    // In Markdown trennt erst eine Leerzeile Absätze
    const body = p.blocks
      .filter((b) => b.k !== "gap")
      .map((b) => (b.k === "break" ? "\\* \\* \\*" : mdRuns(b.runs)))
      .join("\n\n");
    return `## ${mdEscape(p.author)}\n\n${body}`;
  });
  return [head.join("\n"), ...posts].join("\n\n---\n\n") + "\n";
}

// ---------------------------------------------------------------------------
// Word (.docx): ein schlichtes OOXML-Dokument in einem ZIP (ohne Kompression)

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files: { name: string; data: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = enc.encode(f.data);
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8-Namen
    lv.setUint16(8, 0, true); // ohne Kompression
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    const dir = new Uint8Array(46 + name.length);
    const dv = new DataView(dir.buffer);
    dv.setUint32(0, 0x02014b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 20, true);
    dv.setUint16(8, 0x0800, true);
    dv.setUint32(16, crc, true);
    dv.setUint32(20, data.length, true);
    dv.setUint32(24, data.length, true);
    dv.setUint16(28, name.length, true);
    dv.setUint32(42, offset, true);
    dir.set(name, 46);
    parts.push(local, data);
    central.push(dir);
    offset += local.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, size, true);
  ev.setUint32(16, offset, true);
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const xml = (s: string) => escapeHtml(s).replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

export function toDocx(d: ExportDoc, font = "Times New Roman", sizePt = 12): Uint8Array {
  const half = Math.round(sizePt * 2);
  const fontXml = `<w:rFonts w:ascii="${xml(font)}" w:hAnsi="${xml(font)}" w:cs="${xml(font)}" w:eastAsia="${xml(font)}"/>`;
  const run = (r: Partial<Run> & { text: string }, extra = "") =>
    `<w:r><w:rPr>${fontXml}${r.b ? "<w:b/>" : ""}${r.i ? "<w:i/>" : ""}${r.u ? '<w:u w:val="single"/>' : ""}${
      r.s ? "<w:strike/>" : ""
    }${extra}</w:rPr><w:t xml:space="preserve">${xml(r.text)}</w:t></w:r>`;
  const para = (runs: string, pPr = "") =>
    `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.round(240 * 1.4)}" w:lineRule="auto"/>${pPr}</w:pPr>${runs}</w:p>`;
  const sz = (n: number) => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`;
  const gray = '<w:color w:val="666666"/>';

  const body: string[] = [];
  body.push(para(run({ text: d.title, b: true }, sz(half + 16)), '<w:spacing w:after="160"/>'));
  for (const m of d.meta) body.push(para(run({ text: m, i: true }, sz(half - 2) + gray)));
  if (d.summary) body.push(para(run({ text: d.summary }, sz(half - 2) + gray), '<w:spacing w:before="160"/>'));
  for (const p of d.posts) {
    body.push(
      para(run({ text: p.author, b: true }, sz(half)), '<w:keepNext/><w:spacing w:before="480" w:after="200"/>'),
    );
    for (const b of p.blocks) {
      if (b.k === "gap") body.push(para(""));
      else if (b.k === "break") body.push(para(run({ text: "* * *" }, sz(half)), '<w:jc w:val="center"/>'));
      else
        body.push(
          para(
            b.runs.map((r) => run(r, sz(half))).join(""),
            b.center ? '<w:jc w:val="center"/>' : b.indent ? '<w:ind w:firstLine="340"/>' : "",
          ),
        );
    }
  }
  const document =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    body.join("") +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>' +
    "</w:body></w:document>";
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  return zip([
    {
      name: "[Content_Types].xml",
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        "</Types>",
    },
    {
      name: "_rels/.rels",
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        "</Relationships>",
    },
    {
      name: "docProps/core.xml",
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        `<dc:title>${xml(d.fileTitle)}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>` +
        "</cp:coreProperties>",
    },
    { name: "word/document.xml", data: document },
  ]);
}

// ---------------------------------------------------------------------------
// PDF: von Hand gesetzt mit den eingebauten Times-Schriften (WinAnsi-Zeichensatz –
// deckt Umlaute, ß, „…“, – und … ab, Fremdes wird zu „?“). Breiten misst
// ein Canvas mit Times New Roman, die der PDF-Times entspricht. Emoji fallen weg.

const WIN_ANSI: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
  0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91,
  0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98,
  0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

// Zeichen, die WinAnsi nicht kennt, möglichst sinnvoll ersetzen (bleibt Unicode,
// damit das Canvas richtig misst); `winAnsi` kodiert erst beim Schreiben um
function pdfSafe(s: string): string {
  let out = "";
  for (const ch of s.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0x2009 || cp === 0x202f || cp === 0x200a) out += " ";
    else if ((cp >= 0x20 && cp < 0x7f) || (cp >= 0xa0 && cp <= 0xff) || WIN_ANSI[cp]) out += ch;
    else if (cp === 0x2032) out += "'";
    else if (cp === 0x2033) out += '"';
    // unsichtbare Steuerzeichen und Emoji (gibt es in Times nicht) weglassen
    else if (cp === 0x200b || cp === 0xfe0f || cp === 0x200d || cp < 0x20) continue;
    else if (cp >= 0x1f000 || (cp >= 0x2600 && cp <= 0x27bf) || (cp >= 0x2b00 && cp <= 0x2bff)) continue;
    else out += "?";
  }
  return out;
}

const winAnsi = (s: string) =>
  Array.from(s, (ch) => {
    const cp = ch.codePointAt(0)!;
    return WIN_ANSI[cp] ? String.fromCharCode(WIN_ANSI[cp]) : cp < 256 ? ch : "?";
  }).join("");

function pdfStr(text: string): string {
  let out = "(";
  for (const ch of winAnsi(text)) {
    const c = ch.charCodeAt(0);
    if (ch === "(" || ch === ")" || ch === "\\") out += "\\" + ch;
    else if (c < 0x20 || c > 0x7e) out += "\\" + c.toString(8).padStart(3, "0");
    else out += ch;
  }
  return out + ")";
}

type FontKey = "R" | "I" | "B" | "BI";
const fontKey = (r: { i?: boolean; b?: boolean }): FontKey => (r.b ? (r.i ? "BI" : "B") : r.i ? "I" : "R");

export function toPdf(d: ExportDoc): Uint8Array {
  const W = 595.28;
  const H = 841.89;
  const M = 72; // Ränder
  const BODY = 11.5;
  const LEAD = BODY * 1.45;
  const maxW = W - 2 * M;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const measure = (text: string, f: FontKey, size: number) => {
    ctx.font = `${f.includes("I") ? "italic " : ""}${f.includes("B") ? "bold " : ""}${size}px "Times New Roman", Times, serif`;
    return ctx.measureText(text).width;
  };

  const pages: string[] = [];
  let ops: string[] = [];
  let y = 0;
  const newPage = () => {
    if (ops.length) pages.push(ops.join("\n"));
    ops = [];
    y = H - M;
  };
  newPage();
  const ensure = (h: number) => {
    if (y - h < M) newPage();
  };
  const gray = (g: number) => ops.push(`${g} g ${g} G`);

  type Seg = { text: string; f: FontKey; u: boolean; s: boolean; w: number };
  // Absatz in Zeilen umbrechen und setzen
  const paragraph = (
    runs: (Partial<Run> & { text: string })[],
    opts: { size?: number; indent?: number; center?: boolean; lead?: number } = {},
  ) => {
    const size = opts.size ?? BODY;
    const lead = opts.lead ?? size * 1.45;
    // in Wörter samt folgendem Leerraum zerlegen
    const words: Seg[][] = [];
    let word: Seg[] = [];
    for (const r of runs) {
      const f = fontKey(r);
      for (const piece of pdfSafe(r.text).split(/(\s+)/)) {
        if (!piece) continue;
        if (/^\s+$/.test(piece)) {
          if (word.length) word.push({ text: " ", f, u: !!r.u, s: !!r.s, w: measure(" ", f, size) });
          words.push(word);
          word = [];
        } else word.push({ text: piece, f, u: !!r.u, s: !!r.s, w: measure(piece, f, size) });
      }
    }
    if (word.length) words.push(word);
    const lines: Seg[][] = [];
    let line: Seg[] = [];
    let lineW = opts.indent ?? 0;
    const width = (ws: Seg[]) => ws.reduce((n, s) => n + s.w, 0);
    const trailing = (ws: Seg[]) => (ws[ws.length - 1]?.text === " " ? ws[ws.length - 1].w : 0);
    for (let w of words) {
      if (!w.length) continue;
      // überlanges Wort hart trennen
      while (width(w) - trailing(w) > maxW) {
        const s = w[0];
        let cut = s.text.length;
        while (cut > 1 && lineW + measure(s.text.slice(0, cut), s.f, size) > maxW) cut--;
        if (line.length && cut === 1) {
          lines.push(line);
          line = [];
          lineW = 0;
          continue;
        }
        const head = { ...s, text: s.text.slice(0, cut), w: measure(s.text.slice(0, cut), s.f, size) };
        lines.push([...line, head]);
        line = [];
        lineW = 0;
        const rest = s.text.slice(cut);
        w = rest ? [{ ...s, text: rest, w: measure(rest, s.f, size) }, ...w.slice(1)] : w.slice(1);
        if (!w.length) break;
      }
      if (!w.length) continue;
      const ww = width(w);
      if (line.length && lineW + ww - trailing(w) > maxW) {
        lines.push(line);
        line = [];
        lineW = 0;
      }
      line.push(...w);
      lineW += ww;
    }
    if (line.length) lines.push(line);

    lines.forEach((ln, li) => {
      while (ln.length && ln[ln.length - 1].text === " ") ln.pop();
      ensure(lead);
      y -= lead;
      const lw = width(ln);
      let x = M + (opts.center ? (maxW - lw) / 2 : li === 0 ? (opts.indent ?? 0) : 0);
      const base = y + (lead - size) * 0.5; // Grundlinie im Zeilenraum
      // gleich formatierte Nachbarn als ein Stück setzen – Abstände dann wie im PDF-Font
      const pieces: Seg[] = [];
      for (const s of ln) {
        const last = pieces[pieces.length - 1];
        if (last && last.f === s.f && last.u === s.u && last.s === s.s) {
          last.text += s.text;
          last.w += s.w;
        } else pieces.push({ ...s });
      }
      for (const s of pieces) {
        ops.push(`BT /F${s.f} ${size} Tf ${x.toFixed(2)} ${base.toFixed(2)} Td ${pdfStr(s.text)} Tj ET`);
        if (s.u) ops.push(`${(size / 18).toFixed(2)} w ${x.toFixed(2)} ${(base - size * 0.12).toFixed(2)} m ${(x + s.w).toFixed(2)} ${(base - size * 0.12).toFixed(2)} l S`);
        if (s.s) ops.push(`${(size / 18).toFixed(2)} w ${x.toFixed(2)} ${(base + size * 0.28).toFixed(2)} m ${(x + s.w).toFixed(2)} ${(base + size * 0.28).toFixed(2)} l S`);
        x += s.w;
      }
    });
  };

  // Kopf
  gray(0);
  paragraph([{ text: d.title, b: true }], { size: 20, lead: 26 });
  y -= 6;
  gray(0.4);
  for (const m of d.meta) paragraph([{ text: m, i: true }], { size: 10, lead: 14 });
  if (d.summary) {
    y -= 6;
    paragraph([{ text: d.summary }], { size: 10, lead: 14 });
  }
  gray(0);

  for (const p of d.posts) {
    y -= 22;
    ensure(LEAD * 3); // Name nicht allein unten auf der Seite
    paragraph([{ text: p.author, b: true }], { size: BODY + 0.5 });
    ops.push(`0.6 g 0.6 G 0.5 w ${M} ${(y - 4).toFixed(2)} m ${M + 28} ${(y - 4).toFixed(2)} l S 0 g 0 G`);
    y -= 10;
    for (const b of p.blocks) {
      if (b.k === "gap") y -= LEAD;
      else if (b.k === "break") {
        y -= LEAD * 0.4;
        paragraph([{ text: "* * *" }], { center: true });
        y -= LEAD * 0.4;
      }
      else paragraph(b.runs, { indent: b.indent ? 16 : 0, center: b.center });
    }
  }
  pages.push(ops.join("\n"));

  // Seitenzahlen
  const total = pages.length;
  const numbered = pages.map((c, i) => {
    const label = `${i + 1} / ${total}`;
    const x = (W - measure(label, "R", 9)) / 2;
    return `${c}\n0.5 g BT /FR 9 Tf ${x.toFixed(2)} ${(M / 2).toFixed(2)} Td ${pdfStr(label)} Tj ET`;
  });

  // Objekte: 1 Katalog, 2 Seitenbaum, 3–6 Schriften, 7 Info, dann je Seite Seite + Inhalt
  const objs: string[] = [];
  const fonts: [FontKey, string][] = [
    ["R", "Times-Roman"],
    ["I", "Times-Italic"],
    ["B", "Times-Bold"],
    ["BI", "Times-BoldItalic"],
  ];
  const pageIds = numbered.map((_, i) => 8 + i * 2);
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${total} >>`;
  fonts.forEach(([, base], i) => {
    objs[3 + i] = `<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`;
  });
  const utf16 = (s: string) => {
    let hex = "FEFF";
    for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
    return `<${hex}>`;
  };
  objs[7] = `<< /Title ${utf16(d.fileTitle)} /Producer (Eden Is Burning) >>`;
  const fontRes = fonts.map(([k], i) => `/F${k} ${3 + i} 0 R`).join(" ");
  numbered.forEach((content, i) => {
    const id = pageIds[i];
    objs[id] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << ${fontRes} >> >> /Contents ${id + 1} 0 R >>`;
    objs[id + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });

  let out = "%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n";
  const offsets: number[] = [];
  for (let id = 1; id < objs.length; id++) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objs[id]}\nendobj\n`;
  }
  const xrefAt = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objs.length; id++) out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  // Alles ist Latin-1 (Zeichen < 256) – Byte für Byte übernehmen
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

// ---------------------------------------------------------------------------
// Herunterladen

const MIME: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  md: "text/markdown;charset=utf-8",
  txt: "text/plain;charset=utf-8",
};

export function fileName(title: string, ext: string): string {
  const base = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150) || "Szene";
  return `${base}.${ext}`;
}

export function downloadScene(d: ExportDoc, format: ExportFormat, opts: { font?: string; sizePt?: number } = {}) {
  const data: BlobPart =
    format === "pdf"
      ? (toPdf(d).buffer as ArrayBuffer)
      : format === "docx"
        ? (toDocx(d, opts.font || undefined, opts.sizePt || undefined).buffer as ArrayBuffer)
        : format === "md"
          ? toMd(d)
          : toTxt(d);
  const blob = new Blob([data], { type: MIME[format] });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName(d.fileTitle, format);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
