-- Szenen: Buch-Formatierung abschalten. true = die Posts stehen wie in einem
-- Forum (Umbrüche wie getippt, ohne Einzüge und Blocksatz, siehe renderForum in
-- lib/format.ts); false = Roman-Satz wie bisher.
-- Im Supabase SQL-Editor ausführen (Run). Wiederholbar.

alter table scenes add column if not exists forum_format boolean not null default false;

-- Pro Post (und Entwurf) abweichend: true/false = eigene Wahl, leer = wie die Szene.
alter table posts add column if not exists forum_format boolean;
alter table post_drafts add column if not exists forum_format boolean;
