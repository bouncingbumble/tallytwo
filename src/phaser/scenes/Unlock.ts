/**
 * The full game sheet: what the unlock opens, Buy at the store's own price, Restore purchases
 * (Apple requires it) and Not now. It rebuilds itself whenever the unlock store changes (the price
 * arriving, a purchase in flight, its outcome), and closes back to the sheet it was opened from
 * (openUnlock). In the test store it says so, and can lock again to try the free game.
 */
import type { Sheet } from "../../game/selectors";
import { COPY } from "../../game/copy";
import type { Services } from "../services";
import { text } from "../paint";
import { CSS, FS_BODY, FS_EM, FS_MIN, TAP, WESTERN } from "../theme";
import { target } from "../probe";
import { Button } from "../widgets";
import { SheetScene } from "./sheet";

const t = COPY.unlock;

/** The sheet the unlock was opened from, shown again when it closes. */
let returnTo: Sheet = "none";

/** Open the unlock sheet over `from` (Settings, the daily sheet, the archive, or nothing). */
export function openUnlock(app: Services, from: Sheet): void {
  returnTo = from === "unlock" ? returnTo : from;
  app.unlock.clearMessage();
  void app.unlock.loadPrice();
  app.sheet.set("unlock");
}

export class UnlockScene extends SheetScene {
  constructor() {
    super("Unlock");
  }

  protected panelWidth(): number {
    return Math.min(560, this.W - 32);
  }

  protected afterClose(): Sheet {
    return returnTo;
  }

  protected build(): number {
    const { unlock } = this.app;
    const c = this.content;
    const w = this.innerW;
    let y = this.top;
    // the price arriving, a purchase starting or ending: draw again, keeping the scroll
    this.watch(unlock, () => this.scene.restart({ resumed: true, carry: this.carry() }));

    c.add(text(this, 0, y, t.title, { size: 28, font: WESTERN, color: CSS.amber }));
    y += 44;
    const lead = text(this, 0, y, t.lead, { size: FS_EM, color: CSS.bone, wrap: w - 48, lineHeight: 1.3 });
    c.add(lead);
    y += Math.round(lead.height) - 4 + 12;
    for (const perk of t.perks) {
      c.add(text(this, 4, y, "✦", { size: FS_BODY, color: CSS.amber }));
      const p = text(this, 28, y, perk, { size: FS_BODY, color: CSS.bone, wrap: w - 28, lineHeight: 1.3 });
      c.add(p);
      y += Math.round(p.height) - 4 + 10;
    }
    y += 8;

    // Buy (or the state it is in), then Restore and Not now side by side
    if (unlock.unlocked) {
      c.add(text(this, w / 2, y + 8, t.owned, { size: FS_EM, color: CSS.good, bold: true, align: "center", wrap: w }).setOrigin(0.5, 0));
      y += 44;
      const done = new Button(this, 0, y, w, TAP, t.done, { kind: "primary", onClick: () => this.close() });
      c.add(done);
      target(this, "unlock.done", done, { w, h: TAP });
      y += TAP;
    } else {
      const price = unlock.price;
      const label = unlock.busy ? t.buying : price ? t.buy(price) : unlock.store === "none" ? t.unavailable : t.loading;
      const buy = new Button(this, 0, y, w, TAP, label, { kind: "primary", onClick: () => void unlock.buy() });
      buy.setEnabled(!unlock.busy && price !== null);
      c.add(buy);
      target(this, "unlock.buy", buy, { w, h: TAP }, () => buy.enabled);
      y += TAP + 10;
      const half = Math.floor((w - 10) / 2);
      const restore = new Button(this, 0, y, half, TAP, t.restore, { kind: "ghost", size: FS_BODY, onClick: () => void unlock.restore() });
      restore.setEnabled(!unlock.busy);
      const later = new Button(this, w - half, y, half, TAP, t.notNow, { kind: "ghost", size: FS_BODY, onClick: () => this.close() });
      c.add([restore, later]);
      target(this, "unlock.restore", restore, { w: half, h: TAP }, () => restore.enabled);
      target(this, "unlock.later", later, { w: half, h: TAP });
      y += TAP;
    }

    // what happened, if anything
    const m = unlock.message;
    if (m && m !== "thanks") {
      y += 12;
      const good = m === "restored";
      const line = text(this, w / 2, y, t.messages[m], { size: FS_BODY, color: good ? CSS.good : CSS.dust, align: "center", wrap: w }).setOrigin(0.5, 0);
      c.add(line);
      y += Math.round(line.height) - 4;
    }

    // the test store owns up to being one
    if (unlock.store === "test") {
      y += 14;
      c.add(text(this, 0, y + 14, t.testNote, { size: FS_MIN, color: CSS.dust }));
      if (unlock.unlocked) {
        const reset = new Button(this, w - 170, y, 170, TAP, t.testReset, { kind: "ghost", size: FS_MIN, onClick: () => unlock.resetTest() });
        c.add(reset);
        target(this, "unlock.reset", reset, { w: 170, h: TAP });
      }
      y += TAP;
    }
    return y;
  }
}
