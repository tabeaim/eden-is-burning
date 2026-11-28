"use client";

import { useRef, useState } from "react";
import { useTheme } from "@/lib/theme";
import { useStore } from "@/lib/store";
import { bannerStyle, defaultHeader } from "@/lib/headers";
import { IMAGE_SIZES, uploadImage } from "@/lib/images";
import { BannerPosition } from "./BannerPosition";
import { Icon } from "./Icon";

// Szenen-Header mit Vorschau, Hochladen (oder Einfügen per Strg/Cmd+V),
// Entfernen und Ausschnitt – gleich beim Erstellen wie beim Bearbeiten.
export function SceneHeaderField({
  value,
  onChange,
}: {
  value: string;
  onChange: (url: string) => void;
}) {
  const { appSettings } = useStore();
  const { theme } = useTheme();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadImage(file, "scenes", IMAGE_SIZES.banner));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hochladen fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between text-[0.875rem] text-text-secondary mb-1">
        <span>Szenen-Header</span>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-[0.8125rem] text-text-tertiary hover:text-text-primary"
          >
            Entfernen
          </button>
        )}
      </div>
      <div
        className="relative h-28 w-full rounded-md overflow-hidden border border-border-subtle bg-cover"
        style={bannerStyle(value || defaultHeader(appSettings, "szenen", theme))}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-bg-primary/70 to-transparent" />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          title="Oder ein Bild mit Strg/Cmd+V einfügen"
          className="on-dark absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-md bg-black/50 hover:bg-black/70 border border-border-subtle px-2.5 py-1.5 text-[0.8125rem] text-text-primary disabled:opacity-60"
        >
          <Icon name="upload" size={14} /> {busy ? "Lädt…" : "Bild hochladen"}
        </button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" onChange={onFile} className="hidden" />
      {error && <p className="mt-1 text-[0.8125rem] text-accent">{error}</p>}
      {value && <BannerPosition url={value} onChange={onChange} />}
    </div>
  );
}
