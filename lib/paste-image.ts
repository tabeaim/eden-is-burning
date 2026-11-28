"use client";

// Bilder per Strg/Cmd+V einfügen – überall, wo es einen Bild-Upload gibt.
// Ein einziger Listener (in AppShell) sucht das Datei-Feld, das am nächsten an der
// Maus bzw. an der zuletzt angeklickten oder fokussierten Stelle liegt, legt die Bilder aus der
// Zwischenablage hinein und löst `change` aus – die vorhandenen Upload-Handler
// laufen dann genauso, als hätte man die Datei ausgewählt.
import { useEffect } from "react";

function acceptsImages(input: HTMLInputElement) {
  if (input.disabled) return false;
  const types = input.accept
    .toLowerCase()
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return !types.length || types.some((t) => t.startsWith("image/") || /^\.(png|jpe?g|gif|webp|avif|heic)$/.test(t));
}

function imageInputs(root: ParentNode) {
  return [...root.querySelectorAll<HTMLInputElement>('input[type="file"]')].filter(acceptsImages);
}

// Vom Startpunkt nach oben laufen, bis ein Bereich ein Bild-Feld enthält (gibt es
// dort mehrere, ist das Ziel unklar). Ab Seitenebene (main/body) nur noch, wenn es
// dort genau eines gibt.
function findTarget(start: Element | null, pageFallback = true): HTMLInputElement | null {
  let el: Element | null = start;
  while (el && el !== document.body && el.tagName !== "MAIN") {
    if (el instanceof HTMLInputElement && el.type === "file" && acceptsImages(el)) return el;
    const found = imageInputs(el);
    // Mehrere Bild-Felder gleich nah (z. B. Avatar und Banner): lieber nichts tun
    if (found.length) return found.length === 1 ? found[0] : null;
    el = el.parentElement;
  }
  if (!pageFallback) return null;
  const scope = el?.tagName === "MAIN" ? el : document;
  const all = imageInputs(scope);
  return all.length === 1 ? all[0] : null;
}

function isRichText(el: Element | null) {
  return !!el && el instanceof HTMLElement && el.isContentEditable;
}

function isTextField(el: Element | null) {
  if (el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && !["file", "checkbox", "radio", "range", "button", "submit"].includes(el.type);
}

export function useImagePaste() {
  useEffect(() => {
    let last: Element | null = null;
    let hovered: Element | null = null;
    const remember = (e: Event) => {
      if (e.target instanceof Element) last = e.target;
    };
    const hover = (e: Event) => {
      hovered = e.target instanceof Element ? e.target : null;
    };
    const onPaste = (e: ClipboardEvent) => {
      // Seiten mit eigenem Einfügen (Fotos, Whiteboard) haben schon übernommen
      if (e.defaultPrevented) return;
      const data = e.clipboardData;
      const files = [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      const active = document.activeElement;
      // Im Texteditor bleibt Einfügen Einfügen; in Textfeldern nur, wenn die
      // Zwischenablage auch Text hat (z. B. Bild aus dem Browser kopiert)
      if (isRichText(active)) return;
      if (isTextField(active) && data?.getData("text/plain")) return;
      // Zuerst dort, wo die Maus gerade ist, sonst an der zuletzt geklickten Stelle
      const input =
        (hovered?.isConnected ? findTarget(hovered, false) : null) ??
        findTarget(last?.isConnected ? last : active);
      if (!input) return;
      e.preventDefault();
      const dt = new DataTransfer();
      for (const f of input.multiple ? files : files.slice(0, 1)) dt.items.add(f);
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    document.addEventListener("pointerdown", remember, true);
    document.addEventListener("focusin", remember, true);
    document.addEventListener("pointerover", hover, true);
    window.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("pointerdown", remember, true);
      document.removeEventListener("focusin", remember, true);
      document.removeEventListener("pointerover", hover, true);
      window.removeEventListener("paste", onPaste);
    };
  }, []);
}
