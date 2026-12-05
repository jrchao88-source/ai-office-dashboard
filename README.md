# AI 辦公室儀表板（尚未接上真實狀態）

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
- status.json：目前狀態（網頁每 5 秒重新讀取）。預設是空的，所有機器人都是待命
- status.working.json / status.handoff.json：測試用範例（多人工作中／交接中）
- 網址參數：`?status=status.working.json` 或 `?status=status.handoff.json` 看測試畫面；`?freeze=3` 把動畫定在第 3 秒（截圖用）

## 注意
目前尚未接上真實狀態。預設 status.json 是全部待命，畫面上有「尚未接上真實狀態」標示（`"demo": true` 時顯示）。
