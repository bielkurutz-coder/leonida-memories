-- Isolated, migrated Supabase database. All fixtures and edits roll back.
begin;
set local plpgsql.check_asserts = on;

create function pg_temp.expect_stale(folder uuid, desired uuid[], expected uuid[]) returns void
language plpgsql as $$
begin
  begin
    perform public.album_set_order(folder, desired, expected);
  exception when raise_exception then
    if sqlerrm = 'Photo order changed' then return; end if;
    raise;
  end;
  raise exception 'An invalid or stale order was accepted';
end;
$$;

create function pg_temp.manual_ids(folder uuid) returns uuid[] language sql as $$
  select array(select (p->>'id')::uuid from jsonb_array_elements(public.album_catalog()->'photos') p
    where (p->>'folder_id')::uuid = folder and p->>'manual_position' is not null
    order by (p->>'manual_position')::integer);
$$;

do $cases$
declare
  owner_id uuid := gen_random_uuid();
  stranger_id uuid := gen_random_uuid();
  source uuid := gen_random_uuid();
  destination uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  incoming uuid := gen_random_uuid();
  pending uuid := gen_random_uuid();
  first_order uuid[] := array[b,a,c];
begin
  insert into auth.users(id) values (owner_id), (stranger_id);
  insert into auth.identities(provider_id, user_id, provider, identity_data) values
    ('81133101', owner_id, 'github', '{"sub":"81133101"}'),
    ('81133102', stranger_id, 'github', '{"sub":"81133102"}');
  insert into album_private.owner_config values (true, '81133101')
    on conflict (singleton) do update set github_id = excluded.github_id;
  insert into album_private.folders(id, name) values (source, 'Morning'), (destination, 'Night');
  insert into album_private.media
    (id, folder_id, name, original_mime, original_bytes, thumbnail_bytes, preview_bytes, status, published_at)
  select photo, folder, 'frame.jpg', 'image/jpeg', 10, 5, 7, 'published', now()
    from (values (a,source),(b,source),(c,source),(incoming,destination)) fixtures(photo,folder);
  insert into album_private.media
    (id, folder_id, name, original_mime, original_bytes, thumbnail_bytes, preview_bytes)
    values (pending, source, 'later.jpg', 'image/jpeg', 10, 5, 7);

  set local role anon;
  assert not has_function_privilege(current_user, 'public.album_set_order(uuid,uuid[],uuid[])','execute');
  assert pg_temp.manual_ids(source) = '{}'::uuid[], 'Existing photos default to automatic order';
  assert (select p ?& array['id','folder_id','name','caption','added_at','captured_at','manual_position']
    from jsonb_array_elements(public.album_catalog()->'photos') p where (p->>'id')::uuid = a);
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated')::text, true);
  begin
    perform public.album_set_order(source, first_order, '{}');
    raise exception 'Unauthorized account reordered the folder';
  exception when insufficient_privilege then
    assert sqlerrm = 'Only the album owner can edit';
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  perform public.album_set_order(source, first_order, '{}');
  assert pg_temp.manual_ids(source) = first_order, 'The public catalog exposes the saved order';
  perform public.album_set_order(source, first_order, '{}'); -- Repeat a successful request.
  perform pg_temp.expect_stale(source, array[c,b,a], '{}'); -- Second tab edited the prior order.
  perform pg_temp.expect_stale(source, null, '{}');
  perform pg_temp.expect_stale(source, array[a,a,b], first_order);
  perform pg_temp.expect_stale(source, array[a,b], first_order);
  perform pg_temp.expect_stale(source, array[a,b,incoming], first_order);
  perform pg_temp.expect_stale(source, array[a,b,pending], first_order);
  perform pg_temp.expect_stale(source, array[a,b,null::uuid], first_order);
  perform pg_temp.expect_stale(source, first_order, array[b,b,c]);
  perform pg_temp.expect_stale(source, first_order, array[incoming]);
  perform pg_temp.expect_stale(source, first_order, null);
  perform pg_temp.expect_stale(gen_random_uuid(), '{}', '{}');
  assert pg_temp.manual_ids(source) = first_order, 'Rejected edits preserve all existing positions';

  perform public.album_set_order(destination, array[incoming], '{}');
  perform public.album_move_photos(array[incoming], source);
  assert pg_temp.manual_ids(source) = first_order, 'Incoming photo has no manual position';
  perform pg_temp.expect_stale(source, first_order, first_order); -- The published membership changed.
  perform public.album_set_order(source, array[c,incoming,b,a], first_order);
  perform public.album_move_photos(array[b], source);
  assert pg_temp.manual_ids(source) = array[c,incoming,b,a], 'Moving to the same folder preserves its order';
  perform public.album_move_photos(array[b], destination);
  assert pg_temp.manual_ids(source) = array[c,incoming,a];
  assert pg_temp.manual_ids(destination) = '{}'::uuid[], 'Moving to another folder clears the position';
  perform public.album_set_order(source, null, array[c,incoming,a]);
  assert pg_temp.manual_ids(source) = '{}'::uuid[], 'Reset clears every position';
  perform pg_temp.expect_stale(source, null, array[c,incoming,a]); -- Reset still checks its expected revision.

  perform public.album_set_order(source, array[a,incoming,c], '{}');
  perform public.album_set_order(destination, array[b], '{}');
  perform public.album_delete_folder(source, destination);
  assert pg_temp.manual_ids(destination) = array[b], 'Deleting a folder keeps the destination order intact';
  reset role;
end;
$cases$;
rollback;
