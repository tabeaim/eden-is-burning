"use client";

// Seitentitel/-untertitel fließen von der jeweiligen Seite (via PageHeader) in den
// globalen Banner-Header der AppShell. `path` stellt sicher, dass beim Navigieren
// nicht kurz der Titel der vorherigen Seite stehen bleibt.

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

// Breadcrumbs über dem Titel (z. B. Oberszene › Chapter 1 · Chapter 2): erst der
// Ursprung, dann die Geschwister – das aktuelle hervorgehoben. `event` löst ein
// Fenster-Ereignis aus, auf das die Seite hört (wie `titleEvent`).
export type Crumb = { label: string; href?: string; event?: string; current?: boolean; title?: string };
export type PageCrumbs = { root: Crumb; items: Crumb[] };

export type PageMeta = {
  title: string;
  subtitle?: string;
  statusBadge?: "active" | "closed"; // optionaler Status-Badge hinter dem Untertitel
  path?: string;
  bannerImage?: string; // überschreibt den Seed-Banner (z.B. Szenen-Header)
  width?: string; // Tailwind max-w-Klasse der Seite – Banner-Titel nutzt dieselbe
  avatar?: string; // rundes Bild vor dem Titel (Spieler*innen-Profil)
  deleted?: boolean; // Titel durchgestrichen (Charakter eines gelöschten Kontos)
  // Titel anklickbar: löst dieses Fenster-Ereignis aus, auf das die Seite hört
  // (z.B. „Eden, Virginia" → zurück zur Übersichtskarte)
  titleEvent?: string;
  kicker?: string; // kleines Etikett über dem Titel („Character File", „Player File")
  noBanner?: boolean; // nur der Titel, kein Titelbild (Karte unter „Orte")
  crumbs?: PageCrumbs;
};

type Ctx = { meta: PageMeta; setMeta: (m: PageMeta) => void };
const PageMetaCtx = createContext<Ctx | null>(null);

export function PageMetaProvider({ children }: { children: React.ReactNode }) {
  const [meta, setMeta] = useState<PageMeta>({ title: "" });
  return <PageMetaCtx.Provider value={{ meta, setMeta }}>{children}</PageMetaCtx.Provider>;
}

export function usePageMeta(): PageMeta {
  return useContext(PageMetaCtx)?.meta ?? { title: "" };
}

export function useSetPageMeta(
  title: string,
  subtitle?: string,
  bannerImage?: string,
  width?: string,
  statusBadge?: "active" | "closed",
  avatar?: string,
  deleted?: boolean,
  titleEvent?: string,
  kicker?: string,
  noBanner?: boolean,
  crumbs?: PageCrumbs,
) {
  const setMeta = useContext(PageMetaCtx)?.setMeta;
  const pathname = usePathname();
  // Breadcrumbs als Text vergleichen – das Objekt ist bei jedem Rendern neu
  const crumbsKey = crumbs ? JSON.stringify(crumbs) : "";
  useEffect(() => {
    const parsed = crumbsKey ? (JSON.parse(crumbsKey) as PageCrumbs) : undefined;
    setMeta?.({ title, subtitle, statusBadge, path: pathname, bannerImage, width, avatar, deleted, titleEvent, kicker, noBanner, crumbs: parsed });
  }, [setMeta, title, subtitle, statusBadge, bannerImage, width, pathname, avatar, deleted, titleEvent, kicker, noBanner, crumbsKey]);
}
