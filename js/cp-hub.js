// 各語言 IV100 CP 列表頁（/<lang>/cp/）的搜尋。
// 沒輸入時顯示人氣寶可夢；輸入後改搜全部寶可夢與型態（all.json，第一次互動時才載入）。
// 有靜態頁的連過去，沒有的直接顯示 Lv15／20／25 的 100% CP。
// 介面文字在頁面上的 #hubL（站內寫死的字串）；寶可夢名稱來自 all.json（官方文字），一律轉義後才放進 innerHTML。
(function () {
  var q = document.getElementById('hubq'), res = document.getElementById('res'), msg = document.getElementById('resmsg'),
      pop = document.getElementById('popwrap'), lab = document.getElementById('hubL');
  if (!q || !res || !msg || !pop || !lab) return;
  var L = JSON.parse(lab.textContent), D = null, loading = null, MAX = 40;
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function load() {
    if (D) return Promise.resolve(D);
    if (!loading) loading = fetch('all.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { D = j; return j; })
      .catch(function (e) { loading = null; throw e; });   // 失敗就清掉，下次輸入會重試
    return loading;
  }
  function chip(cls, lv, v) { return '<span class="lvc ' + cls + '">' + esc(L.lv) + lv + ' <b>' + v + '</b></span>'; }
  function chips(r) { return '<div class="lvs">' + chip('l15', 15, r[2]) + chip('l20', 20, r[3]) + chip('l25', 25, r[4]) + '</div>'; }
  function render() {
    var v = q.value.trim().toLowerCase();
    if (!v) { res.hidden = true; msg.hidden = true; pop.hidden = false; return; }
    load().then(function (rows) {
      if (q.value.trim().toLowerCase() !== v) return;   // 載入期間又改了字
      // 列：[名稱, 圖鑑編號, Lv15, Lv20, Lv25, Lv40, Lv50, slug, 圖檔, 英文名]
      var hit = rows.filter(function (r) { return String(r[1]) === v || r[0].toLowerCase().indexOf(v) >= 0 || r[9].indexOf(v) >= 0; });
      pop.hidden = true;
      res.hidden = !hit.length;
      msg.hidden = hit.length > 0 && hit.length <= MAX;
      msg.textContent = hit.length ? L.more.replace('{n}', MAX) : L.none;
      res.innerHTML = hit.slice(0, MAX).map(function (r) {
        // r[8] 通常只是檔名(前綴 L.img 是上游 pogo_assets)；上游還沒有的新圖會是完整網址(fork)，就直接用
        var img = '<img src="' + esc(/^https?:/.test(r[8]) ? r[8] : L.img + r[8]) + '" alt="" width="48" height="48" loading="lazy">';
        var head = '<span class="rn">' + esc(r[0]) + '<small>#' + r[1] + '</small></span>';
        // 有靜態頁的整張卡片可以點（左側藍色邊與箭頭）；沒有的直接顯示三個 CP
        if (r[7]) return '<a class="rcard" href="' + esc(r[7]) + '/">' + img + head + chips(r) + '</a>';
        return '<div class="rcard">' + img + head + chips(r) + '</div>';
      }).join('');
    }).catch(function () { res.hidden = true; pop.hidden = false; msg.hidden = false; msg.textContent = L.err || L.none; });
  }
  q.addEventListener('input', render);
  q.addEventListener('focus', function () { load().catch(function () {}); }, { once: true });
})();
