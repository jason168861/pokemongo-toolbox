# 寶可夢 GO 交易清單產生器

瀏覽所有寶可夢組合(異色 / 型態 / 造型 / 公母 / 極巨化 / 超極巨化 / 活動背卡),
分成「想要」與「可換」兩欄,匯出成一張可分享的圖片(38 種底圖樣式)。支援 7 種語言。

## 檔案
- `index.html` — 前端(優先讀 `data/*.local.json`;沒有才退回遠端網址)
- `alias-editor.html` — 搜尋別名的建檔介面(產出 `data/aliases.json`,見下方「搜尋別名」)
- `gen_special_forms.py` + `data/special_forms.json` — 特殊型態(至尊 / 黃昏岩狗狗)的顯示素材與設定(見下方「特殊型態」)
- `calendar.js` — 交換日程(日曆),第一次用到才載入(見下方「交換日程」)
- `price-editor.html` + `price-query.js` — 查價搜尋字的規則編輯器與共用組字邏輯(產出 `data/price_search.json`,見下方「查價」)
- `build_data.py` — 重建來源資料
- `fetch_assets.py` — 把用到的圖存到 `assets/`,並產出 `*.local.json`(本機路徑版)
- `preview.py` — 本機預覽(關快取,改完重新整理就生效)
- `data/` — 資料 JSON
- `assets/img/` — 寶可夢 sprite(`pm*` 來自 PokeMiners、`wiki_*` 見下方「造型」說明)
- `assets/bg/` — 背卡圖
- `assets/badge_*.png` — 極巨化 / 超極巨化徽章
- `assets/type/`、`assets/team/` — 匯出圖樣式用的官方屬性徽章 / 屬性場景 / 隊徽

## 需求
```bash
pip install cloudscraper Pillow
```

## 本機預覽
```bash
python preview.py          # 自動開 http://127.0.0.1:8797
python preview.py --lan    # 同網段的手機也能連
python preview.py -p 9000  # 換埠號
```
改完 `index.html` 或 `data/*.json` 直接重新整理即可 —— `preview.py` 一律送 `no-store`,
不會像 `python -m http.server` 那樣吃到瀏覽器快取。

## 更新流程(有新活動 / 新寶可夢時)
```bash
python update.py            # pull pogo_assets → build_data → fetch_assets
python update.py --commit   # 跑完順便 commit / push
```
拆開跑也可以:
```bash
cd /path/to/pogo_assets && git pull   # 1) sprite 與各語言名稱來源
python build_data.py                  # 2) 重建 data/*.json
python fetch_assets.py                # 3) 下載圖片 + 產生縮圖
python preview.py                     # 4) 本機確認後再 commit
```
`build_data.py` 需要 `POGO_ASSETS` 指到本機的 pogo_assets clone
(預設與 repo 同層,或設環境變數覆寫)。clone 要追 [JabLuszko/pogo_assets](https://github.com/JabLuszko/pogo_assets)
(PokeMiners 的 fork,新圖先進這裡;上游從 2026-10 起沒再合併),`build_data.py` 的下載網址也是這一份:
```bash
git clone https://github.com/JabLuszko/pogo_assets.git
# 既有的 PokeMiners clone 改追 fork:
git remote add jabluszko https://github.com/JabLuszko/pogo_assets.git
git fetch jabluszko && git reset --hard jabluszko/master && git branch -u jabluszko/master
```
實際只會用到兩個子目錄:
`Images/Pokemon - 256x256/Addressable Assets` 與 `Texts/Latest APK/JSON`。

## 搜尋別名

搜尋框比對的是**七種語言的官方名稱**,但社群講的常常是別的詞:舊譯名(乘龍 / 3D龍 / 比雕)、
造型俗稱(萬聖節、聖誕)、背卡的中文地名(台南、寶可夢中心)、一次要看一整組(三神鳥、關東御三家)。
這些對照表放在 `data/aliases.json`,搜尋時與官方名稱一起比對;檔案不存在就靜默跳過,搜尋退回原本行為。

因為是子字串比對,**簡稱不必建檔** —— 打「班」本來就找得到「班基拉斯」。
要建的只有「字面上完全對不到」的詞。

```jsonc
{"kind":"mon", "terms":["乘龍"],   "targets":["131"],              "note":"舊譯名"}
{"kind":"form","terms":["萬聖節"], "targets":["HALLOWEEN_2017", …]}          // 型態 / 造型代碼
{"kind":"bg",  "terms":["台南"],   "targets":["GO Tainan background.png", …]} // 背卡 image_name
```

一個 `terms` 可以配多個 `targets`(= 群組別名),一筆一行方便看 git diff。
三個搜尋框(選取網格、自由搭配的寶可夢與背卡)走的是同一套比對。

### 建檔介面

```bash
python preview.py       # → http://127.0.0.1:8797/alias-editor.html
```

左邊照「寶可夢 / 型態造型 / 背卡」三個分頁挑目標(有圖、可搜尋、可複選),右邊打別名按 Enter 就建好。
選多個目標再加詞就是群組別名。另外兩個分頁:**別名總表**可直接改詞/備註、刪整組、合併重複;
**測試搜尋**用與 `index.html` 相同的邏輯,打一個詞立刻看會篩出什麼,建完馬上驗收。

按「儲存」會 POST 回 `preview.py`,直接覆寫 `data/aliases.json`(舊檔留成 `.bak`)。
`preview.py` 只接受本機來的請求、只准寫這一個檔、JSON 壞掉就不寫。
用 `file://` 開或在線上開時寫不了檔,會自動退回「下載檔案」讓你自己覆蓋。
編到一半沒存會留在 localStorage,下次開自動問要不要接著編;<kbd>Ctrl</kbd>+<kbd>Z</kbd> 復原、<kbd>Ctrl</kbd>+<kbd>S</kbd> 儲存。

`build_data.py` / `fetch_assets.py` **不會碰** `aliases.json` —— 它是純手工維護的,更新資料不會蓋掉。

### 只用來「你是不是要找」的猜測詞

`data/suggest.json` 放的是**推測**的寫法(俗稱、太短規則猜不到的詞,例如「黑烈」→ 烈空坐)。
搜尋 0 筆時才拿來猜,建議顯示那隻寶可夢在目前語言的名字;不會直接出現在搜尋結果。
交易清單與 `/backgrounds/` 都會讀。同音字、拼法差一點的不用建 —— `js/zh-search.js` 本來就會猜
(中文同音與模糊音、日文濁音、韓文發音相同的母音)。

```jsonc
{"terms":["黑烈","黑烈空"],"dex":"384","note":"異色烈空坐的俗稱（推測）"}
```

**不要放進 `aliases.json`**:alias-editor 存檔時只留 kind/terms/targets/note,會把它變成一般別名。
要找新的猜測詞,看 GA4 的 `search_no_result`(參數 term)。

## 背卡資料的人工修正

兩個 wiki 的資料會有錯(列錯寶可夢、漏掉組合、造型對不到圖、同一張卡被兩邊各收一次)。
但 `build_data.py` 每次都把 `data/backgrounds.json` **整份重寫**,直接改產出檔的話,
下一次 `update.py` 就沒了 —— 所以修正寫在獨立的 `data/bg_overrides.json`,重建時在最後套上去
(跟 `aliases.json` 一樣不會被重建碰到)。

### 修改流程

```bash
python preview.py          # 1) 開 http://127.0.0.1:8797/bg-editor.html 改,按「儲存」
python build_data.py       # 2) 重新套用修正(會重抓 wiki,需要 cloudscraper)
python fetch_assets.py     # 3) 補圖 + 產出 .local.json
python preview.py          # 4) 開 index.html 確認實際效果
git add trade-list/data trade-list/assets && git commit && git push
```

⚠ **只按「儲存」網站不會變** —— 那只寫了 `bg_overrides.json`,要跑完 2、3 才會反映到
`backgrounds.json`。`python update.py` 會一次做完 2、3(順便 pull pogo_assets)。

改完看健檢那行確認有生效:

```
[健檢] 人工修正(bg_overrides.json):刪 11 / 改 164 / 加 2 / 整張卡 0
```

對不到目標的會逐筆印出來(來源改了、或條目已被上游修好),**不會靜靜失效**。

### 三個檔的關係

| 檔案 | 誰寫 | 誰讀 |
|------|------|------|
| `backgrounds.raw.json` / `.raw.local.json` | `build_data` / `fetch_assets` | **bg-editor**(套用修正「之前」的樣子) |
| `bg_overrides.json` | **bg-editor**(你) | `build_data` |
| `backgrounds.json` / `.local.json` | `build_data` / `fetch_assets` | 網站前端 |

⚠ bg-editor **一定要讀 raw 那份**。它的模型是「原始資料 + ops」,若拿套用後的結果再疊一次,
條目的 key 早就被自己的修正改掉了(`133||||||GO0133Explorer.png` → `133||MAY_2023||||`),
既有修正會全部對不到、畫面上看起來像「我的修正都不見了」。

`key` = `dex|form|costume|gmax|dynamax|shadow|sprite檔名`,由條目自己算出來、跨重建一致
(1907 筆條目,同一張卡內沒有重複)。sprite 那段要正規化:兩端看到的值不一樣
(遠端網址 vs 本機檔名 `wiki_` 前綴,Fandom 還帶會變動的 `/revision/latest?cb=…`),
`_spr_key()` 與 bg-editor 的 `sprKey()` 用同一套規則,不然會有八成的修正對不到。

修正放在**最後**套用是刻意的:連「不可交換」的標記都跑完了才輪到它,人工的判斷最大。

### 清單編輯的復原

清單這側原本沒有任何 undo(`undoStack` 只服務製圖畫面的 `TEXTS`/`IMAGES`),
而卡片上的 ✕ 既沒有確認也沒有退路 —— 手機上滑清單誤觸一下就靜默少一隻。現在:

- 刪一張卡 / 全部刪除 / 清空清單 / 刪除清單 / 全部刪除清單 → toast 給一顆**復原**,停 5 秒
  (`undoableListEdit` / `undoableSetsEdit`,動作前拍快照;復原時會記住當初是哪一組清單)
- ✕ **按下與放開的距離超過 12px 就不算數** —— 誤刪最常見的情境是滑清單時正好壓在圓鈕上
- 角落圓鈕改成一律跟著 `--gnS` 縮放(`.del` / `.dup` 原本寫死 18px,「大」尺寸時只有它們不會變大)
- 性別 / 球種 / 複製三顆用透明的 `::after` 把可按範圍往外擴(視覺不變)。
  **刪除鈕刻意不擴** —— 這裡的痛點是誤觸,把 ✕ 的感應區做大只會讓誤刪更常發生

### 編輯器能做什麼

左邊選卡(可用 `aliases.json` 的別名搜,打「首爾」就找得到 Seoul),三個篩選:
**只看已修改 / 只看有同圖 / 只看重複**。右邊每個條目可以:

- **刪** 來源列錯的 · **改** 型態、造型、四個旗標、指定圖片 · **用自由搭配補**來源漏掉的
- 改下拉或路徑會**即時預覽**解析出來的「一般 + 異色」兩張圖,並在配對不一致時警告
- 型態/造型底下有**縮圖列**,每格先標好「選這個會不會配到不同版本」
- 指定圖片只要貼檔名(`assets/img/` 是固定前綴),有該物種的檔名自動完成

**重複卡**:同一張卡被 Bulbapedia 與 Fandom 各收一次,由 `fetch_assets.py` 比對圖片
(16×16 平均雜湊,距離 ≤1)產出 `data/bg_dupes.json`。不能用卡名判斷 —— 大阪有 6 張不同的卡。
預設動作是**合併**不是刪除,因為兩份常互有對方沒有的(春櫻 3 筆 vs 2 筆只重疊 1)。

橘色的「**同N**」是「異色圖與一般圖是同一張」:造型對不到本機 sprite 時會退回 wiki 原圖,
而 wiki 沒有異色版。修法是把 costume 指到正確的本機代碼、再把「指定圖片」清空。
(原本 89 筆 / 28 張卡,目前剩 1 筆。)

### 刪掉的東西會不會影響既有使用者

**不會。** 清單存的是加入當下的快照(`{url, bg, zh, shiny, dex…}`),繪製與匯出都直接讀
`c.url` / `c.bg`,**從頭到尾不查 `backgrounds.json`**;載入時的 `normSetData()` 也不拿背卡資料過濾。
而且 `fetch_assets.py` 從不刪檔,舊的圖仍在 repo 裡,不會 404。
實測:三個現在資料裡已不存在的組合,清單與匯出圖都照樣完整畫出、零破圖。
唯一的差別是對方若「重新去挑選畫面找同一個組合」會找不到。

## 不可交換的寶可夢

幻之寶可夢(夢幻→薩戮德,美錄坦 / 美錄梅塔 / 桃歹郎例外)、黑白酋雷姆、基格爾德、奈克洛茲瑪合體、無極汰那……
判斷依據是遊戲資料 GM 的 `pokemonSettings.isTradable`(`build_data.py` 的 `tradable()`),不自己維護名單。

以前是建置時直接刪掉;現在**照樣列出,只標記** `untradable: true`
(`pokemon.json` 的 variant、`gigantamax`,`backgrounds.json` 卡上的寶可夢;沒有這個欄位 = 可交換)。
有人就是想把收藏放進圖裡,要不要選交給使用者:

- 選取網格(寶可夢 / 背卡組合 / 自由搭配):**灰階壓暗 + 底部暗紅「🚫 不可交換」標籤**。
  刻意不用「變淡」—— 已選的格子本來就是半透明 + 綠框,兩者要一眼分得出來。
- 篩選列「🚫 不可交換」開關:預設顯示,關掉就隱藏。
- 放進清單後、匯出圖上都不另外標(使用者是明知道才選的)。

Mega / Primal 仍然完全不列:那是戰鬥中的暫時形態,不是一隻可以擁有的寶可夢。

## 分組交換

「想要的一坨、能給的一坨,但只想某些換某些」→ 卡片多一個欄位 `g`(`'A'`…`'F'`,沒有 = 未分組),同色的互相交換。

**操作**:底部固定列「開始製圖」左邊的「分組」鈕 → 整條原地換成畫筆列(A–F + 取消)。選顏色、點卡片就加入,同色再點一次取消。
分組鈕原本在清單上方(分享連結旁),不容易發現、往下捲就看不到;搬到一直黏在底部的這條,按下去畫筆列就在同一個位置展開。
圖示是組別色點(沒分組固定 A/B/C 三色,分過組換成實際用到的顏色 + 組數),不用 🎨(開始製圖已經用了)。
**拖曳多選**(`setupGroupDrag`)跟選寶可夢的格子同一套手勢:橫向起手 → 起點到手指之間的卡一起設定,拖回去的會還原;
縱向起手 → 捲動;滑鼠任何方向拖都算。起點那張已經是這個顏色 → 這一趟是「取消」。只在同一側清單內。
分組模式下整張卡就是按鈕:✕ / 性別 / 球 / 複製 / 備註 / 拖曳全部停用 —— 不會誤刪,也不會跟捲動搶手勢。
別組的卡會變淡,一眼看出目前這個顏色有哪些。「⋯」選單的「同組排一起」可以一次整理順序(有復原)。
同一隻想放兩組 → 用「複製」多一張(會換一顆球,因為 `cardKey` 含球種)。

**匯出圖**(製圖畫面「版型」):
- **一般**:原本的版面。有分組的卡加同色外框 + 右下角字母圓章,標題下多兩行圖例。**沒分組的人外觀一模一樣。**
  圖例的色點畫在底圖層;說明文字是文字層的 `'legend'`(跟區塊大標籤一樣可以改字、拖曳、換色)。
  沒改過字就跟著語言與「有沒有未分組的卡」自動換句子;改過(`edited`)就保留使用者的字。
- **配對**:每組一塊面板「我想要 ⇄ 我提供」,未分組的集中到最後一塊「其他」;某一側沒卡就畫一張虛線「都可以談」。
  「左右」時每排數量改成「每側數量」(`PAIRK`,localStorage `tlPairK`,跟 `COLS` 分開);「上下」沿用 `COLS`。
  「我想要的 / 我能提供的」兩個大標籤在配對版型會被 `reconcile` 收掉(面板裡已各自標了),切回一般時重建成預設。

**組別備註**:分組模式下,畫筆列的輸入框可以幫目前那個顏色寫備註(例如 A 組「多換一」,最多 16 字),
存在 `LIST.gnotes`(`{A:'多換一'}`,空的就刪掉)。配對版型畫成面板上的同色膠囊(左右對照在標題下多一列、上下對照在標題列右側);
一般版型畫在圖例的色點旁邊,一行放不下就換行(`legendLines` 在 `computeLayout` 就排好,版面高度才算得準)。

**存放**:`g` 在卡片上;版型存在每組清單的資料裡(`gstyle: '' | 'pair'`、`gdir: 'lr' | 'tb'`,`normSetData` 會補預設值)
→ 跟著 localStorage / 雲端 / 分享連結走。取消分組一律 `delete c.g`,不寫 `undefined`(Firebase `set()` 會整包拒收)。
舊版網頁讀到有 `g` 的資料只會忽略,不會壞。

`group-mockup.html` 是當初的獨立試做頁,不影響網站。

## 常用圖片(貼圖)

製圖畫面「文字」那組的「⭐ 常用圖片」(原本的「亮晶晶首飾」鈕收進這裡的第一格):
亮晶晶首飾 / 幸運光點 / 交換圖示 / 現金(💵💰💸🪙💲🧧🤑)/ 星星沙子 / 隕石 / 劍盾融合道具 / 七種球。
點一張就插在目前畫面中心,最長邊約一張卡片大,之後跟上傳的圖一樣可以拖曳 / 縮放 / 旋轉 / 刪除。

素材由 `fetch_assets.py` 的 `make_sticker_assets()` 從 pogo_assets 轉存(去透明邊、最長邊 256px、WebP)到
`assets/sticker/<key>.webp`,共約 180 KB;`update.py` 會跟著重跑。
現金那幾張是 **Google Noto Emoji**(CC BY 4.0,要標出處 —— 貼圖浮窗底下有一行),
從 `fonts.gstatic.com/s/e/notoemoji/latest/<codepoint>/512.png` 下載(`EMOJI_STICKERS`);已經有檔就不重抓。
不用遊戲裡的寶可幣:使用者要的是「可以用現金買」那種錢。
⚠ Python 的 `STICKERS` 與前端 `index.html` 的 `STICKERS` 用同一組 key,增刪時兩邊一起改。
球另外存一份 256px 的,不用 `assets/ball`(那份 128px,當貼圖放大會糊)。

## 文字 / 圖片圖層的拖曳範圍

選取時的虛線框是 `outline-offset: 13px`,但 outline 不吃點擊 —— 以前只有字本身拖得動。
現在 `.txt::before` 撐出同樣的範圍(沒選取的也擴 6px),整個虛線框內都能拖;偽元素的點擊算在 `.txt` 本身,拖曳邏輯不用改。

## 新功能提示(聚光燈)

原本只服務查價的聚光燈改成佇列 `TIPS`:一次一則、依順序,看完一則稍等一下再出下一則。
每則有自己的 localStorage key,`ctx` 決定在哪個畫面出(`list` 清單 / `edit` 製圖):

| key | 畫面 | 指著 |
|-----|------|------|
| `tlSeenPriceTip` | 清單 | 第一張卡的 $ |
| `tlSeenGroupTip2` | 清單 | 底部的「分組」鈕(搬位置後換了 key,舊的是 `tlSeenGroupTip`) |
| `tlSeenLayoutTip` | 製圖 | 「版型」列(電腦版多一段 Ctrl + 滾輪) |
| `tlSeenCalTip` | 清單 | 「📅 交換日程」鈕(`live:true`) |

進出製圖、展開工具區、清單重畫、歡迎視窗關掉時都會再試;目標看不到就先不出。
要加新的一則 → 在 `TIPS` 補一筆(字串放 `I18N_G`);想讓大家再看一次 → 換 key 名稱。

總開關 `TIPS_ON` 目前是 `false`(舊的三則不再跳);個別要提示的那一則加 `live:true` 就不受總開關影響 —— 目前只有交換日程那一則。

## 製圖畫面的縮放

- 手機:兩指夾捏(`setupPinchZoom`)。
- 電腦:**Ctrl + 滾輪**(觸控板夾捏也是送成 ctrlKey 的 wheel,`setupWheelZoom`)。
  滾輪一格是一大步,所以累加成目標寬度,再用 rAF 指數平滑逼近;以游標為中心。
  只攔編輯區上的 Ctrl + 滾輪,其他地方照常是瀏覽器整頁縮放。
- 兩者都只改縮放滑桿再走 `applyZoom()`(單一真相來源)。滑桿是 `step="any"`,平滑縮放才不會一格一格跳。
- ⚠ 平滑動畫每一格都會把捲動位置拉回游標中心,所以**一定要停得下來**:上下限每格重算
  (放大後冒出捲軸,可用寬度會變窄、滑桿 100 對應的寬度跟著變小),寬度動不了就停。
  少了這兩點,放大到頂之後動畫永遠追不到目標,滾輪就完全捲不動。

## 製圖畫面的版面

- 縮放橫桿(`#edZoom`)獨立在預覽正下方,**收合工具後也還在**。
- 工具分成四組 `.edPane`:風格 / 版型 / 文字 / 設定。
- 手機(≤ 700px):**底部分頁列** `#edTabs`(IG / Canva 修圖畫面的做法)。平常只有分頁列,點哪頁才展開那一組,
  再點一次收起來;每次進製圖都先收起。圖片區從約 45% 變成約 83% 螢幕高(390×844 實測,展開一組時約 70%)。
  分頁列取代了「收合工具」鈕,舊的收合狀態(`tlEdTools`)在手機不作用。
  在圖上選了文字而「文字」頁沒開 → 那一頁亮小紅點。「配對版型」的新功能提示在手機上改指「版型」分頁。
- 電腦(≥ 900px):兩欄 grid,左邊預覽吃滿整個高度,右邊 340px 工具側欄;收合時側欄消失、只剩收合鈕。
  `applyZoom()` 讀 `#editor` 的實際大小,版面怎麼變都不用改 JS。

## 查價(eBay)

交換時常有人拿不對等的籌碼換,所以清單上每張卡的備註旁邊有一顆 **$**,點下去跳出查價浮窗,按「🔍 到 eBay 搜尋」開新分頁。

- 按鈕是 `<a target="_blank">`,打字時即時更新 href,手機點了不會被當成彈出視窗擋掉。
- **不看已成交**:eBay 的「已成交」篩選要登入才看得到。試過 130point(免登入的成交紀錄),
  但它的搜尋頁不吃網址參數(搜完網址不變),沒辦法從外部帶入搜尋字,所以拿掉。

### 新功能提示(第一次進站)

舊使用者不會自己發現卡片下多了一顆小小的 $,所以第一次看到時會出現聚光燈:
畫面變暗、第一張看得到的卡的 $ 亮起來脈動、灑一圈光點,旁邊泡泡寫「新功能:查行情價」,可以按「試試看」直接打開查價。

- 按知道了 / 試試看 / 點其他地方 / <kbd>Esc</kbd> 都算看過,記在 localStorage `tlSeenPriceTip`,之後不再出現。
  想讓大家再看一次(例如之後又加新功能),換一個 key 名稱即可。
- 清單是空的、正在選寶可夢或製圖、歡迎視窗或其他浮窗開著 → 先不出;
  開站完成、歡迎視窗關掉、`drawLists()` 重畫時都會再試一次(`schedulePriceTip`)。
- 暗幕是挖洞的 `box-shadow`,本身不擋點擊;點擊由 capture 階段的 `pointerdown` 攔,
  點暗處只收掉提示、那一下不會誤觸底下的按鈕;點到 $ 本身則收掉提示並照常打開查價。
- 位置每個 animation frame 重算,跟著頁面捲動、清單自己的捲軸、手機轉向走;`prefers-reduced-motion` 時關掉動畫。

### 預設搜尋字(站長維護)

規則在 `data/price_search.json`,用 **`price-editor.html`** 編(`python preview.py` → `/price-editor.html`,按「儲存」直接寫回,舊檔留 `.bak`)。
組字邏輯在 **`price-query.js`**,`index.html` 與編輯器載入同一支 —— 編輯器預覽的字就是使用者實際搜到的字。

先命中先用:

1. **單一組合**(`combo`):整句指定。鍵 = `編號|shiny|kind|型態造型代碼|背卡 image_name`,只用卡片本身算得出來的欄位 → 使用者清單裡的舊卡也對得到。
2. **模板**(`template`,預設 `pokemon go {name} {shiny} {kind} {form} {bg}`),各欄位:
   - `{name}` —— `mon[編號]`,沒設用英文官方名(`data/names/en.json`)
   - `{shiny}` / `{kind}` —— `words` 的固定用字(異色 / 極巨化 / 超極巨化 / 淨化)
   - `{form}` —— 先看 `form["編號|代碼"]`(只套用這隻),沒有才用 `form[代碼]`(全部共用),都沒設就**不加**
     (`JAN_2020_NOEVOLVE` 這種代碼拿去搜只會更糟)。同一個造型代碼常被好幾隻共用、但實際是不同東西
     (`SPRING_2020_NOEVOLVE` 有 9 隻),所以編輯器的「型態 / 造型」分頁把共用代碼拆成「全部共用」一列 + 每隻各一列;
     每隻那列設成 `""`(編輯器裡打 `-`)= 就算有共用字,這隻也不加
   - `{bg}` —— `bg[image_name]`,沒設用「城市 / 活動名 + background」;設成 `""`(編輯器裡打 `-`)= 不加
   - `{dex}` —— 圖鑑編號

`template` / `words` / `sites` 沒寫進檔案就用 `price-query.js` 的預設,檔案裡只存「有改的」—— 之後調預設時沒改過的會跟著走。
檔案不存在或壞掉 → 全部用預設,查價照常能用。`build_data.py` / `fetch_assets.py` 不會碰這個檔。

卡片沒存型態/造型代碼,是用 sprite 網址回查 `pokemon.json`(`formCodeOf`);wiki 原圖、超極巨化圖對不到代碼,那種組合要用「單一組合」整句指定。
編輯器列舉組合的方式與 `buildThumbs` 相同,sprite 選擇(`baseVar` / `formVar` / `costVar` / `monUrl`)也照抄 —— 改其中一邊記得另一邊。

### 使用者自己改

浮窗裡的字可以直接改,存在卡片的 `c.pq`,跟清單一起存本機 / 雲端 / 分享連結;改回跟預設一樣就刪掉這個欄位。改過的卡 $ 鈕會亮起強調色。

**規則更新後,舊的自訂字會讓位給新規則**:存自訂字時一併記下當時的預設字 `c.pqd`。開站(與雲端 / 分享資料載入)時
`sweepStalePq()` 重算每張有自訂字的卡:預設字跟 `pqd` 不同 = 站長在 `price-editor.html` 改過這張卡的規則 → 丟掉舊自訂字,
toast 給「復原」(救回後 `pqd` 記成現在的預設字,不會再被清)。沒有 `pqd` 的舊資料無法比對,一律視為過期。
沒改過字的卡(絕大多數)完全不受影響,也不會多抓規則檔。
規則檔 `price_search.json` / `special_forms.json` 用 `fetch(..., {cache:'no-cache'})` 抓:GitHub Pages 預設 `max-age=600`,
不這樣做的話舊訪客會吃到最多 10 分鐘前的規則;`no-cache` 會用 ETag 跟伺服器確認,沒改只回 304。

$ 鈕刻意放在卡片**外面**(備註同一排):卡片四角已經被性別 / 球 / 複製 / 刪除 / 異色 / 徽章佔滿。
手機「小」格子的備註是 16px 字、卡寬只有 60px,$ 鈕與內距在 `body.cell-s` 會再收窄,「備註」才不會被擠成兩行。

## 交換日程(日曆)
清單面板上的「📅 交換日程」:記錄哪一天要跟誰換什麼。程式在 `calendar.js`,**第一次打開才載入**(`index.html` 的 `loadCal()`),
沒用到的人不會多下載。本機有日程資料、或已登入時,會在閒置時先載入,好在清單上方顯示「下一筆交換」提示(7 天內的約、或過期還沒打勾的)。

- **7 種語言**:介面文字在 `calendar.js` 的 `L10N`(每個語言同一組鍵,加字串時 7 個都要補);入口鈕、新功能提示、載入失敗的字在 `index.html` 的 `I18N_G`。
  日期、星期、時間、「明天／後天」交給瀏覽器的 `Intl` 依語言排版,法、德、西語的週曆從星期一開始。
  遊戲用語照官方譯名(`pogo_assets` 的 Texts):繁中是「特殊交換」(不是「特別交換」)、球種用 `item_*_ball_name`、狩獵球是「GO狩獵球」;
  亮晶晶首飾等配件名稱來自 `ITEMS`,極巨化等標記用交易清單的 `tagLabel()`。切換語言時 `TLCal.relang()` 把骨架拆掉,下次打開用新語言重建。
- **版面**:手機是整頁月曆,格子裡直接寫好友暱稱(底色 = 狀態,星號 = 特殊交換);點有交換的日子從下方滑出當天的卡片,點空白的日子直接新增,右下角「＋」也能新增;
  上方可切換「月曆／清單」(清單 = 依日期分組,最上面是過期還沒打勾的)。電腦版左邊月曆、右邊是選到那天的卡片與接下來的交換。
  圖示都是內嵌 SVG(不用 emoji,各平台長得才一樣),配色全部吃交易清單的主題變數,深色／淺色主題都能用。
- **一筆 = 跟一位好友約一次**:日期、時間(可不填)、訓練家暱稱(打過的會變成快速選擇的頭像)、地點、備註、狀態(約好了／完成／取消／對方沒出現)。
  卡片左邊的圓圈一點就是「完成」;「⋯」裡有編輯、複製成新的一筆、加到行事曆、刪除。
- **一筆裡可以有好幾組交換**:一組 = 遊戲裡的一次交換(通常一隻換一隻),各自有我給／我收。卡片上一組一列。
- **特殊交換**:每組各自標。組裡有異色或傳說／幻之(`pokemon.json` 的 `legendary`)就自動標成特殊交換;
  對方圖鑑沒有這種只有自己知道的,點一下手動切換,切過就照手動的(存在該組的 `sp`,沒有這個欄位 = 自動)。
  同一天所有好友加起來超過 1 次,編輯畫面和當天的卡片上會提醒(活動期間偶爾會放寬,所以只提醒不擋)。
- **日期、時間**:做成明顯的按鈕(真正的輸入框透明地蓋在上面,點了叫出系統的選擇器;電腦版用 `showPicker()`),
  下面有快速選項:今天／明天／後天／這個週六、週日;不指定／上午 10 點…晚上 9 點。時間顯示成「下午 2:00」。
- **每隻寶可夢的設定**:編輯時點寶可夢 → 備註(CP、IV…,最多 40 字,會顯示在方塊下面)、公母、球種、背卡(自由搭配,
  交易清單的背卡資料還沒更新時也能自己選)、極巨化／超極巨化／淨化標記、配件(亮晶晶首飾、現金、錢袋、飛走的錢、錢符號,最多 3 個)。
  亮晶晶首飾會把那一格變成金色亮晶晶底加星光。「移除這隻」和刪掉有寶可夢的一組都要按兩次(第一下按鈕變紅,3 秒內再按才刪)。
  從清單挑的卡片會帶著清單上的備註、球種、公母過來。
- **選寶可夢**:「我的清單」可以切換每一組清單,格子上會顯示清單卡片的球種、公母、備註,而且用含球種的 `cardKey` 分辨(同一隻不同球是不同的兩張);「全部寶可夢」「背卡寶可夢」可搜尋、只看異色。
  點一下選取;按住往旁邊滑可以一次選一排(跟交易清單的選取網格同一套手感,滑到上下邊緣會自動捲)。底下列出已選的,點一下拿掉。
  亮晶晶首飾已經改成配件,所以不會出現在選寶可夢的列表裡。
- **好友頭像**:暱稱第一個字 + 依暱稱算出的固定顏色,同一個人每次都同一色。
- **完成後**:如果這次換掉的寶可夢還在目前這組清單裡(我給的在「我能提供的」、我收的在「我想要的」),提示可以一鍵從清單移除(可復原)。
- **全部加到行事曆**:日曆頂列的行事曆圖示 → 「接下來全部(約好了的)」或「這個月全部(不含取消)」,下載一個含多筆活動的 `.ics`;
  每筆的 UID 固定是那一筆的 id,重複匯入時行事曆會更新同一個活動。Google 日曆不能用網址一次加很多筆,只能用電腦版的「匯入」,
  所以電腦版多一顆「打開 Google 日曆匯入頁」(`calendar.google.com/calendar/r/settings/export`);下載後面板留著、標出「已下載」並把這顆亮起來。
  手機不放這顆(手機版 Google 日曆沒有匯入),下載完面板就關。實測 iOS 18.1 Safari:用現在的下載方式就會直接問「加入全部」。
- **加到手機行事曆**:卡片的「⋯」。Google 日曆走網址;iPhone／其他行事曆下載 `.ics`(有時間的提前 30 分鐘提醒,沒時間的當天 9 點)。
- **返回鍵**:日曆 → 某一天 → 編輯 → 選寶可夢／寶可夢設定 → 背卡,每開一層 push 一筆 history,手機返回只關最上面那層;編輯到一半要關會先問。
- **儲存**:本機 `localStorage` 的 `tlCal`;登入後同步到 Firebase `users/<uid>/tradeCal/<id>`(一筆一個節點)。
  - 合併規則:每筆帶更新時間 `u`,本機與雲端各取比較新的那份;刪除留墓碑 `{id, del:1, u}`,90 天後兩邊一起清掉。
  - 日期存當地日期字串 `YYYY-MM-DD`、時間 `HH:MM`,不轉 UTC。
  - 一筆的格式:`{id, d, t, who, place, note, st, c, u, pairs:[{give:[卡], get:[卡], sp?}]}`;舊格式(一筆只有 give／get／sp)讀進來自動變成一組。
  - 寶可夢只存圖、背卡、徽章、異色、性別、球種、編號、備註、配件(`acc`)等顯示欄位,名字依目前語言用 `nameOf()` 重算;不認得的球種、配件代號讀進來會丟掉。
  - Realtime Database 的安全規則要讓本人讀寫 `users/<uid>/tradeCal`(跟 `tradeList` 同一層);被擋時日曆會顯示「雲端同步失敗」,資料仍存在本機。
- **改了 `calendar.js` 要一起改 `index.html` 裡 `CAL_JS` 的 `?v=`**,不然使用者會拿到快取的舊版。
- GA4 只送 `cal_open`／`cal_save`／`cal_done`／`cal_ics` 與筆數、有沒有時間這類數字;暱稱、備註、地點不送。
- 還沒做(之後的候選):訓練家通訊錄(好友等級、交換紀錄)、星塵費用試算、站內活動標在日曆上、月／年度回顧圖、匯出匯入備份、插入圖片。

## 特殊型態(至尊 / 黃昏岩狗狗)

有些型態光看 sprite 分不出來,交換時很容易被當成一般版:

| 型態 | 問題 | 顯示方式 |
|---|---|---|
| 至尊洛奇亞 / 至尊鳳王(form `S`) | 跟一般版只差姿勢 | 金色外光暈 + 星光,清單上再加緩慢的呼吸光 |
| 黃昏岩狗狗(form `DUSK`) | sprite 跟一般岩狗狗**逐像素完全一樣** | 右上角圓形徽章放進化後的黃昏鬃岩狼人(異色對異色) |
| 黃昏鬃岩狼人(form `DUSK`) | 圖本身就不同 | 只加名稱標籤與搜尋別名 |

遊戲裡的至尊特效是執行時才下載的素材,APK(`_apk_extract`)與 PokeMiners 都找不到,所以光暈是自己畫的。

**設定** `data/special_forms.json`(手動維護,`build_data.py` / `fetch_assets.py` 不會碰):

```jsonc
{"id":"apex","dex":250,"form":"S","fx":"apex","label":{"zh":"至尊","en":"Apex",…},"aliases":["至尊","apex"]}
{"id":"dusk","dex":744,"form":"DUSK","badge_evo":{"dex":745,"form":"DUSK"},"label":{…},"aliases":[…]}
```

一律用 `dex + form` 指定 —— 同一個 form 代碼在別的寶可夢身上可能是別的東西(拉帝亞斯 / 拉帝歐斯也有 `S`)。
`label` 顯示在格子提示、自由搭配與查價視窗;`aliases` 讓搜尋框打「至尊」「黃昏」「dusk」找得到。
名稱取自遊戲文字(`Masterwork Research: Apex`、`form_lycanroc_dusk`);遊戲的 `form_apex` 在中日韓等語系被誤譯成「完全形態」,所以沒用那個。

`no_shiny: true` → 遊戲裡沒有異色(至尊洛奇亞 / 鳳王):選取網格、自由搭配、查價編輯器都不列異色版,產生器也不畫;
`pokemon.json` 本身不動(`build_data.py` 每次重建都會把異色 sprite 列回來),過濾是在顯示端做的。已經在清單裡的舊卡照樣顯示。

**素材** `python gen_special_forms.py`(`--force` 全部重畫;`update.py` 會在 `fetch_assets.py` 之後自動跑,只補缺的):

- `fx: "apex"` → `assets/img/fx_<sprite>.png`(256px,光暈烘進去)+ `assets/thumb/fx_<sprite>.webp`(128px)
- `badge_evo` → `assets/badge_evo_<進化後 sprite>.png`(128px)

**前端** 以 sprite 檔名對應(卡片只存 url,不存型態代碼)。清單存的仍是**原本的 sprite url**,只有顯示換成
`dispUrl()` 的特效圖 → 既有清單、分享連結、`keyOf` 比對、查價規則(`formCodeOf` 用 url 回查)全部不受影響。
素材不存在時(沒跑產生器)`loadSpecialForms()` 用 HEAD 檢查後自動退回原圖、不顯示徽章,不會破圖。
進化徽章跟極巨化等徽章同一角,兩個都有時排在下面;匯出圖的 `drawCard` 同樣畫。

新增一種:在 `special_forms.json` 加一筆 → 跑 `gen_special_forms.py` → 重新整理。
只想加標籤 / 搜尋別名(不需要特效)的,不寫 `fx` / `badge_evo` 就好。
查價用字另外在 `price-editor.html` 的「型態 / 造型」分頁設(例:`250|S` → `apex`、`744|DUSK` → `dusk`)。

## 資料來源

感謝以下社群專案與 wiki:

| 內容 | 來源 |
|------|------|
| 寶可夢 sprite(型態 / 造型 / 公母 / 異色 / 超極巨化) | [PokeMiners/pogo_assets](https://github.com/PokeMiners/pogo_assets)(實際抓 [JabLuszko 的 fork](https://github.com/JabLuszko/pogo_assets),較新) |
| 各語言名稱 | PokeMiners GAME_MASTER i18n |
| 哪些 form 屬於「造型」 | GAME_MASTER `formSettings.isCostume` |
| 可否極巨化 | [Bulbapedia](https://bulbapedia.bulbagarden.net/) `Dynamax (GO)` |
| 背卡 + 可用寶可夢(含異色 / 極巨化 / 暗影,進化型明列) | Bulbapedia `Background (GO)` |
| 屬性徽章 / 屬性場景 / 隊徽(匯出圖樣式用) | PokeMiners `Images/Badges/Types`、`Images/Type Backgrounds`、`Images/Pokestops and Gyms` |
| 背卡補充(Bulbapedia 未收錄的卡或物種) | [Pokémon GO Wiki (Fandom)](https://pokemongo.fandom.com/) `Backgrounds` |

兩個 wiki 都是透過官方 `api.php` 讀取,並在批次之間節流。
Bulbapedia 的 API 需要 `cloudscraper` 才能正常連線。

## 背卡上的「造型」怎麼決定 sprite

wiki 用的是自家代號(Bulbapedia `0025Willow`、Fandom `ci=Pikachu willow`),
與 PokeMiners 的造型代碼(`SPRING_2023_MYSTIC`…)沒有官方對照表。
`build_data.py` 走三層,對不到就往下掉:

1. **型態** `resolve_suffix` / `resolve_form` → `128PA`→`PALDEA_AQUA`、`888C`→`CROWNED_SWORD`
2. **本機造型** `resolve_costume` → `Jan2020`→`JAN_2020_NOEVOLVE`、`Mystic`→`SPRING_2023_MYSTIC`
   只在「該 dex 唯一命中」時採用,寧可不對也不亂對
3. **wiki 原圖** → `File:GO0025Willow.png`(Bulbapedia)/ `File:Pikachu willow.png`(Fandom)
   兩邊都是 256×256、就是 wiki 頁面上顯示的那張,必定存在;
   `fetch_assets.py` 會存成 `assets/img/wiki_*.png`

第三層讓覆蓋率達到 100% 且不需維護對照表 —— wiki 頁面能顯示的造型,這裡就抓得到。

跑 `build_data.py` 結尾會印**健檢**:MSP 標籤總數 vs 解析數、三層各命中幾筆、
對不到的後綴清單。來源哪天改格式,這裡會立刻現形。

## 匯出圖樣式(skin)

製圖畫面下方的「圖片風格」有 38 種底圖,分五類:
**經典**(6,原本的主題配色)/ **漸層**(6)/ **科技**(5)/ **屬性**(18 種寶可夢屬性)/ **隊伍**(3)。

介面主題(`THEME`,頁首的「風格」下拉)與匯出圖樣式(`SKIN`)是**兩個獨立的設定**,
分別存在 `bgtoolTheme` 與 `bgtoolSkin` —— 所以可以用淺色介面做一張火屬性的深色圖。
頁首的下拉會同時換掉兩者(維持原本一個下拉換全部的手感);製圖畫面的選擇器只換匯出圖。

一個 skin = 原本的配色欄位(`panel` / `cardbg` / `line` / `title` / `sec1` / `sec2` / `fly` / `foot`)
加上底圖規格,全部定義在 `index.html` 的 `SKINS`:

| 欄位 | 說明 |
|------|------|
| `grad` + `angle` | 多色停漸層;角度用 CSS 慣例(180 = 由上而下,預設) |
| `blobs` | `[x, y, r, 色]` 光暈。單位一律是**圖寬**(連 `y` 也是)→ 清單長短不影響頂部構圖 |
| `fx` | 圖樣,可給一個或一陣列。`grid` `scan` `diag` `dots` `hex` `waves` `rays` `circuit` `cracks` `bokeh` `particles`(`particles` 再以 `shape` 選 `star`/`flake`/`spark`/`leaf`/`bubble`/`ring`/`bit`/`shard`/`ember`) |
| `banner` + `bannerOp` | 頁首橫幅圖(官方屬性場景),鋪滿頂部 0.34 個圖寬,下緣淡出接回漸層 |
| `mark` | 浮水印(官方屬性徽章 / 隊徽):`{src, op, size, x, y, rot, tile, tsize, n, seed}`。`tile` 有值就再沿整張圖散落小的,長清單往下捲才不會只有頂部有裝飾 |
| `vig` | 暗角強度 0~1 |
| `shadow` | 預設文字(標題 / CAN FLY / 區塊標籤)要不要加陰影;新樣式一律開,底圖有花紋時純色字才不會被吃掉 |

### 官方素材

屬性與隊伍樣式用的是遊戲本身的圖,由 `fetch_assets.py` 的 `make_style_assets()`
從本機 PokeMiners clone(`POGO_ASSETS`)轉存成小 WebP,共 39 檔約 270KB:

| 來源 | 產出 | 用途 |
|------|------|------|
| `Images/Badges/Types/Badge_18..35.png` | `assets/type/badge_<屬性>.webp` | 屬性徽章 → 浮水印 + 選擇器縮圖的識別圖示 |
| `Images/Type Backgrounds/details_type_bg_*.png` | `assets/type/bg_<屬性>.webp` | 屬性場景 → 頁首橫幅 |
| `Images/Pokestops and Gyms/team_{blue,red,yellow}.png` | `assets/team/{mystic,valor,instinct}.webp` | 隊徽 → 浮水印 |

徽章檔名是 GAME_MASTER 的 badge enum(`BADGE_TYPE_NORMAL`=18 … `BADGE_TYPE_FAIRY`=35),
`TYPE_ORDER` 就是照這個順序對應的 —— 來源哪天插新檔進去,這裡要跟著改。

前端只在選到該樣式時才下載對應的圖(選擇器也只預載「目前展開的那一類」)。
`paintBackdrop` 是同步的,所以 `drawBaseTo` 會先 `await preloadSkin(T)` 把圖抓進快取,
再由 `imgNow()` 同步取用 —— 少了這步,浮水印在預覽看得到、匯出時卻會漏掉。

⚠ 加新樣式時,底圖的每一筆都必須只由**版面座標**決定。匯出走分塊路徑時,
每一塊會各自呼叫一次 `paintBackdrop`,只要摻進 `Math.random()` 或看 canvas 尺寸,
接縫處的花紋就會對不起來 —— 所以隨機類圖樣一律用 `seedRand(帶號)`,
種子只能來自「第幾個帶狀區塊 / 第幾格」這種絕對位置。
尺寸則一律以 `U = W/1000` 為單位,換每排數量時花紋粗細才會等比例跟著走。

經典六款直接沿用 `THEMES[].exp`,不經過底圖引擎的任何新欄位 → 舊使用者存過的圖不會變樣。

## 製圖畫面的縮放與工具區

**兩指縮放**(`setupPinchZoom`)。刻意不自己另外存一份倍率,而是算出對應的滑桿值、
改 `#edSize` 再走原本的 `applyZoom()` —— 只有一個真相來源,滑桿與畫面不可能對不起來。
`zoomSliderFor(w)` 就是 `applyZoom` 的反函式(分段線性,0→50 是「符合高度→符合寬度」,
50→100 是再放大)。縮放以兩指中點為圓心:記下中點落在畫布上的相對位置,
縮放後調 `scrollLeft/Top` 把它拉回同一個螢幕座標。

用 touch 事件而不是 pointer —— 文字/貼圖圖層的拖曳已經是 pointer + `setPointerCapture`,
兩套混在一起會互相吃掉事件。`PINCHING` 旗標讓進行中的圖層拖曳停手,
否則第二指落下時第一指還在拖著文字跑。
`body.editmode #editor` 要設 `touch-action:pan-x pan-y`,不然兩指會變成縮放整個網頁
(viewport 沒有 `user-scalable=no`)。

**工具區收合**(`#edToolsToggle` / `setEdTools`)。手機上 `#edBottom` 佔 38vh,
收起來預覽區從 415px 變 742px(+79%)。狀態存 `tlEdTools`,沒選過預設展開。

第一版的鈕是「灰字 + 1px 細框」,在深色面板上看起來像分隔線,沒人知道可以按。
現在一次給四個「這是按鈕」的訊號:藥丸外框、強調色的框與字、實心箭頭圓點、浮起的陰影;
按下去再整顆填滿(手機沒有 hover,`:active` 才是真正會看到的回饋)。
文字也不再只寫「工具」——那樣收合中與展開中長得一模一樣,看不出按了會發生什麼;
改成直接講動作(`ed_tools_hide` / `ed_tools_show`),由 `syncEdToolsLabel()` 依狀態切換。
⚠ 切換後一定要重跑 `applyZoom()` —— 「整張顯示」是拿 `editor.clientHeight` 算的,
不重算就會停在舊高度算出來的寬度(實測 60 隻的清單:167px → 299px)。

## 匯出畫質

製圖畫面的「圖片畫質」有兩檔,預設**高畫質**(2026-12 起;實測桌機 1280 寬、兩成是背卡組合):

| 檔位 | 格式 | 倍率上限 | 50 隻 | 100 隻 | 200 隻 |
|---|---|---|---|---|---|
| 標準 | JPEG q0.82 | 1.3× | 0.40 MB | 0.76 MB | 1.52 MB / 1997×6253 |
| 高畫質(預設) | JPEG q0.90 | 1.6× | 0.70 MB | 1.35 MB | 2.69 MB / 2458×7696 |

原本只有 PNG 一種,而 PNG 對「照片背卡 + 漸層底」幾乎壓不動:同一張 2988×6708
量到 PNG 7.99MB / JPEG 1.75MB —— 像素完全一樣,差的只是編碼器。
Discord 免費上限 10MB、X 5MB、LINE 會再重壓,舊的預設很容易一送就被擋。
後來的「無損 PNG」選項也拿掉了:50 隻 8MB、200 隻 34MB,傳不出去,畫質又看不出差別。

另一半原因是解析度本來就開太高:版面每格 `S=164`,寶可夢畫在 `S×0.86` 的框裡,
去透明邊後 256px 的來源大約 **1.1–1.6× 就已經是原生解析度**(背卡來源 384px,約 2.3×)。
原本高畫質開 2×、q0.94,寶可夢是被硬放大的 —— 同一塊放大並排看跟 1.6×、q0.90 分不出來,
檔案卻大七成(200 隻 4.58MB → 2.69MB)。所以兩檔真正拉開差距的是倍率,不是品質參數。

有損用 **JPEG,不是 WebP** —— 聊天軟體與相簿對 JPEG 的支援最沒有意外。
這個內容對 JPEG 很友善(大片平塗 + 平滑漸層 + 去鋸齒的 sprite):
4× 放大逐像素比對,連 q0.75 與無損的平均絕對誤差都只有 2/255,肉眼看不出來,
所以兩檔都把品質開在安全區。

`EXPQUAL` 存在 `bgtoolQual`,檔位定義在 `QUALS`(以前存成 `png` 的會自動退回高畫質)。
極少數瀏覽器的 `toBlob` 不認該 mime 時會落回 PNG 流程 —— PNG 那條路(含分塊串流編碼)
只剩這個用途,程式沒刪。

> ⚠ 有損走單張 canvas,所以受 canvas 單邊上限(手機 8192px)約束。
> 手機每排 5 隻時,約 150 隻以上就會撞到高度上限、整張被縮小(200 隻寬只剩 1086px,
> 標準與高畫質尺寸相同、只差壓縮);把「每排數量」調大就能解(圖變寬變短)。

## 匯出圖的品牌頁尾

圖的最底部固定有一條 `● pogokit.com/t`(兩側帶淡出細線),由 `drawBrand()` 畫。
整條佔 `BRAND_H` = 56px:**這是加在圖的總高上的**,清單只有幾隻時那塊空白會比卡片還顯眼,
所以只留網址、不放副標(面板底到圖底 74px)。
字級不是逐項各縮各的,而是先用基準字級量一次、再用**一個縮放係數**把整組等比例縮到塞得下
(`k`),不然圓點與間距的比例會跑掉;窄圖(每排 3 隻)會走到這條路。

**保證不會擋到任何東西**,靠兩件事:

1. `computeLayout()` 把 `BRAND_H` 加進總高 → 卡片 / 區塊標籤 / 訓練家代碼都排不進這一段
2. 畫在 `drawBaseTo()` 的最後 → 使用者的貼圖與文字一律疊在它上面,最壞情況是被蓋住

墨色**不直接用 skin 的 `foot`**:foot 是配整張圖的,而頁尾這條的背景是漸層最後一個色停
(再被暗角壓暗)。`vapor` / `sunset` 就是「深色系 foot + 淺色底部」→ 淺字配淺底會糊掉。
`drawBrand` 先算頁尾實際亮度,對比不足才換近黑 / 近白,夠的話保留 skin 原色。
字距是逐字排的(`drawTracked`)—— `ctx.letterSpacing` 在舊 Safari / Firefox 沒有。

`pogokit.com/t` 是短網址:看圖的人得用手打。它是 repo 根目錄的 `t/index.html`,
一頁轉址到 `/trade-list/`,並且**把 `?s=` 與 `?lang=` 一起帶過去** —— 少了這步
`pogokit.com/t?s=xxx` 這種分享連結會變成打不開的死連結。GitHub Pages 沒有伺服器端 rewrite,
所以網址列最後會停在 `/trade-list/`(正規網址);那一頁掛 `noindex` + canonical,不會跟本頁搶排名。
改 `BRAND_URL` 時記得對應的轉址頁要存在。

## 圖片顯示

sprite 四周常有一圈透明 padding。前端會掃描出主體的 bounding box,
水平置中、垂直靠下擺放,放大上限 `MAXUP`(見 `index.html`)以避免小圖被放大到模糊。
網格用 128px WebP 縮圖,匯出圖則改用 256px 原圖重畫。

## 安全:資料拼進 HTML 前一律轉義

清單裡的卡片不一定是自己加的 —— 別人的分享連結(Firebase `shared/`,任何人都能寫入)匯入後也在這裡。
所以**任何來自清單資料的欄位,放進 `innerHTML` 之前都要過 `attrUrl()` / `escHtml()`**:

- `escHtml(v)`:轉義 `& < > " '`,屬性值與文字都適用
- `safeUrl(u)`:圖片網址只放行相對路徑、`http(s)://`、點陣圖 `data:image/…`;
  `javascript:`、`vbscript:`、`//` 開頭等一律變空字串(那張圖不顯示,**不刪資料**)
- `attrUrl(u)` = `escHtml(safeUrl(u))`,給 `src="${…}"` 用

以前卡片是把 `c.url` / `c.bg` / `c.badge` / `c.ball` 直接拼進 HTML,一份動過手腳的分享連結就能在打開的人那邊執行程式
(已用無害的旗標實測可觸發,修正後 7 種注入寫法全數無效)。修法只改顯示、不改資料,舊清單照常顯示。
文字類(清單名稱、備註、組別備註)一律用 `textContent` / `.value` / canvas 畫,不經過 HTML。

## 授權與聲明

程式碼為個人非商業用途的同好作品。
寶可夢、Pokémon GO 及相關圖像之著作權屬 Nintendo / Creatures Inc. /
GAME FREAK inc. / Niantic, Inc. 所有,本專案與上述公司無任何關聯。

## 使用說明與 FAQ、各語言的 title / description

- 工具下方的使用說明與 FAQ 在 `data/guide/<lang>.json`（zh、en、ja、ko、fr、de、es 各一份），由 `loadGuide()` 依介面語言載入，只渲染目前語言那一份。內容是站內自寫的靜態文字，可以含簡單的 HTML（`<strong>`、`<em>`、`<ol>`、`<ul>`）。改功能時，記得同步更新說明裡提到的按鈕名稱。
- 說明區與頁尾連結等 boot 完成後才顯示，避免桌機首屏的頁尾被一路推動而增加 CLS。
- 各語言的 `<title>` 與 meta description 在 `SEO_META`（`applySeoMeta()`）。zh、ko、es、fr、de 的 title 沿用 app 名稱；en、ja 用含搜尋字的版本。
- `sitemap.xml` 列出 x-default 與 7 個 `?lang=` 網址，每筆附 xhtml:link hreflang；新增語言時，頁面 `<head>` 的 hreflang 與 sitemap 要一起改。
