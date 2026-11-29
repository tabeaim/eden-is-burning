// Suchbegriff als Muster für gerendertes HTML: Sonderzeichen stehen dort teils
// als Entities, und zwischen Wörtern kann auch ein geschütztes Leerzeichen stehen.
function termPattern(term: string): string {
  return Array.from(term.trim().replace(/\s+/g, " "))
    .map((c) => {
      if (c === " ") return "(?:\\s|&nbsp;)+";
      if (c === "&") return "&amp;";
      if (c === "<") return "&lt;";
      if (c === ">") return "&gt;";
      if (c === '"') return '(?:"|&quot;|[„“”])';
      if (c === "'" || c === "’") return "(?:'|&#0?39;|’)";
      return c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("");
}

// Markiert Vorkommen von `term` im gerenderten HTML mit <mark class="search-hit">,
// ohne dabei in Tags oder Entities hineinzuschreiben.
export function highlightTerm(html: string, term: string): string {
  if (!term.trim()) return html;
  const re = new RegExp(`(<[^>]+>)|(${termPattern(term)})|&[a-z0-9#]+;`, "gi");
  return html.replace(re, (all, _tag, hit) => (hit ? `<mark class="search-hit">${hit}</mark>` : all));
}

// Wie oft highlightTerm in diesem HTML markieren würde
export function countHits(html: string, term: string): number {
  return highlightTerm(html, term).split('<mark class="search-hit">').length - 1;
}
