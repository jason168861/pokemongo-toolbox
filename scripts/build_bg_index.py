#!/usr/bin/env python3
"""產生 backgrounds/index.html —— 活動背卡一覽。

資料來自 trade-list/data/backgrounds.local.json（交易清單用的同一份），
所以背卡編輯器（bg-editor.html）改過的東西，重跑這支就會反映到這一頁。

    python scripts/build_bg_index.py
    （或 python trade-list/apply_bg.py：先快速套用修正，再呼叫這支）

排列：依背卡的日期（bg-editor 設定的 date）分年份區塊，新的年份在前；
同一年裡嚴格照日期新→舊（只填到年或月的，排在該年／該月有完整日期的卡後面）；
日期相同時才照 bg_overrides.json 的 order（編輯器拖曳排出來的順序）。
沒填日期的卡放在最後的「其他背卡」；全部都沒填日期時就不分區。
卡名：有中文名（zh）就以中文為主、英文放在下面。

順便把首頁 index.html 裡 <span data-bg-count> 標記的背卡張數同步成同一個數字。

表格是機器產生的，但這一頁真正的價值在 PROSE 區塊的文字 ——
  資料整理過程的說明、以及對背卡的實際判斷。那些要人來寫，
  只有表格的話這一頁沒有存在的必要。
"""
import json, os, re, html, collections

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TL = os.path.join(HERE, "trade-list")
OUT_DIR = os.path.join(HERE, "backgrounds")
OUT = os.path.join(OUT_DIR, "index.html")

# 這一頁在 /backgrounds/，圖片都在 /trade-list/assets/ 底下
ASSET_PREFIX = "../trade-list/"

e = html.escape


def load():
    with open(os.path.join(TL, "data", "backgrounds.local.json"), encoding="utf-8") as f:
        bgs = json.load(f)
    with open(os.path.join(TL, "data", "pokemon.local.json"), encoding="utf-8") as f:
        mons = json.load(f)
    # 型態/造型的中文標籤。站上本來就有一份（主站的圖鑑清單），沿用它，
    # 才不會在頁面上出現 ALOLA、WCS_2026 這種原始代碼。
    labels = {}
    with open(os.path.join(HERE, "data", "pokedex_manifest.json"), encoding="utf-8") as f:
        for mon in json.load(f)["pokemon"]:
            for v in mon["variants"]:
                if not v.get("label"):
                    continue
                if v.get("form"):
                    labels.setdefault((mon["dex"], "f", v["form"]), v["label"])
                if v.get("costume"):
                    labels.setdefault((mon["dex"], "c", v["costume"]), v["label"])
    # 背卡別名（aliases.json 的 kind=bg）。交易清單的搜尋本來就吃這份，
    # 這一頁不讀的話，同樣打「舊金山」在那邊找得到、在這邊卻是 0 筆。
    alias = {}
    ap = os.path.join(TL, "data", "aliases.json")
    if os.path.exists(ap):
        with open(ap, encoding="utf-8") as f:
            for ent in json.load(f).get("entries", []):
                if ent.get("kind") != "bg":
                    continue
                for t in ent.get("targets", []):
                    alias[t] = alias.get(t, "") + " " + " ".join(ent.get("terms", []))
    # 編輯器排出來的顯示順序（bg_overrides.json 的 order）
    order = []
    op = os.path.join(TL, "data", "bg_overrides.json")
    if os.path.exists(op):
        with open(op, encoding="utf-8") as f:
            order = json.load(f).get("order") or []
    return bgs, mons, labels, alias, order


_DATE_RE = re.compile(r"^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$")


def parse_date(bg):
    """date 欄位（YYYY、YYYY-MM 或 YYYY-MM-DD）→ (年, 月, 日)；沒填或格式不對 → None。"""
    m = _DATE_RE.match(str(bg.get("date") or "").strip())
    if not m:
        return None
    return tuple(int(x) if x else 0 for x in m.groups())


MONTH_EN = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def date_label(d, lang="zh"):
    if not d:
        return ""
    y, mo, da = d
    if lang == "en":
        return (f"{MONTH_EN[mo]} {da}, {y}" if da else f"{MONTH_EN[mo]} {y}") if mo else str(y)
    return f"{y} 年" + (f" {mo} 月" if mo else "") + (f" {da} 日" if da else "")


# ---- 英文版（/en/backgrounds/）用的名稱 ----
_EN_NAMES = None


def en_name(dex, fallback):
    """寶可夢的官方英文名（trade-list/data/names/en.json，交易清單英文介面用的同一份）。"""
    global _EN_NAMES
    if _EN_NAMES is None:
        with open(os.path.join(TL, "data", "names", "en.json"), encoding="utf-8") as f:
            _EN_NAMES = json.load(f)
    n = _EN_NAMES.get(str(dex))
    return n if n and n != "--" else fallback


# 地區型態用遊戲官方英文（pogo_assets Texts：alola_pokedex_header 等）；其他造型沒有官方名稱，用代碼整理成標籤
REGION_EN = {"ALOLA": "Alolan Form", "ALOLAN": "Alolan Form", "GALARIAN": "Galarian Form",
             "HISUIAN": "Hisuian Form", "PALDEA": "Paldean Form"}
ACRONYM = {"PXP", "WCS", "GO", "TCG", "NPB", "MLB", "PVP", "GBL", "UK", "US", "NYC", "VS"}


def variant_label_en(p):
    for key in (p.get("costume"), p.get("form")):
        if not key:
            continue
        if key in REGION_EN:
            return REGION_EN[key]
        k = re.sub(r"_NOEVOLVE$", "", key)
        return " ".join(w if (w in ACRONYM or w.isdigit()) else w.capitalize() for w in k.split("_") if w)
    return ""


def zh_name(bg):
    return (bg.get("zh") or "").strip()


def sprite(mons, p):
    """依這一筆條目的 form / costume 找對應的圖。

    ⚠ 以前一律抓基本型，結果阿羅拉椰蛋樹畫成關都的、同一張卡上兩隻不同造型的
    皮卡丘長得一模一樣 —— 看起來像資料錯了，其實是這裡沒把 form/costume 傳進來。

    一覽頁一律顯示一般色（異色用旁邊的標籤表示），所以只找 shiny=False 的變體。
    對不到就退回基本型：寧可圖不夠精準，也不要整隻消失。
    """
    ent = mons.get(str(p["dex"]))
    if not ent:
        return None, None
    # 來源自帶的圖（wiki 原圖或人工指定的 sprite）最優先
    if p.get("sprite"):
        return ent.get("zh"), p["sprite"]
    form = p.get("form") or None
    costume = p.get("costume") or None
    ok = lambda v: not v.get("shiny")
    exact = [v for v in ent["variants"] if ok(v)
             and (v.get("form") or None) == form and (v.get("costume") or None) == costume]
    if not exact and costume:          # 只對到造型（form 是同義欄位時常兩邊都填）
        exact = [v for v in ent["variants"] if ok(v) and (v.get("costume") or None) == costume]
    if not exact and form:             # 只對到型態
        exact = [v for v in ent["variants"] if ok(v) and (v.get("form") or None) == form]
    if not exact:                      # 都對不到 → 基本型
        exact = [v for v in ent["variants"] if ok(v) and not v.get("costume")]
    if not exact:
        return ent.get("zh"), None
    best = next((v for v in exact if not v.get("gender")), exact[0])
    return ent.get("zh"), best.get("url")


def variant_label(labels, p):
    """型態/造型的中文標籤。manifest 沒收錄的（新造型）就把代碼整理一下當標籤，
    有標總比讓兩隻皮卡丘看起來一模一樣好。"""
    for kind, key in (("c", p.get("costume")), ("f", p.get("form"))):
        if not key:
            continue
        lab = labels.get((p["dex"], kind, key))
        if lab:
            return lab
        return key.replace("_", " ")   # 保留原本大小寫：PXP/WCS 是縮寫，.title() 會變成 Pxp
    return ""


def display_name(bg):
    """背卡名稱。有 6 張的 name 是空字串（來源資料就沒有），從檔名反推。

    "Location Background NPB 2026 Hanshin Tigers.png" → "NPB 2026 Hanshin Tigers"
    "Special Background MightAndMastery.png"          → "Might And Mastery"
    """
    name = (bg.get("name") or "").strip()
    if name:
        return name
    n = re.sub(r"\.(png|jpe?g|webp)$", "", bg["image_name"], flags=re.I)
    n = re.sub(r"^(Location|Special)\s+Background\s*", "", n, flags=re.I)
    n = re.sub(r"^GO\s+", "", n)
    n = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", n)      # MightAndMastery → Might And Mastery
    return re.sub(r"[_\s]+", " ", n).strip() or bg["image_name"]


def small(url, sub, dst):
    """原圖換成 fetch_assets.py 產生的縮圖（webp）。背卡原圖 512px PNG 平均 150KB，
    263 張全載是 40MB；縮圖只有幾 KB。沒有縮圖就用原圖。"""
    if not url:
        return None
    if url.startswith(sub):
        name = os.path.splitext(os.path.basename(url))[0] + ".webp"
        if os.path.exists(os.path.join(TL, dst, name)):
            return dst + "/" + name
    return url


def bg_img(bg, size="bgexp"):
    return small(bg.get("image_url"), "assets/bg/", "assets/" + size)


CAST = 4    # 舞台上最多站幾隻（手機 3 隻，CSS 藏第 4 隻）

# scripts/build_bg_sprites.py 產生的「裁掉留白」寶可夢圖：{原始 url: [新 url, 寬, 高]}
_SPR = None


def big(url):
    """寶可夢的裁切大圖（url, 寬, 高）。沒跑過 build_bg_sprites.py 就退回 128px 縮圖。"""
    global _SPR
    if _SPR is None:
        p = os.path.join(TL, "data", "bg_sprites.json")
        _SPR = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}
    if url in _SPR:
        return tuple(_SPR[url])
    t = small(url, "assets/img/", "assets/thumb")
    return (t, 128, 128) if t else (None, 0, 0)


def mon_img(src, w, h, alt, cls="", prefix=ASSET_PREFIX):
    c = f' class="{cls}"' if cls else ""
    return (f'<img{c} src="{e(prefix + src)}" alt="{e(alt)}" width="{w}" height="{h}" loading="lazy" decoding="async">'
            if src else "")


def scene(bg, title, sizes, prefix=ASSET_PREFIX, alt_fmt="{}背卡"):
    """背卡圖（舞台背景）：卡片用 220/384 兩種縮圖讓瀏覽器挑。"""
    a, b = bg_img(bg, "bgthumb"), bg_img(bg)
    if not b:
        return ""
    srcset = f' srcset="{e(prefix + a)} 220w, {e(prefix + b)} 384w" sizes="{sizes}"' if a and a != b else ""
    return (f'<img class="scene" src="{e(prefix + b)}"{srcset} alt="{e(alt_fmt.format(title))}" '
            f'width="384" height="384" loading="lazy" decoding="async">')


# 卡片上的文字：中文版與英文版（/en/backgrounds/）。英文用遊戲官方用語（Location／Special Background、Shiny、Dynamax…）
CARD_TXT = {
    "zh": dict(shiny="✨ 異色", none="尚無異色", dmax="極巨化", gmax="超極巨化", shadow="暗影",
               special="特殊背卡", location="地區背卡", sep="、",
               n_mon="{n} 隻寶可夢", n_ns="{n} 隻尚無異色", all="全部 {n} 隻", alt="{}背卡"),
    "en": dict(shiny="✨ Shiny", none="No shiny yet", dmax="Dynamax", gmax="Gigantamax", shadow="Shadow",
               special="Special", location="Location", sep=", ",
               n_mon="{n} Pokémon", n_ns="{n} no shiny yet", all="All {n} Pokémon", alt="{} background"),
}


def card_html(bg, mons, labels, alias, lang="zh"):
    """一張背卡＝一個小舞台：背卡插畫當背景，寶可夢站在前面（像遊戲裡的寶可夢卡）。
    完整名單收在 <details>（初始 HTML 就有，搜尋引擎讀得到；有 JS 時點卡片改開對話框）。
    lang="en" 時卡名、寶可夢名、標籤都換成英文（搜尋字串另外保留中文名，中文也搜得到）。"""
    T = CARD_TXT[lang]
    pre = ASSET_PREFIX if lang == "zh" else "../" + ASSET_PREFIX
    rows, cast, names, zh_names = [], [], [], []
    shiny_n = 0
    for p in bg["pokemon"]:
        zh, url = sprite(mons, p)
        if not zh:
            continue
        # 同一張卡上可能有同一隻的多個造型（皮卡丘 PXP_2026 / WCS_2026），
        # 不標出來的話會變成兩筆看起來一模一樣的東西
        if lang == "zh":
            vlab = variant_label(labels, p)
            disp = f"{zh}（{vlab}）" if vlab else zh
        else:
            vlab = variant_label_en(p)
            nm = en_name(p["dex"], zh)
            disp = f"{nm} ({vlab})" if vlab else nm
            zh_names.append(zh)
        names.append(disp)
        # 名單裡每隻都標異色狀態：只標例外（尚無異色）的話，全部有異色的卡
        # 看起來跟沒資料一樣，使用者反映看不出哪些有異色。其他特殊型態照標
        tags = []
        if p.get("shiny"):
            shiny_n += 1
            tags.append(f'<span class="tag tag-shiny">{T["shiny"]}</span>')
        else:
            tags.append(f'<span class="tag tag-none">{T["none"]}</span>')
        if p.get("dynamax"):
            tags.append(f'<span class="tag">{T["dmax"]}</span>')
        if p.get("gmax"):
            tags.append(f'<span class="tag">{T["gmax"]}</span>')
        if p.get("shadow"):
            tags.append(f'<span class="tag">{T["shadow"]}</span>')
        src, w, h = big(url) if url else (None, 0, 0)
        key = f'{p["dex"]}|{p.get("form") or ""}|{p.get("costume") or ""}|{url or ""}'
        rows.append(f'<li data-k="{e(key)}" data-d="{p["dex"]}" data-s="{1 if p.get("shiny") else 0}">'
                    f'{mon_img(src, w, h, disp, prefix=pre) or "<span class=noimg>—</span>"}'
                    f'<span class="mon-name">{e(disp)}</span>'
                    f'<span class="tags">{"".join(tags)}</span></li>')
        if len(cast) < CAST and src:
            cast.append(mon_img(src, w, h, "", prefix=pre))

    n = len(rows)
    kind = T["special"] if bg["type"] == "special" else T["location"]
    en = display_name(bg)
    if lang == "zh":
        title = zh_name(bg) or en
        sub = en if zh_name(bg) and zh_name(bg) != en else ""
    else:
        title, sub = en, ""
    d = parse_date(bg)
    noshiny = n - shiny_n
    c = min(len(cast), CAST)
    plus = (f'<span class="plus" data-d="+{n - CAST}" data-m="+{n - 3}"></span>' if n > CAST else
            f'<span class="plus m-only" data-m="+{n - 3}"></span>' if n > 3 else "")
    # 搜尋用的字串:名稱 + 全部寶可夢中文名,一次比對就好
    # 搜尋比對：中英文卡名、來源原名（aka）、檔名、年份、別名（國家／城市／舊名）、寶可夢名
    # —— 跟交換清單的 hitBg() 同一組欄位，兩邊搜同一個字結果要一致
    hay = " ".join([title, sub, kind, str(d[0]) if d else "", alias.get(bg["image_name"], ""),
                    bg.get("aka", ""), bg["image_name"]] + names
                   + ([zh_name(bg)] + zh_names if lang == "en" else []))
    dl = date_label(d, lang)
    sub_html = f'<p class="en" lang="en">{e(sub)}</p>' if sub else ''
    return f'''      <article class="bgcard" data-kind="{bg['type']}" data-noshiny="{1 if noshiny else 0}" data-q="{e(hay.lower())}"{f' data-date="{e(dl)}"' if dl else ''}>
        <div class="stage">{scene(bg, title, "(max-width: 600px) 48vw, 280px", pre, T["alt"])}<div class="cast c{c}" aria-hidden="true">{"".join(cast)}</div><span class="kind kind-{bg['type']}">{kind}</span>{plus}</div>
        <div class="bgbody" data-kind-label="{kind}">
          <h3>{e(title)}</h3>{sub_html}
          <p class="meta">{f'<span class="dt">{e(dl)}</span>' if dl else ''}<span>{T["n_mon"].format(n=n)}</span>{f'<span class="ns">{T["n_ns"].format(n=noshiny)}</span>' if noshiny else ''}</p>
          <p class="who">{e(T["sep"].join(names))}</p>
          <details class="more"><summary>{T["all"].format(n=n)}</summary><ul class="mons">{"".join(rows)}</ul></details>
        </div>
      </article>'''


# ---------------------------------------------------------------------------
# 頁面文字。這裡才是這一頁的價值所在,底下的表格只是佐證。
#
# 待補（寫在這裡，不要寫成 HTML 註解 —— 那會出現在檢視原始碼裡）：
#   PROSE_TOP   開頭再加一段實際判斷:哪幾張背卡難拿、哪些很常見、
#               交換時大家最在意哪幾張、哪些背卡的異色值得追。
#   PROSE_NOTES 補上實際遇過的錯誤案例,或某張背卡為什麼特別難確認。
# ---------------------------------------------------------------------------
PROSE_LEDE = """
      <p class="lede">在 Pokémon GO 的特定活動或特定地點抓到的寶可夢，卡片背景會帶有專屬圖案，
      玩家習慣叫它「背卡」。背景會跟著這隻寶可夢一起保留，交換之後也還在 ——
      所以對收藏的人來說，同一隻寶可夢配上不同背卡，是完全不同的東西。</p>
"""

PROSE_TOP = """
      <p class="intro">這一頁整理了目前已知的 <strong>{total} 張背卡</strong>（{loc} 張地區背卡、{spe} 張特殊背卡），
      以及每張背卡上會出現哪些寶可夢、其中哪些有異色。
      資料跟<a href="../trade-list/">交易清單產生器</a>共用同一份，
      在這裡看到的組合都可以直接拿去做成交換清單圖片。</p>

"""

PROSE_NOTES = """
      <h3>這份清單是怎麼整理出來的</h3>

      <p>背卡沒有官方公開的完整列表，這份資料是從社群維基彙整後、再逐張人工核對過的。
      過程中修掉了幾類原始資料本來就有的問題，也是為什麼這份清單跟直接抄來的不一樣：</p>

      <ul class="notes">
        <li><strong>進化型漏列。</strong>原始資料常常只寫初階進化。但異色與背卡在進化後會保留，
            所以初階有異色背卡的話，牠的進化型也應該列得出來。這批是照進化鏈補回去的。</li>
        <li><strong>重複的背卡。</strong>資料來自兩個來源，同一張背卡會出現兩次、名稱還不一樣。
            這些用圖片比對找出來後合併掉了。</li>
        <li><strong>裝扮寶可夢的異色圖用錯。</strong>有些造型寶可夢的異色沿用了一般版的圖，
            這類逐一改成正確的圖檔。</li>
        <li><strong>不能交換的寶可夢。</strong>照遊戲資料裡的可交換旗標過濾掉，
            列出來卻換不到只會浪費時間。</li>
      </ul>

      <p class="caveat">即使如此，這份清單還是可能有漏或有錯 —— 背卡會隨活動不斷新增，
      而且部分舊活動的資料本來就不完整。發現問題歡迎告訴我。</p>

"""


def arrange(bgs, order):
    """分成年份區塊：[(區塊 id, 標題, [背卡…]), …]，新的年份在前、沒日期的在最後。
    同一區塊內：依日期新→舊；日期相同時 order 有列到的照 order，
    其餘依來源順序新→舊（來源資料大致是舊的在前，新卡接在後面）。
    bg-editor.html 的 sortCards() 用同一套規則，改一邊要同步另一邊。"""
    pos = {n: i for i, n in enumerate(order)}
    src = {b["image_name"]: i for i, b in enumerate(bgs)}
    def key(b):
        d = parse_date(b) or (0, 0, 0)
        return (tuple(-x for x in d), pos.get(b["image_name"], len(pos)), -src[b["image_name"]])
    by_year = collections.defaultdict(list)
    for b in bgs:
        d = parse_date(b)
        by_year[d[0] if d else None].append(b)
    years = sorted((y for y in by_year if y is not None), reverse=True)
    if not years:   # 還沒有任何卡填日期 → 不分區
        return [("y-all", "", sorted(bgs, key=key))]
    out = [(f"y{y}", f"{y} 年", sorted(by_year[y], key=key)) for y in years]
    if by_year.get(None):
        out.append(("y-other", "其他背卡", sorted(by_year[None], key=key)))
    return out


def group_label_en(gid):
    return "Other backgrounds" if gid == "y-other" else gid[1:]


def group_html(g, mons, labels, alias, titled, lang="zh"):
    gid, label, items = g
    if lang == "en":
        label, unit = group_label_en(gid), f"{len(items)} backgrounds"
    else:
        unit = f"{len(items)} 張"
    head = (f'<h2 class="yh">{e(label)}<span>{unit}</span></h2>' if titled else "")
    body = "\n".join(card_html(b, mons, labels, alias, lang) for b in items)
    return f'''      <section class="ygroup" id="{gid}">{head}
        <div class="ygrid">
{body}
        </div>
      </section>'''


def build():
    bgs, mons, labels, alias, order = load()
    groups = arrange(bgs, order)
    bgs = [b for _, _, items in groups for b in items]
    n_loc = sum(1 for b in bgs if b["type"] == "location")
    n_spe = len(bgs) - n_loc
    n_combo = sum(len(b["pokemon"]) for b in bgs)
    # 來源資料本身就是一份異色供應表,99% 的組合都標了異色 ——
    # 所以「有異色」沒有資訊量,「還沒有異色」的例外才是使用者真正想知道的。
    n_noshiny = sum(1 for b in bgs for p in b["pokemon"] if not p.get("shiny"))

    cards = "\n".join(group_html(g, mons, labels, alias, len(groups) > 1) for g in groups)
    year_nav = ("".join(f'<a href="#{gid}">{e(lab)}</a>' for gid, lab, _ in groups)
                if len(groups) > 1 else "")
    # 主視覺：三張背卡疊成一手牌，最前面那張站著牠的寶可夢（寶可夢最多的特殊背卡，畫面最豐富）
    # 每張挑不同的領頭寶可夢，避免三張都是同一隻（隊伍背卡的第一隻都是妙蛙種子）
    pick, seen = [], set()
    for b in sorted((b for b in bgs if b["type"] == "special" and bg_img(b) and 3 <= len(b["pokemon"]) <= 60),
                    key=lambda b: -len(b["pokemon"])):
        lead = b["pokemon"][0]["dex"]
        if lead not in seen:
            seen.add(lead)
            pick.append(b)
        if len(pick) == 3:
            break
    fan = []
    for i, b in enumerate(pick):
        ims = []
        for p in b["pokemon"]:
            zh, url = sprite(mons, p)
            src, w, h = big(url) if url else (None, 0, 0)
            if src and len(ims) < (3 if i == 0 else 1):
                ims.append(f'<img src="{e(ASSET_PREFIX + src)}" alt="" width="{w}" height="{h}" decoding="async">')
        fan.append(f'<div class="fan f{i}"><img class="scene" src="{e(ASSET_PREFIX + bg_img(b))}" alt="" width="384" height="384" decoding="async">'
                   f'<div class="cast c{len(ims)}">{"".join(ims)}</div><span class="fan-t">{e(zh_name(b) or display_name(b))}</span></div>')
    showcase = "".join(reversed(fan))   # 最前面那張最後畫，疊在最上面
    n_mon = len(set(re.findall(r'<li data-k="([^"]*)"', cards)))   # 跟 filter.js 一樣以 data-k 計算（同造型不同圖也分開）
    desc =(f"Pokémon GO 活動背卡完整一覽:{len(bgs)} 張背卡（{n_loc} 張地區、{n_spe} 張特殊），"
            f"列出每張背卡會出現哪些寶可夢、哪些有異色，並可直接做成交換清單。")

    ld = json.dumps({
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": "Pokémon GO 活動背卡一覽",
        "description": desc,
        "inLanguage": "zh-Hant",
        "mainEntityOfPage": "https://pogokit.com/backgrounds/",
    }, ensure_ascii=False)

    years_html = (f'''
        <nav class="years" id="years" aria-label="依年份跳轉">{year_nav}</nav>''' if year_nav else "")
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
<title>Pokémon GO 活動背卡一覽 — {len(bgs)} 張背卡與異色對照｜Pokémon Go 工具箱</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="https://pogokit.com/backgrounds/">
{ALTERNATES}
<meta name="robots" content="index,follow">
<meta property="og:type" content="article">
<meta property="og:title" content="Pokémon GO 活動背卡一覽 — {len(bgs)} 張背卡與異色對照">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="https://pogokit.com/backgrounds/">
<script type="application/ld+json">{ld}</script>
<link rel="stylesheet" href="style.css">
<script>document.documentElement.classList.add("js");try{{var s=localStorage.getItem("bgSize");if(/^(l|s|list)$/.test(s))document.documentElement.setAttribute("data-bgsize",s)}}catch(e){{}}</script>
</head>
<body>
<header class="topbar">
  <a class="home" href="../"><span class="logo" aria-hidden="true">🧰</span><span>Pokémon Go 工具箱</span></a>
  <nav class="tnav" aria-label="相關工具">
    <a href="../tradable/">不可交換清單</a>
    <a href="../stardust/">星沙攻略</a>
  </nav>
  <a class="cta" href="../trade-list/">做交換清單</a>
</header>

<main>
  <article class="page">
    <section class="hero">
      <div class="hero-text">
        <p class="eyebrow">背卡圖鑑</p>
        <h1>Pokémon GO 活動背卡一覽</h1>
{PROSE_LEDE}
        <ul class="chips">
          <li><b>{len(bgs)}</b> 張背卡</li>
          <li><b>{n_loc}</b> 地區</li>
          <li><b>{n_spe}</b> 特殊</li>
          <li><b>{n_combo:,}</b> 種組合</li>
        </ul>
      </div>
      <div class="showcase" aria-hidden="true">{showcase}</div>
    </section>

    <section class="listing" id="all">
      <div class="controls">
        <div class="views" role="tablist" aria-label="檢視方式">
          <button class="v on" role="tab" aria-selected="true" data-v="bg">🖼️ 背卡 <span>{len(bgs)}</span></button>
          <button class="v" role="tab" aria-selected="false" data-v="mon">⚡ 寶可夢 <span>{n_mon}</span></button>
        </div>
        <label class="search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <input id="q" type="search" placeholder="搜尋背卡或寶可夢（中英日韓都可以）" autocomplete="off" aria-label="搜尋背卡名稱或寶可夢">
        </label>
        <div class="filters" role="group" aria-label="篩選">
          <button class="f on" data-f="all" aria-pressed="true">全部</button>
          <button class="f" data-f="special" aria-pressed="false">特殊</button>
          <button class="f" data-f="location" aria-pressed="false">地區</button>
          <button class="f" data-f="noshiny" aria-pressed="false">尚無異色</button>
        </div>{years_html}
      </div>
      <div class="bar">
        <p class="count" id="count" aria-live="polite"></p>
        <div class="sizes" role="group" aria-label="顯示方式">
          <button class="sz" type="button" data-s="l" aria-pressed="false" title="大圖示"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="16" height="16" rx="3"/></svg><span>大圖示</span></button>
          <button class="sz on" type="button" data-s="m" aria-pressed="true" title="中圖示"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="7" height="7" rx="2"/><rect x="11" y="2" width="7" height="7" rx="2"/><rect x="2" y="11" width="7" height="7" rx="2"/><rect x="11" y="11" width="7" height="7" rx="2"/></svg><span>中圖示</span></button>
          <button class="sz" type="button" data-s="s" aria-pressed="false" title="小圖示"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="4" height="4" rx="1"/><rect x="8" y="2" width="4" height="4" rx="1"/><rect x="14" y="2" width="4" height="4" rx="1"/><rect x="2" y="8" width="4" height="4" rx="1"/><rect x="8" y="8" width="4" height="4" rx="1"/><rect x="14" y="8" width="4" height="4" rx="1"/><rect x="2" y="14" width="4" height="4" rx="1"/><rect x="8" y="14" width="4" height="4" rx="1"/><rect x="14" y="14" width="4" height="4" rx="1"/></svg><span>小圖示</span></button>
          <button class="sz" type="button" data-s="list" aria-pressed="false" title="清單"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="3" width="4" height="4" rx="1"/><rect x="8" y="4" width="10" height="2" rx="1"/><rect x="2" y="9" width="4" height="4" rx="1"/><rect x="8" y="10" width="10" height="2" rx="1"/><rect x="2" y="15" width="4" height="3" rx="1"/><rect x="8" y="15.5" width="10" height="2" rx="1"/></svg><span>清單</span></button>
        </div>
      </div>
      <div class="grid" id="grid">
{cards}
      </div>
      <div class="mgrid" id="mgrid" hidden></div>
      <p class="empty" id="empty" hidden>找不到符合的結果。換個關鍵字，或改用簡短的寶可夢名稱試試。</p>
    </section>

    <section class="notes-sec">
      <h2>關於這份背卡清單</h2>
{PROSE_TOP.format(total=len(bgs), loc=n_loc, spe=n_spe)}
{PROSE_NOTES}
    </section>

    <section class="next">
      <div>
        <h2>把想要的背卡做成交換清單</h2>
        <p>找到想收的組合之後，可以直接到<a href="../trade-list/">交易清單產生器</a>把它們挑起來，
        分成「我想要的」和「我能提供的」，一鍵匯出成一張圖片貼給對方 ——
        不用一隻一隻打字說明，對方也不會看錯。</p>
      </div>
      <p><a class="bigcta" href="../trade-list/">開始製作交換清單 →</a></p>
    </section>
  </article>
</main>

<dialog class="sheet" id="sheet" aria-labelledby="sheet-title">
  <div class="sheet-stage" id="sheet-stage"></div>
  <button class="sheet-x" type="button" aria-label="關閉">✕</button>
  <div class="sheet-body" tabindex="-1">
    <p class="sheet-kind" id="sheet-kind"></p>
    <h3 id="sheet-title"></h3>
    <p class="sheet-meta" id="sheet-meta"></p>
    <div id="sheet-list"></div>
  </div>
  <div class="sheet-foot"><a class="bigcta" href="../trade-list/">做成交換清單 →</a></div>
</dialog>

<footer class="foot">
  <p>資料整理自社群維基並經人工核對，非官方資料，可能有誤或未即時更新。</p>
  <p>本站為非官方同人工具，與 Pokémon GO／Niantic 無隸屬關係。
     Pokémon 及其商標為 &copy;1995-2026 Nintendo, Creatures, GAME FREAK 所有。</p>
  <p><a href="../about/">關於本站</a> · <a href="../contact/">聯絡我們</a> · <a href="../privacy/">隱私權政策</a> · <a href="../disclaimer/">免責聲明</a> · <a href="../">回工具箱</a></p>
</footer>

<script src="filter.js" defer></script>
<script src="../js/ads.js" defer></script>
</body>
</html>
'''
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(page)

    print(f"已寫出 backgrounds/index.html（{os.path.getsize(OUT):,} bytes）")
    print(f"  背卡 {len(bgs)} 張:地區 {n_loc}、特殊 {n_spe}")
    print(f"  寶可夢組合 {n_combo:,} 個,其中 {n_noshiny} 個目前沒有異色")
    miss = sum(1 for b in bgs for p in b["pokemon"] if not sprite(mons, p)[1])
    if miss:
        print(f"  ⚠ 有 {miss} 個寶可夢找不到圖示（會顯示成 —）")
    print("  ⚠ 別忘了補 PROSE_TOP / PROSE_NOTES 裡標「請補上」的段落 —— 那才是這頁的價值")
    build_en(groups, bgs, mons, labels, alias, n_loc, n_spe, n_combo, n_mon, pick)
    sync_home_count(len(bgs))


ALTERNATES = ('<link rel="alternate" hreflang="zh-Hant" href="https://pogokit.com/backgrounds/">\n'
              '<link rel="alternate" hreflang="en" href="https://pogokit.com/en/backgrounds/">\n'
              '<link rel="alternate" hreflang="x-default" href="https://pogokit.com/en/backgrounds/">')

# 英文版的說明文字：照中文版 PROSE_* 改寫，不加中文版沒有的說法（中文的「背卡」俗稱那句不翻）
PROSE_LEDE_EN = """
      <p class="lede">Pokémon caught at certain events or in certain places in Pokémon GO come with a special card background.
      The background stays with that Pokémon, even after a trade —
      so for collectors, the same Pokémon with a different background is a completely different thing.</p>
"""

PROSE_TOP_EN = """
      <p class="intro">This page lists the <strong>{total} backgrounds</strong> known so far ({loc} Location Backgrounds and {spe} Special Backgrounds),
      which Pokémon can appear with each one, and which of them can be shiny.
      The data is the same as the <a href="../../trade-list/?lang=en">Trade List Generator</a>’s,
      so any combination you see here can go straight into a trade list image.</p>

"""

PROSE_NOTES_EN = """
      <h3>How this list was put together</h3>

      <p>There is no official complete list of backgrounds. This data was compiled from community wikis and then checked card by card by hand.
      Along the way, a few kinds of problems in the source data were fixed, which is why this list differs from a straight copy:</p>

      <ul class="notes">
        <li><strong>Missing evolutions.</strong> Source data often lists only the first stage. But shiny status and backgrounds are kept when a Pokémon evolves,
            so if a first stage can have a shiny background, its evolutions should be listed too. These were added back along the evolution chain.</li>
        <li><strong>Duplicate backgrounds.</strong> The data comes from two sources, so the same background could appear twice under different names.
            These were found by comparing images and merged.</li>
        <li><strong>Wrong shiny images for costumed Pokémon.</strong> Some costumed Pokémon used the regular version’s image for their shiny.
            These were replaced with the correct images one by one.</li>
        <li><strong>Pokémon that can’t be traded.</strong> These are filtered out using the tradable flag in the game data —
            listing Pokémon you can’t get in a trade would only waste your time.</li>
      </ul>

      <p class="caveat">Even so, this list may still have gaps or mistakes — new backgrounds keep arriving with events,
      and the data for some older events was incomplete to begin with. If you spot a problem, please let us know.</p>

"""


def build_en(groups, bgs, mons, labels, alias, n_loc, n_spe, n_combo, n_mon, pick):
    """英文版 /en/backgrounds/：同一份背卡資料與排列，卡名用來源的英文名、寶可夢用官方英文名。
    互動共用 backgrounds/filter.js（依 <html lang> 換介面文字）。表頭沿用中文版的 .topbar 版型
    （篩選列黏在固定高度的表頭下方），廣告載入與中文版相同（head 的 adsbygoogle + 頁尾 ads.js）。"""
    pre = "../" + ASSET_PREFIX
    cards = "\n".join(group_html(g, mons, labels, alias, len(groups) > 1, "en") for g in groups)
    year_nav = ("".join(f'<a href="#{gid}">{e(group_label_en(gid))}</a>' for gid, _, _ in groups)
                if len(groups) > 1 else "")
    fan = []
    for i, b in enumerate(pick):
        ims = []
        for p in b["pokemon"]:
            zh, url = sprite(mons, p)
            src, w, h = big(url) if url else (None, 0, 0)
            if src and len(ims) < (3 if i == 0 else 1):
                ims.append(f'<img src="{e(pre + src)}" alt="" width="{w}" height="{h}" decoding="async">')
        fan.append(f'<div class="fan f{i}"><img class="scene" src="{e(pre + bg_img(b))}" alt="" width="384" height="384" decoding="async">'
                   f'<div class="cast c{len(ims)}">{"".join(ims)}</div><span class="fan-t">{e(display_name(b))}</span></div>')
    showcase = "".join(reversed(fan))
    desc = (f"Every Pokémon GO background in one list: {len(bgs)} backgrounds ({n_loc} Location, {n_spe} Special), "
            f"which Pokémon appear with each one, which can be shiny — and turn them into a trade list.")
    title = f"Pokémon GO Backgrounds List — All {len(bgs)} Location & Special Backgrounds with Shiny Info"
    ld = json.dumps({
        "@context": "https://schema.org", "@type": "Article",
        "headline": "Pokémon GO backgrounds list", "description": desc, "inLanguage": "en",
        "mainEntityOfPage": "https://pogokit.com/en/backgrounds/",
    }, ensure_ascii=False).replace("</", "<\\/")
    years_html = (f'''
        <nav class="years" id="years" aria-label="Jump to year">{year_nav}</nav>''' if year_nav else "")
    page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8866689605007086" crossorigin="anonymous"></script>
<script src="../../js/zh-search.js"></script>
<script src="../../js/analytics.js"></script>
<script src="../../config.js"></script>
<script src="../../js/pageview-counter.js" defer></script>
<link rel="icon" type="image/png" sizes="192x192" href="../../img/masterball.png">
<title>{e(title)} | Pokémon GO Toolbox</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="https://pogokit.com/en/backgrounds/">
{ALTERNATES}
<meta name="robots" content="index,follow">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Pokémon GO Toolbox">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="https://pogokit.com/en/backgrounds/">
<meta property="og:locale" content="en_US">
<script type="application/ld+json">{ld}</script>
<link rel="stylesheet" href="../../backgrounds/style.css">
<script>document.documentElement.classList.add("js");try{{var s=localStorage.getItem("bgSize");if(/^(l|s|list)$/.test(s))document.documentElement.setAttribute("data-bgsize",s)}}catch(e){{}}</script>
</head>
<body>
<header class="topbar">
  <a class="home" href="../"><span class="logo" aria-hidden="true">🧰</span><span>Pokémon GO Toolbox</span></a>
  <nav class="tnav" aria-label="Related tools">
    <a href="../tradable/">Can’t be traded</a>
    <a href="../trade-guide/">Trade guide</a>
    <a href="../../backgrounds/" hreflang="zh-Hant" lang="zh-Hant">中文</a>
  </nav>
  <a class="cta" href="../../trade-list/?lang=en">Make a trade list</a>
</header>

<main>
  <article class="page">
    <section class="hero">
      <div class="hero-text">
        <p class="eyebrow">Background collection</p>
        <h1>Pokémon GO Backgrounds List</h1>
{PROSE_LEDE_EN}
        <ul class="chips">
          <li><b>{len(bgs)}</b> backgrounds</li>
          <li><b>{n_loc}</b> Location</li>
          <li><b>{n_spe}</b> Special</li>
          <li><b>{n_combo:,}</b> combinations</li>
        </ul>
      </div>
      <div class="showcase" aria-hidden="true">{showcase}</div>
    </section>

    <section class="listing" id="all">
      <div class="controls">
        <div class="views" role="tablist" aria-label="View">
          <button class="v on" role="tab" aria-selected="true" data-v="bg">🖼️ Backgrounds <span>{len(bgs)}</span></button>
          <button class="v" role="tab" aria-selected="false" data-v="mon">⚡ Pokémon <span>{n_mon}</span></button>
        </div>
        <label class="search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <input id="q" type="search" placeholder="Search backgrounds or Pokémon (any language)" autocomplete="off" aria-label="Search backgrounds or Pokémon">
        </label>
        <div class="filters" role="group" aria-label="Filter">
          <button class="f on" data-f="all" aria-pressed="true">All</button>
          <button class="f" data-f="special" aria-pressed="false">Special</button>
          <button class="f" data-f="location" aria-pressed="false">Location</button>
          <button class="f" data-f="noshiny" aria-pressed="false">No shiny</button>
        </div>{years_html}
      </div>
      <div class="bar">
        <p class="count" id="count" aria-live="polite"></p>
        <div class="sizes" role="group" aria-label="Display size">
          <button class="sz" type="button" data-s="l" aria-pressed="false" title="Large"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="16" height="16" rx="3"/></svg><span>Large</span></button>
          <button class="sz on" type="button" data-s="m" aria-pressed="true" title="Medium"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="7" height="7" rx="2"/><rect x="11" y="2" width="7" height="7" rx="2"/><rect x="2" y="11" width="7" height="7" rx="2"/><rect x="11" y="11" width="7" height="7" rx="2"/></svg><span>Medium</span></button>
          <button class="sz" type="button" data-s="s" aria-pressed="false" title="Small"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="4" height="4" rx="1"/><rect x="8" y="2" width="4" height="4" rx="1"/><rect x="14" y="2" width="4" height="4" rx="1"/><rect x="2" y="8" width="4" height="4" rx="1"/><rect x="8" y="8" width="4" height="4" rx="1"/><rect x="14" y="8" width="4" height="4" rx="1"/><rect x="2" y="14" width="4" height="4" rx="1"/><rect x="8" y="14" width="4" height="4" rx="1"/><rect x="14" y="14" width="4" height="4" rx="1"/></svg><span>Small</span></button>
          <button class="sz" type="button" data-s="list" aria-pressed="false" title="List"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="3" width="4" height="4" rx="1"/><rect x="8" y="4" width="10" height="2" rx="1"/><rect x="2" y="9" width="4" height="4" rx="1"/><rect x="8" y="10" width="10" height="2" rx="1"/><rect x="2" y="15" width="4" height="3" rx="1"/><rect x="8" y="15.5" width="10" height="2" rx="1"/></svg><span>List</span></button>
        </div>
      </div>
      <div class="grid" id="grid">
{cards}
      </div>
      <div class="mgrid" id="mgrid" hidden></div>
      <p class="empty" id="empty" hidden>No results. Try another keyword or a shorter Pokémon name.</p>
    </section>

    <section class="notes-sec">
      <h2>About this background list</h2>
{PROSE_TOP_EN.format(total=len(bgs), loc=n_loc, spe=n_spe)}
{PROSE_NOTES_EN}
    </section>

    <section class="next">
      <div>
        <h2>Turn the backgrounds you want into a trade list</h2>
        <p>Once you find combinations you want, pick them in the <a href="../../trade-list/?lang=en">Trade List Generator</a>,
        split them into “Looking For” and “For Trade”, and export one image to send —
        no need to type them out one by one, and nothing gets misread.
        Before you trade, check <a href="../tradable/">which Pokémon can’t be traded</a> and the <a href="../trade-guide/">Stardust costs</a>.</p>
      </div>
      <p><a class="bigcta" href="../../trade-list/?lang=en">Start a trade list →</a></p>
    </section>
  </article>
</main>

<dialog class="sheet" id="sheet" aria-labelledby="sheet-title">
  <div class="sheet-stage" id="sheet-stage"></div>
  <button class="sheet-x" type="button" aria-label="Close">✕</button>
  <div class="sheet-body" tabindex="-1">
    <p class="sheet-kind" id="sheet-kind"></p>
    <h3 id="sheet-title"></h3>
    <p class="sheet-meta" id="sheet-meta"></p>
    <div id="sheet-list"></div>
  </div>
  <div class="sheet-foot"><a class="bigcta" href="../../trade-list/?lang=en">Make a trade list →</a></div>
</dialog>

<footer class="foot">
  <p>Compiled from community wikis and checked by hand. This is not official data and may contain errors or be out of date.</p>
  <p>Pokémon GO Toolbox is an unofficial fan-made tool and is not affiliated with Pokémon GO or Niantic.
     Pokémon and its trademarks are &copy;1995-2026 Nintendo, Creatures, GAME FREAK.</p>
  <p><a href="../">Pokémon GO Toolbox</a> · <a href="../../about/" hreflang="zh-Hant">About</a> · <a href="../../privacy/#en">Privacy</a> · <a href="../../disclaimer/" hreflang="zh-Hant">Disclaimer</a> · <a href="https://ko-fi.com/pogokit" target="_blank" rel="noopener">☕ Support on Ko-fi</a> · <a href="../../backgrounds/" hreflang="zh-Hant" lang="zh-Hant">繁體中文</a></p>
</footer>

<script src="../../backgrounds/filter.js" defer></script>
<script src="../../js/ads.js" defer></script>
</body>
</html>
'''
    out = os.path.join(HERE, "en", "backgrounds", "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write(page)
    print(f"已寫出 en/backgrounds/index.html（{os.path.getsize(out):,} bytes）")


# 首頁（index.html）的背卡卡片和介紹段落也寫了背卡張數，用 <span data-bg-count> 標記。
# 首頁是手寫的，這裡只換標記裡的數字，其他內容一律不動。
HOME = os.path.join(HERE, "index.html")
HOME_COUNT_RE = re.compile(r"(<span data-bg-count>)\d+(</span>)")


def sync_home_count(n):
    with open(HOME, encoding="utf-8", newline="") as f:
        src = f.read()
    new, hits = HOME_COUNT_RE.subn(rf"\g<1>{n}\g<2>", src)
    if not hits:
        print("  ⚠ index.html 找不到 <span data-bg-count>，首頁的背卡張數沒有同步")
        return
    if new != src:
        with open(HOME, "w", encoding="utf-8", newline="") as f:
            f.write(new)
        print(f"  已把 index.html 的背卡張數（{hits} 處）同步為 {n}")
    else:
        print(f"  index.html 的背卡張數（{hits} 處）已經是 {n}")


if __name__ == "__main__":
    build()
