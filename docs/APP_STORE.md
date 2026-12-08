# App Store listing

What to paste into App Store Connect, per localization. Field limits: name and subtitle 30
characters, promotional text 170, keywords 100 (kept under 100 bytes here, to be safe with
CJK), description 4000.

## Version 1.1

- Marketing version **1.1**, build **9** (`ios/project.yml`; run `cd ios && xcodegen` after a change).
  Build 7 was the first with the Game Center entitlement, build 8 added the full Lunar New Year
  dressing, build 9 the `tallytwo://` deep links the In-App Events need.
- In a draft review submission with both In-App Events, all three ready: Submit for Review
  (App Store Connect › Draft Submissions) sends them together.
- `npm run build:ios` before archiving: Xcode bundles whatever is in `dist/`.

### What's New (English)

```
Table rules for your part of the world: pick Hong Kong, Taiwan or Philippines suit order in Settings. New players start on their region's.

Game Center: a daily leaderboard and five achievements. Share your daily score like a Wordle.

Now in Traditional and Simplified Chinese.

Full game: new house rules: bombs, winner leads, pass and you're out, deuces cost double, and 4, 8 or 16-round matches.
```

## English (U.S.)

"Tally Two" alone gets no searches, so the name and subtitle carry the game's names. The
home-screen name stays "Tally Two" (`CFBundleDisplayName`). Keywords skip words already in the
name and subtitle.

**Name** (26)

```
Tally Two: Big 2 Card Game
```

**Subtitle** (30)

```
Pusoy Dos & Big Deuce, offline
```

**Promotional text** (162)

```
Big Two at a Wild West card table: three sharp regulars, Hong Kong, Taiwan or Philippine rules, and a fresh daily deal that everyone plays. No ads, fully offline.
```

**Keywords** (99)

```
big two,capsa,banting,dai di,tien len,cards,saloon,cowboy,western,daily,solo,climbing,poker,classic
```

**Description**

```
Welcome to the saloon. Tally Two is Big Two (Pusoy Dos, Big Deuce, Capsa Banting, Dai Di) at a Wild West card table: you against three regulars, Dusty Vane, Marshal Cobb and Lucky Pearl.

THE CLASSIC GAME
Thirteen cards each, 3 lowest, 2 highest. Play singles, pairs or five-card hands (straight, flush, full house, four of a kind, straight flush) to beat the table, or pass. First to empty their hand wins the round; everyone else pays for every card they still hold.

YOUR TABLE'S RULES
• Hong Kong, Taiwan or Philippines suit order
• Straights may wrap (A-2-3-4-5, 2-3-4-5-6)
• New players start on their region's rules
• In English, Traditional Chinese and Simplified Chinese

DAILY CHALLENGE
Three rounds a day, the same deal for everyone, one try. Climb the Game Center leaderboard and share your score with friends.

MADE FOR THE PHONE
• Landscape, one thumb: swipe to pick cards, flick up to play
• Fully offline, no internet needed
• No ads, no account, no personal data collected
• Three opponent levels: Greenhorn, Regular and Card sharp
• Haptics and Game Center achievements
• Close the app mid-game and pick up right where you left off

FULL GAME (one-time purchase)
• Card sharp opponents: the toughest table in the territory
• House rules: bombs, winner leads, pass and you're out, deuces cost double, 4, 8 or 16-round matches
• Your full daily history and best results
• Past challenges: play any of the last 30 days you missed

Pull up a chair, partner. The cards are dealt.

CREDITS
Music: "Wild West Music 1" by Pegonthetrack & ElvGames. Sound effects: AD Sounds. Tileset: Cute SCKR.
```

**Screenshots**: `store/en/6.9/` and `store/en/6.3/` (see Screenshots below).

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
• Game Center：每日排行榜與五個成就，每日戰績一鍵分享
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

**Screenshots**: `store/zh-Hant/6.9/` and `store/zh-Hant/6.3/` (see Screenshots below). They
replace the older uncaptioned set in `store/zh-Hant/`.

## Chinese (Simplified) — zh-Hans

Mainland China is not on sale (games there need an ISBN licence), so this serves Simplified
Chinese readers in Singapore, Malaysia and abroad, who call the game 锄大地 or 大老二.

**Name** (17)

```
Tally Two：锄大地・大老二
```

**Subtitle** (15)

```
西部酒馆的经典扑克牌，每日挑战
```

**Promotional text** (54)

```
和西部酒馆的三位常客一决高下！香港、台湾、菲律宾花色规则任你选，每天一副新牌，人人同一局。无广告，完全离线。
```

**Keywords** (72 bytes)

```
扑克,纸牌,卡牌,单机,离线,牛仔,西部,锄大D,Big Two,Pusoy
```

**Description**

```
欢迎光临西部酒馆！Tally Two 是经典的锄大地（大老二），四人对局，你对上酒馆三位常客：Dusty Vane、Marshal Cobb 和 Lucky Pearl。

【经典玩法】
每人十三张牌，3 最小、2 最大。出单张、对子或五张牌型（顺子、同花、葫芦、铁支、同花顺），压过桌上的牌，或选择过。最先出完手牌的人赢得这一局，其他人每剩一张牌就要赔分。

【你熟悉的规则】
• 花色大小可选香港、台湾或菲律宾规则
• 可开启循环顺子（A-2-3-4-5、2-3-4-5-6）
• 新玩家会自动套用所在地区的规则

【每日挑战】
每天三局，全世界玩家拿到同一副牌。每天只有一次机会，冲上 Game Center 排行榜，再把成绩分享给朋友。

【为手机而生】
• 横向握持，单手就能滑动选牌、往上一推就出牌
• 完全离线游玩，不需网络
• 没有广告，不收集任何个人数据
• 三种对手程度：新手、老手、老千
• 支持触觉反馈与 Game Center 成就

【完整版（一次付费）】
• 老千级对手：全镇最难缠的牌桌
• 房规：炸弹、赢家先出、一过到底、2 加倍、4／8／16 局赛制
• 完整的每日挑战记录与最佳战绩
• 往日挑战：补玩最近 30 天错过的任何一天

拉张椅子坐下，发牌吧，伙计！
```

**What's New**

```
• 新增香港、台湾、菲律宾花色规则，可在“设置”中切换，新玩家自动套用所在地区规则
• Game Center：每日排行榜与五个成就，每日战绩一键分享
• 全面支持简体中文及繁体中文
• 完整版新增房规：炸弹、赢家先出、一过到底、2 加倍、4／8／16 局赛制
```

**In-app purchase `tallytwo.fullgame`**

```
完整版
```

```
老千级对手、房规、完整每日记录与往日挑战
```

**Screenshots**: `store/zh-Hans/6.9/` and `store/zh-Hans/6.3/`.

## Screenshots

Six per language, landscape, at 6.9" (2868×1320) and 6.3" (2622×1206): title, table, daily,
WANTED poster, settings, how to play. The first three carry a caption. To remake them:

```
NODE_ENV=development node scripts/screenshots.mjs   # raw shots into .shots/ (gitignored)
python scripts/captions.py                          # captions, into store/<lang>/<size>/
```

The screenshot script needs a dev server, hence `NODE_ENV=development`: a shell with
`NODE_ENV=production` serves a build without the `window.__tally` hook it drives. The caption
script needs Pillow and fonttools.

| # | English | 繁體 | 简体 |
|---|---|---|---|
| 1 | Big Two in a Wild West saloon | 西部酒館裡的大老二 | 西部酒馆里的锄大地 |
| 2 | Swipe to pick, flick to play | 滑動選牌，一推出牌 | 滑动选牌，一推出牌 |
| 3 | A new daily deal, the same for everyone | 每日挑戰：人人同一副牌 | 每日挑战：人人同一副牌 |

## App previews

`store/<lang>/preview.mp4`: 28 s, 1920×886, 30 fps, H.264 with the game's music (stereo AAC).
One file serves both iPhone sizes. Poster frame: about 0:02 (the title). To remake them:
`NODE_ENV=development node scripts/preview.mjs [en,zh-Hant,zh-Hans]`. It plays seed 16, a deal
the player wins, and jump-cuts from the opening plays to the last few cards.

## In-App Events

Name 30, short description 50, long description 120. Event card image 1920×1080 and details
image 1080×1920, in `store/events/`. An event can be published up to 14 days before it starts
and last at most 31 days.

Both are created in App Store Connect as drafts, High priority, no purchase needed, purpose
*Attract new users* (one choice only). Both are in the draft submission with version 1.1.
App Store Connect requires a deep link for each: the app registers `tallytwo://`
(`ios/project.yml`, docs/SHELL.md `open`).

**1. Daily Challenge** — badge *Challenge*; Jan 22 9:00 AM – Feb 21 9:00 AM PST, 2027; publish
Jan 22 9:00 AM PST (launch day). Deep link: `tallytwo://daily` (opens the Daily challenge sheet).

| | English | 繁體 | 简体 |
|---|---|---|---|
| Name | Daily Challenge | 每日挑戰 | 每日挑战 |
| Short | Same deal for everyone. One try a day. | 人人同一副牌，每天只有一次機會 | 人人同一副牌，每天只有一次机会 |
| Long | Three rounds, the same deal for everyone, one try a day. Top the Game Center leaderboard and share your score. | 每天三局，全世界同一副牌，只有一次機會。衝上 Game Center 排行榜，再把戰績分享給朋友。 | 每天三局，全世界同一副牌，只有一次机会。冲上 Game Center 排行榜，再把战绩分享给朋友。 |

**2. Lunar New Year at the Saloon** — badge *Special Event*; Feb 5 8:00 AM – Feb 20 8:00 AM PST,
2027, which is Feb 6 to the end of Feb 20 in Hong Kong and Taiwan (New Year's Day to the Lantern
Festival, as `src/game/season.ts`); publish Jan 23 8:00 AM PST. Deep link: `tallytwo://title`
(opens the game). In the app (`src/phaser/festive.ts`):
lanterns and a greeting on the title, red-and-gold 福 card backs, a gold 福 printed on the felt and
a lantern garland behind the hand.

| | English | 繁體 | 简体 |
|---|---|---|---|
| Name | Lunar New Year at the Saloon | 酒館過新年 | 酒馆过新年 |
| Short | Lanterns are lit. Deal the family in. | 燈籠高掛，全家一起打大老二 | 灯笼高挂，全家一起锄大地 |
| Long | Red lanterns hang over the card table until the Lantern Festival. Play Big Two all holiday and take the daily each day. | 紅燈籠掛滿酒館，直到元宵。過年來幾局大老二，每天還有新的每日挑戰。 | 红灯笼挂满酒馆，直到元宵。过年来几局锄大地，每天还有新的每日挑战。 |

## Featuring nomination: Lunar New Year

App Store Connect › Distribution › Featuring › Nominations › Get Started. 1.0 went live Dec 8,
2026, so this is *New Content*, not an app launch. The festive dressing is already in the shipped
build and switches itself on by date (`src/game/season.ts`).

- **Type:** New Content
- **Name:** Lunar New Year at the Saloon
- **Publish date:** Feb 5, 2027 (8:00 AM PST = Feb 6, 0:00 in Hong Kong and Taiwan)
- **Countries or regions:** Hong Kong, Taiwan, United States, Canada, Singapore, Malaysia,
  Australia, United Kingdom, Philippines (not mainland China: the app isn't sold there)
- **Related In-App Events:** Lunar New Year at the Saloon; Daily Challenge
- **Supplemental materials:** a shared folder with `store/events/*-lny-*.png`, `store/*/preview.mp4`
  and festive screenshots (`?season=lny` shows the dressing on any day)

**Description** (849)

```
Big Two (大老二, 鋤大D, Pusoy Dos) is the card game families play together every Lunar New Year. Tally Two brings it to iPhone as a hand-drawn pixel-art Wild West saloon, and for the holiday the saloon dresses up: from New Year's Day (Feb 6) to the Lantern Festival (Feb 20), red lanterns and a New Year greeting hang over the title, the cards wear red-and-gold 福 backs, a gold 福 is printed on the felt and a lantern garland runs behind your hand.

The daily challenge deals everyone the same cards each day, with a Game Center leaderboard and Wordle-style sharing, so families apart for the holiday can play the same hands and compare scores.

Fully localized in Traditional and Simplified Chinese, with Hong Kong, Taiwan and Philippine table rules picked from the player's region. Free to play, no ads, no account, no data collected, and fully offline.
```

## App Review notes (Guideline 4.2)

The app is a WKWebView, so say up front that it is a complete native game, not a website:

```
Tally Two is a complete, self-contained game. Everything (game engine, opponent AI, art, music and sound) is bundled in the app and runs fully offline; no website or remote content is loaded, and there is no account or sign-in.

It uses native iOS features: haptic feedback on every play, StoreKit in-app purchase (tallytwo.fullgame, a one-time unlock; Restore Purchases is on the unlock sheet, reached from Settings > Full game), a Game Center daily leaderboard and achievements, the system share sheet for daily results, and the App Store review prompt.

To try it: tap "Deal me in" for a match against three AI opponents, or "Daily challenge" for the day's shared deal. The full game unlocks Card sharp opponents, house rules (Settings) and past daily challenges.
```

## Age rating

Rated **4+**. Checked in App Store Connect for 1.1: every feature *No* (parental controls, age
assurance, web access, user-generated content, social media, messaging, location, advertising),
every content category *None*, Gambling and Loot Boxes *No*.

**Simulated Gambling** stays *None* (decided): Big Two is scored in points with no wagering. If
review objects to the WANTED poster's "$9 reward", answer *Infrequent* (a higher rating) or
change the "$" to points.
