# -*- coding: utf-8 -*-
"""
團體戰頭目 → CP 靜態頁：
1. 新頭目（1 星以外）還沒有 /cp/<slug>/ 的話，加進 data/cp_static_targets.json 的最後面，
   重跑 build_cp_static.py 與 build_cp_static_i18n.py（7 種語言）。
2. 在 data/raids.json、raids.min.json 的每個頭目加上 cpUrl（相對網站根目錄），
   團體戰頁（js/raids.js）用它連到該寶可夢的 CP 頁；沒有靜態頁的連到 CP 查詢（?mon=）。

CI（deploy.yml）在 refresh_cp_data.py 之後、build_cp_sitemap.py 之前執行：
- 要用剛更新的 CP 資料與排名；
- build_cp_sitemap.py 會把有靜態頁的寶可夢從 sitemap-cp.xml 排除，所以要先更新名單。

CI 沒有 pogo_assets，多語頁的名稱與招式只能用 data/cp_i18n_terms.json 存下的官方文字；
查不到的頭目先不加，留到本機（有 pogo_assets）再跑一次本腳本。
只有名單真的變了才重跑兩支產生器，平常只更新 cpUrl。

用法：python scripts/raid_cp_pages.py [--dry-run]
"""
import copy, json, os, re, shutil, subprocess, sys
from urllib.parse import quote

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_cp_static as B

ROOT = B.ROOT
TARGETS = os.path.join(ROOT, "data", "cp_static_targets.json")
RAIDS = [(os.path.join(ROOT, "data", "raids.json"), 4), (os.path.join(ROOT, "data", "raids.min.json"), None)]
SKIP_TIERS = {"1-Star Raids"}   # 1 星頭目搜尋需求低，只連到 CP 查詢，不另做靜態頁
# LeekDuck 圖示檔名：pm<圖鑑編號>[.f<型態>][.s].icon.png；超級進化、原始回歸抓到的是一般型態
IMG_RE = re.compile(r"pm(\d+)(?:\.f([A-Z0-9_]+))?(?:\.s)?\.icon\.png$")
BASE_FORMS = {"MEGA", "MEGA_X", "MEGA_Y", "PRIMAL", "NORMAL"}
NAME_PREFIX = ("超級 ", "暗影 ", "原始回歸 ")


def warn(msg):
    print(("::warning::" if os.environ.get("GITHUB_ACTIONS") else "⚠ ") + msg)


def resolve(boss, by_dex):
    """頭目 → CP 資料裡的中文名稱。先用圖示檔名的圖鑑編號＋型態，對不到再用名稱去掉「超級／暗影」前綴。"""
    m = IMG_RE.search(boss.get("image") or "")
    if m:
        cands = by_dex.get(int(m.group(1)), [])
        form = m.group(2)
        if cands and (not form or form in BASE_FORMS):
            short = min(len(p["gm"]) for p in cands)
            base = [p for p in cands if len(p["gm"]) == short]
            if len(base) == 1:
                return base[0]["name"]
        elif cands:
            hit = [p for p in cands if p["gm"].endswith("_" + form)]
            if len(hit) == 1:
                return hit[0]["name"]
    name = boss.get("name") or ""
    for pre in NAME_PREFIX:
        if name.startswith(pre):
            name = name[len(pre):]
    return name if name in B.CP_DATA else None


def slug_of(name):
    return B.CP_DATA[name]["gm"].split("_POKEMON_", 1)[1].lower()


def cached_ok(cands):
    """沒有 pogo_assets 時，新頭目的各語言名稱與招式要在 data/cp_i18n_terms.json 查得到。"""
    import build_cp_static_i18n as I
    with open(I.TERMS_PATH, encoding="utf-8") as f:
        base = json.load(f)
    ok = []
    for t in cands:
        miss = I.fill_from_cache(copy.deepcopy(base), [t])
        if miss:
            warn(f"{t['name']} 先不做 CP 頁：CI 沒有官方文字（{', '.join(miss[:4])}）。請在本機重跑 scripts/raid_cp_pages.py")
        else:
            ok.append(t)
    return ok


def write_json(path, obj, indent):
    raw = open(path, "rb").read()
    nl = "\r\n" if b"\r\n" in raw else "\n"
    s = json.dumps(obj, ensure_ascii=False, indent=indent)
    if nl != "\n":
        s = s.replace("\n", nl)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(s)


def run(script):
    subprocess.run([sys.executable, os.path.join(ROOT, "scripts", script)], check=True, cwd=ROOT)


def main():
    dry = "--dry-run" in sys.argv
    raids = json.load(open(RAIDS[0][0], encoding="utf-8"))
    by_dex = {}
    for p in B.CP_DATA.values():
        by_dex.setdefault(p["id"], []).append(p)

    targets_raw = open(TARGETS, "rb").read()
    tdoc = json.loads(targets_raw.decode("utf-8"))
    names = {t["name"] for t in tdoc["targets"]}
    slugs = {t["slug"] for t in tdoc["targets"]}

    cands = []
    for b in raids.get("bosses", []):
        nm = resolve(b, by_dex)
        if not nm:
            warn(f"對不到 CP 資料：{b.get('name')}（{b.get('englishName')}）")
            continue
        if b.get("tier") in SKIP_TIERS or nm in names or any(c["name"] == nm for c in cands):
            continue
        s = slug_of(nm)
        if s in slugs:
            warn(f"{nm} 的網址代號 {s} 已被其他頁使用，先不做")
            continue
        cands.append({"name": nm, "slug": s})

    if cands:
        import build_cp_static_i18n as I
        if not os.path.isdir(os.path.join(I.POGO, "Texts")):
            cands = cached_ok(cands)

    if cands:
        print("新頭目，加 CP 頁：" + "、".join(f"{c['name']}（/cp/{c['slug']}/）" for c in cands))
    if cands and not dry:
        tdoc["targets"] += cands
        write_json(TARGETS, tdoc, 1)
        try:
            run("build_cp_static.py")
            run("build_cp_static_i18n.py")
        except subprocess.CalledProcessError as e:
            warn(f"產生 CP 頁失敗（{e}），名單改回原狀")
            open(TARGETS, "wb").write(targets_raw)
            for c in cands:
                for d in [os.path.join(ROOT, "cp", c["slug"])] + [os.path.join(ROOT, l, "cp", c["slug"]) for l in B.I18N_LANGS]:
                    shutil.rmtree(d, ignore_errors=True)
            try:
                run("build_cp_static.py")   # 把 js/cp-static-slugs.js、sitemap.xml、index.html 換回原名單
            except subprocess.CalledProcessError:
                warn("用原名單重跑 build_cp_static.py 也失敗")
            annotate(raids, by_dex, tdoc_targets(), dry)
            sys.exit(1)

    annotate(raids, by_dex, tdoc_targets(), dry)


def tdoc_targets():
    return json.load(open(TARGETS, encoding="utf-8"))["targets"]


def annotate(raids, by_dex, targets, dry):
    """每個頭目加 cpUrl：有靜態頁 → cp/<slug>/；沒有 → CP 查詢的 ?mon= 深連結（編碼與 build_cp_sitemap.py 相同）。"""
    slug_by_name = {t["name"]: t["slug"] for t in targets if os.path.isfile(os.path.join(ROOT, "cp", t["slug"], "index.html"))}
    n_static = 0
    for b in raids.get("bosses", []):
        nm = resolve(b, by_dex)
        if nm in slug_by_name:
            b["cpUrl"] = f"cp/{slug_by_name[nm]}/"; n_static += 1
        elif nm:
            b["cpUrl"] = "?tab=cp-checker-app&mon=" + quote(nm)
        else:
            b.pop("cpUrl", None)
    if dry:
        for b in raids.get("bosses", []):
            print(f"  {b.get('tier'):14} {b.get('name')} → {b.get('cpUrl', '（不連結）')}")
        return
    for path, indent in RAIDS:
        doc = json.load(open(path, encoding="utf-8"))
        if doc.get("bosses") and [x.get("name") for x in doc["bosses"]] == [x.get("name") for x in raids["bosses"]]:
            for x, y in zip(doc["bosses"], raids["bosses"]):
                if "cpUrl" in y:
                    x["cpUrl"] = y["cpUrl"]
                else:
                    x.pop("cpUrl", None)
            write_json(path, doc, indent)
    print(f"團體戰頭目 CP 連結：{n_static} 隻連到靜態頁，其餘連到 CP 查詢")


if __name__ == "__main__":
    main()
