-- Szene aufteilen: „Ab hier neues Chapter" am Post. Die App legt die neue Szene
-- an (als nächstes Chapter, siehe schema-scene-chapters.sql) und ruft dann
-- move_posts_to_chapter auf: Der gewählte Post und alle danach wandern in die
-- neue Szene und werden dort ab 1 neu nummeriert. Zitate und Sperren ziehen mit:
--   - Sperren einzelner Posts wandern mit ihrem Post
--   - Phasensperren, die ab dem Teilungspunkt beginnen, wandern (neu nummeriert)
--   - eine Sperre der ganzen Szene und Phasen über den Teilungspunkt hinweg
--     gelten zusätzlich auch für das neue Chapter
--
-- Dürfen: Admins und wer als einer der Charaktere der Szene schreiben darf
-- (can_write_as). Der erste Post bleibt immer in der alten Szene.
--
-- Der Gelesen-Stand der alten Szene gilt auch fürs neue Chapter.
--
-- Setzt schema-scene-chapters.sql, schema-content-locks.sql und schema-reads.sql voraus.
-- Im Supabase SQL-Editor ausführen (Run). Wiederholbar (idempotent).

create or replace function public.move_posts_to_chapter(p_from text, p_post text, p_to text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  k     int;
  moved int;
begin
  if not public.is_approved() then raise exception 'Keine Berechtigung'; end if;
  if not (
    public.is_admin()
    or exists (
      select 1 from scenes s, unnest(s.participant_ids) as pid
      where s.id = p_from and public.can_write_as(pid)
    )
  ) then
    raise exception 'Keine Berechtigung';
  end if;

  select post_number into k from posts where id = p_post and scene_id = p_from;
  if k is null then raise exception 'Post nicht gefunden'; end if;
  if k <= 1 then raise exception 'Der erste Post bleibt in der Szene'; end if;
  if not exists (select 1 from scenes where id = p_to) then raise exception 'Neue Szene fehlt'; end if;
  if exists (select 1 from posts where scene_id = p_to) then raise exception 'Die neue Szene hat schon Posts'; end if;

  update posts set scene_id = p_to, post_number = post_number - k + 1
   where scene_id = p_from and post_number >= k;
  get diagnostics moved = row_count;

  update quotes set scene_id = p_to
   where scene_id = p_from and post_id in (select id from posts where scene_id = p_to);

  -- Ganze Szene / Phasen über den Teilungspunkt: auch fürs neue Chapter
  insert into content_locks (id, scene_id, post_id, hidden_from, message, created_by, from_post_number, to_post_number)
  select 'lock_' || substr(md5(random()::text || l.id), 1, 10), p_to, null, l.hidden_from, l.message, l.created_by,
         case when l.from_post_number is null then null else 1 end,
         case when l.to_post_number is null then null else l.to_post_number - k + 1 end
    from content_locks l
   where l.scene_id = p_from and l.post_id is null
     and (
       l.from_post_number is null
       or (l.from_post_number < k and (l.to_post_number is null or l.to_post_number >= k))
     )
  on conflict do nothing;

  -- Phasen ab dem Teilungspunkt wandern
  update content_locks
     set scene_id = p_to,
         from_post_number = from_post_number - k + 1,
         to_post_number = to_post_number - k + 1
   where scene_id = p_from and post_id is null and from_post_number >= k;

  -- Sperren einzelner Posts wandern mit ihrem Post
  update content_locks set scene_id = p_to
   where scene_id = p_from and post_id in (select id from posts where scene_id = p_to);

  -- Gelesen-Stand übernehmen: wer die Szene gelesen hatte, sieht das neue
  -- Chapter nicht als neu (die Posts sind ja dieselben)
  insert into read_marks (player_id, item_id, seen_at)
  select r.player_id, p_to, r.seen_at from read_marks r where r.item_id = p_from
  on conflict (player_id, item_id) do update set seen_at = greatest(read_marks.seen_at, excluded.seen_at);

  return moved;
end;
$$;

grant execute on function public.move_posts_to_chapter(text, text, text) to authenticated;
