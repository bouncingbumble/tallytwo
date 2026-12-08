/**
 * Share today's daily challenge: the result as emoji text with the store link (game/daily.ts
 * shareText). The iPhone and Android apps show their native share sheet; a browser with the Web Share API shows
 * its own; anything else copies the text and the button says Copied! (or that the copy failed).
 */
import type Phaser from "phaser";
import { COPY } from "../game/copy";
import { shareText } from "../game/daily";
import { COPIED_MS } from "../game/timing";
import { bridge } from "../platform/bridge";
import { copyText, services } from "./services";
import type { Button } from "./widgets";

export function shareToday(scene: Phaser.Scene, button: Button, label: string): void {
  const { daily } = services();
  const mine = daily.todays;
  if (!mine?.done) return;
  const text = shareText(mine);
  if (bridge.host === "ios" || bridge.host === "android") {
    bridge.send("share", { text });
    return;
  }
  if (navigator.share) {
    // a cancelled sheet rejects too; only copy when sharing itself is refused
    void navigator.share({ text }).catch((e: unknown) => {
      if (!(e instanceof DOMException && e.name === "AbortError")) copyAndSay(scene, button, label, text);
    });
    return;
  }
  copyAndSay(scene, button, label, text);
}

function copyAndSay(scene: Phaser.Scene, button: Button, label: string, text: string): void {
  void copyText(text).then((ok) => {
    if (!button.active) return;
    button.setLabel(ok ? COPY.share.copied : COPY.share.failed);
    scene.time.delayedCall(COPIED_MS, () => {
      if (button.active) button.setLabel(label);
    });
  });
}
