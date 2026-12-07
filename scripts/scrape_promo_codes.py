# -*- coding: utf-8 -*-
"""
抓 Pokémon GO 目前可用的兌換碼（LeekDuck 的 promo-codes 頁），產生 /promo-codes/ 頁面。

- 只取事實：代碼、獎勵、到期時間。不轉載 LeekDuck 的說明文字；頁面標註資料來源。
- 兌換連結一律用官方網頁商店（store.pokemongo.com/offer-redemption）。
- 獎勵名稱用遊戲官方繁中（data/promo_item_zh.json，取自 pogo_assets 的 item_*_name）；對不到的保留英文。
- 抓不到（網路／版面改了）→ 印警告、沿用上一次的 data/promo_codes.json，頁面照樣重產（過期的會被濾掉）。
- 代碼清單沒變就不改 data 檔與頁面（CI 每 8 小時跑一次，避免每次都產生 commit）。

CI（.github/workflows/deploy.yml）每次部署都會跑；本機也可以直接跑：
    python scripts/scrape_promo_codes.py            # 抓 + 產生頁面
    python scripts/scrape_promo_codes.py --offline  # 不上網，只用現有資料重產頁面
輸出：data/promo_codes.json、promo-codes/index.html，並更新 sitemap.xml 裡 /promo-codes/ 的 lastmod。
"""
import os, re, sys, json, html, datetime
from urllib.parse import quote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "https://leekduck.com/promo-codes/"
DATA = os.path.join(ROOT, "data", "promo_codes.json")
ITEMS = os.path.join(ROOT, "data", "promo_item_zh.json")
OUT_DIR = os.path.join(ROOT, "promo-codes")
OUT = os.path.join(OUT_DIR, "index.html")
PAGE_URL = "https://pogokit.com/promo-codes/"
STORE = "https://store.pokemongo.com/offer-redemption"
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                         "(KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"}
TW = datetime.timezone(datetime.timedelta(hours=8))
e = lambda s: html.escape(str(s), quote=True)


def fetch():
    """回傳 [{code, title_en, rewards[], expires(ISO|None)}]（只有還沒過期的）；失敗回傳 None。"""
    try:
        import requests
        from bs4 import BeautifulSoup
        r = requests.get(URL, headers=HEADERS, timeout=20)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "html.parser")
    except Exception as ex:
        print(f"::warning::兌換碼頁抓取失敗，沿用上一次的資料：{ex}")
        return None
    cards = soup.select(".promo-card")
    if not cards:
        print("::warning::兌換碼頁找不到 .promo-card（版面可能改了），沿用上一次的資料")
        return None
    out = []
    for c in cards:
        if "expired" in (c.get("class") or []):
            continue
        code_el = c.select_one(".code-display .text")
        code = code_el.get_text(strip=True) if code_el else ""
        if not re.fullmatch(r"[A-Za-z0-9]{4,40}", code):
            continue
        title = c.select_one(".title")
        rewards = [" ".join(x.get_text(" ").split()) for x in c.select(".reward-label")]
        exp = c.select_one(".expiry")
        expires = None
        if exp is not None and exp.get("data-hide-expiry") != "true" and exp.get("data-expires"):
            try:
                expires = datetime.datetime.strptime(exp["data-expires"], "%Y-%m-%d %H:%M:%S %z").isoformat()
            except ValueError:
                expires = None
        out.append({"code": code, "title_en": " ".join(title.get_text(" ").split()) if title else "",
                    "rewards": [x for x in rewards if x], "expires": expires})
    return out


def load_json(p, default):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def zh_reward(label, items):
    """「×10 Max Mushroom」「800 Max Particles」→ 官方繁中 + 數量；對不到就原樣（英文）。"""
    m = re.match(r"^\s*(?:[×x]\s*)?([\d,]+)?\s*(.+?)\s*$", label)
    qty, name = (m.group(1), m.group(2)) if m else (None, label)
    key = name.lower()
    zh = items.get(key) or (items.get(key[:-1]) if key.endswith("s") else None) \
        or (items.get(key[:-2]) if key.endswith("es") else None)
    if not zh:
        return label, False
    return (f"{zh} ×{qty}" if qty else zh), True


def kind_of(title_en):
    t = title_en.lower()
    if "avatar item" in t:
        return "虛擬人偶道具"
    if "timed research" in t or "research" in t:
        return "限時調查"
    return ""


def fmt_tw(iso):
    if not iso:
        return "官方未公布"
    d = datetime.datetime.fromisoformat(iso).astimezone(TW)
    return f"{d.year}/{d.month}/{d.day} {d:%H:%M}（台灣時間）"


def build_page(data, items):
    now = datetime.datetime.now(datetime.timezone.utc)
    live = [c for c in data.get("codes", [])
            if not c.get("expires") or datetime.datetime.fromisoformat(c["expires"]) > now]
    updated = data.get("updated") or now.date().isoformat()
    upd_d = datetime.date.fromisoformat(updated)
    upd_txt = f"{upd_d.year} 年 {upd_d.month} 月 {upd_d.day} 日"

    cards = []
    for c in live:
        rws = [zh_reward(x, items)[0] for x in c.get("rewards", [])]
        kind = kind_of(c.get("title_en", ""))
        cards.append(f'''      <li class="pc">
        <div class="pc-top">
          <code class="pc-code">{e(c["code"])}</code>
          <button class="pc-copy" type="button" data-code="{e(c["code"])}">複製</button>
          <a class="pc-go" href="{e(STORE + "?passcode=" + quote(c["code"]))}" target="_blank" rel="noopener">前往兌換 ↗</a>
        </div>
        <p class="pc-rw"><span class="pc-lab">獎勵</span>{e("、".join(rws) or "（未列出）")}{f' <span class="pc-kind">{e(kind)}</span>' if kind else ""}</p>
        <p class="pc-exp"><span class="pc-lab">期限</span>{e(fmt_tw(c.get("expires")))}</p>
      </li>''')
    if cards:
        listing = '    <ul class="pclist">\n' + "\n".join(cards) + "\n    </ul>"
    else:
        listing = ('    <p class="caveat">目前沒有確認可用的兌換碼。官方通常在聯名活動、大型活動或直播時發布新代碼，'
                   '本頁每天會自動檢查數次。</p>')

    n = len(live)
    desc = (f"Pokémon GO 目前可用的兌換碼（{n} 組，{upd_txt}更新）與兌換網站：官方網頁商店的兌換步驟、"
            "每組代碼的獎勵與到期時間，一鍵複製、直接前往兌換。")
    ld = json.dumps({"@context": "https://schema.org", "@type": "WebPage",
                     "name": "Pokémon GO 兌換碼一覽與兌換網站", "description": desc, "inLanguage": "zh-Hant",
                     "dateModified": updated, "url": PAGE_URL}, ensure_ascii=False)

    page = f'''<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8866689605007086" crossorigin="anonymous"></script>
<script src="../js/analytics.js"></script>
<script src="../config.js"></script>
<script src="../js/pageview-counter.js" defer></script>
<link rel="icon" type="image/png" sizes="192x192" href="../img/masterball.png">
<title>Pokémon GO 兌換碼一覽｜兌換網站與兌換教學（每日更新）｜Pokémon Go 工具箱</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{PAGE_URL}">
<meta name="robots" content="index,follow">
<meta property="og:type" content="article">
<meta property="og:title" content="Pokémon GO 兌換碼一覽｜兌換網站與兌換教學">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{PAGE_URL}">
<script type="application/ld+json">{ld}</script>
<link rel="stylesheet" href="../backgrounds/style.css">
<link rel="stylesheet" href="style.css">
</head>
<body>
<header class="topbar">
  <a class="home" href="../">← Pokémon Go 工具箱</a>
  <a class="cta" href="../trade-list/">🔴 做交換清單</a>
</header>

<main>
  <article class="page">
    <h1>Pokémon GO 兌換碼一覽</h1>

    <p class="lede">目前確認可用的兌換碼共 <strong>{n}</strong> 組（清單最後更新：{upd_txt}）。
    兌換碼要到<strong>官方網頁商店</strong>輸入，不是在遊戲裡；按「前往兌換」會直接開啟官方兌換頁並帶入代碼。</p>

    <h2>目前可用的兌換碼</h2>
{listing}

    <h2>兌換網站與兌換步驟</h2>
    <p>官方兌換網站：<a href="{STORE}" target="_blank" rel="noopener">Pokémon GO 網頁商店（store.pokemongo.com）</a></p>
    <ol class="steps">
      <li>打開官方網頁商店的兌換頁（上面的連結，或每組代碼旁的「前往兌換」）。</li>
      <li>用你玩 Pokémon GO 的同一個帳號登入。</li>
      <li>貼上兌換碼並送出。建議用「複製」按鈕，避免打錯字。</li>
      <li>回到遊戲裡領取獎勵。</li>
    </ol>

    <h2>常見問題</h2>
    <ul class="notes">
      <li><strong>兌換碼和訓練家代碼不一樣。</strong>兌換碼是官方發的英數字代碼，用來領道具；
          訓練家代碼是 12 位數字，用來加好友。</li>
      <li><strong>過期就不能用了。</strong>大部分代碼都有期限，本頁只列還沒過期的，期限換算成台灣時間。</li>
      <li><strong>同一組代碼，同一個帳號只能領一次。</strong>已經領過的再輸入會失敗。</li>
      <li><strong>兌換失敗？</strong>先確認登入的是遊戲用的帳號、代碼沒有多空格；
          有些代碼有地區或數量限制，以官方兌換頁顯示的訊息為準。</li>
    </ul>

    <p class="caveat">代碼清單參考 <a href="https://leekduck.com/promo-codes/" target="_blank" rel="noopener">LeekDuck</a>，
    本站每天自動檢查數次；能否兌換以官方網頁商店為準。</p>
  </article>
</main>

<footer class="foot">
  <p>本站為非官方同人工具，與 Pokémon GO／Niantic 無隸屬關係。
     Pokémon 及其商標為 &copy;1995-2026 Nintendo, Creatures, GAME FREAK 所有。</p>
  <p><a href="../about/">關於本站</a> · <a href="../contact/">聯絡我們</a> · <a href="../privacy/">隱私權政策</a> · <a href="../disclaimer/">免責聲明</a> · <a href="https://buymeacoffee.com/pogokit" target="_blank" rel="noopener">☕ 請我喝杯咖啡</a> · <a href="../">回工具箱</a></p>
</footer>
<script>
document.addEventListener('click', function (ev) {{
  var b = ev.target.closest('.pc-copy'); if (!b) return;
  var code = b.getAttribute('data-code'), done = function () {{ b.textContent = '已複製'; setTimeout(function () {{ b.textContent = '複製'; }}, 1500); }};
  if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, function () {{}});
  else {{ var t = document.createElement('textarea'); t.value = code; document.body.appendChild(t); t.select(); try {{ document.execCommand('copy'); done(); }} catch (e) {{}} t.remove(); }}
  if (window.track) window.track('promo_copy', {{ code: code.slice(0, 40) }});
}});
</script>
<script src="../js/ads.js" defer></script>
</body>
</html>
'''
    return page, n


def touch_sitemap(day):
    """sitemap.xml 裡 /promo-codes/ 的 lastmod 換成 day；還沒有這個網址就加在最後。"""
    p = os.path.join(ROOT, "sitemap.xml")
    try:
        xml = open(p, encoding="utf-8", newline="").read()
    except OSError:
        return
    nl = "\r\n" if "\r\n" in xml else "\n"
    pat = re.compile(r"(<loc>" + re.escape(PAGE_URL) + r"</loc>\s*<lastmod>)[^<]*(</lastmod>)")
    if pat.search(xml):
        new = pat.sub(r"\g<1>" + day + r"\g<2>", xml)
    else:
        entry = (f"  <url>{nl}    <loc>{PAGE_URL}</loc>{nl}    <lastmod>{day}</lastmod>{nl}"
                 f"    <changefreq>daily</changefreq>{nl}    <priority>0.6</priority>{nl}  </url>{nl}")
        new = xml.replace("</urlset>", entry + "</urlset>")
    if new != xml:
        open(p, "w", encoding="utf-8", newline="").write(new)


def main():
    offline = "--offline" in sys.argv
    items = load_json(ITEMS, {}).get("items", {})
    old = load_json(DATA, {"codes": []})
    got = None if offline else fetch()
    data = old
    if got is not None:
        prev = {c["code"]: c for c in old.get("codes", [])}
        for c in got:   # 第一次看到的日期留著（之後可以標「新」）
            c["first_seen"] = prev.get(c["code"], {}).get("first_seen") or datetime.date.today().isoformat()
        same = [(c["code"], c["rewards"], c["expires"]) for c in got] == \
               [(c["code"], c.get("rewards"), c.get("expires")) for c in old.get("codes", [])]
        if not same:
            data = {"note": "Pokémon GO 兌換碼（只含當時還沒過期的）。由 scripts/scrape_promo_codes.py 產生，勿手改。",
                    "source": URL, "updated": datetime.date.today().isoformat(), "codes": got}
            os.makedirs(os.path.dirname(DATA), exist_ok=True)
            with open(DATA, "w", encoding="utf-8", newline="\n") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
            print(f"兌換碼有變動：{len(got)} 組可用")
        else:
            print(f"兌換碼沒有變動（{len(got)} 組）")
    page, n = build_page(data, items)
    os.makedirs(OUT_DIR, exist_ok=True)
    old_page = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
    if page != old_page:
        with open(OUT, "w", encoding="utf-8", newline="\n") as f:
            f.write(page)
        touch_sitemap(datetime.date.today().isoformat())   # 頁面內容變了（新代碼或有代碼過期）＝今天
        print(f"已寫出 promo-codes/index.html（目前可用 {n} 組）")
    else:
        print("promo-codes/index.html 沒有變動")
    miss = sorted({x for c in data.get("codes", []) for x in c.get("rewards", []) if not zh_reward(x, items)[1]})
    if miss:
        print("  （獎勵沒有官方中文、保留英文：" + "、".join(miss) + "）")


if __name__ == "__main__":
    main()
