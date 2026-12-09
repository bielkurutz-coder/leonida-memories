-- Run against an isolated, migrated Supabase database. All fixtures roll back.
begin;
set local search_path = public, extensions;
select no_plan();

insert into auth.users(id) values
  ('19000000-0000-4000-8000-000000000001'),
  ('19000000-0000-4000-8000-000000000002');
insert into auth.identities(provider_id, user_id, provider, identity_data) values
  ('810001', '19000000-0000-4000-8000-000000000001', 'github', '{"sub":"810001"}'),
  ('810002', '19000000-0000-4000-8000-000000000002', 'github', '{"sub":"810002"}');
insert into album_private.owner_config(singleton, github_id) values (true, '810001')
  on conflict (singleton) do update set github_id = excluded.github_id;

set local role anon;
select is(album_is_owner(), false, 'Anonymous visitor is read only');
select is(jsonb_array_length(album_catalog()->'folders'), 4, 'Public catalog starts with four folders');
select throws_ok($$select album_create_folder('Test')$$,'42501',
  'permission denied for function album_create_folder', 'Anonymous visitor cannot create folders');
reset role;

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"19000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(album_is_owner(), false, 'Other GitHub account is read only');
select is(jsonb_array_length(album_catalog()->'folders'), 4, 'Other account can view the catalog');
select throws_ok($$select album_create_folder('Test')$$,'42501',
  'Only the album owner can edit', 'Other account cannot create a folder');
select throws_ok($$select album_pending_cleanup()$$,'42501',
  'Only the album owner can edit', 'Other account cannot inspect pending cleanup');
select ok(not has_table_privilege(current_user,'album_private.owner_config','SELECT'), 'Owner binding is private');
select ok(not has_table_privilege(current_user,'album_private.media','UPDATE'), 'Media rows cannot be edited directly');

set local "request.jwt.claims" = '{"sub":"19000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(album_is_owner(),true,'Explicit GitHub identity can manage the album');
select is(album_create_folder('Nova pasta', '71000000-0000-4000-8000-000000000001'),
  '71000000-0000-4000-8000-000000000001'::uuid, 'Stable folder creation ID');
select is(album_create_folder('Nova pasta', '71000000-0000-4000-8000-000000000001'),
  '71000000-0000-4000-8000-000000000001'::uuid, 'Folder creation retry is idempotent');
select is(album_reserve_photo('29000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','photo.png','image/png',100,11,22),
  'reserved','Owner reserves storage for three image versions');
select is(jsonb_array_length(album_catalog()->'photos'),0,'Pending photo stays outside public catalog');
select throws_ok($$select album_publish_photo('29000000-0000-4000-8000-000000000001')$$,'P0001',
  'Upload is incomplete or does not match its reservation','Publication requires all three objects');
select throws_ok($$insert into storage.objects(bucket_id,name,metadata) values
  ('album-media','29000000-0000-4000-8000-000000000001/original','{"size":101,"mimetype":"image/png"}')$$,
  '42501', 'new row violates row-level security policy for table "objects"', 'The reserved file size is enforced');

insert into storage.objects(bucket_id,name,metadata) values
  ('album-media','29000000-0000-4000-8000-000000000001/original','{"size":100,"mimetype":"image/png"}'),
  ('album-media','29000000-0000-4000-8000-000000000001/thumbnail.webp','{"size":11,"mimetype":"image/webp"}'),
  ('album-media','29000000-0000-4000-8000-000000000001/preview.webp','{"size":22,"mimetype":"image/webp"}');
select lives_ok($$select album_publish_photo('29000000-0000-4000-8000-000000000001')$$,'Completed reservation publishes');
select lives_ok($$select album_publish_photo('29000000-0000-4000-8000-000000000001')$$,'Publication retry is idempotent');
select lives_ok($$select album_set_caption('29000000-0000-4000-8000-000000000001','Fim de tarde')$$,'Owner can caption a photo');
select lives_ok($$select album_set_feature('71000000-0000-4000-8000-000000000001','29000000-0000-4000-8000-000000000001')$$,'Owner can pin a folder cover');
select throws_ok($$select album_delete_folder('71000000-0000-4000-8000-000000000001')$$,'P0001',
  'Choose a destination for the photos','Deleting an occupied folder requires a destination');
select lives_ok($$select album_delete_folder('71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000004')$$,
  'Folder removal transfers photos atomically');
select is(album_catalog()#>>'{photos,0,caption}','Fim de tarde','Caption survives transfer');
select is(album_catalog()#>>'{photos,0,folder_id}','70000000-0000-4000-8000-000000000004','Transferred photo is in its destination');
select lives_ok($$select album_delete_photos(array['29000000-0000-4000-8000-000000000001'::uuid])$$,'Owner can delete a photo');
select is(jsonb_array_length(album_catalog()->'photos'),0,'Deleted photo is immediately hidden');
select ok(album_pending_cleanup() ? '29000000-0000-4000-8000-000000000001','Deletion creates durable cleanup work');
select throws_ok($$select album_finish_cleanup('29000000-0000-4000-8000-000000000001')$$,'P0001',
  'Storage cleanup is incomplete','Cleanup cannot free quota while objects remain');

reset role;
select * from finish();
rollback;
