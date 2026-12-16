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
  // 日文：平假名一律當片假名（打「ぴかちゅう」找得到「ピカチュウ」），小字當大字（ッ=ツ、ャ=ヤ，漏打小字也對得到）
  var KS='ァィゥェォッャュョヮヵヶ', KL='アイウエオツヤユヨワカケ';
  function kana(s){
    return s.replace(/[\u3041-\u3096]/g,function(c){ return String.fromCharCode(c.charCodeAt(0)+0x60); })
            .replace(/[ァィゥェォッャュョヮヵヶ]/g,function(c){ return KL.charAt(KS.indexOf(c)); });
  }
  window.searchKey=function(s){
    s=String(s==null?'':s);
    if(s.normalize){ try{ s=s.normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC'); }catch(e){} }
    return kana(window.zhLower(s)).replace(/ß/g,'ss').replace(PUNCT,'');   // ß=ss（德文）
  };
  // 多個關鍵字:用空白或逗號分開,每一段都要對中(可以對中不同欄位,例如「fest 東京」「2025 日本」)
  window.searchTokens=function(q){
    // 「#25」「＃25」是在找編號 → 保留 # 前綴（各頁的編號比對會看它），不然 # 被拿掉後會對中一堆含 25 的造型代碼
    return String(q==null?'':q).split(/[\s,，、]+/).map(function(t){
      var m=/^[#＃](\d+)$/.exec(t); return m?'#'+m[1]:window.searchKey(t);
    }).filter(Boolean);
  };

  // ===== 第三層：搜尋 0 筆時猜「你是不是要找…」 =====
  // 詞庫（vocab）由各頁從自己的資料給：背卡中英文名、別名、寶可夢各語言名稱…… 新增資料就自動跟著有，不用人工整理。
  // 比對用「拼錯幾個字」（OSA 距離：多打、漏打、打錯、相鄰兩字對調），
  // 而且是在詞庫字串「裡面」找最像的一段 —— 打「gofset」會在「GO Fest 2026: Tokyo」裡找到「GO Fest」。
  // 中文同音字（注音、拼音輸入法選錯字：小火碼 → 小火馬）只算三分之一個錯字，所以同音的會排在前面；
  // 捲舌、r/l、n/l、前後鼻音分不清的「模糊音」也算同音（見 fuzzy）。
  // test(查詢字串) 由各頁提供，回傳那個查詢實際會有幾筆；只推薦「真的找得到東西」的寫法，不會叫人去搜另一個 0 筆。
  // 距離的單位：一般錯字（多打、漏打、打錯、對調）3 分、同音字 1 分。
  var CJK=/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
  function allow(k){   // 這個長度最多容許錯幾分（一般錯字 3 分、同音字 1 分）：太短的詞錯一個字就面目全非，不猜
    var n=k.length;
    // 中文兩個字：2 分 = 只能錯同音字，一個或兩個都錯都可以（台被、抬背 → 台北）；
    //   一般錯字（3 分）就不猜 —— 兩個字錯一個只剩一個對得上，什麼都配得到
    // 中文三到五個字：4 分 = 一個一般錯字再加一個同音字（伊非耳 → 伊裴爾：非/裴 錯字 3 分 + 耳/爾 同音 1 分），或最多四個同音字
    if(CJK.test(k)) return n>=6?6:n>=3?4:n===2?2:0;
    return n>=11?9:n>=7?6:n>=4?3:0;
  }

  // ---- 同音字表（js/zh-pinyin.js，約 30KB）：打中文搜尋時才載，不拖慢一般頁面 ----
  var PYSRC=((document.currentScript||{}).src||'').replace(/zh-search\.js(\?.*)?$/,'zh-pinyin.js');
  var PYM=null, PYL=0, PYW=[];
  function pyLoad(){
    if(window.ZH_PY||PYL||!PYSRC||!document.createElement) return;
    PYL=1;
    var sc=document.createElement('script'); sc.src=PYSRC; sc.async=true;
    sc.onload=function(){ PYM=null; var w=PYW; PYW=[]; for(var i=0;i<w.length;i++){ try{ w[i](); }catch(e){} } };
    sc.onerror=function(){ PYW=[]; };
    (document.head||document.documentElement).appendChild(sc);
  }
  // 「模糊音」：台灣口音常分不清的音也當同音 —— 捲舌 zh/z、ch/c、sh/s，r/l（然/蘭：藏瑪然特 → 藏馬蘭特），
  // n/l（年/連），後鼻音 eng/en、ing/in（風/分、星/新），hu/w（黃/王、胡/吳：凤凰 → 鳳王）。讀音先折成同一個寫法再比
  function fuzzy(py){
    return py.replace(/^([zcs])h/,'$1').replace(/^[rn](?!g)/,'l').replace(/([ei])ng$/,'$1n')
             .replace(/^hu(ang)?$/,function(m,a){ return a?'wang':'wu'; });
  }
  // 常被「讀半邊」唸錯的字，多給一個讀音（伊裴爾塔爾的「裴」常被唸成 fei → 打伊斐、伊菲也猜得到）
  var MISREAD={'裴':'fei'};
  function pyOf(ch){   // 一個字的讀音（模糊音折過）；沒有表或不認得 → null
    if(!PYM){
      if(!window.ZH_PY) return null;
      PYM={}; var t=window.ZH_PY, k, f, i, c;
      for(k in t){ f=fuzzy(k); for(i=0;i<t[k].length;i++){ c=t[k].charAt(i); (PYM[c]=PYM[c]||[]).push(f); } }
      for(c in MISREAD) (PYM[c]=PYM[c]||[]).push(fuzzy(MISREAD[c]));
    }
    return PYM[ch]||null;
  }
  function homo(a,b){
    var x=pyOf(a), y; if(!x||!(y=pyOf(b))) return false;
    for(var i=0;i<x.length;i++) if(y.indexOf(x[i])!==-1) return true;
    return false;
  }
  var HAN=/[\u3400-\u9fff]/, SIMQ=/[\u30a1-\u30fc\uac00-\ud7a3]/;
  function kb(c){   // 片假名去掉濁音、半濁音：ガ→カ、パ→ハ、ヴ→ウ
    var x=c.charCodeAt(0); if(x<0x30a1||x>0x30fa) return null;
    try{ return c.normalize('NFD').charAt(0); }catch(e){ return c; }
  }
  function hg(c){   // 韓文一個字拆成 [子音, 母音, 收尾音]
    var x=c.charCodeAt(0)-0xac00; return x>=0&&x<11172?[(x/588)|0,((x%588)/28)|0,x%28]:null;
  }
  // 韓文母音裡現代發音一樣的，折成同一個（v = 母音編號，c = 子音編號）：
  //   ㅐ/ㅔ、ㅒ/ㅖ、ㅙ/ㅚ/ㅞ（메시 → 매시붕、래쿠 → 레쿠쟈）；
  //   ㅈ ㅉ ㅊ 後面的 ㅑ/ㅏ、ㅕ/ㅓ、ㅛ/ㅗ、ㅠ/ㅜ、ㅒ/ㅐ、ㅖ/ㅔ（레쿠자 → 레쿠쟈、프리저 → 프리져、피카추 → 피카츄）
  function kv(v,c){
    if(c>=12&&c<=14){ if(v===2)v=0; else if(v===6)v=4; else if(v===12)v=8; else if(v===17)v=13; else if(v===3)v=1; else if(v===7)v=5; }
    if(v===5)v=1; else if(v===7)v=3; else if(v===11||v===15)v=10;
    return v;
  }
  // 兩個字「很像」（算 1 分，一般錯字 3 分）：
  //   中文同音或模糊音；日文只差濁音（カ/ガ、ハ/バ/パ）、長音「ー」打成母音（カイリュー/カイリュウ）；
  //   韓文只差一個發音一樣的母音（見 kv）
  // 回傳換掉這個字的分數（1 或 2），不像就回 0（一般錯字 3 分）
  //   韓文其他只差一個子音或母音的（收尾音打錯）算 2 分：韓文一個字三個部分，每個字都差一點的（피카추 → 지라치）不該猜
  function sim(a,b){
    var x, y, i, d;
    if((x=kb(a))&&(y=kb(b))) return x===y?1:0;
    if(a==='ー'||b==='ー') return 'アイウエオ'.indexOf(a==='ー'?b:a)!==-1?1:0;
    if((x=hg(a))&&(y=hg(b))){
      for(d=0,i=0;i<3;i++) if(x[i]!==y[i]) d++;
      if(d!==1) return 0;
      return x[1]!==y[1]&&kv(x[1],x[0])===kv(y[1],y[0])?1:2;
    }
    return homo(a,b)?1:0;
  }

  function keyMap(s){   // 一個字一個字算 searchKey，記住每個比對用字元來自原字串的哪裡，猜到後才切得回原本的寫法（大小寫、空白、繁體）
    var k='', a=[], b=[], i=0, n, p, j;
    while(i<s.length){
      n=(s.charCodeAt(i)>=0xd800&&s.charCodeAt(i)<0xdc00)?2:1;
      p=window.searchKey(s.substr(i,n));
      for(j=0;j<p.length;j++){ k+=p.charAt(j); a.push(i); b.push(i+n); }
      i+=n;
    }
    return {s:s,k:k,a:a,b:b};
  }
  // 詞庫的每一項是字串，或 {s:另一種寫法, show:要顯示的名字}：
  //   拼音、羅馬字、韓文初聲（pikaqiu、fushigidane、ㅍㅋㅊ）不放進一般搜尋（短字母會多出一堆不相干的結果），
  //   只在 0 筆時拿來猜；猜中時建議的是 show（皮卡丘），不是 pikaqiu
  function prep(vocab){
    if(vocab._sv) return vocab._sv;
    var seen={}, out=[], i, e, s, sh, m;
    for(i=0;i<vocab.length;i++){
      e=vocab[i]; sh='';
      if(e&&typeof e==='object'){ sh=String(e.show==null?'':e.show); e=e.s; }
      s=String(e==null?'':e).trim();
      if(!s||seen[s+' => '+sh]) continue; seen[s+' => '+sh]=1;
      m=keyMap(s); if(m.k.length>=2){ if(sh) m.show=sh; out.push(m); }
    }
    try{ Object.defineProperty(vocab,'_sv',{value:out}); }catch(e){}
    return out;
  }
  // q 在 k 裡面最像的一段：回傳 [距離, 起點, 終點, 不在單字邊界的頭尾數]（近似子字串比對，起點用另一張表跟著記）
  var WORD=/[0-9A-Za-z\u00c0-\u024f\u0370-\u04ff]/;   // 拼音文字的字母數字；中日韓字之間本來就沒空白，都算詞邊界
  function edge(s,x){ return x<=0||x>=s.length||!WORD.test(s.charAt(x-1))||!WORD.test(s.charAt(x)); }
  // 更嚴格的邊界：字串頭尾、空白或標點。中日文沒有空白，靠這個分出「ポッチャマ」整個名字 vs 切出來的「ッチャマ」
  var SEPC=/[\s.,:;!?'"()\[\]\/\-_&+~|・「」『』（）【】、，。：；！？]/;
  function sep(s,x){ return x<=0||x>=s.length||SEPC.test(s.charAt(x-1))||SEPC.test(s.charAt(x)); }
  var BUF=null;
  function near(q,v,lim,hq){
    var k=v.k, n=q.length, L=k.length, j, i, c, d, s, qc, kc;
    if(!BUF||BUF[0].length<=L){ BUF=[]; for(i=0;i<6;i++) BUF.push(new Int32Array(L+64)); }   // 六列共用，不要每個詞庫字串都配一次記憶體
    var p2=BUF[0], p=BUF[1], cu=BUF[2], s2=BUF[3], sp=BUF[4], sc=BUF[5], t;
    for(j=0;j<=L;j++){ p[j]=0; sp[j]=j; }
    var del0=0, dq, ik;
    for(i=1;i<=n;i++){
      qc=q.charAt(i-1);
      // 多打這個字的代價：長音「ー」、德文 ae/oe/ue 的 e（ä 打成 ae）只算 1 分
      dq=(qc==='ー'||(qc==='e'&&i>1&&'aou'.indexOf(q.charAt(i-2))!==-1))?1:3;
      del0+=dq; cu[0]=del0; sc[0]=0; var rowMin=del0;
      for(j=1;j<=L;j++){
        kc=k.charAt(j-1);
        c=qc===kc?0:(hq[i-1]&&(c=sim(qc,kc)))?c:3;   // 很像的字 1～2 分（見 sim）、一般錯字 3 分
        d=p[j-1]+c; s=sp[j-1];
        if(p[j]+dq<d||(p[j]+dq===d&&sp[j]<s)){ d=p[j]+dq; s=sp[j]; }   // 一樣分數時取起點比較前面的（ポチャマ → 整個「ポッチャマ」，不是「ッチャマ」）
        ik=kc==='ー'?1:3;   // 漏打長音也只算 1 分
        if(cu[j-1]+ik<d||(cu[j-1]+ik===d&&sc[j-1]<s)){ d=cu[j-1]+ik; s=sc[j-1]; }
        if(i>1&&j>1&&qc===k.charAt(j-2)&&q.charAt(i-2)===kc&&p2[j-2]+3<d){ d=p2[j-2]+3; s=s2[j-2]; }
        cu[j]=d; sc[j]=s; if(d<rowMin) rowMin=d;
      }
      if(i>1&&rowMin>lim+3) return null;   // 已經差太多，後面只會更差（留一個字的餘裕給對調）
      t=p2; p2=p; p=cu; cu=t; t=s2; s2=sp; sp=sc; sc=t;
    }
    // 一樣像的話：先挑頭尾剛好是完整單字的（pokelidd → 「Poké Lid」而不是「Poké Lid G」），再挑長度跟輸入最接近的
    var bd=1e9, bs=0, be=0, bw=9, w;
    for(j=1;j<=L;j++){
      if(p[j]>bd||p[j]>lim||j<=sp[j]) continue;
      // 頭尾不在單字邊界的（切在英文單字中間）扣比較重，不在空白／標點旁的（中日文名字切一半）扣比較輕
      w=4*((edge(v.s,v.a[sp[j]])?0:1)+(edge(v.s,v.b[j-1])?0:1))+(sep(v.s,v.a[sp[j]])?0:1)+(sep(v.s,v.b[j-1])?0:1);
      if(p[j]<bd||w<bw||(w===bw&&Math.abs(j-sp[j]-n)<Math.abs(be-bs-n))){ bd=p[j]; bs=sp[j]; be=j; bw=w; }
    }
    return bd<=lim?[bd,bs,be,bw]:null;
  }
  // 一個找不到的詞 → 最多 6 個改正寫法（原字串的寫法），由像到不像
  function fix(tk,V){
    var lim=allow(tk); if(tk.length<2) return [];   // 太短不能猜錯字，但還是可以完全對中拼音、羅馬字、初聲（ㅍㅋㅊ）
    var hq=[], i, v, r, rep, rk, g, got={}, list=[];
    for(i=0;i<tk.length;i++){ var ch=tk.charAt(i); hq.push(SIMQ.test(ch)||(HAN.test(ch)&&!!pyOf(ch))); }
    for(i=0;i<V.length;i++){
      v=V[i]; if(!lim&&!v.show) continue;
      if(3*v.k.length<3*tk.length-lim) continue;
      // 一般詞庫完全對中 = 這個詞本來就搜得到，不用猜；另一種寫法（v.show）完全對中正是要猜的（打 pikaqiu → 皮卡丘）
      r=near(tk,v,lim,hq); if(!r||(!r[0]&&!v.show)) continue;
      rep=v.show||v.s.slice(v.a[r[1]],v.b[r[2]-1]).trim(); rk=window.searchKey(rep);
      if(!rk||rk===tk) continue;
      g=got[rk];
      if(!g){ got[rk]=g={rep:rep,d:r[0],w:r[3],c:0,ln:Math.abs(rk.length-tk.length)}; list.push(g); }
      if(r[0]<g.d||(r[0]===g.d&&r[3]<g.w)){ g.d=r[0]; g.w=r[3]; g.rep=rep; }
      g.c++;   // 越多地方出現的寫法越可能是使用者要的（例如「GO Fest」比某一張卡的冷門字常見）
    }
    // 排序：錯越少越前面（同音字只算半個）→ 頭尾剛好是完整單字的優先（gumna → Gunma，不是從「…ium, Na…」切出來的碎片）→ 出現越多次越前面
    list.sort(function(x,y){ return x.d-y.d||x.w-y.w||y.c-x.c||x.ln-y.ln; });
    // 頭尾都切在單字中間的（「…ium, Na…」）幾乎都是碎片：有正常的候選就不要它們
    if(list.length&&list[0].w<8) list=list.filter(function(g){ return g.w<8; });
    return list.slice(0,6).map(function(g){ return g.rep; });
  }
  // 回傳最多 3 個建議 [{q:查詢字串, n:筆數}]，最像的在前；沒得猜 → []
  // again（可省略）：中文同音字表還在載入時先用沒有同音字的結果，表載好後會呼叫 again()，讓頁面重猜一次
  window.searchSuggest=function(q,vocab,test,again){
    var MAX=3, out=[], seen={}, raw, V, opts=[], bad=0, i, tried=0;
    raw=String(q==null?'':q).split(/[\s,，、]+/).filter(function(t){ return /^[#＃]\d+$/.test(t)||window.searchKey(t); });
    if(!raw.length||!vocab||!vocab.length) return out;
    if(HAN.test(q)&&!window.ZH_PY){ pyLoad(); if(again&&PYL) PYW.push(again); }   // 只有打漢字才需要同音字表
    V=prep(vocab);
    // test 可以回傳筆數，或 {n:筆數, id:結果的特徵}：結果完全一樣的建議只留第一個
    // （pikachiu 會同時猜到 Pikachu、pikachuu（羅馬字）、pikaqiu（拼音），其實都是皮卡丘）
    function num(c){ return typeof c==='object'&&c?c.n:c; }   // test 回傳數字或 {n,id} 都可以
    function add(s){
      var k=window.searchKey(s); if(seen[k]) return; seen[k]=1;
      tried++; var c=test(s), n=typeof c==='object'&&c?c.n:c, id=typeof c==='object'&&c?c.id:null;
      if(!(n>0)) return;
      if(id!=null){ if(seen['\u0001'+id]) return; seen['\u0001'+id]=1; }
      out.push({q:s,n:n});
    }
    for(i=0;i<raw.length;i++){
      if(/^[#＃]\d+$/.test(raw[i])||num(test(raw[i]))>0){ opts.push([raw[i]]); continue; }
      var f=fix(window.searchKey(raw[i]),V); bad++;
      opts.push(f.length?f:null);
    }
    seen[window.searchKey(raw.join(''))]=1;   // 原本那句（0 筆）不要再推薦回去
    function walk(k,acc){   // 每個找不到的詞試它的候選，整句有結果的組合收起來（最多試 20 種）
      if(out.length>=MAX||tried>=20) return;
      if(k===opts.length){ add(acc.join(' ')); return; }
      for(var j=0;j<opts[k].length&&out.length<MAX;j++) walk(k+1,acc.concat(opts[k][j]));
    }
    if(bad&&opts.every(Boolean)) walk(0,[]);
    if(out.length<MAX&&raw.length>1){   // 拆開改不了（或每個詞單獨都對得到、合起來 0 筆）→ 整句當一個詞再猜
      var all=fix(window.searchKey(raw.join('')),V);
      for(i=0;i<all.length&&out.length<MAX;i++) add(all[i]);
    }
    return out;
  };'''


def common_hanzi():
    """常用字：Big5 常用字區（繁體 5401 字）＋ GB2312（簡體 6763 字）。
    同音字表要涵蓋「使用者可能打錯成的字」，不能只收站上資料出現的字（小火「碼」不在資料裡）。"""
    out = set()
    for hi in range(0xA4, 0xC7):            # Big5 常用字 A440–C67E
        for lo in list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF)):
            try: out.add(bytes([hi, lo]).decode("big5"))
            except UnicodeDecodeError: pass
    for hi in range(0xB0, 0xF8):            # GB2312 一、二級漢字
        for lo in range(0xA1, 0xFF):
            try: out.add(bytes([hi, lo]).decode("gb2312"))
            except UnicodeDecodeError: pass
    return {c for c in out if "\u4e00" <= c <= "\u9fff"}


def build_pinyin(chars):
    """js/zh-pinyin.js：讀音（不分聲調）→ 這個讀音的字。搜尋 0 筆時判斷同音字用（小火碼 → 小火馬）。
    不分聲調是刻意的：注音／拼音輸入法選錯字常常連聲調都不同，寧可多猜。"""
    try:
        from pypinyin import pinyin, Style
    except ImportError:
        print("注意:沒有 pypinyin,略過 js/zh-pinyin.js(同音字建議會停用;要產生請 pip install pypinyin)")
        return
    t2s = opencc.OpenCC("t2s")
    allc = common_hanzi() | set(chars)
    allc |= {t2s.convert(c) for c in list(allc) if len(t2s.convert(c)) == 1}   # 搜尋時繁體會先轉成簡體再比
    by = {}
    for c in sorted(allc):
        # 只收最常用的讀音：多音字的冷門讀音（娃 gui、大 tai、被 bi）會讓「跟貴」猜成「根娃」、「台被」多出「大比」
        for py in set(pinyin(c, style=Style.NORMAL, heteronym=False)[0]):
            if py and py.isascii() and py.isalpha():
                by.setdefault(py, []).append(c)
    data = {k: "".join(v) for k, v in sorted(by.items())}
    out = os.path.join(HERE, "js", "zh-pinyin.js")
    open(out, "w", encoding="utf-8", newline="\n").write(
        "/* 同音字表(讀音不分聲調 → 字)。搜尋 0 筆時判斷同音錯字用,由 zh-search.js 在打中文時才載入。\n"
        "   由 scripts/build_zh_table.py 產生(需要 pypinyin),不要手改。 */\n"
        "window.ZH_PY=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"同音字表:{len(allc)} 字、{len(data)} 個讀音,寫出 js/zh-pinyin.js({os.path.getsize(out):,} bytes)")


# ---- 只給搜尋用的寶可夢名稱（trade-list/data/names/<code>.json，三個頁面跟 7 種語言的名稱一起載入比對） ----
#   zh-py  ：中文名的拼音（不分聲調、不加空白）—— 打「pikaqiu」找得到皮卡丘
#   ja-ro  ：日文名的羅馬字（平文式）—— 打「fushigidane」找得到フシギダネ
#   ko-cho ：韓文名的初聲 —— 打「ㅍㅋㅊ」找得到피카츄（韓國網站常見的搜尋方式）
# 不在介面的語言選單裡，只是多幾種「寫法」讓搜尋對得到。
NAMES_DIR = os.path.join(HERE, "trade-list", "data", "names")

KANA = dict(zip(
    "アイウエオカキクケコガギグゲゴサシスセソザジズゼゾタチツテトダヂヅデドナニヌネノハヒフヘホバビブベボパピプペポマミムメモヤユヨラリルレロワヲンヴァィゥェォャュョヮ",
    "a i u e o ka ki ku ke ko ga gi gu ge go sa shi su se so za ji zu ze zo ta chi tsu te to da ji zu de do "
    "na ni nu ne no ha hi fu he ho ba bi bu be bo pa pi pu pe po ma mi mu me mo ya yu yo ra ri ru re ro wa o n vu "
    "a i u e o ya yu yo wa".split()))


def romaji(name):
    s = "".join(chr(ord(c) + 0x60) if "\u3041" <= c <= "\u3096" else c for c in name)   # 平假名→片假名
    out, i, dbl = "", 0, False
    while i < len(s):
        c, nx = s[i], s[i + 1] if i + 1 < len(s) else ""
        if c == "ッ":
            dbl = True; i += 1; continue
        if c == "ー":
            v = [ch for ch in out if ch in "aeiou"]
            out += v[-1] if v else ""; i += 1; continue
        if c not in KANA:
            if c.isalnum(): out += c.lower()
            i += 1; continue
        r = KANA[c]
        if nx in "ャュョ" and nx and c not in "ャュョァィゥェォ":          # キャ kya、シャ sha、チュ chu、デュ dyu
            v = KANA[nx][-1]
            r = (r[:-1] if r in ("shi", "chi", "ji") else r[:-1] + "y") + v
            i += 1
        elif nx in "ァィゥェォ" and nx and c not in "ャュョァィゥェォ":    # ファ fa、ティ ti、ウィ wi、シェ she、ヴァ va
            stem = {"ウ": "w", "イ": "y"}.get(c, r[:-1] if r[-1] in "aeiou" else r)
            r = stem + KANA[nx]
            i += 1
        if dbl:
            r = ("t" if r.startswith("ch") else r[0]) + r; dbl = False
        out += r; i += 1
    return out


CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"


def chosung(name):
    return "".join(CHO[(ord(c) - 0xAC00) // 588] if "가" <= c <= "힣" else (c if c.isalnum() else "") for c in name)


def build_name_variants():
    def load(code):
        return json.load(open(os.path.join(NAMES_DIR, code + ".json"), encoding="utf-8"))
    def save(code, d):
        d = {k: v for k, v in d.items() if v}
        json.dump(d, open(os.path.join(NAMES_DIR, code + ".json"), "w", encoding="utf-8", newline="\n"),
                  ensure_ascii=False, separators=(",", ":"))
        print(f"names/{code}.json:{len(d)} 隻")
    save("ja-ro", {k: romaji(v) for k, v in load("ja").items()})
    save("ko-cho", {k: chosung(v) for k, v in load("ko").items()})
    try:
        from pypinyin import lazy_pinyin
    except ImportError:
        print("注意:沒有 pypinyin,略過 names/zh-py.json")
        return
    from pypinyin import pinyin, Style
    import itertools

    def readings(name):
        """名字的拼音；有多音字就把各種念法都列出來（藏瑪然特：cangmarante、zangmarante），最多 4 種。
        第一種是 pypinyin 依詞語判斷的念法；名字是自創詞，猜不準，所以其他念法也收。"""
        first = "".join(lazy_pinyin(name)).lower()
        per = [list(dict.fromkeys(r)) for r in pinyin(name, style=Style.NORMAL, heteronym=True)]
        out = [first]
        for combo in itertools.islice(itertools.product(*per), 64):
            v = "".join(combo).lower()
            if v not in out: out.append(v)
            if len(out) >= 4: break
        return " ".join(out)
    save("zh-py", {k: readings(v) for k, v in load("zh").items()})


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

    build_pinyin(chars)
    build_name_variants()
    print(f"掃過 {len(SOURCES) - len(missing)} 個來源,漢字 {len(chars)} 個")
    print(f"繁簡不同而需要對照的:{len(m)} 個")
    print(f"已寫出 js/zh-search.js({os.path.getsize(out):,} bytes)")
    if missing:
        print("⚠ 找不到(略過):" + ", ".join(missing))


if __name__ == "__main__":
    main()
