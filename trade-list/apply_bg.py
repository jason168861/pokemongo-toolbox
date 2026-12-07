#!/usr/bin/env python3
"""快速重建背卡資料：只重新套用 bg_overrides.json，不上網。

    python apply_bg.py            # 套用修正 → backgrounds.json / .local.json → 重產 /backgrounds/
    python apply_bg.py --no-page  # 只更新資料，不重產 /backgrounds/

bg-editor.html 的「更新網站頁面」按鈕就是經 preview.py 呼叫這支。

跟完整流程（build_data.py → fetch_assets.py）的差別：
  * 起點是上次 build_data.py 存下的 backgrounds.raw.json（套用修正之前的來源資料），
    不重新去 Bulbapedia／Fandom 抓 → 幾秒就好。
  * 來源資料有新卡、或想抓最新的背卡圖時，還是要跑完整流程（python update.py）。
  * addCard 用 Wiki 檔名建的卡：上次完整重建已經查到的圖片網址會沿用；
    從沒完整重建過的，要等下次 build_data.py 才查得到圖。
"""
import argparse, json, os, subprocess, sys

try:
    sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass

# trade-list/__pycache__ 有幾個 .pyc 被 git 追蹤，import fetch_assets 會改到它 → 不寫 .pyc
sys.dont_write_bytecode = True

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import bg_ops
from fetch_assets import bg_local, wiki_sprite_local

D = lambda *p: os.path.join(HERE, "data", *p)


def load(p, default=None):
    if not os.path.exists(p):
        return default
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def bg_thumbs(names):
    """新上傳／換過的背卡圖補縮圖（只做缺的那幾張）。"""
    try:
        from PIL import Image
    except ImportError:
        print("（略過縮圖：未安裝 Pillow）"); return
    made = 0
    for fn in names:
        src = os.path.join(HERE, "assets", "bg", fn)
        if not os.path.exists(src):
            continue
        for d, size in (("bgthumb", 220), ("bgexp", 384)):
            out = os.path.join(HERE, "assets", d, os.path.splitext(fn)[0] + ".webp")
            if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(src):
                continue
            os.makedirs(os.path.dirname(out), exist_ok=True)
            im = Image.open(src).convert("RGBA"); im.thumbnail((size, size), Image.LANCZOS)
            im.save(out, "WEBP", quality=82, method=4); made += 1
    if made:
        print(f"背卡縮圖：新增／更新 {made} 張")


def main():
    ap = argparse.ArgumentParser(description="快速重建背卡資料（不上網）")
    ap.add_argument("--no-page", action="store_true", help="不重產 /backgrounds/")
    a = ap.parse_args()

    raw = load(D("backgrounds.raw.json"))
    if raw is None:
        print("✗ 找不到 data/backgrounds.raw.json —— 先跑一次 python build_data.py"); return 1
    ov = load(D("bg_overrides.json"), {"ops": []})
    prev = {r["image_name"]: r.get("image_url") for r in (load(D("backgrounds.json"), []) or [])}

    # 不上網：Wiki 檔名建的卡沿用上次完整重建查到的網址
    known = lambda names: {n: prev[n] for n in names if prev.get(n)}
    rows, st = bg_ops.apply(raw, ov, image_urls=known,
                            local_exists=lambda u: os.path.exists(os.path.join(HERE, u)))
    rows = [r for r in rows if r["pokemon"]]   # 跟 build_data.py 一樣：沒寶可夢的卡不輸出
    with open(D("backgrounds.json"), "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False)
    n_redir = bg_ops.write_redirects(D("bg_redirects.json"), st["redirects"], rows)

    # 本機版：網址換成 assets/ 底下的檔案（規則與 fetch_assets.py 相同）
    missing = []
    for b in rows:
        if b.get("image_url"):
            b["image_url"] = "assets/bg/" + bg_local(b["image_url"])
            if not os.path.exists(os.path.join(HERE, b["image_url"])):
                missing.append(b["image_url"])
        for m in b.get("pokemon", []):
            for k in ("sprite", "sprite_shiny"):
                if m.get(k) and not str(m[k]).startswith("assets/"):
                    m[k] = "assets/img/" + wiki_sprite_local(m[k])
    with open(D("backgrounds.local.json"), "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False)
    bg_thumbs({os.path.basename(b["image_url"]) for b in rows if b.get("image_url")})

    print(f"背卡 {len(rows)} 張 / 寶可夢組合 {sum(len(r['pokemon']) for r in rows)} 筆")
    print(f"人工修正：刪 {st['removed']} / 改 {st['set']} / 加 {st['added']} / 卡片層級 {st['card']} / 新建卡 {st['new']}"
          + (f" / ⚠ 對不到 {st['miss']} 筆" if st["miss"] else ""))
    print(f"交易清單轉址（刪除／合併的卡 → 另一張）：{n_redir} 張")
    for c, why, k in st["missed"][:10]:
        print(f"   · {str(c)[:44]:46s} {why}  {k}")
    if missing:
        print(f"⚠ {len(missing)} 張背卡圖還不在本機（要跑 python fetch_assets.py）：" + "、".join(missing[:5]))

    if not a.no_page:
        r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "build_bg_index.py")],
                           cwd=ROOT, env={**os.environ, "PYTHONIOENCODING": "utf-8"})
        if r.returncode:
            print("✗ build_bg_index.py 失敗"); return r.returncode
    return 0


if __name__ == "__main__":
    sys.exit(main())
