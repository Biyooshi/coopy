#!/usr/bin/env python3
"""Coopy sebagai aplikasi desktop: jendela sendiri yang memuat versi GitHub Pages,
AI dan data tetap dari server di laptop. Butuh python3-gi dan WebKit2GTK (bawaan Linux Mint)."""
import json
import os
import subprocess
import sys
import threading
import urllib.error
import urllib.request

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("WebKit2", "4.1")
gi.require_version("JavaScriptCore", "4.1")
from gi.repository import Gdk, Gio, GLib, Gtk, JavaScriptCore, WebKit2  # noqa: E402

APP_DIR = os.path.dirname(os.path.realpath(__file__))
PAGES = os.environ.get("COOPY_PAGES_URL", "https://biyooshi.github.io/coopy/")
LOCAL = "http://127.0.0.1:%s/" % os.environ.get("PORT", "4173")
PROFILE = os.path.join(GLib.get_user_data_dir(), "coopy-app")


class Coopy(Gtk.Application):
    def __init__(self):
        super().__init__(application_id="io.github.biyooshi.coopy", flags=Gio.ApplicationFlags.FLAGS_NONE)
        self.window = None
        self.fell_back = False

    def do_activate(self):
        if self.window:  # klik ikon kedua kali: tampilkan jendela yang sudah ada
            self.window.present()
            return
        server = subprocess.run([os.path.join(APP_DIR, "start.sh"), "serve"], capture_output=True, text=True)

        os.makedirs(PROFILE, mode=0o700, exist_ok=True)
        data = WebKit2.WebsiteDataManager(base_data_directory=PROFILE, base_cache_directory=os.path.join(PROFILE, "cache"))
        context = WebKit2.WebContext.new_with_website_data_manager(data)
        context.connect("download-started", self.on_download)
        # Halaman https tidak boleh menghubungi http://127.0.0.1 di WebKit, jadi aplikasi yang meneruskan.
        bridge = WebKit2.UserContentManager()
        bridge.connect("script-message-with-reply-received::coopy", self.on_api)
        bridge.register_script_message_handler_with_reply("coopy", None)
        self.view = WebKit2.WebView(web_context=context, user_content_manager=bridge)
        self.view.get_settings().set_javascript_can_access_clipboard(True)
        self.view.connect("decide-policy", self.on_policy)
        self.view.connect("load-failed", self.on_load_failed)
        self.view.connect("notify::title", lambda v, _: self.window.set_title(v.get_title() or "Coopy"))

        self.window = Gtk.ApplicationWindow(application=self, title="Coopy")
        self.window.set_default_size(1280, 860)
        self.window.set_icon_from_file(os.path.join(APP_DIR, "public", "coopy-logo.png"))
        self.window.connect("key-press-event", self.on_key)
        self.window.connect("delete-event", self.on_close)
        self.window.add(self.view)
        self.window.maximize()
        self.window.show_all()

        if server.returncode:
            self.view.load_plain_text("Server Coopy gagal jalan.\n\n" + server.stdout + server.stderr)
        else:
            self.view.load_uri(PAGES)

    def on_api(self, _manager, value, reply):
        if not (self.view.get_uri() or "").startswith((PAGES, LOCAL)):
            reply.return_error_message("Halaman tidak dikenal")
            return True
        context = value.get_context()
        message = value.to_string()

        def work():
            try:
                req = json.loads(message)
                path, method = str(req["path"]), str(req.get("method") or "GET").upper()
                if not path.startswith("/api/"):
                    raise ValueError("Path ditolak")
                body = req.get("body")
                request = urllib.request.Request(LOCAL.rstrip("/") + path, method=method,
                                                 data=body.encode() if body is not None else None,
                                                 headers={"Content-Type": "application/json"})
                opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
                try:
                    with opener.open(request, timeout=900) as res:
                        out = {"status": res.status, "body": res.read().decode("utf-8", "replace")}
                except urllib.error.HTTPError as e:
                    out = {"status": e.code, "body": e.read().decode("utf-8", "replace")}
            except Exception as e:  # server mati atau permintaan rusak: laporkan ke halaman
                out = {"status": 502, "body": json.dumps({"ok": False, "error": "Server Coopy tidak menjawab: %s" % e})}
            text = json.dumps(out)
            GLib.idle_add(lambda: reply.return_value(JavaScriptCore.Value.new_string(context, text)) and False)

        threading.Thread(target=work, daemon=True).start()
        return True

    def on_load_failed(self, _view, _event, uri, error):
        # Tanpa internet: pakai salinan halaman yang disajikan server laptop.
        if uri.startswith(PAGES) and not self.fell_back and not error.matches(WebKit2.NetworkError.quark(), WebKit2.NetworkError.CANCELLED):
            self.fell_back = True
            self.view.load_uri(LOCAL)
            return True
        return False

    def on_policy(self, _view, decision, kind):
        if kind == WebKit2.PolicyDecisionType.RESPONSE:
            return False
        action = decision.get_navigation_action()
        uri = action.get_request().get_uri()
        if uri.startswith((PAGES, LOCAL, "blob:", "data:", "about:")):
            return False
        # Tautan luar dibuka di browser biasa, bukan di dalam aplikasi.
        if uri.startswith(("http://", "https://")) and action.is_user_gesture():
            Gtk.show_uri_on_window(self.window, uri, Gdk.CURRENT_TIME)
        decision.ignore()
        return True

    def on_download(self, _context, download):
        def choose(d, suggested):
            folder = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD) or os.path.expanduser("~/Downloads")
            stem, ext = os.path.splitext(os.path.basename(suggested) or "coopy-export")
            path, n = os.path.join(folder, stem + ext), 1
            while os.path.exists(path):
                path, n = os.path.join(folder, f"{stem}-{n}{ext}"), n + 1
            d.set_destination(GLib.filename_to_uri(path))
            d.connect("finished", lambda *_: subprocess.Popen(["notify-send", "Coopy", "Tersimpan di " + path]))
            return True

        download.connect("decide-destination", choose)

    def on_key(self, _window, event):
        ctrl = event.state & Gdk.ModifierType.CONTROL_MASK
        key = Gdk.keyval_name(event.keyval)
        if key == "F5" or (ctrl and key in ("r", "R")):
            self.view.reload()
        elif ctrl and key in ("plus", "equal", "KP_Add"):
            self.view.set_zoom_level(min(2.0, self.view.get_zoom_level() + 0.1))
        elif ctrl and key in ("minus", "KP_Subtract"):
            self.view.set_zoom_level(max(0.5, self.view.get_zoom_level() - 0.1))
        elif ctrl and key == "0":
            self.view.set_zoom_level(1.0)
        elif ctrl and key in ("q", "w"):
            self.window.close()
        else:
            return False
        return True

    def on_close(self, *_):
        # try_close menjalankan beforeunload, jadi draft yang belum tersimpan tidak hilang diam diam.
        self.view.connect("close", lambda *_: self.window.destroy())
        self.view.try_close()
        return True


if __name__ == "__main__":
    GLib.set_prgname("coopy")
    Gdk.set_program_class("Coopy")
    sys.exit(Coopy().run(sys.argv))
