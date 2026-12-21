# AdSense 廣告位置

目前載入 `js/ads.js` 的頁面共用同一個廣告位置規則：廣告會放在頁首區塊之後、主要內容之前；沒有頁首區塊的頁面會放在麵包屑之後。Trade List 的廣告位於頁面標題與清單操作流程之後，不會插入清單編輯或匯出流程。

例外：Trade List 載入 `js/ads.js` 時帶 `data-aff`，裝置時區為台灣（Asia/Taipei）的使用者，這一格改顯示蝦皮商品推廣卡（標示「寶可夢周邊好物 · 推廣連結」、`rel="sponsored"`；手機一排 3 個、寬螢幕 5 個，隨機；商品圖存在 `img/aff/`），不放 AdSense 單元；其他時區與其他頁面照舊。自動廣告不受影響。

部分頁面（raids、eggs、research、pvp-ranker、search-filters）在 HTML 的同一個位置預先放了廣告框 `aside.site-ad[data-ad-reserved]`（樣式在 `css/main.css`），`js/ads.js` 會把廣告放進這個框，而不是另外插入新元素，所以廣告載入時版面不會跳動。廣告框的尺寸規則在 `css/main.css` 與 `js/ads.js` 各有一份，修改時兩邊要一致。

## 啟用廣告

1. 在 AdSense 建立一個「顯示廣告」單元，版型選「回應式」。
2. 複製廣告程式碼中的數字 `data-ad-slot` ID。
3. 將 ID 填入 `js/ads.js` 的 `AD_SLOT_ID`。

ID 尚未設定時，廣告區塊會完全隱藏。各頁共用同一個單元 ID，位置由網站程式控制；AdSense 收到流量後可能需要一些時間才開始填充廣告。
