"""Browser tests against the deployed app code and an isolated, writable Supabase album.

E2E_BASE_URL selects the test website. E2E_OWNER_STATE is a Playwright storage-state
JSON file containing a valid test-owner session for that website. No production
credentials, service-role keys, fixture routes or hidden owner switches are used.
E2E_CHROMIUM_EXECUTABLE may point to a separately installed Chromium binary.
"""
from __future__ import annotations

import hashlib
import os
import re
import struct
import time
import unittest
import uuid
import zlib
from pathlib import Path

from playwright.sync_api import Browser, Page, expect, sync_playwright


def png(red: int, green: int, blue: int) -> bytes:
    """An original, deterministic RGB PNG, generated without external assets."""
    width, height = 96, 54

    def chunk(kind: bytes, data: bytes) -> bytes:
        return (struct.pack(">I", len(data)) + kind + data
                + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff))

    pixels = b"".join(b"\0" + bytes((red, green, blue)) * width for _ in range(height))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b""))


FIRST = "marsh-light.png"
SECOND = "ocean-drive.png"
FILES = {FIRST: png(64, 76, 128), SECOND: png(201, 132, 115)}
CAPTION = "Luz suave na água de Leonida."


class AlbumBrowserTests(unittest.TestCase):
    browser: Browser
    page: Page

    @classmethod
    def setUpClass(cls):
        for variable in ("E2E_BASE_URL", "E2E_OWNER_STATE"):
            if not os.getenv(variable):
                raise RuntimeError(f"Set {variable} for an isolated writable test album")
        cls.base_url = os.environ["E2E_BASE_URL"].split("#", 1)[0]
        cls.owner_state = os.environ["E2E_OWNER_STATE"]
        if not Path(cls.owner_state).is_file():
            raise RuntimeError("E2E_OWNER_STATE does not point to a test session")
        cls.playwright = sync_playwright().start()
        cls.addClassCleanup(cls.playwright.stop)
        cls.browser = cls.playwright.chromium.launch(executable_path=os.getenv("E2E_CHROMIUM_EXECUTABLE"))
        cls.addClassCleanup(cls.browser.close)
        expect.set_options(timeout=15000)

    def setUp(self):
        self.context = self.browser.new_context(storage_state=self.owner_state, reduced_motion="reduce")
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.set_default_timeout(15000)
        self.prefix = "E2E-" + uuid.uuid4().hex[:10]
        self.owned_names: set[str] = set()
        self.addCleanup(self.cleanup_folders)
        self.home()
        expect(self.page.get_by_role("button", name="Organizar", exact=True)).to_be_visible()

    def home(self, page: Page | None = None):
        page = page or self.page
        page.goto(self.base_url + "#/")
        expect(page.get_by_test_id("home-folders")).to_be_visible()

    def folder_card(self, name: str, page: Page | None = None):
        page = page or self.page
        return page.get_by_test_id("home-folders").get_by_role(
            "button", name=re.compile(r"^" + re.escape(name) + r", \d+ fotos?$"))

    def confirm_count(self, name: str, count: int, page: Page | None = None):
        card = self.folder_card(name, page)
        expect(card).to_have_attribute("aria-label", f"{name}, {count} {'foto' if count == 1 else 'fotos'}")

    def open_folder(self, name: str, page: Page | None = None):
        page = page or self.page
        self.home(page)
        self.folder_card(name, page).click()
        expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()
        expect(page.get_by_test_id("gallery-grid")).to_be_attached()

    def menu(self, trigger: str, action: str):
        self.page.get_by_role("button", name=trigger, exact=True).click()
        self.page.get_by_role("menuitem", name=action, exact=True).click()

    def dialog(self, title: str):
        return self.page.get_by_role("dialog", name=title, exact=True)

    def submit(self, title: str, button: str):
        dialog = self.dialog(title)
        dialog.get_by_role("button", name=button, exact=True).click()
        expect(dialog).to_have_count(0)

    def create(self, suffix: str) -> str:
        name = self.prefix + "-" + suffix
        self.owned_names.add(name)
        self.home()
        self.menu("Organizar", "Criar pasta")
        self.dialog("Criar pasta").get_by_label("Nome da pasta").fill(name)
        self.submit("Criar pasta", "Criar pasta")
        self.confirm_count(name, 0)
        self.page.reload()
        self.confirm_count(name, 0)
        return name

    def upload(self, names: list[str]):
        self.menu("Organizar pasta", "Adicionar fotos")
        dialog = self.dialog("Adicionar fotos")
        dialog.locator('input[type="file"]').set_input_files([
            {"name": name, "mimeType": "image/png", "buffer": FILES[name]} for name in names])
        self.submit("Adicionar fotos", "Adicionar fotos")
        for name in names:
            expect(self.page.get_by_role("button", name=f"Abrir {name}", exact=True)).to_be_visible()
        self.page.reload()
        for name in names:
            expect(self.page.get_by_role("button", name=f"Abrir {name}", exact=True)).to_be_visible()

    def open_photo(self, name: str, page: Page | None = None):
        page = page or self.page
        page.get_by_role("button", name=f"Abrir {name}", exact=True).click()
        expect(page.get_by_test_id("viewer")).to_be_visible()
        image = page.get_by_test_id("viewer-image")
        expect(image).to_be_visible()
        expect(image).to_have_js_property("complete", True)
        self.assertGreater(image.evaluate("img => img.naturalWidth"), 0)

    def caption(self, name: str):
        self.open_photo(name)
        self.menu("Organizar foto", "Editar legenda")
        dialog = self.dialog("Editar legenda")
        dialog.get_by_role("textbox").fill(CAPTION)
        self.submit("Editar legenda", "Salvar")
        expect(self.page.get_by_test_id("viewer-image")).to_have_attribute("alt", CAPTION)
        self.page.reload()
        expect(self.page.get_by_test_id("viewer-image")).to_have_attribute("alt", CAPTION)
        self.page.get_by_role("button", name="Fechar visualizador").click()
        expect(self.page.get_by_test_id("viewer")).to_have_count(0)

    def select_photos(self, names: list[str]):
        self.menu("Organizar pasta", "Selecionar")
        for name in names:
            self.page.get_by_role("button", name=f"Selecionar {name}", exact=True).click()

    def remove_folder(self, name: str, to: str | None = None):
        self.open_folder(name)
        self.menu("Organizar pasta", "Excluir pasta")
        dialog = self.dialog("Excluir pasta")
        if to:
            submit = dialog.get_by_role("button", name="Mover fotos e excluir pasta")
            expect(submit).to_be_disabled()
            dialog.get_by_label("Pasta de destino").select_option(label=to)
            self.submit("Excluir pasta", "Mover fotos e excluir pasta")
        else:
            self.submit("Excluir pasta", "Excluir pasta")
        expect(self.page.get_by_test_id("home-folders")).to_be_visible()
        expect(self.folder_card(name)).to_have_count(0)
        self.page.reload()
        expect(self.page.get_by_test_id("home-folders")).to_be_visible()
        expect(self.folder_card(name)).to_have_count(0)
        self.owned_names.discard(name)

    def download_matches(self, page: Page, name: str):
        with page.expect_download() as event:
            page.get_by_role("button", name="Baixar original").click()
        downloaded = event.value
        self.assertEqual(downloaded.suggested_filename, name)
        location = downloaded.path()
        self.assertIsNotNone(location)
        self.assertEqual(hashlib.sha256(location.read_bytes()).digest(), hashlib.sha256(FILES[name]).digest())

    def cleanup_folders(self):
        # Work exclusively on our run's exact names, including a possibly interrupted rename.
        for name in sorted(self.owned_names.copy()):
            self.home()
            if not self.folder_card(name).count():
                continue
            self.open_folder(name)
            names = self.page.get_by_test_id("photo-card").evaluate_all(
                """items => items.map(item => item.getAttribute('aria-label').slice('Abrir '.length))""")
            if names:
                self.select_photos(names)
                self.page.get_by_role("toolbar").get_by_role("button", name="Excluir", exact=True).click()
                title = "Excluir foto" if len(names) == 1 else "Excluir fotos"
                self.submit(title, title)
                expect(self.page.get_by_test_id("photo-card")).to_have_count(0)
            self.remove_folder(name)

    def test_create_rename_delete_empty_folder(self):
        folder = self.create("empty")
        renamed = self.prefix + "-renamed"
        self.owned_names.add(renamed)
        self.open_folder(folder)
        before = self.page.url
        self.menu("Organizar pasta", "Renomear pasta")
        self.dialog("Renomear pasta").get_by_label("Nome da pasta").fill(renamed)
        self.submit("Renomear pasta", "Salvar")
        self.page.reload()
        expect(self.page.get_by_role("heading", name=renamed, exact=True)).to_be_visible()
        self.assertEqual(self.page.url, before)
        self.home()
        expect(self.folder_card(folder)).to_have_count(0)
        self.owned_names.discard(folder)
        self.remove_folder(renamed)

    def test_upload_caption_feature_and_original(self):
        folder = self.create("album")
        self.open_folder(folder)
        self.upload([FIRST, SECOND])
        self.caption(FIRST)
        self.menu("Organizar pasta", "Escolher destaque")
        dialog = self.dialog("Escolher destaque")
        dialog.get_by_role("radio", name=FIRST, exact=True).check()
        self.submit("Escolher destaque", "Salvar")
        self.page.reload()
        self.menu("Organizar pasta", "Escolher destaque")
        expect(self.dialog("Escolher destaque").get_by_role("radio", name=FIRST, exact=True)).to_be_checked()
        self.dialog("Escolher destaque").get_by_role("button", name="Cancelar").click()
        first = self.page.get_by_role("button", name=f"Abrir {FIRST}", exact=True)
        featured_id = first.get_attribute("data-photo-id")
        self.assertTrue(featured_id)
        self.home()
        self.confirm_count(folder, 2)
        expect(self.folder_card(folder).locator("img")).to_have_attribute("src", re.compile(re.escape(featured_id)))
        self.open_folder(folder)
        self.open_photo(FIRST)
        self.download_matches(self.page, FIRST)

    def test_move_then_delete_photo(self):
        source = self.create("source")
        target = self.create("destination")
        self.open_folder(source)
        self.upload([FIRST, SECOND])
        self.caption(FIRST)
        self.menu("Organizar pasta", "Escolher destaque")
        self.dialog("Escolher destaque").get_by_role("radio", name=FIRST, exact=True).check()
        self.submit("Escolher destaque", "Salvar")
        remaining_id = self.page.get_by_role("button", name=f"Abrir {SECOND}", exact=True).get_attribute("data-photo-id")
        self.select_photos([FIRST])
        self.page.get_by_role("toolbar").get_by_role("button", name="Mover", exact=True).click()
        self.dialog("Mover foto").get_by_label("Pasta de destino").select_option(label=target)
        self.submit("Mover foto", "Mover foto")
        self.page.reload()
        expect(self.page.get_by_test_id("gallery-grid")).to_be_attached()
        expect(self.page.get_by_test_id("photo-card")).to_have_count(1)
        self.menu("Organizar pasta", "Escolher destaque")
        default = self.dialog("Escolher destaque").get_by_role("radio", name=re.compile("Automático"))
        expect(default).to_be_checked()
        self.dialog("Escolher destaque").get_by_role("button", name="Cancelar").click()
        self.home()
        self.confirm_count(source, 1)
        expect(self.folder_card(source).locator("img")).to_have_attribute("src", re.compile(re.escape(remaining_id)))
        self.confirm_count(target, 1)
        self.open_folder(target)
        thumbnail = self.page.get_by_test_id("photo-card").locator("img").get_attribute("src")
        self.open_photo(FIRST)
        image = self.page.get_by_test_id("viewer-image")
        expect(image).to_have_attribute("alt", CAPTION)
        preview = image.get_attribute("src")
        with self.page.expect_request(lambda req: req.method == "GET" and req.url.split("?")[0].endswith("/original")) as original:
            self.download_matches(self.page, FIRST)
        self.menu("Organizar foto", "Excluir foto")
        self.submit("Excluir foto", "Excluir foto")
        self.page.reload()
        expect(self.page.get_by_test_id("gallery-grid")).to_be_attached()
        expect(self.page.get_by_test_id("photo-card")).to_have_count(0)
        self.home()
        self.confirm_count(target, 0)
        # The database removes entries before its retryable Storage cleanup. Check all three actual files.
        for asset_url in (thumbnail, preview, original.value.url):
            deadline = time.monotonic() + 15
            while True:
                response = self.context.request.get(asset_url, params={"e2e": uuid.uuid4().hex})
                if response.status in (400, 404) and re.search(r"not.?found|no.?such.?key", response.text(), re.I):
                    break
                if time.monotonic() >= deadline:
                    self.fail(f"Deleted Storage object still responds with HTTP {response.status}")
                self.page.wait_for_timeout(150)

    def test_delete_populated_folder_and_keep_photos(self):
        source = self.create("collection")
        target = self.create("archive")
        self.open_folder(source)
        self.upload([FIRST, SECOND])
        self.caption(SECOND)
        self.remove_folder(source, to=target)
        self.confirm_count(target, 2)
        self.open_folder(target)
        self.open_photo(SECOND)
        expect(self.page.get_by_test_id("viewer-image")).to_have_attribute("alt", CAPTION)
        self.download_matches(self.page, SECOND)

    def test_retry_after_lost_publish_response_keeps_single_copy(self):
        folder = self.create("retry")
        self.open_folder(folder)
        self.menu("Organizar pasta", "Adicionar fotos")
        dialog = self.dialog("Adicionar fotos")
        dialog.locator('input[type="file"]').set_input_files([
            {"name": name, "mimeType": "image/png", "buffer": FILES[name]} for name in (FIRST, SECOND)])
        # Let the first publish commit in real Postgres, then discard that one response
        # in transit. All other requests, including the retry, go to the actual services.
        def interrupt_response(route):
            response = route.fetch()
            self.assertTrue(response.ok)
            route.fulfill(status=503, content_type="application/json",
                          body='{"message":"Temporary test transport failure"}')

        self.page.route("**/rest/v1/rpc/album_publish_photo", interrupt_response, times=1)
        dialog.get_by_role("button", name="Adicionar fotos", exact=True).click()
        failed_row = dialog.get_by_role("listitem").filter(has_text=FIRST)
        expect(failed_row.get_by_role("button", name="Tentar novamente")).to_be_visible()
        finished_row = dialog.get_by_role("listitem").filter(has_text=SECOND)
        expect(finished_row).to_contain_text("Adicionada")
        failed_row.get_by_role("button", name="Tentar novamente").click()
        expect(dialog).to_have_count(0)
        self.page.reload()
        expect(self.page.get_by_test_id("photo-card")).to_have_count(2)
        self.open_photo(FIRST)
        self.download_matches(self.page, FIRST)

    @unittest.skipUnless(os.getenv("E2E_READER_STATE"), "A separate authenticated reader session was not supplied")
    def test_signed_in_non_owner_has_read_only_access(self):
        folder = self.create("reader")
        self.open_folder(folder)
        self.upload([SECOND])
        context = self.browser.new_context(storage_state=os.environ["E2E_READER_STATE"], reduced_motion="reduce")
        self.addCleanup(context.close)
        page = context.new_page()
        self.home(page)
        self.confirm_count(folder, 1, page)
        page.get_by_role("button", name="Abrir menu").click()
        expect(page.get_by_role("button", name="Sair da conta")).to_be_visible()
        expect(page.get_by_text("Sua conta tem acesso de leitura.")).to_be_visible()
        page.get_by_role("button", name="Fechar menu").click()
        expect(page.get_by_role("button", name="Organizar", exact=True)).to_have_count(0)
        self.open_folder(folder, page)
        expect(page.get_by_role("button", name="Organizar pasta")).to_have_count(0)
        self.open_photo(SECOND, page)
        expect(page.get_by_role("button", name="Organizar foto")).to_have_count(0)
        self.download_matches(page, SECOND)

    def test_anonymous_read_only_across_devices(self):
        folder = self.create("public")
        self.open_folder(folder)
        self.upload([FIRST])
        visitor = self.browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True,
                                           is_mobile=True, reduced_motion="reduce")
        self.addCleanup(visitor.close)
        page = visitor.new_page()
        with page.expect_request(lambda req: req.method == "POST" and "/rpc/album_catalog" in req.url) as catalog:
            self.home(page)
        self.confirm_count(folder, 1, page)
        # Exercise server authorization with the very same anonymous headers used by the app.
        headers = catalog.value.all_headers()
        public_headers = {name: headers[name] for name in ("authorization", "apikey") if name in headers}
        folder_id = self.folder_card(folder, page).get_attribute("data-folder-id")
        denied_name = self.prefix + "-denied"
        self.owned_names.add(denied_name)
        write = visitor.request.post(catalog.value.url.replace("/rpc/album_catalog", "/rpc/album_rename_folder"),
                                     headers=public_headers, data={"p_id": folder_id, "p_name": denied_name})
        self.assertIn(write.status, (401, 403), "The catalog must reject anonymous writes")
        self.owned_names.discard(denied_name)
        page.reload()
        self.confirm_count(folder, 1, page)
        expect(page.get_by_role("button", name="Organizar", exact=True)).to_have_count(0)
        page.get_by_role("button", name="Abrir menu").click()
        expect(page.get_by_role("button", name="Entrar com GitHub")).to_be_visible()
        page.get_by_role("button", name="Fechar menu").click()
        self.open_folder(folder, page)
        expect(page.get_by_role("button", name="Organizar pasta")).to_have_count(0)
        self.open_photo(FIRST, page)
        expect(page.get_by_role("button", name="Organizar foto")).to_have_count(0)
        self.download_matches(page, FIRST)
        page.reload()
        expect(page.get_by_test_id("viewer-image")).to_be_visible()
        expect(page.get_by_role("button", name="Organizar foto")).to_have_count(0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
