"""Create a disposable owner's Playwright session for a loopback Supabase stack.

Set E2E_DATABASE_URL, E2E_SUPABASE_URL, E2E_SERVICE_KEY, E2E_ANON_KEY,
E2E_BASE_URL and E2E_OWNER_STATE. Run after applying the album migration.
E2E_READER_STATE optionally writes a separate signed-in reader session.
E2E_PSQL may point to a separately installed psql. Does not contact GitHub.
"""
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
from urllib.parse import unquote, urlsplit
from urllib.request import Request, urlopen
from uuid import UUID


FIXTURE_PROVIDER_ID = "900000000000000123"
EMAIL = "leonida-e2e-owner@example.test"


def loopback(name):
    value = os.environ[name]
    if urlsplit(value).hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise ValueError(f"{name} must point to the isolated local stack")
    return value


def main():
    pg = urlsplit(loopback("E2E_DATABASE_URL"))
    pg_env = {**os.environ, "PGHOST": pg.hostname, "PGPORT": str(pg.port or 5432),
              "PGUSER": unquote(pg.username or "postgres"), "PGDATABASE": unquote(pg.path.lstrip("/") or "postgres")}
    if pg.password:
        pg_env["PGPASSWORD"] = unquote(pg.password)
    api = loopback("E2E_SUPABASE_URL").rstrip("/")
    app = urlsplit(loopback("E2E_BASE_URL"))
    owner = Path(os.environ["E2E_OWNER_STATE"])

    def sql(statement, **variables):
        command = [os.getenv("E2E_PSQL", "psql"), "-XAtq", "--set", "ON_ERROR_STOP=1"]
        for name, value in variables.items():
            command.extend(["--set", f"{name}={value}"])
        result = subprocess.run(command, input=statement, text=True, capture_output=True,
                                env=pg_env)
        if result.returncode:
            raise RuntimeError(f"Local fixture SQL failed: {result.stderr.strip()}")
        return result.stdout.strip()

    def auth(path, method, payload, key):
        req = Request(api + "/auth/v1/" + path, method=method, data=json.dumps(payload).encode(),
                      headers={"apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json"})
        with urlopen(req, timeout=15) as res:
            return json.load(res)

    configured = sql("select github_id from album_private.owner_config where singleton;")
    if configured and configured != FIXTURE_PROVIDER_ID:
        raise RuntimeError("This local database is bound to another owner")

    def ensure_user(email):
        existing = sql("""select id from auth.users where email=:'email'
                      and raw_app_meta_data->>'test_fixture'='leonida-e2e';""", email=email)
        password = secrets.token_urlsafe(36)
        service_key = os.environ["E2E_SERVICE_KEY"]
        if existing:
            user_id = str(UUID(existing))
            auth("admin/users/" + user_id, "PUT", {"password": password}, service_key)
        else:
            user = auth("admin/users", "POST", {"email": email, "password": password, "email_confirm": True,
                        "app_metadata": {"test_fixture": "leonida-e2e"}}, service_key)
            user_id = str(UUID(user.get("user", user)["id"]))
        return user_id, password

    user_id, password = ensure_user(EMAIL)
    sql("""begin;
           insert into auth.identities(provider_id, user_id, identity_data, provider, created_at, updated_at)
           values (:'provider_id', :'uid'::uuid, jsonb_build_object('sub', :'provider_id', 'email', :'email'),
                   'github', now(), now()) on conflict (provider_id, provider) do nothing;
           insert into album_private.owner_config(singleton, github_id) values (true, :'provider_id')
           on conflict (singleton) do nothing;
           commit;""", uid=user_id, provider_id=FIXTURE_PROVIDER_ID, email=EMAIL)

    def save_session(email, password, destination):
        session = auth("token?grant_type=password", "POST", {"email": email, "password": password}, os.environ["E2E_ANON_KEY"])
        session.setdefault("expires_at", int(time.time()) + session["expires_in"])
        storage_key = "sb-" + urlsplit(api).hostname.split(".")[0] + "-auth-token"
        state = {"cookies": [], "origins": [{"origin": f"{app.scheme}://{app.netloc}", "localStorage": [
            {"name": storage_key, "value": json.dumps(session, separators=(",", ":"))}]}]}
        destination.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as out:
            os.fchmod(out.fileno(), 0o600)
            json.dump(state, out)

    save_session(EMAIL, password, owner)
    if os.getenv("E2E_READER_STATE"):
        reader_email = "leonida-e2e-reader@example.test"
        _, password = ensure_user(reader_email)
        save_session(reader_email, password, Path(os.environ["E2E_READER_STATE"]))
    print("Local test-owner session prepared.")


if __name__ == "__main__":
    main()
