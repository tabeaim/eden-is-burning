"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { copyFont } from "@/lib/cleanCopy";
import { downloadScene, EXPORT_FORMATS, type ExportDoc, type ExportFormat } from "@/lib/sceneExport";

// Szenenkopf: Szene herunterladen. Ein Klick aufs Symbol öffnet die Formate, ein
// Klick aufs Format lädt die Datei. Solange die Posts noch laden, ist es gesperrt.
export function SceneDownload({ build, ready }: { build: () => ExportDoc; ready: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function get(format: ExportFormat) {
    setOpen(false);
    // Word: die Kopier-Schrift aus den Einstellungen übernehmen, falls gewählt
    const { font, size } = copyFont();
    const pt = Number(size.replace(",", ".").match(/\d+(\.\d+)?/)?.[0] ?? "");
    downloadScene(build(), format, {
      font: font.replace(/["';{}<>]/g, "").trim() || undefined,
      sizePt: pt > 0 && pt < 100 ? pt : undefined,
    });
  }

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={!ready}
        title={ready ? "Szene herunterladen" : "Posts werden geladen …"}
        aria-label="Szene herunterladen"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex h-[30px] w-[30px] items-center justify-center rounded-md border border-border-subtle bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-40 ${
          open ? "text-text-primary" : "text-text-tertiary hover:text-text-primary"
        }`}
      >
        <Icon name="download" size={15} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+0.375rem)] z-[80] w-52 rounded-lg border border-border-subtle bg-bg-surface-2 p-1 shadow-2xl shadow-black/70"
        >
          <div className="px-2.5 pb-1 pt-1.5 text-[0.75rem] uppercase tracking-wider text-text-tertiary">Herunterladen als</div>
          {EXPORT_FORMATS.map((f) => (
            <button
              key={f.id}
              role="menuitem"
              onClick={() => get(f.id)}
              className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[0.8125rem] text-text-secondary hover:bg-white/[0.06] hover:text-text-primary"
            >
              {f.label}
              <span className="text-[0.75rem] text-text-tertiary">{f.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
