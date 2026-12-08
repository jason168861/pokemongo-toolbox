/* 背卡一覽：搜尋、篩選、兩種檢視（背卡／寶可夢）、四種顯示大小、年份跳轉與詳細對話框。
   所有背卡與寶可夢名單都已經在 HTML 裡（給 Google 看得到）；
   「寶可夢」檢視是第一次切過去時，從同一份 DOM 整理出來的，不另外載資料。 */
(function () {
    var q = document.getElementById('q');
    var grid = document.getElementById('grid');
    var mgrid = document.getElementById('mgrid');
    var countEl = document.getElementById('count');
    var emptyEl = document.getElementById('empty');
    if (!grid) return;

    var cards = [].slice.call(grid.querySelectorAll('.bgcard'));
    var groups = [].slice.call(grid.querySelectorAll('.ygroup'));
    var yearNav = document.getElementById('years');
    var listing = document.getElementById('all');
    var total = cards.length;
    var mode = 'all';
    var view = 'bg';

    // 寬鬆比對（js/zh-search.js 的 searchKey）：繁簡、全形半形、去重音，再拿掉空白與標點 ——
    // 「gofest2026」「go fest 2026」「GO-Fest」都對得到。跟交易清單同一套。
    // 沒載到新版就退回繁簡正規化，再不然單純小寫。
    var norm = window.searchKey || window.zhLower || function (s) { return String(s == null ? '' : s).toLowerCase(); };
    // 多個關鍵字用空白分開，每個都要對中（可以對中不同欄位，例如「fest 東京」「2025 日本」）
    var tokens = window.searchTokens || function (s) { var t = norm(String(s == null ? '' : s).trim()); return t ? [t] : []; };

    cards.forEach(function (c) {
        c._q = norm(c.dataset.q);
        c._who = c.querySelector('.who');
        c._whoText = c._who ? c._who.textContent : '';
        c._title = c.querySelector('h3').textContent;
        c._en = (c.querySelector('.en') || {}).textContent || '';
        c._nt = norm(c._title);
        c._names = null;
    });

    // ---- 多語言搜尋（跟交易清單同一套）：寶可夢 7 種語言名稱、寶可夢別名、造型代碼與造型別名 ----
    // 背卡名稱、背卡別名、寶可夢中文名已經在 data-q 裡；其他語言的名稱檔合計約 140KB，
    // 第一次點搜尋框才載。載好之前先用中文比對，載好後如果框裡有字就自動重跑一次。
    var DATA = '../trade-list/data/';
    var DEXQ = null, FORMQ = {}, loadingQ = false;
    function loadSearch() {
        if (DEXQ || loadingQ || !window.fetch || !window.Promise) return;
        loadingQ = true;
        var get = function (u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
        var langs = ['zh', 'en', 'ja', 'ko', 'fr', 'de', 'es'];
        Promise.all(langs.map(function (l) { return get(DATA + 'names/' + l + '.json'); }).concat([get(DATA + 'aliases.json')])).then(function (res) {
            var al = res.pop(), idx = {}, d;
            res.forEach(function (m) { if (m) for (var k in m) (idx[k] = idx[k] || []).push(m[k]); });
            ((al && al.entries) || []).forEach(function (e) {
                var terms = (e.terms || []).join('|');
                if (!terms) return;
                (e.targets || []).forEach(function (t) {
                    t = String(t);
                    if (e.kind === 'mon') (idx[t] = idx[t] || []).push(terms);
                    else if (e.kind === 'form') FORMQ[t] = (FORMQ[t] ? FORMQ[t] + '|' : '') + norm(terms);
                });
            });
            var out = {};
            for (d in idx) out[d] = norm(idx[d].join('|'));
            DEXQ = out;
            loadingQ = false;
            if (mons) mons.forEach(function (m) { m.n = monQ(m); });
            if (q.value.trim()) apply();
        });
    }
    // 一張卡上的寶可夢（data-k = 編號|型態|造型|圖）
    function monsOf(c) {
        if (!c._ml) {
            c._ml = [].map.call(c.querySelectorAll('.more li[data-k]'), function (li) {
                var p = li.dataset.k.split('|'), ne = li.querySelector('.mon-name'), t = ne ? ne.textContent : '';
                return { d: p[0], f: p[1], c: p[2], t: t, n: norm(t) };
            });
        }
        return c._ml;
    }
    function codeQ(code) { return code ? norm(code) + '|' + (FORMQ[code] || '') : ''; }
    function monHit(x, term) {
        return x.n.indexOf(term) !== -1 || x.d === term
            || (!!DEXQ && (DEXQ[x.d] || '').indexOf(term) !== -1)
            || codeQ(x.f).indexOf(term) !== -1 || codeQ(x.c).indexOf(term) !== -1;
    }
    function cardHit(c, term) {
        if (term.charAt(0) === '#') { var d = term.slice(1); return monsOf(c).some(function (x) { return x.d === d; }); }   // 「#25」只找編號
        return c._q.indexOf(term) !== -1 || monsOf(c).some(function (x) { return monHit(x, term); });
    }
    // 寶可夢檢視每一格的搜尋字串
    function monQ(m) {
        return [norm(m.name), (DEXQ && DEXQ[m.dex]) || '', codeQ(m.f), codeQ(m.c)].join('|');
    }

    function okMode(card, shiny) {
        if (mode === 'all') return true;
        if (mode === 'noshiny') return shiny === undefined ? card.dataset.noshiny === '1' : !shiny;
        return card.dataset.kind === mode;
    }

    // 用寶可夢名搜到的背卡，把「符合的寶可夢」換到名單那一行，
    // 不然 150 隻的大背卡只看得到妙蛙種子，不知道為什麼會出現。
    function showWho(c, terms) {
        if (!c._who) return;
        var reset = function () { if (c._whoHit) { c._who.textContent = c._whoText; c._whoHit = false; } };
        // 卡名本身就對中的詞不算；剩下的詞才可能是在找寶可夢
        var monT = terms.filter(function (t) { return c._nt.indexOf(t) === -1; });
        if (!monT.length) return reset();
        var hit = monsOf(c).filter(function (x) { return monT.some(function (t) { return monHit(x, t); }); }).map(function (x) { return x.t; });
        if (!hit.length) return reset();
        var b = document.createElement('b');
        b.textContent = '符合：';
        c._who.textContent = '';
        c._who.appendChild(b);
        c._who.appendChild(document.createTextNode(hit.join('、')));
        c._whoHit = true;
    }

    // ---- 寶可夢檢視的資料：從每張卡的名單整理（同一隻同造型只算一次） ----
    var mons = null;
    function buildMons() {
        var map = {}, list = [];
        cards.forEach(function (c) {
            [].forEach.call(c.querySelectorAll('.more li[data-k]'), function (li) {
                var k = li.dataset.k;
                var m = map[k];
                if (!m) {
                    var img = li.querySelector('img');
                    var kp = k.split('|');
                    m = map[k] = {
                        k: k, dex: +li.dataset.d, f: kp[1], c: kp[2],
                        name: li.querySelector('.mon-name').textContent,
                        src: img ? img.getAttribute('src') : '', w: img ? +img.getAttribute('width') : 0, h: img ? +img.getAttribute('height') : 0,
                        bgs: []
                    };
                    m.n = monQ(m);
                    list.push(m);
                }
                m.bgs.push({ card: c, shiny: li.dataset.s === '1' });
            });
        });
        list.sort(function (a, b) { return a.dex - b.dex || a.name.localeCompare(b.name, 'zh-Hant'); });
        var frag = document.createDocumentFragment();
        list.forEach(function (m) {
            var t = document.createElement('button');
            t.type = 'button';
            t.className = 'mtile';
            var st = document.createElement('div');
            st.className = 'mstage';
            m.bgs.slice(0, 3).forEach(function (x, i) {
                var s = x.card.querySelector('.scene');
                if (!s) return;
                var d = document.createElement('img');
                d.className = 'deck d' + i;
                d.alt = '';
                d.loading = 'lazy';
                d.decoding = 'async';
                d.width = d.height = 220;
                d.src = s.getAttribute('srcset') ? s.getAttribute('srcset').split(' ')[0] : s.getAttribute('src');   // 220px 那張
                st.appendChild(d);
            });
            if (m.src) {
                var im = document.createElement('img');
                im.className = 'mon';
                im.src = m.src; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
                im.width = m.w; im.height = m.h;
                st.appendChild(im);
            }
            var cnt = document.createElement('span');
            cnt.className = 'mcount';
            st.appendChild(cnt);
            var cap = document.createElement('span');
            cap.className = 'mcap';
            var nm = document.createElement('span'); nm.className = 'mn'; nm.textContent = m.name;
            var mc = document.createElement('span'); mc.className = 'mc';
            cap.appendChild(nm); cap.appendChild(mc);
            t.appendChild(st); t.appendChild(cap);
            t.addEventListener('click', function () { openMon(m); });
            m.el = t; m.cnt = cnt; m.mc = mc;
            frag.appendChild(t);
        });
        mgrid.appendChild(frag);
        return list;
    }

    function apply() {
        var terms = tokens(q.value);
        var shown = 0;
        if (view === 'bg') {
            cards.forEach(function (c) {
                var show = okMode(c) && terms.every(function (t) { return cardHit(c, t); });
                c.hidden = !show;
                if (show) { shown++; showWho(c, terms); }
            });
            countEl.textContent = shown === total ? '共 ' + total + ' 張背卡' : '符合 ' + shown + ' 張・全部 ' + total + ' 張背卡';
            // 年份區塊：整區都沒有符合的就藏起來，標題上的張數改成符合的張數
            groups.forEach(function (g) {
                var n = g.querySelectorAll('.bgcard:not([hidden])').length;
                g.hidden = !n;
                var sp = g.querySelector('.yh span');
                if (sp) sp.textContent = n + ' 張';
                var a = yearNav && yearNav.querySelector('a[href="#' + g.id + '"]');
                if (a) a.hidden = !n;
            });
        } else {
            mons.forEach(function (m) {
                var hit = 0;
                if (terms.every(function (t) { return t.charAt(0) === '#' ? String(m.dex) === t.slice(1) : (m.n.indexOf(t) !== -1 || String(m.dex) === t); })) {
                    m.bgs.forEach(function (x) { if (okMode(x.card, x.shiny)) hit++; });
                }
                m.el.hidden = !hit;
                if (hit) {
                    shown++;
                    m.cnt.textContent = hit;
                    m.mc.textContent = hit + ' 張背卡';
                }
            });
            countEl.textContent = shown === mons.length ? '共 ' + mons.length + ' 種寶可夢（含造型）' : '符合 ' + shown + ' 種・全部 ' + mons.length + ' 種寶可夢';
        }
        emptyEl.hidden = shown !== 0;
        // 搜尋不到東西才回報,而且要等使用者停手（見 js/analytics.js）；兩種檢視分開記
        // 其他語言的名稱還在載入時不回報（不然英文名都會被記成「搜不到」）
        if (window.trackNoResult && !(terms.length && loadingQ)) window.trackNoResult(view === 'bg' ? 'bgindex' : 'bgindex_mon', q.value, shown);
    }

    var t;
    q.addEventListener('focus', loadSearch);
    q.addEventListener('input', function () { loadSearch(); clearTimeout(t); t = setTimeout(apply, 120); });

    var fbtns = [].slice.call(document.querySelectorAll('.f'));
    fbtns.forEach(function (b) {
        b.addEventListener('click', function () {
            fbtns.forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
            b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
            mode = b.dataset.f;
            apply();
        });
    });

    var vbtns = [].slice.call(document.querySelectorAll('.v'));
    function setView(v, fromHash) {
        if (v === view) return;
        view = v;
        if (v === 'mon' && !mons) mons = buildMons();
        vbtns.forEach(function (x) { var on = x.dataset.v === v; x.classList.toggle('on', on); x.setAttribute('aria-selected', on ? 'true' : 'false'); });
        grid.hidden = v !== 'bg';
        mgrid.hidden = v !== 'mon';
        listing.classList.toggle('mode-mon', v === 'mon');
        q.placeholder = v === 'bg' ? '搜尋背卡或寶可夢（中英日韓都可以）' : '搜尋寶可夢（中英日韓都可以）';
        apply();
        if (!fromHash) {
            try { history.replaceState(null, '', v === 'mon' ? '#pokemon' : location.pathname + location.search); } catch (e) {}
            var top = document.getElementById('all').getBoundingClientRect().top;
            if (top < 0) document.getElementById('all').scrollIntoView();
        }
        if (window.track) window.track('bgindex_view', { view: v });
    }
    vbtns.forEach(function (b) { b.addEventListener('click', function () { setView(b.dataset.v); }); });

    apply();
    if (location.hash === '#pokemon') setView('mon', true);

    // ---- 顯示大小：大圖示／中圖示／小圖示／清單（記在 localStorage） ----
    var root = document.documentElement;
    var sbtns = [].slice.call(document.querySelectorAll('.sz'));
    function setSize(sz, quiet) {
        if (sz === 'm') root.removeAttribute('data-bgsize'); else root.setAttribute('data-bgsize', sz);
        sbtns.forEach(function (x) { var on = x.dataset.s === sz; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        if (quiet) return;
        try { localStorage.setItem('bgSize', sz); } catch (e) {}
        if (window.track) window.track('bgindex_size', { size: sz });
    }
    setSize(root.getAttribute('data-bgsize') || 'm', true);
    sbtns.forEach(function (b) { b.addEventListener('click', function () { setSize(b.dataset.s); }); });

    // ---- 年份跳轉：捲到哪一年就把那顆標起來 ----
    if (yearNav && groups.length > 1 && 'IntersectionObserver' in window) {
        var links = {};
        [].forEach.call(yearNav.querySelectorAll('a'), function (a) { links[a.getAttribute('href').slice(1)] = a; });
        var cur = null;
        var io = new IntersectionObserver(function (ents) {
            ents.forEach(function (en) {
                if (!en.isIntersecting) return;
                if (cur) cur.classList.remove('cur');
                cur = links[en.target.id];
                if (cur) {
                    cur.classList.add('cur');
                    // 只捲年份那一列，不要動到整頁
                    var l = cur.offsetLeft - yearNav.offsetLeft - 12;
                    if (l < yearNav.scrollLeft || l > yearNav.scrollLeft + yearNav.clientWidth - cur.offsetWidth) yearNav.scrollLeft = l;
                }
            });
        }, { rootMargin: '-35% 0px -60% 0px' });
        groups.forEach(function (g) { io.observe(g); });
    }

    // ================= 詳細對話框 =================
    var sheet = document.getElementById('sheet');
    if (!sheet || typeof sheet.showModal !== 'function') {
        document.documentElement.classList.remove('js');   // 不支援 <dialog>：讓 <details> 名單照常顯示
        return;
    }
    var sStage = document.getElementById('sheet-stage');
    var sKind = document.getElementById('sheet-kind');
    var sTitle = document.getElementById('sheet-title');
    var sMeta = document.getElementById('sheet-meta');
    var sList = document.getElementById('sheet-list');
    var sBody = sheet.querySelector('.sheet-body');
    var lastFocus = null;

    // 對話框裡的名單也能切大／中／小／清單（跟頁面的大小分開記）
    var sTools = el('div', 'sheet-tools');
    sMeta.parentNode.insertBefore(sTools, sMeta);
    sTools.appendChild(sMeta);
    var ssBtns = [];
    var pageSizes = document.querySelector('.sizes');
    if (pageSizes) {
        var ss = pageSizes.cloneNode(true);
        ss.classList.add('sheet-sizes');
        ss.setAttribute('aria-label', '名單顯示方式');
        sTools.appendChild(ss);
        ssBtns = [].slice.call(ss.querySelectorAll('.sz'));
        ssBtns.forEach(function (b) { b.addEventListener('click', function () { setSheetSize(b.dataset.s); }); });
    }
    function setSheetSize(sz, quiet) {
        if (sz === 'm') sheet.removeAttribute('data-msize'); else sheet.setAttribute('data-msize', sz);
        ssBtns.forEach(function (x) { var on = x.dataset.s === sz; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        if (quiet) return;
        try { localStorage.setItem('bgSheetSize', sz); } catch (e) {}
        if (window.track) window.track('bgindex_sheet_size', { size: sz });
    }
    var savedSheet = null;
    try { savedSheet = localStorage.getItem('bgSheetSize'); } catch (e) {}
    setSheetSize(/^(l|m|s|list)$/.test(savedSheet || '') ? savedSheet : 'm', true);

    function el(tag, cls, text) { var x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }
    function cloneImg(img, cls) { var x = img.cloneNode(false); x.removeAttribute('loading'); if (cls) x.className = cls; return x; }

    function show() {
        sBody.scrollTop = 0;
        if (!sheet.open) {
            lastFocus = document.activeElement;
            document.documentElement.classList.add('sheet-lock');
            sheet.showModal();
            sBody.focus({ preventScroll: true });   // 焦點放內容，不要停在關閉鈕上（會出現一圈外框）
        }
    }

    // 背卡：上方大舞台（最多 4 隻），下方全部寶可夢方塊
    function openBg(card) {
        sStage.className = 'sheet-stage';
        sStage.textContent = '';
        var scene = card.querySelector('.scene');
        if (scene) { var sc = cloneImg(scene); sc.sizes = '880px'; sStage.appendChild(sc); }
        var lis = [].slice.call(card.querySelectorAll('.more li'));
        var cast = el('div', 'cast');
        lis.slice(0, 4).forEach(function (li) { var im = li.querySelector('img'); if (im) { var c = cloneImg(im, ''); c.alt = ''; cast.appendChild(c); } });
        cast.className = 'cast c' + Math.min(cast.children.length, 4);
        sStage.appendChild(cast);
        sKind.textContent = ((card.querySelector('.kind') || {}).textContent || '') + (card.dataset.date ? '・' + card.dataset.date : '');
        sTitle.textContent = card._title;
        var meta = [].map.call(card.querySelectorAll('.meta span:not(.dt)'), function (x) { return x.textContent; }).join('・');
        sMeta.textContent = (card._en ? card._en + '・' : '') + meta;
        sList.textContent = '';
        var ul = card.querySelector('.more .mons').cloneNode(true);
        [].forEach.call(ul.querySelectorAll('img'), function (im) { im.loading = 'lazy'; });
        sList.appendChild(ul);
        show();
        if (window.track) window.track('bgindex_open', { bg: card._title.slice(0, 80) });
    }

    // 寶可夢：上方是牠站在第一張背卡（模糊）前，下方是牠出現的每張背卡（小舞台，可再點開）
    function openMon(m) {
        sStage.className = 'sheet-stage solo';
        sStage.textContent = '';
        var first = m.bgs[0] && m.bgs[0].card.querySelector('.scene');
        if (first) sStage.appendChild(cloneImg(first));
        var cast = el('div', 'cast c1');
        if (m.src) { var im = el('img'); im.src = m.src; im.alt = ''; im.width = m.w; im.height = m.h; cast.appendChild(im); }
        sStage.appendChild(cast);
        var list = m.bgs.filter(function (x) { return okMode(x.card, x.shiny); });
        sKind.textContent = '#' + m.dex;
        sTitle.textContent = m.name;
        sMeta.textContent = '出現在 ' + list.length + ' 張背卡' + (list.some(function (x) { return !x.shiny; }) ? '・部分尚無異色' : '・都有異色');
        sList.textContent = '';
        var box = el('div', 'bglist');
        list.forEach(function (x) {
            var b = el('button');
            b.type = 'button';
            var st = el('div', 'stage');
            var s = x.card.querySelector('.scene');
            if (s) { var sc = cloneImg(s); sc.loading = 'lazy'; sc.sizes = '160px'; st.appendChild(sc); }
            var c = el('div', 'cast c1');
            if (m.src) { var mi = el('img'); mi.src = m.src; mi.alt = ''; mi.loading = 'lazy'; mi.width = m.w; mi.height = m.h; c.appendChild(mi); }
            st.appendChild(c);
            var bt = el('span', 'bt', x.card._title);
            bt.appendChild(el('small', '', ((x.card.querySelector('.kind') || {}).textContent || '') + (x.shiny ? '' : '・尚無異色')));
            b.appendChild(st); b.appendChild(bt);
            b.addEventListener('click', function () { openBg(x.card); });
            box.appendChild(b);
        });
        sList.appendChild(box);
        show();
        if (window.track) window.track('bgindex_open_mon', { mon: m.name.slice(0, 80) });
    }

    function close() { if (sheet.open) sheet.close(); }
    sheet.addEventListener('close', function () {
        document.documentElement.classList.remove('sheet-lock');
        if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    });
    sheet.querySelector('.sheet-x').addEventListener('click', close);
    sheet.addEventListener('click', function (e) { if (e.target === sheet) close(); });   // 點外面（backdrop）關閉

    // 整張背卡都可以點；鍵盤使用者靠卡片上的 tabindex + Enter
    cards.forEach(function (c) {
        c.tabIndex = 0;
        c.setAttribute('role', 'button');
        c.setAttribute('aria-label', c._title + '，看全部寶可夢');
    });
    grid.addEventListener('click', function (e) {
        var card = e.target.closest('.bgcard');
        if (!card || e.target.closest('a')) return;
        e.preventDefault();
        openBg(card);
    });
    grid.addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('bgcard')) { e.preventDefault(); openBg(e.target); }
    });
})();
