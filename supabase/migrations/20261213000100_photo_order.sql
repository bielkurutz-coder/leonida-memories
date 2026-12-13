alter table album_private.media
  add column manual_position integer check (manual_position > 0),
  add constraint album_folder_manual_position unique (folder_id, manual_position)
    deferrable initially immediate;

create function album_private.clear_moved_photo_order() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.manual_position := null;
  return new;
end;
$$;
revoke all on function album_private.clear_moved_photo_order() from public, anon, authenticated;

create trigger album_clear_moved_photo_order before update of folder_id on album_private.media
  for each row when (old.folder_id is distinct from new.folder_id)
  execute function album_private.clear_moved_photo_order();

create or replace function public.album_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'folders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'name', f.name, 'slot', f.slot, 'featured_id', f.featured_id
      ) order by f.position) from album_private.folders f
    ), '[]'::jsonb),
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'folder_id', m.folder_id, 'name', m.name, 'caption', m.caption,
        'added_at', m.published_at, 'captured_at', m.captured_at, 'manual_position', m.manual_position
      ) order by m.published_at desc, m.id)
      from album_private.media m where m.status = 'published'
    ), '[]'::jsonb)
  );
$$;

-- A non-null proposal is a permutation of every currently published photo.
-- The prior manual list excludes recent uploads and photos moved into this folder.
create function public.album_set_order(p_folder_id uuid, p_photo_ids uuid[], p_expected_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  published uuid[];
  previous uuid[];
begin
  perform album_private.lock_for_edit();
  if not exists (select from album_private.folders where id = p_folder_id) then
    raise exception 'Photo order changed';
  end if;

  select coalesce(array_agg(id order by id), '{}'),
         coalesce(array_agg(id order by manual_position) filter (where manual_position is not null), '{}')
    into published, previous
    from album_private.media where folder_id = p_folder_id and status = 'published';

  if p_expected_ids is null or array_ndims(p_expected_ids) > 1
      or cardinality(p_expected_ids) <> (select count(*) from unnest(published) p(id) where id = any(p_expected_ids))
      or (p_photo_ids is not null and (array_ndims(p_photo_ids) > 1
          or array(select id from unnest(p_photo_ids) p(id) order by id) <> published)) then
    raise exception 'Photo order changed';
  end if;
  if p_photo_ids = previous then return; end if; -- Retry after a lost success response.
  if p_expected_ids <> previous then raise exception 'Photo order changed'; end if;

  if p_photo_ids is null then
    update album_private.media set manual_position = null
      where folder_id = p_folder_id and manual_position is not null;
  else
    update album_private.media m set manual_position = p.position::integer
      from unnest(p_photo_ids) with ordinality p(id, position)
      where m.id = p.id and m.manual_position is distinct from p.position;
  end if;
end;
$$;
revoke all on function public.album_set_order(uuid,uuid[],uuid[]) from public, anon, authenticated;
grant execute on function public.album_set_order(uuid,uuid[],uuid[]) to authenticated;
