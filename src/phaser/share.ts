/**
 * Share today's daily challenge: the result as emoji text (game/daily.ts shareText) copied to the
 * clipboard, ready to paste into a message. The button says Copied! for a moment, or that the copy
 * failed (a browser that refuses the clipboard).
 */
import type Phaser from "phaser";
import { COPY } from "../game/copy";
import { shareText } from "../game/daily";
import { COPIED_MS } from "../game/timing";
import { copyText, services } from "./services";
import type { Button } from "./widgets";

export function shareToday(scene: Phaser.Scene, button: Button, label: string): void {
  const { daily } = services();
  const mine = daily.todays;
  if (!mine?.done) return;
  void copyText(shareText(mine, daily.stats().streak)).then((ok) => {
    if (!button.active) return;
    button.setLabel(ok ? COPY.share.copied : COPY.share.failed);
    scene.time.delayedCall(COPIED_MS, () => {
      if (button.active) button.setLabel(label);
    });
  });
}
