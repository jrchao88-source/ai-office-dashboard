# AI 辦公室儀表板（示範資料）

純靜態網頁：HTML + CSS + JS，不需安裝任何東西，不連外部網路。

## 本地預覽
```
cd AI辦公室儀表板
python3 -m http.server 8000
```
瀏覽器開 http://127.0.0.1:8000/ 。（直接雙擊 index.html 會讀不到 status.json，請用上面指令。）

## 檔案
- index.html / style.css / app.js：畫面與動畫
- roster.json：名單（只有名稱、職稱、所屬分區）
- status.json：目前狀態（網頁每 5 秒重新讀取）
- status.working.json / status.handoff.json：截圖用範例
- 網址參數：`?status=status.handoff.json` 指定其他狀態檔；`?freeze=3` 把動畫定在第 3 秒（截圖用）

## 注意
目前所有狀態都是示範資料，畫面上有「示範資料」標示。
