import { CP_STATIC } from './cp-static-slugs.js';
// 有 /cp/<slug>/ 靜態頁的寶可夢 → 站內連結直接連靜態頁（相對於網站根目錄，舊的 github.io 子路徑也適用）
const staticHref = name => { const s = CP_STATIC.get(name); return s ? location.pathname.replace(/[^/]*$/, '') + 'cp/' + s + '/' : null; };
// 進頁時就抓住 ?mon= 深連結參數（main.js 稍後會把網址改回 ?tab=cp-checker-app，會清掉它）
const CP_INITIAL_MON = new URLSearchParams(location.search).get('mon');
// 清空搜尋時用的通用 SEO（與 main.js 的 TAB_SEO['cp-checker-app'] 一致）
const CP_SEO_DEFAULT = {
    title: 'IV100 CP 查詢表：15、20、25 等滿 IV CP 速查｜Pokémon Go 工具箱',
    desc: '輸入寶可夢名稱或編號，立即查出 IV 100% 在 15、20、25 等的 CP 數值，快速判斷團體戰捕捉與研究獎勵是否值得。'
};

export function initializeCpChecker() {
    const searchInput = document.getElementById('cpSearchInput');
    const resultsContainer = document.getElementById('resultsContainer');
    const statusMessage = document.getElementById('statusMessage');
    const clearBtn = document.querySelector('#cp-checker-app .clear-search-btn');
    if (!searchInput) return; // 如果元素不存在，直接返回

    const allPokemonData = POKEMON_CP_DATA;
    if (!allPokemonData || allPokemonData.length === 0) {
        statusMessage.textContent = "錯誤：寶可夢資料未載入。";
        statusMessage.style.color = 'red';
        return;
    }
    // ?mon= 指到有靜態頁的寶可夢 → 直接轉到 /cp/<slug>/（內容更完整，Google 也只需要收那一頁）。
    // 只比對完整名稱／舊名；?mon=25 這種編號查詢會列出所有型態，不轉。
    if (CP_INITIAL_MON) {
        const s0 = zhLower(CP_INITIAL_MON.trim());
        const m0 = s0 && (allPokemonData.find(p => zhLower(p.name) === s0) || allPokemonData.find(p => p.alt && zhLower(p.alt) === s0));
        const to = m0 && staticHref(m0.name);
        if (to) { location.replace(to + location.hash); return; }
    }

    // ---- 全等級 CP 表 ----------------------------------------------------
    // 每個 ?mon= 網址原本只有三個數字（Lv15/20/25）跟其他頁不同，1076 個網址有 94% 內容重複，
    // Google 會判成重複網頁而不收錄。這張表讓每一頁都有上百個屬於自己的數字。
    // CP = max(10, floor((atk+IV) × √(def+IV) × √(sta+IV) × CPM² / 10))
    const CPM = (typeof CP_MULTIPLIER !== 'undefined') ? CP_MULTIPLIER : null;
    const MAX_LEVEL = 50, BEST_BUDDY_LEVEL = 51;
    // 這三個等級的意義沿用頁面上方圖例的說法
    const KEY_LEVELS = {
        15: '🔬 田野調查 · 🤝 小隊合作',
        20: '⚔️ 團體戰（無天氣加成）· 🥚 孵化的蛋',
        25: '☀️ 團體戰（天氣加成）'
    };
    function cpAt(p, level, iv) {
        const m = CPM[level - 1];
        return Math.max(10, Math.floor((p.atk + iv) * Math.sqrt(p.def + iv) * Math.sqrt(p.sta + iv) * m * m / 10));
    }

    // ---- CP 反查 IV：由 CP（可選 HP）反推所有可能的等級與 IV 組合 --------------
    // 遊戲內寶可夢常在半等級（Lv X.5），整數等級 CPM 用官方公式內插出半等級：
    // cpm(L+0.5) = √((cpm(L)² + cpm(L+1)²) / 2)
    const FULL_CPM = (() => {
        if (!CPM) return [];
        const out = [];
        for (let i = 0; i < CPM.length; i++) {
            out.push({ lv: i + 1, m: CPM[i] });
            if (i + 1 < CPM.length) out.push({ lv: i + 1.5, m: Math.sqrt((CPM[i] * CPM[i] + CPM[i + 1] * CPM[i + 1]) / 2) });
        }
        return out;
    })();
    function cpAtM(p, m, a, d, s) {
        return Math.max(10, Math.floor((p.atk + a) * Math.sqrt(p.def + d) * Math.sqrt(p.sta + s) * m * m / 10));
    }
    function hpAtM(p, m, s) {
        return Math.max(10, Math.floor((p.sta + s) * m));
    }
    // f：{cp, hp, a, d, s, lv} 每個可為 null（不限）。至少要有一個條件。
    function reverseIV(p, f) {
        const res = [];
        const aLo = f.a != null ? f.a : 0, aHi = f.a != null ? f.a : 15;
        const dLo = f.d != null ? f.d : 0, dHi = f.d != null ? f.d : 15;
        const sLo = f.s != null ? f.s : 0, sHi = f.s != null ? f.s : 15;
        for (const { lv, m } of FULL_CPM) {
            if (f.lv != null && lv !== f.lv) continue;
            for (let a = aLo; a <= aHi; a++)
                for (let d = dLo; d <= dHi; d++)
                    for (let s = sLo; s <= sHi; s++) {
                        const cp = cpAtM(p, m, a, d, s);
                        if (f.cp != null && cp !== f.cp) continue;
                        if (f.hp != null && hpAtM(p, m, s) !== f.hp) continue;
                        res.push({ lv, a, d, s, cp, hp: hpAtM(p, m, s), pct: (a + d + s) / 45 });
                    }
        }
        res.sort((x, y) => x.lv - y.lv || y.pct - x.pct);   // 等級小→大，同等級 IV% 高→低
        return res;
    }
    const RV_PREVIEW = 20;   // 預設先顯示前幾筆，其餘收合
    function renderReverse(box, p, f) {
        if (!box) return;
        if (!p || !FULL_CPM.length) { box.innerHTML = ''; return; }
        const hasAny = ['cp', 'hp', 'a', 'd', 's', 'lv'].some(k => f[k] != null);
        if (!hasAny) { box.innerHTML = '<p class="cp-reverse-empty">請至少輸入一個條件：CP、HP、攻／防／耐 或 等級。</p>'; return; }
        const rows = reverseIV(p, f);
        if (!rows.length) {
            box.innerHTML = `<p class="cp-reverse-empty">找不到符合條件的 ${esc(p.name)} 組合，請確認數字`
                + `（CP 是否為天氣加成後、或是否強化過）。</p>`;
            return;
        }
        let body = '';
        rows.forEach((r, i) => {
            body += `<tr class="${i >= RV_PREVIEW ? 'rv-extra' : ''}"><td>Lv${r.lv}</td>`
                + `<td class="ivcell v${r.a}">${r.a}</td><td class="ivcell v${r.d}">${r.d}</td><td class="ivcell v${r.s}">${r.s}</td>`
                + `<td class="ivpct">${(r.pct * 100).toFixed(1)}%</td><td>${r.cp}</td><td class="ivhp">${r.hp}</td></tr>`;
        });
        const label = [
            f.cp != null ? `CP ${f.cp}` : '', f.hp != null ? `HP ${f.hp}` : '',
            f.a != null ? `攻${f.a}` : '', f.d != null ? `防${f.d}` : '', f.s != null ? `耐${f.s}` : '',
            f.lv != null ? `Lv${f.lv}` : ''
        ].filter(Boolean).join(' · ');
        box.innerHTML = `
            <p class="cp-reverse-count">${esc(p.name)}　${label}：共 <strong>${rows.length}</strong> 種組合</p>
            <div class="lv-table-wrap">
              <table class="iv-table reverse-table">
                <thead><tr><th>等級</th><th>攻</th><th>防</th><th>耐</th><th>IV%</th><th>CP</th><th>HP</th></tr></thead>
                <tbody>${body}</tbody>
              </table>
            </div>
            ${rows.length > RV_PREVIEW ? `<button class="rv-more" type="button">顯示全部（還有 ${rows.length - RV_PREVIEW} 筆）</button>` : ''}`;
        if (rows.length > RV_PREVIEW) {
            const btn = box.querySelector('.rv-more'), tbl = box.querySelector('.reverse-table');
            btn.addEventListener('click', () => {
                const open = tbl.classList.toggle('rv-open');
                btn.textContent = open ? '收合' : `顯示全部（還有 ${rows.length - RV_PREVIEW} 筆）`;
            });
        }
    }
    // 目前鎖定的寶可夢（供 CP 反查用）；由 filterResults 更新
    let currentMon = null;
    const RV_FIELDS = ['cpReverseCP', 'cpReverseHP', 'cpReverseA', 'cpReverseD', 'cpReverseS', 'cpReverseLv'];
    function runReverse() {
        const box = document.getElementById('cpReverseResult');
        if (!currentMon || !box) return;
        // 讀單一欄位並驗證範圍；空白或超範圍 → null（不限）
        const num = (id, lo, hi, half) => {
            const el = document.getElementById(id);
            if (!el || el.value === '') return null;
            const v = half ? parseFloat(el.value) : parseInt(el.value, 10);
            if (isNaN(v) || (lo != null && v < lo) || (hi != null && v > hi)) return null;
            return v;
        };
        const f = {
            cp: num('cpReverseCP', 10, null, false),
            hp: num('cpReverseHP', 10, null, false),
            a: num('cpReverseA', 0, 15, false),
            d: num('cpReverseD', 0, 15, false),
            s: num('cpReverseS', 0, 15, false),
            lv: num('cpReverseLv', 1, 51, true)
        };
        renderReverse(box, currentMon, f);
    }
    function updateReversePanel(mon) {
        currentMon = mon || null;
        const sec = document.getElementById('cpReverse');
        if (!sec) return;
        const title = document.getElementById('cpReverseTitle'), box = document.getElementById('cpReverseResult');
        if (currentMon) {
            sec.hidden = false;
            if (title) title.textContent = currentMon.name + ' CP 反查 IV 組合';
            // 換寶可夢時，若已填任何條件就即時重算
            const anyVal = RV_FIELDS.some(id => { const el = document.getElementById(id); return el && el.value; });
            if (anyVal) runReverse(); else if (box) box.innerHTML = '';
        } else {
            sec.hidden = true;
            if (box) box.innerHTML = '';
        }
    }

    // ---- 高 IV CP·HP 對照表（IV 100%～91.1%）----------------------------------
    // 列出 IV 總和 ≥ 41（IV% ≥ 91.11%）的 35 種組合，及各自在 L15/20/25/40 的 CP 與 HP。
    // 每一頁都不同，是 ?mon= 網址很好的獨立內容。
    const IV_TABLE_LEVELS = [15, 20, 25, 40];
    function cpIv(p, L, a, d, s) {
        const m = CPM[L - 1];
        return Math.max(10, Math.floor((p.atk + a) * Math.sqrt(p.def + d) * Math.sqrt(p.sta + s) * m * m / 10));
    }
    function hpIv(p, L, s) {
        return Math.max(10, Math.floor((p.sta + s) * CPM[L - 1]));
    }
    function ivTableHtml(p) {
        const combos = [];
        for (let a = 15; a >= 0; a--)
            for (let d = 15; d >= 0; d--)
                for (let s = 15; s >= 0; s--) {
                    const tot = a + d + s;
                    if (tot >= 41) combos.push([tot, a, d, s, cpIv(p, 40, a, d, s)]);
                }
        combos.sort((x, y) => (y[0] - x[0]) || (y[4] - x[4]));   // IV% 高→低，同 IV% 內 CP 高→低
        let body = '';
        for (const [tot, a, d, s] of combos) {
            const pct = (tot / 45 * 100).toFixed(2);
            let cells = '';
            for (const L of IV_TABLE_LEVELS) cells += `<td>${cpIv(p, L, a, d, s)}</td><td class="ivhp">${hpIv(p, L, s)}</td>`;
            const ivc = `<td class="ivcell v${a}">${a}</td><td class="ivcell v${d}">${d}</td><td class="ivcell v${s}">${s}</td>`;
            body += `<tr class="${tot === 45 ? 'hundo' : ''}"><td class="ivpct">${pct}%</td>${ivc}${cells}</tr>`;
        }
        const h1 = IV_TABLE_LEVELS.map(L => `<th colspan="2">L${L}</th>`).join('');
        const h2 = IV_TABLE_LEVELS.map(() => '<th scope="col">CP</th><th scope="col">HP</th>').join('');
        return `<table class="iv-table">
                  <thead>
                    <tr><th rowspan="2" scope="col">IV%</th><th colspan="3">個體值 攻/防/耐</th>${h1}</tr>
                    <tr><th scope="col">攻</th><th scope="col">防</th><th scope="col">耐</th>${h2}</tr>
                  </thead>
                  <tbody>${body}</tbody>
                </table>`;
    }
    // 只在「編號或名稱完全相符」或「篩選後只剩一隻」時才出表，
    // 否則打一個字就跳出某一隻的完整表格會很怪。
    // 名稱比對兩邊都經過 zhLower（繁簡＋大小寫正規化）：打字路徑傳進來的已是簡體，
    // 只做 toLowerCase 的話「拉達」這類多筆命中的名稱永遠精確比對不到，表格就不出現。
    function resolveOne(query, visibleIdx) {
        const s = zhLower((query || '').trim());
        if (s) {
            const hit = allPokemonData.find(p => String(p.id) === s)
                     || allPokemonData.find(p => zhLower(p.name) === s)
                     || allPokemonData.find(p => zhLower(p.alt || '') === s);
            if (hit) return hit;
        }
        return visibleIdx.length === 1 ? allPokemonData[visibleIdx[0]] : null;
    }

    // ---- 站內連結 --------------------------------------------------------
    // Search Console 對每個 ?mon= 網址都報「參照網頁：未偵測到任何參照網頁」。
    // 1079 個網址只出現在 sitemap、站內沒有任何 <a> 指過去,Google 的檢索與
    // 重新評估優先度都會很低（尤其這些頁彼此還有四成內容重複）。
    // 下面讓卡片標題和「相關寶可夢」都變成真正的 <a href>,同時攔截點擊,
    // 使用者體驗維持原本的即時篩選、不整頁重載。
    // sitemap 是用 Python 的 quote() 產生的，會把 !'()* 也編碼成 %XX，
    // 但 encodeURIComponent 會原樣保留它們。有 100 多個形態名帶括號，
    // 不統一的話「sitemap 裡的網址」和「站內連結／canonical」會長得不一樣。
    const monParam = n => encodeURIComponent(n)
        .replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    const monHref = n => staticHref(n) || (location.pathname + '?tab=cp-checker-app&mon=' + monParam(n));
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const monLink = n => `<a class="mon-link" href="${monHref(n)}">${esc(n)}</a>`;

    const MON_NAMES = new Set(allPokemonData.map(p => p.name));   // 只連到真的有頁面的名字
    const BY_DEX = new Map();          // 圖鑑編號 → 該編號底下的名稱（含各地區形態）
    allPokemonData.forEach(p => {
        if (!BY_DEX.has(p.id)) BY_DEX.set(p.id, []);
        BY_DEX.get(p.id).push(p.name);
    });
    const MAX_DEX = Math.max(...BY_DEX.keys());

    // POKEDEX 來自 data/pokemon_data_and_rankings.js,有 family.id / family.stage,
    // 是現成的進化鏈資料。它是 defer 載入且排在 main.js 之前,所以這裡讀得到；
    // 萬一讀不到就只降級成「圖鑑相鄰」,不會壞掉。
    const FAMILY = (() => {
        if (typeof POKEDEX === 'undefined' || !Array.isArray(POKEDEX)) return null;
        const of = new Map(), members = new Map();
        POKEDEX.forEach(d => {
            const fid = d.family && d.family.id;
            if (!fid || !d.name) return;
            if (!of.has(d.name)) of.set(d.name, fid);
            if (!members.has(fid)) members.set(fid, []);
            members.get(fid).push({ name: d.name, stage: d.family.stage || 0, dex: d.dexNumber || 0 });
        });
        return { of, members };
    })();

    function relatedHtml(p) {
        const parts = [];

        // 1) 同編號的其他形態（阿羅拉／伽勒爾／闇黑…）
        const forms = (BY_DEX.get(p.id) || []).filter(n => n !== p.name);
        if (forms.length) {
            parts.push(`<p><strong>${esc(p.name)} 的其他形態：</strong>${forms.map(monLink).join('、')}</p>`);
        }

        // 2) 進化家族。POKEDEX 的家族成員有些沒有 CP 頁面（造型皮卡丘、Mega 等）,
        //    先過濾掉才不會連到不存在的網址。自己這一隻保留但不做成連結。
        if (FAMILY) {
            const fid = FAMILY.of.get(p.name);
            const seen = new Set();
            const chain = (fid ? FAMILY.members.get(fid) || [] : [])
                .filter(m => (m.name === p.name || MON_NAMES.has(m.name))
                          && !seen.has(m.name) && seen.add(m.name))
                .sort((a, b) => a.stage - b.stage || a.dex - b.dex);
            if (chain.length > 1) {
                parts.push(`<p><strong>${esc(p.name)} 的進化家族：</strong>`
                    + chain.map(m => m.name === p.name
                        ? `<strong class="mon-cur">${esc(m.name)}</strong>` : monLink(m.name)).join(' → ')
                    + '</p>');
            }
        }

        // 3) 圖鑑編號相鄰。這條讓 1079 個網址串成一條完整的鏈——Google 只要爬到
        //    其中任何一頁,就能沿著前後一路走完全部,不必依賴 sitemap。
        const nb = [];
        for (let d = p.id - 1; d >= 1; d--) { const a = BY_DEX.get(d); if (a) { nb.push('上一隻 #' + d + ' ' + monLink(a[0])); break; } }
        for (let d = p.id + 1; d <= MAX_DEX; d++) { const a = BY_DEX.get(d); if (a) { nb.push('下一隻 #' + d + ' ' + monLink(a[0])); break; } }
        if (nb.length) parts.push(`<p><strong>圖鑑相鄰：</strong>${nb.join('　·　')}</p>`);

        if (!parts.length) return '';
        return `<nav class="mon-related" aria-label="相關寶可夢">
                  <h2>與 ${esc(p.name)} 相關的寶可夢</h2>${parts.join('')}
                </nav>`;
    }

    // ---- 單隻寶可夢的深入介紹（屬性剋制／定位／招式／PvP）---------------------
    // 目前只做「烈空坐」一隻，用來測試：加入這種「因寶可夢而異」的敘述文字後，
    // 這一頁能不能從「替代頁面（重複內容）」變成被 Google 正式收錄。
    // 確認有效後再改成用 POKEDEX/rankings 資料自動生成全部 1079 頁。
    // 資料為 Pokémon GO 現況（龍／飛行；招式、PvP 名次取自站內 rankings）。
    const MON_DETAILS = {
        '烈空坐': (p) => {
            const cp40 = cpAt(p, 40, 15), cp50 = cpAt(p, 50, 15);
            return `
            <section class="mon-detail" aria-label="烈空坐 深入介紹">
              <h2>烈空坐 屬性與剋制</h2>
              <p class="mon-detail-lead">烈空坐是<strong>龍／飛行</strong>屬性。這個組合對冰系有<strong>雙重弱點</strong>——
                 兩種屬性都被冰剋，用冰系招式打牠傷害最高（約 ×2.56）。此外也怕岩石、龍、妖精（各 ×1.6）。</p>
              <div class="mon-matchup">
                <div class="mm-group">
                  <span class="mm-label">弱點</span>
                  <span class="mm-chip wk dbl">冰 <em>×2.56</em></span>
                  <span class="mm-chip wk">岩石 <em>×1.6</em></span>
                  <span class="mm-chip wk">龍 <em>×1.6</em></span>
                  <span class="mm-chip wk">妖精 <em>×1.6</em></span>
                </div>
                <div class="mm-group">
                  <span class="mm-label">抗性</span>
                  <span class="mm-chip rs">地面 <em>免疫 ×0.39</em></span>
                  <span class="mm-chip rs">草 <em>×0.39</em></span>
                  <span class="mm-chip rs">火 <em>×0.63</em></span>
                  <span class="mm-chip rs">水 <em>×0.63</em></span>
                  <span class="mm-chip rs">格鬥 <em>×0.63</em></span>
                  <span class="mm-chip rs">蟲 <em>×0.63</em></span>
                </div>
              </div>
              <p class="mon-detail-note">天氣為<strong>強風</strong>時，烈空坐的龍系與飛行系招式都會得到加成，團體戰捕捉時的等級也較高（Lv25）。</p>

              <h2>烈空坐 角色定位與推薦招式</h2>
              <p class="mon-detail-lead">以 284 的基礎攻擊，烈空坐是遊戲中最強的龍系攻擊手之一，屬於典型的
                 <strong>高攻低防「玻璃大砲」</strong>（防禦僅 170）。牠是<strong>五星傳說團體戰頭目</strong>，可捕獲且有異色（閃光）版本，
                 滿 IV 最大 CP 為 <strong>L40 ${cp40}</strong>、<strong>L50 ${cp50}</strong>。主要價值在團體戰爆發輸出，
                 尤其面對其他龍系對手（如快龍、暴飛龍、烈咬陸鯊）時。</p>
              <ul class="mon-moves">
                <li><span class="mv-k">團體戰輸出</span><span class="mv-v">龍尾 ＋ <b>畫龍點睛</b>（招牌絕招，龍系爆發最高）</span></li>
                <li><span class="mv-k">對戰 PvP</span><span class="mv-v">龍尾 ＋ 廣域破壞／畫龍點睛 <em>（皆為菁英招式）</em></span></li>
                <li><span class="mv-k">好友距離</span><span class="mv-v">20 公里</span></li>
              </ul>

              <h2>烈空坐 對戰聯盟表現</h2>
              <p class="mon-detail-lead">烈空坐在對戰中更適合<strong>大師聯盟</strong>（不需壓 CP）；在超級與特級聯盟因體質偏脆、CP 又常超標，表現只算普通。</p>
              <div class="mon-league">
                <div class="ml-row"><span class="ml-name">大師聯盟</span><span class="ml-bar"><i style="width:76%"></i></span><span class="ml-rk"><b>#96</b> / 405 · 76.3 分</span></div>
                <div class="ml-row"><span class="ml-name">超級聯盟</span><span class="ml-bar"><i style="width:43%"></i></span><span class="ml-rk"><b>#361</b> / 841 · 77.8 分</span></div>
                <div class="ml-row"><span class="ml-name">特級聯盟</span><span class="ml-bar"><i style="width:39%"></i></span><span class="ml-rk"><b>#445</b> / 1143 · 77.2 分</span></div>
              </div>
            </section>`;
        }
    };
    function monDetailHtml(p) {
        const fn = p && MON_DETAILS[p.name];
        return fn ? fn(p) : '';
    }

    // ---- 對戰聯盟表現（每個 ?mon= 頁的專屬內容）------------------------------
    // 這 1079 個網址原本只有一張全等級 CP 表，模板完全一樣，Google 與 AdSense 都
    // 容易判成「大量重複的資料頁」。這一段用站上既有的排名資料，替每一隻算出
    // 屬於牠自己的名次、分數、招式與建議 —— 每頁的數字與結論都不同。
    // ⚠ 排名資料在 data/pokemon_data_and_rankings.js 是用 const 宣告的，
    //   那不會掛到 globalThis 上（只有 var 會），所以得像既有的 POKEDEX 一樣
    //   直接用識別字引用，並用 typeof 擋掉檔案沒載到的情況。
    const LEAGUES = [
        { name: '超級聯盟', cap: 1500,
          arr: (typeof POKEMON_RANKINGS_1500  !== 'undefined') ? POKEMON_RANKINGS_1500  : null },
        { name: '高級聯盟', cap: 2500,
          arr: (typeof POKEMON_RANKINGS_2500  !== 'undefined') ? POKEMON_RANKINGS_2500  : null },
        { name: '大師聯盟', cap: null,
          arr: (typeof POKEMON_RANKINGS_10000 !== 'undefined') ? POKEMON_RANKINGS_10000 : null }
    ];
    // 名稱 → {rank, total, row}，只建一次
    LEAGUES.forEach(lg => {
        lg.index = new Map();
        if (!Array.isArray(lg.arr)) return;
        lg.arr.forEach((r, i) => {
            if (r && r.name && !lg.index.has(r.name)) {
                lg.index.set(r.name, { rank: i + 1, total: lg.arr.length, row: r });
            }
        });
    });

    function moveText(row) {
        if (!row) return '';
        const mk = (n, elite) => n ? esc(n) + (elite ? '<span class="elite">傳授</span>' : '') : '';
        const fast = mk(row.fastMove, row.isEliteFast);
        const ch = [mk(row.chargedMove1, row.isEliteCharged1), mk(row.chargedMove2, row.isEliteCharged2)].filter(Boolean);
        if (!fast && !ch.length) return '';
        return fast + (ch.length ? ' ＋ ' + ch.join('、') : '');
    }

    function pvpAnalysisHtml(p) {
        const found = [];
        for (const lg of LEAGUES) {
            const hit = lg.index.get(p.name);
            if (hit) found.push({ lg: lg, rank: hit.rank, total: hit.total, row: hit.row });
        }
        if (!found.length) return '';

        const rows = found.map(f =>
            '<tr><th scope="row">' + f.lg.name + '</th>'
            + '<td>' + (f.lg.cap ? 'CP ' + f.lg.cap : '無上限') + '</td>'
            + '<td class="rk">#' + f.rank + '<span class="of"> / ' + f.total + '</span></td>'
            + '<td>' + f.row.score + '</td>'
            + '<td class="mv">' + (moveText(f.row) || '—') + '</td></tr>').join('');

        // 結論依這一隻自己的數字而定，不是固定文案
        const best = found.reduce((a, b) => (b.row.score > a.row.score ? b : a));
        const capped = found.filter(f => f.lg.cap);
        const bestCapped = capped.length ? capped.reduce((a, b) => (b.row.score > a.row.score ? b : a)) : null;
        let verdict;
        if (best.lg.cap) {
            verdict = esc(p.name) + ' 在<strong>' + best.lg.name + '</strong>表現最好（第 ' + best.rank
                + ' 名、評分 ' + best.row.score + '）。那個聯盟有 CP ' + best.lg.cap
                + ' 的上限，攻擊值越高就越早撞到上限、能養的等級越低 —— 所以這一隻'
                + '<strong>不該追 100%</strong>，攻擊低、防禦與體力高的個體反而更耐打。'
                + '想知道手上那隻排第幾，可以用 <a class="tab-button" href="../pvp-ranker/">PvP IV 排名</a> 查。';
        } else {
            verdict = esc(p.name) + ' 在<strong>大師聯盟</strong>表現最好（第 ' + best.rank
                + ' 名、評分 ' + best.row.score + '），而大師聯盟沒有 CP 上限 —— 這種情況'
                + '<strong>三圍越高越好，100% 就是最佳解</strong>，可以直接對照上面的滿 IV CP 判斷。';
            if (bestCapped) {
                verdict += '（在有上限的' + bestCapped.lg.name + '只排到第 ' + bestCapped.rank
                    + ' 名，那邊就不必追 100%。）';
            }
        }

        const bd = found[0].row.buddyDistance;
        const extra = bd ? '<p class="pvp-extra">夥伴距離 ' + bd + ' 公里。</p>' : '';

        return '<section class="mon-pvp">'
            + '<h2>' + esc(p.name) + ' 在對戰聯盟的表現</h2>'
            + '<div class="lv-table-wrap"><table class="iv-table pvp-table">'
            + '<thead><tr><th>聯盟</th><th>CP 上限</th><th>排名</th><th>評分</th><th>建議招式</th></tr></thead>'
            + '<tbody>' + rows + '</tbody></table></div>'
            + '<p class="pvp-verdict">' + verdict + '</p>'
            + extra
            + '<p class="pvp-note">排名與評分依各聯盟的 CP 上限計算，會隨遊戲平衡調整而變動；'
            + '標「傳授」的招式需要透過招式學習器取得。'
            + 'PvP 排名資料：<a href="https://pvpoke.com/" target="_blank" rel="noopener">PvPoke</a> 對戰模擬（© PvPoke LLC，<a href="https://github.com/pvpoke/pvpoke/blob/master/LICENSE" target="_blank" rel="noopener">MIT License</a>），中文名稱取自 <a href="https://pvpoketw.com/" target="_blank" rel="noopener">PvPoke 繁中版</a>。</p>'
            + '</section>';
    }

    function renderLevelTable(p) {
        const box = document.getElementById('cpLevelTable');
        if (!box) return;
        if (!p || !CPM || p.atk === undefined) { box.innerHTML = ''; box.hidden = true; return; }
        let rows = '';
        for (let L = 1; L <= BEST_BUDDY_LEVEL; L++) {
            const note = L === BEST_BUDDY_LEVEL ? '⭐ 最佳夥伴加成' : (KEY_LEVELS[L] || '');
            rows += `<tr class="${KEY_LEVELS[L] ? 'key-lv' : ''}${L === BEST_BUDDY_LEVEL ? ' bb-lv' : ''}">`
                  + `<th scope="row">Lv${L}</th>`
                  + `<td class="cp-max">${cpAt(p, L, 15)}</td>`
                  + `<td class="cp-min">${cpAt(p, L, 0)}</td>`
                  + `<td class="lv-note">${note}</td></tr>`;
        }
        box.innerHTML = pvpAnalysisHtml(p) + `
            <section class="iv-table-block" id="iv-table">
              <h2>${p.name} IV 個體值對照表（CP·HP，IV 100%～91.1%）</h2>
              <p class="lv-table-intro">
                ${p.name} IV 總和最高的 35 種組合（IV% ≥ 91.1%），以及各自在 L15／L20／L25／L40 的 CP 與 HP。
                攻／防／耐為個體值（0～15）。
              </p>
              <div class="lv-table-wrap">${ivTableHtml(p)}</div>
              <div class="iv-legend">
                <span><i style="background:#e63946"></i>15</span>
                <span><i style="background:#2b6cb0"></i>14</span>
                <span><i style="background:#2f9e57"></i>13</span>
                <span><i style="background:#d98324"></i>12</span>
                <span><i style="background:#8a8f98"></i>11</span>
              </div>
            </section>
            <h2>${p.name} 全等級 CP 對照表（Lv1～Lv${MAX_LEVEL}）</h2>
            <p class="lv-table-intro">
                ${p.name}（#${p.id}）的基礎數值為 攻擊 ${p.atk}／防禦 ${p.def}／耐力 ${p.sta}。
                下表列出 ${p.name} 在每個等級的 CP：<strong>100% IV</strong>（15／15／15）是該等級的 CP 上限，
                <strong>0% IV</strong>（0／0／0）是下限。抓到的 ${p.name} 若 CP 剛好等於 100% 欄的數字，
                就代表牠是滿 IV；落在兩欄之間則可用來反推 IV 範圍。
            </p>
            <div class="lv-table-wrap">
              <table class="lv-table">
                <caption>${p.name} 各等級 CP（100% IV / 0% IV）</caption>
                <thead><tr><th scope="col">等級</th><th scope="col">100% IV</th><th scope="col">0% IV</th><th scope="col">說明</th></tr></thead>
                <tbody>${rows}</tbody>
              </table>
            </div>
            <p class="lv-table-foot">
                Lv${BEST_BUDDY_LEVEL} 為最佳夥伴狀態下的等級上限；一般強化上限為 Lv${MAX_LEVEL}。
                CP 由 ${p.name} 的基礎數值與各等級的 CP 倍率計算，資料來源為 Pokémon GO GAME_MASTER。
            </p>
            ${monDetailHtml(p)}
            ${relatedHtml(p)}`;
        box.hidden = false;
    }

    // 依查詢找出對應寶可夢（編號完全相符 > 名稱完全相符 > 名稱包含）
    // 比對用 zhLower（繁簡通用），回傳的仍是原物件 → title / h1 用的是繁體原名
    function findMon(q) {
        if (!q) return null;
        const s = zhLower(q.trim());
        return allPokemonData.find(p => String(p.id) === s)
            || allPokemonData.find(p => zhLower(p.name) === s)
            || allPokemonData.find(p => zhLower(p.alt || '') === s)   // 改名前的舊 ?mon= 連結
            || allPokemonData.find(p => zhLower(p.name).includes(s)) || null;
    }
    // 把目前查詢反映到網址列（可分享/可被收錄）並更新標題、描述、canonical
    function syncMonUrlSeo(query) {
        const q = (query || '').trim();
        try {
            const u = new URL(location.href);
            u.searchParams.set('tab', 'cp-checker-app');
            if (q) u.searchParams.set('mon', q); else u.searchParams.delete('mon');
            // 不能直接把 u 交給 replaceState。URLSearchParams 是用
            // application/x-www-form-urlencoded 序列化的，空白會變成 '+'，
            // 但 sitemap 和 canonical 用的是 %20。93 個帶空白的形態名
            // （「椰蛋樹 (阿羅拉形態)」之類）會因此在載入時被改寫網址，
            // Googlebot 看到請求網址 ≠ 渲染後網址 → 判定「頁面會重新導向」。
            // 所以自己組 query string，用跟 canonical 同一套編碼。
            const qs = Array.from(u.searchParams)
                .map(([k, v]) => monParam(k) + '=' + monParam(v)).join('&');
            history.replaceState(history.state, '', u.pathname + (qs ? '?' + qs : '') + u.hash);
        } catch (e) {}
        const canonical = document.querySelector('link[rel="canonical"]');
        const descTag = document.querySelector('meta[name="description"]');
        const h1 = document.querySelector('#cp-checker-app h1');   // h1 也要跟著換,否則整站 1076 個網址共用同一個標題
        if (q) {
            const mon = findMon(q);
            const name = mon ? mon.name : q;
            // 與 index.html head 腳本、scripts/build_cp_static.py 同一套字串（標題同時涵蓋「iv100」與「iv」搜尋）
            document.title = name + ' IV100 CP・IV 個體值對照表｜Lv1-50 CP 表｜Pokémon Go 工具箱';
            if (descTag) descTag.setAttribute('content',
                name + ' 的 IV 100% CP 速查、IV 個體值 CP·HP 對照表與 Lv1～50 全等級 CP 表：查看 ' + name
                + ' 在 15、20、25 等的滿 IV CP、高 IV 組合的 CP 與 HP，以及每個等級的 CP 上下限（100% / 0% IV），快速判斷團體戰捕捉與研究獎勵是否值得。');
            if (canonical) canonical.setAttribute('href',
                location.origin + monHref(q));   // 用同一個編碼規則，才跟 sitemap 完全一致
            if (h1) h1.textContent = name + ' IV100 CP・IV 對照表';
        } else {
            if (h1) h1.textContent = 'IV100 CP 查詢';
            // 清空 → 還原通用 SEO
            document.title = CP_SEO_DEFAULT.title;
            if (descTag) descTag.setAttribute('content', CP_SEO_DEFAULT.desc);
            if (canonical) canonical.setAttribute('href', location.origin + location.pathname + '?tab=cp-checker-app');
        }
    }

    // ---- 卡片清單：深連結時只放需要的那幾張 --------------------------------
    // 原本不管什麼網址都把 1079 張卡片全部塞進 DOM，只用 display:none 藏起來。
    // 但 Google 判定重複看的是「轉譯後的 HTML」，隱藏元素照樣算進去——量過
    // ?mon= 頁面有 99.1% 的 HTML（93 萬字元）跟其他 1078 頁一模一樣，只有
    // 0.89% 是自己的。轟擂金剛猩那頁就是這樣被 Google 覆寫 canonical、
    // 判成「重複網頁」的。
    //
    // 所以：進來時網址帶 ?mon= 就只建立符合的那幾張卡片（Googlebot 不會打字，
    // 看到的就是這個精簡版）；使用者一碰搜尋框才把全部補上。
    // ?tab=cp-checker-app（沒有 mon）仍然建立全部 1079 張 —— 那頁是站內連結
    // 的樞紐，1079 個 <a> 要留在那裡。
    let builtAll = false;

    function matchesQuery(p, query) {
        if (!query) return true;
        return !isNaN(query) ? String(p.id) === query
                             : (zhLower(p.name).includes(query)
                                || zhLower(p.alt || '').includes(query));
    }

    function buildCards(indices) {
        const fragment = document.createDocumentFragment();
        indices.forEach(i => {
            const pokemon = allPokemonData[i];
            const pokemonCard = document.createElement('div');
            pokemonCard.className = 'pokemon-card';
            pokemonCard.dataset.name = zhLower(pokemon.name);
            pokemonCard.dataset.alt = zhLower(pokemon.alt || '');   // 改名前的舊名（?mon= 舊連結用）
            pokemonCard.dataset.id = pokemon.id;
            pokemonCard.dataset.idx = i;   // 對回 allPokemonData（同 dex 的地區形態 id 會重複，不能用 id 反查）
            pokemonCard.innerHTML = `
                <img src="${pokemon.imageUrl}" alt="${pokemon.name}" loading="lazy">
                <div class="pokemon-info">
                    <h2><a class="mon-link" href="${monHref(pokemon.name)}">${esc(pokemon.name)}</a></h2>
                    <div class="id">#${pokemon.id}</div>
                    <div class="cp-container">
                        <div class="cp lv15"><span>Lv15 100% </span>${pokemon.cp15}</div>
                        <div class="cp lv20"><span>Lv20 100% </span>${pokemon.cp20}</div>
                        <div class="cp lv25"><span>Lv25 100% </span>${pokemon.cp25}</div>
                    </div>
                </div>`;
            fragment.appendChild(pokemonCard);
        });
        resultsContainer.appendChild(fragment);
        statusMessage.textContent = `資料載入成功！共 ${allPokemonData.length} 筆資料。`;
    }

    // 使用者要自己搜尋了 → 把剩下的卡片補齊。只做一次。
    // 樞紐頁（沒有 ?mon=）改成只列名稱連結，不建 1079 張完整卡片。
    // 完整卡片一張要輸出「名稱＋#編號＋Lv15/20/25 三個 CP」，1079 張加起來是
    // 5.8 萬字、1084 個 <h2> —— 整頁 99% 是機器產生的表格，人寫的說明被淹沒，
    // AdSense 兩次都判「缺乏價值的內容」。
    // 連結一個都沒少（站內連結樞紐的作用完全保留），?mon= 深連結也不受影響；
    // 使用者一碰搜尋框就會換成完整卡片，操作起來沒有差別。
    let builtIndex = false;
    function buildIndexList() {
        if (builtIndex || builtAll) return;
        builtIndex = true;
        const box = document.createElement("div");
        box.className = "cp-index";
        const frag = document.createDocumentFragment();
        allPokemonData.forEach(p => {
            const a = document.createElement("a");
            a.className = "mon-link";
            a.href = monHref(p.name);
            // 每個名稱前放一張小圖（固定 40×40、lazy，不會造成版面跳動），入口頁與搜尋後的卡片一樣有圖
            const img = document.createElement('img');
            img.src = p.imageUrl; img.alt = ''; img.width = 40; img.height = 40;
            img.loading = 'lazy'; img.decoding = 'async';
            a.appendChild(img);
            a.appendChild(document.createTextNode(p.name));
            frag.appendChild(a);
        });
        box.appendChild(frag);
        resultsContainer.textContent = "";
        resultsContainer.appendChild(box);
        statusMessage.textContent = `共 ${allPokemonData.length} 筆資料，輸入名稱或編號即可查詢。`;
    }

    function ensureAllCards() {
        if (builtAll) return;
        builtAll = true; builtIndex = false;
        resultsContainer.textContent = '';
        buildCards(allPokemonData.map((_, i) => i));
    }

    // 只建立符合這個查詢的卡片（深連結進來、或點站內連結時用）
    function showOnly(query) {
        // ⚠ 要用 zhLower 而不是 toLowerCase：matchesQuery 比對的是 zhLower(p.name)
        // （已正規化成簡體）。只做 toLowerCase 的話，?mon=噴火龍 這種繁體深連結
        // 永遠對不到，那一頁就少了最上面那張 Lv15/20/25 的摘要卡。
        const q = zhLower((query || '').trim());
        resultsContainer.textContent = '';
        buildCards(allPokemonData.reduce((acc, p, i) => {
            if (matchesQuery(p, q)) acc.push(i);
            return acc;
        }, []));
    }

    function filterResults(query) {
        const allCards = resultsContainer.querySelectorAll('.pokemon-card');
        const visibleIdx = [];
        allCards.forEach(card => {
            const pokemonName = card.dataset.name;
            const pokemonAlt = card.dataset.alt;
            const pokemonId = card.dataset.id;
            const isQueryNumeric = !isNaN(query);
            // 也比對舊名：名稱從英文改成中文之前的 ?mon= 連結（Flabebe、Farfetch'd…）還要能開
            let isMatch = !query || (isQueryNumeric ? pokemonId===(query)
                                                    : (pokemonName.includes(query) || (!!pokemonAlt && pokemonAlt.includes(query))));
            card.style.display = isMatch ? 'flex' : 'none';
            if (isMatch) visibleIdx.push(+card.dataset.idx);
        });
        if (!visibleIdx.length && query) {
                statusMessage.textContent = "找不到符合條件的寶可夢。";
        } else {
                statusMessage.textContent = `資料載入成功！共 ${allPokemonData.length} 筆資料。`;
        }
        // 有在搜尋時把「這些數字怎麼用」收起來。
        // 那段說明放在對照表與結果之間（放結果下面等於沒有 —— 預設 1079 張卡片，
        // 整頁高十幾萬 px）。但使用者一旦開始查，就不該讓他捲過一整屏文字才看到 CP。
        // 沒輸入時＝剛進頁面的瀏覽狀態，說明就該看得到。
        const guide = document.querySelector('#cp-checker-app .cp-guide');
        if (guide) guide.hidden = !!query;
        const popular = document.querySelector('#cp-checker-app .cp-pop-wrap');   // 熱門寶可夢也一樣，搜尋時收起
        if (popular) popular.hidden = !!query;

        // 鎖定到單一寶可夢時，補上牠的全等級 CP 表（這是每個 ?mon= 網址的主要獨立內容）
        const lockedMon = resolveOne(query, visibleIdx);
        renderLevelTable(lockedMon);
        updateReversePanel(lockedMon);   // 同步 CP 反查面板（顯示/隱藏 + 換寶可夢即時重算）
    }
    // CP 反查 IV：查詢按鈕與 Enter
    const cpReverseBtn = document.getElementById('cpReverseBtn');
    if (cpReverseBtn) cpReverseBtn.addEventListener('click', runReverse);
    RV_FIELDS.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runReverse(); } });
    });
    // focus 就先把卡片補齊：使用者打第一個字之前就備好，感覺不到延遲
    searchInput.addEventListener('focus', ensureAllCards);
    searchInput.addEventListener('input', () => {
        ensureAllCards();   // 深連結進來時 DOM 裡只有幾張卡，要先補齊才能搜尋
        const query = zhLower(searchInput.value.trim());   // 繁簡通用:兩邊都正規化成簡體再比
        filterResults(query);
        // 根據輸入框是否有值來顯示/隱藏按鈕
        clearBtn.style.display = searchInput.value ? 'block' : 'none';
        syncMonUrlSeo(searchInput.value);   // 網址列/標題隨查詢更新
    });

    clearBtn.addEventListener('click', () => {
        searchInput.value = '';
        ensureAllCards();
        filterResults(''); // 傳入空字串來顯示所有結果
        clearBtn.style.display = 'none';
        syncMonUrlSeo('');   // 清掉 ?mon= 並還原通用 SEO
        searchInput.focus();
    });
    searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            searchInput.blur();
        }
    });
    // 網址帶 ?mon= → 只建立那幾張卡（Googlebot 看到的就是這個精簡版）；
    // 沒帶 → 建立全部 1079 張，這頁是站內連結的樞紐。
    if (CP_INITIAL_MON) showOnly(CP_INITIAL_MON); else buildIndexList();   // 樞紐頁只列連結，搜尋時才換成完整卡片

    // 站內連結（卡片標題、相關寶可夢）點下去：走原本的即時篩選，不整頁重載。
    // href 仍然是真的網址，所以 Google 照樣把它當連結、使用者也能用中鍵開新分頁。
    function onMonLinkClick(event) {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const a = event.target.closest && event.target.closest('a.mon-link');
        if (!a) return;
        const raw = (a.getAttribute('href') || '').split('mon=')[1];
        if (!raw) return;
        event.preventDefault();
        const name = decodeURIComponent(raw);
        searchInput.value = name;
        // 還沒展開全部時就只換成目標那幾張卡，維持精簡的 DOM；
        // 展開過了就照原本的篩選走。
        if (!builtAll) showOnly(name);
        filterResults(zhLower(name.trim()));   // 卡片 dataset 存的是 zhLower 後的值，查詢也要同一套
        clearBtn.style.display = 'block';
        syncMonUrlSeo(name);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    resultsContainer.addEventListener('click', onMonLinkClick);
    const cpLevelTableBox = document.getElementById('cpLevelTable');
    if (cpLevelTableBox) cpLevelTableBox.addEventListener('click', onMonLinkClick);

    // 深連結：有人開 ?tab=cp-checker-app&mon=皮卡丘 → 自動填入搜尋框並顯示結果
    if (CP_INITIAL_MON) {
        searchInput.value = CP_INITIAL_MON;
        filterResults(zhLower(CP_INITIAL_MON.trim()));   // 同上；syncMonUrlSeo 仍傳原文，canonical 不變
        clearBtn.style.display = 'block';
        // 直接呼叫。原本這裡包了 setTimeout(0)，是為了讓「該寶可夢的 SEO」排在
        // main.js 的 applySeo（通用標題）之後才設定，免得被蓋掉；但那是在賭執行順序，
        // Googlebot 若在中間拍到快照，canonical 就是不帶 mon 的那個版本。
        // 現在 applySeo() 看到網址有 ?mon= 會自己跳過，不必再靠計時器搶。
        syncMonUrlSeo(CP_INITIAL_MON);
    }
}
