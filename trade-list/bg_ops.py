"""背卡人工修正（data/bg_overrides.json）的套用邏輯。

build_data.py（完整重建，會上網抓 wiki）和 apply_bg.py（快速重建，只用已經抓好的
backgrounds.raw.json）都呼叫這裡，兩條路得到的 backgrounds.json 才會一樣。

bg_overrides.json 的格式：
  {
    "version": 1, "updated": "YYYY-MM-DD", "note": "...",
    "order": ["卡片 image_name", ...],    ← 背卡一覽頁的顯示順序（只有 build_bg_index.py 用）
    "ops": [ {"card": ..., "op": ...}, ... ]
  }

op 一覽：
  addCard   新建來源沒收錄的卡（type / name / image_url）
  setCard   改卡片欄位（name、zh 中文名、date 日期、type、image_url、mon_order）；值為 null = 刪掉該欄位
  hideCard  整張卡不顯示（編輯器的「刪除背卡」）；可帶 redirect = 另一張卡，選過這張的人會被轉過去
  mergeCard 整張卡併進另一張（into）；選過這張的人一樣會被轉到 into
  add       加一隻寶可夢（mon）
  set       改一隻寶可夢的欄位（key + fields）
  remove    刪一隻寶可夢（key）

轉址（bg_redirects.json）：交易清單裡使用者存的是背卡圖片路徑（bg），卡被刪掉或合併後，
舊清單還指著舊圖。apply() 會整理出 {舊圖檔名: 目標卡 image_name}，交易清單載入清單時換成目標卡的圖。

mon_order 是卡上寶可夢的顯示順序（bg_key 清單，用「套用修正之後」的 key）。
它只用來排序，不會留在輸出的 JSON 裡。
"""
import os, re


def dedup_mons(entries):
    """同一張卡去重。key 必須含 form/costume/ckey，否則三隻造型皮卡丘會被併成一隻普通皮卡丘。"""
    agg = {}
    for e in entries:
        k = (e["dex"], e.get("form"), e.get("costume"), e.get("ckey"), e["gmax"], e["dynamax"], e["shadow"])
        a = agg.get(k)
        if a is None:
            agg[k] = dict(e); continue
        a["shiny"] = a["shiny"] or e["shiny"]
        for f in ("wiki", "sprite", "sprite_shiny"):     # 兩來源互補：誰有圖就用誰的（Fandom 才有獨立異色圖）
            if not a.get(f) and e.get(f): a[f] = e[f]
    return list(agg.values())


def tidy_mons(entries, final=False):
    """去重 + 排序 + 拿掉空欄位（JSON 保持精簡）。final=True 時連中間欄位 wiki/ckey 一起拿掉。"""
    out = sorted(dedup_mons(entries),
                 key=lambda x: (x["dex"], str(x.get("form")), str(x.get("costume")), str(x.get("ckey")),
                                x["gmax"], x["dynamax"], x["shadow"]))
    for o in out:
        for k in ("form", "costume", "wiki", "ckey", "sprite", "sprite_shiny"):
            if o.get(k) is None: o.pop(k, None)
        if final:
            o.pop("wiki", None); o.pop("ckey", None)
    return out


def spr_key(s):
    """sprite 欄位正規化成「同一個名字」。
    ⚠ 兩端看到的值不一樣：build_data 手上是遠端網址（…/GO0133Explorer.png），
    bg-editor 讀的是 backgrounds.local.json（assets/img/wiki_GO0133Explorer.png）。
    不統一的話 key 對不起來，人工修正會全部靜靜失效。
    → 去路徑、去 wiki_ 前綴，再套 fetch_assets.wiki_sprite_local 的同一套字元替換。"""
    if not s: return ""
    # Fandom 的網址是 .../images/3/37/Eevee_explorer.png/revision/latest?cb=… ——
    # 直接取最後一段會拿到「latest?cb=…」，而且 cb 每次都不一樣。
    m = re.search(r"/images/[0-9a-f/]+/([^/]+\.(?:png|jpg|jpeg|webp))/revision", s, re.I)
    n = m.group(1) if m else s.split("?")[0].rsplit("/", 1)[-1]
    if n.startswith("wiki_"): n = n[5:]
    return re.sub(r"[^A-Za-z0-9._-]", "_", n)


def bg_key(m):
    """條目在一張卡裡的識別碼。要能跨重建保持一致 → 只用會被寫進 JSON 的欄位。
    （bg-editor.html 的 bgKey() 必須跟這裡一模一樣）"""
    return "|".join([str(m["dex"]), m.get("form") or "", m.get("costume") or "",
                     *("1" if m.get(k) else "" for k in ("gmax", "dynamax", "shadow")),
                     spr_key(m.get("sprite"))])


def norm_op_key(k):
    """舊的 op 可能存了本機檔名版本的 key，比對前一起正規化（不必改既有的 overrides 檔）。"""
    p = str(k or "").split("|")
    if len(p) == 7: p[6] = spr_key(p[6])
    return "|".join(p)


def bg_file(url):
    """背卡圖片網址 → 本機檔名。與 fetch_assets.bg_local()、交易清單 index.html 的 bgFile() 規則相同。"""
    m = re.search(r"/images/[0-9a-f/]+/([^/]+\.(?:png|jpg|jpeg|webp))/revision", url or "", re.I)
    name = m.group(1) if m else os.path.basename((url or "").split("?")[0])
    return re.sub(r"[^A-Za-z0-9._-]", "_", name)


# 只用來排序、不留在輸出裡的卡片欄位
_TRANSIENT = ("mon_order",)


def apply(rows, ov, image_urls=None, warn=print, local_exists=None):
    """把 bg_overrides 的 ops 套到 rows（就地修改後回傳新的 rows 與統計）。

    image_urls(names) → {檔名: 網址}：addCard 沒有自帶圖片時去 Fandom 查網址。
    快速重建不上網，傳 None → 這種卡會記成「找不到圖片網址」。
    local_exists(path) → bool：addCard 指到本機圖（assets/bg/…）時檢查檔案在不在。
    """
    st = dict(removed=0, set=0, added=0, miss=0, card=0, new=0, missed=[], redirects={})
    redir = {}          # 被刪／被合併的卡 → (它的圖片網址, 要轉去的卡)
    by_name = {r["image_name"]: r for r in rows}
    drop = set()

    # ---- 先處理 addCard：來源還沒收錄的卡 ----
    # 必須跑在其他 op「之前」：後面的 add/set 才找得到這張卡，ops 的順序也就不用講究。
    new = [op for op in ov.get("ops", []) if op.get("op") == "addCard" and op.get("card")]
    if new:
        is_local = lambda u: isinstance(u, str) and u.startswith("assets/")
        want = {op["card"] for op in new if not op.get("image_url")}
        urls = {}
        if want and image_urls:
            try:
                urls = image_urls(want)
            except Exception as ex:                  # 沒網路／API 變動時不要讓整包重建掛掉
                warn(f"⚠ addCard 取圖網址失敗：{ex}"); urls = {}
        for op in new:
            nm = op["card"]
            if nm in by_name:
                # 來源後來自己收錄了 → 不要再建一張同名的，否則變成兩張重複卡
                st["miss"] += 1; st["missed"].append((nm, "來源已收錄，addCard 略過", "")); continue
            url = op.get("image_url") or urls.get(nm)
            if not url:
                st["miss"] += 1; st["missed"].append((nm, "addCard 找不到圖片網址", "")); continue
            if is_local(url) and local_exists and not local_exists(url):
                # 指到本機但檔案不在 → 現在講清楚，不要等到網站上才發現是破圖
                st["miss"] += 1; st["missed"].append((nm, f"addCard 的圖不存在：{url}", "")); continue
            r = {"type": op.get("type") or "location", "source": "manual",
                 "image_name": nm, "name": op.get("name") or "", "image_url": url, "pokemon": []}
            rows.append(r); by_name[nm] = r; st["new"] += 1

    # 每隻記下「套用任何修正之前」的 key。bg-editor 寫 set/remove 時用的是這個原始 key
    # （先改了一隻的圖、再刪掉它，remove 的 key 仍是改圖前的），所以比對時兩個都要認。
    for r in rows:
        for m in r["pokemon"]: m["_ok"] = bg_key(m)

    for op in ov.get("ops", []):
        kind = op.get("op")
        if kind == "addCard": continue                # 上面那輪處理過了
        r = by_name.get(op.get("card"))
        if not r:                                     # 卡不見了（來源改名／移除）→ 記一筆，不要靜靜吞掉
            st["miss"] += 1; st["missed"].append((op.get("card"), "整張卡不在了", op.get("key") or "")); continue
        # ---- 卡片層級：同一張卡被 Bulbapedia 與 Fandom 各收一次 → 預設合併，不是刪掉 ----
        if kind in ("mergeCard", "hideCard"):
            if kind == "mergeCard":
                dst = by_name.get(op.get("into"))
                if not dst: st["miss"] += 1; continue
                dst["pokemon"] = tidy_mons(dst["pokemon"] + r["pokemon"], final=True)
                redir[op["card"]] = (r.get("image_url"), op["into"])
            elif op.get("redirect"):
                redir[op["card"]] = (r.get("image_url"), op["redirect"])
            drop.add(op["card"]); st["card"] += 1
            continue
        # ---- 卡片層級：改卡片自己的欄位（卡名、中文名、日期、類型、圖片、寶可夢順序） ----
        if kind == "setCard":
            for k, v in (op.get("fields") or {}).items():
                # 卡名被改掉之前，先把來源原名（例如「Paris, France」）留在 aka：
                # 交換清單與 /backgrounds/ 的搜尋會比對它，舊名字與裡面的國家英文名照樣搜得到
                if k == "name" and v and r.get("name") and r["name"] != v and "aka" not in r:
                    r["aka"] = r["name"]
                if v is None: r.pop(k, None)
                else: r[k] = v
            st["card"] += 1
            continue
        if kind == "add":
            mon = {"dex": 0, "shiny": False, "dynamax": False, "shadow": False, "gmax": False}
            mon.update(op.get("mon") or {})
            r["pokemon"].append(mon); st["added"] += 1
            continue
        want = norm_op_key(op.get("key"))
        hit = [m for m in r["pokemon"] if bg_key(m) == want or m.get("_ok") == want]
        if not hit:                                   # 條目不見了（來源已修好？）→ 同上
            st["miss"] += 1; st["missed"].append((op.get("card"), "找不到這個條目", want)); continue
        for m in hit:
            if kind == "remove":
                r["pokemon"].remove(m); st["removed"] += 1
            else:
                for k, v in (op.get("fields") or {}).items():
                    if v is None: m.pop(k, None)
                    else: m[k] = v
                st["set"] += 1

    # 轉址：目標自己也被刪了就沿著它的轉址再找下去（防循環）；最後落在還在的卡才算數
    for src, (url, dst) in redir.items():
        if not url: continue       # 沒有圖的卡：交易清單本來就選不到它，不需要轉址
        seen = {src}
        while dst in drop and dst in redir and dst not in seen:
            seen.add(dst); dst = redir[dst][1]
        if url and dst in by_name and dst not in drop:
            st["redirects"][bg_file(url)] = dst
        else:
            st["missed"].append((src, "轉址目標不在了", str(dst))); st["miss"] += 1
    rows = [r for r in rows if r["image_name"] not in drop]
    for r in rows:
        r["pokemon"].sort(key=lambda x: (x["dex"], str(x.get("form")), str(x.get("costume")),
                                         x["gmax"], x["dynamax"], x["shadow"]))
        # 自訂順序：清單裡有的照清單排，沒列到的（之後新增的）維持編號順序接在後面
        order = r.get("mon_order")
        if order:
            pos = {k: i for i, k in enumerate(order)}
            big = len(order)
            r["pokemon"].sort(key=lambda x: pos.get(bg_key(x), big))
        for k in _TRANSIENT:
            r.pop(k, None)
        for m in r["pokemon"]:
            m.pop("_ok", None)
    return rows, st


def write_redirects(path, redirects, rows):
    """寫出 bg_redirects.json。目標卡沒有寶可夢（不會輸出）的不寫，交易清單找不到它反而會換掉原本的圖。"""
    import json
    live = {r["image_name"] for r in rows if r["pokemon"]}
    out = {k: v for k, v in sorted(redirects.items()) if v in live}
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"note": "交易清單用：被刪掉／合併的背卡 → 轉到哪張卡（舊圖檔名 → 卡片 image_name）。由 bg_ops.py 產生，勿手改。",
                   "redirects": out}, f, ensure_ascii=False, indent=1)
    return len(out)
