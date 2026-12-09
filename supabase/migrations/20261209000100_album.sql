-- One dedicated album per Supabase project. A trusted administrator inserts the
-- verified numeric GitHub account ID in owner_config after provisioning.
create schema album_private;
revoke all on schema album_private from public, anon, authenticated;
grant usage on schema album_private to authenticated;

create table album_private.owner_config (
  singleton boolean primary key default true check (singleton),
  github_id text not null check (github_id ~ '^[1-9][0-9]*$')
);

create table album_private.folders (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  slot smallint unique check (slot between 0 and 3),
  featured_id uuid,
  position bigint generated always as identity unique
);

-- Abandoned reservations and unpublished deletion jobs still hold their quota
-- until Storage has removed their actual objects.
create type album_private.media_status as enum ('reserved', 'published', 'deleting');
create table album_private.media (
  id uuid primary key,
  folder_id uuid references album_private.folders(id),
  name text not null check (btrim(name) <> ''),
  caption text not null default '',
  original_mime text not null check (original_mime in ('image/jpeg', 'image/png', 'image/webp')),
  original_bytes bigint not null check (original_bytes between 1 and 50000000),
  thumbnail_bytes bigint not null check (thumbnail_bytes between 1 and 50000000),
  preview_bytes bigint not null check (preview_bytes between 1 and 50000000),
  captured_at timestamptz,
  published_at timestamptz,
  touched_at timestamptz not null default now(),
  status album_private.media_status not null default 'reserved',
  check ((status = 'deleting') = (folder_id is null)),
  check (status <> 'published' or published_at is not null)
);
create index album_media_folder_idx on album_private.media(folder_id);
alter table album_private.folders add constraint album_folder_feature_fk
  foreign key (featured_id) references album_private.media(id) on delete set null;

-- Remember deleted published IDs, without retaining file names, captions or data.
-- Late retries cannot resurrect a deliberately deleted photo.
create table album_private.deleted_ids (id uuid primary key);

alter table album_private.owner_config enable row level security;
alter table album_private.folders enable row level security;
alter table album_private.media enable row level security;
alter table album_private.deleted_ids enable row level security;
revoke all on all tables in schema album_private from public, anon, authenticated;
revoke all on all sequences in schema album_private from public, anon, authenticated;

insert into album_private.folders (id, name, slot) values
  ('70000000-0000-4000-8000-000000000001', 'Jason and Lucia', 0),
  ('70000000-0000-4000-8000-000000000002', 'Jason', 1),
  ('70000000-0000-4000-8000-000000000003', 'Lucia', 2),
  ('70000000-0000-4000-8000-000000000004', 'World', 3);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('album-media', 'album-media', true, 50000000, array['image/jpeg','image/png','image/webp']);

create function public.album_is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.identities i
    join album_private.owner_config c on c.github_id = i.provider_id
    where i.user_id = (select auth.uid()) and i.provider = 'github'
  );
$$;

-- Every catalog change and quota decision shares one transaction lock.
-- A competing upload, import, move or delete sees the committed result first.
create function album_private.lock_for_edit() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.album_is_owner() then
    raise exception using errcode = '42501', message = 'Only the album owner can edit';
  end if;
  perform pg_advisory_xact_lock(75794318, 1);
end;
$$;

create function public.album_catalog() returns jsonb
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
        'added_at', m.published_at, 'captured_at', m.captured_at
      ) order by m.published_at desc, m.id)
      from album_private.media m where m.status = 'published'
    ), '[]'::jsonb)
  );
$$;

create function public.album_create_folder(p_name text, p_id uuid default gen_random_uuid()) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform album_private.lock_for_edit();
  if exists (select from album_private.folders where id = p_id and name = btrim(p_name)) then
    return p_id;
  end if;
  insert into album_private.folders (id, name) values (p_id, btrim(p_name));
  return p_id;
end;
$$;

create function public.album_rename_folder(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform album_private.lock_for_edit();
  update album_private.folders set name = btrim(p_name) where id = p_id;
  if not found then raise exception 'Folder no longer exists'; end if;
end;
$$;

create function public.album_set_feature(p_folder_id uuid, p_photo_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform album_private.lock_for_edit();
  if p_photo_id is not null and not exists (
    select from album_private.media where id = p_photo_id and folder_id = p_folder_id and status = 'published'
  ) then raise exception 'Featured photo no longer belongs to this folder'; end if;
  update album_private.folders set featured_id = p_photo_id where id = p_folder_id;
  if not found then raise exception 'Folder no longer exists'; end if;
end;
$$;

create function public.album_set_caption(p_photo_id uuid, p_caption text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform album_private.lock_for_edit();
  update album_private.media set caption = btrim(coalesce(p_caption, ''))
  where id = p_photo_id and status = 'published';
  if not found then raise exception 'Photo no longer exists'; end if;
end;
$$;

create function public.album_move_photos(p_photo_ids uuid[], p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform album_private.lock_for_edit();
  if not exists (select from album_private.folders where id = p_to) then
    raise exception 'Destination folder no longer exists';
  end if;
  if exists (
    select from unnest(p_photo_ids) requested(id) where not exists
      (select from album_private.media m where m.id = requested.id and m.status = 'published')
  ) then raise exception 'Some photos no longer exist'; end if;
  update album_private.folders set featured_id = null
    where id <> p_to and featured_id = any(p_photo_ids);
  update album_private.media set folder_id = p_to
    where id = any(p_photo_ids) and status = 'published';
end;
$$;

create function public.album_delete_photos(p_photo_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform album_private.lock_for_edit();
  update album_private.folders set featured_id = null where featured_id = any(p_photo_ids);
  update album_private.media set status = 'deleting', folder_id = null, touched_at = now()
    where id = any(p_photo_ids) and status = 'published';
end;
$$;

create function public.album_delete_folder(p_id uuid, p_to uuid default null, p_new_name text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  destination uuid := p_to;
begin
  perform album_private.lock_for_edit();
  -- A successful folder deletion may be submitted again after a lost response.
  if not exists (select from album_private.folders where id = p_id) then return; end if;
  if p_to is not null and p_new_name is not null then raise exception 'Choose one destination'; end if;
  if p_to is not null and (p_to = p_id or not exists (select from album_private.folders where id = p_to)) then
    raise exception 'Destination folder no longer exists';
  end if;
  if p_new_name is not null then
    insert into album_private.folders(name) values (btrim(p_new_name)) returning id into destination;
  end if;
  if destination is null and exists (
    select from album_private.media where folder_id = p_id and status = 'published'
  ) then raise exception 'Choose a destination for the photos'; end if;
  update album_private.media set folder_id = destination where folder_id = p_id and status = 'published';
  -- In-flight uploads were targeted to the deleted folder and were never published.
  update album_private.media set status = 'deleting', folder_id = null, touched_at = now()
    where folder_id = p_id and status = 'reserved';
  delete from album_private.folders where id = p_id;
end;
$$;

create function public.album_reserve_photo(
  p_photo_id uuid, p_folder_id uuid, p_name text, p_mime text,
  p_original_bytes bigint, p_thumbnail_bytes bigint, p_preview_bytes bigint,
  p_captured_at timestamptz default null
) returns text language plpgsql security definer set search_path = '' as $$
declare
  existing album_private.media%rowtype;
  occupied numeric;
begin
  perform album_private.lock_for_edit();
  if exists (select from album_private.deleted_ids where id = p_photo_id) then
    raise exception 'This photo has been deleted';
  end if;
  select * into existing from album_private.media where id = p_photo_id;
  if found then
    if existing.status = 'deleting' then raise exception 'Photo cleanup is pending'; end if;
    if row(existing.name, existing.original_mime, existing.original_bytes, existing.thumbnail_bytes, existing.preview_bytes, existing.captured_at)
        is distinct from row(p_name, p_mime, p_original_bytes, p_thumbnail_bytes, p_preview_bytes, p_captured_at) then
      raise exception 'Reservation belongs to a different upload';
    end if;
    if existing.status = 'published' then return 'published'; end if;
    if existing.folder_id is distinct from p_folder_id then raise exception 'Upload folder changed'; end if;
    update album_private.media set touched_at = now() where id = p_photo_id;
    return 'reserved';
  end if;
  if not exists (select from album_private.folders where id = p_folder_id) then raise exception 'Folder no longer exists'; end if;
  -- Cast each component before addition to avoid a bigint overflow on invalid input.
  select coalesce(sum(original_bytes + thumbnail_bytes + preview_bytes), 0) into occupied from album_private.media;
  if occupied + p_original_bytes::numeric + p_thumbnail_bytes::numeric + p_preview_bytes::numeric > 1000000000 then
    raise exception using errcode = 'P0001', message = 'Album storage quota exceeded';
  end if;
  insert into album_private.media
    (id, folder_id, name, original_mime, original_bytes, thumbnail_bytes, preview_bytes, captured_at)
  values (p_photo_id, p_folder_id, p_name, p_mime, p_original_bytes, p_thumbnail_bytes, p_preview_bytes, p_captured_at);
  return 'reserved';
end;
$$;

-- Storage can preflight inserts before file metadata is known. When an object
-- is written with metadata, also enforce the exact reserved size and MIME.
-- A share lock prevents a late upload transaction overtaking cancellation.
create function album_private.can_store(p_path text, p_metadata jsonb) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  media_row album_private.media%rowtype;
  expected_size bigint;
  expected_type text := 'image/webp';
  photo_key text := split_part(p_path, '/', 1);
begin
  if not public.album_is_owner() or photo_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then return false; end if;
  select * into media_row from album_private.media where id = photo_key::uuid and status = 'reserved' for share;
  if not found then return false; end if;
  case p_path
    when photo_key || '/original' then
      expected_size := media_row.original_bytes;
      expected_type := media_row.original_mime;
    when photo_key || '/thumbnail.webp' then expected_size := media_row.thumbnail_bytes;
    when photo_key || '/preview.webp' then expected_size := media_row.preview_bytes;
    else return false;
  end case;
  return (p_metadata->>'size' is null or p_metadata->>'size' = expected_size::text)
    and (p_metadata->>'mimetype' is null or p_metadata->>'mimetype' = expected_type);
end;
$$;

create function album_private.can_remove(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.album_is_owner() and exists (
    select from album_private.media m where m.status = 'deleting'
      and p_path in (m.id::text || '/original', m.id::text || '/thumbnail.webp', m.id::text || '/preview.webp')
  );
$$;

create policy album_owner_lists_objects on storage.objects for select to authenticated
using (bucket_id = 'album-media' and (select public.album_is_owner()));
create policy album_reserved_objects_insert on storage.objects for insert to authenticated
with check (bucket_id = 'album-media' and album_private.can_store(name, metadata));
create policy album_queued_objects_delete on storage.objects for delete to authenticated
using (bucket_id = 'album-media' and album_private.can_remove(name));

create function public.album_publish_photo(p_photo_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  item album_private.media%rowtype;
  matched integer;
begin
  perform album_private.lock_for_edit();
  select * into item from album_private.media where id = p_photo_id for update;
  if not found or item.status = 'deleting' then raise exception 'Upload is no longer active'; end if;
  if item.status = 'published' then return; end if;
  select count(*) into matched from (values
    ('original', item.original_bytes, item.original_mime),
    ('thumbnail.webp', item.thumbnail_bytes, 'image/webp'),
    ('preview.webp', item.preview_bytes, 'image/webp')
  ) as part(filename, size_bytes, mime)
  join storage.objects o on o.bucket_id = 'album-media' and o.name = p_photo_id::text || '/' || part.filename
    and o.metadata->>'size' = part.size_bytes::text and o.metadata->>'mimetype' = part.mime;
  if matched <> 3 then raise exception 'Upload is incomplete or does not match its reservation'; end if;
  update album_private.media set status = 'published', published_at = now(), touched_at = now() where id = p_photo_id;
end;
$$;

create function public.album_cancel_upload(p_photo_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform album_private.lock_for_edit();
  -- A lost response to publication must never turn a published photo into cleanup.
  update album_private.media set status = 'deleting', folder_id = null, touched_at = now()
    where id = p_photo_id and status = 'reserved';
end;
$$;

create function public.album_pending_cleanup() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform album_private.lock_for_edit();
  update album_private.media set status = 'deleting', folder_id = null, touched_at = now()
    where status = 'reserved' and touched_at < now() - interval '24 hours';
  return (select coalesce(jsonb_agg(id order by touched_at, id), '[]'::jsonb)
          from album_private.media where status = 'deleting');
end;
$$;

create function public.album_finish_cleanup(p_photo_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  was_published boolean;
begin
  perform album_private.lock_for_edit();
  select published_at is not null into was_published
    from album_private.media where id = p_photo_id and status = 'deleting' for update;
  if not found then return; end if;
  if exists (select from storage.objects where bucket_id = 'album-media' and name in
    (p_photo_id::text || '/original', p_photo_id::text || '/thumbnail.webp', p_photo_id::text || '/preview.webp'))
    then raise exception 'Storage cleanup is incomplete'; end if;
  if was_published then insert into album_private.deleted_ids values (p_photo_id); end if;
  delete from album_private.media where id = p_photo_id;
end;
$$;

-- The Storage API is the only file writer. The catalog RPCs are the only table
-- writers. New Supabase roles must opt in explicitly to each public endpoint.
revoke all on all functions in schema album_private from public, anon, authenticated;
grant execute on function album_private.can_store(text,jsonb), album_private.can_remove(text) to authenticated;

do $permissions$
declare
  endpoint regprocedure;
begin
  foreach endpoint in array array[
    'public.album_is_owner()'::regprocedure,
    'public.album_catalog()'::regprocedure,
    'public.album_create_folder(text,uuid)'::regprocedure,
    'public.album_rename_folder(uuid,text)'::regprocedure,
    'public.album_set_feature(uuid,uuid)'::regprocedure,
    'public.album_set_caption(uuid,text)'::regprocedure,
    'public.album_move_photos(uuid[],uuid)'::regprocedure,
    'public.album_delete_photos(uuid[])'::regprocedure,
    'public.album_delete_folder(uuid,uuid,text)'::regprocedure,
    'public.album_reserve_photo(uuid,uuid,text,text,bigint,bigint,bigint,timestamptz)'::regprocedure,
    'public.album_publish_photo(uuid)'::regprocedure,
    'public.album_cancel_upload(uuid)'::regprocedure,
    'public.album_pending_cleanup()'::regprocedure,
    'public.album_finish_cleanup(uuid)'::regprocedure
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', endpoint);
    execute format('grant execute on function %s to authenticated', endpoint);
  end loop;
end;
$permissions$;
grant execute on function public.album_is_owner(), public.album_catalog() to anon;
