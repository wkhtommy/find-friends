# 找朋友（五人三副牌）

純網頁遊戲，唔使安裝。可以：

- **本機玩**：直接打開 `index.html`，1 個人對 4 部電腦，或者幾個人輪流用同一部機。
- **網上玩**：放上 GitHub Pages 之後，1–5 個人各自用自己部機一齊玩，冇人坐嘅位由電腦玩。

## 放上 GitHub Pages

1. 去 <https://github.com> 登入，撳右上角 **+** → **New repository**。
   - Repository name 例如 `find-friend`
   - 揀 **Public**（免費 GitHub Pages 要 public）
   - 撳 **Create repository**
2. 喺新 repo 嘅頁面撳 **uploading an existing file**，將呢個資料夾入面嘅檔案拖入去：
   - `index.html`、`style.css`、`README.md`、`basic rules.txt`
   - 成個 `js` 資料夾（`rules.js`、`ai.js`、`net.js`、`game.js`）
   - `.claude` 資料夾唔使上載
   - 撳 **Commit changes**
3. 去 repo 嘅 **Settings** → 左邊 **Pages**：
   - Source 揀 **Deploy from a branch**
   - Branch 揀 **main**，資料夾揀 **/ (root)**，撳 **Save**
4. 等一兩分鐘，Pages 頁面頂會出條網址，類似
   `https://你嘅帳號.github.io/find-friend/`

之後改咗檔案，再上載一次覆蓋舊檔就得，GitHub 會自動更新網站。

## 網上點樣一齊玩

1. 一個人打開網址 → 揀 **網上開房** → 入名 → **開房**，會得到一個 4 個字嘅**房間碼**同一條連結。
2. 將連結（或者房間碼）send 俾朋友。朋友打開 → **加入房間** → 入名同房間碼 → **入房**。
3. 人齊就由開房嗰個撳 **開始遊戲**。未夠 5 個人就由電腦補位；開始之後先入嚟嘅朋友會頂替電腦。

注意：

- **開房嗰部機係主機**，成局遊戲喺佢個瀏覽器度行。打緊嗰陣主機唔好閂咗個網頁（轉去其他分頁都得，不過可能會慢少少）。
- 有人斷線，電腦會即刻代佢打。佢用**同一個名**再入同一個房，就會坐返原本個位。
- 連線係瀏覽器之間直接連（WebRTC），配對用 PeerJS 嘅免費公共伺服器。少數公司或學校網絡可能會擋，連唔到嘅話試下轉用手機數據。
- 主機部機技術上睇得到所有人嘅牌，所以適合朋友之間玩。
