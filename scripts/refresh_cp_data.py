#!/usr/bin/env python3
"""從 Pokémon GO 官方資料重新整理 data/precomputed_pokemon_cp.js。

一次處理三件事，全部只靠網路來源，**不需要本機的 pogo_assets clone**，所以可以掛在 CI 上跑：
  1. CP 與基礎數值  ← GAME_MASTER（Niantic 調平衡時會自動跟上）
  2. 中文名稱        ← 遊戲 APK 的 i18n_chinesetraditional
  3. 圖片            ← PokeMiners 的 GO 官方 256×256 圖示（取代原本的 PokeAPI 2D sprite）

## 每一列是怎麼認出「牠是哪一隻的哪個形態」的

第一次跑用 **CP 反查**:同一個 dex 底下，找 cp15/cp20/cp25 三個值都吻合的那組基礎數值。
認出來之後把 GAME_MASTER 的 templateId 寫進 `gm` 欄位，之後就直接用它對照。
這件事很重要 —— 一旦 Niantic 調整了某隻的基礎數值，舊的 CP 就再也對不上，
只靠 CP 反查會整列失聯；有 `gm` 就不會，而且才有辦法把「數值變了」報出來。

## 名稱改變時的舊連結

`?mon=<名稱>` 是拿名稱當網址的，改名等於換網址。改到的列會把舊名留在 `alt` 欄位，
前端搜尋也會比對 `alt`，這樣既有的連結與已被 Google 收錄的網址不會失效。

用法:python scripts/refresh_cp_data.py [--dry-run]
"""
import argparse, ast, json, math, os, re, sys, urllib.request

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "precomputed_pokemon_cp.js")
GM_URL = "https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json"
# pogo_assets 有兩份:PokeMiners 是上游；JabLuszko 是主要上傳者自己的 fork，
# 新圖先進 fork、再發 PR 給上游(2026-10 之後上游一直沒合併，新的超級進化與造型圖只有 fork 有)。
# 圖示網址:上游有的檔案照舊用上游網址，上游還沒有的才用 fork ——
# 這樣既有的 imageUrl 一個字都不變(sitemap-cp 的 lastmod 依 imageUrl 算指紋，整批換網址會讓 1000 多頁一起「更新」)。
ASSET_REPOS = ("PokeMiners/pogo_assets", "JabLuszko/pogo_assets")   # 前面的優先
I18N_URLS = [f"https://raw.githubusercontent.com/{r}/master/Texts/Latest%20APK/JSON/i18n_chinesetraditional.json"
             for r in reversed(ASSET_REPOS)]                            # 文字先讀 fork(較新)，失敗再讀上游
SPRITE_DIR = "Images/Pokemon - 256x256/Addressable Assets"
MAX_LEVEL, BEST_BUDDY_LEVEL = 50, 51
# 只拿來判斷「遊戲裡是否已推出」與 APK 還沒有的新物種中文名（generate_pokemon_data.py 也用同一份）
PVP_GM_URL = "https://pvpoketw.com/data/gamemaster.json"


def sprite_base(repo):
    return f"https://raw.githubusercontent.com/{repo}/master/Images/Pokemon%20-%20256x256/Addressable%20Assets/"


# 地區形態一律用「XX形態」，與既有列（卡蒂狗 (洗翠形態)）一致。帕底亞肯泰羅三種流派數值相同，只會補一列。
REGION_ZH = {"ALOLA": "阿羅拉", "GALARIAN": "伽勒爾", "HISUIAN": "洗翠", "PALDEA": "帕底亞"}

# 遊戲 APK 自己就沒有中文的形態，只能自己補。
# 這幾個是人工翻的，跟官方用語若有出入請直接改這裡（改完重跑就會生效）。
FORM_ZH_OVERRIDE = {
    "MEWTWO_A": "鎧甲",
    "DARMANITAN_ZEN": "達摩模式",
    "DARMANITAN_GALARIAN_STANDARD": "伽勒爾標準模式",
    "DARMANITAN_GALARIAN_ZEN": "伽勒爾達摩模式",
    "ZYGARDE_COMPLETE": "完全體",
    "EISCUE_ICE": "冰塊臉",
    "EISCUE_NOICE": "呆呆臉",
    "ETERNATUS_ETERNAMAX": "無極巨化",
    "CALYREX_ICE_RIDER": "白馬騎乘",
    "CALYREX_SHADOW_RIDER": "黑馬騎乘",
}
# 原始資料是用「基礎數值」去重的，所以**數值相同的另一個形態會整個消失**。
# 焰白酋雷姆就是這樣不見的:牠跟闇黑酋雷姆同為 310/183/245，被當成同一筆。
# 這裡明列要額外補回來的形態(templateId → 顯示名稱)，缺的話會自動補進去。
#
# 只補「玩家真的會分開查」的形態。同樣被去重掉的還有未知圖騰 A~Z、晃晃斑 00~19、
# 彩粉蝶 20 種花紋、阿爾宙斯/銀伴戰獸的屬性形態…那些 CP 完全一樣，全列出來只是洗版，
# 而且會讓 1076 個 ?mon= 網址變成幾百頁內容重複的頁面(Google 會判重複而不收錄)。
EXTRA_FORMS = {
    "V0646_POKEMON_KYUREM_WHITE": "酋雷姆 (焰白形態)",             # 與「闇黑形態」同為 310/183/245
    "V0800_POKEMON_NECROZMA_DUSK_MANE": "奈克洛茲瑪 (黃昏之鬃形態)",  # 與「拂曉之翼形態」同為 277/220/200
    "V0555_POKEMON_DARMANITAN": "達摩狒狒",                      # 見 GM_OVERRIDE：原本被伽勒爾那列佔走
}

# 名稱標了某個形態、實際卻對到別的 GAME_MASTER 條目的列。這種錯 CP 反查修不掉
# （數值一樣就分不出來，或是原始資料本來就填錯數值），只能明講。
GM_OVERRIDE = {
    # 原始資料把阿羅拉椰蛋樹填成普通椰蛋樹的數值(233/149/216)，正確是 230/153/216
    "椰蛋樹 (阿羅拉形態)": "V0103_POKEMON_EXEGGUTOR_ALOLA",
    # 伽勒爾與通天的標準形態數值相同(263/114/233)，反查分不出來，被指到通天那筆 →
    # 圖會變成通天達摩狒狒。改指伽勒爾後，通天那筆由 EXTRA_FORMS 補回來。
    "達摩狒狒 (伽勒爾標準模式)": "V0555_POKEMON_DARMANITAN_GALARIAN_STANDARD",
}
# 挑「預設型態」用的偏好順序:有些寶可夢連基本圖都帶 form 代碼(未知圖騰、結草兒、櫻花兒…)，
# 沒有 pm<dex>.icon.png 可用，得從牠自己的型態裡挑一個當代表。與 trade-list 同一套邏輯。
# MALE 放在最後:愛管侍的 GM 基本型就是雄性，但檔案只有 fMALE / fFEMALE 沒有無形態的基本圖，
# 不指定的話會照字母序挑到 fFEMALE，雄性雌性就會用同一張圖。
DEFAULT_FORMS = ("NORMAL", "STANDARD", "INCARNATE", "SPRING", "SHIELD", "ORDINARY", "DISGUISED",
                 "MIDDAY", "SOLO", "BAILE", "OVERCAST", "RED", "FIFTY_PERCENT", "PLANT", "WEST", "A",
                 "MALE")


def get_json(url, token=None):
    h = {"User-Agent": "Mozilla/5.0 refresh-cp", "Accept": "application/vnd.github+json"}
    if token:
        h["Authorization"] = "Bearer " + token
    return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=180)
                      .read().decode("utf-8", "ignore"))


def sprite_filenames(token=None):
    """回傳 {檔名: 網址前綴}。前綴依 ASSET_REPOS 的優先順序(見上方說明)；
    某一份列不出來(被刪、改名、API 失敗)就只用另一份，兩份都失敗才中止。"""
    found, errors = {}, []
    for repo in reversed(ASSET_REPOS):          # 後面的先填，前面的(優先)再覆蓋
        try:
            names = _list_sprites(repo, token)
        except Exception as e:                   # noqa: BLE001 —— 任何失敗都改用另一份
            errors.append(f"{repo}: {e}")
            continue
        base = sprite_base(repo)
        found.update((n, base) for n in names)
    for e in errors:
        print("  ⚠️ 列不出圖示:" + e, flush=True)
    if not found:
        raise RuntimeError("兩份 pogo_assets 都列不出圖示")
    return found


def _list_sprites(repo, token=None):
    """用 GitHub trees API 列出 sprite 檔名(3700 多個，實測不會被 truncate)。"""
    api = f"https://api.github.com/repos/{repo}/git/trees/"
    node = get_json(api + "master", token)
    for part in SPRITE_DIR.split("/"):
        nxt = next((x for x in node["tree"] if x["path"] == part), None)
        if not nxt:
            raise RuntimeError("找不到 sprite 目錄:" + part)
        node = get_json(api + nxt["sha"], token)
    if node.get("truncated"):
        raise RuntimeError("sprite 清單被 GitHub 截斷了，需要改用分頁抓取")
    return {x["path"] for x in node["tree"] if x["path"].endswith(".icon.png")}


def auto_new_rows(rows, by_tid, i18n, has_han, cp_at, image_url):
    """回傳要新增的列（還沒插進 rows）。條件：pvpoketw 標為已推出、且 (dex, 攻, 防, HP) 我們還沒有。"""
    try:
        pvp = get_json(PVP_GM_URL)["pokemon"]
    except Exception as e:
        print(f"⚠ 抓不到 pvpoketw gamemaster（{e}），這次不自動補新寶可夢")
        return []
    released = {}
    for p in pvp:
        sid = p.get("speciesId", "")
        if not p.get("released") or "_shadow" in sid or "_mega" in sid or "_primal" in sid:
            continue
        b = p.get("baseStats") or {}
        released.setdefault((p.get("dex"), b.get("atk"), b.get("def"), b.get("hp")), p.get("speciesName", ""))

    have = {(p["id"], p["atk"], p["def"], p["sta"]) for p in rows}
    names = {p["name"] for p in rows} | {p["alt"] for p in rows if p.get("alt")}
    out = []
    for tid, rec in by_tid.items():
        key = (rec["dex"], rec["atk"], rec["def"], rec["sta"])
        if key in have or key not in released:
            continue
        base = i18n.get("pokemon_name_%04d" % rec["dex"])
        if not has_han(base):   # APK 文字檔還沒有這隻 → 用 pvpoketw 的繁中名（「索羅亞 洗翠」取第一段）
            base = (released[key] or "").split(" ")[0]
        if not has_han(base) or re.search(r"[A-Za-z]", base):
            print(f"⚠ {tid} 找不到中文名，略過")
            continue
        code = rec["form"] if rec["form"] not in (None, "NORMAL") else None
        label = None
        if code:
            region = next((zh for k, zh in REGION_ZH.items() if k in code), None)
            if region:
                label = region + "形態"
            else:
                lab = next((i18n[k] for k in (f"form_{rec['species'].lower()}_{code.lower()}",
                                              f"form_{code.lower()}") if has_han(i18n.get(k))), None)
                lab = lab or FORM_ZH_OVERRIDE.get(f"{rec['species']}_{code}")
                if not lab:
                    print(f"⚠ {tid} 找不到形態中文名，略過")
                    continue
                lab = lab.strip()
                label = lab if lab.endswith(("形態", "模式", "尺寸", "臉", "樣子")) else lab + "形態"
        name = f"{base} ({label})" if label else base
        if name in names:   # 撞名會讓兩隻搶同一個 ?mon= 網址
            print(f"⚠ {tid} 的名稱「{name}」已存在，略過")
            continue
        have.add(key)
        names.add(name)
        out.append({"id": rec["dex"], "name": name, "imageUrl": image_url(rec),
                    "cp15": cp_at(rec, 15), "cp20": cp_at(rec, 20), "cp25": cp_at(rec, 25),
                    "atk": rec["atk"], "def": rec["def"], "sta": rec["sta"], "gm": tid})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="只印出會變動什麼，不寫檔")
    args = ap.parse_args()
    token = os.environ.get("GITHUB_TOKEN")

    print("抓 GAME_MASTER…", flush=True)
    gm = get_json(GM_URL)
    cpm = None
    by_tid, by_dex = {}, {}
    for e in gm:
        tid = e.get("templateId", "")
        if tid == "PLAYER_LEVEL_SETTINGS":
            cpm = [round(x, 8) for x in e["data"]["playerLevel"]["cpMultiplier"][:BEST_BUDDY_LEVEL]]
        m = re.match(r"V(\d+)_POKEMON_", tid)
        ps = e.get("data", {}).get("pokemonSettings")
        if not (m and ps):
            continue
        st = ps.get("stats") or {}
        a, d, s = st.get("baseAttack"), st.get("baseDefense"), st.get("baseStamina")
        if None in (a, d, s):
            continue
        species = ps.get("pokemonId", "")
        raw_form = ps.get("form") or ""
        code = raw_form[len(species) + 1:] if raw_form.startswith(species + "_") else (raw_form or None)
        rec = {"tid": tid, "dex": int(m.group(1)), "species": species, "form": code,
               "raw_form": raw_form or None,   # sprite 檔名有時保留物種前綴,見 image_url()
               "atk": a, "def": d, "sta": s}
        by_tid[tid] = rec
        by_dex.setdefault(rec["dex"], []).append(rec)
    if not cpm:
        sys.exit("GAME_MASTER 缺 PLAYER_LEVEL_SETTINGS.cpMultiplier")

    def cp_at(r, level, iv=15):
        return max(10, int((r["atk"] + iv) * math.sqrt(r["def"] + iv) * math.sqrt(r["sta"] + iv)
                           * cpm[level - 1] ** 2 / 10))

    print("抓 APK 中文語系…", flush=True)
    d = None
    for u in I18N_URLS:
        try:
            d = get_json(u)["data"]
            break
        except Exception as e:                   # noqa: BLE001
            print(f"  ⚠️ {u} 讀取失敗:{e}", flush=True)
    if d is None:
        sys.exit("讀不到 APK 中文語系")
    i18n = {d[i]: d[i + 1] for i in range(0, len(d) - 1, 2)}
    has_han = lambda s: bool(re.search(r"[一-鿿]", s or ""))

    print("列出 pogo_assets 圖示…", flush=True)
    sprites = sprite_filenames(token)            # {檔名: 網址前綴}
    n_fork = sum(1 for b in sprites.values() if b != sprite_base(ASSET_REPOS[0]))
    print(f"  {len(sprites)} 個圖示檔(其中 {n_fork} 個只有 fork 有)")

    def sprite_url(fn):
        return sprites[fn] + fn

    def zh_name(p, rec):
        """只修名稱裡的**英文**，其餘一律不動，回傳 None 表示維持原樣。

        本來想直接用 APK 重寫整個名稱，實測是錯的:APK 的形態字串是給遊戲介面用的完整說法，
        套進「XX (YY形態)」會變成「洛托姆 (旋轉洛托姆形態)」「酋雷姆 (闇黑酋雷姆形態)」，
        比原本的「電風扇形態」「闇黑形態」還糟;更嚴重的是有些形態 APK 根本沒有對應字串，
        整個重寫會讓「椰蛋樹 (阿羅拉形態)」掉成「椰蛋樹」、「南瓜精 (Small形態)」掉成「南瓜精」
        —— 弄丟辨識度還會跟基本型撞名(?mon=南瓜精 會變成兩隻搶同一個網址)。"""
        name = p["name"]
        if not re.search(r"[A-Za-z]", name):
            return None
        base = re.sub(r"\s*[(（].*", "", name).strip()
        g = re.search(r"[(（](.*?)[)）]", name)
        label = g.group(1) if g else None
        if re.search(r"[A-Za-z]", base):                      # 物種名是英文 → 換 APK 官方中文
            zh = i18n.get("pokemon_name_%04d" % rec["dex"])
            if has_han(zh):
                base = zh
        if label and re.search(r"[A-Za-z]", label):           # 形態標籤是英文 → APK,再退回自己的表
            code = (rec["form"] or re.sub(r"形態$", "", label)).upper()
            lab = None
            for key in (f"form_{rec['species'].lower()}_{code.lower()}", f"form_{code.lower()}"):
                if has_han(i18n.get(key)):
                    lab = i18n[key]; break
            if lab is None:
                lab = FORM_ZH_OVERRIDE.get(f"{rec['species']}_{code}")
            if lab is None:
                return None                                   # 補不出來就整列維持原樣,不要弄成半中半英
            lab = lab.strip()
            label = lab if lab.endswith(("形態", "模式", "尺寸", "臉", "樣子")) else lab + "形態"
        new = f"{base} ({label})" if label else base
        return new if new != name else None

    # 少數「預設形態」自己就有 form 專屬圖，但 GAME_MASTER 沒給 form 代碼，
    # 會誤退回 pm<dex>.icon.png（多半是舊的通用圖）。這裡用 GM template id 強制指定。
    IMAGE_OVERRIDES = {
        "V0487_POKEMON_GIRATINA": "pm487.fALTERED.icon.png",   # 騎拉帝納 (別種形態)
    }

    def image_url(rec):
        """挑這個形態的 GO 圖示。排除異色(.s.)、雌性(.g2.)、造型(.c…)。"""
        def ok(fn):
            return fn in sprites
        ov = IMAGE_OVERRIDES.get(rec["tid"])
        if ov and ok(ov):
            return sprite_url(ov)
        # 檔名的 form 代碼有兩種寫法:多數是剝掉物種前綴的(pm800.fDUSK_MANE)，
        # 但有些保留了(pm413.fWORMADAM_PLANT、pm412.fBURMY_TRASH)。兩種都要試，
        # 只試剝掉的版本會讓結草兒/結草貴婦這類整族退回別的形態的圖(實測草木與垃圾會撞同一張)。
        for code in (rec["form"], rec.get("raw_form")):
            if code and ok(f"pm{rec['dex']}.f{code}.icon.png"):
                return sprite_url(f"pm{rec['dex']}.f{code}.icon.png")
        if ok(f"pm{rec['dex']}.icon.png"):
            return sprite_url(f"pm{rec['dex']}.icon.png")
        # 連基本圖都帶 form 代碼 → 從該 dex 的純型態圖裡挑一個代表
        plain = sorted(fn for fn in sprites
                       if re.fullmatch(rf"pm{rec['dex']}\.f[A-Z0-9_]+\.icon\.png", fn))
        for pref in DEFAULT_FORMS:
            want = f"pm{rec['dex']}.f{pref}.icon.png"
            if want in plain:
                return sprite_url(want)
        return sprite_url(plain[0]) if plain else None

    text = open(SRC, encoding="utf-8").read()
    rows = ast.literal_eval(text[text.index("["):text.index("];") + 1])

    stat_chg, name_chg, img_chg, lost = [], [], [], []
    for p in rows:
        if p["name"] in GM_OVERRIDE:          # 明列的修正優先於既有的 gm 與 CP 反查
            p["gm"] = GM_OVERRIDE[p["name"]]
        rec = by_tid.get(p.get("gm")) if p.get("gm") else None
        if rec is None:   # 第一次跑(或 GM 改了 templateId):用 CP 反查認人
            rec = next((r for r in by_dex.get(p["id"], [])
                        if all(cp_at(r, L) == p.get("cp%d" % L) for L in (15, 20, 25))), None)
        if rec is None:
            lost.append((p["id"], p["name"]))
            continue
        p["gm"] = rec["tid"]
        before = (p.get("atk"), p.get("def"), p.get("sta"))
        if before != (rec["atk"], rec["def"], rec["sta"]) and before != (None, None, None):
            stat_chg.append((p["name"], before, (rec["atk"], rec["def"], rec["sta"])))
        p["atk"], p["def"], p["sta"] = rec["atk"], rec["def"], rec["sta"]
        for L in (15, 20, 25):
            p["cp%d" % L] = cp_at(rec, L)

        nm = zh_name(p, rec)
        if nm is None:
            # 物種名跟 GO 官方譯名不同（原始名單來自 PokéAPI = 本傳遊戲譯名，例如本傳「仆刀將軍」、GO「仆斬將軍」）
            # → 只換物種名，形態標籤不動。舊名放進 alt（已有 alt 就保留最早的那個）。
            go = i18n.get("pokemon_name_%04d" % rec["dex"])
            base = re.sub(r"\s*[(（].*", "", p["name"]).strip()
            if has_han(go) and not re.search(r"[A-Za-z]", go) and go != base:
                nm = go + p["name"][len(base):]
        if nm and nm != p["name"]:
            if p.get("alt"):
                name_chg.append((p["name"], nm))
                p["name"] = nm
                nm = None
            name_chg.append((p["name"], nm))
            p["alt"] = p["name"]      # 舊名留著,讓既有的 ?mon= 連結還能用
            p["name"] = nm
        url = image_url(rec)
        if url and url != p.get("imageUrl"):
            img_chg.append(p["name"])
            p["imageUrl"] = url

    # 補上被數值去重吃掉的形態(見 EXTRA_FORMS)。插在同 dex 的最後一筆後面，維持圖鑑順序。
    added = []
    present = {p.get("gm") for p in rows}
    for tid, name in EXTRA_FORMS.items():
        if tid in present:
            continue
        rec = by_tid.get(tid)
        if rec is None:
            print(f"⚠ EXTRA_FORMS 的 {tid} 在 GAME_MASTER 找不到,略過")
            continue
        row = {"id": rec["dex"], "name": name, "imageUrl": image_url(rec),
               "cp15": cp_at(rec, 15), "cp20": cp_at(rec, 20), "cp25": cp_at(rec, 25),
               "atk": rec["atk"], "def": rec["def"], "sta": rec["sta"], "gm": tid}
        last = max((i for i, p in enumerate(rows) if p["id"] == rec["dex"]), default=len(rows) - 1)
        rows.insert(last + 1, row)
        added.append(f"{name} (cp15={row['cp15']} cp20={row['cp20']} cp25={row['cp25']})")

    # 自動補「遊戲已推出、但我們還沒有」的物種與形態（新世代、新的地區形態）。
    # GAME_MASTER 不分是否已推出（帕底亞的悖謬寶可夢早就在裡面），所以拿 pvpoketw 的 released 旗標當依據，
    # 用 dex + 三項基礎數值比對；數值與既有列相同的形態一律不補（理由見 EXTRA_FORMS 上方的說明）。
    # pvpoketw 抓不到時整段略過，不影響上面的更新。
    for row in auto_new_rows(rows, by_tid, i18n, has_han, cp_at, image_url):
        last = max((i for i, p in enumerate(rows) if p["id"] == row["id"]), default=None)
        if last is None:   # 新物種：插在第一個 dex 比牠大的列前面
            last = next((i for i, p in enumerate(rows) if p["id"] > row["id"]), len(rows)) - 1
        rows.insert(last + 1, row)
        added.append(f"{row['name']} (cp15={row['cp15']} cp20={row['cp20']} cp25={row['cp25']})")
    if added:
        print(f"\n補上遺漏的形態:{len(added)}")
        for a in added:
            print("   " + a)

    print(f"\n基礎數值有變動:{len(stat_chg)}")
    for n, a, b in stat_chg[:20]:
        print(f"   {n}:{a} → {b}")
    print(f"名稱有變動:{len(name_chg)}")
    for a, b in name_chg[:40]:
        print(f"   {a} → {b}")
    print(f"圖片有變動:{len(img_chg)}")
    # 圖片品質健檢:原本用 PokeAPI 的網址只認 dex，同一隻的各形態必然共用一張圖
    # (代歐奇希斯 4 個形態同一張)。換成 GO 圖示後這裡的「共用」筆數應該要明顯下降。
    from collections import Counter
    per_form = sum(1 for p in rows if re.search(r"\.f[A-Z0-9_]+\.icon\.png$", p.get("imageUrl") or ""))
    shared = sum(c for c in Counter(p.get("imageUrl") for p in rows).values() if c > 1)
    print(f"  形態專屬圖 {per_form} / 共用同一張圖的列 {shared} / 沒圖 "
          f"{sum(1 for p in rows if not p.get('imageUrl'))}")
    still_en = [p["name"] for p in rows if re.search(r"[A-Za-z]", p["name"])]
    print(f"名稱仍含英文:{len(still_en)}" + (f"  {still_en[:10]}" if still_en else ""))
    if lost:
        print(f"⚠ 對不到 GAME_MASTER 的 {len(lost)} 筆(保留原值):{lost[:10]}")

    if args.dry_run:
        print("\n--dry-run:沒有寫檔")
        return

    body = ", ".join("{" + ", ".join(f"'{k}': {json.dumps(v, ensure_ascii=False)}"
                                     for k, v in p.items()) + "}" for p in rows)
    out = (f"const POKEMON_CP_DATA = [{body}];\n"
           f"// 等級 → CP 倍率(GAME_MASTER PLAYER_LEVEL_SETTINGS.cpMultiplier,index = 等級-1)\n"
           f"// 索引 {MAX_LEVEL} 是最佳夥伴的 Lv{BEST_BUDDY_LEVEL}\n"
           f"const CP_MULTIPLIER = {json.dumps(cpm)};\n")
    open(SRC, "w", encoding="utf-8", newline="\n").write(out)
    print(f"\n已寫回 {os.path.relpath(SRC, ROOT)}  ({len(out)//1024} KB)")


if __name__ == "__main__":
    main()
