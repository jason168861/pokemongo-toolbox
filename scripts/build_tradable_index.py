#!/usr/bin/env python3
"""產生 tradable/index.html —— 哪些寶可夢不能交換；同一份資料也產生英文版 en/tradable/index.html。

資料來源是 PokeMiners 鏡像的 GAME_MASTER（遊戲本身的設定檔），
判斷邏輯跟 trade-list/build_data.py 的 _trad() / tradable() 一致。

⚠ 那兩個函式在 build_data.py 才是正本。這裡是複製過來的 ——
  複製的原因是 build_data.py 跑起來需要一整份本機 sprite dump，
  只為了產生這一頁不值得。為了避免兩邊悄悄長歪，最後會做一次
  交叉檢查：pokemon.local.json 裡的每一隻都必須被這裡判為可交換，
  對不上就印警告。改 build_data.py 的交換邏輯時，記得同步這裡。

    python scripts/build_tradable_index.py
"""
import json, os, re, html, glob, collections, urllib.request, sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from i18n_header import site_header   # 英文版用 /en/ 共用表頭（與 /en/cp/ 相同）
TL = os.path.join(HERE, "trade-list")
OUT_DIR = os.path.join(HERE, "tradable")
OUT = os.path.join(OUT_DIR, "index.html")
EN_OUT_DIR = os.path.join(HERE, "en", "tradable")
EN_OUT = os.path.join(EN_OUT_DIR, "index.html")
GM_URL = "https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json"
ASSET = "../trade-list/"

e = html.escape

CLASS_ZH = {
    "POKEMON_CLASS_MYTHIC": "幻之寶可夢",
    "POKEMON_CLASS_LEGENDARY": "傳說寶可夢",
    "POKEMON_CLASS_ULTRA_BEAST": "究極異獸",
}
# 英文版用遊戲官方英文（pogo_assets Texts：filter_label_mythical／filter_label_legendary；Ultra Beast 為本傳官方用語）
CLASS_EN = {
    "POKEMON_CLASS_MYTHIC": "Mythical",
    "POKEMON_CLASS_LEGENDARY": "Legendary",
    "POKEMON_CLASS_ULTRA_BEAST": "Ultra Beast",
}
# 型態的官方英文（pogo_assets Texts：form_kyurem_black、form_necrozma_dusk_mane…）。出現新的型態代碼時會印警告
FORM_EN = {
    (646, "BLACK"): "Black Kyurem", (646, "WHITE"): "White Kyurem",
    (800, "DUSK_MANE"): "Dusk Mane", (800, "DAWN_WINGS"): "Dawn Wings", (800, "ULTRA"): "Ultra Necrozma",
}
ALTERNATES = ('<link rel="alternate" hreflang="zh-Hant" href="https://pogokit.com/tradable/">\n'
              '<link rel="alternate" hreflang="en" href="https://pogokit.com/en/tradable/">\n'
              '<link rel="alternate" hreflang="x-default" href="https://pogokit.com/en/tradable/">')


# --- 以下兩個函式與 build_data.py 同步 -------------------------------------
def _trad(ps):
    """單一型態的 isTradable。

    GAME_MASTER 對某些型態根本沒寫這個欄位，不能一律當成 False ——
    王之劍蒼響 / 王之盾藏瑪然特就是這樣（欄位缺席，但 isTransferable 是 true），
    實際遊戲裡可以交換。真正鎖住的合體型態則是「兩個欄位一起缺席」。
    """
    t = ps.get("isTradable")
    if t is not None:
        return bool(t)
    return None if ps.get("isTransferable") else False


def make_tradable(tr):
    def tradable(dex, form=None):
        """GM 沒收錄這隻/這個型態就當作可交換。"""
        t = tr.get(dex)
        if not t:
            return True
        v = t.get(form)
        if v is None:
            v = t.get(None)
        return v is True
    return tradable
# ---------------------------------------------------------------------------


def load_gm():
    print("抓 GAME_MASTER…")
    with urllib.request.urlopen(GM_URL, timeout=180) as r:
        gm = json.load(r)
    print(f"  {len(gm):,} 筆模板")
    tr, cls = collections.defaultdict(dict), {}
    for ent in gm:
        m = re.match(r"V(\d+)_POKEMON_", ent.get("templateId", ""))
        ps = ent.get("data", {}).get("pokemonSettings")
        if not (m and ps):
            continue
        dex = int(m.group(1))
        sp, f = ps.get("pokemonId", ""), ps.get("form") or ""
        form = f[len(sp) + 1:] if f.startswith(sp + "_") else (f or None)
        tr[dex][form] = _trad(ps)
        if ps.get("pokemonClass"):
            cls.setdefault(dex, ps["pokemonClass"])
    return dict(tr), cls


def load_names():
    with open(os.path.join(TL, "data", "names", "zh.json"), encoding="utf-8") as f:
        zh = json.load(f)
    with open(os.path.join(TL, "data", "pokemon.local.json"), encoding="utf-8") as f:
        mons = json.load(f)
    # 型態的中文名。站上本來就有一份（主站的圖鑑清單），直接沿用，
    # 才不會在頁面上出現 DAWN_WINGS 這種原始代碼。
    forms = {}
    with open(os.path.join(HERE, "data", "pokedex_manifest.json"), encoding="utf-8") as f:
        for mon in json.load(f)["pokemon"]:
            for v in mon["variants"]:
                if v.get("form") and v.get("label"):
                    forms.setdefault((mon["dex"], v["form"]), v["label"])
    return zh, mons, forms


def sprite_path(dex):
    """非交換的寶可夢不在 pokemon.local.json 裡，但 sprite dump 抓的範圍比較大，
    圖通常還是有。

    有幾隻沒有「無型態」的圖，只有分型態的檔（凱路迪歐只有 fORDINARY、
    蓋諾賽克特只有 fBURN/fCHILL…）。那種就退而求其次挑第一個非異色的型態圖，
    不然清單上會出現幾個空格。真的找不到才不放圖（不要給出 404 的 <img>）。
    """
    rel = f"assets/img/pm{dex}.icon.png"
    if os.path.exists(os.path.join(TL, rel)):
        return rel
    cands = sorted(glob.glob(os.path.join(TL, "assets", "img", f"pm{dex}.f*.icon.png")))
    cands = [c for c in cands if ".s.icon.png" not in c]
    return os.path.relpath(cands[0], TL).replace(os.sep, "/") if cands else None


def row(dex, name, note="", asset=ASSET):
    sp = sprite_path(dex)
    img = (f'<img src="{e(asset + sp)}" alt="{e(name)}" width="56" height="56" loading="lazy" decoding="async">'
           if sp else '<span class="noimg">—</span>')
    return (f'<li>{img}<span class="dex">#{dex}</span>'
            f'<span class="nm">{e(name)}</span>'
            f'{f"<span class=note>{e(note)}</span>" if note else ""}</li>')


def build():
    tr, cls = load_gm()
    tradable = make_tradable(tr)
    zh, mons, forms = load_names()

    def nm(dex):
        n = zh.get(str(dex))
        if n and n != "--":
            return n
        ent = mons.get(str(dex))
        return (ent or {}).get("zh") or f"#{dex}"

    # 1) 整隻不能換
    blocked = [d for d in sorted(tr) if not tradable(d)]
    # 2) 幻之寶可夢裡「可以」換的例外 —— 最容易被誤會的一群
    myth_ok = [d for d in sorted(cls)
               if cls[d] == "POKEMON_CLASS_MYTHIC" and tradable(d) and sprite_path(d)]
    # 3) 基本型可換、但特定型態不能換
    form_blocked = []
    for d in sorted(tr):
        if not tradable(d):
            continue
        bad = sorted(f for f in tr[d] if f and not tradable(d, f))
        if bad:
            form_blocked.append((d, bad))

    # --- 交叉檢查：交易清單收錄的每一隻都必須被判為可交換 ---
    drift = [d for d in mons if not tradable(int(d))]
    if drift:
        print(f"  ⚠ 與 build_data.py 判斷不一致的有 {len(drift)} 隻:{drift[:10]}")
    else:
        print(f"  交叉檢查通過:pokemon.local.json 的 {len(mons)} 隻全部判為可交換")

    blocked_html = "\n".join(row(d, nm(d), CLASS_ZH.get(cls.get(d), "")) for d in blocked)
    myth_html = "\n".join(row(d, nm(d)) for d in myth_ok)
    # manifest 沒收錄的型態補在這裡。目前只有一個：奈克洛茲瑪的 ULTRA。
    # 之後 manifest 補上了就可以刪掉這行（forms 會優先）。
    EXTRA_FORM_ZH = {(800, "ULTRA"): "究極奈克洛茲瑪"}

    def form_zh(dex, code):
        """有中文名就用中文名，兩邊都沒有才退回原始代碼（總比不顯示好）。"""
        return forms.get((dex, code)) or EXTRA_FORM_ZH.get((dex, code), code)

    form_html = "\n".join(
        f'<li><span class="dex">#{d}</span><span class="nm">{e(nm(d))}</span>'
        f'<span class="note">{e("、".join(form_zh(d, b) for b in bad))} 不可交換</span></li>'
        for d, bad in form_blocked)

    desc = (f"Pokémon GO 有 {len(blocked)} 隻寶可夢完全不能交換，另有 {len(form_blocked)} 隻只有特定型態不能換。"
            f"本頁依遊戲設定檔 GAME_MASTER 的 isTradable 欄位整理，並列出常被誤會的例外。")

    ld = json.dumps({
        "@context": "https://schema.org", "@type": "Article",
        "headline": "Pokémon GO 哪些寶可夢不能交換",
        "description": desc, "inLanguage": "zh-Hant",
        "mainEntityOfPage": "https://pogokit.com/tradable/",
    }, ensure_ascii=False)

    page = f'''<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8866689605007086" crossorigin="anonymous"></script>
<script src="../js/zh-search.js"></script>
<script src="../js/analytics.js"></script>
<script src="../config.js"></script>
<script src="../js/pageview-counter.js" defer></script>
<link rel="icon" type="image/png" sizes="192x192" href="../img/masterball.png">
<title>Pokémon GO 哪些寶可夢不能交換？完整清單與例外｜Pokémon Go 工具箱</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="https://pogokit.com/tradable/">
{ALTERNATES}
<meta name="robots" content="index,follow">
<meta property="og:type" content="article">
<meta property="og:title" content="Pokémon GO 哪些寶可夢不能交換？完整清單與例外">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="https://pogokit.com/tradable/">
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
    <h1>Pokémon GO 哪些寶可夢不能交換？</h1>

    <p class="lede">絕大多數寶可夢都可以交換，所以與其背「哪些能換」，不如記住
    <strong>不能換的那 {len(blocked)} 隻</strong>。這一頁就是那份清單，
    以及幾個常被誤會、其實換得到的例外。</p>

    <p>判斷依據是遊戲設定檔（GAME_MASTER）裡每隻寶可夢的 <code>isTradable</code> 欄位，
    不是玩家整理的名單，所以會隨遊戲更新自動跟著變。
    <a href="../trade-list/">交易清單產生器</a>用的是同一份判斷 ——
    列不出來的寶可夢，就是換不到的。</p>

    <div class="stats">
      <div><b>{len(blocked)}</b><span>完全不能換</span></div>
      <div><b>{len(form_blocked)}</b><span>特定型態不能換</span></div>
      <div><b>{len(myth_ok)}</b><span>可以換的幻之寶可夢</span></div>
      <div><b>{len(mons):,}</b><span>可交換（含型態造型）</span></div>
    </div>

    <section>
      <h2>完全不能交換的寶可夢</h2>
      <p>幾乎都是幻之寶可夢 —— 這類只能靠特殊調查或活動取得，官方一律鎖住交換。
      另外兩隻是能量型態受限的傳說寶可夢。</p>
      <ul class="mlist">
{blocked_html}
      </ul>
    </section>

    <section>
      <h2>例外：這些幻之寶可夢可以交換</h2>
      <p>「幻之寶可夢不能交換」是很常見的誤解。實際上遊戲設定檔裡，下面這幾隻是開放交換的 ——
      如果你手上有多的，是可以拿來換東西的。</p>
      <ul class="mlist">
{myth_html}
      </ul>
    </section>

    <section>
      <h2>只有特定型態不能交換</h2>
      <p>這幾隻本體換得到，但合體之後的型態換不了。要交換的話得先解除合體。</p>
      <ul class="mlist plain">
{form_html}
      </ul>
    </section>

    <h2>這份清單是怎麼判定的</h2>
    <p>每隻寶可夢在 GAME_MASTER 裡都有一組設定，其中 <code>isTradable</code> 直接寫明能不能交換。
    本頁逐一讀取這個欄位產生，沒有人工維護的名單，所以不會因為漏更新而過期。</p>
    <p>不過有一個地方不能照字面讀：<strong>部分型態根本沒有寫這個欄位</strong>。
    如果一律當成「不能換」，蒼響的王之劍型態、藏瑪然特的王之盾型態就會被誤判 ——
    它們的欄位缺席，但另一個欄位 <code>isTransferable</code>（能不能傳送給博士）是開的，
    實際遊戲裡也換得到。真正被鎖住的合體型態則是兩個欄位一起缺席。
    所以判斷方式是：欄位缺席但可傳送 → 沿用該寶可夢基本型的設定；兩個都缺席 → 不可交換。</p>
    <p class="caveat">資料隨 GAME_MASTER 更新，可能與遊戲內當下狀態有短暫落差。
    尚未在 Pokémon GO 實裝的寶可夢即使設定檔裡標為可交換，遊戲內也還取得不到。</p>

    <section class="next">
      <h2>做一張交換清單</h2>
      <p>確認想要的寶可夢換得到之後，可以用<a href="../trade-list/">交易清單產生器</a>
      把它們挑成一張圖片，分成「我想要的」和「我能提供的」貼給對方。
      清單裡本來就過濾掉不可交換的寶可夢，不會做出換不到的清單。
      交換要花多少星星沙子、特殊交換和亮晶晶交換的規則，可以看<a href="../trade-guide/">交換指南</a>。</p>
      <p><a class="bigcta" href="../trade-list/">🔴 開始製作交換清單</a></p>
    </section>
  </article>
</main>

<footer class="foot">
  <p>交換限制依遊戲設定檔（GAME_MASTER）判定，非官方資料，可能與遊戲內當下狀態有落差。</p>
  <p>本站為非官方同人工具，與 Pokémon GO／Niantic 無隸屬關係。
     Pokémon 及其商標為 &copy;1995-2026 Nintendo, Creatures, GAME FREAK 所有。</p>
  <p><a href="../about/">關於本站</a> · <a href="../contact/">聯絡我們</a> · <a href="../privacy/">隱私權政策</a> · <a href="../disclaimer/">免責聲明</a> · <a href="https://portaly.cc/pogokit" target="_blank" rel="noopener">☕ 請我喝杯咖啡</a> · <a href="../">回工具箱</a></p>
</footer>
<script src="../js/ads.js" defer></script>
</body>
</html>
'''
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(page)

    print(f"已寫出 tradable/index.html（{os.path.getsize(OUT):,} bytes）")
    print(f"  完全不可交換 {len(blocked)} 隻、特定型態不可交換 {len(form_blocked)} 隻、"
          f"可交換的幻之寶可夢 {len(myth_ok)} 隻")
    nopic = [d for d in blocked if not sprite_path(d)]
    if nopic:
        print(f"  ⚠ 沒有圖示的:{[nm(d) for d in nopic]}")

    build_en(blocked, myth_ok, form_blocked, len(mons), cls, nm)


def build_en(blocked, myth_ok, form_blocked, n_mons, cls, nm_zh):
    """英文版 /en/tradable/：同一份判斷結果，內容照中文版改寫（不加中文版沒有的說法）。
    表頭用 /en/ 共用的 site_header；廣告載入與中文版相同（head 的 adsbygoogle + 頁尾 ads.js，單一單元在表頭之後）。"""
    with open(os.path.join(TL, "data", "names", "en.json"), encoding="utf-8") as f:
        en = json.load(f)

    def nm(dex):
        n = en.get(str(dex))
        return n if n and n != "--" else nm_zh(dex)

    def form_en(dex, code):
        v = FORM_EN.get((dex, code))
        if not v:
            print(f"  ⚠ 英文版缺型態名稱：#{dex} {code}（補 FORM_EN）")
        return v or code.replace("_", " ").title()

    asset = "../../trade-list/"
    blocked_html = "\n".join(row(d, nm(d), CLASS_EN.get(cls.get(d), ""), asset) for d in blocked)
    myth_html = "\n".join(row(d, nm(d), "", asset) for d in myth_ok)
    form_html = "\n".join(
        f'<li><span class="dex">#{d}</span><span class="nm">{e(nm(d))}</span>'
        f'<span class="note">{e(", ".join(form_en(d, b) for b in bad))}: can’t be traded</span></li>'
        for d, bad in form_blocked)
    n_myth = sum(1 for d in blocked if cls.get(d) == "POKEMON_CLASS_MYTHIC")
    n_other = len(blocked) - n_myth
    other = (f" The other {n_other} {'is a Legendary Pokémon' if n_other == 1 else 'are Legendary Pokémon'}."
             if n_other and all(cls.get(d) == "POKEMON_CLASS_LEGENDARY" for d in blocked
                                if cls.get(d) != "POKEMON_CLASS_MYTHIC") else "")

    title = "Which Pokémon Can’t Be Traded in Pokémon GO? Full List & Exceptions"
    desc = (f"{len(blocked)} Pokémon can’t be traded at all in Pokémon GO, and {len(form_blocked)} more can’t be traded "
            f"in certain forms. Built from the isTradable field in the game’s GAME_MASTER file, "
            f"plus the exceptions people often get wrong.")
    ld = json.dumps({
        "@context": "https://schema.org", "@type": "Article",
        "headline": "Which Pokémon can’t be traded in Pokémon GO",
        "description": desc, "inLanguage": "en",
        "mainEntityOfPage": "https://pogokit.com/en/tradable/",
    }, ensure_ascii=False).replace("</", "<\\/")
    header = site_header("en", "../", "", {"zh": "../../tradable/", "en": "./"})

    page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8866689605007086" crossorigin="anonymous"></script>
<script src="../../js/analytics.js"></script>
<script src="../../config.js"></script>
<script src="../../js/pageview-counter.js" defer></script>
<link rel="icon" type="image/png" sizes="192x192" href="../../img/masterball.png">
<title>{e(title)} | Pokémon GO Toolbox</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="https://pogokit.com/en/tradable/">
{ALTERNATES}
<meta name="robots" content="index,follow">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Pokémon GO Toolbox">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="https://pogokit.com/en/tradable/">
<meta property="og:locale" content="en_US">
<script type="application/ld+json">{ld}</script>
<link rel="stylesheet" href="../../backgrounds/style.css">
<link rel="stylesheet" href="../../tradable/style.css">
<link rel="stylesheet" href="../../css/site-i18n.css">
</head>
<body>
{header}

<main>
  <article class="page">
    <h1>Which Pokémon can’t be traded in Pokémon GO?</h1>

    <p class="lede">Almost every Pokémon can be traded, so instead of memorizing what can be traded,
    it’s easier to remember <strong>the {len(blocked)} that can’t</strong>. This page is that list,
    plus a few exceptions that people often assume can’t be traded.</p>

    <p>The list comes from the <code>isTradable</code> field that every Pokémon has in the game’s settings file
    (GAME_MASTER), not from a list kept by players, so it follows game updates automatically.
    The <a href="../../trade-list/?lang=en">Trade List Generator</a> uses the same check —
    if a Pokémon can’t be added there, it can’t be traded.</p>

    <div class="stats">
      <div><b>{len(blocked)}</b><span>can’t be traded</span></div>
      <div><b>{len(form_blocked)}</b><span>untradable in some forms</span></div>
      <div><b>{len(myth_ok)}</b><span>Mythical Pokémon you can trade</span></div>
      <div><b>{n_mons:,}</b><span>tradable (incl. forms &amp; costumes)</span></div>
    </div>

    <section>
      <h2>Pokémon that can’t be traded at all</h2>
      <p>Almost all of them are Mythical Pokémon — these are only available through Special Research
      or events, and trading is locked for all of them.{other}</p>
      <ul class="mlist">
{blocked_html}
      </ul>
    </section>

    <section>
      <h2>Exceptions: these Mythical Pokémon can be traded</h2>
      <p>“Mythical Pokémon can’t be traded” is a common misconception. In the game’s settings file,
      the Pokémon below are open for trading — if you have extras, you can use them in trades.</p>
      <ul class="mlist">
{myth_html}
      </ul>
    </section>

    <section>
      <h2>Untradable only in certain forms</h2>
      <p>These Pokémon can be traded, but their fused forms can’t. To trade one, unfuse it first.</p>
      <ul class="mlist plain">
{form_html}
      </ul>
    </section>

    <h2>How this list is determined</h2>
    <p>Every Pokémon has a set of settings in GAME_MASTER, and its <code>isTradable</code> field says directly
    whether it can be traded. This page is generated by reading that field for each Pokémon. There is no
    hand-maintained list, so it can’t go out of date because someone forgot to update it.</p>
    <p>One detail can’t be read literally, though: <strong>some forms don’t have this field at all</strong>.
    If a missing field were treated as “can’t be traded”, Zacian’s Crowned Sword form and Zamazenta’s
    Crowned Shield form would be listed by mistake — their field is missing, but another field,
    <code>isTransferable</code> (whether it can be transferred to the Professor), is on, and they can be
    traded in the game. Forms that really are locked are missing both fields.
    So the rule is: field missing but transferable → use the base form’s setting; both missing → can’t be traded.</p>
    <p class="caveat">The data follows GAME_MASTER updates and may briefly differ from what’s in the game right now.
    Pokémon that haven’t been released in Pokémon GO can’t be obtained yet, even if the settings file marks them as tradable.</p>

    <section class="next">
      <h2>Make a trade list</h2>
      <p>Once you know the Pokémon you want can be traded, use the <a href="../../trade-list/?lang=en">Trade List Generator</a>
      to put them in one image — split into “Looking For” and “For Trade” — and send it to your trade partner.
      The generator already leaves out Pokémon that can’t be traded, so you won’t end up with a list of impossible trades.
      For Stardust costs and the rules for Special Trades and Lucky Trades, see the <a href="../trade-guide/">trade guide</a>.
      All special backgrounds and the Pokémon that come with them are in the <a href="../backgrounds/">background list</a>.</p>
      <p><a class="bigcta" href="../../trade-list/?lang=en">🔴 Make a trade list</a></p>
    </section>
  </article>
</main>

<footer class="foot">
  <p>Trade restrictions are based on the game’s settings file (GAME_MASTER). This is not official data and may briefly differ from the game.</p>
  <p>Pokémon GO Toolbox is an unofficial fan-made tool and is not affiliated with Pokémon GO or Niantic.
     Pokémon and its trademarks are &copy;1995-2026 Nintendo, Creatures, GAME FREAK.</p>
  <p><a href="../">Pokémon GO Toolbox</a> · <a href="../../about/" hreflang="zh-Hant">About</a> · <a href="../../privacy/#en">Privacy</a> · <a href="../../disclaimer/" hreflang="zh-Hant">Disclaimer</a> · <a href="https://ko-fi.com/pogokit" target="_blank" rel="noopener">☕ Support on Ko-fi</a> · <a href="../../tradable/" hreflang="zh-Hant" lang="zh-Hant">繁體中文</a></p>
</footer>
<script src="../../js/ads.js" defer></script>
</body>
</html>
'''
    os.makedirs(EN_OUT_DIR, exist_ok=True)
    with open(EN_OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(page)
    print(f"已寫出 en/tradable/index.html（{os.path.getsize(EN_OUT):,} bytes）")


if __name__ == "__main__":
    build()
