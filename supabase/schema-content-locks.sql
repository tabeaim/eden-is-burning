-- Inhalte verstecken: einzelne Posts, ganze Szenen oder eine Phase einer Szene
-- (ab einem bestimmten Post, offen – dann auch für alle neuen Posts – oder bis zu
-- einem bestimmten Post) vor bestimmten Spieler*innen verbergen. Der Post bzw. die Szene bleibt sichtbar (Titel,
-- Charakter, Datum), nur der Text nicht – die Ausgesperrten sehen stattdessen ein
-- Overlay mit einer optionalen Grußbotschaft.
--
-- Der Schutz liegt in der Datenbank: gesperrte Posts (und Zitate daraus) liefert
-- sie an die Ausgesperrten gar nicht aus – auch nicht über Suche oder Live-Updates.
-- Damit die Reihenfolge, „am Zug" usw. trotzdem stimmen, gibt es die Ansicht
-- `post_heads` mit den Eckdaten aller Posts ohne Text.
--
-- Sperren darf vorerst nur, wer Admin ist (siehe can_lock). Vorgesehen ist:
-- bei einem Post, wer als dessen Charakter schreiben darf; bei einer
-- Szene, wer mit einem eigenen Charakter mitspielt; Admins immer. Wer selbst
-- ausgesperrt ist, kann die Sperre nicht ändern – außer Admins: Sie dürfen sich
-- (zum Testen) auch selbst aussperren und die Sperre wieder aufheben.
--
-- Setzt schema-auth.sql, schema-npcs.sql, schema-npc-owners.sql,
-- schema-npc-tiers.sql und schema-trash.sql voraus.
-- Im Supabase SQL-Editor ausführen (Run). Wiederholbar (idempotent).

-- === 1) Tabelle ==============================================================
create table if not exists content_locks (
  id          text primary key,
  scene_id    text not null references scenes(id) on delete cascade,
  post_id     text,                                        -- leer = Szene (ganz oder ab Post)
  hidden_from text[] not null default '{}',                -- Spieler*innen-IDs
  message     text,                                        -- Grußbotschaft
  created_by  text references players(id) on delete set null,
  created_at  timestamptz not null default now()
);
-- Phasensperre: ohne post_id und mit Nummer gilt die Sperre ab diesem Post
-- (einschließlich) – bis to_post_number (einschließlich) oder, wenn leer, für
-- alle folgenden, auch neue. Eine Szene kann mehrere Phasen haben.
alter table content_locks add column if not exists from_post_number int;
alter table content_locks add column if not exists to_post_number int;
drop index if exists content_locks_target;
create unique index if not exists content_locks_target2
  on content_locks (scene_id, coalesce(post_id, ''), coalesce(from_post_number, 0));
create index if not exists content_locks_post on content_locks (post_id);

-- Ein Post lässt sich schon beim Schreiben verstecken: Die Sperre wird VOR dem
-- Post gespeichert, damit er nie ungeschützt in der Datenbank (und in den
-- Live-Updates) steht. Darum kein Fremdschlüssel auf posts; aufgeräumt wird
-- beim Löschen des Posts per Trigger.
alter table content_locks drop constraint if exists content_locks_post_id_fkey;

create or replace function public.content_locks_cleanup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from content_locks where post_id = old.id;
  return old;
end $$;

drop trigger if exists content_locks_cleanup on posts;
create trigger content_locks_cleanup after delete on posts
  for each row execute function public.content_locks_cleanup();

-- === 2) Hilfsfunktionen ======================================================
create or replace function public.current_player_id()
returns text language sql security definer stable set search_path = public as $$
  select id from players where auth_user_id = auth.uid() limit 1;
$$;

-- Darf ich als diesen Charakter schreiben? Wie playsAs in lib/characters.ts:
-- Statist*innen nur, wer sie zeitweise bespielt (co_owner_ids); sonst die
-- Besitzer*in oder Zugeordnete
create or replace function public.can_write_as(p_character text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from characters c
    where c.id = p_character
      and c.deleted_at is null
      and (
        c.co_owner_ids ? public.current_player_id()
        or (
          (not c.is_npc or coalesce(c.npc_tier, '') <> 'extra')
          and c.player_id = public.current_player_id()
        )
      )
  );
$$;

-- Darf ich diese Sperre setzen/ändern? (siehe oben)
-- VORERST NUR ADMINS: Das `false and` unten schaltet die Regel für alle
-- anderen aus; zum Freigeben für Autor*innen und Mitspielende entfernen (und
-- LOCKS_ADMIN_ONLY in lib/store.tsx auf false setzen).
create or replace function public.can_lock(p_scene text, p_post text)
returns boolean language sql security definer stable set search_path = public as $$
  select public.is_admin()
    or false and case
      when p_post is not null then exists (
        select 1 from posts p where p.id = p_post and p.scene_id = p_scene
          and public.can_write_as(p.character_id)
      )
      -- Post noch nicht veröffentlicht (Sperre beim Schreiben)
      or not exists (select 1 from posts p where p.id = p_post)
      else exists (
        select 1 from scenes s, unnest(s.participant_ids) as cid
        where s.id = p_scene and public.can_write_as(cid)
      )
    end;
$$;

-- Ist dieser Post vor mir versteckt? (eigene Sperre, ganze Szene oder Phase)
create or replace function public.hidden_for_me(p_scene text, p_post text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from content_locks l
    where l.scene_id = p_scene
      and public.current_player_id() = any (l.hidden_from)
      and (
        l.post_id = p_post
        or (
          l.post_id is null
          and (
            l.from_post_number is null
            or (select p.post_number from posts p where p.id = p_post)
              between l.from_post_number and coalesce(l.to_post_number, 2147483647)
          )
        )
      )
  );
$$;

grant execute on function public.current_player_id() to authenticated;
grant execute on function public.can_write_as(text) to authenticated;
grant execute on function public.can_lock(text, text) to authenticated;
grant execute on function public.hidden_for_me(text, text) to authenticated;

-- === 3) Zugriffsregeln der Sperren ===========================================
alter table content_locks enable row level security;

drop policy if exists "content_locks read" on content_locks;
create policy "content_locks read" on content_locks for select to authenticated
  using (public.is_approved());

drop policy if exists "content_locks insert" on content_locks;
create policy "content_locks insert" on content_locks for insert to authenticated
  with check (
    public.is_approved()
    and public.can_lock(scene_id, post_id)
    and (public.is_admin() or not (public.current_player_id() = any (hidden_from)))
  );

drop policy if exists "content_locks update" on content_locks;
create policy "content_locks update" on content_locks for update to authenticated
  using (
    public.is_approved()
    and public.can_lock(scene_id, post_id)
    and (public.is_admin() or not (public.current_player_id() = any (hidden_from)))
  )
  with check (
    public.can_lock(scene_id, post_id)
    and (public.is_admin() or not (public.current_player_id() = any (hidden_from)))
  );

drop policy if exists "content_locks delete" on content_locks;
create policy "content_locks delete" on content_locks for delete to authenticated
  using (
    public.is_approved()
    and public.can_lock(scene_id, post_id)
    and (public.is_admin() or not (public.current_player_id() = any (hidden_from)))
  );

grant select, insert, update, delete on content_locks to authenticated;
grant all on content_locks to service_role;

-- === 4) Posts und Zitate: Gesperrtes nicht ausliefern ========================
-- Bisher galt "write approved" für alles – auch fürs Lesen. Deshalb Lesen und
-- Schreiben getrennt.
do $$
declare t text;
begin
  foreach t in array array['posts', 'quotes']
  loop
    execute format('drop policy if exists "read approved" on %I;', t);
    execute format('drop policy if exists "write approved" on %I;', t);
    execute format('drop policy if exists "read unlocked" on %I;', t);
    execute format('drop policy if exists "insert approved" on %I;', t);
    execute format('drop policy if exists "update approved" on %I;', t);
    execute format('drop policy if exists "delete approved" on %I;', t);
    execute format('create policy "insert approved" on %I for insert to authenticated with check (public.is_approved());', t);
    execute format('create policy "update approved" on %I for update to authenticated using (public.is_approved()) with check (public.is_approved());', t);
    execute format('create policy "delete approved" on %I for delete to authenticated using (public.is_approved());', t);
  end loop;
end $$;

create policy "read unlocked" on posts for select to authenticated
  using (public.is_approved() and not public.hidden_for_me(scene_id, id));

create policy "read unlocked" on quotes for select to authenticated
  using (public.is_approved() and not public.hidden_for_me(scene_id, post_id));

-- === 5) Eckdaten aller Posts (ohne Text) =====================================
-- Läuft mit den Rechten der Besitzerin der Ansicht, also an der Sperre vorbei –
-- liefert aber nie den Text.
create or replace view post_heads as
  select id, scene_id, character_id, post_number, created_at
  from posts
  where public.is_approved();

revoke all on post_heads from anon;
grant select on post_heads to authenticated;

-- === 6) Live-Abgleich ========================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'content_locks'
  ) then
    alter publication supabase_realtime add table public.content_locks;
  end if;
end $$;
