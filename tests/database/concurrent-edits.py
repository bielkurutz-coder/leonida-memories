"""Exercise committed, overlapping edits on a fresh disposable album_test_* Postgres database.

Requires psql (optionally identified by PSQL) and normal local PG connection variables.
"""
import os
import subprocess
import time
from uuid import uuid4

PSQL = [os.getenv("PSQL", "psql"), "-XAtq", "-v", "ON_ERROR_STOP=1"]
database = os.environ.get("PGDATABASE", "")
if not database.startswith("album_test_") or os.environ.get("PGHOST") not in ("localhost", "127.0.0.1", "::1"):
    raise SystemExit("Use a disposable local album_test_* database for committed concurrency fixtures.")

owner = str(uuid4())
owner_sql = f"""set local role authenticated;
set local "request.jwt.claims" = '{{"role":"authenticated","sub":"{owner}"}}';"""
home = "70000000-0000-4000-8000-000000000001"
away = "70000000-0000-4000-8000-000000000002"


def scalar(statement):
    result = subprocess.run(PSQL, input=statement, text=True, capture_output=True, check=True)
    return result.stdout.strip()


def wait_for(statement):
    deadline = time.monotonic() + 8
    while time.monotonic() < deadline:
        if scalar(statement) == "t":
            return
        time.sleep(0.025)
    raise RuntimeError("Two sessions did not reach the expected lock state")


def race(first, second, *, error=None):
    # Hold A open after its write. Observe B waiting on a database lock before committing A.
    first_name, second_name = "album_race_a_" + uuid4().hex, "album_race_b_" + uuid4().hex
    def connection(name):
        return subprocess.Popen(PSQL, env={**os.environ, "PGAPPNAME": name},
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    a, b = connection(first_name), connection(second_name)
    try:
        a.stdin.write(f"begin; {owner_sql} {first};\n")
        a.stdin.flush()
        wait_for(f"""select exists(select from pg_stat_activity
          where application_name='{first_name}' and state='idle in transaction');""")
        b.stdin.write(f"begin; {owner_sql} {second}; commit;\n")
        b.stdin.flush()
        wait_for(f"""select exists(select from pg_stat_activity
          where application_name='{second_name}' and wait_event_type='Lock');""")
        _, a_error = a.communicate("commit;\n", timeout=8)
        _, b_error = b.communicate(timeout=8)
        if a.returncode:
            raise AssertionError(a_error)
        if error:
            if not b.returncode or error not in b_error:
                raise AssertionError(f"Expected error {error!r}. Got {b_error!r}")
        elif b.returncode:
            raise AssertionError(b_error)
    finally:
        for child in (a, b):
            if child.poll() is None:
                child.kill()
                child.wait()


def reserve(photo, folder, each):
    return f"select album_reserve_photo('{photo}','{folder}','frame.png','image/png',{each},{each},{each})"


def prepare_photo(photo, folder):
    scalar(f"""begin; {owner_sql} {reserve(photo, folder, 10)};
      insert into storage.objects(bucket_id,name,metadata) values
       ('album-media','{photo}/original','{{"size":10,"mimetype":"image/png"}}'),
       ('album-media','{photo}/thumbnail.webp','{{"size":10,"mimetype":"image/webp"}}'),
       ('album-media','{photo}/preview.webp','{{"size":10,"mimetype":"image/webp"}}');
      commit;""")


scalar(f"""insert into auth.users(id) values ('{owner}');
  insert into auth.identities(provider_id,user_id,provider,identity_data)
    values ('810003','{owner}','github','{{"sub":"810003"}}');
  insert into album_private.owner_config values (true,'810003')
    on conflict (singleton) do update set github_id=excluded.github_id;""")
# Six reservations of 150 MB leave 100 MB for one 60 MB reservation.
for _ in range(6):
    scalar(f"begin; {owner_sql} {reserve(uuid4(), home, 50_000_000)}; commit;")
p1, p2 = uuid4(), uuid4()
race(reserve(p1, home, 20_000_000), reserve(p2, home, 20_000_000), error="Album storage quota exceeded")
assert scalar("select sum(original_bytes+thumbnail_bytes+preview_bytes) from album_private.media;") == "960000000"
assert scalar(f"select count(*) from album_private.media where id='{p2}'") == "0"
print("PASS concurrent 60 MB reservations with capacity for one")

photo, folder = uuid4(), uuid4()
scalar(f"begin; {owner_sql} select album_create_folder('Temporary folder','{folder}');commit;")
prepare_photo(photo, folder)
race(f"select album_delete_folder('{folder}')",f"select album_publish_photo('{photo}')",
     error="Upload is no longer active")
assert scalar(f"select status::text||':'||(folder_id is null)::text from album_private.media where id='{photo}'") == "deleting:true"
print("PASS folder deletion wins against in-flight publication")

photo, folder = uuid4(), uuid4()
scalar(f"begin; {owner_sql} select album_create_folder('Moving album','{folder}');commit;")
prepare_photo(photo, folder)
race(f"select album_publish_photo('{photo}')", f"select album_delete_folder('{folder}','{away}')")
assert scalar(f"select folder_id from album_private.media where id='{photo}'") == away
print("PASS completed publication moves with a concurrently deleted folder")

dest = uuid4()
scalar(f"begin; {owner_sql} select album_create_folder('Move destination','{dest}');commit;")
race(f"select album_delete_folder('{dest}')",f"select album_move_photos(array['{photo}'::uuid],'{dest}')",
     error="Destination folder no longer exists")
assert scalar(f"select folder_id from album_private.media where id='{photo}'") == away
print("PASS stale destination leaves the photo in its original folder")

race(f"select album_move_photos(array['{photo}'::uuid],'{home}')",
     f"select album_delete_photos(array['{photo}'::uuid])")
assert scalar(f"select status::text from album_private.media where id='{photo}'") == "deleting"
print("PASS deletion following a concurrent move leaves only cleanup work")
