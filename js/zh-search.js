/* 繁簡通用搜尋。
   站上的名稱全是繁體(來源 PokeMiners 只有 i18n_chinesetraditional,沒有簡體),
   所以使用者打「妙蛙种子」會一個字都對不到。

   做法:把「被搜尋的字串」與「使用者輸入」都正規化成簡體再比對。
   方向很重要 —— 繁→簡是多對一(發/髮→发),轉過去只會合併、不會產生歧義;
   反過來簡→繁是一對多,得試所有組合,會爆炸。

   這張表只收「站上資料實際出現、而且繁簡不同」的字(517 個),不是整套 OpenCC 字典。
   由 scripts/build_zh_table.py 產生,不要手改。 */
(function(){
  var T2S={"並":"并","亞":"亚","佔":"占","來":"来","俠":"侠","個":"个","倫":"伦","偉":"伟","偵":"侦","偽":"伪","傑":"杰","傘":"伞","傳":"传","傷":"伤","優":"优","兒":"儿","內":"内","凍":"冻","凱":"凯","別":"别","則":"则","剛":"刚","劃":"划","劇":"剧","劍":"剑","動":"动","務":"务","勝":"胜","勢":"势","勵":"励","區":"区","協":"协","厲":"厉","參":"参","叢":"丛","員":"员","啞":"哑","啟":"启","喚":"唤","單":"单","噴":"喷","國":"国","園":"园","圓":"圆","圖":"图","團":"团","堅":"坚","場":"场","塊":"块","塗":"涂","塵":"尘","壓":"压","壘":"垒","壞":"坏","壯":"壮","壺":"壶","夠":"够","夢":"梦","夥":"伙","奧":"奥","奮":"奋","婦":"妇","嬰":"婴","學":"学","宮":"宫","實":"实","寧":"宁","寫":"写","寶":"宝","將":"将","尋":"寻","對":"对","屬":"属","岡":"冈","島":"岛","嶼":"屿","師":"师","帶":"带","幹":"干","幾":"几","庫":"库","廣":"广","張":"张","強":"强","彈":"弹","後":"后","從":"从","徵":"征","徹":"彻","惡":"恶","愛":"爱","態":"态","慶":"庆","懶":"懒","戀":"恋","戰":"战","捲":"卷","採":"采","揚":"扬","換":"换","揮":"挥","搖":"摇","搗":"捣","撥":"拨","擁":"拥","擇":"择","擊":"击","擬":"拟","擲":"掷","擴":"扩","攔":"拦","攝":"摄","敗":"败","斬":"斩","於":"于","時":"时","曉":"晓","曠":"旷","會":"会","東":"东","條":"条","梟":"枭","棄":"弃","棲":"栖","極":"极","槍":"枪","樂":"乐","標":"标","樣":"样","樹":"树","橋":"桥","機":"机","橫":"横","檔":"档","櫻":"樱","歐":"欧","歡":"欢","歸":"归","殘":"残","殼":"壳","氣":"气","沒":"没","沖":"冲","涼":"凉","淚":"泪","淨":"净","湧":"涌","溝":"沟","溫":"温","滾":"滚","滿":"满","漢":"汉","漣":"涟","潔":"洁","潛":"潜","潤":"润","澀":"涩","澤":"泽","濟":"济","濱":"滨","灘":"滩","灣":"湾","為":"为","烏":"乌","無":"无","熱":"热","熾":"炽","燈":"灯","燒":"烧","燙":"烫","燦":"灿","燭":"烛","爺":"爷","爾":"尔","牆":"墙","獅":"狮","獎":"奖","獨":"独","獲":"获","獵":"猎","獸":"兽","獺":"獭","現":"现","瑪":"玛","環":"环","畢":"毕","畫":"画","異":"异","疊":"叠","療":"疗","發":"发","盜":"盗","盤":"盘","盧":"卢","盪":"荡","眾":"众","碼":"码","磯":"矶","祕":"秘","禮":"礼","禿":"秃","種":"种","稱":"称","筆":"笔","節":"节","範":"范","篤":"笃","篩":"筛","簡":"简","籃":"篮","籠":"笼","紀":"纪","約":"约","紅":"红","紋":"纹","納":"纳","紐":"纽","純":"纯","紙":"纸","級":"级","細":"细","紳":"绅","終":"终","組":"组","結":"结","絕":"绝","給":"给","絨":"绒","絲":"丝","經":"经","綠":"绿","維":"维","綿":"绵","線":"线","緣":"缘","編":"编","練":"练","縫":"缝","總":"总","織":"织","繩":"绳","繪":"绘","繭":"茧","續":"续","纏":"缠","羅":"罗","義":"义","習":"习","聖":"圣","聯":"联","聲":"声","脅":"胁","脫":"脱","腳":"脚","膽":"胆","臨":"临","臺":"台","與":"与","興":"兴","舊":"旧","茲":"兹","荊":"荆","莊":"庄","華":"华","萊":"莱","萬":"万","葉":"叶","蒼":"苍","蓋":"盖","蓮":"莲","蔥":"葱","薔":"蔷","薩":"萨","藍":"蓝","藝":"艺","藥":"药","蘇":"苏","蘋":"苹","蘭":"兰","虛":"虚","號":"号","蝕":"蚀","蝦":"虾","蝸":"蜗","螢":"萤","蟲":"虫","蟻":"蚁","蠍":"蝎","蠑":"蝾","蠻":"蛮","術":"术","衝":"冲","補":"补","裝":"装","製":"制","複":"复","襪":"袜","見":"见","覓":"觅","親":"亲","覺":"觉","覽":"览","觸":"触","計":"计","訊":"讯","訓":"训","託":"托","記":"记","訪":"访","設":"设","詐":"诈","詛":"诅","詭":"诡","話":"话","誕":"诞","誘":"诱","語":"语","說":"说","説":"说","誰":"谁","課":"课","誼":"谊","調":"调","請":"请","諾":"诺","謎":"谜","謝":"谢","證":"证","譯":"译","護":"护","讀":"读","變":"变","讓":"让","讚":"赞","豐":"丰","豔":"艳","豬":"猪","貓":"猫","貝":"贝","負":"负","財":"财","貪":"贪","貴":"贵","買":"买","費":"费","貼":"贴","賀":"贺","資":"资","賊":"贼","賓":"宾","賞":"赏","賣":"卖","賽":"赛","贊":"赞","贏":"赢","趕":"赶","跡":"迹","蹤":"踪","躍":"跃","車":"车","軍":"军","軟":"软","輕":"轻","輝":"辉","輪":"轮","輯":"辑","轉":"转","轍":"辙","轟":"轰","辮":"辫","農":"农","迴":"回","這":"这","連":"连","週":"周","進":"进","遊":"游","運":"运","過":"过","達":"达","遠":"远","選":"选","邁":"迈","還":"还","邊":"边","鄧":"邓","鄰":"邻","醜":"丑","釀":"酿","釘":"钉","針":"针","鈴":"铃","鉗":"钳","銀":"银","銃":"铳","銅":"铜","銳":"锐","鋁":"铝","鋸":"锯","鋼":"钢","錄":"录","錘":"锤","錦":"锦","鍊":"炼","鍛":"锻","鍬":"锹","鎖":"锁","鎧":"铠","鏡":"镜","鐘":"钟","鐮":"镰","鐵":"铁","鐸":"铎","鐺":"铛","鑑":"鉴","鑰":"钥","鑽":"钻","長":"长","閃":"闪","開":"开","間":"间","關":"关","陣":"阵","陸":"陆","陽":"阳","隊":"队","階":"阶","隕":"陨","隨":"随","險":"险","隱":"隐","隻":"只","雙":"双","雛":"雏","雞":"鸡","離":"离","雲":"云","電":"电","霧":"雾","靂":"雳","靈":"灵","靜":"静","韋":"韦","韓":"韩","響":"响","頑":"顽","頓":"顿","領":"领","頭":"头","頸":"颈","顆":"颗","題":"题","顎":"颚","願":"愿","顫":"颤","風":"风","飄":"飘","飛":"飞","飯":"饭","飽":"饱","養":"养","餌":"饵","館":"馆","餵":"喂","馬":"马","駒":"驹","駕":"驾","駝":"驼","騎":"骑","騰":"腾","騷":"骚","驅":"驱","驚":"惊","驢":"驴","體":"体","髮":"发","鬥":"斗","魚":"鱼","魯":"鲁","魷":"鱿","鯉":"鲤","鯊":"鲨","鯨":"鲸","鯰":"鲶","鰍":"鳅","鰓":"鳃","鰭":"鳍","鰻":"鳗","鱈":"鳕","鱗":"鳞","鱷":"鳄","鱸":"鲈","鳥":"鸟","鳳":"凤","鳴":"鸣","鴉":"鸦","鴕":"鸵","鴨":"鸭","鴿":"鸽","鵝":"鹅","鶯":"莺","鶴":"鹤","鷗":"鸥","鷲":"鹫","鷹":"鹰","鸚":"鹦","鹽":"盐","麗":"丽","麥":"麦","黃":"黄","點":"点","鼴":"鼹","齊":"齐","齒":"齿","龍":"龙","龐":"庞","龜":"龟"};
  // 只在有中文時才逐字轉,英數字的搜尋(charizard、pm25)完全不受影響
  window.zhNorm=function(s){
    s=String(s==null?'':s);
    if(!/[\u4e00-\u9fff]/.test(s)) return s;
    var out='',c;
    for(var i=0;i<s.length;i++){ c=s[i]; out+=(T2S[c]||c); }
    return out;
  };
  // 搜尋一律用這個:小寫 + 繁簡正規化。查詢與被查的字串「兩邊都要過」才對得起來
  window.zhLower=function(s){ return window.zhNorm(String(s==null?'':s).toLowerCase()); };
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
  };
})();
