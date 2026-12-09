<a name="en"></a>

# Find a Friend (5 players, 3 decks)

**English** · [中文（往下看）](#zh)

A card game that runs in the browser, with nothing to install. You can play:

- **On this device**: 1 person against 4 computer players, or several people taking turns on the same device.
- **Online**: 1–5 people, each on their own device. The computer fills any empty seats.

The game is available in 繁體中文, 简体中文, English (US), English (UK), Español, Français, Deutsch and Italiano.

## Rules

### Basics

- **Players and cards**: 5 players and 3 decks including jokers (162 cards). Each player gets 31 cards; 7 go to the kitty.
- **Point cards**: 5 = 5 points, 10 and K = 10 points. There are 300 points in total.
- **Levels**: every player has their own level, starting at 2. Each hand is played at the **dealer's level**.

### Declaring trump

- You can declare while the cards are being dealt. If several people share one device, they take turns declaring after the deal. There are a few seconds after the deal to override.
- Declare by showing cards of the current level (e.g. 2s when playing 2). More cards of one suit are stronger: 1 card < 2 cards < 3 cards.
- Two or more identical jokers declare **no trump**: small-joker pair > level pair, big-joker pair > small-joker pair, three > two.
- In the first hand, the strongest declarer becomes the dealer.

### Trump order

Big joker > small joker > level card of the trump suit > level cards of other suits > trump suit A, K … 2. With no trump, only jokers and level cards are trumps.

### Kitty and calling a friend

- **Kitty**: the dealer picks up the 7 kitty cards, then buries 7 cards.
- **Calling a friend**: the dealer names "the Nth copy of a card". Whoever plays that copy becomes the dealer's friend (2 vs 3). If the dealer plays it, it becomes 1 vs 4. Until the friend appears, nobody knows the teams.

### Leading

The dealer leads first. Combinations:

| Combination | Example |
|---|---|
| Single | 9 |
| Pair | 99 |
| Triple | 999 |
| Tractor (consecutive pairs) | 99+1010 |
| Triple tractor (consecutive triples) | 999+101010 |
| Mixed tractor (consecutive pairs and triples, with at least one of each) | 99+101010, 999+1010, 99+101010+JJ, 99+101010+JJJ |

- **Throw**: you can lead several top groups of one suit together. If someone can beat any of the groups, you must play your smallest group instead.
- Within trumps, cards count as consecutive the same way as for tractors. For example, with hearts as trump and playing 2, ♥AA and ♣222 are consecutive.

### Following

- You must follow suit. If you have a pair you must play a pair; the same goes for triples and tractors. If you have a matching mixed tractor, you must play it.
- If you are void in the suit, you can discard anything or play trumps. Only the same combination can win.

### Beating a mixed tractor

- The leader sets the combination.
- To win, you need a mixed tractor with the same number of pairs and triples and a higher top rank. The order does not matter: 99+101010 (2+3) is beaten by JJJ+QQ (3+2) or JJ+QQQ (2+3).
- A plain tractor or triple tractor cannot beat a mixed tractor.

### Kitty bonus

If the opponents win the last trick, they get the kitty points × 2 × (size of the largest group in the last lead):

| Largest group | Multiplier |
|---|---|
| Single | ×2 |
| Pair | ×4 |
| Triple | ×6 |
| Tractor (2 pairs) | ×8 |
| Mixed tractor 2+3 | ×10 |
| Triple tractor 3+3 | ×12 |
| Mixed tractor 2+3+2 | ×14 |

### Leveling up (based on the opponents' total)

| Opponents' points | Result |
|---|---|
| 0 | Each player on the dealer's side goes up 3 levels |
| 5–55 | Dealer's side goes up 2 levels |
| 60–115 | Dealer's side goes up 1 level |
| 120–175 | Opponents take over (no level change) |
| 180 and up | Opponents take over and gain 1 level for every extra 60 points |

If the dealer holds alone (1 vs 4), the level gain is doubled.

### Next dealer and winning

- If the dealer's side holds, the **friend** deals the next hand. After a 1 vs 4 hand, the dealer continues.
- If the opponents take over, the next opponent after the dealer becomes the dealer.
- The first player to go past A wins the match.

### Strategy (not a rule)

Dealers often void a suit when burying and then call that suit's A, so players tend to assume the dealer is void in the friend's suit. Don't bury too many points, though. The computer plays this way too, but not every time.

## Features

- **Hints** (top right): choose "auto-select" (a suggestion is pre-selected), "must-play only", or "off".
- **Notes**: during play, each seat has small "Void" boxes. Click to mark which suits you think that player is out of. They are only for you.
- **Last trick** and **Kitty** (only the dealer can see it): buttons at the top right.
- **Play history**: every card played in this hand or any earlier hand of the match (pick the hand from a menu). It shows how many copies of each card have been played (3 of each; a card turns grey once all are out), plus a trick-by-trick record of who played what, who won and how many points.
  This can be turned off before the game starts (the “Allow viewing the full play history” option on the start screen, or in the host’s room). When it is off, the button is hidden and players can only look at the **Last trick**.
- **Language**: choose at the top right or on the start screen. Online, each player can use their own language.

## How the computer plays

The computer players follow strategies, not fixed rules. Most decisions have some randomness, so they don't play the same way every time.

**When leading**
- It counts the cards already played to work out which of its cards are certain to be highest. It often **throws** several sure winners of one suit together (e.g. AA plus 1010 once every K, Q and J is out), but not every time.
- It prefers to lead **side-suit triples, tractors and mixed tractors**. Others need the same combination in one hand to beat them, and they force opponents to break their pairs.
- Early in a hand it assumes nobody is void in a side suit yet. If that suit also has an A (or another sure winner), it may lead the A first and the combination next, or **throw them together** (e.g. A + 7788, A + JJ1010, A + 555). If the throw fails, it only has to play the combination it would have led anyway.
- When it has nothing good to lead and wants to pass the lead to a teammate (e.g. the friend to the dealer), it leads a small single in a suit that teammate is known to be **void** in, so they can trump it. It avoids suits the teammate can still follow. If the friend has no cards in the dealer's void suit, or the opponents are void there too, it leads a small single trump instead (the dealer usually holds the most trumps).
- As a **defender** early in a hand, it mainly leads the suits the dealer still holds, so the dealer has to follow and can't trump. The exception is when it has strong combinations: then it tries to win the lead and play them.
- It doesn't rush to play its top trumps or jokers. It often holds them for later, and splits joker pairs and triples to play them one at a time.

**When following**
- It tries to keep pairs and triples, especially big pairs, trump pairs and pairs that could become a tractor. It sometimes gives away 5 points rather than break a pair.
- But it is not a fixed rule: it sometimes breaks a small pair (e.g. 33) to keep a big single.
- In a **long** side suit it keeps combinations and point cards for later. In a **short** side suit it is more willing to break pairs, and when its teammate is winning it gives away points from short suits first.

**As the dealer**
- When burying, it usually voids one side suit and then calls that suit's A as the friend. If that suit holds a tractor, mixed tractor or triple, it looks at another suit instead. It also avoids burying too many points.

**As the friend**
- Holding the friend card doesn't mean jumping out straight away. Like a real player, it may collect points first and watch the score:
  - With a good hand (many trumps, jokers and level cards) it tends to jump out and help the dealer.
  - If the opponents already have many points and the dealer's side looks unlikely to hold, it stays quiet and plays with the opponents.
  - When the score is close it may hold back, so nobody levels up and at least it doesn't lose.
- Once revealed, it helps the dealer win as many points as possible and keeps the other three down, leading As and strong combinations early.

**Guessing the teams**
- Until the friend appears, each computer guesses who the friend is from how people play (for example, who gives points to the dealer's tricks).

## Playing together online

1. One person opens the page → **Host online** → enters a name → **Open room**. They get a 4-character **room code** and a link.
2. Send the link (or the code) to your friends. They open it → **Join a room** → enter a name and the code → **Join**.
3. When everyone is in, the host presses **Start game**. Human players get **random seats**. The computer fills any empty seats, and friends who join after the start replace a computer player.

Notes:

- **The host's device runs the game** in its browser. The host must keep the page open while playing (switching to another tab is fine, but may be a little slower).
- If someone disconnects, the computer plays for them straight away. When they rejoin the same room with the **same name**, they get their seat back.
  If the connection drops, the page reconnects automatically (it keeps trying for about a minute). If the host's link to the matchmaking server drops for a moment, the host re-registers the same room code automatically. The host must keep the page open: closing it ends the room.
- Devices connect to each other directly (WebRTC), using the free public PeerJS server to find each other. Some company or school networks block this; if you can't connect, try mobile data.
- The host's device can technically see everyone's cards, so this is best for playing with friends.

---

<a name="zh"></a>

# 找朋友（五人三副牌）

[English（回到上面）](#en) · **中文**

純網頁遊戲，無需安裝。可以：

- **本機玩**：1 人對 4 個電腦玩家，或者多人輪流使用同一部裝置。
- **網上玩**：1–5 人各自用自己的裝置一起玩，空位由電腦補上。

## 規則

### 基本

- **人數與牌**：5 人，3 副牌（連大小王共 162 張），每人 31 張，留 7 張底牌。
- **分數牌**：5 = 5 分，10 和 K = 10 分，全副共 300 分。
- **級數**：每人各自記級，由 2 開始。每局打**莊家的級數**。

### 亮主

- 一邊發牌一邊可以搶亮（同一部裝置有多於一個真人時，發完牌後輪流亮主）。發完牌後還有數秒可以反主。
- 亮級牌（例如打 2 就亮 2），同花色張數越多越大：1 張 < 2 張 < 3 張。
- 兩張或以上同款王可以亮**無主**：小王對 > 級牌對，大王對 > 小王對，三張 > 兩張。
- 首局亮主最大的玩家做莊。

### 主牌大小

大王 > 小王 > 主花色級牌 > 副花色級牌 > 主花色 A, K … 2。無主時只有王和級牌是主牌。

### 扣底與叫朋友

- **扣底**：莊家拿起 7 張底牌，再扣回 7 張。
- **叫朋友**：莊家指定「第 N 張某張牌」，誰出了那一張就是朋友（2 打 3）。如果莊家自己出了，就變成 1 打 4。朋友出現之前，沒有人知道誰和誰同隊。

### 出牌

莊家先出。牌型：

| 牌型 | 例子 |
|---|---|
| 單張 | 9 |
| 對子 | 99 |
| 三條 | 999 |
| 拖拉機（連續對子） | 99+1010 |
| 三連（連續三條） | 999+101010 |
| 混合拖拉機（連續的對子和三條，兩者都要有） | 99+101010、999+1010、99+101010+JJ、99+101010+JJJ |

- **甩牌**：同一門內多組最大的牌可以一起出。如果有人能打過其中一組，就要改出最小的一組。
- 主牌內的相連計法與拖拉機相同，例如主紅心、打 2 時，♥AA 和 ♣222 也算相連。

### 跟牌

- 必須跟同一門。有對子要跟對子、有三條要跟三條、有拖拉機要跟拖拉機、有同款混合拖拉機一定要出。
- 沒有該門時可以墊牌，或者用主牌殺。牌型相同才算贏。

### 混合拖拉機怎樣打贏

- 牌型由首家決定。
- 要用對子和三條數量相同、最大一級更大的混合拖拉機才能贏，次序不限：99+101010（2+3）可以被 JJJ+QQ（3+2）或 JJ+QQQ（2+3）打贏。
- 普通拖拉機或三連打不贏混合拖拉機。

### 摳底

最後一輪如果由閒家贏，底牌分 × 2 ×（最後一輪首家最大一組的張數）加給閒家：

| 最大一組 | 倍數 |
|---|---|
| 單張 | ×2 |
| 對子 | ×4 |
| 三條 | ×6 |
| 拖拉機（2 對） | ×8 |
| 混合拖拉機 2+3 | ×10 |
| 三連 3+3 | ×12 |
| 混合拖拉機 2+3+2 | ×14 |

### 升級（按閒家總分）

| 閒家得分 | 結果 |
|---|---|
| 0 | 莊家方每人升 3 級 |
| 5–55 | 莊家方升 2 級 |
| 60–115 | 莊家方升 1 級 |
| 120–175 | 閒家上台（不升級） |
| 180 起 | 閒家上台，每多 60 分閒家多升 1 級 |

1 打 4 守住，升級加倍。

### 做莊與勝出

- 莊家方守住：下一局由**朋友**做莊；1 打 4 守住則由莊家繼續做莊。
- 閒家上台：由莊家下家的閒家做莊。
- 第一個打過 A 的玩家贏得整場。

### 策略（不是規則）

莊家通常在扣底時盡量絕一門，再叫該門的 A 做朋友，所以大家會估計莊家已絕了叫朋友的那一門；但也不要扣太多分。電腦也會這樣打，但不是每次都這樣。

## 遊戲功能

- **提示**：右上角可以選「自動選牌」（預先選好建議）、「只標必出」或「關」。
- **筆記**：出牌期間每個座位下方有「絕門」小格，點一下就會標記，純粹供你自己記錄誰絕了哪一門。
- **上一輪**、**底牌**（只有莊家看得到）：右上角的按鈕。
- **出牌紀錄**：查看本局或之前任何一局出過的所有牌（可在選單揀選哪一局），包括每種牌已出了多少張（每種 3 張，出完會變灰），以及逐輪記錄（誰出了甚麼、誰贏、得多少分）。
  開局前可以關閉這個功能（開始畫面或者房主房間裏的「允許查看全部出牌紀錄」）。關閉後不會顯示這個按鈕，玩家只可以看**上一輪**。
- **語言**：在右上角或開始畫面選擇 繁體中文、简体中文、English (US)、English (UK)、Español、Français、Deutsch、Italiano。網上玩時每人可以使用自己的語言。

## 電腦怎樣打

電腦玩家按策略出牌，而不是死規則。大部分決定都帶有隨機成分，所以每次打法不一定一樣。

**首家出牌**
- 會根據已出過的牌，計算哪些牌肯定最大。同一門有幾組肯定最大的牌時，多數會一起**甩牌**（例如 K、Q、J 出完後的 AA＋1010），但不是每次都甩。
- 優先出**副牌的三條、拖拉機、混合拖拉機**：其他人要在同一人手上有同款牌型才打得贏，又可以迫對手拆對。
- 開局時假設大家都未絕任何一門副牌。如果那一門同時有 A（或其他肯定最大的牌），可能會先打 A、下一手再出牌型，或者直接**一起甩**（例如 A＋7788、A＋JJ1010、A＋555）。甩不成功的話，只需要出那組牌型，本來也會出。
- 沒有好牌打、想讓隊友上手時（例如朋友想讓莊家上手），會出隊友已**絕**那一門的細單張，讓隊友殺；不會出隊友明知未絕的那一門。如果朋友自己也沒有莊家絕了的那一門，或者對手也絕了那一門，就改為出一隻細單張主牌（莊家通常主牌最多）。
- 做**閒家**時，開局主力打莊家未絕的那幾門，莊家要跟牌，不能殺。除非手上有好的組合牌，就會設法上手，打出自己的強牌。
- 最大的主牌和王不會急着打，多數留作後手；一對或三張王有時會拆開一張張打。

**跟牌**
- 盡量保留對子和三條，尤其是大對、主牌對子和可以連成拖拉機的對子；有時寧願送 5 分也保留一對。
- 但不是死規則：有時會拆細對（例如 33），留住大單張。
- **長的副牌**會保留組合和分數牌遲些用；**短的副牌**較肯拆對，隊友贏緊時會先墊短門的分給隊友。

**做莊家**
- 扣底時通常絕一門副牌，再叫那一門的 A 做朋友。如果那一門有拖拉機、混合拖拉機或三條，就會改為考慮另一門；也會避免扣太多分。

**做朋友**
- 手上有朋友牌不一定立即跳出來，會像真人一樣先拿分、看比分：
  - 牌好（主牌、王、級牌多）→ 傾向跳出來幫莊家。
  - 閒家已拿了很多分、莊家方很難守住 → 不跳，留在閒家一起贏。
  - 比分接近時也可能不跳：大家都不升級，至少不會輸。
- 現身後會以幫莊家拿最多分為首要，壓制其餘三家，A 和好牌型會早點打。

**估朋友**
- 朋友現身前，每個電腦會按大家的出牌估計誰是朋友（例如誰把分墊給莊家贏的那一輪）。

## 網上一起玩的方法

1. 一人打開網址 → 選 **網上開房** → 輸入名字 → **開房**，會得到一個 4 個字元的**房間碼**和一條連結。
2. 把連結（或房間碼）傳給朋友。朋友打開後 → **加入房間** → 輸入名字和房間碼 → **加入**。
3. 人齊後由開房的人按 **開始遊戲**，所有真人會**隨機分配座位**。不足 5 人時由電腦補位；遊戲開始後才加入的朋友會替代電腦。

注意：

- **開房的裝置是主機**，整局遊戲在它的瀏覽器中運行。遊戲期間主機不要關閉網頁（切換到其他分頁也可以，但可能會稍慢）。
- 有人斷線時，電腦會立即代打。他用**同一個名字**再加入同一個房間，就會坐回原來的位置。
  斷線後網頁會自動重新連線（大約一分鐘內會不斷再試）。主機和配對伺服器短暫斷線的話，也會自動用同一個房間碼重新登記。開房的人不可以關閉網頁，否則房間就會解散。
- 連線是瀏覽器之間直接連接（WebRTC），配對使用 PeerJS 的免費公共伺服器。少數公司或學校網絡可能會封鎖，連不上的話可以改用手機數據。
- 主機裝置在技術上可以看到所有人的牌，所以適合朋友之間玩。
