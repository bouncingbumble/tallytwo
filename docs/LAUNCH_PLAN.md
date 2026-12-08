# Launch plan

How to get the most players from day 1 on the App Store. App Store ID **6841256211**
(https://apps.apple.com/app/id6841256211). Tick items off as they are done.

## The app

- **Product:** Big Two in a pixel-art saloon: three AI opponents, a seeded daily challenge (same deal
  for everyone), regional suit orders (Hong Kong, Taiwan, Philippines), house rules, English plus
  Traditional and Simplified Chinese, offline, no ads, no data collection.
- **Model:** free download, $1.99 one-time unlock (`tallytwo.fullgame`). Keep it free: a paid
  download would cut installs hard.
- **Edge over other Big Two apps** (most are free with ads and virtual-chip economies; check the
  current top results): no ads, no tracking, no fake gambling chips, the art, offline play, the
  daily challenge and regional rules.

## Audiences, ranked for an iPhone launch

| # | Audience | Why | What they search for |
|---|---|---|---|
| 1 | Hong Kong and Taiwan | Household game, high iPhone share, people pay for apps | 大老二, 鋤大D, 鋤大地, 撲克 |
| 2 | Chinese diaspora (US, CA, AU, UK, SG, MY) | Learned it as kids, mostly iPhone, play it at Lunar New Year | big two, big 2, 大老二, 锄大地 |
| 3 | Philippines (Pusoy Dos) | Huge player base, but mostly Android and less spending | pusoy dos, pusoy, big 2 |
| 4 | Western casual card players | The cowboy theme is the hook, but they don't know the game | card game offline, cowboy, saloon |
| ✗ | Mainland China | Games need a government license (ISBN): leave China out of the regions in App Store Connect | — |

## Timing: Lunar New Year

Lunar New Year 2027 is **Feb 6**, and Big Two is a family game over the holiday. **Launch on
Fri Jan 22, 2027**, two weeks ahead. From New Year's Day to the Lantern Festival (Feb 6–20) the
saloon dresses up (`src/game/season.ts` decides when, `src/phaser/festive.ts` paints it;
`?season=lny` shows it any day): lantern garlands and a greeting on the title, red-and-gold 福 card
backs, a gold 福 printed on the felt, lanterns along the wall behind the hand.

### Now (early December)

- [ ] 1. Featuring request in App Store Connect (Featuring Nominations, "New content"); Apple asks for
  at least 3 weeks' notice. Pitch: hand-made, ad-free, privacy-first Big Two, localized for Hong
  Kong and Taiwan, launching for Lunar New Year.
- [ ] 2. Get the build approved before about Dec 20 (review slows over the holidays). The draft
  submission (1.1 build 9 and both In-App Events) is ready: press Submit for Review. Then open
  **pre-orders**: every pre-order downloads on launch day and counts toward day-1 chart rank.
  Only possible if 1.0 has never been released.
- [ ] 3. External TestFlight beta in Hong Kong and Taiwan communities: day-1 downloads and first reviews.

### Before launch: store listing

- [x] 4. English listing in `docs/APP_STORE.md`: name `Tally Two: Big 2 Card Game` (the
  home-screen name stays "Tally Two"), subtitle `Pusoy Dos & Big Deuce, offline`.
  - [x] Pasted into App Store Connect (name, subtitle, promo, keywords, description).
- [x] 5. Simplified Chinese listing (锄大地, 大老二) in `docs/APP_STORE.md`.
  - [x] zh-Hans localization added in App Store Connect and pasted.
- [x] 6. Screenshots for every language, 6.9" and 6.3", first three captioned:
  `store/<lang>/<size>/` (`scripts/screenshots.mjs`, then `scripts/captions.py`).
  - [x] Uploaded for every language (the required 6.1"/6.3" set, which App Store Connect uses
    for every iPhone size); the old uncaptioned sets are gone.
- [x] 7. A 28 s app preview per language, 1920×886: the title, a deal, taps and flicks, a win and
  the WANTED poster, with the music. `store/<lang>/preview.mp4` (`scripts/preview.mjs`).
  - [x] Uploaded for every language.
- [x] 8. In-App Events text and art (`docs/APP_STORE.md`, `store/events/`): the Daily Challenge
  (Jan 22 – Feb 21) and "Lunar New Year at the Saloon" (Feb 6–20), with lanterns in the game.
  - [x] Both created in App Store Connect, all three languages, as drafts.
  - [x] In the draft submission with 1.1, deep links `tallytwo://daily` and `tallytwo://title`.
- [x] 9. Age-rating answers drafted in `docs/APP_STORE.md`.
  - [x] Questionnaire checked: 4+, Simulated Gambling *None*.

### Before launch: code

- [x] 10. Share like Wordle: the daily result carries `Tally Two Daily #N` and a store link,
  and opens the native share sheet (the app's, else the browser's, else the clipboard). From the
  next builds the link is `…/tallytwo/get` (`public/get.html`), which sends iPhones to the App
  Store, Android to Google Play and anything else to the web game; build 9 still links the App Store.
- [x] 11. Review prompt (`AppStore.requestReview`) at a happy moment: a match won, a daily won,
  or the third daily finished. Apple shows it at most three times a year.
- [x] 12. Game Center: a daily leaderboard and achievements (see below), set up in App Store Connect.
- [x] 13. Smart App Banner (`<meta name="apple-itunes-app">`) in `index.html`, so web visitors are
  pointed to the App Store.

**Game Center setup in App Store Connect** (the IDs the app reports, `src/game/milestones.ts`):

- [x] Game Center turned on for version 1.1.
- [x] Leaderboard `tallytwo.daily`, shown as "Daily Challenge": recurring, one day long,
  restarting daily from 2026-12-04 08:00 PST (midnight in Hong Kong and Taiwan), best score,
  high to low, integer, suffix "point"/"points", English (U.S.).
- [x] Achievements, 100 points each, visible, English (U.S.), images in `store/game-center/`:
  - `tallytwo.match.won`: "Top of the Table" (win a match)
  - `tallytwo.match.cardsharp`: "Card Sharp's Bane" (win a match against Card sharps)
  - `tallytwo.daily.played`: "Daily Regular" (finish a daily challenge)
  - `tallytwo.daily.won`: "Most Wanted" (finish first in a daily challenge)
  - `tallytwo.daily.streak7`: "Keeps the Lamp Lit" (play the daily seven days running)
- [x] Build 9 (Game Center since build 7, the Lunar New Year dressing since 8, deep links in 9)
  uploaded and selected for 1.1.
- [x] Traditional and Simplified Chinese for the leaderboard (每日挑戰 / 每日挑战, suffix 分) and
  every achievement: 牌桌之首, 老千剋星 / 老千克星, 每日常客, 頭號通緝犯 / 头号通缉犯,
  燈火不熄 / 灯火不熄.

## Launch week

- [ ] Apple Search Ads: a small budget on exact-match `big two`, `pusoy dos`, `大老二`, `鋤大D`.
- [ ] Hong Kong and Taiwan: LIHKG, PTT, Dcard, Threads; a press release to Bahamut GNN, 4Gamers,
  unwire.hk.
- [ ] English-speaking: r/iosgaming, r/pixelart, r/Philippines (Pusoy Dos nostalgia),
  r/singapore, r/HongKong, TouchArcade, Show HN (ad-free, offline, Phaser 4).
- [ ] Press kit page on GitHub Pages, with promo codes for the full game.
- [ ] Short videos: "Big Two, but you're a cowboy" on TikTok, Reels and Threads around Lunar New Year.

## After launch

- [ ] Product Page Optimization: A/B test the icon and the first screenshot.
- [ ] A recurring In-App Event; reply to reviews.
- [ ] A way to open the Game Center leaderboard from the Daily challenge sheet.
- [ ] Android next: the Philippines, Malaysia and Indonesia ("Capsa Banting") are mostly Android;
  `docs/SHELL.md` already covers an Android shell.

## Risks to fix before submitting

- [x] Guideline 4.2 (minimum functionality): review notes in `docs/APP_STORE.md`: fully bundled,
  offline, native haptics, StoreKit, Game Center.
  - [x] Added to App Review Information, alongside the existing notes and screen recording.
- [x] `NSAllowsLocalNetworking` and the "development server" usage description are Debug-only now:
  a Release build strips them from its Info.plist (`ios/project.yml`).
- [ ] `?purchases=test` unlocks the full game for free on the public GitHub Pages build; consider
  limiting it to dev builds.
