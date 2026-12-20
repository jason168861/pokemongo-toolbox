/* ===== 交換日程（交易清單的日曆）=====
   記錄「哪一天要跟誰換什麼」：日期、時間、訓練家暱稱、一組一組的交換（我給 ⇄ 我收）、地點、備註、狀態，完成就打勾。

   ・這支檔案第一次打開日曆（或有日程資料要顯示「下一筆交換」提示）時才由 index.html 載入，
     交易清單本身已經很大，沒用到日曆的人不必多下載這段。
   ・直接沿用 index.html 主腳本的全域函式與資料（同一個頁面的一般 <script>）：
     LANG、tr、tagLabel、LIST、SETS、activeSetId、POKE、THUMBS、BGCOMBOS、BG、ITEMS、MIX_BADGES、ballSrc、gnSvg、nameOf、
     thumbOf、dispUrl、cdn、attrUrl、escHtml、keyOf、cardKey、SQ、hitMon、hitBg、trimBBox、toast、closeOnBackdrop、
     undoableListEdit、drawLists、render、renderBase、saveBlob、bgFile、specSuffix、IAB。

   多語言（7 種，跟交易清單一樣）
   ・介面文字在下面的 L10N；日期、星期、時間、「明天／後天」交給瀏覽器的 Intl 依語言排版（法、德、西語的週曆從星期一開始）。
   ・遊戲用語照官方譯名（pogo_assets 的 Texts）：特殊交換、球種、亮晶晶首飾（ITEMS）、極巨化等標記（tagLabel）。
   ・切換語言時 index.html 會呼叫 TLCal.relang()，下次打開日曆就用新語言重建。

   一筆 = 跟一位好友約一次；裡面可以有好幾「組」交換（一組 = 遊戲裡的一次交換，通常一隻換一隻）。
   每組各自標「特殊交換」：組裡有異色、傳說／幻之 → 自動標；圖鑑沒有這種只有自己知道的，手動切換（切過就照手動的）。
   同一天所有好友加起來的特殊交換超過 1 次，編輯畫面和當天的卡片上會提醒。

   每隻寶可夢可以填：備註（CP、IV…）、公母、球種、背卡（自由搭配，以防交易清單的背卡資料還沒更新）、
   極巨化／超極巨化／淨化標記、配件（亮晶晶首飾、現金…，交易清單的道具卡）。

   版面
   ・手機：整個畫面的月曆，格子裡直接寫好友暱稱（顏色 = 狀態，星號 = 有特殊交換）。點有交換的日子 → 下方滑出當天的卡片；
     點空白的日子 → 直接新增。右下角「＋」新增。上方可切換「月曆／清單」，旁邊是「全部加到行事曆」。
   ・電腦：左邊月曆、右邊是選到那天的卡片與接下來的交換。
   ・編輯、選寶可夢、寶可夢設定、背卡、更多動作都是一層一層疊上去的面板，手機的返回鍵只關最上面一層。

   資料
   ・本機：localStorage「tlCal」= {v:1, e:{<id>: 一筆}}；沒登入也能用。
   ・雲端：登入後同步到 Firebase users/<uid>/tradeCal/<id>（index.html 的 Firebase 模組提供 window.__tlCalCloud）。
     一筆一個節點、各自帶更新時間 u：兩邊合併時每筆取 u 比較新的那份，換裝置、兩台同時改都不會整包蓋掉。
     刪除留一個墓碑 {id, del:1, u}，其他裝置同步時才知道要刪；墓碑 90 天後清掉。
   ・一筆的格式：{id, d:'YYYY-MM-DD', t:'HH:MM'|'', who, place, note, st, c, u, pairs:[{give:[卡], get:[卡], sp?:true|false}]}
     sp 沒有 = 自動判斷。舊格式（一筆只有 give / get / sp）讀進來會自動變成一組。
   ・日期一律存當地日期字串、時間 HH:MM（不轉 UTC），跨時區也不會跑到前一天。
   ・寶可夢只存顯示需要的欄位（圖、背卡、徽章、異色、性別、球種、編號、備註、配件），名字每次依目前語言用 nameOf 重算。
   ・暱稱、備註、地點不送進 GA4；GA4 只記「有沒有用、用了幾筆」這類數字。 */
(function(){
'use strict';
if(window.TLCal) return;

const LS='tlCal', LS_VIEW='tlCalView', MAXMON=30, MAXPAIR=20, PK_MAX=150, BG_MAX=240, TOMB_MS=90*864e5;
const STK=['plan','done','cancel','noshow'];
// 可以「套在寶可夢上」的配件 = 交易清單的道具卡（亮晶晶首飾、現金…）；k 是存檔用的代號，dex 對到 ITEMS
const ACC=[{k:'lucky',dex:0},{k:'cash',dex:-1},{k:'money_bag',dex:-2},{k:'money_wings',dex:-3},{k:'dollar',dex:-4}];
const ACCK=new Set(ACC.map(a=>a.k));
const accItem=k=>{ const a=ACC.find(x=>x.k===k); return a&&(typeof ITEMS!=='undefined')&&ITEMS.find(i=>i.dex===a.dex); };
const accName=k=>{ const a=ACC.find(x=>x.k===k); return a?nameOf(a.dex):''; };

/* ---------- 文字（7 種語言） ---------- */
// 球種：遊戲官方譯名（pogo_assets Texts 的 item_*_ball_name；狩獵球是 GO 狩獵球）
const BALL_N={
  zh:{poke:'精靈球',great:'超級球',ultra:'高級球',premier:'紀念球',safari:'GO狩獵球',master:'大師球',beast:'究極球'},
  en:{poke:'Poké Ball',great:'Great Ball',ultra:'Ultra Ball',premier:'Premier Ball',safari:'GO Safari Ball',master:'Master Ball',beast:'Beast Ball'},
  ja:{poke:'モンスターボール',great:'スーパーボール',ultra:'ハイパーボール',premier:'プレミアボール',safari:'GOサファリボール',master:'マスターボール',beast:'ウルトラボール'},
  ko:{poke:'몬스터볼',great:'슈퍼볼',ultra:'하이퍼볼',premier:'프리미어볼',safari:'GO사파리볼',master:'마스터볼',beast:'울트라볼'},
  fr:{poke:'Poké Ball',great:'Super Ball',ultra:'Hyper Ball',premier:'Honor Ball',safari:'Safari GO Ball',master:'Master Ball',beast:'Ultra Ball'},
  de:{poke:'Pokéball',great:'Superball',ultra:'Hyperball',premier:'Premierball',safari:'GO-Safariball',master:'Meisterball',beast:'Ultraball'},
  es:{poke:'Poké Ball',great:'Super Ball',ultra:'Ultra Ball',premier:'Honor Ball',safari:'Safari GO Ball',master:'Master Ball',beast:'Ente Ball'}};
const BALLK=Object.keys(BALL_N.zh);
const L10N={
zh:{title:'交換日程',v_month:'月曆',v_list:'清單',add:'新增交換',today:'今天',prev:'上個月',next:'下個月',close:'關閉',exp_btn:'全部加到行事曆',sep:'・',
  sync_local:'只存在這台裝置',sync_sync:'同步中…',sync_ok:'已同步',sync_err:'同步失敗，先存在這台裝置',
  st_plan:'約好了',st_done:'完成',st_cancel:'取消',st_noshow:'對方沒出現',
  save_full:'儲存失敗：瀏覽器的儲存空間不足',deleted:'已刪除這筆交換',done_ok:'完成 ✓',done_rm:'完成 ✓ 清單裡還有這次換掉的 {n} 隻',rm_btn:'從清單移除',rm_done:'已從清單移除 {n} 隻',back_plan:'已改回「{s}」',need_date:'請先選日期',need_any:'至少填暱稱、寶可夢或備註其中一項',added:'已新增',saved:'已儲存',acc_max:'一隻最多套 3 個配件',mon_max:'一邊最多 {n} 隻',pair_max:'最多 {n} 組',
  no_who:'沒填暱稱',trade_word:'交換',all_day:'整天',late_tag:'已過期・還沒打勾',n_pairs:'{n} 組交換',give:'我給',get:'我收',sp:'特殊交換',sp_auto:'自動',
  day_empty_t:'這天還沒有交換',day_empty_s:'點「新增交換」，或再點一次這個日期。',day_sp_warn:'這天排了 {n} 次特殊交換，一天通常只能做 1 次（活動期間偶爾會放寬）。',late_h:'已過期、還沒打勾（{n}）',upcoming:'接下來',list_late:'已過期・還沒打勾',n_items:'{n} 筆',list_empty_t:'還沒有排定的交換',list_empty_s:'按「＋」新增第一筆。',
  sum_month:'本月交換',sum_done:'已完成',sum_out:'換出（隻）',sum_in:'換到（隻）',sum_sp:'特殊交換',
  hint_with:'跟 {who} 交換',friend:'好友',hint_late_n:'{n} 筆交換已過期',hint_late_s:'，還沒打勾',hint_view:'點一下查看',hint_late_sub:'點一下去打勾或改狀態',hint_pairs:'共 {n} 組',hint_aria:'下一筆交換：{when} 跟 {who}',
  ed_new:'新增交換',ed_edit:'編輯交換',ed_copy:'複製一筆',cancel:'取消',save:'儲存',g_who:'交換對象',who_ph:'訓練家暱稱',g_when:'時間地點',date:'日期',time:'時間',place_ph:'地點（可不填）',pick_date:'選日期',pick_time:'選時間',no_time:'不指定',add_time:'＋ 加上時間',
  g_trade:'交換內容',g_trade_s:'一組 = 遊戲裡的一次交換',add_pair:'再加一組交換',pair_n:'第 {n} 組',pair_one:'這次交換',sp_tip_auto:'自動判斷：有異色或傳說就算特殊交換，點一下可以自己改',sp_tip:'點一下切換',pair_del:'刪除第 {n} 組',pair_del2:'再按一次刪除這組',
  ed_tip1:'點寶可夢可以填 CP、IV 等備註，設定公母、球種，自己搭配背卡，或套上{lucky}。',ed_tip2:'「{sp}」會自動標出有異色、傳說的那組；對方圖鑑沒有的，請自己點一下。',ed_sp_warn:'這天一共排了 {n} 次特殊交換{others}。特殊交換一天通常只能做 1 次，活動期間偶爾會放寬。',ed_sp_others:'（其中 {n} 次是跟其他好友）',
  g_st:'狀態',g_note:'備註',note_ph:'例如：約在哪個道館、對方的聯絡方式…',del_entry:'刪除這筆交換',
  a_edit:'編輯',a_copy:'複製成新的一筆',a_copy_s:'同一位好友、同樣的寶可夢，再約一次',a_gcal:'加到 Google 日曆',a_gcal_s:'有時間的提前 30 分鐘提醒，沒時間的當天早上 9 點',a_ics:'加到 iPhone／其他行事曆',a_ics_s:'下載 .ics 行事曆檔',a_del:'刪除',iab:'在 LINE、IG、FB 等 App 裡打開的網頁，多半沒辦法加入行事曆。請改用 Safari 或 Chrome 開啟本頁。',more:'更多動作',chk:'標記完成',card_aria:'{who} 的交換，點一下編輯',
  pk_give:'選「我給」的寶可夢',pk_get:'選「我收」的寶可夢',tab_list:'我的清單',tab_mon:'全部寶可夢',tab_bg:'背卡寶可夢',pk_ph:'名稱或編號，例：{ex}、25',pk_hint:'點一下選取・按住橫向滑動可以一次選很多隻',side_empty:'這一邊還沒有寶可夢',pk_list_tip:'清單裡沒有的，請切到「{tab}」。',pk_none_t:'找不到符合的寶可夢',pk_none_s:'換個名稱或編號試試看。',pk_more:'還有 {n} 筆沒列出，輸入更完整的名稱或編號可以縮小範圍。',pk_sel:'已選 {n}',pk_tray_empty:'點上面的寶可夢就會選進來，再點一次取消',done:'完成',done_n:'完成（{n}）',list_name:'清單',rm:'移除',
  mon_note_ph:'例如：CP 2510、IV 96%、有傳說招式',gender:'性別',unset:'不指定',male:'公',female:'母',ball:'球種',bg:'背卡',bg_s:'交易清單沒有的背卡也能自己搭',bg_none:'沒有背卡',bg_none_s:'可以自己搭一張',bg_change_s:'點右邊可以換一張',bg_custom:'自訂背卡',bg_off:'拿掉',bg_change:'換背卡',bg_pick:'選背卡',mark:'標記',none:'無',acc:'配件',mon_rm:'移除這隻',mon_rm2:'再按一次確定移除',mon_set:'設定：{x}',
  bg_title:'選背卡',bg_ph:'背卡名稱、活動、地點或年份',bg_no:'不要背卡',bg_none_t:'找不到符合的背卡',bg_none_s2:'換個名稱、活動或年份試試看。',bg_more:'還有 {n} 張沒列出，輸入名稱或年份可以縮小範圍。',
  ev_title:'寶可夢交換',ev_title_w:'寶可夢交換：{who}',ev_pair:'第 {n} 組：',ev_note:'備註：',ev_foot:'（PogoKit 交換日程 pogokit.com/t）',ev_bg:'背卡',
  exp_t:'全部加到行事曆',exp_s:'一次把好幾筆交換加進手機或 Google 日曆',exp_up:'接下來全部（{n} 筆）',exp_up_s:'今天以後、狀態是「{s}」的',exp_month:'{month}全部（{n} 筆）',exp_month_s:'包含已完成的，取消的不算',exp_tip:'iPhone：下載後會直接問要不要全部加入。電腦：點一下下載好的檔案，會用 Outlook 或 Mac 的行事曆打開；用 Google 日曆的話，按上面的「打開 Google 日曆匯入頁」。',exp_gcal:'打開 Google 日曆匯入頁',exp_gcal_s:'用 Google 日曆的話：選剛下載的檔案 → 匯入',exp_done:'已下載 {f}',exp_none:'沒有可以匯出的交換',cell_n:'{n} 筆交換'},
en:{title:'Trade Calendar',v_month:'Month',v_list:'List',add:'New trade',today:'Today',prev:'Previous month',next:'Next month',close:'Close',exp_btn:'Add all to calendar',sep:' · ',
  sync_local:'Saved on this device only',sync_sync:'Syncing…',sync_ok:'Synced',sync_err:'Sync failed — saved on this device',
  st_plan:'Planned',st_done:'Done',st_cancel:'Cancelled',st_noshow:'No-show',
  save_full:'Couldn’t save: browser storage is full',deleted:'Trade deleted',done_ok:'Done ✓',done_rm:'Done ✓ {n} traded Pokémon are still on your list',rm_btn:'Remove from list',rm_done:'Removed {n} from your list',back_plan:'Changed back to “{s}”',need_date:'Pick a date first',need_any:'Add a nickname, a Pokémon or a note',added:'Added',saved:'Saved',acc_max:'Up to 3 accessories per Pokémon',mon_max:'Up to {n} per side',pair_max:'Up to {n} trades',
  no_who:'No nickname',trade_word:'Trade',all_day:'All day',late_tag:'Overdue · not checked off',n_pairs:'{n} trades',give:'I give',get:'I get',sp:'Special Trade',sp_auto:'Auto',
  day_empty_t:'No trades on this day',day_empty_s:'Tap “New trade”, or tap this date again.',day_sp_warn:'{n} Special Trades are planned on this day. You can usually make only 1 per day (events sometimes allow more).',late_h:'Overdue, not checked off ({n})',upcoming:'Coming up',list_late:'Overdue · not checked off',n_items:'{n}',list_empty_t:'No trades planned yet',list_empty_s:'Tap “+” to add your first one.',
  sum_month:'This month',sum_done:'Done',sum_out:'Traded away',sum_in:'Received',sum_sp:'Special Trades',
  hint_with:'trade with {who}',friend:'a friend',hint_late_n:'{n} overdue trades',hint_late_s:' not checked off yet',hint_view:'Tap to view',hint_late_sub:'Tap to check them off or update',hint_pairs:'{n} trades',hint_aria:'Next trade: {when} with {who}',
  ed_new:'New trade',ed_edit:'Edit trade',ed_copy:'Copy trade',cancel:'Cancel',save:'Save',g_who:'Trading with',who_ph:'Trainer nickname',g_when:'When & where',date:'Date',time:'Time',place_ph:'Place (optional)',pick_date:'Pick a date',pick_time:'Pick a time',no_time:'Any time',add_time:'+ Add time',
  g_trade:'Trades',g_trade_s:'one row = one trade in the game',add_pair:'Add another trade',pair_n:'Trade {n}',pair_one:'This trade',sp_tip_auto:'Detected automatically (shiny or legendary). Tap to change.',sp_tip:'Tap to toggle',pair_del:'Delete trade {n}',pair_del2:'Tap again to delete',
  ed_tip1:'Tap a Pokémon to add CP/IV notes, gender, ball, your own background, or a {lucky}.',ed_tip2:'“{sp}” is set automatically for trades with a shiny or legendary Pokémon. If it’s a new Pokédex entry for your friend, tap it yourself.',ed_sp_warn:'{n} Special Trades are planned on this day{others}. You can usually make only 1 per day; events sometimes allow more.',ed_sp_others:' ({n} with other friends)',
  g_st:'Status',g_note:'Notes',note_ph:'e.g. which gym to meet at, how to reach them…',del_entry:'Delete this trade',
  a_edit:'Edit',a_copy:'Duplicate',a_copy_s:'Same friend, same Pokémon — plan it again',a_gcal:'Add to Google Calendar',a_gcal_s:'Reminder 30 min before, or at 9 AM if no time is set',a_ics:'Add to iPhone / other calendars',a_ics_s:'Download an .ics calendar file',a_del:'Delete',iab:'Pages opened inside apps like LINE, Instagram or Facebook usually can’t add to your calendar. Open this page in Safari or Chrome instead.',more:'More actions',chk:'Mark as done',card_aria:'Trade with {who}, tap to edit',
  pk_give:'Pick Pokémon you give',pk_get:'Pick Pokémon you get',tab_list:'My lists',tab_mon:'All Pokémon',tab_bg:'With backgrounds',pk_ph:'Name or number, e.g. {ex}, 25',pk_hint:'Tap to select · press and swipe sideways to select many',side_empty:'Nothing on this side yet',pk_list_tip:'Not on your list? Switch to “{tab}”.',pk_none_t:'No matching Pokémon',pk_none_s:'Try another name or number.',pk_more:'{n} more not shown — type a fuller name or number to narrow it down.',pk_sel:'{n} selected',pk_tray_empty:'Tap a Pokémon above to add it; tap again to remove',done:'Done',done_n:'Done ({n})',list_name:'List',rm:'Remove',
  mon_note_ph:'e.g. CP 2510, IV 96%, legacy move',gender:'Gender',unset:'Not set',male:'Male',female:'Female',ball:'Ball',bg:'Background',bg_s:'pick one even if the trade list doesn’t have it yet',bg_none:'No background',bg_none_s:'You can add one',bg_change_s:'Change it on the right',bg_custom:'Custom background',bg_off:'Remove',bg_change:'Change',bg_pick:'Choose',mark:'Badge',none:'None',acc:'Accessories',mon_rm:'Remove',mon_rm2:'Tap again to remove',mon_set:'Edit {x}',
  bg_title:'Choose background',bg_ph:'Name, event, place or year',bg_no:'No background',bg_none_t:'No matching backgrounds',bg_none_s2:'Try another name, event or year.',bg_more:'{n} more not shown — type a name or year to narrow it down.',
  ev_title:'Pokémon trade',ev_title_w:'Pokémon trade: {who}',ev_pair:'Trade {n}: ',ev_note:'Notes: ',ev_foot:'(PogoKit Trade Calendar · pogokit.com/t)',ev_bg:'background',
  exp_t:'Add all to calendar',exp_s:'Put several trades on your phone or Google Calendar at once',exp_up:'All upcoming ({n})',exp_up_s:'From today, status “{s}”',exp_month:'All of {month} ({n})',exp_month_s:'Includes done; cancelled ones are left out',exp_tip:'iPhone: you’ll be asked right away to add them all. Computer: open the downloaded file to add it to Outlook or Mac Calendar; for Google Calendar, use “Open Google Calendar import” above.',exp_gcal:'Open Google Calendar import',exp_gcal_s:'For Google Calendar: choose the file you just downloaded → Import',exp_done:'Downloaded {f}',exp_none:'Nothing to export',cell_n:'{n} trades'},
ja:{title:'交換カレンダー',v_month:'月',v_list:'リスト',add:'交換を追加',today:'今日',prev:'前の月',next:'次の月',close:'閉じる',exp_btn:'まとめてカレンダーに追加',sep:'・',
  sync_local:'この端末にのみ保存',sync_sync:'同期中…',sync_ok:'同期済み',sync_err:'同期に失敗（この端末には保存済み）',
  st_plan:'約束済み',st_done:'完了',st_cancel:'キャンセル',st_noshow:'相手が来なかった',
  save_full:'保存できません：ブラウザの保存容量が足りません',deleted:'交換を削除しました',done_ok:'完了 ✓',done_rm:'完了 ✓ 交換したポケモンがまだリストに {n} 匹あります',rm_btn:'リストから削除',rm_done:'リストから {n} 匹削除しました',back_plan:'「{s}」に戻しました',need_date:'先に日付を選んでください',need_any:'ニックネーム、ポケモン、メモのどれかを入力してください',added:'追加しました',saved:'保存しました',acc_max:'アクセサリーは1匹につき3つまで',mon_max:'片側 {n} 匹まで',pair_max:'{n} 組まで',
  no_who:'ニックネーム未入力',trade_word:'交換',all_day:'終日',late_tag:'期限切れ・未チェック',n_pairs:'{n} 組の交換',give:'あげる',get:'もらう',sp:'特別な交換',sp_auto:'自動',
  day_empty_t:'この日の交換はありません',day_empty_s:'「交換を追加」を押すか、この日付をもう一度タップしてください。',day_sp_warn:'この日は特別な交換が {n} 回予定されています。通常は1日1回までです（イベント中は増えることがあります）。',late_h:'期限切れ・未チェック（{n}）',upcoming:'この先の予定',list_late:'期限切れ・未チェック',n_items:'{n} 件',list_empty_t:'予定された交換はまだありません',list_empty_s:'「＋」で最初の交換を追加しましょう。',
  sum_month:'今月の交換',sum_done:'完了',sum_out:'あげた数',sum_in:'もらった数',sum_sp:'特別な交換',
  hint_with:'{who} さんと交換',friend:'フレンド',hint_late_n:'期限切れの交換 {n} 件',hint_late_s:'、まだチェックされていません',hint_view:'タップして確認',hint_late_sub:'タップしてチェック・状態を変更',hint_pairs:'全 {n} 組',hint_aria:'次の交換：{when}・{who}',
  ed_new:'交換を追加',ed_edit:'交換を編集',ed_copy:'交換をコピー',cancel:'キャンセル',save:'保存',g_who:'交換相手',who_ph:'トレーナーのニックネーム',g_when:'日時と場所',date:'日付',time:'時間',place_ph:'場所（任意）',pick_date:'日付を選ぶ',pick_time:'時間を選ぶ',no_time:'指定なし',add_time:'＋ 時間を追加',
  g_trade:'交換内容',g_trade_s:'1組 = ゲーム内の1回の交換',add_pair:'交換をもう1組追加',pair_n:'{n} 組目',pair_one:'この交換',sp_tip_auto:'自動判定（色違い・伝説）。タップで変更できます',sp_tip:'タップで切り替え',pair_del:'{n} 組目を削除',pair_del2:'もう一度押すと削除',
  ed_tip1:'ポケモンをタップすると CP・個体値のメモ、性別、ボール、背景、{lucky}を設定できます。',ed_tip2:'色違い・伝説のポケモンがいる組は自動で「{sp}」になります。相手の図鑑に未登録の場合は自分でタップしてください。',ed_sp_warn:'この日は特別な交換が合計 {n} 回予定されています{others}。通常は1日1回までです（イベント中は増えることがあります）。',ed_sp_others:'（うち {n} 回は他のフレンド）',
  g_st:'状態',g_note:'メモ',note_ph:'例：待ち合わせのジム、相手の連絡先…',del_entry:'この交換を削除',
  a_edit:'編集',a_copy:'コピーして新規作成',a_copy_s:'同じフレンド・同じポケモンでもう一度',a_gcal:'Google カレンダーに追加',a_gcal_s:'時間ありは30分前、時間なしは当日の朝9時に通知',a_ics:'iPhone／他のカレンダーに追加',a_ics_s:'.ics ファイルをダウンロード',a_del:'削除',iab:'LINE・Instagram・Facebook などのアプリ内で開いたページでは、カレンダーに追加できないことがあります。Safari か Chrome で開いてください。',more:'その他の操作',chk:'完了にする',card_aria:'{who} さんとの交換、タップで編集',
  pk_give:'あげるポケモンを選ぶ',pk_get:'もらうポケモンを選ぶ',tab_list:'マイリスト',tab_mon:'すべてのポケモン',tab_bg:'背景つき',pk_ph:'名前か図鑑番号（例：{ex}、25）',pk_hint:'タップで選択・押したまま横にスライドでまとめて選択',side_empty:'まだポケモンがいません',pk_list_tip:'リストにない場合は「{tab}」に切り替えてください。',pk_none_t:'該当するポケモンがいません',pk_none_s:'別の名前か番号で試してください。',pk_more:'ほかに {n} 件あります。名前や番号を詳しく入力すると絞り込めます。',pk_sel:'{n} 匹選択中',pk_tray_empty:'上のポケモンをタップで追加、もう一度タップで解除',done:'完了',done_n:'完了（{n}）',list_name:'リスト',rm:'削除',
  mon_note_ph:'例：CP 2510、個体値 96%、レガシー技',gender:'性別',unset:'指定なし',male:'オス',female:'メス',ball:'ボール',bg:'背景',bg_s:'交換リストにない背景も自分で選べます',bg_none:'背景なし',bg_none_s:'自分で選べます',bg_change_s:'右のボタンで変更',bg_custom:'カスタム背景',bg_off:'外す',bg_change:'変更',bg_pick:'選ぶ',mark:'マーク',none:'なし',acc:'アクセサリー',mon_rm:'削除',mon_rm2:'もう一度押すと削除',mon_set:'{x} を設定',
  bg_title:'背景を選ぶ',bg_ph:'背景名、イベント、場所、年',bg_no:'背景なし',bg_none_t:'該当する背景がありません',bg_none_s2:'別の名前、イベント、年で試してください。',bg_more:'ほかに {n} 件あります。名前や年で絞り込めます。',
  ev_title:'ポケモン交換',ev_title_w:'ポケモン交換：{who}',ev_pair:'{n} 組目：',ev_note:'メモ：',ev_foot:'（PogoKit 交換カレンダー pogokit.com/t）',ev_bg:'背景',
  exp_t:'まとめてカレンダーに追加',exp_s:'複数の交換を一度にスマホや Google カレンダーへ',exp_up:'この先の予定すべて（{n} 件）',exp_up_s:'今日以降で「{s}」のもの',exp_month:'{month}のすべて（{n} 件）',exp_month_s:'完了も含む（キャンセルは除く）',exp_tip:'iPhone：ダウンロード後すぐに「すべて追加」を確認されます。パソコン：ダウンロードしたファイルを開くと Outlook や Mac のカレンダーに追加できます。Google カレンダーは上の「Google カレンダーのインポート画面を開く」から。',exp_gcal:'Google カレンダーのインポート画面を開く',exp_gcal_s:'Google カレンダーの場合：ダウンロードしたファイルを選んで「インポート」',exp_done:'{f} をダウンロードしました',exp_none:'書き出せる交換がありません',cell_n:'{n} 件の交換'},
ko:{title:'교환 일정',v_month:'월',v_list:'목록',add:'교환 추가',today:'오늘',prev:'이전 달',next:'다음 달',close:'닫기',exp_btn:'모두 캘린더에 추가',sep:' · ',
  sync_local:'이 기기에만 저장됨',sync_sync:'동기화 중…',sync_ok:'동기화됨',sync_err:'동기화 실패(이 기기에는 저장됨)',
  st_plan:'약속함',st_done:'완료',st_cancel:'취소',st_noshow:'상대가 안 옴',
  save_full:'저장 실패: 브라우저 저장 공간이 부족합니다',deleted:'교환을 삭제했습니다',done_ok:'완료 ✓',done_rm:'완료 ✓ 교환한 포켓몬 {n}마리가 아직 목록에 있어요',rm_btn:'목록에서 삭제',rm_done:'목록에서 {n}마리를 삭제했습니다',back_plan:'“{s}”(으)로 되돌렸습니다',need_date:'먼저 날짜를 선택하세요',need_any:'닉네임, 포켓몬, 메모 중 하나는 입력하세요',added:'추가했습니다',saved:'저장했습니다',acc_max:'한 마리에 액세서리는 3개까지',mon_max:'한쪽에 {n}마리까지',pair_max:'{n}건까지',
  no_who:'닉네임 없음',trade_word:'교환',all_day:'종일',late_tag:'지남 · 체크 안 함',n_pairs:'교환 {n}건',give:'내가 줌',get:'내가 받음',sp:'특별한 교환',sp_auto:'자동',
  day_empty_t:'이 날은 교환이 없습니다',day_empty_s:'“교환 추가”를 누르거나 이 날짜를 한 번 더 누르세요.',day_sp_warn:'이 날 특별한 교환이 {n}번 예정되어 있습니다. 보통 하루 1번만 할 수 있어요(이벤트 중에는 늘어나기도 합니다).',late_h:'지났지만 체크 안 함({n})',upcoming:'다가오는 교환',list_late:'지남 · 체크 안 함',n_items:'{n}건',list_empty_t:'예정된 교환이 없습니다',list_empty_s:'“＋”를 눌러 첫 교환을 추가하세요.',
  sum_month:'이번 달 교환',sum_done:'완료',sum_out:'준 포켓몬',sum_in:'받은 포켓몬',sum_sp:'특별한 교환',
  hint_with:'{who} 님과 교환',friend:'친구',hint_late_n:'지난 교환 {n}건',hint_late_s:', 아직 체크하지 않음',hint_view:'눌러서 보기',hint_late_sub:'눌러서 체크하거나 상태 변경',hint_pairs:'총 {n}건',hint_aria:'다음 교환: {when} {who}',
  ed_new:'교환 추가',ed_edit:'교환 편집',ed_copy:'교환 복사',cancel:'취소',save:'저장',g_who:'교환 상대',who_ph:'트레이너 닉네임',g_when:'날짜와 장소',date:'날짜',time:'시간',place_ph:'장소(선택)',pick_date:'날짜 선택',pick_time:'시간 선택',no_time:'시간 미정',add_time:'＋ 시간 추가',
  g_trade:'교환 내용',g_trade_s:'한 줄 = 게임에서 교환 1번',add_pair:'교환 한 건 더 추가',pair_n:'{n}번째 교환',pair_one:'이번 교환',sp_tip_auto:'자동 판별(색이 다른 포켓몬·전설). 눌러서 바꿀 수 있어요',sp_tip:'눌러서 전환',pair_del:'{n}번째 교환 삭제',pair_del2:'한 번 더 누르면 삭제',
  ed_tip1:'포켓몬을 누르면 CP·IV 메모, 성별, 볼, 배경을 직접 고르거나 {lucky}을(를) 달 수 있어요.',ed_tip2:'색이 다른 포켓몬이나 전설이 있는 교환은 자동으로 “{sp}”(으)로 표시돼요. 상대 도감에 없는 경우는 직접 눌러 주세요.',ed_sp_warn:'이 날 특별한 교환이 모두 {n}번 예정되어 있어요{others}. 보통 하루 1번만 가능하며, 이벤트 중에는 늘어나기도 합니다.',ed_sp_others:'(그중 {n}번은 다른 친구와)',
  g_st:'상태',g_note:'메모',note_ph:'예: 만날 체육관, 상대 연락처…',del_entry:'이 교환 삭제',
  a_edit:'편집',a_copy:'복사해서 새로 만들기',a_copy_s:'같은 친구, 같은 포켓몬으로 다시 약속',a_gcal:'Google 캘린더에 추가',a_gcal_s:'시간이 있으면 30분 전, 없으면 당일 오전 9시에 알림',a_ics:'iPhone/다른 캘린더에 추가',a_ics_s:'.ics 파일 다운로드',a_del:'삭제',iab:'LINE, Instagram, Facebook 등 앱 안에서 연 페이지에서는 캘린더에 추가되지 않을 수 있어요. Safari나 Chrome으로 열어 주세요.',more:'더 보기',chk:'완료로 표시',card_aria:'{who} 님과의 교환, 눌러서 편집',
  pk_give:'내가 줄 포켓몬 선택',pk_get:'내가 받을 포켓몬 선택',tab_list:'내 목록',tab_mon:'모든 포켓몬',tab_bg:'배경 포켓몬',pk_ph:'이름 또는 번호 (예: {ex}, 25)',pk_hint:'눌러서 선택 · 누른 채 옆으로 밀면 여러 마리 선택',side_empty:'아직 포켓몬이 없어요',pk_list_tip:'목록에 없으면 “{tab}”(으)로 바꿔 보세요.',pk_none_t:'맞는 포켓몬이 없습니다',pk_none_s:'다른 이름이나 번호로 찾아보세요.',pk_more:'{n}건이 더 있어요. 이름이나 번호를 더 입력하면 좁힐 수 있어요.',pk_sel:'{n}마리 선택',pk_tray_empty:'위의 포켓몬을 누르면 추가, 한 번 더 누르면 해제',done:'완료',done_n:'완료({n})',list_name:'목록',rm:'삭제',
  mon_note_ph:'예: CP 2510, IV 96%, 레거시 기술',gender:'성별',unset:'지정 안 함',male:'수컷',female:'암컷',ball:'볼',bg:'배경',bg_s:'교환 목록에 없는 배경도 직접 고를 수 있어요',bg_none:'배경 없음',bg_none_s:'직접 고를 수 있어요',bg_change_s:'오른쪽에서 바꿀 수 있어요',bg_custom:'직접 고른 배경',bg_off:'빼기',bg_change:'바꾸기',bg_pick:'고르기',mark:'표시',none:'없음',acc:'액세서리',mon_rm:'삭제',mon_rm2:'한 번 더 누르면 삭제',mon_set:'{x} 설정',
  bg_title:'배경 고르기',bg_ph:'배경 이름, 이벤트, 장소, 연도',bg_no:'배경 없음',bg_none_t:'맞는 배경이 없습니다',bg_none_s2:'다른 이름, 이벤트, 연도로 찾아보세요.',bg_more:'{n}장이 더 있어요. 이름이나 연도로 좁힐 수 있어요.',
  ev_title:'포켓몬 교환',ev_title_w:'포켓몬 교환: {who}',ev_pair:'{n}번째: ',ev_note:'메모: ',ev_foot:'(PogoKit 교환 일정 pogokit.com/t)',ev_bg:'배경',
  exp_t:'모두 캘린더에 추가',exp_s:'여러 교환을 한 번에 휴대폰이나 Google 캘린더에',exp_up:'다가오는 교환 전부({n}건)',exp_up_s:'오늘 이후, 상태가 “{s}”인 것',exp_month:'{month} 전부({n}건)',exp_month_s:'완료 포함, 취소는 제외',exp_tip:'iPhone: 다운로드하면 바로 모두 추가할지 물어봐요. 컴퓨터: 받은 파일을 열면 Outlook이나 Mac 캘린더에 추가돼요. Google 캘린더는 위의 “Google 캘린더 가져오기 열기”를 누르세요.',exp_gcal:'Google 캘린더 가져오기 열기',exp_gcal_s:'Google 캘린더라면: 방금 받은 파일 선택 → 가져오기',exp_done:'{f} 다운로드됨',exp_none:'내보낼 교환이 없습니다',cell_n:'교환 {n}건'},
fr:{title:'Agenda des échanges',v_month:'Mois',v_list:'Liste',add:'Nouvel échange',today:'Aujourd’hui',prev:'Mois précédent',next:'Mois suivant',close:'Fermer',exp_btn:'Tout ajouter à l’agenda',sep:' · ',
  sync_local:'Enregistré sur cet appareil uniquement',sync_sync:'Synchronisation…',sync_ok:'Synchronisé',sync_err:'Échec de la synchro (enregistré sur cet appareil)',
  st_plan:'Prévu',st_done:'Fait',st_cancel:'Annulé',st_noshow:'Absent',
  save_full:'Enregistrement impossible : stockage du navigateur plein',deleted:'Échange supprimé',done_ok:'Fait ✓',done_rm:'Fait ✓ {n} Pokémon échangés sont encore dans votre liste',rm_btn:'Retirer de la liste',rm_done:'{n} retirés de votre liste',back_plan:'Remis à « {s} »',need_date:'Choisissez d’abord une date',need_any:'Ajoutez un pseudo, un Pokémon ou une note',added:'Ajouté',saved:'Enregistré',acc_max:'3 accessoires max. par Pokémon',mon_max:'{n} max. de chaque côté',pair_max:'{n} échanges max.',
  no_who:'Sans pseudo',trade_word:'Échange',all_day:'Toute la journée',late_tag:'En retard · non coché',n_pairs:'{n} échanges',give:'Je donne',get:'Je reçois',sp:'Échange spécial',sp_auto:'Auto',
  day_empty_t:'Aucun échange ce jour-là',day_empty_s:'Touchez « Nouvel échange » ou touchez de nouveau cette date.',day_sp_warn:'{n} Échanges spéciaux sont prévus ce jour-là. En général, un seul est possible par jour (parfois plus pendant les évènements).',late_h:'En retard, non cochés ({n})',upcoming:'À venir',list_late:'En retard · non coché',n_items:'{n}',list_empty_t:'Aucun échange prévu',list_empty_s:'Touchez « + » pour ajouter le premier.',
  sum_month:'Ce mois-ci',sum_done:'Faits',sum_out:'Donnés',sum_in:'Reçus',sum_sp:'Échanges spéciaux',
  hint_with:'échange avec {who}',friend:'un ami',hint_late_n:'{n} échanges en retard',hint_late_s:', pas encore cochés',hint_view:'Touchez pour voir',hint_late_sub:'Touchez pour les cocher ou les modifier',hint_pairs:'{n} échanges',hint_aria:'Prochain échange : {when} avec {who}',
  ed_new:'Nouvel échange',ed_edit:'Modifier l’échange',ed_copy:'Copier l’échange',cancel:'Annuler',save:'Enregistrer',g_who:'Avec qui',who_ph:'Pseudo du Dresseur',g_when:'Quand et où',date:'Date',time:'Heure',place_ph:'Lieu (facultatif)',pick_date:'Choisir une date',pick_time:'Choisir une heure',no_time:'Pas d’heure',add_time:'+ Ajouter une heure',
  g_trade:'Échanges',g_trade_s:'une ligne = un échange dans le jeu',add_pair:'Ajouter un autre échange',pair_n:'Échange {n}',pair_one:'Cet échange',sp_tip_auto:'Détecté automatiquement (chromatique ou légendaire). Touchez pour changer.',sp_tip:'Touchez pour changer',pair_del:'Supprimer l’échange {n}',pair_del2:'Touchez encore pour supprimer',
  ed_tip1:'Touchez un Pokémon pour noter ses PC/IV, son sexe, sa Ball, choisir un fond ou lui mettre un {lucky}.',ed_tip2:'« {sp} » est activé automatiquement pour les échanges avec un Pokémon chromatique ou légendaire. S’il est nouveau dans le Pokédex de votre ami, touchez-le vous-même.',ed_sp_warn:'{n} Échanges spéciaux sont prévus ce jour-là{others}. En général, un seul est possible par jour ; certains évènements en permettent plus.',ed_sp_others:' (dont {n} avec d’autres amis)',
  g_st:'Statut',g_note:'Notes',note_ph:'Ex. : l’arène du rendez-vous, comment le contacter…',del_entry:'Supprimer cet échange',
  a_edit:'Modifier',a_copy:'Dupliquer',a_copy_s:'Même ami, mêmes Pokémon : on recommence',a_gcal:'Ajouter à Google Agenda',a_gcal_s:'Rappel 30 min avant, ou à 9 h si aucune heure',a_ics:'Ajouter à l’iPhone / un autre agenda',a_ics_s:'Télécharger un fichier .ics',a_del:'Supprimer',iab:'Les pages ouvertes dans des applis comme LINE, Instagram ou Facebook ne peuvent souvent pas ajouter d’évènements. Ouvrez cette page dans Safari ou Chrome.',more:'Plus d’actions',chk:'Marquer comme fait',card_aria:'Échange avec {who}, touchez pour modifier',
  pk_give:'Pokémon que je donne',pk_get:'Pokémon que je reçois',tab_list:'Mes listes',tab_mon:'Tous les Pokémon',tab_bg:'Avec fond',pk_ph:'Nom ou numéro, ex. {ex}, 25',pk_hint:'Touchez pour choisir · maintenez et glissez sur le côté pour en choisir plusieurs',side_empty:'Rien de ce côté pour l’instant',pk_list_tip:'Pas dans votre liste ? Passez à « {tab} ».',pk_none_t:'Aucun Pokémon trouvé',pk_none_s:'Essayez un autre nom ou numéro.',pk_more:'{n} autres non affichés : précisez le nom ou le numéro.',pk_sel:'{n} choisis',pk_tray_empty:'Touchez un Pokémon ci-dessus pour l’ajouter, touchez encore pour le retirer',done:'OK',done_n:'OK ({n})',list_name:'Liste',rm:'Retirer',
  mon_note_ph:'Ex. : PC 2510, IV 96 %, attaque héritée',gender:'Sexe',unset:'Non précisé',male:'Mâle',female:'Femelle',ball:'Ball',bg:'Fond',bg_s:'même s’il n’est pas encore dans la liste',bg_none:'Pas de fond',bg_none_s:'Vous pouvez en choisir un',bg_change_s:'Changez-le à droite',bg_custom:'Fond personnalisé',bg_off:'Retirer',bg_change:'Changer',bg_pick:'Choisir',mark:'Marque',none:'Aucune',acc:'Accessoires',mon_rm:'Retirer',mon_rm2:'Touchez encore pour retirer',mon_set:'Modifier {x}',
  bg_title:'Choisir un fond',bg_ph:'Nom, évènement, lieu ou année',bg_no:'Pas de fond',bg_none_t:'Aucun fond trouvé',bg_none_s2:'Essayez un autre nom, évènement ou année.',bg_more:'{n} autres non affichés : précisez le nom ou l’année.',
  ev_title:'Échange Pokémon',ev_title_w:'Échange Pokémon : {who}',ev_pair:'Échange {n} : ',ev_note:'Notes : ',ev_foot:'(Agenda des échanges PogoKit · pogokit.com/t)',ev_bg:'fond',
  exp_t:'Tout ajouter à l’agenda',exp_s:'Plusieurs échanges d’un coup dans votre téléphone ou Google Agenda',exp_up:'Tous ceux à venir ({n})',exp_up_s:'À partir d’aujourd’hui, statut « {s} »',exp_month:'Tout {month} ({n})',exp_month_s:'Faits inclus, annulés exclus',exp_tip:'iPhone : on vous propose tout de suite de tout ajouter. Ordinateur : ouvrez le fichier téléchargé pour l’ajouter à Outlook ou au Calendrier du Mac ; pour Google Agenda, utilisez « Ouvrir l’import de Google Agenda » ci-dessus.',exp_gcal:'Ouvrir l’import de Google Agenda',exp_gcal_s:'Avec Google Agenda : choisissez le fichier téléchargé → Importer',exp_done:'{f} téléchargé',exp_none:'Rien à exporter',cell_n:'{n} échanges'},
de:{title:'Tauschkalender',v_month:'Monat',v_list:'Liste',add:'Neuer Tausch',today:'Heute',prev:'Vorheriger Monat',next:'Nächster Monat',close:'Schließen',exp_btn:'Alle in den Kalender',sep:' · ',
  sync_local:'Nur auf diesem Gerät gespeichert',sync_sync:'Synchronisiere…',sync_ok:'Synchronisiert',sync_err:'Synchronisierung fehlgeschlagen (auf diesem Gerät gespeichert)',
  st_plan:'Geplant',st_done:'Erledigt',st_cancel:'Abgesagt',st_noshow:'Nicht erschienen',
  save_full:'Speichern nicht möglich: Browserspeicher voll',deleted:'Tausch gelöscht',done_ok:'Erledigt ✓',done_rm:'Erledigt ✓ {n} getauschte Pokémon stehen noch auf deiner Liste',rm_btn:'Von der Liste entfernen',rm_done:'{n} von der Liste entfernt',back_plan:'Zurück auf „{s}“',need_date:'Wähle zuerst ein Datum',need_any:'Gib einen Spitznamen, ein Pokémon oder eine Notiz ein',added:'Hinzugefügt',saved:'Gespeichert',acc_max:'Höchstens 3 Accessoires pro Pokémon',mon_max:'Höchstens {n} pro Seite',pair_max:'Höchstens {n} Tausche',
  no_who:'Kein Spitzname',trade_word:'Tausch',all_day:'Ganztägig',late_tag:'Überfällig · nicht abgehakt',n_pairs:'{n} Tausche',give:'Ich gebe',get:'Ich bekomme',sp:'Spezial-Tausch',sp_auto:'Auto',
  day_empty_t:'An diesem Tag keine Tausche',day_empty_s:'Tippe auf „Neuer Tausch“ oder tippe das Datum noch einmal an.',day_sp_warn:'An diesem Tag sind {n} Spezial-Tausche geplant. Normalerweise ist nur einer pro Tag möglich (bei Events manchmal mehr).',late_h:'Überfällig, nicht abgehakt ({n})',upcoming:'Demnächst',list_late:'Überfällig · nicht abgehakt',n_items:'{n}',list_empty_t:'Noch keine Tausche geplant',list_empty_s:'Tippe auf „+“, um den ersten hinzuzufügen.',
  sum_month:'Diesen Monat',sum_done:'Erledigt',sum_out:'Abgegeben',sum_in:'Erhalten',sum_sp:'Spezial-Tausche',
  hint_with:'Tausch mit {who}',friend:'Freund',hint_late_n:'{n} überfällige Tausche',hint_late_s:', noch nicht abgehakt',hint_view:'Zum Ansehen tippen',hint_late_sub:'Tippen zum Abhaken oder Ändern',hint_pairs:'{n} Tausche',hint_aria:'Nächster Tausch: {when} mit {who}',
  ed_new:'Neuer Tausch',ed_edit:'Tausch bearbeiten',ed_copy:'Tausch kopieren',cancel:'Abbrechen',save:'Speichern',g_who:'Tauschpartner',who_ph:'Spitzname des Trainers',g_when:'Wann & wo',date:'Datum',time:'Uhrzeit',place_ph:'Ort (optional)',pick_date:'Datum wählen',pick_time:'Uhrzeit wählen',no_time:'Keine Uhrzeit',add_time:'+ Uhrzeit hinzufügen',
  g_trade:'Tausche',g_trade_s:'eine Zeile = ein Tausch im Spiel',add_pair:'Weiteren Tausch hinzufügen',pair_n:'Tausch {n}',pair_one:'Dieser Tausch',sp_tip_auto:'Automatisch erkannt (schillernd oder legendär). Zum Ändern tippen.',sp_tip:'Zum Umschalten tippen',pair_del:'Tausch {n} löschen',pair_del2:'Zum Löschen erneut tippen',
  ed_tip1:'Tippe auf ein Pokémon für WP-/IV-Notizen, Geschlecht, Ball, einen eigenen Hintergrund oder ein {lucky}.',ed_tip2:'„{sp}“ wird bei Tauschen mit schillernden oder legendären Pokémon automatisch gesetzt. Ist es für deinen Freund ein neuer Pokédex-Eintrag, tippe es selbst an.',ed_sp_warn:'An diesem Tag sind insgesamt {n} Spezial-Tausche geplant{others}. Normalerweise ist nur einer pro Tag möglich; manche Events erlauben mehr.',ed_sp_others:' (davon {n} mit anderen Freunden)',
  g_st:'Status',g_note:'Notizen',note_ph:'z. B. an welcher Arena ihr euch trefft, wie man ihn erreicht…',del_entry:'Diesen Tausch löschen',
  a_edit:'Bearbeiten',a_copy:'Duplizieren',a_copy_s:'Gleicher Freund, gleiche Pokémon – noch einmal planen',a_gcal:'Zu Google Kalender hinzufügen',a_gcal_s:'Erinnerung 30 Min. vorher oder um 9 Uhr, wenn keine Uhrzeit',a_ics:'Zu iPhone/anderem Kalender hinzufügen',a_ics_s:'.ics-Kalenderdatei herunterladen',a_del:'Löschen',iab:'In Apps wie LINE, Instagram oder Facebook geöffnete Seiten können meist keine Termine hinzufügen. Öffne diese Seite in Safari oder Chrome.',more:'Weitere Aktionen',chk:'Als erledigt markieren',card_aria:'Tausch mit {who}, zum Bearbeiten tippen',
  pk_give:'Pokémon, die ich gebe',pk_get:'Pokémon, die ich bekomme',tab_list:'Meine Listen',tab_mon:'Alle Pokémon',tab_bg:'Mit Hintergrund',pk_ph:'Name oder Nummer, z. B. {ex}, 25',pk_hint:'Tippen zum Auswählen · gedrückt halten und zur Seite wischen für mehrere',side_empty:'Hier ist noch nichts',pk_list_tip:'Nicht auf deiner Liste? Wechsle zu „{tab}“.',pk_none_t:'Keine passenden Pokémon',pk_none_s:'Versuche einen anderen Namen oder eine Nummer.',pk_more:'{n} weitere nicht angezeigt – gib Namen oder Nummer genauer ein.',pk_sel:'{n} ausgewählt',pk_tray_empty:'Tippe oben auf ein Pokémon zum Hinzufügen, erneut zum Entfernen',done:'Fertig',done_n:'Fertig ({n})',list_name:'Liste',rm:'Entfernen',
  mon_note_ph:'z. B. WP 2510, IV 96 %, Legacy-Attacke',gender:'Geschlecht',unset:'Keine Angabe',male:'Männlich',female:'Weiblich',ball:'Ball',bg:'Hintergrund',bg_s:'auch wenn die Tauschliste ihn noch nicht hat',bg_none:'Kein Hintergrund',bg_none_s:'Du kannst einen wählen',bg_change_s:'Rechts ändern',bg_custom:'Eigener Hintergrund',bg_off:'Entfernen',bg_change:'Ändern',bg_pick:'Wählen',mark:'Markierung',none:'Keine',acc:'Accessoires',mon_rm:'Entfernen',mon_rm2:'Zum Entfernen erneut tippen',mon_set:'{x} bearbeiten',
  bg_title:'Hintergrund wählen',bg_ph:'Name, Event, Ort oder Jahr',bg_no:'Kein Hintergrund',bg_none_t:'Keine passenden Hintergründe',bg_none_s2:'Versuche einen anderen Namen, ein Event oder ein Jahr.',bg_more:'{n} weitere nicht angezeigt – grenze mit Name oder Jahr ein.',
  ev_title:'Pokémon-Tausch',ev_title_w:'Pokémon-Tausch: {who}',ev_pair:'Tausch {n}: ',ev_note:'Notizen: ',ev_foot:'(PogoKit-Tauschkalender · pogokit.com/t)',ev_bg:'Hintergrund',
  exp_t:'Alle in den Kalender',exp_s:'Mehrere Tausche auf einmal ins Handy oder in Google Kalender',exp_up:'Alle kommenden ({n})',exp_up_s:'Ab heute, Status „{s}“',exp_month:'Ganzer {month} ({n})',exp_month_s:'Inklusive erledigter, ohne abgesagte',exp_tip:'iPhone: Du wirst sofort gefragt, ob alle Termine hinzugefügt werden sollen. Computer: Öffne die heruntergeladene Datei, um sie zu Outlook oder zum Mac-Kalender hinzuzufügen; für Google Kalender nutze oben „Google Kalender-Import öffnen“.',exp_gcal:'Google Kalender-Import öffnen',exp_gcal_s:'Bei Google Kalender: gerade geladene Datei wählen → Importieren',exp_done:'{f} heruntergeladen',exp_none:'Nichts zu exportieren',cell_n:'{n} Tausche'},
es:{title:'Agenda de intercambios',v_month:'Mes',v_list:'Lista',add:'Nuevo intercambio',today:'Hoy',prev:'Mes anterior',next:'Mes siguiente',close:'Cerrar',exp_btn:'Añadir todo al calendario',sep:' · ',
  sync_local:'Guardado solo en este dispositivo',sync_sync:'Sincronizando…',sync_ok:'Sincronizado',sync_err:'Error de sincronización (guardado en este dispositivo)',
  st_plan:'Previsto',st_done:'Hecho',st_cancel:'Cancelado',st_noshow:'No vino',
  save_full:'No se pudo guardar: el almacenamiento del navegador está lleno',deleted:'Intercambio eliminado',done_ok:'Hecho ✓',done_rm:'Hecho ✓ {n} Pokémon intercambiados siguen en tu lista',rm_btn:'Quitar de la lista',rm_done:'{n} quitados de tu lista',back_plan:'Vuelto a «{s}»',need_date:'Elige primero una fecha',need_any:'Añade un apodo, un Pokémon o una nota',added:'Añadido',saved:'Guardado',acc_max:'Máximo 3 accesorios por Pokémon',mon_max:'Máximo {n} por lado',pair_max:'Máximo {n} intercambios',
  no_who:'Sin apodo',trade_word:'Intercambio',all_day:'Todo el día',late_tag:'Atrasado · sin marcar',n_pairs:'{n} intercambios',give:'Doy',get:'Recibo',sp:'Intercambio especial',sp_auto:'Auto',
  day_empty_t:'No hay intercambios este día',day_empty_s:'Toca «Nuevo intercambio» o vuelve a tocar esta fecha.',day_sp_warn:'Hay {n} intercambios especiales previstos este día. Normalmente solo se puede hacer 1 al día (en eventos a veces más).',late_h:'Atrasados, sin marcar ({n})',upcoming:'Próximos',list_late:'Atrasados · sin marcar',n_items:'{n}',list_empty_t:'Aún no hay intercambios previstos',list_empty_s:'Toca «+» para añadir el primero.',
  sum_month:'Este mes',sum_done:'Hechos',sum_out:'Dados',sum_in:'Recibidos',sum_sp:'Intercambios especiales',
  hint_with:'intercambio con {who}',friend:'un amigo',hint_late_n:'{n} intercambios atrasados',hint_late_s:', aún sin marcar',hint_view:'Toca para verlo',hint_late_sub:'Toca para marcarlos o cambiarlos',hint_pairs:'{n} intercambios',hint_aria:'Próximo intercambio: {when} con {who}',
  ed_new:'Nuevo intercambio',ed_edit:'Editar intercambio',ed_copy:'Copiar intercambio',cancel:'Cancelar',save:'Guardar',g_who:'Con quién',who_ph:'Apodo del Entrenador',g_when:'Cuándo y dónde',date:'Fecha',time:'Hora',place_ph:'Lugar (opcional)',pick_date:'Elegir fecha',pick_time:'Elegir hora',no_time:'Sin hora',add_time:'+ Añadir hora',
  g_trade:'Intercambios',g_trade_s:'una fila = un intercambio en el juego',add_pair:'Añadir otro intercambio',pair_n:'Intercambio {n}',pair_one:'Este intercambio',sp_tip_auto:'Detectado automáticamente (variocolor o legendario). Toca para cambiarlo.',sp_tip:'Toca para cambiar',pair_del:'Eliminar intercambio {n}',pair_del2:'Toca otra vez para eliminar',
  ed_tip1:'Toca un Pokémon para anotar PC/IV, sexo, Ball, elegir un fondo propio o ponerle un {lucky}.',ed_tip2:'«{sp}» se marca solo en los intercambios con un Pokémon variocolor o legendario. Si es nuevo en la Pokédex de tu amigo, márcalo tú.',ed_sp_warn:'Hay {n} intercambios especiales previstos este día{others}. Normalmente solo se puede hacer 1 al día; algunos eventos permiten más.',ed_sp_others:' ({n} con otros amigos)',
  g_st:'Estado',g_note:'Notas',note_ph:'p. ej., en qué gimnasio quedáis, cómo contactarle…',del_entry:'Eliminar este intercambio',
  a_edit:'Editar',a_copy:'Duplicar',a_copy_s:'Mismo amigo, mismos Pokémon: quedad otra vez',a_gcal:'Añadir a Google Calendar',a_gcal_s:'Aviso 30 min antes, o a las 9:00 si no hay hora',a_ics:'Añadir al iPhone / otro calendario',a_ics_s:'Descargar archivo de calendario .ics',a_del:'Eliminar',iab:'Las páginas abiertas dentro de apps como LINE, Instagram o Facebook no suelen poder añadir eventos. Abre esta página en Safari o Chrome.',more:'Más acciones',chk:'Marcar como hecho',card_aria:'Intercambio con {who}, toca para editar',
  pk_give:'Pokémon que doy',pk_get:'Pokémon que recibo',tab_list:'Mis listas',tab_mon:'Todos los Pokémon',tab_bg:'Con fondo',pk_ph:'Nombre o número, p. ej. {ex}, 25',pk_hint:'Toca para elegir · mantén pulsado y desliza a un lado para elegir varios',side_empty:'Aún no hay nada aquí',pk_list_tip:'¿No está en tu lista? Cambia a «{tab}».',pk_none_t:'No hay Pokémon que coincidan',pk_none_s:'Prueba con otro nombre o número.',pk_more:'Hay {n} más sin mostrar: escribe el nombre o número completo.',pk_sel:'{n} elegidos',pk_tray_empty:'Toca un Pokémon de arriba para añadirlo; tócalo otra vez para quitarlo',done:'Listo',done_n:'Listo ({n})',list_name:'Lista',rm:'Quitar',
  mon_note_ph:'p. ej., PC 2510, IV 96 %, movimiento legado',gender:'Sexo',unset:'Sin indicar',male:'Macho',female:'Hembra',ball:'Ball',bg:'Fondo',bg_s:'aunque la lista aún no lo tenga',bg_none:'Sin fondo',bg_none_s:'Puedes elegir uno',bg_change_s:'Cámbialo a la derecha',bg_custom:'Fondo personalizado',bg_off:'Quitar',bg_change:'Cambiar',bg_pick:'Elegir',mark:'Marca',none:'Ninguna',acc:'Accesorios',mon_rm:'Quitar',mon_rm2:'Toca otra vez para quitar',mon_set:'Editar {x}',
  bg_title:'Elegir fondo',bg_ph:'Nombre, evento, lugar o año',bg_no:'Sin fondo',bg_none_t:'No hay fondos que coincidan',bg_none_s2:'Prueba con otro nombre, evento o año.',bg_more:'Hay {n} más sin mostrar: busca por nombre o año.',
  ev_title:'Intercambio Pokémon',ev_title_w:'Intercambio Pokémon: {who}',ev_pair:'Intercambio {n}: ',ev_note:'Notas: ',ev_foot:'(Agenda de intercambios PogoKit · pogokit.com/t)',ev_bg:'fondo',
  exp_t:'Añadir todo al calendario',exp_s:'Varios intercambios a la vez en tu móvil o Google Calendar',exp_up:'Todos los próximos ({n})',exp_up_s:'Desde hoy, estado «{s}»',exp_month:'Todo {month} ({n})',exp_month_s:'Incluye los hechos; los cancelados no',exp_tip:'iPhone: te preguntará al momento si quieres añadirlos todos. Ordenador: abre el archivo descargado para añadirlo a Outlook o al Calendario del Mac; para Google Calendar, usa «Abrir la importación de Google Calendar» arriba.',exp_gcal:'Abrir la importación de Google Calendar',exp_gcal_s:'Con Google Calendar: elige el archivo descargado → Importar',exp_done:'{f} descargado',exp_none:'No hay nada que exportar',cell_n:'{n} intercambios'}};
const LOC={zh:'zh-TW',en:'en-US',ja:'ja-JP',ko:'ko-KR',fr:'fr-FR',de:'de-DE',es:'es-ES'};
const lang=()=>(typeof LANG!=='undefined'&&L10N[LANG])?LANG:'en';
const loc=()=>LOC[lang()]||'en-US';
function t(k,v){
  let s=L10N[lang()][k]; if(s==null) s=L10N.en[k]; if(s==null) s=L10N.zh[k]; if(s==null) return k;
  return v?s.replace(/\{(\w+)\}/g,(m,x)=>v[x]!=null?v[x]:m):s;
}
const trx=(k,fb)=>{ try{ const s=tr(k); return s&&s!==k?s:fb; }catch(e){ return fb; } };   // 交易清單本身的字串
const stName=k=>t('st_'+k);
const ballName=k=>(BALL_N[lang()]||BALL_N.en)[k]||BALL_N.en[k]||k;
const shinyWord=()=>trx('f_shiny',t('sp'));
const tagName=tg=>{ try{ return tagLabel(tg); }catch(e){ return tg; } };
const WS=()=>(lang()==='fr'||lang()==='de'||lang()==='es')?1:0;   // 一週從星期幾開始

const q1=s=>document.querySelector(s);
const GCAL_IMPORT='https://calendar.google.com/calendar/r/settings/export';   // Google 日曆「匯入與匯出」設定頁
const mobileOS=()=>{ try{ return typeof isTouchMobileOS==='function'&&isTouchMobileOS(); }catch(e){ return false; } };
const trk=(n,p)=>{ try{ if(window.track) window.track(n,p||{}); }catch(e){} };
const isWide=()=>matchMedia('(min-width:960px)').matches;
const fine=()=>matchMedia('(hover:hover) and (pointer:fine)').matches;
const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- 圖示（線條 SVG，跟交易清單表頭同一種風格；不用 emoji，各平台長得才一樣） ---------- */
const IC={
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  chevL:'<path d="M15 18l-6-6 6-6"/>', chevR:'<path d="M9 6l6 6-6 6"/>', chevD:'<path d="M6 9l6 6 6-6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pin:'<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  calDown:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M12 12.5v5M9.6 15.3 12 17.7l2.4-2.4"/>',
  list:'<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1.1"/><circle cx="4.8" cy="12" r="1.1"/><circle cx="4.8" cy="17.5" r="1.1"/>',
  swap:'<path d="M5 8h13.5M15 4.5 18.5 8 15 11.5M19 16H5.5M9 12.5 5.5 16 9 19.5"/>',
  star:'<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.8l-5.1 2.6 1-5.6-4.1-4 5.7-.8z"/>',
  cloud:'<path d="M7 18.5h10.2a4 4 0 0 0 .5-7.96A5.5 5.5 0 0 0 7.2 9.4 4.6 4.6 0 0 0 7 18.5z"/>',
  cloudOff:'<path d="M7 18.5h10.2a4 4 0 0 0 .5-7.96A5.5 5.5 0 0 0 7.2 9.4 4.6 4.6 0 0 0 7 18.5z"/><path d="M4 4l16 16"/>',
  device:'<rect x="6.5" y="3" width="11" height="18" rx="2.5"/><path d="M10.5 17.5h3"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  trash:'<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  copy:'<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/><path d="M15.5 8.5V6A2 2 0 0 0 13.5 4H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  more:'<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  down:'<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  user:'<circle cx="12" cy="8.5" r="3.8"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  alert:'<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.3v.2"/>',
  ban:'<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  ghost:'<path d="M6 20V10a6 6 0 0 1 12 0v10l-2.4-1.6L13.2 20 12 18.6 10.8 20l-2.4-1.6z"/><path d="M10 10.5h.01M14 10.5h.01"/>',
  image:'<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-9 8.5"/>',
  swipe:'<path d="M4 12h16M7.5 8.5 4 12l3.5 3.5M16.5 8.5 20 12l-3.5 3.5"/>'
};
const ic=(n,cls)=>`<svg class="ci${cls?' '+cls:''}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]||''}</svg>`;
const STAR_FILL='<svg class="cs" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.8l-5.1 2.6 1-5.6-4.1-4 5.7-.8z"/></svg>';
// 異色標記：實心金色四角星（遊戲裡的異色圖示也是星光）
const SHINY_SVG='<svg class="shi" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l2.6 7.9 7.9 2.6-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z"/></svg>';
const ST_IC={plan:'clock',done:'check',cancel:'ban',noshow:'ghost'};
const gnIcon=(g,cls)=>{ try{ return gnSvg(g,cls); }catch(e){ return ''; } };

/* ---------- 日期（排版交給 Intl，跟著語言走） ---------- */
const pad2=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
const today=()=>ymd(new Date());
const parse=s=>{ const p=String(s).split('-').map(Number); return new Date(p[0],p[1]-1,p[2]); };
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&ymd(parse(s))===s;
const addDays=(s,n)=>{ const d=parse(s); d.setDate(d.getDate()+n); return ymd(d); };
const _df={};
const df=o=>{ const k=loc()+JSON.stringify(o); return _df[k]||(_df[k]=new Intl.DateTimeFormat(loc(),o)); };
const cap=s=>s?s.charAt(0).toLocaleUpperCase(loc())+s.slice(1):s;
const md=s=>df({month:'numeric',day:'numeric',weekday:'short'}).format(parse(s));
function relWord(s){
  const n=Math.round((parse(s)-parse(today()))/864e5);
  if(n<-1||n>2) return '';
  try{ return cap(new Intl.RelativeTimeFormat(loc(),{numeric:'auto'}).format(n,'day')); }catch(e){ return ''; }
}
const relLabel=s=>relWord(s)||md(s);
const dayLong=s=>cap(df({month:'long',day:'numeric',weekday:'long'}).format(parse(s)));
const monthName=(y,m)=>cap(df({month:'long'}).format(new Date(y,m,1)));
function fmtTime(tm){
  if(!tm) return '';
  const p=tm.split(':').map(Number);
  return df({hour:'numeric',minute:'2-digit'}).format(new Date(2000,0,1,p[0],p[1]));
}
const wdNames=()=>{ const cjk=/^(zh|ja|ko)$/.test(lang());
  return [...Array(7)].map((_,i)=>{ const dow=(WS()+i)%7; return {dow, n:df({weekday:cjk?'narrow':'short'}).format(new Date(2023,0,1+dow))}; }); };

/* ---------- 資料 ---------- */
let DB={};   // id → 一筆（含墓碑）
const S=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const arrOf=v=>Array.isArray(v)?v:(v&&typeof v==='object'?Object.values(v):[]);   // Firebase 可能把陣列讀回成物件
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const clone=o=>JSON.parse(JSON.stringify(o));
function normCard(c){
  if(!c||typeof c!=='object'||typeof c.url!=='string'||!c.url) return null;
  const o={url:c.url.slice(0,300), dex:Number(c.dex)||0};
  if(typeof c.note==='string'&&c.note.trim()) o.note=c.note.trim().slice(0,40);
  if(c.item){ o.item=true; return o; }
  if(typeof c.bg==='string'&&c.bg) o.bg=c.bg.slice(0,300);
  if(typeof c.badge==='string'&&c.badge) o.badge=c.badge.slice(0,200);
  if(c.shiny) o.shiny=true;
  if(c.gender==='male'||c.gender==='female') o.gender=c.gender;
  if(typeof c.tag==='string'&&c.tag) o.tag=c.tag.slice(0,20);
  if(typeof c.ball==='string'&&BALLK.includes(c.ball)) o.ball=c.ball;
  const acc=arrOf(c.acc).filter(k=>ACCK.has(k));
  if(acc.length) o.acc=[...new Set(acc)].slice(0,3);
  return o;
}
const cards=v=>arrOf(v).map(normCard).filter(Boolean).slice(0,MAXMON);
function normPair(p){
  if(!p||typeof p!=='object') return null;
  const o={give:cards(p.give), get:cards(p.get)};
  if(p.sp===true||p.sp===false) o.sp=p.sp;
  return o;
}
function norm(e,id){
  id=String(id||(e&&e.id)||'');
  if(!e||typeof e!=='object'||!/^[A-Za-z0-9_-]{4,40}$/.test(id)) return null;
  const u=Number(e.u)||0;
  if(e.del) return {id, del:1, u};
  if(!validDate(e.d)) return null;
  let pairs=arrOf(e.pairs).map(normPair).filter(Boolean).slice(0,MAXPAIR);
  if(!pairs.length&&(e.give||e.get)) pairs=[normPair({give:e.give, get:e.get, sp:e.sp?true:undefined})];   // 舊格式
  if(!pairs.length) pairs=[{give:[],get:[]}];
  return {id, d:e.d, t:(typeof e.t==='string'&&/^\d{2}:\d{2}$/.test(e.t))?e.t:'',
    who:S(e.who,30), place:S(e.place,40), note:S(e.note,300),
    pairs, st:STK.includes(e.st)?e.st:'plan', c:Number(e.c)||u, u};
}
function load(){
  DB={};
  try{ const j=JSON.parse(localStorage.getItem(LS)||'null');
    if(j&&j.e&&typeof j.e==='object') for(const id in j.e){ const e=norm(j.e[id],id); if(e) DB[id]=e; } }catch(e){}
}
function saveLocal(){
  try{ localStorage.setItem(LS, JSON.stringify({v:1, e:DB})); }
  catch(e){ toast(t('save_full')); }
}
const live=()=>Object.values(DB).filter(e=>!e.del);
const cmpE=(a,b)=>a.d.localeCompare(b.d)||(a.t||'').localeCompare(b.t||'')||((a.c||0)-(b.c||0));
function byDate(){ const m={}; for(const e of live()) (m[e.d]||(m[e.d]=[])).push(e);
  for(const k in m) m[k].sort(cmpE); return m; }
const isLate=e=>e.st==='plan'&&e.d<today();
const gives=e=>e.pairs.flatMap(p=>p.give), gets=e=>e.pairs.flatMap(p=>p.get);
const firstMon=e=>{ for(const p of e.pairs){ const c=p.get[0]||p.give[0]; if(c) return c; } return null; };
const monName=c=>(c.shiny&&!c.item?shinyWord()+' ':'')+nameOf(c.dex);
const whoOf=e=>e.who||(firstMon(e)?monName(firstMon(e)):t('trade_word'));
// 特殊交換：組裡有異色或傳說／幻之 → 自動算；使用者切過就照手動的
const isLegend=dex=>{ try{ return !!(POKE[dex]&&POKE[dex].legendary); }catch(e){ return false; } };
const autoSp=p=>[...p.give,...p.get].some(c=>!c.item&&(c.shiny||isLegend(c.dex)));
const spOf=p=>p.sp===true||(p.sp!==false&&autoSp(p));
const spCount=e=>e.pairs.filter(spOf).length;
const daySp=(d,skipId)=>live().filter(x=>x.d===d&&x.id!==skipId&&x.st!=='cancel'&&x.st!=='noshow').reduce((n,x)=>n+spCount(x),0);
// 寫入一筆（新增 / 修改 / 刪除都走這裡）：更新時間一定比舊的新，同步時才會贏
function put(e){
  const old=DB[e.id];
  e.u=Math.max(Date.now(), ((old&&old.u)||0)+1);
  DB[e.id]=e; saveLocal(); cloudPut(e); refresh();
}
function removeEntry(id){
  const old=DB[id]; if(!old||old.del) return;
  put({id, del:1});
  toast(t('deleted'), {label:trx('undo','↶'), run(){ put(clone(old)); }});
}

/* ---------- 雲端同步 ---------- */
const cloud=()=>window.__tlCalCloud||null;
const authUid=()=>window.__tlAuthUid||null;
let syncState='local', pending=new Map(), flushT=null, syncing=null;
function setSync(s){
  syncState=s;
  const m={local:['device','sync_local'], sync:['cloud','sync_sync'], ok:['cloud','sync_ok'], err:['cloudOff','sync_err']}[s]||['device','sync_local'];
  for(const el of document.querySelectorAll('.calSync')){ el.innerHTML=ic(m[0])+'<span>'+escHtml(t(m[1]))+'</span>'; el.classList.toggle('err',s==='err'); }
}
function cloudPut(e){
  if(!authUid()||!cloud()) return;
  pending.set(e.id,e); clearTimeout(flushT); flushT=setTimeout(flush,400);
}
async function flush(){
  const c=cloud(); if(!c||!authUid()||!pending.size) return;
  const items=[...pending.values()]; pending.clear(); setSync('sync');
  try{ for(const e of items) await c.put(e.id, clone(e)); setSync('ok'); }
  catch(err){ console.error('日程雲端儲存失敗', err);
    for(const e of items) if(!pending.has(e.id)) pending.set(e.id,e);   // 下次同步再補
    setSync('err'); }
}
// 讀雲端 → 每筆取比較新的 → 本機比較新的寫回雲端。打開日曆、登入時各做一次
function syncNow(){
  const c=cloud(); if(!c||!authUid()){ setSync('local'); return Promise.resolve(); }
  if(syncing) return syncing;
  syncing=(async()=>{
    setSync('sync');
    try{
      const remote=(await c.load())||{};
      const ups=[], dels=[], now=Date.now();
      for(const id of new Set([...Object.keys(remote), ...Object.keys(DB)])){
        const r=norm(remote[id],id), l=DB[id];
        if(r&&(!l||r.u>l.u)) DB[id]=r;
        else if(l&&(!r||l.u>r.u)) ups.push(l);
      }
      for(const id in DB){ const e=DB[id];   // 舊墓碑:兩邊都清掉
        if(e.del&&now-e.u>TOMB_MS){ delete DB[id]; if(remote[id]) dels.push(id); } }
      saveLocal();
      for(const e of ups) if(DB[e.id]) await c.put(e.id, clone(e));
      for(const id of dels) await c.put(id, null);
      setSync(pending.size?'sync':'ok');
      if(pending.size) flush();
    }catch(err){ console.error('日程雲端同步失敗', err); setSync('err'); }
    refresh();
  })();
  return syncing.finally(()=>{ syncing=null; });
}

/* ---------- 顯示用 ---------- */
let _bgNames=null, _bgLang='';
const bgList=()=>(typeof BG!=='undefined'&&BG)||[];
// 背卡名稱：繁中用中文卡名，其他語言用英文卡名（跟交易清單一樣）
const bgTitle=b=>(lang()==='zh'?(b.zh||b.name):(b.name||b.zh))||'';
function bgName(u){
  if(!u) return '';
  if(!_bgNames||_bgLang!==lang()){ _bgNames=new Map(); _bgLang=lang(); for(const b of bgList()) if(b&&b.image_url) _bgNames.set(bgFile(b.image_url), bgTitle(b)); }
  return _bgNames.get(bgFile(u))||'';
}
function monLabel(c){
  if(c.item) return nameOf(c.dex)+(c.note?' ('+c.note+')':'');
  let s=monName(c);
  if(c.tag) s+=' ('+tagName(c.tag)+')';
  try{ s+=specSuffix(c.url); }catch(e){}
  const ex=[]; if(c.gender) ex.push(c.gender==='male'?'♂':'♀'); if(c.ball) ex.push(ballName(c.ball)); if(c.note) ex.push(c.note);
  if(ex.length) s+=' ('+ex.join(', ')+')';
  if(c.acc&&c.acc.length) s+=' + '+c.acc.map(accName).join(', ');
  const b=bgName(c.bg); if(b) s+=' · '+t('ev_bg')+': '+b;
  return s;
}
// 好友頭像：暱稱第一個字 + 依暱稱算出的固定顏色（同一個人每次都同一色，掃一眼就認得）
function hueOf(s){ let h=7; for(const ch of String(s)) h=(h*31+ch.codePointAt(0))>>>0; return h%360; }
function avHTML(who,cls){
  const n=(who||'').trim();
  if(!n) return `<span class="calAv none ${cls||''}">${ic('user')}</span>`;
  return `<span class="calAv ${cls||''}" style="--h:${hueOf(n)}">${escHtml(Array.from(n)[0].toUpperCase())}</span>`;
}
/* 寶可夢小方塊：外框 overflow:hidden，img 由 fitIn 去透明邊後放大到填滿、底邊靠下。
   big:大方塊（卡片、編輯畫面）用原圖，縮圖檔放大會糊；月曆小條、選寶可夢的格子用縮圖就夠。
   四個角：左上異色、右上標記／球種、左下公母、右下配件。亮晶晶首飾 → 整格金色亮晶晶底 + 星光。 */
function tileHTML(c,cls,big){
  if(c.item) return `<span class="calTile item ${cls||''}" title="${escHtml(monLabel(c))}"><img class="it" src="${attrUrl(cdn(c.url))}" alt="" loading="lazy" decoding="async"></span>`;
  const acc=c.acc||[], lucky=acc.includes('lucky'), badge=acc.find(k=>k!=='lucky')||(lucky?'lucky':'');
  const bi=badge&&accItem(badge);
  return `<span class="calTile ${cls||''}${lucky?' lucky':''}${c.bg?' hasbg':''}" title="${escHtml(monLabel(c))}">`
    +(c.bg?`<img class="b" src="${attrUrl(thumbOf(c.bg))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:'')
    +(lucky?'<i class="lk"></i>':'')
    +`<img class="m" data-trim="${c.bg?'b':'n'}" src="${attrUrl(big?cdn(dispUrl(c.url)):thumbOf(dispUrl(c.url)))}" alt="" loading="lazy" decoding="async" crossorigin="anonymous">`
    +(c.shiny?SHINY_SVG:'')
    +(c.badge?`<img class="bd" src="${attrUrl(cdn(c.badge))}" alt="">`:'')
    +(c.ball?`<img class="ball${c.badge?' low':''}" src="${attrUrl(ballSrc(c.ball))}" alt="">`:'')
    +(c.gender?gnIcon(c.gender,'gn'+(c.gender==='male'?' male':'')):'')
    +(bi?`<img class="acc" src="${attrUrl(cdn(bi.url))}" alt="">`:'')+'</span>';
}
// 有備註的寶可夢：方塊下面多一行小字（CP、IV…）
const monHTML=(c,cls,big)=>c.note?`<span class="calMon">${tileHTML(c,cls,big)}<small>${escHtml(c.note)}</small></span>`:tileHTML(c,cls,big);
function fitIn(img,hasBg){
  const run=()=>{
    if(!img.naturalWidth) return;
    let bb=null; try{ bb=trimBBox(img,img.src,64); }catch(e){} if(!bb) return;
    img.style.width='100%'; img.style.height='100%';
    const pad=hasBg?0.8:0.86, gap=(1-pad)/2, s=pad/Math.max(bb.w,bb.h);
    const tx=-((bb.x+bb.w/2)-0.5)*s*100, ty=((0.5-gap)-((bb.y+bb.h)-0.5)*s)*100;   // 水平置中、底邊靠下(跟清單卡片同一套算法)
    img.style.transform=`translate(${tx}%,${ty}%) scale(${s})`;
  };
  if(img.complete&&img.naturalWidth) run(); else img.addEventListener('load',run,{once:true});
}
function trimIn(root){
  for(const im of root.querySelectorAll('img[data-trim]')){ const b=im.dataset.trim==='b'; im.removeAttribute('data-trim'); fitIn(im,b); }
}
function tilesHTML(list,max,cls){
  if(!list.length) return '<span class="calNone">—</span>';
  let h=list.slice(0,max).map(c=>monHTML(c,cls,true)).join('');
  if(list.length>max) h+=`<span class="calMoreT">+${list.length-max}</span>`;
  return h;
}
// 「再按一次確定」：危險動作（移除寶可夢、刪一組）第一下只把按鈕變紅，3 秒內再按才真的做
function armConfirm(btn,label,fn){
  if(btn.classList.contains('armed')){ clearTimeout(btn._armT); btn.classList.remove('armed'); fn(); return; }
  const old=btn.innerHTML; btn.classList.add('armed'); btn.innerHTML=label;
  btn._armT=setTimeout(()=>{ btn.classList.remove('armed'); btn.innerHTML=old; },3000);
}

/* ---------- 卡片（某一天 / 清單） ---------- */
function pairsHTML(e){
  const P=e.pairs.filter(p=>p.give.length||p.get.length);
  if(!P.length) return '';
  return `<div class="ccPairs"><div class="ccPH"><span class="g">${escHtml(t('give'))}</span><span></span><span class="r">${escHtml(t('get'))}</span></div>`
    +P.map(p=>{ const sp=spOf(p);
      return `<div class="ccPair${sp?' sp':''}"><div class="ccSide give">${tilesHTML(p.give,4,'t40')}</div>`
        +`<span class="ccSwap" ${sp?`title="${escHtml(t('sp'))}"`:''}>${sp?STAR_FILL:ic('swap')}</span>`
        +`<div class="ccSide get">${tilesHTML(p.get,4,'t40')}</div></div>`; }).join('')
    +'</div>';
}
function cardHTML(e,showDate){
  const late=isLate(e), n=spCount(e);
  const meta=[];
  if(showDate) meta.push(`<span class="d">${escHtml(relLabel(e.d))}</span>`);
  meta.push(`<span>${ic('clock')}${escHtml(e.t?fmtTime(e.t):t('all_day'))}</span>`);
  if(e.place) meta.push(`<span class="pl">${ic('pin')}${escHtml(e.place)}</span>`);
  const tags=[];
  if(n) tags.push(`<span class="ccTag sp">${STAR_FILL}${escHtml(t('sp'))}${n>1?' ×'+n:''}</span>`);
  if(e.pairs.length>1) tags.push(`<span class="ccTag">${escHtml(t('n_pairs',{n:e.pairs.length}))}</span>`);
  if(e.st!=='plan') tags.push(`<span class="ccTag s-${e.st}">${ic(ST_IC[e.st])}${escHtml(stName(e.st))}</span>`);
  else if(late) tags.push(`<span class="ccTag late">${ic('alert')}${escHtml(t('late_tag'))}</span>`);
  const done=e.st==='done';
  return `<article class="calCard st-${e.st}${late?' late':''}" data-id="${escHtml(e.id)}" data-act="card" tabindex="0" aria-label="${escHtml(t('card_aria',{who:whoOf(e)}))}">`
    +`<div class="ccHead">`
      +`<button type="button" class="ccChk" data-act="chk" aria-pressed="${done}" title="${escHtml(done?stName('plan'):t('chk'))}" aria-label="${escHtml(done?stName('plan'):t('chk'))}">${ic('check')}</button>`
      +avHTML(e.who)
      +`<div class="ccWho"><b>${escHtml(e.who||t('no_who'))}</b><span class="ccMeta">${meta.join('')}</span></div>`
      +`<button type="button" class="ccMore" data-act="more" title="${escHtml(t('more'))}" aria-label="${escHtml(t('more'))}">${ic('more')}</button>`
    +`</div>`
    +pairsHTML(e)
    +(e.note?`<p class="ccNote">${escHtml(e.note)}</p>`:'')
    +(tags.length?`<div class="ccTags">${tags.join('')}</div>`:'')
    +`</article>`;
}
function dayPaneHTML(s){
  const es=byDate()[s]||[], rw=relWord(s), sp=daySp(s);
  return `<div class="calDayHd"><div><h3>${escHtml(dayLong(s))}</h3>${rw?`<span class="calRel">${escHtml(rw)}</span>`:''}</div>`
      +`<button type="button" class="calAddB" data-act="add" data-d="${s}">${ic('plus')}${escHtml(t('add'))}</button></div>`
    +(sp>1?`<div class="calWarnB">${ic('alert')}<span>${escHtml(t('day_sp_warn',{n:sp}))}</span></div>`:'')
    +(es.length?es.map(e=>cardHTML(e,false)).join('')
      :`<div class="calEmpty">${ic('cal','big')}<b>${escHtml(t('day_empty_t'))}</b><span>${escHtml(t('day_empty_s'))}</span></div>`);
}

/* ---------- 樣式 ---------- */
function injectCSS(){
  if(q1('#calCss')) return;
  const glow=cdn('assets/sticker/lucky_glow.webp');
  const st=document.createElement('style'); st.id='calCss';
  st.textContent=`
.calUI,#calHint{--cbase:var(--card);--cr:rgba(128,128,170,.12);--cr2:rgba(128,128,170,.2);--cl:rgba(128,128,170,.26);--cl2:rgba(128,128,170,.16);
  --cp:var(--acc2);--cd:var(--want);--cb:var(--acc);--cy:var(--have);
  --tp:rgba(123,92,255,.17);--td:rgba(47,158,87,.17);--tb:rgba(224,39,108,.15);--ty:rgba(201,162,39,.17)}
@supports (color:color-mix(in srgb,red 50%,blue)){
  .calUI,#calHint{--cr:color-mix(in srgb,var(--fg) 6%,transparent);--cr2:color-mix(in srgb,var(--fg) 10%,transparent);
    --cl:color-mix(in srgb,var(--fg) 15%,transparent);--cl2:color-mix(in srgb,var(--fg) 9%,transparent);
    --tp:color-mix(in srgb,var(--acc2) 17%,transparent);--td:color-mix(in srgb,var(--want) 17%,transparent);
    --tb:color-mix(in srgb,var(--acc) 15%,transparent);--ty:color-mix(in srgb,var(--have) 19%,transparent)}
}
body[data-theme=warm] .calUI,body[data-theme=warm] #calHint{--cbase:#fff}
.calUI{color:var(--fg);-webkit-tap-highlight-color:transparent;font-family:inherit;color-scheme:dark}
body[data-theme=warm] .calUI,body[data-theme=light] .calUI{color-scheme:light}
.calUI :where(button){font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
.calUI .ci{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.calUI .cs,#calHint .cs{width:14px;height:14px;flex:none;fill:currentColor}
body.calOpen{overflow:hidden}

/* --- 疊層 --- */
.calMask{position:fixed;inset:0;display:none;background:rgba(4,6,14,.58);opacity:0;transition:opacity .22s ease}
.calMask.on{display:flex}.calMask.in{opacity:1}
#calMask{z-index:360;align-items:stretch;justify-content:center}
#calDayMask{z-index:365}#calEdMask{z-index:370}#calActMask,#calExpMask{z-index:375}#calPkMask{z-index:380}#calMonMask{z-index:385}#calBgMask{z-index:390}
.calApp{position:relative;width:100%;height:100%;background:var(--cbase);display:flex;flex-direction:column;overflow:hidden;
  transform:translateY(16px);transition:transform .26s cubic-bezier(.2,.8,.2,1)}
.calMask.in .calApp{transform:none}
@media(min-width:960px){
  #calMask{align-items:center;padding:24px}
  .calApp{width:min(1180px,100%);height:min(880px,100%);border-radius:24px;box-shadow:0 30px 90px rgba(0,0,0,.5);transform:scale(.985) translateY(8px)}
}
.calSheetMask{align-items:flex-end;justify-content:center}
.calSheet{position:relative;width:100%;max-height:90vh;background:var(--cbase);border-radius:24px 24px 0 0;display:flex;flex-direction:column;overflow:hidden;
  box-shadow:0 -10px 40px rgba(0,0,0,.35);transform:translateY(100%);transition:transform .28s cubic-bezier(.2,.8,.2,1);padding-bottom:env(safe-area-inset-bottom)}
.calMask.in .calSheet{transform:none}
.calGrab{flex:none;width:38px;height:5px;border-radius:3px;background:var(--cl);margin:9px auto 3px}
.calFull{align-items:stretch;justify-content:center}
.calFullP{width:100%;height:100%;background:var(--cbase);display:flex;flex-direction:column;overflow:hidden;transform:translateY(100%);transition:transform .3s cubic-bezier(.2,.8,.2,1)}
.calMask.in .calFullP{transform:none}
@media(min-width:700px){
  .calSheetMask,.calFull{align-items:center;padding:24px}
  .calSheet{max-width:460px;border-radius:22px;opacity:0;transform:translateY(14px) scale(.98);transition:transform .24s cubic-bezier(.2,.8,.2,1),opacity .2s;box-shadow:0 24px 70px rgba(0,0,0,.5)}
  .calMask.in .calSheet{opacity:1}
  .calGrab{display:none}
  .calFullP{width:min(640px,100%);height:min(880px,100%);border-radius:22px;opacity:0;transform:translateY(14px) scale(.98);transition:transform .24s cubic-bezier(.2,.8,.2,1),opacity .2s;box-shadow:0 24px 70px rgba(0,0,0,.5)}
  #calPkMask .calFullP,#calBgMask .calFullP{width:min(860px,100%)}
  .calMask.in .calFullP{opacity:1}
}
@media(prefers-reduced-motion:reduce){ .calMask,.calApp,.calSheet,.calFullP{transition:none} }

/* --- 頂列 --- */
.calTop{flex:none;display:flex;align-items:center;gap:8px;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));border-bottom:1px solid var(--cl2)}
.calIB{flex:none;width:40px;height:40px;border-radius:12px;border:0;background:transparent;display:grid;place-items:center;cursor:pointer;color:var(--fg)}
.calIB:hover{background:var(--cr)}
.calTT{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.calTT h2{margin:0;font-size:17px;font-weight:800;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.calSync{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:var(--mut);white-space:nowrap;overflow:hidden}
.calSync span{overflow:hidden;text-overflow:ellipsis}
.calSync .ci{width:14px;height:14px}
.calSync.err{color:var(--cb)}
.calSeg{flex:none;display:inline-flex;padding:3px;border-radius:12px;background:var(--cr)}
.calSeg button{border:0;background:transparent;color:var(--mut);font-size:13px;font-weight:700;padding:7px 11px;border-radius:9px;display:inline-flex;align-items:center;gap:5px;cursor:pointer}
.calSeg button .ci{width:16px;height:16px}
.calSeg button.on{background:var(--cbase);color:var(--fg);box-shadow:0 1px 4px rgba(0,0,0,.22)}
.calAddB{flex:none;display:inline-flex;align-items:center;gap:6px;border:0;border-radius:999px;padding:9px 16px 9px 12px;cursor:pointer;
  background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;font-size:14px;font-weight:800;box-shadow:0 6px 18px rgba(0,0,0,.22);white-space:nowrap}
.calAddB .ci{width:18px;height:18px;stroke-width:2.4}
.calAddB.calTopAdd{display:none}
@media(min-width:960px){ .calApp.v-list .calAddB.calTopAdd{display:inline-flex} }   /* 月曆檢視右欄已經有新增鈕 */
@media(max-width:519px){ .calSeg button{padding:7px 10px} .calSeg .sl{display:none} }

/* --- 主區 --- */
.calMain{flex:1;min-height:0;display:flex}
.calCalPane{flex:1;min-width:0;overflow:auto;-webkit-overflow-scrolling:touch;padding-bottom:96px}
.calSide{display:none}
.calListPane{display:none;flex:1;min-width:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:6px 14px 110px}
.calApp.v-list .calCalPane,.calApp.v-list .calSide{display:none}
.calApp.v-list .calListPane{display:block}
@media(min-width:960px){
  .calCalPane{padding-bottom:18px}
  .calSide{display:block;width:420px;flex:none;border-left:1px solid var(--cl2);overflow:auto;padding:4px 18px 24px}
  .calListPane{padding:10px max(24px,calc(50% - 360px)) 40px}
}

/* --- 月份列 --- */
.calMBar{display:flex;align-items:center;gap:2px;padding:12px 12px 8px}
.calYM{display:flex;align-items:baseline;gap:8px;margin:0 6px 0 4px;font-size:25px;font-weight:800;letter-spacing:-.01em;white-space:nowrap}
.calYM small{font-size:14px;font-weight:700;color:var(--mut)}
.calNavB{width:36px;height:36px;border-radius:11px;border:0;background:transparent;display:grid;place-items:center;cursor:pointer;color:var(--fg)}
.calNavB:hover{background:var(--cr)}
.calTodayB{margin-left:auto;border:1px solid var(--cl);background:transparent;border-radius:999px;padding:6px 14px;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap}
.calTodayB:hover{background:var(--cr)}
@media(max-width:400px){ .calYM{font-size:21px} }

/* --- 月曆格子 --- */
.calWk{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));margin:0 10px;font-size:11.5px;font-weight:800;color:var(--mut);text-align:center;letter-spacing:.04em}
.calWk span{padding:2px 0 7px;overflow:hidden;white-space:nowrap}
.calWk span.sun{color:var(--cb)}
.calGrid{--rowh:92px;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-rows:minmax(var(--rowh),auto);gap:1px;margin:0 10px;
  background:var(--cl2);border:1px solid var(--cl2);border-radius:16px;overflow:hidden;touch-action:pan-y}
.calC{position:relative;min-width:0;padding:5px 3px 4px;background:var(--cbase);border:0;display:flex;flex-direction:column;align-items:stretch;gap:3px;cursor:pointer;text-align:left}
@media(hover:hover){ .calC:hover{background:var(--cr)} }
.calC.out .calN,.calC.out .calEvs{opacity:.38}
.calC.sel{background:var(--tp)}
.calC.sel::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 0 2px var(--cp);pointer-events:none}
.calN{align-self:center;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-size:12.5px;font-weight:800;font-variant-numeric:tabular-nums}
.calC.sun .calN{color:var(--cb)}
.calC.today .calN{background:var(--cp);color:#fff}
.calEvs{display:flex;flex-direction:column;gap:2px;min-width:0}
.calEv{display:flex;align-items:center;gap:3px;min-width:0;height:18px;padding:0 3px 0 4px;border-radius:5px;
  background:var(--tp);box-shadow:inset 3px 0 0 var(--cp);font-size:10.5px;font-weight:700;line-height:18px;white-space:nowrap;overflow:hidden}
.calEv .nm{min-width:0;overflow:hidden;text-overflow:ellipsis}
.calEv .calTile{display:none}
.calEv .cs{width:10px;height:10px;color:var(--cy)}
.calEv.st-done{background:var(--td);box-shadow:inset 3px 0 0 var(--cd)}
.calEv.st-noshow{background:var(--tb);box-shadow:inset 3px 0 0 var(--cb)}
.calEv.st-cancel{background:var(--cr);box-shadow:inset 3px 0 0 var(--cl);color:var(--mut);text-decoration:line-through}
.calEv.late{box-shadow:inset 3px 0 0 var(--cb)}
.calEvMore{font-size:10.5px;font-weight:800;color:var(--mut);padding-left:4px;line-height:14px}
@media(min-width:960px){
  .calGrid{--rowh:112px;margin:0 16px}
  .calWk{margin:0 16px}
  .calMBar{padding:16px 16px 10px}
  .calC{padding:6px 6px 5px;gap:4px}
  .calN{align-self:flex-start}
  .calEv{height:24px;font-size:12px;gap:5px;padding:0 6px 0 7px;line-height:24px;border-radius:6px}
  .calEv .calTile{display:inline-block}
}

/* --- 本月統計 --- */
.calSum{display:flex;flex-wrap:wrap;gap:8px;padding:14px 12px 0}
.calStat{display:flex;flex-direction:column;gap:1px;min-width:70px;padding:9px 12px;border-radius:14px;background:var(--cr)}
.calStat b{font-size:18px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.15}
.calStat span{font-size:11.5px;color:var(--mut);font-weight:600}
@media(min-width:960px){ .calSum{padding:14px 16px 0} }

/* --- 小方塊（寶可夢） --- */
.calTile{position:relative;display:inline-block;flex:none;overflow:hidden;border-radius:11px;background:var(--cr2);vertical-align:middle}
.calTile img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.calTile img.b{object-fit:cover}
.calTile img.m{z-index:2}
.calTile.item img.it{inset:12%;width:76%;height:76%}
.calTile .shi{position:absolute;left:5%;top:5%;width:24%;height:24%;z-index:4;fill:#ffd23f;stroke:rgba(0,0,0,.55);stroke-width:1.6;paint-order:stroke}
.calTile img.bd{left:auto;bottom:auto;right:4%;top:4%;width:28%;height:28%;z-index:5}
.calTile img.ball{left:auto;bottom:auto;right:4%;top:4%;width:26%;height:26%;z-index:5;filter:drop-shadow(0 1px 1px rgba(0,0,0,.55))}
.calTile img.ball.low{top:34%}
.calTile .gn{position:absolute;left:5%;bottom:5%;width:24%;height:24%;z-index:5;color:#ff8fc0;filter:drop-shadow(0 0 1px #000) drop-shadow(0 1px 1px rgba(0,0,0,.6))}
.calTile .gn.male{color:#7fc2ff}
.calTile img.acc{left:auto;top:auto;right:2%;bottom:2%;width:40%;height:40%;z-index:5;filter:drop-shadow(0 1px 2px rgba(0,0,0,.55))}
.calTile.lucky{background:radial-gradient(circle at 50% 64%,#fff6c4 0,#ffd864 30%,#f2aa2c 62%,#a8681a 100%)}
.calTile.lucky .lk{position:absolute;inset:0;z-index:3;pointer-events:none;background:url("${glow}") 50% 10%/86% auto no-repeat}
.calTile.lucky.hasbg::after{content:"";position:absolute;inset:0;z-index:4;border-radius:inherit;pointer-events:none;box-shadow:inset 0 0 0 2px #ffcf4a,inset 0 0 16px rgba(255,198,60,.75)}
.calTile.t14{width:16px;height:16px;border-radius:4px;background:transparent}
.calTile.t40{width:42px;height:42px}
.calTile.t56{width:58px;height:58px;border-radius:14px}
.calTile.t96{width:104px;height:104px;border-radius:22px}
.calTile.t14 .shi,.calTile.t14 img.acc,.calTile.t14 img.bd,.calTile.t14 img.ball,.calTile.t14 .gn{display:none}
.calMon{display:inline-flex;flex-direction:column;align-items:center;gap:2px;max-width:62px;vertical-align:top}
.calMon small{max-width:100%;font-size:10.5px;font-weight:700;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.calNone{font-size:13px;color:var(--mut);padding:10px 4px}
.calMoreT{display:inline-grid;place-items:center;min-width:28px;height:42px;font-size:12px;font-weight:800;color:var(--mut)}

/* --- 好友頭像 --- */
.calAv{flex:none;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-size:16px;font-weight:800;color:#fff;
  background:linear-gradient(140deg,hsl(var(--h) 72% 62%),hsl(calc(var(--h) + 28) 62% 44%));box-shadow:0 2px 8px rgba(0,0,0,.18)}
.calAv.none{background:var(--cr2);color:var(--mut);box-shadow:none}
.calAv .ci{width:20px;height:20px}
.calAv.lg{width:46px;height:46px;font-size:19px}

/* --- 交換卡片 --- */
.calCard{position:relative;margin:0 0 12px;padding:13px 13px 12px 15px;border-radius:18px;background:var(--cr);cursor:pointer;overflow:hidden;transition:transform .12s ease,background .15s}
.calCard::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:4px;border-radius:0 4px 4px 0;background:var(--cp)}
.calCard.st-done::before{background:var(--cd)} .calCard.st-noshow::before,.calCard.late::before{background:var(--cb)} .calCard.st-cancel::before{background:var(--cl)}
@media(hover:hover){ .calCard:hover{background:var(--cr2)} }
.calCard:active{transform:scale(.995)}
.calCard.st-cancel,.calCard.st-noshow{opacity:.62}
.calCard.st-cancel .ccWho b{text-decoration:line-through}
.ccHead{display:flex;align-items:center;gap:10px}
.ccChk{flex:none;width:30px;height:30px;border-radius:50%;border:2px solid var(--cl);background:transparent;display:grid;place-items:center;cursor:pointer;color:transparent;transition:background .18s,border-color .18s}
.ccChk .ci{width:17px;height:17px;stroke-width:3}
.ccChk:hover{border-color:var(--cd);color:var(--cd)}
.st-done .ccChk{background:var(--cd);border-color:var(--cd);color:#fff}
.ccChk.pop{animation:calPop .32s ease}
@keyframes calPop{40%{transform:scale(1.22)}}
.ccWho{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.ccWho b{font-size:16px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ccMeta{display:flex;flex-wrap:wrap;gap:2px 10px;font-size:12.5px;color:var(--mut);font-weight:600}
.ccMeta span{display:inline-flex;align-items:center;gap:3px;min-width:0}
.ccMeta .ci{width:13px;height:13px}
.ccMeta .d{color:var(--cp);font-weight:800}
.ccMeta .pl{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ccMore{flex:none;width:36px;height:36px;border-radius:11px;border:0;background:transparent;display:grid;place-items:center;cursor:pointer;color:var(--mut)}
.ccMore:hover{background:var(--cr2);color:var(--fg)}
.ccPairs{margin-top:11px;display:flex;flex-direction:column;gap:6px}
.ccPH{display:grid;grid-template-columns:minmax(0,1fr) 30px minmax(0,1fr);font-size:11px;font-weight:800;letter-spacing:.06em;padding:0 4px}
.ccPH .g{color:var(--cy)} .ccPH .r{color:var(--cd)}
.ccPair{display:grid;grid-template-columns:minmax(0,1fr) 30px minmax(0,1fr);align-items:center}
.ccSide{min-width:0;display:flex;flex-wrap:wrap;gap:4px;align-items:flex-start;min-height:54px;padding:6px;border-radius:13px}
.ccSide.give{background:var(--ty)} .ccSide.get{background:var(--td)}
.ccSwap{justify-self:center;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;color:var(--mut)}
.ccSwap .ci{width:16px;height:16px}
.ccPair.sp .ccSwap{background:var(--cy);color:#fff;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.ccPair.sp .ccSwap .cs{width:13px;height:13px}
.ccNote{margin:10px 0 0;padding:8px 10px;border-radius:11px;background:var(--cr);font-size:13px;line-height:1.55;color:var(--fg);white-space:pre-wrap;overflow-wrap:anywhere;
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.ccTags{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.ccTag{display:inline-flex;align-items:center;gap:4px;padding:3px 9px 3px 7px;border-radius:999px;font-size:11.5px;font-weight:800;background:var(--cr2)}
.ccTag .ci{width:13px;height:13px;stroke-width:2.2}
.ccTag.sp{background:var(--ty);color:var(--cy)}
.ccTag.s-done{background:var(--td);color:var(--cd)} .ccTag.s-noshow,.ccTag.late{background:var(--tb);color:var(--cb)} .ccTag.s-cancel{color:var(--mut)}

/* --- 某一天（右欄 / 下方面板） --- */
.calDayHd{display:flex;align-items:flex-start;gap:10px;margin:14px 0 14px}
.calDayHd>div{flex:1;min-width:0}
.calDayHd h3{margin:0;font-size:18px;font-weight:800;letter-spacing:.01em}
.calRel{display:inline-block;margin-top:4px;padding:2px 9px;border-radius:999px;background:var(--tp);color:var(--cp);font-size:12px;font-weight:800}
.calDayBody{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:0 14px 16px}
.calEmpty{display:flex;flex-direction:column;align-items:center;gap:6px;padding:28px 16px;border-radius:18px;background:var(--cr);text-align:center;color:var(--mut);font-size:13px;line-height:1.55}
.calEmpty b{color:var(--fg);font-size:15px}
.calEmpty .ci.big{width:34px;height:34px;stroke-width:1.5;color:var(--cp);margin-bottom:4px}
.calSecH{display:flex;align-items:center;gap:8px;margin:22px 2px 10px;font-size:13px;font-weight:800;color:var(--mut);letter-spacing:.04em}
.calSecH.late{color:var(--cb)} .calSecH .ci{width:16px;height:16px}
.calUpRow{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;margin:0 0 6px;border:0;border-radius:14px;background:transparent;cursor:pointer;text-align:left}
.calUpRow:hover{background:var(--cr)}
.calUpRow .calAv{width:32px;height:32px;font-size:14px}
.calUpRow .w{flex:1;min-width:0;display:flex;flex-direction:column}
.calUpRow .w b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.calUpRow .w span{font-size:12px;color:var(--mut);font-weight:600}
.calUpRow .calTile{width:30px;height:30px;border-radius:8px}
.calWarnB{display:flex;gap:8px;align-items:flex-start;margin:0 0 12px;padding:10px 12px;border-radius:13px;background:var(--tb);font-size:13px;line-height:1.5}
.calWarnB[hidden]{display:none}
.calWarnB .ci{width:17px;height:17px;color:var(--cb);margin-top:1px}

/* --- 清單檢視 --- */
.calGH{position:sticky;top:0;z-index:2;display:flex;align-items:baseline;gap:8px;margin:0 -14px;padding:14px 14px 8px;background:var(--cbase)}
.calGH b{font-size:15px;font-weight:800}
.calGH span{font-size:12.5px;color:var(--mut);font-weight:700}
.calGH.late b{color:var(--cb)}

.calFab{position:absolute;right:18px;bottom:calc(20px + env(safe-area-inset-bottom));z-index:6;width:60px;height:60px;border-radius:50%;border:0;cursor:pointer;
  display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,var(--acc),var(--acc2));box-shadow:0 12px 28px rgba(0,0,0,.38)}
.calFab .ci{width:28px;height:28px;stroke-width:2.4}
@media(min-width:960px){ .calFab{display:none} }

/* --- 編輯 --- */
.calBar{flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;padding:8px 10px;padding-top:max(8px,env(safe-area-inset-top));border-bottom:1px solid var(--cl2)}
.calBar h2{margin:0;font-size:16px;font-weight:800;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.calBar .l{justify-self:start}.calBar .r{justify-self:end}
.calTxtB{border:0;background:transparent;color:var(--cp);font-size:16px;font-weight:600;padding:9px 10px;border-radius:10px;cursor:pointer;white-space:nowrap}
.calTxtB:hover{background:var(--cr)}
.calSaveB{white-space:nowrap;border:0;border-radius:999px;padding:9px 20px;cursor:pointer;font-size:15px;font-weight:800;color:#fff;background:linear-gradient(135deg,var(--acc),var(--acc2))}
.calEdBody{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:16px 14px 34px}
.calGT{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 8px;margin:0 6px 7px;font-size:12px;font-weight:800;color:var(--mut);letter-spacing:.05em}
.calGT small{font-size:11.5px;font-weight:600;letter-spacing:0;opacity:.85}
.calGrp{margin:0 0 18px;border-radius:18px;background:var(--cr);overflow:hidden}
.calRowF{display:flex;align-items:center;gap:12px;min-height:56px;padding:0 12px 0 14px;border-top:1px solid var(--cl2)}
.calRowF:first-child{border-top:0}
.calRowF>.ci{color:var(--mut)}
.calRowF .lab{flex:none;font-size:15px;font-weight:700}
.calRowF input[type=text]{flex:1;min-width:0;height:54px;border:0;background:transparent;color:var(--fg);font:inherit;font-size:16px;outline:none;padding:0}
.calRowF input::placeholder{color:var(--mut);opacity:.75}
/* 日期、時間：做成一眼看得出「可以點」的按鈕；真正的輸入框透明地蓋在上面，點了叫出系統的選擇器 */
.calPill{position:relative;margin-left:auto;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 10px 0 14px;border-radius:13px;
  background:var(--tp);color:var(--cp);font-size:15.5px;font-weight:800;cursor:pointer;white-space:nowrap;max-width:70%}
.calPill>span{overflow:hidden;text-overflow:ellipsis}
.calPill .ci{width:16px;height:16px;stroke-width:2.4}
.calPill.empty{background:transparent;box-shadow:inset 0 0 0 1.5px var(--cp)}
.calPillIn{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;opacity:0;cursor:pointer;font-size:16px;-webkit-appearance:none;appearance:none}
.calQuick{display:flex;gap:7px;overflow-x:auto;padding:0 14px 13px;scrollbar-width:none}
.calQuick::-webkit-scrollbar{display:none}
.calQ{flex:none;padding:7px 12px;border-radius:999px;border:0;background:var(--cbase);font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap}
.calQ.on{background:var(--cp);color:#fff}
.calWhoR{display:flex;align-items:center;gap:12px;padding:12px 14px}
.calWhoR input{flex:1;min-width:0;height:46px;border:0;background:transparent;color:var(--fg);font:inherit;font-size:19px;font-weight:800;outline:none;padding:0}
.calWhoR input::placeholder{color:var(--mut);font-weight:600;opacity:.8}
.calRecent{display:flex;gap:7px;overflow-x:auto;padding:0 14px 13px;scrollbar-width:none}
.calRecent::-webkit-scrollbar{display:none}
.calRecent[hidden]{display:none}
.calChipW{flex:none;display:inline-flex;align-items:center;gap:6px;padding:4px 11px 4px 4px;border-radius:999px;border:0;background:var(--cbase);cursor:pointer;font-size:13px;font-weight:700}
.calChipW .calAv{width:24px;height:24px;font-size:11px;box-shadow:none}
/* 一組交換 */
.calPair{margin:0 0 12px;padding:10px 10px 12px;border-radius:18px;background:var(--cr)}
.calPairHd{display:flex;align-items:center;gap:8px;margin:0 2px 9px}
.calPairHd b{font-size:14px;font-weight:800;margin-right:auto;white-space:nowrap}
.calSpChip{display:inline-flex;align-items:center;gap:5px;min-height:32px;padding:0 12px 0 10px;border-radius:999px;border:0;cursor:pointer;
  background:transparent;box-shadow:inset 0 0 0 1.5px var(--cl);color:var(--mut);font-size:12.5px;font-weight:800}
.calSpChip .cs{width:14px;height:14px}
.calSpChip.on{background:var(--cy);box-shadow:none;color:#fff}
.calSpChip small{font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:999px;background:rgba(0,0,0,.2)}
.calPairDel{flex:none;min-width:32px;height:32px;border-radius:10px;border:0;background:transparent;display:grid;place-items:center;cursor:pointer;color:var(--mut)}
.calPairDel:hover{background:var(--cr2);color:var(--cb)}
.calPairDel.armed{padding:0 12px;background:var(--cb);color:#fff;font-size:12.5px;font-weight:800}
.calTrays{display:grid;grid-template-columns:minmax(0,1fr) 22px minmax(0,1fr)}
.calTrayE{min-width:0;border-radius:15px;padding:9px 9px 10px}
.calTrayE.give{background:var(--ty)} .calTrayE.get{background:var(--td)}
.calTrayE .hd{display:block;margin:0 0 8px 2px;font-size:12.5px;font-weight:800;letter-spacing:.05em}
.calTrayE.give .hd{color:var(--cy)} .calTrayE.get .hd{color:var(--cd)}
.calTrayE .tiles{display:flex;flex-wrap:wrap;gap:7px;align-items:flex-start}
.calMonE{display:inline-flex;flex-direction:column;align-items:center;gap:2px;max-width:58px;cursor:pointer;border-radius:14px}
.calMonE small{max-width:100%;font-size:10.5px;font-weight:700;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.calMonE:focus-visible{outline:2px solid var(--cp);outline-offset:2px}
.calAddT{flex:none;width:58px;height:58px;border-radius:14px;border:1.5px dashed currentColor;background:transparent;display:grid;place-items:center;cursor:pointer;opacity:.75}
.give .calAddT{color:var(--cy)} .get .calAddT{color:var(--cd)}
.calAddT:hover{opacity:1}
.calAddT .ci{width:22px;height:22px;stroke-width:2.2}
.calSwapE{display:grid;place-items:center;color:var(--mut)}
.calSwapE .ci{width:17px;height:17px}
@media(max-width:369px){ .calTrays{grid-template-columns:1fr} .calSwapE{padding:6px 0;transform:rotate(90deg)} }
.calAddPair{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;margin:0 0 10px;padding:13px;border-radius:16px;border:1.5px dashed var(--cl);background:transparent;cursor:pointer;font-size:14px;font-weight:800;color:var(--cp)}
.calAddPair .ci{width:18px;height:18px;stroke-width:2.4}
.calTip{margin:0 6px 18px;font-size:12px;color:var(--mut);line-height:1.55}
.calStSeg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding:5px;margin:0 0 18px;border-radius:16px;background:var(--cr)}
.calStSeg button{display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 2px 8px;border:0;border-radius:12px;background:transparent;cursor:pointer;font-size:12px;font-weight:700;color:var(--mut);line-height:1.2;text-align:center}
.calStSeg button .ci{width:19px;height:19px}
.calStSeg button.on{background:var(--cbase);box-shadow:0 1px 5px rgba(0,0,0,.2)}
.calStSeg button.on[data-st=plan]{color:var(--cp)} .calStSeg button.on[data-st=done]{color:var(--cd)}
.calStSeg button.on[data-st=cancel]{color:var(--fg)} .calStSeg button.on[data-st=noshow]{color:var(--cb)}
.calNoteF{display:block;width:100%;min-height:104px;border:0;background:transparent;color:var(--fg);font:inherit;font-size:16px;line-height:1.55;padding:14px;resize:vertical;outline:none}
.calNoteF::placeholder{color:var(--mut);opacity:.75}
.calDelB{display:flex;align-items:center;justify-content:center;gap:7px;width:100%;padding:15px;border:0;border-radius:18px;background:var(--cr);color:var(--cb);font-size:15px;font-weight:800;cursor:pointer}
.calDelB[hidden]{display:none}

/* --- 寶可夢設定 / 動作面板 / 匯出 --- */
.calSheetHd{display:flex;align-items:center;gap:12px;padding:8px 18px 12px}
.calSheetHd .t{flex:1;min-width:0}
.calSheetHd b{display:block;font-size:16px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.calSheetHd .t span{display:block;font-size:12.5px;color:var(--mut);font-weight:600;margin-top:2px}
.calSheetHd .calExpIc{flex:none;width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:var(--tp);color:var(--cp)}
.calActs{padding:0 10px 10px;overflow:auto}
.calAct{display:flex;align-items:center;gap:14px;width:100%;min-height:54px;padding:6px 12px;border:0;border-radius:14px;background:transparent;cursor:pointer;font-size:15.5px;font-weight:700;text-align:left}
.calAct:hover{background:var(--cr)}
.calAct:disabled{opacity:.45;cursor:default}
.calAct .ci{color:var(--mut)}
.calAct.danger,.calAct.danger .ci{color:var(--cb)}
.calAct small{display:block;font-size:12px;color:var(--mut);font-weight:600}
.calActNote{margin:0 22px 10px;font-size:12.5px;line-height:1.5;color:var(--cb)}
.calActNote[hidden]{display:none}
.calExpTip{margin:0 22px 16px;font-size:12px;line-height:1.6;color:var(--mut)}
a.calAct{color:var(--fg);text-decoration:none}
.calAct.hl{background:var(--tp);box-shadow:inset 0 0 0 2px var(--cp)}
.calExpDone{display:flex;align-items:center;gap:6px;margin:0 22px 10px;font-size:13px;font-weight:800;color:var(--cd)}
.calExpDone[hidden]{display:none}
.calExpDone .ci{width:16px;height:16px;stroke-width:2.6}
.calMonSheet{height:min(88vh,820px)}
.calMonHd{flex:none;display:flex;align-items:center;gap:14px;padding:6px 18px 12px}
.calMonHd b{display:block;font-size:16px;font-weight:800;line-height:1.35}
.calMonHd span{display:block;margin-top:3px;font-size:12.5px;color:var(--mut);font-weight:600}
.calMonBody{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:4px 16px 8px}
.calMonBody .calGT{margin-top:4px}
.calMonNote{display:block;width:100%;height:50px;border:0;border-radius:14px;background:var(--cr);color:var(--fg);font:inherit;font-size:16px;padding:0 14px;outline:none;margin-bottom:16px}
.calMonNote::placeholder{color:var(--mut);opacity:.8}
.calSegF{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
.calSegF button{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:12px;border:0;background:var(--cr);cursor:pointer;font-size:13.5px;font-weight:700}
.calSegF button svg.gn{width:16px;height:16px;color:#ff8fc0}.calSegF button svg.gn.male{color:#7fc2ff}
.calSegF button img{width:20px;height:20px;object-fit:contain}
.calSegF button.on{background:var(--tp);box-shadow:inset 0 0 0 2px var(--cp)}
.calBalls{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 16px;scrollbar-width:none}
.calBalls::-webkit-scrollbar{display:none}
.calBallB{flex:none;display:flex;flex-direction:column;align-items:center;gap:4px;width:76px;padding:8px 3px 7px;border-radius:14px;border:0;background:var(--cr);cursor:pointer;font-size:11px;font-weight:700;line-height:1.2;text-align:center}
.calBallB img{width:30px;height:30px;object-fit:contain}
.calBallB .none{width:30px;height:30px;border-radius:50%;border:1.5px dashed var(--cl)}
.calBallB.on{background:var(--tp);box-shadow:inset 0 0 0 2px var(--cp)}
.calBgRow{display:flex;align-items:center;gap:12px;padding:10px 12px;margin-bottom:16px}
.calBgRow .th{flex:none;width:54px;height:54px;border-radius:12px;overflow:hidden;background:var(--cr2);display:grid;place-items:center;color:var(--mut)}
.calBgRow .th img{width:100%;height:100%;object-fit:cover}
.calBgRow .nm{flex:1;min-width:0;font-size:14px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.calBgRow .nm small{display:block;font-size:12px;color:var(--mut);font-weight:600;overflow:hidden;text-overflow:ellipsis}
.calMiniB{flex:none;height:36px;padding:0 13px;border-radius:11px;border:0;background:var(--cbase);cursor:pointer;font-size:13px;font-weight:800;white-space:nowrap}
.calMiniB.pri{background:var(--cp);color:#fff}
.calAccGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px;margin-bottom:10px}
.calAccB{position:relative;display:flex;flex-direction:column;align-items:center;gap:5px;padding:10px 4px 9px;border:2px solid transparent;border-radius:16px;background:var(--cr);cursor:pointer;font-size:12px;font-weight:700;line-height:1.2;text-align:center}
.calAccB img{width:42px;height:42px;object-fit:contain}
.calAccB.on{border-color:var(--cy);background:var(--ty)}
.calAccB .ok{position:absolute;right:6px;top:6px;width:20px;height:20px;border-radius:50%;background:var(--cy);color:#fff;display:none;place-items:center}
.calAccB.on .ok{display:grid}
.calAccB .ok .ci{width:13px;height:13px;stroke-width:3}
.calSheetFt{flex:none;display:flex;gap:8px;padding:12px 16px 16px;border-top:1px solid var(--cl2)}
.calSheetFt button{flex:1;padding:13px;border-radius:14px;border:0;font-size:15px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.calSheetFt .ghost{background:var(--cr);color:var(--cb)}
.calSheetFt .ghost .ci{width:17px;height:17px}
.calSheetFt .ghost.armed{background:var(--cb);color:#fff}
.calSheetFt .pri{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff}

/* --- 選寶可夢 / 選背卡 --- */
.calPkSeg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:12px 14px 0;padding:3px;border-radius:12px;background:var(--cr)}
.calPkSeg button{border:0;background:transparent;padding:8px 4px;border-radius:9px;font-size:13px;font-weight:700;color:var(--mut);cursor:pointer;line-height:1.2}
.calPkSeg button.on{background:var(--cbase);color:var(--fg);box-shadow:0 1px 4px rgba(0,0,0,.22)}
.calPkTools{display:flex;align-items:center;gap:8px;padding:10px 14px 0}
.calPkTools[hidden]{display:none}
.calSearch{flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:44px;padding:0 12px;border-radius:13px;background:var(--cr)}
.calSearch .ci{color:var(--mut);width:18px;height:18px}
.calSearch input{flex:1;min-width:0;height:42px;border:0;background:transparent;color:var(--fg);font:inherit;font-size:16px;outline:none;padding:0}
.calFChip{flex:none;display:inline-flex;align-items:center;gap:5px;height:44px;padding:0 13px;border-radius:13px;border:0;background:var(--cr);font-size:13px;font-weight:800;cursor:pointer;color:var(--mut)}
.calFChip svg{width:15px;height:15px;fill:currentColor}
.calFChip.on{background:var(--ty);color:var(--cy)}
.calPkHint{display:flex;align-items:center;gap:6px;margin:9px 16px 0;font-size:12px;color:var(--mut);font-weight:600}
.calPkHint .ci{width:15px;height:15px}
.calSets{display:flex;gap:7px;overflow-x:auto;padding:12px 0 2px;scrollbar-width:none}
.calSets::-webkit-scrollbar{display:none}
.calSets .calQ{background:var(--cr)}
.calSets .calQ span{opacity:.7;margin-left:3px;font-variant-numeric:tabular-nums}
.calSets .calQ.on{background:var(--cp);color:#fff}
.calPkBody{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:4px 14px 16px}
.calPkH{margin:16px 2px 9px;font-size:12.5px;font-weight:800;color:var(--mut);letter-spacing:.05em}
.calPkGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:8px;touch-action:pan-y;user-select:none;-webkit-user-select:none}
.calPkGrid .cell{border-radius:15px;border:0;background:var(--cr)}
.calPkGrid .cell.added{outline:none;opacity:1;box-shadow:inset 0 0 0 2.5px var(--cp);background:var(--tp)}
.calPkGrid .cell .pkOk{position:absolute;right:5px;top:5px;z-index:6;width:20px;height:20px;border-radius:50%;background:var(--cp);color:#fff;display:grid;place-items:center}
.calPkGrid .cell .pkOk .ci{width:13px;height:13px;stroke-width:3}
.calPkGrid .cell .shi{position:absolute;left:6%;top:6%;width:20%;height:20%;z-index:4;fill:#ffd23f;stroke:rgba(0,0,0,.55);stroke-width:1.6;paint-order:stroke}
.calPkGrid .cell .pkBall{position:absolute;right:6%;bottom:6%;width:22%;height:22%;z-index:5;object-fit:contain;filter:drop-shadow(0 1px 1px rgba(0,0,0,.55))}
.calPkGrid .cell .gn{width:20%;height:20%;left:6%;bottom:6%}
.calPkGrid .cell .pkNote{position:absolute;left:4px;right:4px;bottom:3px;z-index:5;font-size:9.5px;font-weight:800;color:#fff;text-shadow:0 0 3px #000,0 1px 2px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}
.calPkMore{margin:12px 2px 0;font-size:12.5px;color:var(--mut)}
.calPkTray{flex:none;display:flex;align-items:center;gap:8px;min-height:74px;padding:9px 14px;padding-bottom:max(9px,env(safe-area-inset-bottom));border-top:1px solid var(--cl2);overflow-x:auto}
.calPkTray .lab{flex:none;font-size:12px;font-weight:800;color:var(--mut)}
.calPkTray .calTile{cursor:pointer}
.calPkTray .x{position:absolute;right:3px;top:3px;z-index:6;width:16px;height:16px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;display:grid;place-items:center}
.calPkTray .x .ci{width:10px;height:10px;stroke-width:3}
.calBgGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:9px;padding-top:12px}
.calBgCell{position:relative;display:flex;flex-direction:column;gap:5px;padding:0;border:0;background:transparent;cursor:pointer;text-align:left}
.calBgCell .im{position:relative;display:block;width:100%;aspect-ratio:3/4;border-radius:14px;overflow:hidden;background:var(--cr2)}
.calBgCell .im img{width:100%;height:100%;object-fit:cover;display:block}
.calBgCell .im.none{display:grid;place-items:center;color:var(--mut);font-size:12.5px;font-weight:700;text-align:center;padding:6px}
.calBgCell span.n{font-size:11.5px;font-weight:700;line-height:1.35;color:var(--fg);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.calBgCell.on .im{box-shadow:0 0 0 3px var(--cp)}

/* --- 交易清單上的「下一筆交換」 --- */
#calHint{display:flex;align-items:center;gap:12px;width:100%;margin:0 0 14px;padding:10px 12px 10px 10px;border:0;border-radius:18px;cursor:pointer;text-align:left;
  color:var(--fg);font:inherit;background:var(--cr);box-shadow:inset 0 0 0 1px var(--cl2);-webkit-tap-highlight-color:transparent}
#calHint[hidden]{display:none}
#calHint:hover{background:var(--cr2)}
#calHint .chD{flex:none;width:50px;height:54px;border-radius:14px;overflow:hidden;display:flex;flex-direction:column;background:var(--cbase);box-shadow:0 2px 8px rgba(0,0,0,.18)}
#calHint .chD small{display:block;padding:3px 0 2px;background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;font-size:10.5px;font-weight:800;text-align:center;letter-spacing:.02em;white-space:nowrap;overflow:hidden}
#calHint .chD b{flex:1;display:grid;place-items:center;font-size:20px;font-weight:800;font-variant-numeric:tabular-nums}
#calHint.late .chD small{background:var(--cb)}
#calHint .chM{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
#calHint .chT{font-size:14px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#calHint .chT em{font-style:normal;color:var(--cp)}
#calHint.late .chT em{color:var(--cb)}
#calHint .chS{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--mut);font-weight:600;min-width:0;white-space:nowrap;overflow:hidden}
#calHint .chS .calTile{width:24px;height:24px;border-radius:7px}
#calHint .chS .ci{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
#calHint .chG{flex:none;width:22px;height:22px;fill:none;stroke:var(--mut);stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
`;
  document.head.appendChild(st);
}

/* ---------- 介面骨架 ---------- */
let built=false, view=null, sel=null, VIEW='month';
try{ if(localStorage.getItem(LS_VIEW)==='list') VIEW='list'; }catch(e){}
const E=k=>escHtml(t(k));
function build(){
  if(built) return; built=true; injectCSS();
  const wrap=document.createElement('div');
  wrap.innerHTML=`
<div id="calMask" class="calMask calUI" role="dialog" aria-modal="true" aria-labelledby="calTitle">
  <div class="calApp" id="calApp">
    <div class="calTop">
      <button type="button" class="calIB" data-act="close" aria-label="${E('close')}">${ic('x')}</button>
      <div class="calTT"><h2 id="calTitle">${E('title')}</h2><span class="calSync"></span></div>
      <button type="button" class="calIB" data-act="exp" title="${E('exp_btn')}" aria-label="${E('exp_btn')}">${ic('calDown')}</button>
      <div class="calSeg" role="tablist">
        <button type="button" data-view="month" role="tab" aria-label="${E('v_month')}">${ic('cal')}<span class="sl">${E('v_month')}</span></button>
        <button type="button" data-view="list" role="tab" aria-label="${E('v_list')}">${ic('list')}<span class="sl">${E('v_list')}</span></button></div>
      <button type="button" class="calAddB calTopAdd" data-act="add">${ic('plus')}${E('add')}</button>
    </div>
    <div class="calMain">
      <section class="calCalPane">
        <div class="calMBar">
          <button type="button" class="calNavB" data-act="prev" aria-label="${E('prev')}">${ic('chevL')}</button>
          <h3 class="calYM" id="calYM"></h3>
          <button type="button" class="calNavB" data-act="next" aria-label="${E('next')}">${ic('chevR')}</button>
          <button type="button" class="calTodayB" data-act="today">${E('today')}</button>
        </div>
        <div class="calWk" aria-hidden="true">${wdNames().map(w=>`<span${w.dow===0?' class="sun"':''}>${escHtml(w.n)}</span>`).join('')}</div>
        <div class="calGrid" id="calGrid"></div>
        <div class="calSum" id="calSum"></div>
      </section>
      <aside class="calSide" id="calSide"></aside>
      <section class="calListPane" id="calList"></section>
    </div>
    <button type="button" class="calFab" data-act="add" aria-label="${E('add')}">${ic('plus')}</button>
  </div>
</div>
<div id="calDayMask" class="calMask calSheetMask calUI" role="dialog" aria-modal="true">
  <div class="calSheet" style="height:min(80vh,740px)"><div class="calGrab"></div><div class="calDayBody" id="calDayBody"></div></div>
</div>
<div id="calEdMask" class="calMask calFull calUI" role="dialog" aria-modal="true" aria-labelledby="calEdTitle">
  <div class="calFullP">
    <div class="calBar"><button type="button" class="calTxtB l" data-act="edCancel">${E('cancel')}</button><h2 id="calEdTitle"></h2>
      <button type="button" class="calSaveB r" data-act="edSave">${E('save')}</button></div>
    <div class="calEdBody" id="calEdBody">
      <div class="calGT">${E('g_who')}</div>
      <div class="calGrp">
        <div class="calWhoR"><span id="calEdAv"></span>
          <input type="text" id="calEdWho" maxlength="30" autocomplete="off" enterkeyhint="done" placeholder="${E('who_ph')}"></div>
        <div class="calRecent" id="calEdRecent"></div>
      </div>
      <div class="calGT">${E('g_when')}</div>
      <div class="calGrp">
        <div class="calRowF">${ic('cal')}<span class="lab">${E('date')}</span>
          <label class="calPill" id="calEdDP"><span id="calEdDTxt"></span>${ic('chevD')}<input type="date" class="calPillIn" id="calEdD" aria-label="${E('pick_date')}"></label></div>
        <div class="calQuick" id="calEdDQ"></div>
        <div class="calRowF">${ic('clock')}<span class="lab">${E('time')}</span>
          <label class="calPill" id="calEdTP"><span id="calEdTTxt"></span>${ic('chevD')}<input type="time" class="calPillIn" id="calEdT" aria-label="${E('pick_time')}"></label></div>
        <div class="calQuick" id="calEdTQ"></div>
        <label class="calRowF">${ic('pin')}<input type="text" id="calEdPlace" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="${E('place_ph')}"></label>
      </div>
      <div class="calGT">${E('g_trade')}<small>${E('g_trade_s')}</small></div>
      <div id="calEdPairs"></div>
      <button type="button" class="calAddPair" data-act="pairAdd">${ic('plus')}${E('add_pair')}</button>
      <div class="calWarnB" id="calEdSpWarn" hidden></div>
      <p class="calTip">${escHtml(t('ed_tip1',{lucky:accName('lucky')}))}<br>${escHtml(t('ed_tip2',{sp:t('sp')}))}</p>
      <div class="calGT">${E('g_st')}</div>
      <div class="calStSeg" id="calEdSt">
        ${STK.map(k=>`<button type="button" data-st="${k}">${ic(ST_IC[k])}${escHtml(stName(k))}</button>`).join('')}</div>
      <div class="calGT">${E('g_note')}</div>
      <div class="calGrp"><textarea class="calNoteF" id="calEdNote" maxlength="300" rows="3" placeholder="${E('note_ph')}"></textarea></div>
      <button type="button" class="calDelB" id="calEdDel" data-act="edDel">${ic('trash')}${E('del_entry')}</button>
    </div>
  </div>
</div>
<div id="calActMask" class="calMask calSheetMask calUI" role="dialog" aria-modal="true" aria-labelledby="calActT">
  <div class="calSheet"><div class="calGrab"></div>
    <div class="calSheetHd"><span id="calActAv"></span><div class="t"><b id="calActT"></b><span id="calActS"></span></div></div>
    <p class="calActNote" id="calActIab" hidden>${E('iab')}</p>
    <div class="calActs">
      <button type="button" class="calAct" data-act="aEdit">${ic('edit')}${E('a_edit')}</button>
      <button type="button" class="calAct" data-act="aCopy">${ic('copy')}<span>${E('a_copy')}<small>${E('a_copy_s')}</small></span></button>
      <button type="button" class="calAct" data-act="aGcal">${ic('cal')}<span>${E('a_gcal')}<small>${E('a_gcal_s')}</small></span></button>
      <button type="button" class="calAct" data-act="aIcs">${ic('down')}<span>${E('a_ics')}<small>${E('a_ics_s')}</small></span></button>
      <button type="button" class="calAct danger" data-act="aDel">${ic('trash')}${E('a_del')}</button>
    </div>
  </div>
</div>
<div id="calExpMask" class="calMask calSheetMask calUI" role="dialog" aria-modal="true" aria-labelledby="calExpT">
  <div class="calSheet"><div class="calGrab"></div>
    <div class="calSheetHd"><span class="calExpIc">${ic('calDown')}</span><div class="t"><b id="calExpT">${E('exp_t')}</b><span>${E('exp_s')}</span></div></div>
    <p class="calActNote" id="calExpIab" hidden>${E('iab')}</p>
    <p class="calExpDone" id="calExpDone" hidden></p>
    <div class="calActs" id="calExpActs"></div>
    <p class="calExpTip">${E('exp_tip')}</p>
  </div>
</div>
<div id="calPkMask" class="calMask calFull calUI" role="dialog" aria-modal="true" aria-labelledby="calPkT">
  <div class="calFullP">
    <div class="calBar"><span class="l"></span><h2 id="calPkT"></h2><button type="button" class="calSaveB r" data-act="pkDone" id="calPkDone">${E('done')}</button></div>
    <div class="calPkSeg" id="calPkSeg">
      <button type="button" data-tab="list">${E('tab_list')}</button><button type="button" data-tab="mon">${E('tab_mon')}</button><button type="button" data-tab="bg">${E('tab_bg')}</button></div>
    <div class="calPkTools" id="calPkTools">
      <label class="calSearch">${ic('search')}<input type="text" id="calPkQ" autocomplete="off" enterkeyhint="search" placeholder="${escHtml(t('pk_ph',{ex:nameOf(25)}))}"></label>
      <button type="button" class="calFChip" id="calPkSh" data-act="pkShiny" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l2.6 7.9 7.9 2.6-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z"/></svg>${escHtml(shinyWord())}</button>
    </div>
    <div class="calPkHint">${ic('swipe')}${E('pk_hint')}</div>
    <div class="calPkBody" id="calPkBody"></div>
    <div class="calPkTray" id="calPkTray"></div>
  </div>
</div>
<div id="calMonMask" class="calMask calSheetMask calUI" role="dialog" aria-modal="true" aria-labelledby="calMonT">
  <div class="calSheet calMonSheet"><div class="calGrab"></div>
    <div class="calMonHd" id="calMonHd"></div>
    <div class="calMonBody">
      <div class="calGT">${E('g_note')}</div>
      <input type="text" class="calMonNote" id="calMonNote" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="${E('mon_note_ph')}">
      <div id="calMonPoke">
        <div class="calGT">${E('gender')}</div><div class="calSegF" id="calMonGn"></div>
        <div class="calGT">${E('ball')}</div><div class="calBalls" id="calMonBall"></div>
        <div class="calGT">${E('bg')}<small>${E('bg_s')}</small></div><div class="calGrp calBgRow" id="calMonBg"></div>
        <div class="calGT">${E('mark')}</div><div class="calSegF" id="calMonBadge"></div>
        <div class="calGT">${E('acc')}</div><div class="calAccGrid" id="calAccGrid"></div>
      </div>
    </div>
    <div class="calSheetFt"><button type="button" class="ghost" data-act="monDel" id="calMonDel">${ic('trash')}${E('mon_rm')}</button><button type="button" class="pri" data-act="monDone">${E('done')}</button></div>
  </div>
</div>
<div id="calBgMask" class="calMask calFull calUI" role="dialog" aria-modal="true" aria-labelledby="calBgT">
  <div class="calFullP">
    <div class="calBar"><button type="button" class="calTxtB l" data-act="bgCancel">${E('cancel')}</button><h2 id="calBgT">${E('bg_title')}</h2><span class="r"></span></div>
    <div class="calPkTools"><label class="calSearch">${ic('search')}<input type="text" id="calBgQ" autocomplete="off" enterkeyhint="search" placeholder="${E('bg_ph')}"></label></div>
    <div class="calPkBody" id="calBgBody"></div>
  </div>
</div>`;
  while(wrap.firstElementChild) document.body.appendChild(wrap.firstElementChild);
  setSync(syncState);
  wire();
}
// 換語言：關著的時候把骨架拆掉，下次打開用新語言重建（打開中不會發生，表頭被日曆蓋住了）
function relang(){
  if(!built||LAYERS.length) return;
  for(const sel_ of Object.values(MASK)){ const m=q1(sel_); if(m) m.remove(); }
  built=false;
}

/* ---------- 疊層與返回鍵 ----------
   日曆 → 某一天 → 編輯 → 選寶可夢／寶可夢設定 → 背卡，一層疊一層。每開一層 push 一筆 history：
   手機按返回 / 右滑只關最上面那一層，不會直接離開交易清單。
   用介面上的按鈕關，也走 history.back()，讓 history 跟畫面保持一致。 */
const LAYERS=[];
const MASK={cal:'#calMask', day:'#calDayMask', ed:'#calEdMask', act:'#calActMask', exp:'#calExpMask', pk:'#calPkMask', mon:'#calMonMask', bg:'#calBgMask'};
function showMask(m){ m.classList.add('on'); void m.offsetWidth; requestAnimationFrame(()=>m.classList.add('in')); }
function hideMask(m){
  m.classList.remove('in');
  const done=()=>{ if(!m.classList.contains('in')) m.classList.remove('on'); };
  if(reduced()) done(); else setTimeout(done,300);
}
function pushLayer(n){
  LAYERS.push(n); showMask(q1(MASK[n]));
  if(n==='cal') document.body.classList.add('calOpen');
  try{ history.pushState({tlCal:LAYERS.length},''); }catch(e){}
}
function hideTop(){
  const n=LAYERS.pop(); if(!n) return;
  hideMask(q1(MASK[n]));
  if(n==='ed') ED=null;
  if(n==='pk'){ PK=null; if(ED) renderEdPairs(); }
  if(n==='mon'){ MON=null; if(ED) renderEdPairs(); }
  if(n==='bg'){ if(MON) renderMon(); }
  if(n==='act') ACT=null;
  if(n==='cal'){ document.body.classList.remove('calOpen'); renderHint(); }
}
// 關掉一層之後才開下一層：history.back() 是非同步的，等 popstate 真的處理完再 push，history 才不會錯亂
function closeThen(n,fn){
  requestClose(n); const t0=performance.now();
  (function w(){ if(!LAYERS.includes(n)||performance.now()-t0>800) fn(); else requestAnimationFrame(w); })();
}
// 編輯到一半要關：先問一次，免得手滑就不見
function canLeaveEd(){ return !ED||!ED.dirty||confirm(t('ed_leave')); }
function requestClose(n){
  if(LAYERS[LAYERS.length-1]!==n) return;
  if(n==='ed'&&!canLeaveEd()) return;
  if(n==='ed'&&ED) ED.dirty=false;                  // 已經確認過了，popstate 不要再問
  const st=history.state;
  if(st&&st.tlCal===LAYERS.length){ try{ history.back(); return; }catch(e){} }
  hideTop();
}
window.addEventListener('popstate',()=>{
  const depth=(history.state&&history.state.tlCal)||0;
  while(LAYERS.length>depth){
    if(LAYERS[LAYERS.length-1]==='ed'&&ED&&ED.dirty&&!canLeaveEd()){
      try{ history.pushState({tlCal:LAYERS.length},''); }catch(e){}   // 不放棄 → 把剛剛退掉的那步補回來
      return;
    }
    hideTop();
  }
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!LAYERS.length) return;
  e.stopPropagation(); requestClose(LAYERS[LAYERS.length-1]);
});

/* ---------- 月曆 ---------- */
function setView(d){ const dt=parse(d); view={y:dt.getFullYear(), m:dt.getMonth()}; }
function moveMonth(n){ const d=new Date(view.y, view.m+n, 1); view={y:d.getFullYear(), m:d.getMonth()};
  // 選取日跟著換到同一個月（同一天不存在就用月底），右邊那塊才不會停在別的月份
  const sd=parse(sel), dim=new Date(view.y,view.m+1,0).getDate();
  sel=ymd(new Date(view.y, view.m, Math.min(sd.getDate(),dim))); refresh(); }
function evHTML(e){
  const c=firstMon(e);
  return `<span class="calEv st-${e.st}${isLate(e)?' late':''}">`
    +(spCount(e)?STAR_FILL:'')
    +(c&&!c.item?tileHTML(c,'t14'):'')
    +`<span class="nm">${escHtml(whoOf(e))}</span></span>`;
}
function renderGrid(){
  const {y,m}=view, tdy=today(), by=byDate(), MAX=3;
  q1('#calYM').innerHTML=escHtml(monthName(y,m))+'<small>'+y+'</small>';
  const first=(new Date(y,m,1).getDay()-WS()+7)%7, dim=new Date(y,m+1,0).getDate(), rows=Math.ceil((first+dim)/7);
  let h='';
  for(let i=0;i<rows*7;i++){
    const d=new Date(y,m,1-first+i), s=ymd(d), es=by[s]||[];
    const cls=['calC']; if(d.getMonth()!==m) cls.push('out'); if(s===tdy) cls.push('today'); if(s===sel) cls.push('sel'); if(d.getDay()===0) cls.push('sun');
    const shown=es.slice(0,es.length>MAX?MAX-1:MAX);
    const lab=dayLong(s)+(es.length?', '+t('cell_n',{n:es.length})+': '+es.map(whoOf).join(', '):'');
    h+=`<button type="button" class="${cls.join(' ')}" data-act="day" data-d="${s}" aria-label="${escHtml(lab)}">`
      +`<span class="calN">${d.getDate()}</span>`
      +(es.length?`<span class="calEvs">${shown.map(evHTML).join('')}${es.length>shown.length?`<span class="calEvMore">+${es.length-shown.length}</span>`:''}</span>`:'')
      +'</button>';
  }
  const g=q1('#calGrid'); g.innerHTML=h; trimIn(g);
}
const monthEntries=()=>{ const pre=view.y+'-'+pad2(view.m+1)+'-'; return live().filter(e=>e.d.startsWith(pre)&&e.st!=='cancel').sort(cmpE); };
function renderSum(){
  const M=monthEntries();
  const D=M.filter(e=>e.st==='done'), sp=M.reduce((n,e)=>n+spCount(e),0);
  const out=D.reduce((n,e)=>n+gives(e).filter(c=>!c.item).length,0), inn=D.reduce((n,e)=>n+gets(e).filter(c=>!c.item).length,0);
  const cell=(n,l)=>`<div class="calStat"><b>${n}</b><span>${escHtml(t(l))}</span></div>`;
  q1('#calSum').innerHTML=cell(M.length,'sum_month')+cell(D.length,'sum_done')+cell(out,'sum_out')+cell(inn,'sum_in')+(sp?cell(sp,'sum_sp'):'');
}
function upRowHTML(e){
  const c=firstMon(e);
  return `<button type="button" class="calUpRow" data-act="goto" data-d="${e.d}">${avHTML(e.who)}`
    +`<span class="w"><b>${escHtml(whoOf(e))}</b><span>${escHtml(relLabel(e.d)+(e.t?' '+fmtTime(e.t):''))}</span></span>`
    +(c?tileHTML(c,'',true):'')+'</button>';
}
function renderSide(){
  const el=q1('#calSide'); if(!isWide()){ el.innerHTML=''; return; }
  const tdy=today(), L=live().filter(e=>e.st==='plan').sort(cmpE);
  const late=L.filter(e=>e.d<tdy), up=L.filter(e=>e.d>=tdy&&e.d!==sel).slice(0,6);
  let h=dayPaneHTML(sel);
  if(late.length) h+=`<div class="calSecH late">${ic('alert')}${escHtml(t('late_h',{n:late.length}))}</div>`+late.slice(0,6).map(upRowHTML).join('');
  if(up.length) h+=`<div class="calSecH">${ic('clock')}${E('upcoming')}</div>`+up.map(upRowHTML).join('');
  el.innerHTML=h; trimIn(el);
}
function renderList(){
  const el=q1('#calList'), tdy=today(), all=live().sort(cmpE);
  const late=all.filter(isLate), up=all.filter(e=>e.d>=tdy);
  let h='';
  if(late.length) h+=`<div class="calGH late"><b>${E('list_late')}</b><span>${escHtml(t('n_items',{n:late.length}))}</span></div>`+late.map(e=>cardHTML(e,true)).join('');
  let cur='';
  for(const e of up){
    if(e.d!==cur){ cur=e.d; const rw=relWord(e.d);
      h+=`<div class="calGH"><b>${escHtml(rw||md(e.d))}</b><span>${rw?escHtml(md(e.d)):''}</span></div>`; }
    h+=cardHTML(e,false);
  }
  if(!h) h=`<div class="calEmpty" style="margin-top:14px">${ic('cal','big')}<b>${E('list_empty_t')}</b><span>${E('list_empty_s')}</span></div>`;
  el.innerHTML=h; trimIn(el);
}
function renderDaySheet(){ if(!LAYERS.includes('day')) return; const b=q1('#calDayBody'); b.innerHTML=dayPaneHTML(sel); trimIn(b); }
function syncViewUI(){
  const app=q1('#calApp'); if(!app) return;
  app.classList.toggle('v-list',VIEW==='list');
  for(const b of app.querySelectorAll('.calSeg button')) b.classList.toggle('on',b.dataset.view===VIEW);
}
function refresh(){
  if(built&&LAYERS.includes('cal')){
    syncViewUI();
    if(VIEW==='month'){ renderGrid(); renderSum(); renderSide(); } else renderList();
    renderDaySheet();
  }
  renderHint();
}

/* ---------- 交易清單上的「下一筆交換」提示 ---------- */
function renderHint(){
  const h=q1('#calHint'); if(!h) return;
  const tdy=today(), lim=addDays(tdy,7), L=live().filter(e=>e.st==='plan').sort(cmpE);
  const late=L.filter(e=>e.d<tdy), next=L.find(e=>e.d>=tdy&&e.d<=lim);
  if(!late.length&&!next){ h.hidden=true; return; }
  injectCSS();
  const e=next||late[0], d=parse(e.d), p=e.pairs.find(x=>x.give.length||x.get.length);
  const when=relLabel(e.d)+(e.t?' '+fmtTime(e.t):''), who=e.who||t('friend');
  const top=next?`<em>${escHtml(when)}</em>${escHtml(t('sep')+t('hint_with',{who}))}`
                :`<em>${escHtml(t('hint_late_n',{n:late.length}))}</em>${escHtml(t('hint_late_s'))}`;
  const sub=next?(p
      ? p.give.slice(0,2).map(c=>tileHTML(c,'',true)).join('')+(p.get.length?`<svg class="ci" viewBox="0 0 24 24">${IC.swap}</svg>`+p.get.slice(0,2).map(c=>tileHTML(c,'',true)).join(''):'')
        +(e.pairs.length>1?`<span>${escHtml(t('sep')+t('hint_pairs',{n:e.pairs.length}))}</span>`:'')
      : escHtml(e.place||e.note||t('hint_view')))
    :escHtml(t('hint_late_sub'));
  h.innerHTML=`<span class="chD"><small>${escHtml(df({month:'short'}).format(d))}</small><b>${d.getDate()}</b></span>`
    +`<span class="chM"><span class="chT">${top}</span><span class="chS">${sub}</span></span>`
    +`<svg class="chG" viewBox="0 0 24 24" aria-hidden="true">${IC.chevR}</svg>`;
  h.setAttribute('aria-label', next?t('hint_aria',{when,who}):t('hint_late_n',{n:late.length})+t('hint_late_s'));
  h.classList.toggle('late',!next);
  h.onclick=()=>open(e.d);
  h.hidden=false; trimIn(h);
}

/* ---------- 標記完成 → 順便問要不要從清單拿掉 ---------- */
function listMatches(e){
  if(typeof LIST==='undefined'||!LIST) return {have:[],want:[],n:0};
  const kG=new Set(gives(e).map(keyOf)), kR=new Set(gets(e).map(keyOf));
  const have=LIST.have.filter(c=>kG.has(keyOf(c))), want=LIST.want.filter(c=>kR.has(keyOf(c)));
  return {have, want, n:have.length+want.length};
}
function afterDone(e){
  trk('cal_done');
  const m=listMatches(e);
  if(!m.n){ toast(t('done_ok')); return; }
  toast(t('done_rm',{n:m.n}), {label:t('rm_btn'), run(){
    undoableListEdit(t('rm_done',{n:m.n}), ()=>{
      LIST.have=LIST.have.filter(c=>!m.have.includes(c));
      LIST.want=LIST.want.filter(c=>!m.want.includes(c));
      drawLists(); render(); renderBase();
    }); }});
}
function toggleDone(id,btn){
  const old=DB[id]; if(!old||old.del) return;
  const e=clone(old), done=e.st!=='done';
  e.st=done?'done':'plan';
  if(btn&&!reduced()) btn.classList.add('pop');
  setTimeout(()=>{ put(e); if(done) afterDone(e); else toast(t('back_plan',{s:stName('plan')})); }, btn&&!reduced()?160:0);
}

/* ---------- 編輯一筆 ---------- */
let ED=null;   // {e: 草稿, isNew, dirty}
function whoOptions(){
  const m=new Map(); for(const e of live()) if(e.who) m.set(e.who, Math.max(m.get(e.who)||0, e.u||0));
  return [...m.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);
}
function openEditor(src, date, asCopy){
  const isNew=!src||!!asCopy;
  let e;
  if(!src) e={id:newId(), d:validDate(date)?date:(sel||today()), t:'', who:'', place:'', note:'', pairs:[{give:[],get:[]}], st:'plan', c:Date.now(), u:0};
  else{ e=clone(src); if(asCopy){ e.id=newId(); e.st='plan'; e.c=Date.now(); e.u=0; } }
  ED={e, isNew, dirty:!!asCopy};
  q1('#calEdTitle').textContent=t(asCopy?'ed_copy':(isNew?'ed_new':'ed_edit'));
  q1('#calEdWho').value=e.who; q1('#calEdPlace').value=e.place; q1('#calEdNote').value=e.note;
  q1('#calEdDel').hidden=isNew;
  syncWho(); syncWhen(); syncSt(); renderEdPairs();
  pushLayer('ed');
  q1('#calEdBody').scrollTop=0;
  if(isNew&&!asCopy&&fine()) setTimeout(()=>q1('#calEdWho').focus(),60);   // 手機不自動跳鍵盤
}
function syncWho(){
  if(!ED) return;
  q1('#calEdAv').innerHTML=avHTML(ED.e.who,'lg');
  const cur=ED.e.who.trim(), opts=whoOptions().filter(w=>w!==cur).slice(0,10), r=q1('#calEdRecent');
  r.innerHTML=opts.map(w=>`<button type="button" class="calChipW" data-act="who" data-w="${escHtml(w)}">${avHTML(w)}${escHtml(w)}</button>`).join('');
  r.hidden=!opts.length;
}
// 日期：今天／明天／後天／這個週六、週日；時間：常約的幾個整點
function dateChoices(){
  const tdy=today(), out=[0,1,2].map(n=>{ const d=addDays(tdy,n); return [relWord(d)||md(d),d]; }), dow=new Date().getDay();
  for(const d of [addDays(tdy,(6-dow+7)%7), addDays(tdy,(7-dow)%7)]) if(!out.some(x=>x[1]===d)) out.push([md(d),d]);
  return out;
}
const TIMES=['10:00','12:00','14:00','16:00','19:00','20:00','21:00'];
function syncWhen(){
  if(!ED) return;
  const e=ED.e, rw=relWord(e.d);
  q1('#calEdD').value=e.d; q1('#calEdT').value=e.t;
  q1('#calEdDTxt').textContent=md(e.d)+(rw?t('sep')+rw:'');
  q1('#calEdTTxt').textContent=e.t?fmtTime(e.t):t('add_time');
  q1('#calEdTP').classList.toggle('empty',!e.t);
  q1('#calEdDQ').innerHTML=dateChoices().map(([l,v])=>`<button type="button" class="calQ${v===e.d?' on':''}" data-act="qd" data-v="${v}">${escHtml(l)}</button>`).join('');
  q1('#calEdTQ').innerHTML=[['',t('no_time')],...TIMES.map(v=>[v,fmtTime(v)])].map(([v,l])=>`<button type="button" class="calQ${v===e.t?' on':''}" data-act="qt" data-v="${v}">${escHtml(l)}</button>`).join('');
  checkSp();
}
function syncSt(){ for(const b of q1('#calEdSt').children) b.classList.toggle('on', !!ED&&b.dataset.st===ED.e.st); }
function trayHTML(p,pi,side){
  return `<div class="calTrayE ${side}"><span class="hd">${E(side)}</span><div class="tiles">`
    +p[side].map((c,i)=>`<span class="calMonE" data-act="mon" data-p="${pi}" data-side="${side}" data-i="${i}" role="button" tabindex="0" aria-label="${escHtml(t('mon_set',{x:monLabel(c)}))}">`
      +tileHTML(c,'t56',true)+(c.note?`<small>${escHtml(c.note)}</small>`:'')+'</span>').join('')
    +`<button type="button" class="calAddT" data-act="pick" data-p="${pi}" data-side="${side}" aria-label="${E(side==='give'?'pk_give':'pk_get')}">${ic('plus')}</button></div></div>`;
}
function renderEdPairs(){
  if(!ED) return;
  const P=ED.e.pairs, box=q1('#calEdPairs');
  box.innerHTML=P.map((p,pi)=>{ const sp=spOf(p), auto=p.sp===undefined;
    return `<div class="calPair"><div class="calPairHd"><b>${escHtml(P.length>1?t('pair_n',{n:pi+1}):t('pair_one'))}</b>`
      +`<button type="button" class="calSpChip${sp?' on':''}" data-act="pairSp" data-p="${pi}" aria-pressed="${sp}" title="${E(auto?'sp_tip_auto':'sp_tip')}">${STAR_FILL}${E('sp')}${sp&&auto?`<small>${E('sp_auto')}</small>`:''}</button>`
      +(P.length>1?`<button type="button" class="calPairDel" data-act="pairDel" data-p="${pi}" aria-label="${escHtml(t('pair_del',{n:pi+1}))}">${ic('trash')}</button>`:'')
      +`</div><div class="calTrays">${trayHTML(p,pi,'give')}<span class="calSwapE">${ic('swap')}</span>${trayHTML(p,pi,'get')}</div></div>`; }).join('');
  trimIn(box); checkSp();
}
function checkSp(){
  const w=q1('#calEdSpWarn'), e=ED&&ED.e;
  if(!e){ w.hidden=true; return; }
  const mine=e.st==='cancel'||e.st==='noshow'?0:spCount(e), others=daySp(e.d,e.id), tot=mine+others;
  if(tot>1){ w.innerHTML=ic('alert')+`<span>${escHtml(t('ed_sp_warn',{n:tot, others:others?t('ed_sp_others',{n:others}):''}))}</span>`; w.hidden=false; }
  else w.hidden=true;
}
function saveEd(){
  if(!ED) return;
  const e=ED.e;
  e.who=e.who.trim(); e.place=e.place.trim(); e.note=e.note.trim();
  if(!validDate(e.d)){ toast(t('need_date')); return; }
  const hasMon=e.pairs.some(p=>p.give.length||p.get.length);
  if(!e.who&&!hasMon&&!e.note){ toast(t('need_any')); return; }
  if(hasMon) e.pairs=e.pairs.filter(p=>p.give.length||p.get.length);   // 空的組不存
  const old=DB[e.id], becameDone=e.st==='done'&&!(old&&!old.del&&old.st==='done'), isNew=ED.isNew;
  put(clone(e));
  const all=[...gives(e),...gets(e)];
  trk('cal_save',{new:isNew?1:0, pairs:e.pairs.length, give:gives(e).length, get:gets(e).length, sp:spCount(e), st:e.st, time:e.t?1:0,
    acc:all.reduce((n,c)=>n+((c.acc&&c.acc.length)||0),0), mnote:all.filter(c=>c.note).length, lang:lang()});
  sel=e.d; setView(e.d);
  ED.dirty=false; requestClose('ed'); refresh();
  if(becameDone) afterDone(e); else toast(t(isNew?'added':'saved'));
}

/* ---------- 單隻寶可夢的設定（備註、公母、球種、背卡、標記、配件） ---------- */
let MON=null;   // {p, side, i}
const monCard=()=>MON&&ED&&ED.e.pairs[MON.p]&&ED.e.pairs[MON.p][MON.side][MON.i];
function openMon(p,side,i){
  if(!ED||!ED.e.pairs[p]||!ED.e.pairs[p][side][i]) return;
  MON={p,side,i}; renderMon();
  q1('#calMonNote').value=monCard().note||'';
  pushLayer('mon');
}
function renderMon(){
  const c=monCard(); if(!c) return;
  const hd=q1('#calMonHd');
  hd.innerHTML=tileHTML(c,'t96',true)+`<div><b id="calMonT">${escHtml(c.item?nameOf(c.dex):monName(c))}</b>`
    +`<span>${escHtml(t(MON.side)+(ED.e.pairs.length>1?t('sep')+t('pair_n',{n:MON.p+1}):''))}</span></div>`;
  trimIn(hd);
  q1('#calMonPoke').hidden=!!c.item;
  if(c.item) return;
  q1('#calMonGn').innerHTML=[['','unset'],['male','male'],['female','female']].map(([k,l])=>
    `<button type="button" class="${(c.gender||'')===k?'on':''}" data-act="monGn" data-k="${k}">${k?gnIcon(k,'gn'+(k==='male'?' male':'')):''}${E(l)}</button>`).join('');
  q1('#calMonBall').innerHTML=`<button type="button" class="calBallB${c.ball?'':' on'}" data-act="monBall" data-k=""><span class="none"></span>${E('unset')}</button>`
    +BALLK.map(b=>`<button type="button" class="calBallB${c.ball===b?' on':''}" data-act="monBall" data-k="${b}"><img src="${attrUrl(ballSrc(b))}" alt="">${escHtml(ballName(b))}</button>`).join('');
  const bn=c.bg?bgName(c.bg)||t('bg_custom'):'';
  q1('#calMonBg').innerHTML=`<span class="th">${c.bg?`<img src="${attrUrl(thumbOf(c.bg))}" alt="" referrerpolicy="no-referrer">`:ic('image')}</span>`
    +`<span class="nm">${c.bg?escHtml(bn):E('bg_none')}<small>${E(c.bg?'bg_change_s':'bg_none_s')}</small></span>`
    +(c.bg?`<button type="button" class="calMiniB" data-act="monBgOff">${E('bg_off')}</button>`:'')
    +`<button type="button" class="calMiniB pri" data-act="monBg">${E(c.bg?'bg_change':'bg_pick')}</button>`;
  q1('#calMonBadge').innerHTML=BADGES().map(b=>{ const on=(c.badge||'')===(b.img||'');
    return `<button type="button" class="${on?'on':''}" data-act="monBadge" data-k="${b.k}">${b.img?`<img src="${attrUrl(cdn(b.img))}" alt="">`:''}${escHtml(b.tag?tagName(b.tag):t('none'))}</button>`; }).join('');
  const on=new Set(c.acc||[]);
  q1('#calAccGrid').innerHTML=ACC.map(a=>{ const it=accItem(a.k); if(!it) return '';
    return `<button type="button" class="calAccB${on.has(a.k)?' on':''}" data-act="accT" data-k="${a.k}" aria-pressed="${on.has(a.k)}">`
      +`<img src="${attrUrl(cdn(it.url))}" alt="">${escHtml(accName(a.k))}<span class="ok">${ic('check')}</span></button>`; }).join('');
}
const BADGES=()=>(typeof MIX_BADGES!=='undefined'&&MIX_BADGES)||[{k:'',img:null,tag:''}];
function monSet(fn){ const c=monCard(); if(!c) return; fn(c); ED.dirty=true; renderMon(); }
function toggleAcc(k){
  monSet(c=>{ const s=new Set(c.acc||[]);
    if(s.has(k)) s.delete(k); else{ if(s.size>=3){ toast(t('acc_max')); return; } s.add(k); }
    if(s.size) c.acc=[...s]; else delete c.acc; });
}

/* ---------- 選背卡（自由搭配） ---------- */
let BGREF=[];
function openBg(){ q1('#calBgQ').value=''; pushLayer('bg'); renderBgPick(); if(fine()) setTimeout(()=>q1('#calBgQ').focus(),60); }
function renderBgPick(){
  const c=monCard(); if(!c) return;
  const qs=SQ(q1('#calBgQ').value);
  const res=bgList().filter(b=>b&&b.image_url&&(!qs.length||qs.every(w=>hitBg(b.image_name,b.name,w,b.zh,b.aka,b.date))));
  BGREF=res.slice(0,BG_MAX);
  const cur=c.bg?bgFile(c.bg):'';
  let h=`<div class="calBgGrid"><button type="button" class="calBgCell${c.bg?'':' on'}" data-act="bgPick" data-i="-1"><span class="im none">${E('bg_no')}</span><span class="n">${E('bg_none')}</span></button>`
    +BGREF.map((b,i)=>`<button type="button" class="calBgCell${bgFile(b.image_url)===cur?' on':''}" data-act="bgPick" data-i="${i}" title="${escHtml(bgTitle(b))}">`
      +`<span class="im"><img src="${attrUrl(thumbOf(b.image_url))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span><span class="n">${escHtml(bgTitle(b))}</span></button>`).join('')+'</div>';
  if(!res.length) h=`<div class="calEmpty" style="margin-top:14px">${ic('search','big')}<b>${E('bg_none_t')}</b><span>${E('bg_none_s2')}</span></div>`;
  else if(res.length>BG_MAX) h+=`<p class="calPkMore">${escHtml(t('bg_more',{n:res.length-BG_MAX}))}</p>`;
  q1('#calBgBody').innerHTML=h;
}

/* ---------- 選寶可夢 ---------- */
let PK=null, PKREF=[];   // PK={p, side, tab, q, shiny, set}；PKREF = 目前格子對應的卡片
const setsAll=()=>(typeof SETS!=='undefined'&&SETS)||[];
function openPick(p,side){
  if(!ED||!ED.e.pairs[p]) return;
  const hasList=setsAll().some(s=>s.data&&(s.data.want.length||s.data.have.length));
  PK={p, side, tab:hasList?'list':'mon', q:'', shiny:false, set:(typeof activeSetId!=='undefined'&&activeSetId)||null};
  q1('#calPkT').textContent=t(side==='give'?'pk_give':'pk_get');
  q1('#calPkQ').value=''; q1('#calPkSh').classList.remove('on'); q1('#calPkSh').setAttribute('aria-pressed','false');
  pushLayer('pk'); renderPk();
}
const pkArr=()=>ED.e.pairs[PK.p][PK.side];
// 清單上同一隻可以有不同球種的好幾張 → 「我的清單」用含球種的 cardKey 分辨；其他分頁的格子本來就沒有球種
const pkKey=c=>{ try{ return PK&&PK.tab==='list'?cardKey(c):keyOf(c); }catch(e){ return keyOf(c); } };
const pkHas=c=>{ const k=pkKey(c); return pkArr().some(x=>pkKey(x)===k); };
function pkToggle(c){
  const a=pkArr(), k=pkKey(c), i=a.findIndex(x=>pkKey(x)===k);
  if(i>=0) a.splice(i,1);
  else{ if(a.length>=MAXMON){ toast(t('mon_max',{n:MAXMON})); return null; } const n=normCard(c); if(!n) return null; a.push(n); }
  ED.dirty=true; return i<0;
}
const LUCKY_URL=()=>{ const it=accItem('lucky'); return it&&it.url; };
function pkCellHTML(c,i){
  const on=pkHas(c);
  return `<div class="cell${on?' added':''}" data-i="${i}" title="${escHtml(monLabel(c))}">`
    +(c.bg?`<img class="cbg" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${attrUrl(thumbOf(c.bg))}" alt="">`:'')
    +`<img class="m${c.bg?'':' big'}" data-trim="${c.bg?'b':'n'}" crossorigin="anonymous" loading="lazy" decoding="async" src="${attrUrl(thumbOf(dispUrl(c.url)))}" alt="" draggable="false">`
    +(c.badge?`<img class="bd" src="${attrUrl(cdn(c.badge))}" alt="">`:'')
    +(c.shiny?SHINY_SVG:'')
    +(c.ball&&BALLK.includes(c.ball)?`<img class="pkBall" src="${attrUrl(ballSrc(c.ball))}" alt="">`:'')
    +(c.gender==='male'||c.gender==='female'?gnIcon(c.gender,'gn'+(c.gender==='male'?' male':'')):'')
    +(c.note?`<span class="pkNote">${escHtml(c.note)}</span>`:'')
    +(on?`<span class="pkOk">${ic('check')}</span>`:'')+'</div>';
}
function renderPk(){
  if(!PK) return;
  for(const b of q1('#calPkSeg').children) b.classList.toggle('on', b.dataset.tab===PK.tab);
  q1('#calPkTools').hidden=PK.tab==='list';
  PKREF=[]; let h='';
  const lk=LUCKY_URL();
  const grid=list=>{ const s=PKREF.length; PKREF.push(...list);
    return '<div class="calPkGrid">'+list.map((c,i)=>pkCellHTML(c,s+i)).join('')+'</div>'; };
  if(PK.tab==='list'){
    const sets=setsAll(), cur=sets.find(s=>s.id===PK.set)||sets[0];
    if(sets.length>1) h+='<div class="calSets">'+sets.map(s=>`<button type="button" class="calQ${s===cur?' on':''}" data-act="pkSet" data-id="${escHtml(s.id)}">`
      +`${escHtml(s.name||t('list_name'))}<span>${((s.data&&s.data.want.length)||0)+((s.data&&s.data.have.length)||0)}</span></button>`).join('')+'</div>';
    const data=(cur&&cur.data)||LIST||{want:[],have:[]};
    const order=PK.side==='give'?['have','want']:['want','have'];
    for(const k of order){ const a=(data[k]||[]).filter(c=>c&&c.url!==lk);
      h+=`<div class="calPkH">${escHtml(trx(k,k))} (${a.length})</div>`+(a.length?grid(a):`<div class="calNone" style="padding:2px">${E('side_empty')}</div>`); }
    h+=`<p class="calPkMore">${escHtml(t('pk_list_tip',{tab:t('tab_mon')}))}</p>`;
  }else{
    const qs=SQ(PK.q), bg=PK.tab==='bg';
    const res=(bg?BGCOMBOS:THUMBS).filter(c=>{
      if(c.url===lk) return false;                       // 亮晶晶首飾改成「套在寶可夢上」的配件
      if(PK.shiny&&!c.shiny) return false;
      if(!qs.length) return true;
      return qs.every(w=>hitMon(c,w)||(bg&&hitBg(c.bgname,c.bgtitle,w,c.bgzh,c.bgaka,c.bgdate)));
    });
    if(!res.length) h=`<div class="calEmpty" style="margin-top:14px">${ic('search','big')}<b>${E('pk_none_t')}</b><span>${E('pk_none_s')}</span></div>`;
    else{ h='<div style="height:10px"></div>'+grid(res.slice(0,PK_MAX));
      if(res.length>PK_MAX) h+=`<p class="calPkMore">${escHtml(t('pk_more',{n:res.length-PK_MAX}))}</p>`; }
  }
  const body=q1('#calPkBody'); body.innerHTML=h; trimIn(body);
  renderPkTray();
}
function paintPkCell(cell,on){
  cell.classList.toggle('added',on);
  const ok=cell.querySelector('.pkOk');
  if(on&&!ok) cell.insertAdjacentHTML('beforeend',`<span class="pkOk">${ic('check')}</span>`); else if(!on&&ok) ok.remove();
}
function renderPkTray(){
  if(!PK||!ED) return;
  const a=pkArr(), tr_=q1('#calPkTray');
  tr_.innerHTML=a.length
    ? `<span class="lab">${escHtml(t('pk_sel',{n:a.length}))}</span>`+a.map((c,i)=>tileHTML(c,'t56').replace('<span class="calTile','<span data-act="pkRm" data-i="'+i+'" role="button" aria-label="'+E('rm')+'" class="calTile').replace(/<\/span>$/,`<span class="x">${ic('x')}</span></span>`)).join('')
    : `<span class="lab">${E('pk_tray_empty')}</span>`;
  trimIn(tr_);
  q1('#calPkDone').textContent=a.length?t('done_n',{n:a.length}):t('done');
}
/* 拖曳多選：按住一格往旁邊滑，起點到手指所在的格子之間全部設成同一個狀態（跟交易清單的選取網格同一套手感）。
   上下滑還是捲動；滑到上下邊緣會自動捲。 */
function setupPkDrag(){
  const sc=q1('#calPkBody');
  let mode='idle', sx=0, sy=0, start=null, startIdx=-1, val=true, dMin=-1, dMax=-1, cells=[], lastX=0, lastY=0, raf=0, v=0;
  const base=new Map();
  const cardOf=cell=>PKREF[+cell.dataset.i];
  const setTo=(i,on)=>{ const cell=cells[i]; if(!cell) return; const c=cardOf(cell); if(!c) return;
    if(!base.has(i)) base.set(i,pkHas(c));
    if(pkHas(c)!==on&&pkToggle(c)===null) return;
    paintPkCell(cell,pkHas(c)); };
  const restore=i=>{ if(base.has(i)) setTo(i,base.get(i)); };
  function updateTo(x,y){
    const el=document.elementFromPoint(x,y), cell=el&&el.closest('.calPkGrid .cell'); if(!cell) return;
    const idx=cells.indexOf(cell); if(idx<0) return;
    const nMin=Math.min(startIdx,idx), nMax=Math.max(startIdx,idx);
    for(let i=dMin;i<nMin;i++) restore(i);
    for(let i=nMax+1;i<=dMax;i++) restore(i);
    for(let i=nMin;i<=nMax;i++) setTo(i,val);
    dMin=nMin; dMax=nMax; renderPkTray();
  }
  function autoStep(){
    raf=0; if(mode!=='select'||!v) return;
    const before=sc.scrollTop; sc.scrollTop=Math.max(0,Math.min(sc.scrollHeight-sc.clientHeight,before+v));
    if(sc.scrollTop===before) return;
    updateTo(lastX,lastY); raf=requestAnimationFrame(autoStep);
  }
  function edge(y){
    const r=sc.getBoundingClientRect(), EG=64, M=16;
    v=y<r.top+EG?-Math.ceil((r.top+EG-y)/EG*M):y>r.bottom-EG?Math.ceil((y-(r.bottom-EG))/EG*M):0;
    if(v&&!raf) raf=requestAnimationFrame(autoStep);
  }
  function end(){ if(raf){ cancelAnimationFrame(raf); raf=0; } v=0; mode='idle'; start=null; base.clear(); dMin=dMax=-1; }
  sc.addEventListener('pointerdown',e=>{
    const cell=e.target.closest('.calPkGrid .cell'); if(!cell||!PK) return;
    if(e.pointerType==='mouse'&&e.button!==0) return;
    cells=[...sc.querySelectorAll('.calPkGrid .cell')];
    mode='pending'; sx=e.clientX; sy=e.clientY; start=cell; startIdx=cells.indexOf(cell);
  });
  sc.addEventListener('pointermove',e=>{
    if(mode==='idle'||mode==='scroll') return;
    const dx=e.clientX-sx, dy=e.clientY-sy;
    if(mode==='pending'){
      if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)){
        mode='select'; try{ sc.setPointerCapture(e.pointerId); }catch(_){}
        const c=cardOf(start); val=!(c&&pkHas(c)); dMin=dMax=startIdx; setTo(startIdx,val); renderPkTray();
      }else if(Math.abs(dy)>12) mode='scroll';
      return;
    }
    if(e.cancelable) e.preventDefault();
    lastX=e.clientX; lastY=e.clientY; updateTo(lastX,lastY); edge(lastY);
  });
  sc.addEventListener('pointerup',()=>{
    if(mode==='pending'&&start){ const c=cardOf(start); if(c){ const on=pkToggle(c); if(on!==null){ paintPkCell(start,on); renderPkTray(); } } }
    end();
  });
  sc.addEventListener('pointercancel',end);
}

/* ---------- 更多動作：編輯 / 複製 / 行事曆 / 刪除 ---------- */
let ACT=null;   // 那一筆的 id
function openAct(id){
  const e=DB[id]; if(!e||e.del) return; ACT=id;
  q1('#calActAv').innerHTML=avHTML(e.who);
  q1('#calActT').textContent=e.who||t('no_who');
  q1('#calActS').textContent=relLabel(e.d)+(e.t?' '+fmtTime(e.t):'')+(e.place?t('sep')+e.place:'');
  q1('#calActIab').hidden=!(typeof IAB!=='undefined'&&IAB);
  pushLayer('act');
}
/* ---------- 全部加到行事曆（一個 .ics 檔放很多筆） ---------- */
const expUp=()=>live().filter(e=>e.st==='plan'&&e.d>=today()).sort(cmpE);
function openExp(){
  const up=expUp(), mo=monthEntries();
  q1('#calExpActs').innerHTML=
     `<button type="button" class="calAct" data-act="expUp"${up.length?'':' disabled'}>${ic('down')}<span>${escHtml(t('exp_up',{n:up.length}))}<small>${escHtml(t('exp_up_s',{s:stName('plan')}))}</small></span></button>`
    +`<button type="button" class="calAct" data-act="expMonth"${mo.length?'':' disabled'}>${ic('down')}<span>${escHtml(t('exp_month',{month:monthName(view.y,view.m),n:mo.length}))}<small>${E('exp_month_s')}</small></span></button>`
    // 電腦版：Google 日曆沒辦法用網址一次加很多筆，只能到設定裡匯入 → 給一顆直接打開匯入頁的鈕（手機版 Google 日曆沒有匯入功能，不放）
    +(mobileOS()?'':`<a class="calAct" id="calExpG" data-act="expG" href="${GCAL_IMPORT}" target="_blank" rel="noopener">${ic('cal')}<span>${E('exp_gcal')}<small>${E('exp_gcal_s')}</small></span></a>`);
  q1('#calExpDone').hidden=true;
  q1('#calExpIab').hidden=!(typeof IAB!=='undefined'&&IAB);
  pushLayer('exp');
}
function downloadIcs(list,name){
  if(!list.length){ toast(t('exp_none')); return false; }
  saveBlob(new Blob([icsOf(list)],{type:'text/calendar;charset=utf-8'}), name);
  return true;
}
// 手機：下載完就關（iPhone 會直接問要不要加入）；電腦：留著面板，標出「已下載」並把 Google 匯入鈕亮起來，下一步就在眼前
function afterExp(name){
  if(mobileOS()){ requestClose('exp'); return; }
  const d=q1('#calExpDone'); d.innerHTML=ic('check')+'<span>'+escHtml(t('exp_done',{f:name}))+'</span>'; d.hidden=false;
  const g=q1('#calExpG'); if(g) g.classList.add('hl');
}
const evTitle=e=>e.who?t('ev_title_w',{who:e.who}):t('ev_title');
function evText(e){
  const P=e.pairs.filter(p=>p.give.length||p.get.length);
  const L=P.map((p,i)=>(P.length>1?t('ev_pair',{n:i+1}):'')+t('give')+' '+(p.give.map(monLabel).join(', ')||'—')+' ⇄ '+t('get')+' '+(p.get.map(monLabel).join(', ')||'—')+(spOf(p)?' ('+t('sp')+')':''));
  if(e.note) L.push(t('ev_note')+e.note);
  L.push(t('ev_foot'));
  return L.join('\n');
}
const stamp=d=>d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'T'+pad2(d.getHours())+pad2(d.getMinutes())+'00';
function span(e){   // 有時間 → 30 分鐘；沒時間 → 整天
  if(!e.t) return {allDay:true, a:e.d.replace(/-/g,''), b:addDays(e.d,1).replace(/-/g,'')};
  const p=e.t.split(':').map(Number), s=parse(e.d); s.setHours(p[0],p[1],0,0);
  return {allDay:false, a:stamp(s), b:stamp(new Date(s.getTime()+30*60000))};
}
function gcalUrl(e){
  const r=span(e), p=new URLSearchParams({action:'TEMPLATE', text:evTitle(e), dates:r.a+'/'+r.b, details:evText(e)});
  if(e.place) p.set('location',e.place);
  return 'https://calendar.google.com/calendar/render?'+p.toString();
}
const icsEsc=s=>String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
function fold(line){   // RFC 5545:一行最多 75 bytes,續行以空白開頭(中文一個字 3 bytes,不能從字中間切)
  const enc=new TextEncoder(), parts=[]; let cur='', n=0, lim=75;
  for(const ch of line){ const b=enc.encode(ch).length;
    if(n+b>lim){ parts.push(cur); cur=''; n=0; lim=74; } cur+=ch; n+=b; }
  parts.push(cur); return parts.join('\r\n ');
}
// 一筆或很多筆都放進同一個 VCALENDAR；UID 固定 = 那一筆的 id，重複匯入時行事曆會更新同一個活動
function icsOf(list){
  if(!Array.isArray(list)) list=[list];
  const now=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PogoKit//Trade Calendar//'+lang().toUpperCase(),'CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  for(const e of list){
    const r=span(e);
    L.push('BEGIN:VEVENT','UID:'+e.id+'@pogokit.com','DTSTAMP:'+now);
    if(r.allDay) L.push('DTSTART;VALUE=DATE:'+r.a,'DTEND;VALUE=DATE:'+r.b);
    else L.push('DTSTART:'+r.a,'DTEND:'+r.b);   // 不帶時區 = 當地時間(約在哪裡見面就是那裡的時間)
    L.push('SUMMARY:'+icsEsc(evTitle(e)),'DESCRIPTION:'+icsEsc(evText(e)));
    if(e.place) L.push('LOCATION:'+icsEsc(e.place));
    L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc(evTitle(e)),r.allDay?'TRIGGER:PT9H':'TRIGGER:-PT30M','END:VALARM','END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n')+'\r\n';
}

/* ---------- 點日期 ---------- */
function dayTap(d){
  const has=(byDate()[d]||[]).length;
  if(isWide()){ if(d===sel){ openEditor(null,d); return; } sel=d; const dt=parse(d); if(dt.getMonth()!==view.m||dt.getFullYear()!==view.y) setView(d); refresh(); return; }
  sel=d; const dt=parse(d); if(dt.getMonth()!==view.m||dt.getFullYear()!==view.y) setView(d);
  refresh();
  if(has){ pushLayer('day'); renderDaySheet(); }            // 有交換 → 下方滑出當天的卡片
  else openEditor(null,d);                                  // 空的日子 → 直接新增
}

/* ---------- 事件（全部用委派，畫面重畫也不用重綁） ---------- */
let wired=false;
function wire(){
  // 骨架換語言時會重建，但 document 上的委派只綁一次
  if(!wired){ wired=true;
    document.addEventListener('click',onClick);
    document.addEventListener('keydown',ev=>{
      if((ev.key==='Enter'||ev.key===' ')&&ev.target.matches&&ev.target.matches('.calUI .calCard,.calUI [data-act=mon]')){ ev.preventDefault(); ev.target.click(); } });
    let rT=null; window.addEventListener('resize',()=>{ clearTimeout(rT); rT=setTimeout(()=>{ if(LAYERS.includes('cal')) refresh(); },150); });
  }
  // 點遮罩空白處關掉（編輯面板不這樣關，免得手滑）
  for(const n of ['cal','day','act','exp','pk','mon','bg']) closeOnBackdrop(q1(MASK[n]),()=>requestClose(n));
  setupPkDrag();
  q1('#calPkSeg').addEventListener('click',ev=>{ const b=ev.target.closest('[data-tab]'); if(!b||!PK) return; PK.tab=b.dataset.tab; renderPk();
    if(PK.tab!=='list'&&fine()) q1('#calPkQ').focus(); });
  let qT=null, bT=null;
  q1('#calPkQ').addEventListener('input',ev=>{ if(!PK) return; PK.q=ev.target.value; clearTimeout(qT); qT=setTimeout(renderPk,120); });
  q1('#calBgQ').addEventListener('input',()=>{ clearTimeout(bT); bT=setTimeout(renderBgPick,120); });
  const bind=(s,k,after)=>q1(s).addEventListener('input',ev=>{ if(!ED) return; ED.e[k]=ev.target.value; ED.dirty=true; if(after) after(); });
  bind('#calEdWho','who',syncWho); bind('#calEdPlace','place'); bind('#calEdNote','note');
  // 日期、時間：透明的輸入框蓋在按鈕上；電腦版點了直接叫出選擇器
  for(const [s,k] of [['#calEdD','d'],['#calEdT','t']]){
    const inp=q1(s);
    const upd=()=>{ if(!ED) return; const v=inp.value; if(k==='d'&&!validDate(v)) return; ED.e[k]=v; ED.dirty=true; syncWhen(); };
    inp.addEventListener('input',upd); inp.addEventListener('change',upd);
    inp.addEventListener('click',()=>{ try{ if(inp.showPicker) inp.showPicker(); }catch(e){} });
  }
  q1('#calEdSt').addEventListener('click',ev=>{ const b=ev.target.closest('[data-st]'); if(!b||!ED) return; ED.e.st=b.dataset.st; ED.dirty=true; syncSt(); checkSp(); });
  q1('#calMonNote').addEventListener('input',ev=>{ const c=monCard(); if(!c) return; const v=ev.target.value.trim().slice(0,40); if(v) c.note=v; else delete c.note; ED.dirty=true; });
  for(const s of ['#calEdWho','#calEdPlace','#calMonNote']) q1(s).addEventListener('keydown',ev=>{ if(ev.key==='Enter'&&!ev.isComposing){ ev.preventDefault(); ev.target.blur(); } });
  // 手機：在月曆上左右滑換月份
  const grid=q1('#calGrid'); let sx=null, sy=0;
  grid.addEventListener('touchstart',e=>{ const tt=e.touches[0]; sx=tt.clientX; sy=tt.clientY; },{passive:true});
  grid.addEventListener('touchend',e=>{ if(sx==null) return; const tt=e.changedTouches[0], dx=tt.clientX-sx, dy=tt.clientY-sy; sx=null;
    if(Math.abs(dx)>60&&Math.abs(dy)<45){ moveMonth(dx<0?1:-1); } },{passive:true});
}
function onClick(ev){
  const root=ev.target.closest('.calUI'); if(!root) return;
  const a=ev.target.closest('[data-act]');
  if(!a){ const v=ev.target.closest('[data-view]'); if(v){ VIEW=v.dataset.view; try{ localStorage.setItem(LS_VIEW,VIEW); }catch(e){} trk('cal_view',{v:VIEW}); refresh(); } return; }
  const act=a.dataset.act, card=a.closest('.calCard'), id=card&&card.dataset.id, pi=+a.dataset.p;
  switch(act){
    case 'close': requestClose('cal'); break;
    case 'exp': openExp(); break;
    case 'expUp': { const L=expUp(), f='pogokit-trades.ics'; if(downloadIcs(L,f)){ trk('cal_ics',{kind:'all',n:L.length}); afterExp(f); } break; }
    case 'expMonth': { const L=monthEntries(), f='pogokit-trades-'+view.y+'-'+pad2(view.m+1)+'.ics'; if(downloadIcs(L,f)){ trk('cal_ics',{kind:'month',n:L.length}); afterExp(f); } break; }
    case 'expG': trk('cal_ics',{kind:'gimport'}); break;   // 連結本身會開新分頁
    case 'prev': moveMonth(-1); break;
    case 'next': moveMonth(1); break;
    case 'today': sel=today(); setView(sel); refresh(); break;
    case 'add': openEditor(null, a.dataset.d||sel); break;
    case 'day': dayTap(a.dataset.d); break;
    case 'goto': sel=a.dataset.d; setView(sel); refresh(); break;
    case 'chk': ev.stopPropagation(); if(id) toggleDone(id,a); break;
    case 'more': ev.stopPropagation(); if(id) openAct(id); break;
    case 'card': if(id&&DB[id]&&!DB[id].del) openEditor(DB[id]); break;
    // 編輯
    case 'edCancel': requestClose('ed'); break;
    case 'edSave': saveEd(); break;
    case 'edDel': if(ED&&!ED.isNew){ const did=ED.e.id; ED.dirty=false; requestClose('ed'); removeEntry(did); } break;
    case 'who': if(ED){ ED.e.who=a.dataset.w; q1('#calEdWho').value=ED.e.who; ED.dirty=true; syncWho(); } break;
    case 'qd': if(ED){ ED.e.d=a.dataset.v; ED.dirty=true; syncWhen(); } break;
    case 'qt': if(ED){ ED.e.t=a.dataset.v; ED.dirty=true; syncWhen(); } break;
    case 'pick': openPick(pi,a.dataset.side); break;
    case 'mon': openMon(pi,a.dataset.side,+a.dataset.i); break;
    case 'pairAdd': if(ED){ if(ED.e.pairs.length>=MAXPAIR){ toast(t('pair_max',{n:MAXPAIR})); break; }
      ED.e.pairs.push({give:[],get:[]}); ED.dirty=true; renderEdPairs();
      const last=q1('#calEdPairs').lastElementChild; if(last) last.scrollIntoView({behavior:reduced()?'auto':'smooth',block:'nearest'}); } break;
    case 'pairDel': if(ED&&ED.e.pairs[pi]){ const p=ED.e.pairs[pi], del=()=>{ ED.e.pairs.splice(pi,1); ED.dirty=true; renderEdPairs(); };
      if(p.give.length||p.get.length) armConfirm(a,E('pair_del2'),del); else del(); } break;
    case 'pairSp': if(ED&&ED.e.pairs[pi]){ const p=ED.e.pairs[pi]; p.sp=!spOf(p); ED.dirty=true; renderEdPairs(); } break;
    // 單隻寶可夢
    case 'monGn': monSet(c=>{ if(a.dataset.k) c.gender=a.dataset.k; else delete c.gender; }); break;
    case 'monBall': monSet(c=>{ if(a.dataset.k) c.ball=a.dataset.k; else delete c.ball; }); break;
    case 'monBadge': monSet(c=>{ const b=BADGES().find(x=>x.k===a.dataset.k)||{};
      if(b.img){ c.badge=b.img; c.tag=b.tag; } else { delete c.badge; delete c.tag; } }); break;
    case 'monBg': openBg(); break;
    case 'monBgOff': monSet(c=>{ delete c.bg; }); break;
    case 'accT': toggleAcc(a.dataset.k); break;
    case 'monDone': requestClose('mon'); break;
    case 'monDel': armConfirm(a, ic('trash')+E('mon_rm2'), ()=>{ if(MON&&ED){ ED.e.pairs[MON.p][MON.side].splice(MON.i,1); ED.dirty=true; requestClose('mon'); } }); break;
    // 背卡
    case 'bgCancel': requestClose('bg'); break;
    case 'bgPick': { const i=+a.dataset.i, b=BGREF[i];
      monSet(c=>{ if(i<0||!b) delete c.bg; else c.bg=b.image_url; });
      requestClose('bg'); break; }
    // 選寶可夢
    case 'pkDone': requestClose('pk'); break;
    case 'pkSet': if(PK){ PK.set=a.dataset.id; renderPk(); } break;
    case 'pkShiny': if(PK){ PK.shiny=!PK.shiny; a.classList.toggle('on',PK.shiny); a.setAttribute('aria-pressed',PK.shiny); renderPk(); } break;
    case 'pkRm': if(PK&&ED){ pkArr().splice(+a.dataset.i,1); ED.dirty=true; renderPk(); } break;
    // 更多動作
    case 'aEdit': { const e=DB[ACT]; closeThen('act',()=>{ if(e) openEditor(e); }); break; }
    case 'aCopy': { const e=DB[ACT]; closeThen('act',()=>{ if(e) openEditor(e,null,true); }); break; }
    case 'aGcal': { const e=DB[ACT]; if(e){ window.open(gcalUrl(e),'_blank','noopener'); trk('cal_ics',{kind:'google'}); } requestClose('act'); break; }
    case 'aIcs': { const e=DB[ACT]; if(e){ downloadIcs([e],'pogokit-trade-'+e.d+'.ics'); trk('cal_ics',{kind:'ics'}); } requestClose('act'); break; }
    case 'aDel': { const did=ACT; requestClose('act'); if(did) removeEntry(did); break; }
  }
}

/* ---------- 對外 ---------- */
function open(date){
  build();
  sel=validDate(date)?date:(sel||today()); setView(sel);
  if(date&&VIEW==='list') VIEW='month';                    // 從提示點進來 → 直接看那一天
  if(!LAYERS.includes('cal')) pushLayer('cal');
  refresh(); syncNow(); trk('cal_open',{n:live().length,lang:lang()});
}
// 另一個分頁改了 → 跟著更新
window.addEventListener('storage',e=>{ if(e.key===LS){ load(); refresh(); } });

// 編輯到一半離開的確認（confirm 對話框）也要多語言
for(const [k,v] of Object.entries({zh:'這筆還沒儲存，確定要放棄修改嗎？',en:'This trade isn’t saved yet. Discard your changes?',ja:'まだ保存していません。変更を破棄しますか？',
  ko:'아직 저장하지 않았습니다. 변경 내용을 버릴까요?',fr:'Cet échange n’est pas encore enregistré. Abandonner les modifications ?',
  de:'Dieser Tausch ist noch nicht gespeichert. Änderungen verwerfen?',es:'Este intercambio aún no se ha guardado. ¿Descartar los cambios?'})) L10N[k].ed_leave=v;

load(); setSync(authUid()&&cloud()?'sync':'local');
window.TLCal={
  open, renderHint, relang,
  onAuth(){ if(authUid()) syncNow(); else setSync('local'); renderHint(); },
  _dbg:{get DB(){ return DB; }, icsOf, gcalUrl, norm, spOf, t}   // 測試用
};
renderHint();
if(authUid()) syncNow();
})();
