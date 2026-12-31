# -*- coding: utf-8 -*-
"""
產生 /demo/trade-list/：交換清單產生器的作品展示版。

由 trade-list/index.html 轉換而來，兩邊共用同一份資料、圖片與 JS（<base href="/trade-list/">）。
作品介紹頁 demo/index.html 是手寫的，這支腳本不會碰它。

    python scripts/build_demo.py          # 重新產生
    python scripts/build_demo.py --check  # 只檢查產出檔是不是最新的（不寫檔，過期時結束碼 1）

什麼時候要跑：改過 trade-list/index.html 之後。只改 data/、assets/、calendar.js 不用跑。

和正式頁的差別：
- 沒有 AdSense、沒有贊助按鈕、不計入全站瀏覽數。
- 不顯示登入、工具箱選單、說明文章與頁尾，換成一條「作品展示版」的橫條。
- 沒有交換廣場：切換列、刊登按鈕、下載後的詢問、連結程式（trade-hub/）都拿掉。
- noindex，也不帶 canonical / hreflang / JSON-LD（內容和正式頁相同，不該進搜尋結果）。
- 本機儲存的鍵一律加上 demo: 前綴；Firebase 用另一個 app 名稱，登入狀態和正式站分開。
  兩者同網域，不隔開的話範例清單會蓋掉使用者自己的清單，或被同步進他的帳號。
- 第一次打開時放入 demo_seed.json 的範例清單。

每個取代都要求「剛好出現一次」，正式頁改寫到對不上時會直接報錯，不會默默產出有廣告或沒隔離的頁面。
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "trade-list", "index.html")
SEED = os.path.join(ROOT, "scripts", "demo_seed.json")
OUT = os.path.join(ROOT, "demo", "trade-list", "index.html")

ISOLATE = """<base href="/trade-list/">
<script>
/* 展示版和正式站同網域：本機儲存加上前綴，才不會動到使用者在正式站的清單 */
(function(){
  var P='demo:', L; try{ L=window.localStorage; }catch(e){ return; }
  var S=Storage.prototype, get=S.getItem, set=S.setItem, del=S.removeItem;
  S.getItem=function(k){ return get.call(this, this===L?P+k:k); };
  S.setItem=function(k,v){ return set.call(this, this===L?P+k:k, v); };
  S.removeItem=function(k){ return del.call(this, this===L?P+k:k); };
  try{
    if(!L.getItem('tradeListData')) L.setItem('tradeListData', JSON.stringify(__SEED__));
    ['tlSeenIntro','tlSeenHubTip'].forEach(function(k){ L.setItem(k,'1'); });   // 不跳歡迎視窗與新功能提示
  }catch(e){}
})();
</script>"""

STYLE = """<style>
  .demoBar{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px 16px;padding:10px 16px;
    background:var(--card);border-bottom:1px solid var(--line);font-size:13px;line-height:1.5;color:var(--mut)}
  .demoBar a{color:var(--fg);font-weight:700;text-underline-offset:3px;padding:4px 0}
  body.editmode .demoBar{display:none}
  .hTools,.authBox,.tlSupport,.saveSup,#supMask,.tlGuide,.tlFoot{display:none!important}
  .hBrand{padding-right:0}
  .tlHdr{grid-template-areas:"brand brand brand" "rule rule rule" "prefs prefs prefs"}
  .demoFoot{max-width:600px;margin:0 auto;padding:8px 16px 48px;text-align:center;font-size:13px;line-height:1.8;color:var(--mut)}
  .demoFoot a{color:var(--mut)}
  @media(min-width:1000px){
    .tlHdr{grid-template-areas:"brand brand prefs prefs"}
    .hRule{display:none}
  }
</style>
</head>"""

BAR = """<body>
<div class="demoBar"><span>作品展示版</span><a href="/demo/">← 回作品介紹</a><a href="https://pogokit.com/trade-list/">前往正式網站</a></div>"""

FOOT = """<footer class="demoFoot">非官方的玩家工具，與遊戲官方無關。<a href="/privacy/">隱私權政策</a></footer>
<canvas id="cv" style="display:none"></canvas>"""


def once(s, old, new, what):
    n = s.count(old)
    if n != 1:
        sys.exit(f"[X] {what}：在 trade-list/index.html 找到 {n} 處，應該剛好 1 處。請更新 build_demo.py 的對應規則。")
    return s.replace(old, new)


def once_re(s, pat, new, what, count=1):
    s, n = re.subn(pat, lambda m: new, s, flags=re.S)
    if n != count:
        sys.exit(f"[X] {what}：找到 {n} 處，應該是 {count} 處。請更新 build_demo.py 的對應規則。")
    return s


def build():
    s = open(SRC, encoding="utf-8", newline="").read().replace("\r\n", "\n")
    seed = json.dumps(json.load(open(SEED, encoding="utf-8")), ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    # 廣告、瀏覽計數
    s = once_re(s, r'<script async src="https://pagead2\.googlesyndication\.com/[^>]*></script>\n', "", "AdSense 載入碼")
    s = once(s, '<script src="../js/ads.js" defer></script>\n', "", "ads.js")
    s = once_re(s, r'<!-- 全站瀏覽計數。[^\n]*-->\n<script src="\.\./js/pageview-counter\.js" defer></script>\n', "", "瀏覽計數")

    # 搜尋引擎
    s = once(s, '<meta name="robots" content="index,follow">', '<meta name="robots" content="noindex">', "robots")
    s = once_re(s, r'<link rel="canonical"[^>]*>\n', "", "canonical")
    s = once_re(s, r'<link rel="alternate" hreflang="[^>]*>\n', "", "hreflang", count=8)
    s = once_re(s, r'<script type="application/ld\+json">.*?</script>\n', "", "JSON-LD")

    # 隔離與範例清單：要排在所有其他腳本之前
    s = once(s, '<meta charset="utf-8">', '<meta charset="utf-8">\n' + ISOLATE.replace("__SEED__", seed), "charset")
    s = once(s, "initializeApp(window.firebaseConfig)", "initializeApp(window.firebaseConfig,'demo')", "Firebase app 名稱")

    # 交換廣場（要登入，展示版不放）
    s = once_re(s, r'<link rel="stylesheet" href="\.\./trade-hub/nav\.css[^>]*>\n', "", "交換廣場的樣式")
    s = once_re(s, r'<!-- 交換清單｜交換廣場 -->\n<nav id="tbNav".*?</nav>\n', "", "交換廣場的切換列")
    s = once_re(s, r'[ ]*<button type="button" class="btn tbPost" id="tbPost">[^\n]*</button>\n', "", "刊登按鈕")
    s = once_re(s, r'[ ]*<div class="tbAsk">[^\n]*</div>\n', "", "下載後的刊登詢問", count=2)
    s = once_re(s, r'<!-- 交換廣場的切換、刊登按鈕、未讀數。[^\n]*-->\n<script defer src="\.\./trade-hub/link\.js[^>]*></script>\n', "", "交換廣場的連結程式")

    # 畫面
    s = once(s, "function showSupportModal(){", "function showSupportModal(){ return;", "下載後的贊助視窗")
    s = once(s, "</style>\n</head>", "</style>\n" + STYLE, "樣式")
    s = once_re(s, r"<body>", BAR, "body")
    s = once(s, '<canvas id="cv" style="display:none"></canvas>', FOOT, "頁尾")

    s = s.replace("<!doctype html>\n", "<!doctype html>\n<!-- 由 scripts/build_demo.py 產生，不要手改；要改請改 trade-list/index.html 或產生器 -->\n", 1)

    left = [w for w in ("pagead2.googlesyndication", "js/ads.js\"", "pageview-counter.js\"", "../trade-hub/", 'id="tbNav"', "tbPost", "tbAsk") if w in s]
    if left:
        sys.exit(f"[X] 產出檔還留著：{left}")
    return s


def main():
    html = build()
    if "--check" in sys.argv:
        cur = open(OUT, encoding="utf-8", newline="").read().replace("\r\n", "\n") if os.path.exists(OUT) else ""
        ok = cur == html
        print("展示版是最新的" if ok else "展示版過期了，請跑 python scripts/build_demo.py")
        sys.exit(0 if ok else 1)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(html)
    print(f"已產生 {os.path.relpath(OUT, ROOT)}（{len(html.encode('utf-8')) // 1024} KB）")


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass
    main()
