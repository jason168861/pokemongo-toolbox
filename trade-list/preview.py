#!/usr/bin/env python3
"""本機預覽交易清單 —— 改完直接看,不用 commit / push。

    python preview.py            # 起 http://127.0.0.1:8797 並自動開瀏覽器
    python preview.py -p 9000    # 指定埠號
    python preview.py -n         # 不要自動開瀏覽器
    python preview.py --lan      # 同網段的手機也能連(印出區網網址)

跟 `python -m http.server` 的差別:
  * 一律送 no-store,改了 index.html / data/*.json 重新整理就生效(不會吃到舊快取)
  * 埠被佔用會自動往後找
  * 啟動時先檢查 data/ 與 assets/ 是否齊全,缺什麼直接講
  * 多一個 POST /__save 讓 alias-editor.html 直接寫回 data/aliases.json
    (只接受本機來的請求、只准寫白名單裡的檔、覆蓋前先備份)
  * POST /__upload 讓 bg-editor.html 的「新增卡片」把背卡圖存進 assets/bg/
  * POST /__rebuild 讓 bg-editor.html 的「更新網站頁面」跑 apply_bg.py（不上網）
  * /backgrounds/ 也能直接看（http://127.0.0.1:8797/backgrounds/），預覽重產後的背卡一覽
"""
import argparse, http.server, json, os, re, shutil, socket, socketserver, subprocess, sys, threading, urllib.parse, webbrowser

try:
    sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass
if os.name == "nt":
    os.system("")   # 啟用 ANSI 顏色

HERE = os.path.dirname(os.path.abspath(__file__))
C = lambda s, c: f"\033[{c}m{s}\033[0m"

# alias-editor / bg-editor / price-editor 可以寫回的檔。白名單寫死,避免這支預覽伺服器變成任意寫檔的洞
SAVABLE = {"data/aliases.json", "data/bg_overrides.json", "data/price_search.json",
           "data/bg_zh_review.json"}   # 最後一個：背卡中文名審核稿（bg-zh-review.html，不進版控）
MAX_SAVE = 4 * 1024 * 1024
# bg-editor「新增卡片」上傳背卡圖的位置(只准這一個目錄)
UPLOAD_DIR = "assets/bg"
UPLOAD_EXT = {".png", ".jpg", ".jpeg", ".webp"}
MAX_UPLOAD = 15 * 1024 * 1024


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=HERE, **kw)

    # index.html 會載入幾支放在上一層的檔（../js/zh-search.js 等），瀏覽器解析後
    # 會變成 /js/zh-search.js 這種根路徑，而這個伺服器的根是 trade-list/ → 404。
    # zh-search.js 尤其致命：boot() 一開始就呼叫 zhLower()，載不到整頁就沒資料。
    # 這裡只對固定幾個路徑往上一層找，其餘維持原本的行為。
    # /backgrounds/：背卡一覽（bg-editor 的「網站預覽」）；它的圖寫成 ../trade-list/assets/…，
    # 也就是 /trade-list/…，對到這個目錄本身。
    _PARENT = ("/js/", "/img/", "/css/", "/data/names/", "/backgrounds/")
    _PARENT_FILES = ("/config.js",)

    def translate_path(self, path):
        p = path.split("?", 1)[0].split("#", 1)[0]
        if p.startswith("/trade-list/"):
            return super().translate_path(path[len("/trade-list"):])
        if p.startswith(self._PARENT) or p in self._PARENT_FILES:
            rel = p.lstrip("/").replace("/", os.sep)
            cand = os.path.join(os.path.dirname(HERE), rel)
            if os.path.exists(cand):
                return cand
        return super().translate_path(path)

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _upload(self, qs):
        """POST /__upload?name=xxx.png —— bg-editor 的「新增卡片」把背卡圖存進 assets/bg/。
        只收圖片(看副檔名也看檔頭)、檔名只留英數與 ._-,同名檔要帶 overwrite=1 才會覆蓋。"""
        if self.client_address[0] not in ("127.0.0.1", "::1"):
            return self._json(403, {"ok": False, "error": "只接受本機的上傳請求"})
        q = urllib.parse.parse_qs(qs)
        stem, ext = os.path.splitext(os.path.basename(q.get("name", [""])[0]))
        ext = ext.lower()
        if ext not in UPLOAD_EXT:
            return self._json(400, {"ok": False, "error": "只收 png / jpg / webp"})
        stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._")
        if not stem:
            return self._json(400, {"ok": False, "error": "檔名要有英數字"})
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= MAX_UPLOAD:
            return self._json(400, {"ok": False, "error": "圖片是空的或超過 15MB"})
        raw = self.rfile.read(n)
        if not (raw.startswith(b"\x89PNG") or raw.startswith(b"\xff\xd8")
                or (raw[:4] == b"RIFF" and raw[8:12] == b"WEBP")):
            return self._json(400, {"ok": False, "error": "內容不是 png / jpg / webp 圖片"})
        rel = f"{UPLOAD_DIR}/{stem}{ext}"
        dst = os.path.join(HERE, rel.replace("/", os.sep))
        if os.path.exists(dst) and q.get("overwrite") != ["1"]:
            return self._json(409, {"ok": False, "exists": True, "path": rel, "error": f"{rel} 已經存在"})
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, "wb") as f:
            f.write(raw)
        print(C(f"  ✔ 已存入 {rel}({n:,} bytes)", "32"))
        return self._json(200, {"ok": True, "path": rel})

    def _rebuild(self):
        """POST /__rebuild —— bg-editor 的「更新網站頁面」：跑 apply_bg.py（套用修正 → 重產 /backgrounds/）。
        不上網，只用上次 build_data.py 存下的原始資料，幾秒就好。"""
        if self.client_address[0] not in ("127.0.0.1", "::1"):
            return self._json(403, {"ok": False, "error": "只接受本機的請求"})
        n = int(self.headers.get("Content-Length") or 0)
        if n: self.rfile.read(n)
        try:
            r = subprocess.run([sys.executable, os.path.join(HERE, "apply_bg.py")], cwd=HERE,
                               capture_output=True, timeout=300,
                               env={**os.environ, "PYTHONIOENCODING": "utf-8"})
        except subprocess.TimeoutExpired:
            return self._json(500, {"ok": False, "log": "超過 5 分鐘沒跑完，已中止"})
        log = (r.stdout + r.stderr).decode("utf-8", "replace")
        print(C(f"  {'✔' if r.returncode == 0 else '✗'} apply_bg.py（結束碼 {r.returncode}）", "32" if r.returncode == 0 else "31"))
        return self._json(200 if r.returncode == 0 else 500, {"ok": r.returncode == 0, "log": log})

    def do_POST(self):
        """POST /__save?f=data/aliases.json  —— body 就是要寫進去的檔案內容。"""
        path, _, qs = self.path.partition("?")
        if path == "/__upload":
            return self._upload(qs)
        if path == "/__rebuild":
            return self._rebuild()
        if path != "/__save":
            return self._json(404, {"ok": False, "error": "not found"})
        # --lan 會綁 0.0.0.0,同網段的手機也連得到 → 寫檔只允許本機發動
        if self.client_address[0] not in ("127.0.0.1", "::1"):
            return self._json(403, {"ok": False, "error": "只接受本機的儲存請求"})
        rel = dict(p.split("=", 1) for p in qs.split("&") if "=" in p).get("f", "")
        rel = rel.replace("%2F", "/")
        if rel not in SAVABLE:
            return self._json(403, {"ok": False, "error": f"不允許寫入 {rel!r}"})
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= MAX_SAVE:
            return self._json(400, {"ok": False, "error": "內容是空的或太大"})
        raw = self.rfile.read(n)
        try:
            json.loads(raw.decode("utf-8"))          # 壞掉的 JSON 一律不寫,免得寫爛前端讀的檔
        except Exception as e:
            return self._json(400, {"ok": False, "error": f"不是合法 JSON:{e}"})
        dst = os.path.join(HERE, rel.replace("/", os.sep))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if os.path.exists(dst):                       # 覆蓋前留一份上一版
            shutil.copyfile(dst, dst + ".bak")
        with open(dst, "wb") as f:
            f.write(raw)
        print(C(f"  ✔ 已寫入 {rel}({n:,} bytes,舊檔備份為 {rel}.bak)", "32"))
        return self._json(200, {"ok": True, "bytes": n})

    def end_headers(self):
        # 預覽用:完全不快取,存檔後重新整理就是最新的
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        code = str(args[1]) if len(args) > 1 else ""
        if code.startswith("2") or code.startswith("3"):
            return                                   # 只在有問題時吵
        sys.stderr.write(C(f"  {self.requestline}  → {code}\n", "33"))


def check():
    """啟動前掃一遍資料:少檔案的話先講,免得對著空白頁除錯。"""
    ok = True
    for f in ("index.html", "data/pokemon.json", "data/backgrounds.json"):
        if not os.path.exists(os.path.join(HERE, f)):
            print(C(f"  ✗ 缺 {f}", "31")); ok = False
    loc = [os.path.join(HERE, "data", x) for x in ("pokemon.local.json", "backgrounds.local.json")]
    if all(os.path.exists(p) for p in loc):
        bg = json.load(open(loc[1], encoding="utf-8"))
        n_cos = sum(1 for r in bg for m in r["pokemon"] if m.get("costume") or m.get("sprite"))
        missing = {m[k] for r in bg for m in r["pokemon"] for k in ("sprite", "sprite_shiny")
                   if m.get(k) and not os.path.exists(os.path.join(HERE, m[k]))}
        print(f"  本機資料:背卡 {len(bg)} 張 / 背卡×寶可夢 "
              f"{sum(len(r['pokemon']) for r in bg)} 筆 / 其中帶造型 {n_cos} 筆")
        if missing:
            print(C(f"  ⚠ 有 {len(missing)} 張造型圖還沒下載,請跑 python fetch_assets.py", "33"))
    else:
        print(C("  ⚠ 沒有 data/*.local.json,前端會改抓遠端圖(較慢)。跑 python fetch_assets.py 可產生。", "33"))
    return ok


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80)); return s.getsockname()[0]
    except Exception:
        return None
    finally:
        s.close()


def main():
    ap = argparse.ArgumentParser(description="本機預覽交易清單")
    ap.add_argument("-p", "--port", type=int, default=8797)
    ap.add_argument("-n", "--no-open", action="store_true", help="不要自動開瀏覽器")
    ap.add_argument("--lan", action="store_true", help="綁 0.0.0.0,同網段裝置(手機)也能連")
    a = ap.parse_args()

    print("=" * 56)
    print(" 交易清單本機預覽")
    print(f"  目錄:{HERE}")
    if not check():
        print(C("\n缺檔案,先跑 python build_data.py 再跑 python fetch_assets.py。", "31")); sys.exit(1)

    host = "0.0.0.0" if a.lan else "127.0.0.1"
    socketserver.TCPServer.allow_reuse_address = True
    port = a.port
    for _ in range(20):                              # 埠被佔用就往後找
        try:
            httpd = socketserver.ThreadingTCPServer((host, port), Handler); break
        except OSError:
            port += 1
    else:
        print(C(f"找不到可用的埠({a.port}–{a.port + 19})", "31")); sys.exit(1)

    url = f"http://127.0.0.1:{port}/index.html"
    print("=" * 56)
    print(f"  {C('▶ ' + url, '1;36')}")
    if a.lan and (ip := lan_ip()):
        print(f"    區網(手機):http://{ip}:{port}/index.html")
    print(f"    別名建檔:http://127.0.0.1:{port}/alias-editor.html(可直接存回 data/aliases.json)")
    print(f"    背卡編輯:http://127.0.0.1:{port}/bg-editor.html(可直接存回 data/bg_overrides.json)")
    print(f"    背卡一覽:http://127.0.0.1:{port}/backgrounds/(編輯器按「更新網站頁面」後的樣子)")
    print(f"    查價搜尋字:http://127.0.0.1:{port}/price-editor.html(可直接存回 data/price_search.json)")
    print("  改完 index.html 或 data/*.json → 直接重新整理(已關快取)")
    print(f"  {C('Ctrl+C 結束', '90')}")
    print("=" * 56)
    if not a.no_open:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")
        httpd.shutdown()


if __name__ == "__main__":
    main()
