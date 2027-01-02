/**
 * The General Store (game/shop.ts): the purse and how it fills, the player's look, and a row per
 * item, shelved by category: its picture, its name and a button to buy it (while the purse covers
 * it), use it, or take it off. Every change draws the sheet again, keeping its scroll.
 */
import { COPY } from "../../game/copy";
import { CATEGORIES, FOES, type ShopItem, canAfford, isEquipped, itemsIn, owns } from "../../game/shop";
import { painted, text } from "../paint";
import { CSS, FS_BODY, FS_EM, FS_MIN, TAP, WESTERN } from "../theme";
import { target } from "../probe";
import { Button } from "../widgets";
import { deckBack, inset, paintFoe, paintLook } from "../shopArt";
import { SheetScene } from "./sheet";
import { originalBack } from "../cardSheet";
import { DEFAULT_NAMES } from "../../game/shop";

const t = COPY.shop;
const ROW_H = 76;
const PIC_W = 60;
const PIC_H = 64;
const BTN_W = 150;

export class ShopScene extends SheetScene {
  constructor() {
    super("Shop");
  }

  protected build(): number {
    const { shop } = this.app;
    this.watch(shop, () => this.scene.restart({ resumed: true, carry: this.carry() }));
    const p = shop.purse;
    const c = this.content;
    const w = this.innerW;
    let y = this.top;

    // the player as they look now, beside the purse and how it fills
    c.add(painted(this, "shop-you", 0, y, 96, 104, inset(paintLook(shop.look))));
    const tx = 112;
    c.add(text(this, tx, y, t.title, { size: 26, font: WESTERN, color: CSS.amber }));
    c.add(text(this, tx, y + 40, t.purse(p.balance), { size: FS_EM, color: CSS.bone, bold: true }));
    const earn = text(this, tx, y + 68, t.earn, { size: FS_MIN, color: CSS.dust, wrap: w - tx, lineHeight: 1.35 });
    c.add(earn);
    y += Math.max(110, 68 + Math.round(earn.height)) + 10;

    for (const cat of CATEGORIES) {
      c.add(this.add.rectangle(0, y, w, 1, 0xc9b08a, 0.18).setOrigin(0, 0));
      y += 12;
      c.add(text(this, 0, y, t.cats[cat], { size: 22, font: WESTERN, color: CSS.amber }));
      y += 34;
      if (cat === "foe") {
        const note = text(this, 0, y, t.foesNote, { size: FS_MIN, color: CSS.dust, wrap: w });
        c.add(note);
        y += Math.round(note.height) - 4 + 10;
      }
      for (const item of itemsIn(cat)) y = this.#row(item, y, w);
    }

    y += 8;
    const done = new Button(this, 0, y, w, TAP, COPY.settings.done, { kind: "ghost", onClick: () => this.close() });
    c.add(done);
    target(this, "shop.done", done, { w, h: TAP });
    return y + TAP;
  }

  /** One item: its picture, name and the one thing to do with it. */
  #row(item: ShopItem, y: number, w: number): number {
    const { shop } = this.app;
    const p = shop.purse;
    const c = this.content;
    c.add(this.#picture(item, y + (ROW_H - PIC_H) / 2 - 4));
    const name = text(this, PIC_W + 14, y + 10, t.items[item.id] ?? item.id, { size: FS_EM, color: CSS.bone, wrap: w - PIC_W - BTN_W - 28 });
    c.add(name);
    const foe = FOES.find((f) => f.id === item.id);
    if (foe) c.add(text(this, PIC_W + 14, y + 38, t.chair(DEFAULT_NAMES[foe.seat]), { size: FS_MIN, color: CSS.dust }));

    const bx = w - BTN_W;
    const by = y + (ROW_H - TAP) / 2 - 4;
    const on = isEquipped(p, item.id);
    const toggles = item.cat !== "deck" && item.cat !== "avatar";
    let b: Button;
    if (!owns(p, item.id)) {
      const afford = canAfford(p, item.id);
      b = new Button(this, bx, by, BTN_W, TAP, t.buy(item.price), { kind: afford ? "primary" : "normal", size: FS_BODY, onClick: () => shop.buy(item.id) });
      b.setEnabled(afford);
    } else if (on && !toggles) {
      b = new Button(this, bx, by, BTN_W, TAP, t.inUse, { kind: "ghost", size: FS_BODY, onClick: () => {} });
      b.setEnabled(false);
    } else {
      const label = item.cat === "foe" ? (on ? t.sendOff : t.invite) : on ? t.takeOff : t.use;
      b = new Button(this, bx, by, BTN_W, TAP, label, { kind: on ? "ghost" : "normal", size: FS_BODY, onClick: () => shop.equip(item.id) });
    }
    c.add(b);
    target(this, `shop.${item.id}`, b, { w: BTN_W, h: TAP }, () => b.enabled);
    return y + ROW_H;
  }

  /** The item's picture: a card back, a foe, or the player wearing it. */
  #picture(item: ShopItem, y: number) {
    const look = this.app.shop.look;
    if (item.cat === "deck") {
      const key = `shop-deck-${item.id}`;
      // the classic deck is the back the card sheet was built with
      const back = deckBack(item.id) ?? originalBack();
      if (back && !this.textures.exists(key)) this.textures.addCanvas(key, back);
      return this.add.image(8, y, key).setOrigin(0, 0).setDisplaySize(48, PIC_H);
    }
    if (item.cat === "foe") return painted(this, `shop-${item.id}`, 0, y, PIC_W, PIC_H, inset(paintFoe(item.id)));
    const worn = item.cat === "avatar" ? { ...look, avatar: item.id } : item.cat === "accessory" ? { ...look, accessory: item.id } : { ...look, bling: look.bling.includes(item.id) ? look.bling : [...look.bling, item.id] };
    return painted(this, `shop-${item.id}-${worn.avatar}`, 0, y, PIC_W, PIC_H, inset(paintLook(worn)));
  }
}
