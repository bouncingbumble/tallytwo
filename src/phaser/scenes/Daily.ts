/**
 * The daily challenge's sheet: what today's is, whether it has been played (and the score), the
 * player's record on this device (played, streak, best, average, wins), and the board of their
 * best days with today's row picked out. Play starts today's through the title's doors
 * (services.dailyRequest); it is only offered while today's has not been started. Without Full
 * house the record and the board cover the last week only; Past challenges opens the archive.
 */
import { COPY } from "../../game/copy";
import { FREE_HISTORY_DAYS, canUse } from "../../game/unlock";
import { shareToday } from "../share";
import { openUnlock } from "./Unlock";
import { signed } from "../table/Seat";
import { text } from "../paint";
import { CSS, FS_BODY, FS_EM, FS_MIN, TAP, WESTERN } from "../theme";
import { target } from "../probe";
import { Button } from "../widgets";
import { SheetScene } from "./sheet";

const t = COPY.daily;
const PLACES = ["1st", "2nd", "3rd", "4th"];
const ROW_H = 30;

/** "Saturday 29 November", in the player's own language. */
function longDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  try {
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  } catch {
    return day;
  }
}

/** "29 Nov". */
function shortDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  try {
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: y === new Date().getFullYear() ? undefined : "numeric" });
  } catch {
    return day;
  }
}

export class DailyScene extends SheetScene {
  constructor() {
    super("Daily");
  }

  protected build(): number {
    const { daily, dailyRequest, unlock, sheet } = this.app;
    // buying the full game from here opens the whole record: draw again
    this.watch(unlock, () => this.scene.restart({ resumed: true, carry: this.carry() }));
    const full = canUse(unlock.unlocked, "dailyHistory");
    const recent = full ? undefined : FREE_HISTORY_DAYS;
    const c = this.content;
    const w = this.innerW;
    let y = this.top;
    const today = daily.today;
    const mine = daily.todays;

    c.add(text(this, 0, y, t.title, { size: 26, font: WESTERN, color: CSS.amber }));
    y += 40;
    c.add(text(this, 0, y, longDay(today), { size: FS_BODY, color: CSS.dust }));
    y += 28;
    const blurb = text(this, 0, y, t.blurb, { size: FS_BODY, wrap: w, lineHeight: 1.4 });
    c.add(blurb);
    y += Math.round(blurb.height) - 4 + 14;

    // today: play it, it is under way, or how it went
    if (!mine) {
      c.add(text(this, 0, y, t.notYet, { size: FS_EM, color: CSS.bone }));
      y += 30;
      const play = new Button(this, 0, y, w, TAP, t.play, {
        kind: "primary",
        onClick: () => {
          this.close();
          dailyRequest.set({ day: today, practice: false });
        },
      });
      c.add(play);
      target(this, "daily.play", play, { w, h: TAP });
      y += TAP + 10;
    } else if (!mine.done) {
      c.add(text(this, 0, y, t.inProgress(mine.rounds), { size: FS_EM, color: CSS.bone, wrap: w }));
      y += 30;
      c.add(text(this, 0, y, t.comeBack, { size: FS_BODY, color: CSS.dust }));
      y += 32;
    } else {
      // how it went, and Share score beside it
      const shareW = 200;
      c.add(text(this, 0, y + 6, t.today(mine.total, mine.place), { size: FS_EM, color: CSS.amber, bold: true, wrap: w - shareW - 12 }));
      c.add(text(this, 0, y + 34, t.comeBack, { size: FS_BODY, color: CSS.dust }));
      const share: Button = new Button(this, w - shareW, y, shareW, TAP, COPY.share.button, { kind: "primary", size: FS_BODY, onClick: () => shareToday(this, share, COPY.share.button) });
      c.add(share);
      target(this, "daily.share", share, { w: shareW, h: TAP });
      y += Math.max(TAP, 62) + 10;
    }

    // past days (the archive), and the full game when it is not owned
    const half = Math.floor((w - 10) / 2);
    const past = new Button(this, 0, y, full ? w : half, TAP, t.past, { kind: "normal", size: FS_BODY, onClick: () => sheet.set("archive") });
    c.add(past);
    target(this, "daily.past", past, { w: full ? w : half, h: TAP });
    if (!full) {
      const get = new Button(this, w - half, y, half, TAP, COPY.unlock.button, { kind: "ghost", size: FS_BODY, onClick: () => openUnlock(this.app, "daily") });
      c.add(get);
      target(this, "daily.unlock", get, { w: half, h: TAP });
    }
    y += TAP + 18;

    // the record: five numbers in a row
    const s = daily.stats(recent);
    const cells: [string, string][] = [
      [t.played, String(s.played)],
      [t.streak, String(s.streak)],
      [t.best, s.best === null ? "–" : signed(s.best)],
      [t.average, s.average === null ? "–" : (s.average > 0 ? "+" : "") + s.average],
      [t.wins, String(s.wins)],
    ];
    const cw = w / cells.length;
    cells.forEach(([label, value], i) => {
      c.add(text(this, cw * i + cw / 2, y, value, { size: 24, color: CSS.bone, bold: true, align: "center" }).setOrigin(0.5, 0));
      c.add(text(this, cw * i + cw / 2, y + 32, label, { size: FS_MIN, color: CSS.dust, align: "center" }).setOrigin(0.5, 0));
    });
    y += 32 + 26;
    c.add(this.add.rectangle(0, y, w, 1, 0xc9b08a, 0.18).setOrigin(0, 0));
    y += 14;

    // the board: best days first, today's in amber
    c.add(text(this, 0, y, t.board, { size: FS_BODY, color: CSS.dust, bold: true }));
    y += 26;
    const best = daily.best(10, recent);
    if (!best.length) {
      const empty = text(this, 0, y, t.empty, { size: FS_BODY, color: CSS.dust, wrap: w });
      c.add(empty);
      y += Math.round(empty.height) - 4 + 12;
    } else {
      const cols = [0, 36, w * 0.62, w];
      const heads = ["#", t.day, t.score, t.place];
      heads.forEach((hd, i) => c.add(text(this, cols[i], y, hd, { size: FS_MIN, color: CSS.dust, bold: true }).setOrigin(i >= 2 ? 1 : 0, 0)));
      y += 22;
      best.forEach((r, i) => {
        const isToday = r.day === today;
        const color = isToday ? CSS.amber : CSS.bone;
        c.add(this.add.rectangle(0, y, w, 1, 0xc9b08a, 0.12).setOrigin(0, 0));
        const cellsRow = [String(i + 1), isToday ? `${shortDay(r.day)} · today` : shortDay(r.day), signed(r.total), r.place ? PLACES[r.place - 1] : "–"];
        cellsRow.forEach((v, j) => c.add(text(this, cols[j], y + 5, v, { size: FS_EM, color, bold: isToday || j === 2 }).setOrigin(j >= 2 ? 1 : 0, 0)));
        y += ROW_H;
      });
      y += 8;
    }

    // without the full game: only the last week, and an offer of the rest
    if (!full) {
      const more = text(this, 0, y, COPY.unlock.dailyMore, { size: FS_BODY, color: CSS.dust, wrap: w });
      c.add(more);
      y += Math.round(more.height) - 4 + 10;
    }

    y += 8;
    const done = new Button(this, 0, y, w, TAP, COPY.settings.done, { kind: "ghost", onClick: () => this.close() });
    c.add(done);
    target(this, "daily.done", done, { w, h: TAP });
    return y + TAP;
  }
}
