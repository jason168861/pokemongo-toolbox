"""交換廣場（trade-hub/）的圖鑑資料：從 trade-list/data 產生 trade-hub/data/*.js。

交換清單的資料更新後要跟著跑一次，廣場才選得到新的寶可夢和背卡；trade-list/update.py 會自動呼叫這支。
用法：python scripts/build_trade_hub_data.py

只讀 trade-list/data 和特殊徽章素材目錄，只寫 trade-hub/data；內容有變時，順便換掉 trade-hub/index.html 的版本號（?v=），瀏覽器才會抓新的。
"""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LANGS = ["zh", "en", "ja", "ko", "fr", "de", "es"]


def stem(url):
    return url.split("/")[-1].rsplit(".", 1)[0]


def rows_of(poke, trim):
    """一列 = [編號, 型態, 造型, 異色, 標記, 母的, 圖檔, 不可交換, 去透明邊的 x, y, w, h（%）]"""
    rows = []
    for p in poke.values():
        dex, plain = p["id"], {}
        for v in p["variants"]:
            row = [dex, v["form"] or "", v["costume"] or "", int(v["shiny"]), "", int(v["gender"] == "female"), stem(v["url"]), int(bool(v.get("untradable")))]
            rows.append(row)
            if not v["form"] and not v["costume"] and not v["gender"]:
                plain[row[3]] = row
        for v in p["variants"]:      # 沒有「一般」造型的（只有型態），用 base_form 那張
            if v["form"] and v["form"] == p.get("base_form") and not v["costume"] and not v["gender"]:
                plain.setdefault(int(v["shiny"]), [dex, v["form"], "", int(v["shiny"]), "", 0, stem(v["url"]), int(bool(v.get("untradable")))])
        g = p.get("gigantamax")
        if g:
            rows += [[dex, "GIGANTAMAX", "", s, "gmax", 0, stem(g[k]), int(bool(g.get("untradable")))] for s, k in ((0, "normal"), (1, "shiny")) if g.get(k)]
        if p.get("dynamax_capable"):
            rows += [[dex, plain[s][1], "", s, "dmax", 0, plain[s][6], plain[s][7]] for s in (0, 1) if s in plain]
    for r in rows:      # 去透明邊的範圍直接併進每一列，廣場就不必載整份 trim.json
        x, y, w, h = trim.get(r[6], [0, 0, 1, 1])
        x0, y0 = int(x * 100), int(y * 100)
        r += [x0, y0, min(100 - x0, round((x + w) * 100 + .49) - x0), min(100 - y0, round((y + h) * 100 + .49) - y0)]
    return rows


def form_art(src, poke, trim):
    """和交換清單一樣，依實際圖檔區分性別、異色和特殊型態。"""
    config = src / "special_forms.json"
    badges, special = {}, {}
    if not config.is_file():
        return badges, special
    for spec in json.loads(config.read_text(encoding="utf-8"))["forms"]:
        evo = spec.get("badge_evo")
        for v in poke.get(str(spec["dex"]), {}).get("variants", []):
            if v.get("form") != spec.get("form"):
                continue
            img = stem(v["url"])
            meta = {k: spec[k] for k in ("label", "aliases") if spec.get(k)}
            if spec.get("no_shiny") and v.get("shiny"):
                meta["hidden"] = True
            fx = "fx_" + img
            assets = src.parent / "assets"
            if spec.get("fx") and not meta.get("hidden") and (assets / "img" / (fx + ".png")).is_file() and (assets / "thumb" / (fx + ".webp")).is_file():
                meta["fx"] = spec["fx"]
                meta["tr"] = [round(a * 100, 2) for a in trim.get(fx, [0, 0, 1, 1])]
            if meta:
                special[img] = meta
            if not (evo or spec.get("badge_zoom")):
                continue
            name = f"badge_zoom_{img}.png"
            if evo:
                target = next((x for x in poke.get(str(evo["dex"]), {}).get("variants", [])
                               if x.get("form") == evo.get("form") and not x.get("gender")
                               and bool(x.get("shiny")) == bool(v.get("shiny"))), None)
                if not target:
                    continue
                name = "badge_evo_" + stem(target["url"]) + ".png"
            if (src.parent / "assets" / name).is_file():
                badges[img] = name
    return badges, special


def build(src):
    load = lambda name: json.loads((src / name).read_text(encoding="utf-8"))
    poke, out = load("pokemon.local.json"), {}
    trim = load("trim.json")
    out["catalog"] = {"rows": rows_of(poke, trim), "legend": sorted(p["id"] for p in poke.values() if p.get("legendary"))}
    out["catalog"]["badges"], out["catalog"]["special"] = form_art(src, poke, trim)
    out["backgrounds"] = [[stem(b["image_url"]), b.get("name") or "", b.get("zh") or "", b.get("aka") or "", b.get("date") or "", sorted({m["dex"] for m in b["pokemon"]})]
                          for b in load("backgrounds.local.json") if b.get("image_url")]
    for lang in LANGS:
        n = load(f"names/{lang}.json")
        n.pop("0", None)
        out["names." + lang] = n
    alias = {"mon": {}, "form": {}, "bg": {}}
    for e in load("aliases.json")["entries"]:
        for t in e.get("targets", []):
            alias[e["kind"]].setdefault(stem(t.replace(" ", "_")) if e["kind"] == "bg" else str(t), []).extend(e.get("terms", []))
    out["aliases"] = alias
    # 「你是不是要找」用的其他寫法：拼音、羅馬字、韓文初聲、俗稱
    out["suggest"] = [[s, int(d)] for f in ("zh-py", "ja-ro", "ko-cho") for d, s in load(f"names/{f}.json").items() if int(d)]
    out["suggest"] += [[t, int(e["dex"])] for e in load("suggest.json")["entries"] if e.get("dex") for t in e.get("terms", [])]
    return out


def write(data, hub):
    (hub / "data").mkdir(parents=True, exist_ok=True)
    for name, value in data.items():
        body = json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029").replace("</", "<\\/")
        text = f"/* 產出檔，由 scripts/build_trade_hub_data.py 產生 */\n(globalThis.TBDATA=globalThis.TBDATA||{{}}).{name.replace('.', '_')}={body};\n"
        (hub / "data" / f"{name}.js").write_text(text, encoding="utf-8", newline="\n")


def stamp(hub):
    """版本號 = 這個資料夾所有程式和資料的雜湊。內容沒變就不會變"""
    page = hub / "index.html"
    html = page.read_text(encoding="utf-8")
    old = re.search(r'data-v="(\w+)"', html).group(1)
    h = hashlib.sha256(html.replace(old, "").encode())
    for f in sorted(p for p in hub.rglob("*") if p.suffix in (".js", ".css")):
        h.update(f.read_bytes().replace(b"\r\n", b"\n"))
    new = h.hexdigest()[:10]
    if new != old:
        page.write_text(html.replace(old, new), encoding="utf-8", newline="\n")
    return new


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    write(build(ROOT / "trade-list" / "data"), ROOT / "trade-hub")
    print("交換廣場的資料已更新，版本", stamp(ROOT / "trade-hub"))
