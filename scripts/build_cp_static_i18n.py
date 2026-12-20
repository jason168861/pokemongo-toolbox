# -*- coding: utf-8 -*-
"""
產生 /cp/<slug>/ 靜態頁的其他 6 種語言版本：/<lang>/cp/<slug>/（en ja ko fr de es），
以及各語言的 IV100 CP 列表頁 /<lang>/cp/。

- 寶可夢名稱、型態、屬性、天氣、聯盟、招式名稱都用遊戲官方文字（../pogo_assets/Texts），
  用到的部分抽出來存在 data/cp_i18n_terms.json；沒有 pogo_assets 時直接讀這個檔。
- 頁面句型在 scripts/cp_i18n_strings.py。
- 數字與表格沿用 build_cp_static.py 的資料與公式（同一份 CP 資料、同一套 CSS／反查 JS）。

用法（順序固定）：
    python scripts/build_cp_static.py        # 中文頁、共用 CSS/JS、sitemap 的 /cp/ 區塊
    python scripts/build_cp_static_i18n.py   # 本腳本：6 種語言 × 名單內每一隻 + 各語言列表頁

名單沿用 data/cp_static_targets.json。新增語言時，build_cp_static.I18N_LANGS 與
本檔的 TXT_FILE、cp_i18n_strings.STR 要一起加。
"""
import os, sys, json, re, hashlib, datetime, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_cp_static as B
from cp_i18n_strings import STR
from i18n_home_strings import HOME, MORE_PATHS
import build_pvp_i18n as PV
from i18n_header import site_header
from pvpoke_credit import credit_html

ROOT, ORIGIN, esc = B.ROOT, B.ORIGIN, B.esc
LANGS = B.I18N_LANGS
TXT_FILE = {"en": "english", "ja": "japanese", "ko": "korean", "fr": "french", "de": "german",
            "es": "spanish", "zh": "chinesetraditional"}
POGO = os.environ.get("POGO_ASSETS", os.path.join(os.path.dirname(ROOT), "pogo_assets"))
TERMS_PATH = os.path.join(ROOT, "data", "cp_i18n_terms.json")
TERMS_EN_ALL = {}

# 官方文字的對照補充
FORM_KEY = {"zacian": "form_zacian_hero", "zamazenta": "form_zamazenta_hero", "giratina": "form_giratina_altered",
            "landorus": "form_landorus_incarnate", "thundurus": "form_thundurus_incarnate",
            "tornadus": "form_tornadus_incarnate",
            "zygarde": "form_zygarde_fifty_percent", "meloetta": "form_meloetta_aria"}
REGIONAL = [("_galarian", "galar"), ("_alola", "alola"), ("_alolan", "alola"), ("_hisuian", "hisui")]   # 用「…_pokedex_header」的地區名稱
NO_FORM = {"slowbro", "slowking"}   # 「2021形態」只是資料上的區分，遊戲裡就是一般的呆殼獸
MANUAL_NAME = {"mewtwo_a": {"en": "Armored Mewtwo", "ja": "アーマードミュウツー", "ko": "아머드 뮤츠",
                            "fr": "Mewtwo Armuré", "de": "Rüstungs-Mewtu", "es": "Mewtwo Acorazado"}}
# pogo_assets 文字檔還沒收錄的寶可夢（圖鑑編號 → 各語言官方名稱，取自本傳遊戲；來源 Bulbapedia 各頁的
# "In other languages"）。官方文字有了之後會優先用官方文字。
MANUAL_SPECIES = {
    1011: {"en": "Dipplin", "ja": "カミッチュ", "ko": "과미르", "fr": "Pomdramour", "de": "Sirapfel", "es": "Dipplin"},
    1012: {"en": "Poltchageist", "ja": "チャデス", "ko": "차데스", "fr": "Poltchageist", "de": "Mortcha", "es": "Poltchageist"},
    1013: {"en": "Sinistcha", "ja": "ヤバソチャ", "ko": "그우린차", "fr": "Théffroyable", "de": "Fatalitcha", "es": "Sinistcha"},
    1019: {"en": "Hydrapple", "ja": "カミツオロチ", "ko": "과미드라", "fr": "Pomdorochi", "de": "Hydrapfel", "es": "Hydrapple"},
}
# 遊戲文字檔裡沒翻譯、直接是英文的型態名稱（韓文、法文的代歐奇希斯）。改用本傳遊戲的官方譯名
# （來源 Bulbapedia「Deoxys (Pokémon)」的 In other languages）。只在官方文字仍等於英文時才覆蓋。
MANUAL_FORM = {
    "form_deoxys_attack": {"ko": "어택폼", "fr": "Forme Attaque"},
    "form_deoxys_defense": {"ko": "디펜스폼", "fr": "Forme Défense"},
    "form_deoxys_speed": {"ko": "스피드폼", "fr": "Forme Vitesse"},
}
# 排名資料（台灣社群譯名）和官方中文不同的招式：對到官方英文名稱再查各語言
MOVE_FIX = {"加農水砲": "Hydro Cannon", "巨力錘": "Gigaton Hammer", "氣象球 冰": ("Weather Ball", "ice"),
            "氣象球 火": ("Weather Ball", "fire"), "泡影詠歎調": "Sparkling Aria", "潑冷水": "Chilling Water",
            "潛水": "Dive", "火焰球": "Pyro Ball", "狙擊": "Snipe Shot", "等離子閃電拳": "Plasma Fists",
            "逆鱗": "Outrage", "鼓擊": "Drum Beating",
            # PvP 排名資料裡帶屬性的變體
            "氣象球 岩石": ("Weather Ball", "rock"), "氣象球 水": ("Weather Ball", "water"),
            "覺醒力量 冰": ("Hidden Power", "ice"), "覺醒力量 格鬥": ("Hidden Power", "fighting"),
            "覺醒力量 超能力": ("Hidden Power", "psychic"), "覺醒力量 電": ("Hidden Power", "electric"),
            "高科技光炮 一般": ("Techno Blast", "normal"), "高科技光炮 冰": ("Techno Blast", "ice"),
            "高科技光炮 水": ("Techno Blast", "water"), "高科技光炮 火": ("Techno Blast", "fire"),
            "高科技光炮 電": ("Techno Blast", "electric"),
            "巨劍突擊": "Behemoth Blade", "神秘之劍": "Secret Sword", "驚爆大頭": "Mind Blown", "鳥嘴加農炮": "Beak Blast"}
# 目前的 pogo_assets 文字檔還沒有的新招式：採用本傳遊戲的官方譯名（Pokémon GO 沿用同一套招式名稱）。
# pogo_assets 更新後若官方文字已有，會優先用官方文字。
MANUAL_MOVES = {
    "巨力錘": {"en": "Gigaton Hammer", "ja": "デカハンマー", "ko": "거대해머", "fr": "Marteau Mastoc", "de": "Riesenhammer", "es": "Martillo Colosal"},
    "潛水": {"en": "Dive", "ja": "ダイビング", "ko": "다이빙", "fr": "Plongée", "de": "Taucher", "es": "Buceo"},
    "火焰球": {"en": "Pyro Ball", "ja": "かえんボール", "ko": "화염볼", "fr": "Ballon Brûlant", "de": "Feuerball", "es": "Balón Ígneo"},
    "狙擊": {"en": "Snipe Shot", "ja": "ねらいうち", "ko": "노려맞히기", "fr": "Tir de Précision", "de": "Präzisionsschuss", "es": "Disparo Certero"},
    "等離子閃電拳": {"en": "Plasma Fists", "ja": "プラズマフィスト", "ko": "플라스마피스트", "fr": "Plasma Punch", "de": "Plasmafäuste", "es": "Puños Plasma"},
    "鼓擊": {"en": "Drum Beating", "ja": "ドラムアタック", "ko": "드럼어택", "fr": "Tambour Battant", "de": "Trommelschläge", "es": "Batería Asalto"},
    "巨劍突擊": {"en": "Behemoth Blade", "ja": "きょじゅうざん", "ko": "거수참", "fr": "Gladius Maximus", "de": "Gigaklinge", "es": "Tajo Supremo"},
    "神秘之劍": {"en": "Secret Sword", "ja": "しんぴのつるぎ", "ko": "신비의칼", "fr": "Lame Ointe", "de": "Mystoschwert", "es": "Sable Místico"},
    "驚爆大頭": {"en": "Mind Blown", "ja": "ビックリヘッド", "ko": "빅리헤드", "fr": "Caboche-Kaboum", "de": "Knallkopf", "es": "Cabeza Sorpresa"},
    "鳥嘴加農炮": {"en": "Beak Blast", "ja": "くちばしキャノン", "ko": "부리캐논", "fr": "Bec-Canon", "de": "Schnabelkanone", "es": "Pico Cañón"},
    # 2026-12 PvP 排名資料新出現（仆斬將軍、拳海參）；GO 文字檔（APK 與 Remote）都還沒有，譯名對照 PokéAPI 的本傳官方名稱
    "仆斬": {"en": "Kowtow Cleave", "ja": "ドゲザン", "ko": "도각참", "fr": "Génusection", "de": "Kniefallspalter", "es": "Genufendiente"},
    "浸水": {"en": "Soak", "ja": "みずびたし", "ko": "물붓기", "fr": "Détrempage", "de": "Überflutung", "es": "Empapar"},
}
# 全部寶可夢（給各語言 CP 查詢的搜尋）：地區型態的官方名稱 key，以及不顯示型態的幾筆
REGION_TOK = {"ALOLA": "alola_pokedex_header", "GALARIAN": "galarian_pokedex_header",
              "HISUIAN": "hisuian_pokedex_header", "PALDEA": "paldean_pokedex_header"}
NO_FORM_ALL = NO_FORM | {"slowking"}   # 「2021／2022形態」只是資料上的區分
# 官方文字裡洗翠的 pokedex header 是全大寫（HISUIAN FORM、FORMA DE HISUI…），名稱裡改用一般寫法
UPPER_FIX = {"en": "Hisuian Form", "fr": "Forme de Hisui", "de": "Hisui-Form", "es": "Forma de Hisui"}


def form_text(l, v):
    if v and v.isupper() and len(v) > 3 and re.search(r"[A-Z]", v):
        return UPPER_FIX.get(l, v.capitalize())
    return v


# 上游 pogo_assets 的圖示前綴。all.json 只存去掉這段的檔名；上游沒有、改用 fork 的新圖(見 refresh_cp_data.py 的 ASSET_REPOS)
# 去不掉前綴，會留下完整網址 —— js/cp-hub.js 遇到完整網址就直接用。
IMG_PREFIX = "https://raw.githubusercontent.com/PokeMiners/pogo_assets/master/Images/Pokemon%20-%20256x256/Addressable%20Assets/"
WEATHER_KEY = {"clear": "weather_sunny", "rain": "weather_rainy", "partlycloudy": "weather_partly_cloudy",
               "cloudy": "weather_overcast", "windy": "weather_windy", "snow": "weather_snow", "fog": "weather_fog"}


# ---------------- 官方文字 ----------------
REMOTE_FILE = {"en": "English", "ja": "Japanese", "ko": "Korean", "fr": "French", "de": "German",
               "es": "Spanish", "zh": "ChineseTraditional"}


def _load_txt(lang):
    """APK 內建文字 + 遠端更新文字（新招式常只在遠端那份）。"""
    with open(os.path.join(POGO, "Texts", "Latest APK", "JSON", f"i18n_{TXT_FILE[lang]}.json"), encoding="utf-8") as f:
        d = json.load(f)["data"]
    out = {k: (v or "").strip() for k, v in zip(d[0::2], d[1::2])}
    rp = os.path.join(POGO, "Texts", "Latest Remote", REMOTE_FILE[lang] + ".txt")
    if os.path.exists(rp):
        txt = open(rp, encoding="utf-8").read()
        for k, v in re.findall(r"RESOURCE ID: ([^\r\n]+)\r?\nTEXT: ([^\r\n]*)", txt):
            out[k.strip()] = v.strip()
    return out


def _used_moves(targets):
    used = set()
    for t in targets:
        for lg in B.RANKS.get(B._norm(t["name"]), {}).values():
            for f in ("fast", "c1", "c2"):
                if (lg.get(f) or "").strip():
                    used.add(lg[f].strip())
    return used


def extract_terms(targets):
    tx = {l: _load_txt(l) for l in LANGS + ["zh"]}
    en = tx["en"]
    for k, by_lang in MANUAL_FORM.items():
        for l, v in by_lang.items():
            if tx[l].get(k) in (None, "", en.get(k)):
                tx[l][k] = v
    zh_move, en_move = {}, {}
    for k, v in tx["zh"].items():
        if k.startswith("move_name_"):
            zh_move.setdefault(v, k)
    for k, v in en.items():
        if k.startswith("move_name_"):
            en_move.setdefault(v, k)
    region_key = {}
    for suf, word in REGIONAL:
        ks = [k for k in en if k.endswith("_pokedex_header") and word in k]
        if ks:
            region_key[suf] = ks[0]
    terms = {l: {"names": {}, "types": {}, "weather": {}, "league": {}, "moves": {}} for l in LANGS}
    missing = []
    for t in targets:
        p = B.CP_DATA[t["name"]]; slug = t["slug"]
        form_key = None
        if "(" in t["name"] and slug not in NO_FORM and slug not in MANUAL_NAME:
            form_key = FORM_KEY.get(slug) or ("form_" + slug if "form_" + slug in en else None)
            if not form_key:
                form_key = next((k for suf, k in region_key.items() if slug.endswith(suf)), None)
            if not form_key:
                missing.append("form:" + slug)
        for l in LANGS:
            if slug in MANUAL_NAME:
                terms[l]["names"][slug] = MANUAL_NAME[slug][l]
                continue
            base = tx[l].get(f"pokemon_name_{p['id']:04d}") or MANUAL_SPECIES.get(p["id"], {}).get(l)
            if not base:
                missing.append(f"name:{slug}:{l}")
                base = en.get(f"pokemon_name_{p['id']:04d}", slug)
            form = form_text(l, tx[l].get(form_key)) if form_key else None
            terms[l]["names"][slug] = STR[l]["paren"].format(a=base, b=form) if form else base
    names_all(tx, targets, terms)

    def move_name(mv):
        fix = MOVE_FIX.get(mv); typ = None
        if isinstance(fix, tuple):
            key, typ = en_move.get(fix[0]), fix[1]
        else:
            key = zh_move.get(mv) or (en_move.get(fix) if fix else None)
        if not key:
            return dict(MANUAL_MOVES[mv]) if mv in MANUAL_MOVES else None
        return {l: (STR[l]["paren"].format(a=tx[l].get(key) or en[key], b=tx[l]["pokemon_type_" + typ]) if typ
                    else (tx[l].get(key) or en[key])) for l in LANGS}
    PV.extract_pvp_terms(tx, terms, move_name, missing)
    for l in LANGS:
        for ty in B.TYPE_DEF:
            terms[l]["types"][ty] = tx[l]["pokemon_type_" + ty]
        for w, k in WEATHER_KEY.items():
            terms[l]["weather"][w] = tx[l][k]
        for lg in ("great", "ultra", "master"):
            terms[l]["league"][lg] = tx[l][f"combat_{lg}_league"]
    for mv in sorted(_used_moves(targets)):
        fix = MOVE_FIX.get(mv)
        typ = None
        if isinstance(fix, tuple):
            key, typ = en_move.get(fix[0]), fix[1]
        else:
            key = zh_move.get(mv) or (en_move.get(fix) if fix else None)
        if not key:
            if mv in MANUAL_MOVES:
                for l in LANGS:
                    terms[l]["moves"][mv] = MANUAL_MOVES[mv][l]
            else:
                missing.append("move:" + mv)
            continue
        for l in LANGS:
            nm = tx[l].get(key) or en[key]
            terms[l]["moves"][mv] = STR[l]["paren"].format(a=nm, b=tx[l]["pokemon_type_" + typ]) if typ else nm
    if missing:
        # 缺字就停下來，不要用英文或代號默默頂替
        raise SystemExit("找不到官方文字（補 FORM_KEY／MANUAL_NAME／MOVE_FIX／MANUAL_MOVES 後再跑）：" + ", ".join(missing))
    return terms


def names_all(tx, targets, terms):
    """全部 CP 資料（約 1,079 筆，含型態）的各語言名稱，鍵是中文名稱。名單內的直接沿用 names。"""
    en, zh = tx["en"], tx["zh"]
    by_dex = collections.defaultdict(list)
    for p in B.CP_DATA.values():
        by_dex[p["id"]].append(p["gm"].split("_POKEMON_", 1)[1])
    zh_form = collections.defaultdict(list)
    for k, v in zh.items():
        if k.startswith("form_"):
            zh_form[v].append(k)
    tslug = {t["name"]: t["slug"] for t in targets}
    for l in LANGS:
        terms[l]["all"] = {}
    for p in B.CP_DATA.values():
        nm = p["name"]
        if nm in tslug:
            for l in LANGS:
                terms[l]["all"][nm] = terms[l]["names"][tslug[nm]]
            continue
        tok = p["gm"].split("_POKEMON_", 1)[1]; slug = tok.lower()
        fk = None
        if "(" in nm and slug not in NO_FORM_ALL:
            fk = FORM_KEY.get(slug) or ("form_" + slug if "form_" + slug in en else None)
            if not fk:
                fk = next((k for r, k in REGION_TOK.items() if r in tok.split("_")), None)
            if not fk:
                lab = re.search(r"\(([^)]*)\)", nm).group(1).translate(str.maketrans("０１２３４５６７８９％", "0123456789%"))
                base = min(by_dex[p["id"]], key=len).lower()
                hits = zh_form.get(lab, []) + zh_form.get(lab.replace("形態", ""), [])
                fk = next((k for k in hits if k.startswith("form_" + base)), hits[0] if hits else None)
        for l in LANGS:
            if slug in MANUAL_NAME:
                terms[l]["all"][nm] = MANUAL_NAME[slug][l]; continue
            base_n = (tx[l].get(f"pokemon_name_{p['id']:04d}") or MANUAL_SPECIES.get(p["id"], {}).get(l)
                      or en.get(f"pokemon_name_{p['id']:04d}", nm))
            form = form_text(l, tx[l].get(fk)) if fk else None
            terms[l]["all"][nm] = STR[l]["paren"].format(a=base_n, b=form) if form else base_n
    # 同一語言裡名稱重複（型態對不到官方文字）→ 用遊戲代號的型態部分區分，避免搜尋結果分不出來
    for l in LANGS:
        seen = collections.Counter(terms[l]["all"].values())
        for p in B.CP_DATA.values():
            v = terms[l]["all"][p["name"]]
            if seen[v] > 1 and "(" in p["name"]:
                tok = p["gm"].split("_POKEMON_", 1)[1]
                base = min(by_dex[p["id"]], key=len)
                suf = tok[len(base) + 1:] if tok.startswith(base + "_") else ""
                if suf:
                    terms[l]["all"][p["name"]] = STR[l]["paren"].format(a=v, b=suf.replace("_", " ").title())


def load_terms(targets):
    if os.path.isdir(os.path.join(POGO, "Texts")):
        terms = extract_terms(targets)
        with open(TERMS_PATH, "w", encoding="utf-8", newline="\n") as f:
            json.dump(terms, f, ensure_ascii=False, indent=1, sort_keys=True); f.write("\n")
        return terms
    print("（找不到 pogo_assets，改用已存的 data/cp_i18n_terms.json）")
    with open(TERMS_PATH, encoding="utf-8") as f:
        terms = json.load(f)
    missing = fill_from_cache(terms, targets)
    names = [m for m in missing if m.startswith("name:")]
    if names:
        raise SystemExit("data/cp_i18n_terms.json 沒有這些寶可夢的官方名稱（要在有 pogo_assets 的本機重跑）：" + ", ".join(names))
    if missing:
        print("::warning::這些招式沒有官方文字，頁面會先顯示中文招式名：" + ", ".join(missing))
    return terms


def fill_from_cache(terms, targets):
    """沒有 pogo_assets 時（CI），名單新加的寶可夢還不在 names／moves 裡：
    名稱改用 all（全部 CP 資料的官方名稱，抽文字時一併存下），招式改用 pvp_moves（全部 PvP 招式）。
    回傳補不到的項目；scripts/raid_cp_pages.py 用它先檢查新頭目能不能做多語頁。"""
    missing = []
    used = _used_moves(targets)
    for l in LANGS:
        T = terms[l]
        for t in targets:
            if t["slug"] not in T["names"]:
                nm = T["all"].get(t["name"])
                if nm:
                    T["names"][t["slug"]] = nm
                else:
                    missing.append(f"name:{t['slug']}:{l}")
        for mv in sorted(used):
            if mv not in T["moves"]:
                nm = T["pvp_moves"].get(mv)
                if nm:
                    T["moves"][mv] = nm
                else:
                    missing.append(f"move:{mv}:{l}")
    return missing


# ---------------- 內容 ----------------
def matchups_ids(types):
    weak, resist = [], []
    for atk in B.TYPE_DEF:
        m = 1.0
        for dt in types:
            m *= B._single_mult(atk, dt)
        if m > 1.0001:
            weak.append((atk, B._fmt_mult(m), m, m >= 2.5))
        elif m < 0.9999:
            resist.append((atk, B._fmt_mult(m), m))
    weak.sort(key=lambda x: -x[2]); resist.sort(key=lambda x: x[2])
    return weak, resist


def iv_table(p, S):
    combos = []
    for a in range(15, -1, -1):
        for d in range(15, -1, -1):
            for s in range(15, -1, -1):
                if a + d + s >= B.IV_MIN_SUM:
                    combos.append((a + d + s, a, d, s, B.cp_iv(p, 40, a, d, s)))
    combos.sort(key=lambda c: (-c[0], -c[4]))
    body = ""
    for tot, a, d, s, _ in combos:
        cells = "".join(f'<td>{B.cp_iv(p, L, a, d, s)}</td><td class="hp">{B.hp_iv(p, L, s)}</td>' for L in B.IV_TABLE_LEVELS)
        hundo = ' class="hundo"' if tot == 45 else ''
        body += (f'<tr{hundo}><td class="pct">{tot / 45 * 100:.2f}%</td><td class="iv v{a}">{a}</td>'
                 f'<td class="iv v{d}">{d}</td><td class="iv v{s}">{s}</td>{cells}</tr>')
    heads1 = "".join(f'<th colspan="2">{S["lv"]}{L}</th>' for L in B.IV_TABLE_LEVELS)
    heads2 = "".join(f'<th>{S["f_cp"]}</th><th>{S["f_hp"]}</th>' for _ in B.IV_TABLE_LEVELS)
    return (f'<table class="iv"><thead><tr><th rowspan="2">IV%</th><th colspan="3">{S["ivt_iv"]}</th>{heads1}</tr>'
            f'<tr><th>{S["a"]}</th><th>{S["d"]}</th><th>{S["s"]}</th>{heads2}</tr></thead><tbody>{body}</tbody></table>')


def enrich(t, lang, T):
    S = STR[lang]; p = B.CP_DATA[t["name"]]; slug = t["slug"]; name = T["names"][slug]
    d = B.pdx_of(t["name"], p["id"])
    types = d["types"] if d else []
    tn = [T["types"][x] for x in types]
    types_txt = S["type_sep"].join(tn) if tn else "?"
    cp40, cp50 = B.cp_at(p, 40, 15), B.cp_at(p, 50, 15)
    lead = S["lead"].format(name=esc(name), dex=p["id"], types=esc(types_txt), a=p["atk"], d=p["def"], s=p["sta"],
                            cp40=cp40, cp50=cp50)
    weak, resist = matchups_ids(types) if types else ([], [])
    if weak:
        dbls = [T["types"][x] for x, _, _, dd in weak if dd]
        note = S["mu_note"].format(
            name=esc(name), wlist=esc(S["sep"].join(T["types"][x] for x, _, _, _ in weak[:4])),
            dbl=S["mu_dbl"].format(dbls=esc(S["sep"].join(dbls))) if dbls else "",
            rlist=esc(S["sep"].join(T["types"][x] for x, _, _ in resist[:4])) if resist else "—",
            prim=esc(T["types"][weak[0][0]]))
    else:
        note = S["mu_none"]
    ws = []
    for x in types:
        w = B.TYPE_WEATHER.get(x)
        if w and T["weather"][w] not in ws:
            ws.append(T["weather"][w])
    if ws and weak:
        note += S["mu_w"].format(w=esc(S["sep"].join(ws)))
    atk, dfe, sta = p["atk"], p["def"], p["sta"]
    if atk >= dfe and atk >= sta:
        rk = "role_atk_hi" if atk >= 240 else "role_atk"
    elif dfe >= atk and dfe >= sta:
        rk = "role_def"
    else:
        rk = "role_sta"
    role = S[rk].format(name=esc(name), a=atk, d=dfe, s=sta)
    r = B.RANKS.get(B._norm(t["name"]), {})
    moves, leagues = [], []
    league_note = S["lg_none"].format(name=esc(name))
    avail = [lg for lg in ("master", "ultra", "great") if lg in r]
    if avail:
        best = max(avail, key=lambda lg: r[lg]["score"]); b = r[best]
        mv = lambda m: esc(T["moves"].get((m or "").strip(), (m or "").strip()))
        moves.append((S["rec"], f'{mv(b["fast"])} ＋ {mv(b["c1"])}／{mv(b["c2"])} <em>{esc(S["basis"].format(league=T["league"][best]))}</em>'
                      if lang in ("ja",) else
                      f'{mv(b["fast"])} + {mv(b["c1"])} / {mv(b["c2"])} <em>{esc(S["basis"].format(league=T["league"][best]))}</em>'))
        if b.get("buddy"):
            moves.append((S["buddy"], esc(S["km"].format(km=b["buddy"]))))
        for lg in ("master", "ultra", "great"):
            if lg in r:
                v = r[lg]
                leagues.append((T["league"][lg], round(v["score"], 1), v["rank"], v["total"], v["score"]))
        extra = S["lg_extra"].format(master=T["league"]["master"]) if best == "master" else ""
        league_note = S["lg_note"].format(name=esc(name), league=esc(T["league"][best]), rank=b["rank"],
                                          total=b["total"], score=b["score"], extra=esc(extra))
    return dict(types=[(T["types"][x], B.TYPE_COLOR[x]) for x in types], type_ids=types, types_txt=types_txt,
                lead=lead, weak=weak, resist=resist, note=note, role=role,
                moves=moves, leagues=leagues, league_note=league_note)


def lang_nav(slug, lang, to_root, home=False):
    """頁尾的語言切換列（中文版在 /cp/<slug>/；home=True 時連到各語言首頁）。"""
    if home:
        names = {"en": "English", "ja": "日本語", "ko": "한국어", "fr": "Français", "de": "Deutsch", "es": "Español"}
        items = [("zh", "繁體中文", to_root)] + [(l, names[l], f"{to_root}{l}/") for l in LANGS]
        return " · ".join(f'<b>{n}</b>' if l == lang else f'<a href="{u}" hreflang="{STR[l]["html_lang"] if l != "zh" else "zh-Hant"}">{n}</a>' for l, n, u in items)
    items = [("zh", "繁體中文", f"{to_root}cp/{slug}/" if slug else f"{to_root}?tab=cp-checker-app")]
    names = {"en": "English", "ja": "日本語", "ko": "한국어", "fr": "Français", "de": "Deutsch", "es": "Español"}
    items += [(l, names[l], f"{to_root}{l}/cp/{slug + '/' if slug else ''}") for l in LANGS]
    return " · ".join(f'<b>{n}</b>' if l == lang else f'<a href="{u}" hreflang="{STR[l]["html_lang"] if l != "zh" else "zh-Hant"}">{n}</a>'
                      for l, n, u in items)


def build_page(t, lang, T, pool):
    S = STR[lang]; p = B.CP_DATA[t["name"]]; slug = t["slug"]; name = T["names"][slug]; e = enrich(t, lang, T)
    R = "../../../"   # /<lang>/cp/<slug>/ → 網站根目錄
    url = f"{ORIGIN}/{lang}/cp/{slug}/"
    cp15, cp20, cp25 = B.cp_at(p, 15, 15), B.cp_at(p, 20, 15), B.cp_at(p, 25, 15)
    cp40, cp50, cp51 = B.cp_at(p, 40, 15), B.cp_at(p, 50, 15), B.cp_at(p, B.BB, 15)
    # 標題用的名稱：預設型態（slug 沒有底線，例如 zamazenta = れきせんのゆうしゃ）拿掉括號裡的型態名。
    # 大家搜的是「ザマゼンタ 個体値100」，括號佔掉標題最前面、在搜尋結果裡又會被截斷。
    # 地區型態、其他型態（slug 有底線）照舊保留，H1 也照舊用完整名稱。
    tname = re.split(r"[（(]", name)[0].strip() if "_" not in slug else name
    fmt = dict(name=tname, dex=p["id"], types=e["types_txt"], cp15=cp15, cp20=cp20, cp25=cp25)
    # 実質100（＝偽百）：練滿時 15/15/14 的 HP 與 100% 相同。目前只有日文有這個常用說法
    fake_lv = [lv for lv in (40, 50, B.BB) if B.hp_iv(p, lv, 14) == B.hp_iv(p, lv, 15)]
    title = (S["title_fake"] if fake_lv and S.get("title_fake") else S["title"]).format(**fmt)
    desc = S["desc"].format(**fmt) + S.get("desc_fake", "")
    og_title = S["og_title"].format(**fmt)
    fake_html = ""
    if S.get("fake_yes"):
        fake_html = '\n    <p class="hundo-note">' + (S["fake_yes"].format(lvs=S["sep"].join(f"{S['lv']}{lv}" for lv in fake_lv))
                                                     if fake_lv else S["fake_no"]) + "</p>"
    # 天氣加成：哪些天氣（官方文字），放在 Lv25 那格
    wx = []
    for x in e["type_ids"]:
        w = B.TYPE_WEATHER.get(x)
        if w and T["weather"][w] not in wx:
            wx.append(T["weather"][w])
    wx_txt = (S["sep"] if lang == "ja" else ", ").join(wx)
    c1 = e["types"][0][1] if e["types"] else "#6a5ae0"
    c2 = e["types"][-1][1] if e["types"] else "#4aa3e8"
    keys = {15: S["key15"], 20: S["key20"], 25: S["key25"]}
    rows = ""
    for L in range(1, B.BB + 1):
        note = S["bb"] if L == B.BB else keys.get(L, "")
        cls = ("key " if L in keys else "") + ("bb" if L == B.BB else "")
        rows += (f'<tr class="{cls.strip()}"><th scope="row">{S["lv"]}{L}</th><td class="mx">{B.cp_at(p, L, 15)}</td>'
                 f'<td class="mn">{B.cp_at(p, L, 0)}</td><td class="nt">{esc(note)}</td></tr>')
    types_html = "".join(f'<span class="type" style="background:{c}">{esc(z)}</span>' for z, c in e["types"])
    weak_html = "".join(f'<span class="chip wk{" dbl" if dd else ""}">{esc(T["types"][x])} <em>{esc(m)}</em></span>'
                        for x, m, _, dd in e["weak"]) or "—"
    resist_html = "".join(f'<span class="chip rs">{esc(T["types"][x])} <em>{esc(m)}</em></span>'
                          for x, m, _ in e["resist"]) or "—"
    moves_html = "".join(f'<li><span class="k">{esc(k)}</span><span class="v">{v}</span></li>' for k, v in e["moves"])
    moves_ul = f'<ul class="moves">{moves_html}</ul>' if moves_html else ""   # 沒有 PvP 資料就不顯示招式列
    league_html = "".join(
        f'<div class="lrow"><span class="lname">{esc(n)}</span><span class="lbar"><i style="width:{w}%"></i></span>'
        f'<span class="lrk">{S["lg_row"].format(rank="#" + str(rk), total=tot, score=sc)}</span></div>'
        for n, w, rk, tot, sc in e["leagues"])
    league_card = (f'<section class="card"><h2>{esc(S["lg_h"].format(name=name))}</h2><div class="league">{league_html}</div>'
                   f'<p class="note">{e["league_note"]}</p><p class="foot-t">{credit_html(lang)}</p></section>') if league_html else ""
    # 圖鑑相鄰（只在有靜態頁的寶可夢之間移動）與同屬性熱門
    by_dex = sorted(pool, key=lambda x: (x["dex"], x["rank"]))
    i = next(k for k, x in enumerate(by_dex) if x["slug"] == slug)
    prv = by_dex[i - 1] if i > 0 else None
    nxt = by_dex[i + 1] if i + 1 < len(by_dex) else None
    nav2 = ""
    if prv or nxt:
        a = f'<a class="pv" href="../{prv["slug"]}/"><small>{esc(S["prev"])}</small>{esc(T["names"][prv["slug"]])}</a>' if prv else '<span></span>'
        b = f'<a class="nx" href="../{nxt["slug"]}/"><small>{esc(S["next"])}</small>{esc(T["names"][nxt["slug"]])}</a>' if nxt else '<span></span>'
        nav2 = f'<div class="nav2">{a}{b}</div>'
    mine = set(e["type_ids"])
    same = [x for x in pool if x["slug"] != slug and mine & set(x["type_ids"])]
    same.sort(key=lambda x: (x["type_ids"][0] not in mine, x["rank"]))
    grid = "".join(f'<a href="../{x["slug"]}/"><img src="{esc(x["img"])}" alt="" width="56" height="56" loading="lazy">'
                   f'{esc(T["names"][x["slug"]])}</a>' for x in same[:8])
    grid_html = f'<p class="sub" style="margin:0 0 10px">{esc(S["same"])}</p><div class="grid">{grid}</div>' if grid else ""
    # 頁首的同系列切換：有這個語言靜態頁的連過去，沒有的只顯示名稱與 CP
    fam_html = B.family_strip(t["name"], S["fam_h"], lambda n: T["all"][n],
                              lambda n: f"../{B.SLUG_OF[n]}/" if n in B.SLUG_OF else None, S["lv"])
    rv_data = B.rv_data_json(p, slug, lang, S["rv"])
    ld = json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": S["site"], "item": f"{ORIGIN}/{lang}/"},
        {"@type": "ListItem", "position": 2, "name": S["hub_name"], "item": f"{ORIGIN}/{lang}/cp/"},
        {"@type": "ListItem", "position": 3, "name": name, "item": url}]}, ensure_ascii=False).replace("</", "<\\/")
    return f"""<!doctype html>
<html lang="{S['html_lang']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8866689605007086" crossorigin="anonymous"></script>
<script src="{R}js/analytics.js"></script>
<script src="{R}config.js"></script>
<script src="{R}js/pageview-counter.js" defer></script>
<link rel="icon" type="image/png" sizes="192x192" href="{R}img/masterball.png">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
{B.alternates(slug)}
<meta name="robots" content="index,follow">
<meta property="og:type" content="article">
<meta property="og:site_name" content="{esc(S['site'])}">
<meta property="og:title" content="{esc(og_title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{esc(p['imageUrl'])}">
<meta property="og:locale" content="{S['og_locale']}">
<script type="application/ld+json">{ld}</script>
<link rel="stylesheet" href="{R}css/cp-static.css">
<link rel="stylesheet" href="{R}css/site-i18n.css">
</head>
<body style="--accent:{c1};--accent2:{c2}">
{site_header(lang, "../../", "c", dict([("zh", R + "cp/" + slug + "/")] + [(l, R + l + "/cp/" + slug + "/") for l in LANGS]))}
<div class="wrap">
  <nav class="crumb" aria-label="{esc(S['crumb_aria'])}">
    <a href="../../">{esc(S['site'])}</a> ›
    <a href="../">{esc(S['hub_name'])}</a> ›
    <span>{esc(name)}</span>
  </nav>
  <aside class="site-ad" aria-label="{esc(S['ad'])}" data-ad-reserved><span class="site-ad-label">{esc(S['ad'])}</span><div class="site-ad-ph"></div></aside>

  <header class="card hero">
    <div class="band"></div>
    <div class="hero-main">
      <img class="sprite" src="{esc(p['imageUrl'])}" alt="{esc(name)}" width="120" height="120">
      <div class="hero-txt">
        <div class="dexno">#{p['id']}</div>
        <h1>{esc(S['h1'].format(name=name))}</h1>
        <div class="types">{types_html}</div>
      </div>
    </div>{fam_html}
    <div class="h-grid">
      <div class="h-tile"><span class="h-lab">{esc(S['t15'])}</span><b>{cp15}</b><span class="h-lv">{S['lv']}15</span></div>
      <div class="h-tile main"><span class="h-lab">{esc(S['t20'])}</span><b>{cp20}</b><span class="h-lv">{S['lv']}20</span></div>
      <div class="h-tile"><span class="h-lab">{esc(S['t25'])}</span><b>{cp25}</b><span class="h-lv">{S['lv']}25{' · ' + esc(wx_txt) if wx_txt else ''}</span></div>
    </div>
    <p class="hundo-note">{S['hundo_note']}</p>{fake_html}
    <div class="chips">
      <span class="pill">{esc(S['pill_max'])} <b>{S['lv']}40 {cp40}</b></span><span class="pill"><b>{S['lv']}50 {cp50}</b></span><span class="pill"><b>{S['lv']}51 {cp51}</b></span>
      <span class="pill">{S['stats_pill'].format(a=p['atk'], d=p['def'], s=p['sta'])}</span>
    </div>
    <p class="lead">{e['lead']}</p>
  </header>

  <section class="card" id="rev">
    <h2>{esc(S['rev_h'].format(name=name))}</h2>
    <p class="sub">{esc(S['rev_sub'])}</p>
    <form class="rv" id="rvForm">
      <label>{esc(S['f_cp'])}<input id="rvCp" type="number" inputmode="numeric" min="10" placeholder="{esc(S['ph_cp'].format(cp20=cp20))}"></label>
      <label>{esc(S['f_hp'])}<input id="rvHp" type="number" inputmode="numeric" min="10" placeholder="{esc(S['ph_hp'])}"></label>
      <label>{esc(S['f_lv'])}<select id="rvLv"><option value="">{esc(S['lv_any'])}</option><option value="15">{esc(S['lv15'])}</option><option value="20">{esc(S['lv20'])}</option><option value="25">{esc(S['lv25'])}</option></select></label>
      <button type="submit">{esc(S['btn'])}</button>
    </form>
    <div id="rvOut" aria-live="polite"></div>
  </section>

  <section class="card">
    <h2>{esc(S['ivt_h'].format(name=name))}</h2>
    <p class="sub">{esc(S['ivt_sub'])}</p>
    <div class="tbl-wrap">{iv_table(p, S)}</div>
    <div class="iv-legend">
      <span><i style="background:#e63946"></i>15</span><span><i style="background:#2b6cb0"></i>14</span>
      <span><i style="background:#2f9e57"></i>13</span><span><i style="background:#d98324"></i>12</span>
      <span><i style="background:#8a8f98"></i>11</span>
    </div>
  </section>

  <section class="card">
    <h2>{esc(S['cpt_h'].format(name=name))}</h2>
    <p class="sub">{S['cpt_sub']}</p>
    <div class="tbl-wrap">
      <table class="cp">
        <caption>{esc(S['cpt_cap'].format(name=name))}</caption>
        <thead><tr><th>{esc(S['th_lv'])}</th><th>{esc(S['th_max'])}</th><th>{esc(S['th_min'])}</th><th>{esc(S['th_note'])}</th></tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
    <p class="foot-t">{esc(S['cpt_foot'].format(bb=B.BB, max=B.MAX_LEVEL))}</p>
  </section>

  <section class="card">
    <h2>{esc(S['mu_h'].format(name=name))}</h2>
    <div class="matchup">
      <div class="mg"><span class="mlab">{esc(S['weak'])}</span>{weak_html}</div>
      <div class="mg"><span class="mlab">{esc(S['resist'])}</span>{resist_html}</div>
    </div>
    <p class="note">{e['note']}</p>
  </section>

  <section class="card">
    <h2>{esc(S['role_h'].format(name=name))}</h2>
    <p class="role">{e['role']}</p>
    {moves_ul}
  </section>

  {league_card}

  <section class="card">
    <h2>{esc(S['rel_h'])}</h2>
    {nav2}
    {grid_html}
  </section>

  <div style="text-align:center;margin-top:8px"><a class="cta" href="../">{esc(S['cta'])}</a></div>

  <p class="pagefoot"><a href="../../">{esc(S['site'])}</a> · {esc(S['foot_tag'])}</p>
  <p class="pagefoot"><a href="{R}trade-list/?lang={lang}">{esc(S['trade'])}</a> · <a href="{R}about/">{esc(S['about'])}</a> · <a href="{R}privacy/#en">{esc(S['privacy'])}</a> · <a href="{R}disclaimer/">{esc(S['disclaimer'])}</a></p>
  <p class="pagefoot">{lang_nav(slug, lang, R)}</p>
</div>

<a class="fab" href="../" aria-label="{esc(S['fab'])}">🔍 <span>{esc(S['fab'])}</span></a>
<script type="application/json" id="rvData">{rv_data}</script>
<script src="{R}js/cp-reverse.js" defer></script>
<script src="{R}js/ads.js" defer></script>
</body>
</html>"""


def hub_alternates():
    out = [f'<link rel="alternate" hreflang="{l}" href="{ORIGIN}/{l}/cp/">' for l in LANGS]
    out.append(f'<link rel="alternate" hreflang="x-default" href="{ORIGIN}/en/cp/">')
    return "\n".join(out)


def build_hub(lang, T, pool, n_all):
    S = STR[lang]; H = HOME[lang]; R = "../../"; n = len(pool)
    url = f"{ORIGIN}/{lang}/cp/"
    hub_json = json.dumps({"lv": S["lv"], "cp": S["f_cp"], "none": H["hub_none"], "more": H["hub_more"], "err": H["hub_err"], "img": IMG_PREFIX},
                          ensure_ascii=False).replace("</", "<\\/")
    tiles = []
    for x in sorted(pool, key=lambda x: (x["dex"], x["rank"])):
        nm = T["names"][x["slug"]]
        key = " ".join([nm.lower(), str(x["dex"]), x["en"].lower(), x["slug"].replace("_", " ")])
        tiles.append(f'<a href="{x["slug"]}/" data-k="{esc(key)}"><img src="{esc(x["img"])}" alt="" width="48" height="48" loading="lazy">'
                     f'<span><b class="tn">{esc(nm)}</b><span class="lvc l20">{esc(S["lv"])}20 <b>{x["cp20"]}</b></span></span></a>')
    return f"""<!doctype html>
<html lang="{S['html_lang']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8866689605007086" crossorigin="anonymous"></script>
<script src="{R}js/analytics.js"></script>
<script src="{R}config.js"></script>
<script src="{R}js/pageview-counter.js" defer></script>
<link rel="icon" type="image/png" sizes="192x192" href="{R}img/masterball.png">
<title>{esc(S['hub_title'])}</title>
<meta name="description" content="{esc(S['hub_desc'].format(n=n))}">
<link rel="canonical" href="{url}">
{hub_alternates()}
<meta name="robots" content="index,follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{esc(S['site'])}">
<meta property="og:title" content="{esc(S['hub_h1'])}">
<meta property="og:description" content="{esc(S['hub_desc'].format(n=n))}">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="{S['og_locale']}">
<link rel="stylesheet" href="{R}css/cp-static.css">
<link rel="stylesheet" href="{R}css/site-i18n.css">
</head>
<body>
{site_header(lang, "../", "c", dict([("zh", R + "?tab=cp-checker-app")] + [(l, R + l + "/cp/") for l in LANGS]))}
<div class="wrap">
  <nav class="crumb" aria-label="{esc(S['crumb_aria'])}"><a href="../">{esc(S['site'])}</a> › <span>{esc(S['hub_name'])}</span></nav>
  <aside class="site-ad" aria-label="{esc(S['ad'])}" data-ad-reserved><span class="site-ad-label">{esc(S['ad'])}</span><div class="site-ad-ph"></div></aside>
  <section class="xhero cp">
    <h1>{esc(S['hub_h1'])}</h1>
    {S['hub_intro']}
    <div class="lvlegend"><span class="lvc l15">{esc(S['t15'])} · {esc(S['lv'])}15</span><span class="lvc l20">{esc(S['t20'])} · {esc(S['lv'])}20</span><span class="lvc l25">{esc(S['t25'])} · {esc(S['lv'])}25</span></div>
  </section>
  <section class="card">
    <input class="hubq" id="hubq" type="search" placeholder="{esc(S['hub_q'])}" aria-label="{esc(S['hub_q'])}">
    <p class="sub">{esc(H['hub_search_note'].format(n=n_all))}</p>
    <p class="sub" id="resmsg" hidden></p>
    <div class="hub rows" id="res" hidden></div>
    <div id="popwrap">
      <h2>{esc(H['hub_popular'])}</h2>
      <p class="sub">{esc(S['hub_count'].format(n=n))}</p>
      <div class="hub" id="hub">{''.join(tiles)}</div>
    </div>
  </section>
  <p class="pagefoot"><a href="{R}trade-list/?lang={lang}">{esc(S['trade'])}</a> · <a href="{R}about/">{esc(S['about'])}</a> · <a href="{R}privacy/#en">{esc(S['privacy'])}</a> · <a href="{R}disclaimer/">{esc(S['disclaimer'])}</a></p>
  <p class="pagefoot">{lang_nav('', lang, R)}</p>
</div>
<script type="application/json" id="hubL">{hub_json}</script>
<script src="{R}js/cp-hub.js" defer></script>
<script src="{R}js/ads.js" defer></script>
</body>
</html>"""


def write_all_json(lang, T, targets):
    """/<lang>/cp/all.json：[名稱, 圖鑑編號, Lv15, Lv20, Lv25, Lv40, Lv50 的 100% CP, slug（有靜態頁才有）, 圖檔名, 英文名]。"""
    tslug = {t["name"]: t["slug"] for t in targets}
    en_all = TERMS_EN_ALL
    rows = []
    for p in sorted(B.CP_DATA.values(), key=lambda p: (p["id"], p["name"])):
        rows.append([T["all"][p["name"]], p["id"]] + [B.cp_at(p, L, 15) for L in (15, 20, 25, 40, 50)]
                    + [tslug.get(p["name"], ""), p["imageUrl"].replace(IMG_PREFIX, ""), en_all[p["name"]].lower()])
    data = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(ROOT, lang, "cp", "all.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write(data)
    return len(rows)


def home_alternates():
    out = [f'<link rel="alternate" hreflang="{l}" href="{ORIGIN}/{l}/">' for l in LANGS]
    out.append(f'<link rel="alternate" hreflang="x-default" href="{ORIGIN}/en/">')
    return "\n".join(out)


def build_home(lang):
    S = STR[lang]; H = HOME[lang]; R = "../"
    url = f"{ORIGIN}/{lang}/"
    # 英文版已經有自己的交換相關頁（build_tradable_index／build_trade_guide／build_bg_index 產生），
    # 英文首頁另外列一區，「只有中文」的連結就不再放背卡一覽
    en_guides = ""
    if lang == "en":
        en_guides = f"""
  <section class="card">
    <h2>Trading guides</h2>
    <p class="more" style="margin:0"><a href="tradable/">Pokémon that can’t be traded</a> · <a href="trade-guide/">Trade guide: Stardust costs, Special, Lucky &amp; Remote Trades</a> · <a href="backgrounds/">Backgrounds list</a></p>
  </section>"""
    more = " · ".join(f'<a href="{R}{p}" hreflang="zh-Hant">{esc(n)}</a>' for p, n in zip(MORE_PATHS, H["more_links"])
                      if not (en_guides and p == "backgrounds/"))
    ld = json.dumps({"@context": "https://schema.org", "@type": "WebSite", "name": S["site"], "url": url,
                     "inLanguage": S["html_lang"]}, ensure_ascii=False).replace("</", "<\\/")
    return f"""<!doctype html>
<html lang="{S['html_lang']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8866689605007086" crossorigin="anonymous"></script>
<script src="{R}js/analytics.js"></script>
<script src="{R}config.js"></script>
<script src="{R}js/pageview-counter.js" defer></script>
<link rel="icon" type="image/png" sizes="192x192" href="{R}img/masterball.png">
<title>{esc(H['home_title'])}</title>
<meta name="description" content="{esc(H['home_desc'])}">
<link rel="canonical" href="{url}">
{home_alternates()}
<meta name="robots" content="index,follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{esc(S['site'])}">
<meta property="og:title" content="{esc(H['home_title'])}">
<meta property="og:description" content="{esc(H['home_desc'])}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{ORIGIN}/trade-list/assets/brand/og.png">
<meta property="og:locale" content="{S['og_locale']}">
<script type="application/ld+json">{ld}</script>
<link rel="stylesheet" href="{R}css/cp-static.css">
<link rel="stylesheet" href="{R}css/site-i18n.css">
</head>
<body>
{site_header(lang, "", "", dict([("zh", R)] + [(l, R + l + "/") for l in LANGS]))}
<div class="wrap">
  <aside class="site-ad" aria-label="{esc(S['ad'])}" data-ad-reserved><span class="site-ad-label">{esc(S['ad'])}</span><div class="site-ad-ph"></div></aside>
  <section class="xhero">
    <h1>{esc(H['home_h1'])}</h1>
    <p>{esc(H['home_lead'])}</p>
    <div class="xhero-cta">
      <a class="xbtn" href="{R}trade-list/?lang={lang}">📋 {esc(H['c_trade_t'])} →</a>
      <a class="xbtn ghost" href="cp/">💯 {esc(H['c_cp_t'])}</a>
    </div>
  </section>
  <div class="tools">
    <a class="tool t" href="{R}trade-list/?lang={lang}"><span class="ico">📋</span><b>{esc(H['c_trade_t'])}</b><span>{esc(H['c_trade_d'])}</span></a>
    <a class="tool c" href="cp/"><span class="ico">💯</span><b>{esc(H['c_cp_t'])}</b><span>{esc(H['c_cp_d'])}</span></a>
    <a class="tool p" href="pvp-ranker/"><span class="ico">⚔️</span><b>{esc(H['c_pvp_t'])}</b><span>{esc(H['c_pvp_d'])}</span></a>
  </div>{en_guides}
  <section class="card">
    <h2>{esc(H['more_t'])}</h2>
    <p class="sub" style="margin:0 0 8px">{esc(H['more_d'])}</p>
    <p class="more" style="margin:0">{more}</p>
  </section>
  <p class="pagefoot"><a href="{R}about/">{esc(S['about'])}</a> · <a href="{R}privacy/#en">{esc(S['privacy'])}</a> · <a href="{R}disclaimer/">{esc(S['disclaimer'])}</a></p>
  <p class="pagefoot">{lang_nav('', lang, R, home=True)}</p>
</div>
<script src="{R}js/ads.js" defer></script>
</body>
</html>"""


# ---------------- sitemap ----------------
def write_sitemap_block(urls_fp):
    """sitemap.xml 裡的多語言 /<lang>/cp/ 區塊；lastmod 只在頁面內容（指紋）改變時才換成今天。"""
    path = os.path.join(ROOT, "sitemap.xml")
    xml = open(path, encoding="utf-8", newline="").read()
    nl = "\r\n" if "\r\n" in xml else "\n"
    xml = re.sub(r"[ \t]*<!-- CP 多語言頁：[^\n]*\n", "", xml)
    pat = "|".join(LANGS)
    xml = re.sub(r"[ \t]*<url>\s*<loc>" + re.escape(ORIGIN) + r"/(?:" + pat + r")/(?:cp/[^<]*|pvp-ranker/)?</loc>.*?</url>[ \t]*\r?\n", "", xml, flags=re.S)
    state_path = os.path.join(ROOT, "data", "cp_static_i18n_lastmod.json")
    try:
        with open(state_path, encoding="utf-8") as f:
            old = json.load(f)
    except (OSError, ValueError):
        old = {}
    today = datetime.date.today().isoformat()
    state = {u: {"fp": fp, "lastmod": (old.get(u) or {}).get("lastmod") if (old.get(u) or {}).get("fp") == fp else today}
             for u, fp in urls_fp.items()}
    for u in state:
        state[u]["lastmod"] = state[u]["lastmod"] or today
    with open(state_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(state, f, ensure_ascii=False, indent=1, sort_keys=True); f.write("\n")
    lines = ["  <!-- CP 多語言頁：由 scripts/build_cp_static_i18n.py 自動產生，勿手改此區塊 -->"]
    for u in urls_fp:
        lines += ["  <url>", f"    <loc>{u}</loc>", f"    <lastmod>{state[u]['lastmod']}</lastmod>",
                  f"    <priority>{'0.7' if re.search(r'/[a-z]{2}/$', u) else ('0.5' if u.endswith('/cp/') else '0.6')}</priority>", "  </url>"]
    xml = xml.replace("</urlset>", nl.join(lines) + nl + "</urlset>")
    open(path, "w", encoding="utf-8", newline="").write(xml)


def main():
    targets = [t for t in B.TARGET_LIST if t["name"] in B.CP_DATA]
    terms = load_terms(targets)
    global TERMS_EN_ALL
    TERMS_EN_ALL = terms["en"]["all"]
    en_names = terms["en"]["names"]
    pool = []
    for rank, t in enumerate(targets):
        p = B.CP_DATA[t["name"]]; d = B.pdx_of(t["name"], p["id"])
        pool.append({"slug": t["slug"], "dex": p["id"], "rank": rank, "img": p["imageUrl"], "cp20": B.cp_at(p, 20, 15),
                     "type_ids": d["types"] if d else [], "en": en_names[t["slug"]]})
    urls_fp = {}
    for lang in LANGS:
        T = terms[lang]
        base = os.path.join(ROOT, lang, "cp")
        for t in targets:
            page = build_page(t, lang, T, pool)
            out = os.path.join(base, t["slug"])
            os.makedirs(out, exist_ok=True)
            with open(os.path.join(out, "index.html"), "w", encoding="utf-8", newline="\n") as f:
                f.write(page)
            urls_fp[f"{ORIGIN}/{lang}/cp/{t['slug']}/"] = hashlib.sha1(page.encode("utf-8")).hexdigest()[:16]
        n_all = write_all_json(lang, T, targets)
        hub = build_hub(lang, T, pool, n_all)
        with open(os.path.join(base, "index.html"), "w", encoding="utf-8", newline="\n") as f:
            f.write(hub)
        urls_fp[f"{ORIGIN}/{lang}/cp/"] = hashlib.sha1(hub.encode("utf-8")).hexdigest()[:16]
        home = build_home(lang)
        with open(os.path.join(ROOT, lang, "index.html"), "w", encoding="utf-8", newline="\n") as f:
            f.write(home)
        urls_fp[f"{ORIGIN}/{lang}/"] = hashlib.sha1(home.encode("utf-8")).hexdigest()[:16]
    urls_fp.update(PV.generate(terms, lang_nav))   # /<lang>/pvp-ranker/
    write_sitemap_block(urls_fp)
    print(f"已產生 {len(LANGS)} 種語言 × {len(targets)} 隻 = {len(LANGS) * len(targets)} 頁，加上 {len(LANGS)} 個列表頁；sitemap.xml 已更新")


if __name__ == "__main__":
    main()
