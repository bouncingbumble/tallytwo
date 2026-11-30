/**
 * Past challenges: the 30 days before today, each with how the real attempt went (if there was
 * one), the latest practice go, and Play. Playing a past day is practice — the same three deals,
 * recorded apart, never touching the streak, the record or the board (daily.ts). Part of Full
 * house: without it the days are listed, and Play opens the unlock. Closes back to the daily sheet.
 */
import { COPY } from "../../game/copy";
import { archiveDays } from "../../game/daily";
import type { Sheet } from "../../game/selectors";
import { canUse } from "../../game/unlock";
import { signed } from "../table/Seat";
import { text } from "../paint";
import { CSS, FS_BODY, FS_EM, FS_MIN, TAP, WESTERN } from "../theme";
import { target } from "../probe";
import { Button } from "../widgets";
import { SheetScene } from "./sheet";
import { openUnlock } from "./Unlock";

const t = COPY.archive;
const PLACES = ["1st", "2nd", "3rd", "4th"];
const PLAY_W = 120;

/** "Fri 27 Nov". */
function rowDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  try {
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  } catch {
    return day;
  }
}

export class ArchiveScene extends SheetScene {
  constructor() {
    super("Archive");
  }

  protected afterClose(): Sheet {
    return "daily";
  }

  protected build(): number {
    const { daily, unlock, dailyRequest } = this.app;
    this.watch(unlock, () => this.scene.restart({ resumed: true, carry: this.carry() }));
    const open = canUse(unlock.unlocked, "dailyArchive");
    const c = this.content;
    const w = this.innerW;
    let y = this.top;

    c.add(text(this, 0, y, t.title, { size: 26, font: WESTERN, color: CSS.amber }));
    y += 40;
    const lead = text(this, 0, y, t.lead, { size: FS_BODY, color: CSS.dust, wrap: w - 8, lineHeight: 1.35 });
    c.add(lead);
    y += Math.round(lead.height) - 4 + 12;

    if (!open) {
      const note = text(this, 0, y + 6, t.locked, { size: FS_EM, color: CSS.amber, wrap: w - 230 });
      c.add(note);
      const get = new Button(this, w - 220, y, 220, TAP, COPY.unlock.button, { kind: "primary", size: FS_BODY, onClick: () => openUnlock(this.app, "archive") });
      c.add(get);
      target(this, "archive.unlock", get, { w: 220, h: TAP });
      y += Math.max(TAP, Math.round(note.height)) + 12;
    }

    const play = (day: string) => {
      if (!open) return openUnlock(this.app, "archive");
      dailyRequest.set({ day, practice: true });
      // the title deals it: leave every sheet behind
      this.app.sheet.set("none");
    };

    archiveDays(daily.today).forEach((day, i) => {
      c.add(this.add.rectangle(0, y, w, 1, 0xc9b08a, 0.14).setOrigin(0, 0));
      const real = daily.book.results[day];
      const practiced = daily.practiced(day);
      c.add(text(this, 0, y + 8, rowDay(day), { size: FS_EM, color: CSS.bone, bold: true }));
      const realLine = real ? (real.done ? t.played(signed(real.total), real.place ? PLACES[real.place - 1] : null) : t.unfinished) : t.notPlayed;
      const practiceLine = practiced?.done ? t.practice(signed(practiced.total)) : "";
      c.add(text(this, 0, y + 34, [realLine, practiceLine].filter(Boolean).join(" · "), { size: FS_MIN, color: real?.done ? CSS.amber : CSS.dust }));
      const b = new Button(this, w - PLAY_W, y + 4, PLAY_W, TAP, open ? t.play : `${t.play} 🔒`, { kind: open ? "normal" : "ghost", size: FS_BODY, onClick: () => play(day) });
      c.add(b);
      if (i === 0) target(this, "archive.play", b, { w: PLAY_W, h: TAP });
      y += TAP + 10;
    });
    return y;
  }
}
