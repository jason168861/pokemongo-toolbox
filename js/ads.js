/* Manual AdSense placement settings.
 * Create a responsive Display ad unit in AdSense and paste its slot number here.
 * Leave empty to keep ad containers completely hidden until the unit is ready.
 */
(function () {
    'use strict';

    const PUBLISHER_ID = 'ca-pub-8866689605007086';
    const AD_SLOT_ID = '2584052803';

    // 蝦皮分潤連結：載入本檔的 <script> 加上 data-aff 的頁面(目前只有交易清單)，
    // 裝置時區是台灣的人，這一格改放分潤連結、不放上面的 AdSense 單元。
    // 只換這一格；自動廣告(<head> 的 adsbygoogle.js + AdSense 後台設定)完全不受影響。
    // 蝦皮台灣的連結只有台灣買得到，所以其他時區照舊顯示 AdSense。
    // 每個商品：u = 分潤連結；n = 卡片上的商品名(短一點，最多兩行)；img = 站內圖片(/img/aff/，正方形)。
    // n 和 img 都有的才會以「圖片卡」出現(手機一排 2 張、寬螢幕 3 張，隨機)；一個都沒有時退回不帶圖的文字卡。
    // 圖片 480×480 WebP(卡片最寬 230px，高解析螢幕也夠清楚)。
    const AFF_ITEMS = [
        { u: 'https://s.shopee.tw/907iJtaHl2', n: '圓陸鯊 大號絨毛玩偶', img: '/img/aff/aff-01.webp' },
        { u: 'https://s.shopee.tw/9KkYiWCkeg', n: '皮卡丘 精靈球擺飾', img: '/img/aff/aff-02.webp' },
        { u: 'https://s.shopee.tw/3LTLZUuM0h', n: '故勒頓／密勒頓 公仔', img: '/img/aff/aff-03.webp' },
        { u: 'https://s.shopee.tw/AUwW6ftbgp', n: '寶可夢 九宮格卡冊', img: '/img/aff/aff-04.webp' },
        { u: 'https://s.shopee.tw/2qX4yaizwj', n: '伊布家族 陶瓷馬克杯', img: '/img/aff/aff-05.webp' },
        { u: 'https://s.shopee.tw/5frGLnqIB1', n: '耿鬼 磁吸支架手機殼', img: '/img/aff/aff-06.webp' },
        { u: 'https://s.shopee.tw/5LEPxCCjbR', n: '木木梟 大號絨毛玩偶', img: '/img/aff/aff-07.webp' },
        { u: 'https://s.shopee.tw/9V3yurEbno', n: '寶可夢 絨毛玩偶抱枕', img: '/img/aff/aff-08.webp' },
        { u: 'https://s.shopee.tw/30qVAwLuRV', n: '噴火龍 純棉寢具組', img: '/img/aff/aff-09.webp' },
        { u: 'https://s.shopee.tw/7pvkvpJwJE', n: '傑尼龜 雙人寢具組', img: '/img/aff/aff-10.webp' },
        { u: 'https://s.shopee.tw/5AuzkvnTfN', n: 'SPAO 寶可夢絨毛睡衣', img: '/img/aff/aff-11.webp' },
        { u: 'https://s.shopee.tw/8Ks1WksGUL', n: '自動搖步器 靜音充電款', img: '/img/aff/aff-12.webp' },
        { u: 'https://s.shopee.tw/5qAgYAJNgu', n: '耿鬼 手機殼 全機型', img: '/img/aff/aff-13.webp' },
        { u: 'https://s.shopee.tw/5VXq9YcJl6', n: '', img: '' }
    ];
    const me = document.currentScript;   // defer 的一般 script 執行當下也拿得到
    const inTaiwanTZ = function () {
        try { return Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Taipei'; } catch (e) { return false; }
    };
    const useAff = !!(me && me.hasAttribute('data-aff')) && inTaiwanTZ() && AFF_ITEMS.length > 0;

    // 有些頁面在 HTML 裡預留了廣告框（aside.site-ad[data-ad-reserved]，樣式在 css/main.css），
    // 位置就在下面「表頭之後」的同一處。
    const reserved = document.querySelector('aside.site-ad[data-ad-reserved]');

    if (!AD_SLOT_ID && !useAff) {
        if (reserved) reserved.remove();   // 沒有廣告單元時，預留的空框也不要顯示
        return;
    }

    // 和 css/main.css 的「廣告框」區段相同；沒載 main.css 的頁面靠這裡。改尺寸時兩邊要一起改。
    const style = document.createElement('style');
    style.textContent = [
        '.site-ad{box-sizing:border-box;width:min(100% - 32px,1100px);min-height:120px;margin:28px auto 32px;padding:8px 0;text-align:center}',
        '.site-ad-label{display:block;margin:0 0 6px;color:#7b8190;font:11px/1.3 system-ui,sans-serif;letter-spacing:.04em}',
        '.site-ad ins{display:block;min-height:100px;overflow:hidden}',
        '@media(max-width:600px){.site-ad{width:calc(100% - 24px);min-height:100px;margin:20px auto 24px}.site-ad ins{min-height:80px}}',
        // 分潤連結卡：和廣告框同一個外框尺寸(版面不跳)；標籤用自己的 class，交易清單換語言時才不會被改成「廣告」
        '.site-aff{display:flex;flex-direction:column;justify-content:center}',
        '.site-aff-label{display:block;margin:0 0 6px;color:#7b8190;font:11px/1.3 system-ui,sans-serif;letter-spacing:.04em}',
        '.site-aff-note{opacity:.7}',
        '.site-aff-card{display:flex;align-items:center;gap:12px;max-width:560px;width:100%;margin:0 auto;padding:12px 14px;box-sizing:border-box;' +
            'border:1px solid rgba(238,77,45,.35);border-radius:14px;background:rgba(238,77,45,.07);color:inherit;text-decoration:none;text-align:left;' +
            'font:14px/1.35 system-ui,sans-serif;transition:background .15s,border-color .15s}',
        '.site-aff-card:hover,.site-aff-card:focus-visible{background:rgba(238,77,45,.13);border-color:rgba(238,77,45,.6)}',
        '.site-aff-ic{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:10px;background:#ee4d2d;color:#fff;font-size:20px}',
        '.site-aff-txt{flex:1;min-width:0}',
        '.site-aff-txt b{display:block;font-size:15px}',
        '.site-aff-txt small{display:block;margin-top:2px;opacity:.72;font-size:12px}',
        '.site-aff-go{flex:none;padding:7px 12px;border-radius:999px;background:#ee4d2d;color:#fff;font-weight:700;font-size:13px;white-space:nowrap}',
        // 圖片卡：直式(圖在上、名稱與「前往蝦皮」在下)。圖用 aspect-ratio 先佔好正方形，載入時版面不跳；
        // 每張最寬 230px，張數少時也不會被撐成一大張。「前往蝦皮」用 margin-top:auto 貼底，名稱行數不同時一排仍對齊。
        '.site-aff-row{display:grid;grid-template-columns:repeat(var(--n),minmax(0,230px));justify-content:center;gap:10px;width:100%;max-width:890px;margin:0 auto}',
        '.site-aff-item{min-width:0;display:flex;flex-direction:column;gap:5px;padding:6px 6px 8px;box-sizing:border-box;' +
            'border:1px solid rgba(238,77,45,.35);border-radius:14px;background:rgba(238,77,45,.07);color:inherit;text-decoration:none;text-align:left;' +
            'font:13px/1.35 system-ui,sans-serif;transition:background .15s,border-color .15s}',
        '.site-aff-item:hover,.site-aff-item:focus-visible{background:rgba(238,77,45,.13);border-color:rgba(238,77,45,.6)}',
        '.site-aff-item img{display:block;width:100%;height:auto;aspect-ratio:1/1;border-radius:9px;object-fit:cover;background:#fff}',
        '.site-aff-nm{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:600;padding:0 2px}',
        '.site-aff-more{margin-top:auto;color:#ff7a59;font-size:12px;font-weight:700;padding:0 2px}',
        '@media(min-width:720px){.site-aff-item{font-size:14px}}'
    ].join('\n');
    document.head.appendChild(style);

    // 放到和 AdSense 單元相同的位置(表頭之後 → 麵包屑之後 → body 最前面)
    const pageHeader = document.querySelector('body > header, .site-header-main, .topbar, .ed-topbar');
    const breadcrumb = document.querySelector('.wrap > .crumb');
    const place = function (el) {
        if (pageHeader) pageHeader.insertAdjacentElement('afterend', el);
        else if (breadcrumb) breadcrumb.insertAdjacentElement('afterend', el);
        else if (document.body.firstElementChild) document.body.insertBefore(el, document.body.firstElementChild);
        else document.body.appendChild(el);
    };

    if (useAff) {
        const esc = function (t) {
            return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
        };
        const pick = function (arr, k) {   // 洗牌後取前 k 個(不重複)
            const a = arr.slice();
            for (let j = a.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); const t = a[j]; a[j] = a[r]; a[r] = t; }
            return a.slice(0, k);
        };
        const ready = [];
        AFF_ITEMS.forEach(function (it, i) { if (it.n && it.img) ready.push(i); });
        const wide = !!(window.matchMedia && window.matchMedia('(min-width: 720px)').matches);
        const open = '" target="_blank" rel="sponsored noopener"';
        let shown, body, label;
        if (ready.length) {
            shown = pick(ready, wide ? 3 : 2);
            label = '寶可夢周邊好物<span class="site-aff-note"> · 推廣連結</span>';
            body = '<div class="site-aff-row" style="--n:' + shown.length + '">' + shown.map(function (i) {
                const it = AFF_ITEMS[i];
                return '<a class="site-aff-item" data-i="' + i + '" href="' + esc(it.u) + open + '>' +
                    '<img src="' + esc(it.img) + '" alt="" width="480" height="480" decoding="async">' +
                    '<span class="site-aff-nm">' + esc(it.n) + '</span><span class="site-aff-more">前往蝦皮 ›</span></a>';
            }).join('') + '</div>';
        } else {
            shown = pick(AFF_ITEMS.map(function (_, i) { return i; }), 1);
            label = '寶可夢周邊好物<span class="site-aff-note"> · 推廣連結</span>';
            body = '<a class="site-aff-card" data-i="' + shown[0] + '" href="' + esc(AFF_ITEMS[shown[0]].u) + open + '>' +
                '<span class="site-aff-ic" aria-hidden="true">🛒</span>' +
                '<span class="site-aff-txt"><b>寶可夢周邊好物</b><small>到蝦皮逛逛玩家都在買什麼</small></span>' +
                '<span class="site-aff-go">前往蝦皮 ›</span></a>';
        }
        const box = document.createElement('aside');
        box.className = 'site-ad site-aff';
        box.setAttribute('aria-label', '寶可夢周邊好物(推廣連結)');
        box.innerHTML = '<span class="site-aff-label">' + label + '</span>' + body;
        if (reserved) reserved.replaceWith(box);   // 預留框和這一格同尺寸，直接換掉
        else place(box);
        // 只送商品序號(例如 "2,7,11")，不送任何使用者資料；用來算每個商品的點擊率
        if (window.track) window.track('aff_show', { aff: 'shopee', idx: shown.join(',') });
        box.addEventListener('click', function (e) {
            const a = e.target.closest && e.target.closest('a[data-i]');
            if (a && window.track) window.track('aff_click', { aff: 'shopee', idx: Number(a.getAttribute('data-i')) });
        });
        return;
    }

    const INS = '<ins class="adsbygoogle" style="display:block" data-ad-client="' + PUBLISHER_ID +
        '" data-ad-slot="' + AD_SLOT_ID + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';

    // 「廣告」標籤跟著頁面語言（交易清單有 7 種語言；其他頁面都是繁中 → 一律「廣告」）。
    // 交易清單切換語言時也會呼叫 window.pkAdLabel 更新標籤。
    const AD_LABELS = { zh: '廣告', ja: '広告', ko: '광고', fr: 'Publicité', de: 'Anzeige', es: 'Publicidad', en: 'Advertisement' };
    window.pkAdLabel = function (lang) {
        return AD_LABELS[String(lang || '').slice(0, 2).toLowerCase()] || AD_LABELS.zh;
    };
    const label = window.pkAdLabel(document.documentElement.lang);

    const ad = document.createElement('aside');
    ad.className = 'site-ad';
    ad.setAttribute('aria-label', label);
    ad.innerHTML = '<span class="site-ad-label">' + label + '</span>' + INS;

    if (reserved) {
        // 已預留：把佔位的 .site-ad-ph 換成廣告（兩者高度相同），不插入新元素，整頁不會被往下推
        const ph = reserved.querySelector('.site-ad-ph');
        if (ph) ph.outerHTML = INS;
        else reserved.insertAdjacentHTML('beforeend', INS);
        reserved.removeAttribute('data-ad-reserved');   // 解除 main.css 的 visibility:hidden
    } else {
        place(ad);
    }

    try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
        // Ad blockers and unavailable ad inventory should not affect the tool.
    }
}());
