# App Store listing

What to paste into App Store Connect, per localization. Field limits: name and subtitle 30
characters, promotional text 170, keywords 100 (kept under 100 bytes here, to be safe with
CJK), description 4000.

## Version 1.1

- Marketing version **1.1**, build **5** (`ios/project.yml`; run `cd ios && xcodegen` after a change).
- `npm run build:ios` before archiving: Xcode bundles whatever is in `dist/`.

### What's New (English)

```
Table rules for your part of the world: pick Hong Kong, Taiwan or Philippines suit order in Settings. New players start on their region's.

Now in Traditional and Simplified Chinese.

Full game: new house rules: bombs, winner leads, pass and you're out, deuces cost double, and 4, 8 or 16-round matches.
```

## Chinese (Traditional) — zh-Hant

One localization serves both Taiwan and Hong Kong, so the name carries both names for the game:
大老二 (Taiwan) and 鋤大D (Hong Kong). Words in the name and subtitle are already indexed, so the
keywords do not repeat them.

**Name**

```
Tally Two：大老二・鋤大D
```

**Subtitle**

```
西部酒館的經典撲克牌，每日挑戰
```

**Promotional text**

```
新版本：香港、台灣、菲律賓花色規則任你選，全面支援繁體中文！和酒館三位老手一決高下，每天一副新牌，人人同一局。
```

**Keywords**

```
鋤大地,撲克,紙牌,卡牌,單機,離線,牛仔,Big Two,Pusoy
```

**Description**

```
歡迎光臨西部酒館！Tally Two 是經典的大老二（鋤大D），四人對局，你對上酒館三位常客：Dusty Vane、Marshal Cobb 和 Lucky Pearl。

【經典玩法】
每人十三張牌，3 最小、2 最大。出單張、對子或五張牌型（順子、同花、葫蘆、鐵支、同花順），壓過桌上的牌，或選擇過。最先出完手牌的人贏得這一局，其他人每剩一張牌就要賠分。

【你熟悉的規則】
• 花色大小可選香港、台灣或菲律賓規則
• 可開啟循環順子（A-2-3-4-5、2-3-4-5-6）
• 新玩家會自動套用所在地區的規則

【每日挑戰】
每天三局，全世界玩家拿到同一副牌。每天只有一次機會，看看你能贏多少，再把成績分享給朋友。

【為手機而生】
• 橫向握持，單手就能滑動選牌、往上一推就出牌
• 完全離線遊玩，不需網路
• 沒有廣告，不收集任何個人資料
• 三種對手程度：新手、老手、老千
• 支援觸覺回饋

【完整版（一次付費）】
• 老千級對手：全鎮最難纏的牌桌
• 房規：炸彈、贏家先出、一過到底、2 加倍、4／8／16 局賽制
• 完整的每日挑戰紀錄與最佳戰績
• 往日挑戰：補玩最近 30 天錯過的任何一天

拉張椅子坐下，發牌吧，夥計！
```

**What's New**

```
• 新增香港、台灣、菲律賓花色規則，可在「設定」中切換，新玩家自動套用所在地區規則
• 全面支援繁體中文及簡體中文
• 完整版新增房規：炸彈、贏家先出、一過到底、2 加倍、4／8／16 局賽制
```

**In-app purchase `tallytwo.fullgame`** (display name 30, description 45)

```
完整版
```

```
老千級對手、房規、完整每日紀錄與往日挑戰
```

**Screenshots**

Take them from a build with `?lang=zh-Hant` (or a device set to Traditional Chinese) at 6.9"
landscape, with `?seed=3` for a hand that leads. Suggested captions:

1. 西部酒館裡的大老二
2. 香港、台灣、菲律賓規則任你選
3. 每日挑戰：人人同一副牌
4. 滑動選牌，一推出牌
5. 完整版：老千級對手與房規
