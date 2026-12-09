-- Chapters: mehrere Szenen gehören zu einer Oberszene (z. B. nach einem
-- Zeitsprung, auch mit anderer Besetzung). Jedes Chapter bleibt eine eigene
-- Szene mit eigenem Titel, Datum, Ort und eigenen Posts; die Oberszene hat einen
-- eigenen Titel für alles, dazu optional Zusammenfassung und Header-Bild.
--
-- scenes.story_id  – die Oberszene (leer = kein Chapter)
-- scenes.chapter_no – Reihenfolge innerhalb der Oberszene (1, 2, 3 …), fest
--                     vergeben, nicht aus dem Datum berechnet (Rückblenden möglich)
--
-- Eine Oberszene mit nur noch einem Chapter löst die App auf. Jede*r
-- Freigeschaltete darf Oberszenen anlegen und ändern und jede Szene anhängen
-- (wie bei den Szenen selbst).
--
-- Im Supabase SQL-Editor ausführen (Run). Wiederholbar (idempotent).

create table if not exists scene_stories (
  id          text primary key,
  title       text not null,
  summary     text,
  header_url  text,
  created_by  text references players(id) on delete set null,
  created_at  timestamptz not null default now()
);

alter table scenes add column if not exists story_id text references scene_stories(id) on delete set null;
alter table scenes add column if not exists chapter_no int;
create index if not exists scenes_story_id on scenes(story_id);

alter table scene_stories enable row level security;

drop policy if exists "scene_stories approved all" on scene_stories;
create policy "scene_stories approved all" on scene_stories for all to authenticated
  using (public.is_approved()) with check (public.is_approved());

-- Live-Abgleich
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'scene_stories'
  ) then
    alter publication supabase_realtime add table public.scene_stories;
  end if;
end $$;
