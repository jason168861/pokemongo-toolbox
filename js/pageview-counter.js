/* 全站瀏覽計數 —— 把這一次載入加進 Firebase 的 pageviews/total。

   ⚠ 首頁不要載這支。index.html 裡有另一份計數器（用 Firebase SDK 的
     runTransaction，而且還負責把數字顯示出來），兩邊都跑會讓首頁被算兩次。
     這支負責「加一」，並把總數顯示在頁尾（「訪客總數」，跟首頁右下角那個同一個數字）。

   為什麼不用 Firebase SDK：
     cp/ 底下那些是輕量的 SEO 落地頁，為了一個計數器多背 100KB 的 SDK
     不划算。改用 REST + ETag 做 compare-and-swap，純 fetch，零依賴。

   為什麼要 compare-and-swap：
     REST 沒有原子性的「加一」。所以先讀值與 ETag，再用 if-match 寫回；
     期間有別人寫過的話 ETag 會對不上，Firebase 回 412，重讀重試。
     （已驗證：if-match 正確 → 200、錯誤 → 412，CORS 也有開放 ETag
      與 if-match，見 Access-Control-Expose-Headers / Allow-Headers。）

   失敗就算了：少算一次瀏覽無所謂，絕對不能影響頁面本身。

   顯示的位置：放在頁尾（footer / .foot / .pagefoot 後面），不做成首頁那種右下角浮動的 ——
     cp/ 頁右下角已經有「搜尋寶可夢」浮動鈕、交易清單底部有固定工具列，
     手機上還有 AdSense 的錨定廣告，浮動的計數器會跟它們疊在一起。
   文字跟著 <html lang> 換語言（cp/ 有 7 種語言）。數字等寫入成功才顯示；寫入失敗就顯示讀到的值。
*/
(function () {
    var cfg = window.firebaseConfig;
    var base = cfg && cfg.databaseURL;
    if (!base) return;                       // config.js 沒載到（本機開發）→ 靜默停用

    var URL_ = base.replace(/\/+$/, '') + '/pageviews/total.json';

    function bump(triesLeft) {
        if (triesLeft <= 0) return;          // 撞太多次就放棄，不要無限重試
        fetch(URL_, { headers: { 'X-Firebase-ETag': 'true' } })
            .then(function (res) {
                var etag = res.headers.get('ETag');
                return res.json().then(function (v) {
                    return { etag: etag, n: typeof v === 'number' ? v : 0 };
                });
            })
            .then(function (cur) {
                if (!cur.etag) { show(cur.n); return; }   // 讀不到 ETag 就沒辦法安全地加一（數字還是可以顯示）
                return fetch(URL_, {
                    method: 'PUT',
                    headers: { 'if-match': cur.etag, 'Content-Type': 'application/json' },
                    body: String(cur.n + 1)
                }).then(function (res) {
                    // 412 = 這中間有人寫過了，重讀最新值再試
                    if (res.status === 412) { if (triesLeft > 1) bump(triesLeft - 1); else show(cur.n); }
                    else show(res.ok ? cur.n + 1 : cur.n);
                });
            })
            .catch(function () { /* 計數器壞掉不能影響頁面 */ });
    }

    var LABEL = { zh: '訪客總數', en: 'Total visitors', ja: '総訪問者数', ko: '총 방문자 수',
                  fr: 'Visiteurs au total', de: 'Besucher insgesamt', es: 'Visitantes totales' };
    function show(total) {
        try {
            if (!(total > 0) || document.getElementById('pvTotal')) return;
            var lang = String(document.documentElement.lang || 'zh').slice(0, 2).toLowerCase();
            var st = document.createElement('style');
            st.textContent = '#pvTotal{display:flex;align-items:center;justify-content:center;gap:8px;margin:16px auto 20px;'
                + 'font-size:12.5px;line-height:1.3;opacity:.85;text-align:left}'
                + '#pvTotal img{width:22px;height:22px;flex:none}'
                + '#pvTotal b{display:block;font-size:15px;font-variant-numeric:tabular-nums;letter-spacing:.02em}';
            document.head.appendChild(st);
            var el = document.createElement('div');
            el.id = 'pvTotal';
            var img = document.createElement('img');
            img.src = '/img/masterball.png'; img.alt = ''; img.width = 22; img.height = 22;
            var txt = document.createElement('span'), b = document.createElement('b');
            txt.textContent = LABEL[lang] || LABEL.en;
            b.textContent = total.toLocaleString(lang === 'zh' ? 'zh-TW' : lang);
            txt.appendChild(b);
            el.appendChild(img); el.appendChild(txt);
            // 頁尾：各種頁面的頁尾長得不一樣，依序找；都沒有就放在頁面最後
            var foot = document.querySelector('#tlFoot, footer.site-footer, footer.foot, footer');
            var pf = document.querySelectorAll('.pagefoot');
            if (foot) foot.appendChild(el);
            else if (pf.length) pf[pf.length - 1].insertAdjacentElement('afterend', el);
            else document.body.appendChild(el);
        } catch (e) { /* 顯示失敗不影響頁面 */ }
    }

    // 等頁面載完再送，不要跟首屏搶頻寬（尤其 cp/ 是要跑 SEO 分數的頁面）
    function start() { setTimeout(function () { bump(3); }, 400); }
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
})();
