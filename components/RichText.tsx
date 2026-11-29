"use client";

import { useMemo } from "react";
import { highlightTerm } from "@/lib/highlight";
import { signatureHtml } from "@/lib/html";

// Frei geschriebener Profiltext (Kurzbeschreibung, About, Zitat, Timeline …):
// reiner Text oder HTML, entschärft wie die Text-Signatur (siehe signatureHtml).
// Zeilenumbrüche bleiben in beiden Fällen stehen; Größe und Farbe gibt die
// Stelle per `className` vor, sofern das HTML nichts anderes sagt. Fließtexte
// stehen im Blocksatz – mit Silbentrennung, damit schmale Spalten (Handy) keine
// Löcher zwischen den Wörtern bekommen.
export function RichText({
  html,
  className = "",
  inline = false,
  term = "",
}: {
  html: string;
  className?: string;
  inline?: boolean; // als <span> im Fließtext (z. B. Zitat hinter dem Anführungszeichen)
  term?: string; // Suchbegriff, der im Text markiert wird
}) {
  const inner = useMemo(() => ({ __html: highlightTerm(signatureHtml(html), term) }), [html, term]);
  const Tag = inline ? "span" : "div";
  return (
    <Tag
      lang="de"
      className={`rich-text ${className} ${inline ? "" : "text-justify hyphens-auto"} whitespace-pre-wrap break-words [&_a]:underline [&_a:hover]:text-accent [&_img]:inline-block [&_img]:max-w-full`}
      dangerouslySetInnerHTML={inner}
    />
  );
}
