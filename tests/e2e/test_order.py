"""Run offline with python -m unittest discover -s tests/e2e -p test_order.py -v.

Builds the production React app and serves it on loopback. The Supabase SDK uses
a fresh in-memory API per test. E2E_CHROMIUM_EXECUTABLE overrides Playwright's
bundled Chromium. Set E2E_ORDER_SCREENSHOTS to keep its browser captures.
"""
from __future__ import annotations

import functools
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import threading
import time
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from playwright.sync_api import Page, Route, expect, sync_playwright

from test_album import png


ROOT = Path(__file__).resolve().parents[2]
FOLDER = "00000000-0000-4000-b000-000000000004"
NAMES = ["Canal ao amanhecer.jpg", "Vista da ponte.jpg", "Última luz.jpg",
         "Cais de Leonida.jpg", "Camadas de névoa.jpg", "Estrada costeira.jpg",
         "Bosque ao entardecer.jpg", "Avenida do porto.jpg", "Trilha da serra.jpg",
         "Lago tranquilo.jpg", "Baía de Leonida.jpg", "Luz na estrada.jpg"]
COLORS = [("#9a6a92", "#403952"), ("#89b1b6", "#385263"), ("#bb8294", "#483d64"),
          ("#c9b08e", "#52696b"), ("#9d9cbf", "#4d5166"), ("#d1a59a", "#775f70")]


def photo_id(n):
    return f"10000000-0000-4000-b000-{n:012d}"


def upload_file(name, red=134):
    return {"name": name, "mimeType": "image/png", "buffer": png(red, 146, 158)}


class Catalog:
    """Wire-level responses only; the gallery, dialogs, sorting and DnD are the real app."""
    def __init__(self):
        self.folders = [{"id": f"00000000-0000-4000-b000-{i+1:012d}",
                         "name": name, "slot": i, "featured_id": None}
                        for i, name in enumerate(("Jason and Lucia", "Jason", "Lucia", "World"))]
        self.photos = [self.photo(photo_id(i+1), name, 12-i) for i, name in enumerate(NAMES)]
        self.proposals = []
        self.features = []
        self.reserved = {}
        self.uploaded = set()
        self.unexpected = []

    @staticmethod
    def photo(id_, name, day):
        return dict(id=id_, folder_id=FOLDER, name=name, caption="", captured_at=None,
                    added_at=f"2026-12-{day:02d}T10:00:00Z", manual_position=None)

    @staticmethod
    def art(id_):
        number = int(id_[-2:]) if id_[-2:].isdigit() else 1
        sky, water = COLORS[(number-1) % len(COLORS)]
        return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270">
        <defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="{sky}"/><stop offset="1" stop-color="#ded2c4"/></linearGradient></defs>
        <path fill="url(#s)" d="M0 0h480v270H0z"/><circle cx="{105+(number*47)%260}" cy="72" r="27" fill="#ffe4b7"/>
        <path fill="{water}" d="m0 148 70-42 46 22 61-19 64 32 69-43 74 25 96-45v192H0z"/>
        <path fill="#292a40" opacity=".42" d="m0 206 95-29 47-30 105 53 119-62 114 24v108H0z"/>
        <path fill="none" stroke="#eee3ce" opacity=".45" d="m0 221 142-5m45 9 81-2m53 12 159-8"/></svg>'''

    def route(self, route: Route):
        req = route.request
        path = urlsplit(req.url).path.split("/__order_api", 1)[1]
        if path.startswith("/storage/v1/object/public/") and req.method == "GET":
            id_ = path.split("/")[-2]
            route.fulfill(content_type="image/svg+xml", body=self.art(id_))
            return
        if path.startswith("/storage/v1/object/album-media/") and req.method == "POST":
            self.uploaded.add(tuple(path.split("/")[-2:]))
            route.fulfill(json={"Key": path.rsplit("/object/", 1)[1]})
            return
        if not path.startswith("/rest/v1/rpc/"):
            self.unexpected.append((req.method, path))
            route.fulfill(status=404, json={"message": "Unknown test endpoint"})
            return
        name = path.rsplit("/", 1)[1]
        args = req.post_data_json or {}
        value = None
        if name == "album_catalog":
            value = {"folders": self.folders, "photos": self.photos}
        elif name == "album_is_owner":
            value = req.headers.get("authorization") == "Bearer offline-test-owner"
        elif name == "album_pending_cleanup":
            value = []
        elif name == "album_set_order":
            expected = [p["id"] for p in sorted(
                (p for p in self.photos if p["manual_position"] is not None),
                key=lambda p: p["manual_position"])]
            proposed = args["p_photo_ids"]
            if (args["p_folder_id"] != FOLDER or args["p_expected_ids"] != expected or
                    (proposed is not None and sorted(proposed) != sorted(p["id"] for p in self.photos))):
                route.fulfill(status=409, json={"message": "Photo order changed"})
                return
            self.proposals.append(proposed)
            for p in self.photos:
                p["manual_position"] = None if proposed is None else proposed.index(p["id"]) + 1
        elif name == "album_set_feature":
            self.features.append((args["p_folder_id"], args["p_photo_id"]))
            next(f for f in self.folders if f["id"] == args["p_folder_id"])["featured_id"] = args["p_photo_id"]
        elif name == "album_reserve_photo":
            self.reserved[args["p_photo_id"]] = args
            value = "pending"
        elif name == "album_publish_photo":
            id_ = args["p_photo_id"]
            if not all((id_, part) in self.uploaded for part in ("original", "thumbnail.webp", "preview.webp")):
                route.fulfill(status=409, json={"message": "Missing rendition"})
                return
            reservation = self.reserved[id_]
            self.photos.append(self.photo(id_, reservation["p_name"], 20))
        else:
            self.unexpected.append((req.method, path))
            route.fulfill(status=404, json={"message": "Unknown test RPC"})
            return
        route.fulfill(content_type="application/json", body=json.dumps(value))


class QuietServer(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class PhotoOrderTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        work = tempfile.TemporaryDirectory(prefix="leonida-order-")
        cls.addClassCleanup(work.cleanup)
        site = Path(work.name) / "site"
        http = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietServer, directory=str(site)))
        cls.addClassCleanup(http.server_close)
        cls.base = f"http://127.0.0.1:{http.server_port}"
        env = {**os.environ, "VITE_SUPABASE_URL": cls.base + "/__order_api",
               "VITE_SUPABASE_PUBLISHABLE_KEY": "offline-test-public"}
        subprocess.run([str(ROOT / "node_modules/.bin/vite"), "build", "--outDir", str(site)],
                       cwd=ROOT, env=env, check=True, stdout=subprocess.DEVNULL)
        threading.Thread(target=http.serve_forever, daemon=True).start()
        cls.addClassCleanup(http.shutdown)
        cls.play = sync_playwright().start()
        cls.addClassCleanup(cls.play.stop)
        cls.browser = cls.play.chromium.launch(executable_path=os.getenv("E2E_CHROMIUM_EXECUTABLE"))
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.catalog = Catalog()
        self.screenshots = os.getenv("E2E_ORDER_SCREENSHOTS")
        self.addCleanup(lambda: self.assertEqual(self.catalog.unexpected, []))

    def page(self, mobile=False, owner=True):
        opts = dict(viewport={"width": 390 if mobile else 1440, "height": 844 if mobile else 900},
                    is_mobile=mobile, has_touch=mobile, reduced_motion="reduce")
        if owner:
            # This session is understood only by the loopback fixture, and carries no real credential.
            session = {"access_token": "offline-test-owner", "refresh_token": "offline-test-refresh",
                       "expires_at": int(time.time())+7200, "token_type": "bearer",
                       "user": {"id": photo_id(99), "aud": "authenticated"}}
            opts["storage_state"] = {"cookies": [], "origins": [{"origin": self.base, "localStorage": [
                {"name": "sb-127-auth-token", "value": json.dumps(session)}]}]}
        context = self.browser.new_context(**opts)
        self.addCleanup(context.close)

        def local_route(route):
            url = route.request.url
            if url.startswith(self.base + "/__order_api/"):
                self.catalog.route(route)
            elif url.startswith(self.base + "/"):
                route.continue_()
            else:
                self.catalog.unexpected.append((route.request.method, url))
                route.abort()

        context.route("**/*", local_route)
        page = context.new_page()
        page.set_default_timeout(6500)
        page.goto(self.base + "/#/folder/" + FOLDER)
        expect(page.get_by_test_id("photo-card")).to_have_count(len(self.catalog.photos))
        return page

    def capture(self, page, name):
        if self.screenshots:
            path = Path(self.screenshots)
            path.mkdir(parents=True, exist_ok=True)
            page.evaluate("document.fonts.ready")
            page.screenshot(path=str(path / f"{page.viewport_size['width']}-{name}.png"), animations="disabled")

    @staticmethod
    def menu(page, trigger, name):
        page.get_by_role("button", name=trigger, exact=True).click()
        page.get_by_role("menuitem", name=name, exact=True).click()

    @staticmethod
    def ids(page, kind):
        return page.get_by_test_id(kind).evaluate_all("els => els.map(el => el.dataset.photoId)")

    def expect_ids(self, page, kind, ordered):
        page.wait_for_function("""([kind, ids]) =>
            JSON.stringify(Array.from(document.querySelectorAll('[data-testid="'+kind+'"]'),
            el => el.dataset.photoId)) === JSON.stringify(ids)""", arg=[kind, ordered], timeout=6500)

    def open_editor(self, page):
        self.menu(page, "Organizar pasta", "Reordenar fotos")
        expect(page.get_by_test_id("photo-order")).to_be_visible()

    def drag(self, page, mobile, source_id, target_id, capture=False):
        source = page.locator(f'[data-testid="order-item"][data-photo-id="{source_id}"]')
        target = page.locator(f'[data-testid="order-item"][data-photo-id="{target_id}"]')
        grip = source.get_by_test_id("order-grip")
        grip.scroll_into_view_if_needed()
        box = grip.bounding_box()
        end = target.bounding_box()
        self.assertIsNotNone(box)
        self.assertIsNotNone(end)
        x, y = box["x"] + box["width"]/2, box["y"] + box["height"]/2
        tx, ty = end["x"] + end["width"]/2, end["y"] + end["height"]/2
        self.assertLess(ty, page.viewport_size["height"])
        cdp = page.context.new_cdp_session(page) if mobile else None
        try:
            if cdp:
                cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
            else:
                page.mouse.move(x, y)
                page.mouse.down()
            for i in range(1, 11):
                xx, yy = x + (tx-x)*i/10, y + (ty-y)*i/10
                if cdp:
                    cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": xx, "y": yy}]})
                else:
                    page.mouse.move(xx, yy)
            expect(source).to_have_attribute("data-dragging", "true")
            expect(target).to_have_attribute("data-drop-target", "true")
            if capture:
                self.capture(page, "drag-target")
        finally:
            if cdp:
                cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                cdp.detach()
            else:
                page.mouse.up()

    def vertical_pair(self, page):
        rows = page.get_by_test_id("order-item").evaluate_all("""els => els.map(el => {
            const r = el.getBoundingClientRect(); return {id:el.dataset.photoId, y:r.top, h:r.height};
        })""")
        first = rows[0]
        next_row = next(item for item in rows if item["y"] > first["y"] + first["h"] * .55)
        return first["id"], next_row["id"]

    def reorder_case(self, mobile):
        page = self.page(mobile)
        initial = self.ids(page, "photo-card")
        self.open_editor(page)
        a, b = self.vertical_pair(page)
        i, j = initial.index(a), initial.index(b)
        down = initial.copy()
        down.insert(j, down.pop(i))
        self.drag(page, mobile, a, b, capture=True)
        self.expect_ids(page, "order-item", down)
        page.get_by_test_id("order-cancel").click()
        self.expect_ids(page, "photo-card", initial)
        self.assertEqual(self.catalog.proposals, [])

        self.open_editor(page)
        up = initial.copy()
        up.insert(i, up.pop(j))
        self.drag(page, mobile, b, a)
        self.expect_ids(page, "order-item", up)
        page.get_by_test_id("order-save").click()
        self.expect_ids(page, "photo-card", up)
        self.assertEqual(self.catalog.proposals, [up])
        page.reload()
        self.expect_ids(page, "photo-card", up)
        sort = page.get_by_role("combobox", name="Ordenar fotos")
        expect(sort.locator("option:checked")).to_have_text("Ordem manual")
        sort.select_option(label="Nome")
        self.assertNotEqual(self.ids(page, "photo-card"), up)
        sort.select_option(label="Ordem manual")
        self.expect_ids(page, "photo-card", up)
        self.capture(page, "manual-order")
        page.get_by_test_id("photo-card").first.click()
        expect(page.get_by_test_id("viewer-image")).to_have_attribute("src", re.compile(up[0]))
        page.get_by_role("button", name="Próxima foto").click()
        expect(page.get_by_test_id("viewer-image")).to_have_attribute("src", re.compile(up[1]))
        page.reload()
        expect(page.get_by_test_id("viewer-image")).to_have_attribute("src", re.compile(up[1]))
        page.get_by_role("button", name="Foto anterior").click()
        expect(page.get_by_test_id("viewer-image")).to_have_attribute("src", re.compile(up[0]))
        page.get_by_role("button", name="Fechar visualizador").click()
        dialog = self.open_upload(page)
        dialog.locator('input[type="file"]').set_input_files(upload_file("nova-foto.png"))
        dialog.get_by_role("button", name="Adicionar fotos").click()
        expect(dialog).to_have_count(0)
        self.assertEqual(self.catalog.photos[-1]["name"], "nova-foto.png")
        appended = [*up, self.catalog.photos[-1]["id"]]
        self.expect_ids(page, "photo-card", appended)
        visitor = self.page(mobile=not mobile, owner=False)
        self.expect_ids(visitor, "photo-card", appended)
        expect(visitor.get_by_role("button", name="Organizar pasta")).to_have_count(0)
        visitor.get_by_test_id("photo-card").first.click()
        expect(visitor.get_by_test_id("viewer")).to_be_visible()
        expect(visitor.get_by_role("button", name="Organizar foto")).to_have_count(0)

    def test_desktop_drag_save_reload_and_append(self):
        self.reorder_case(False)

    def test_mobile_touch_drag_save_reload_and_append(self):
        self.reorder_case(True)

    def open_upload(self, page):
        self.menu(page, "Organizar pasta", "Adicionar fotos")
        dialog = page.get_by_role("dialog", name="Adicionar fotos")
        expect(dialog.get_by_role("button", name="Adicionar fotos")).to_be_disabled()
        return dialog

    def test_upload_drop_append_and_remove_before_publish(self):
        page = self.page()
        dialog = self.open_upload(page)
        picker = dialog.locator(".management-file-picker")
        # Playwright dispatches external DataTransfer events and rejects unhandled drops.
        picker.drop({"files": [upload_file("road.png"), upload_file("bay.png", 45)]})
        with page.expect_file_chooser() as chooser:
            picker.click()
        chooser.value.set_files(upload_file("sunset.png", 205))
        previews = dialog.locator(".management-upload-list li img")
        expect(previews).to_have_count(3)
        for image in previews.all():
            expect(image).to_be_visible()
            image.evaluate("img => img.decode()")
        self.capture(page, "upload-previews")
        dialog.get_by_role("button", name="Remover bay.png da seleção").click()
        expect(previews).to_have_count(2)
        self.assertFalse(self.catalog.reserved)
        self.assertFalse(self.catalog.uploaded)
        dialog.get_by_role("button", name="Adicionar fotos").click()
        expect(dialog).to_have_count(0)
        self.assertCountEqual([r["p_name"] for r in self.catalog.reserved.values()], ["road.png", "sunset.png"])
        page.reload()
        expect(page.get_by_test_id("photo-card")).to_have_count(len(NAMES) + 2)
        expect(page.get_by_role("button", name="Abrir bay.png")).to_have_count(0)

    def test_upload_mobile_remove_reselect_and_cancel(self):
        page = self.page(mobile=True)
        dialog = self.open_upload(page)
        with page.expect_file_chooser() as chooser:
            dialog.locator(".management-file-picker").tap()
        chooser.value.set_files(upload_file("bay.png"))
        image = dialog.locator(".management-upload-list li img")
        expect(image).to_be_in_viewport()
        image.evaluate("img => img.decode()")
        dialog.get_by_role("button", name="Ampliar prévia de bay.png").tap()
        expanded = page.get_by_role("dialog", name="Prévia da foto")
        expect(expanded.get_by_role("img", name="bay.png")).to_be_in_viewport()
        expanded.get_by_role("button", name="Remover da seleção").tap()
        expect(expanded).to_have_count(0)
        expect(image).to_have_count(0)
        expect(dialog.get_by_role("button", name="Adicionar fotos")).to_be_disabled()
        dialog.locator('input[type="file"]').set_input_files([upload_file("bay.png"), upload_file("sea.png", 45)])
        expect(image).to_have_count(2)
        self.assertTrue(dialog.evaluate("el => el.scrollWidth <= el.clientWidth"))
        self.capture(page, "upload-previews")
        dialog.get_by_role("button", name="Cancelar").tap()
        expect(dialog).to_have_count(0)
        self.open_upload(page)
        expect(image).to_have_count(0)
        self.assertFalse(self.catalog.reserved)
        self.assertFalse(self.catalog.uploaded)

    def test_upload_mixed_drop_excludes_invalid_file(self):
        page = self.page()
        dialog = self.open_upload(page)
        invalid = {"name": "notes.txt", "mimeType": "text/plain", "buffer": b"not an image"}
        corrupt = {"name": "broken.jpg", "mimeType": "image/jpeg", "buffer": b"\xff\xd8\xff"}
        dialog.locator(".management-file-picker").drop({"files": [invalid, upload_file("bay.png"), corrupt]})
        expect(dialog.get_by_role("alert")).to_contain_text("notes.txt")
        expect(dialog.get_by_role("alert")).to_contain_text("broken.jpg")
        expect(dialog.locator(".management-upload-list li img")).to_have_count(1)
        dialog.get_by_role("button", name="Adicionar fotos").click()
        expect(dialog).to_have_count(0)
        self.assertEqual([r["p_name"] for r in self.catalog.reserved.values()], ["bay.png"])

    def test_keyboard_move_and_restore_automatic(self):
        page = self.page()
        initial = self.ids(page, "photo-card")
        self.open_editor(page)
        first = page.get_by_test_id("order-item").first
        expect(first.get_by_test_id("order-previous")).to_be_disabled()
        first.get_by_test_id("order-grip").press("ArrowRight")
        swapped = [initial[1], initial[0], *initial[2:]]
        self.expect_ids(page, "order-item", swapped)
        page.get_by_test_id("order-save").click()
        self.expect_ids(page, "photo-card", swapped)
        self.open_editor(page)
        reset = page.get_by_test_id("order-reset")
        reset.click()
        expect(reset).to_have_accessible_name("Confirmar restauração")
        self.assertEqual(self.catalog.proposals, [swapped])
        reset.click()
        self.expect_ids(page, "photo-card", initial)
        self.assertEqual(self.catalog.proposals, [swapped, None])
        page.reload()
        self.expect_ids(page, "photo-card", initial)
        sort = page.get_by_role("combobox", name="Ordenar fotos")
        expect(sort.locator('option[value="manual"]')).to_have_count(0)

    def test_mosaic_from_folder_and_viewer(self):
        page = self.page()
        self.menu(page, "Organizar pasta", "Escolher destaque")
        dialog = page.get_by_role("dialog", name="Escolher destaque")
        dialog.get_by_role("radio", name=NAMES[1], exact=True).check()
        dialog.get_by_role("button", name="Salvar").click()
        expect(dialog).to_have_count(0)
        self.assertEqual(self.catalog.features, [(FOLDER, photo_id(2))])

        page.get_by_role("button", name="Abrir "+NAMES[3], exact=True).click()
        self.menu(page, "Organizar foto", "Usar no mosaico")
        confirm = page.get_by_role("dialog", name="Usar no mosaico")
        self.capture(page, "mosaic-dialog")
        confirm.get_by_role("button", name="Usar no mosaico", exact=True).click()
        expect(confirm).to_have_count(0)
        expect(page.get_by_test_id("viewer")).to_be_visible()
        self.assertEqual(self.catalog.features[-1], (FOLDER, photo_id(4)))
        page.goto(self.base + "/#/")
        panel = page.locator(f'[data-testid="cover-panel"][data-folder-id="{FOLDER}"] img')
        expect(panel).to_have_attribute("src", re.compile(photo_id(4)))
        expect(page.get_by_test_id("immersive-photo")).to_have_attribute("src", re.compile(photo_id(4)))
        page.reload()
        expect(panel).to_have_attribute("src", re.compile(photo_id(4)))
        self.capture(page, "mosaic-home")
        page.goto(self.base + "/#/folder/" + FOLDER + "/photo/" + photo_id(4))
        self.menu(page, "Organizar foto", "Voltar ao automático")
        reset = page.get_by_role("dialog", name="Voltar ao automático")
        reset.get_by_role("button", name="Voltar ao automático").click()
        expect(reset).to_have_count(0)
        self.assertEqual(self.catalog.features[-1], (FOLDER, None))
        page.goto(self.base + "/#/")
        expect(panel).to_have_attribute("src", re.compile(photo_id(1)))


if __name__ == "__main__":
    unittest.main()
