#!/usr/bin/env python3
"""產生 js/zh-search.js —— 繁簡通用搜尋用的字元對照表。

站上的名稱全是繁體(來源 PokeMiners 只有 i18n_chinesetraditional),
使用者打簡體會一個字都對不到。前端把「被搜尋的字串」與「使用者輸入」
都用這張表正規化成簡體再比對。

只收「站上資料實際出現、而且繁簡不同」的字(約 480 個 / 6KB),
不是整套 OpenCC 字典(那有兩萬多字,沒必要送到瀏覽器)。

什麼時候要重跑:新增了含中文的資料檔、或 data/ 的名稱來源換過。

    pip install opencc-python-reimplemented
    python scripts/build_zh_table.py
"""
import json, os, re, sys

try:
    import opencc
except ImportError:
    sys.exit("需要 opencc:pip install opencc-python-reimplemented")

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 所有可能被搜尋到的中文來源。漏掉某個檔的後果是「那些字轉不了」,
# 不會壞掉,但簡體搜尋會對不到 → 有新的中文資料檔記得加進來。
SOURCES = [
    "trade-list/data/names/zh.json",
    "trade-list/data/aliases.json",
    "trade-list/data/backgrounds.json",   # 背卡中文名（zh）與來源原名
    "data/pokemon_names_from_api.js",
    "data/pokemon_translation_map.js",
    "data/research.json",
    "data/raids.json",
    "data/eggs.json",
    "data/special_research.json",
]

TPL = '''/* 繁簡通用搜尋。
   站上的名稱全是繁體(來源 PokeMiners 只有 i18n_chinesetraditional,沒有簡體),
   所以使用者打「妙蛙种子」會一個字都對不到。

   做法:把「被搜尋的字串」與「使用者輸入」都正規化成簡體再比對。
   方向很重要 —— 繁→簡是多對一(發/髮→发),轉過去只會合併、不會產生歧義;
   反過來簡→繁是一對多,得試所有組合,會爆炸。

   這張表只收「站上資料實際出現、而且繁簡不同」的字({n} 個),不是整套 OpenCC 字典。
   由 scripts/build_zh_table.py 產生,不要手改。 */
(function(){{
  var T2S={tbl};
  // 只在有中文時才逐字轉,英數字的搜尋(charizard、pm25)完全不受影響
  window.zhNorm=function(s){{
    s=String(s==null?'':s);
    if(!/[\\u4e00-\\u9fff]/.test(s)) return s;
    var out='',c;
    for(var i=0;i<s.length;i++){{ c=s[i]; out+=(T2S[c]||c); }}
    return out;
  }};
  // 搜尋一律用這個:小寫 + 繁簡正規化。查詢與被查的字串「兩邊都要過」才對得起來
  window.zhLower=function(s){{ return window.zhNorm(String(s==null?'':s).toLowerCase()); }};
/*@LOOSE@*/
}})();
'''

# 寬鬆比對（交換清單、/backgrounds/、bg-editor 的搜尋用）。另外放一段、不走 .format，免得大括號要成對跳脫。
# zhLower 維持原樣：CP 查詢、編號篩選器等其他工具也用它，它們需要保留 #、逗號這些符號。
LOOSE = r'''
  // 寬鬆比對:全形→半形、去掉重音(pokémon→pokemon、día→dia)、小寫、繁簡,再拿掉空白與標點符號。
  // 「go fest 2026」「gofest2026」「GO-Fest 2026」都會變成 gofest2026 —— 寫法差異不用一個一個建別名。
  // 查詢和被查的字串兩邊都要過這個函式才對得起來。
  var PUNCT;
  try{ PUNCT=new RegExp('[\\s\\p{P}\\p{S}]+','gu'); }   // 所有語言的標點與符號(♀、×、・、「」…)
  catch(e){ PUNCT=/[\s!-\/:-@\[-`{-~\u00a0-\u00bf\u2000-\u206f\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]+/g; }   // 舊瀏覽器沒有 \p{}
  window.searchKey=function(s){
    s=String(s==null?'':s);
    if(s.normalize){ try{ s=s.normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC'); }catch(e){} }
    return window.zhLower(s).replace(PUNCT,'');
  };
  // 多個關鍵字:用空白或逗號分開,每一段都要對中(可以對中不同欄位,例如「fest 東京」「2025 日本」)
  window.searchTokens=function(q){
    // 「#25」「＃25」是在找編號 → 保留 # 前綴（各頁的編號比對會看它），不然 # 被拿掉後會對中一堆含 25 的造型代碼
    return String(q==null?'':q).split(/[\s,，、]+/).map(function(t){
      var m=/^[#＃](\d+)$/.exec(t); return m?'#'+m[1]:window.searchKey(t);
    }).filter(Boolean);
  };'''


def main():
    t2s = opencc.OpenCC("t2s")
    chars, missing = set(), []
    for rel in SOURCES:
        p = os.path.join(HERE, rel)
        if not os.path.exists(p):
            missing.append(rel); continue
        chars |= set(re.findall(r"[一-鿿]", open(p, encoding="utf-8").read()))

    m = {}
    for c in sorted(chars):
        s = t2s.convert(c)
        if s != c and len(s) == 1:      # 只收單字對單字,一對多的留給原字(不會更差)
            m[c] = s

    out = os.path.join(HERE, "js", "zh-search.js")
    open(out, "w", encoding="utf-8", newline="\n").write(
        TPL.format(n=len(m), tbl=json.dumps(m, ensure_ascii=False, separators=(",", ":")))
        .replace("/*@LOOSE@*/", LOOSE.strip("\n")))

    print(f"掃過 {len(SOURCES) - len(missing)} 個來源,漢字 {len(chars)} 個")
    print(f"繁簡不同而需要對照的:{len(m)} 個")
    print(f"已寫出 js/zh-search.js({os.path.getsize(out):,} bytes)")
    if missing:
        print("⚠ 找不到(略過):" + ", ".join(missing))


if __name__ == "__main__":
    main()
