/**
 * The score pad at /score/: keeps the tally for eight rounds of Big Two played in person. Plain
 * DOM in the saloon's colours; every rule and number is match.ts's. The whole page is redrawn
 * from the match on each change, and the match is saved, so a locked phone loses nothing.
 */
import "@fontsource/rye";
import "./score.css";
import wanted from "../assets/sprites/wanted.png";
import wood from "../assets/sprites/wood.png";
import felt from "../assets/sprites/felt.png";
import { cardPenalty } from "../engine/scoring";
import { bridge } from "../platform/bridge";
import { registerOffline } from "../platform/offline";
import * as M from "./match";

const KEY = "tallytwo.score";
const root = document.getElementById("score")!;
root.style.setProperty("--wood", `url("${wood}")`);
root.style.setProperty("--felt", `url("${felt}")`);

function load(): M.Match {
  try {
    return M.parse(localStorage.getItem(KEY)) ?? M.newMatch();
  } catch {
    return M.newMatch();
  }
}

function save(): void {
  try {
    localStorage.setItem(KEY, M.serialize(match));
  } catch {
    // private mode or full: the match lasts for this visit
  }
}

let match = load();

function set(next: M.Match): void {
  match = next;
  save();
  render();
}

type Child = Node | string | null | false;
type Props = Record<string, string | boolean | ((e: Event) => void)>;

/** An element; `on…` props are listeners, a false attribute is left off. Text is never parsed as HTML. */
function h(tag: string, props: Props = {}, ...kids: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (v !== false) el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false));
  return el;
}

const button = (key: string, cls: string, label: string, onclick: () => void, props: Props = {}): HTMLElement =>
  h("button", { type: "button", "data-key": key, class: cls, onclick, ...props }, label);

const tone = (n: number): string => (n > 0 ? "pos" : n < 0 ? "neg" : "");

/** Eight rounds as tally marks, a gate of five and three more: chalked when written. */
function marks(done: number): Element {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 124 36");
  svg.setAttribute("class", "marks");
  svg.setAttribute("aria-hidden", "true");
  const strokes = ["M10 4L9 32", "M22 5L22 33", "M34 3L33 32", "M46 5L47 33", "M2 27L55 9", "M78 4L77 32", "M92 5L92 33", "M106 3L107 32"];
  strokes.forEach((d, i) => {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    if (i < done) p.setAttribute("class", "done");
    svg.append(p);
  });
  return svg;
}

function head(title: string): HTMLElement {
  return h("header", {}, h("div", {}, h("p", { class: "brand" }, "Tally Two"), h("h1", {}, title)), marks(match.rounds.length));
}

function setupView(): HTMLElement[] {
  const started = match.rounds.length > 0;
  const extra = M.extraCards(match.names.length);
  const names = match.names.map((n, i) =>
    h(
      "label",
      { class: "field" },
      h("span", {}, `Seat ${i + 1}`),
      h("input", {
        "data-key": `name${i}`,
        value: n,
        placeholder: `Player ${i + 1}`,
        maxlength: "16",
        autocomplete: "off",
        autocapitalize: "words",
        spellcheck: "false",
        enterkeyhint: "done",
        // no redraw: it would take the keyboard away mid-word
        oninput: (e) => {
          match = { ...match, names: match.names.map((x, j) => (j === i ? (e.target as HTMLInputElement).value : x)) };
          save();
        },
      }),
    ),
  );
  const seats = [2, 3, 4, 5, 6].map((n) => button(`seats${n}`, "seg", String(n), () => set(M.setSeats(match, n)), { "aria-pressed": String(match.names.length === n) }));
  const deuces = h("input", {
    type: "checkbox",
    role: "switch",
    "data-key": "deuces",
    checked: match.deucesDouble,
    onchange: (e) => set({ ...match, deucesDouble: (e.target as HTMLInputElement).checked }),
  });
  return [
    head(started ? "At the table" : "Who’s playing?"),
    h(
      "form",
      {
        class: "panel",
        onsubmit: (e) => {
          e.preventDefault();
          set({ ...match, setup: false });
          scrollTo(0, 0);
        },
      },
      !started && h("div", { class: "row" }, h("span", { id: "seats" }, "Players"), h("div", { class: "segs", role: "group", "aria-labelledby": "seats" }, ...seats)),
      extra > 0 && h("p", { class: "deck" }, `Deal from ${M.DECK} + ${extra} cards: one full deck and ${extra} from a second. Thirteen each.`),
      ...names,
      !started && h("label", { class: "row" }, h("span", {}, "Deuces cost double", h("small", {}, "Each 2 left in a loser’s hand doubles what they pay")), deuces),
      h("button", { type: "submit", class: "primary", "data-key": "start" }, started ? "Back to the score" : "Start round 1"),
    ),
    h("p", { class: "rules" }, "Eight rounds, thirteen cards each. Losers pay one point per card still in hand, doubled at ten or more and tripled at all thirteen. Whoever goes out takes the lot."),
  ];
}

/** "11 cards, doubled": how a hand comes to what it pays. */
function handLine(seat: number): string {
  const c = match.draft.cards[seat];
  if (c === null) return seat === match.active ? "How many cards left?" : "";
  if (c === 0) return "Went out";
  const times = (cardPenalty(c) / c) * (match.deucesDouble ? 2 ** match.draft.twos[seat] : 1);
  return `${c} card${c === 1 ? "" : "s"}${times > 1 ? ` × ${times}` : ""}`;
}

function entryView(): HTMLElement {
  const { draft, active, editing, deucesDouble } = match;
  const score = M.entryScore(match, draft);
  const rows = match.names.map((_, i) => {
    const c = draft.cards[i];
    const name = M.nameOf(match, i);
    const pays = score ? score[i] : c ? -cardPenalty(c) * (deucesDouble ? 2 ** draft.twos[i] : 1) : null;
    return h(
      "div",
      { class: `hand${i === active ? " active" : ""}` },
      h(
        "button",
        { type: "button", class: "who", "data-key": `hand${i}`, "aria-pressed": String(i === active), onclick: () => set({ ...match, active: i }) },
        h("span", { class: "name" }, name),
        h("span", { class: "line" }, handLine(i)),
      ),
      deucesDouble && !!c && button(`twos${i}`, "twos", `2s: ${draft.twos[i]}`, () => set(M.cycleTwos(match, i)), { "aria-label": `${name}: ${draft.twos[i]} twos in hand. Tap to change.` }),
      h("span", { class: `pays ${tone(pays ?? 0)}` }, pays === null ? "" : M.signed(pays)),
    );
  });
  const pad = Array.from({ length: M.HAND + 1 }, (_, n) =>
    button(`pad${n}`, n === 0 ? "key out" : "key", n === 0 ? "Out" : String(n), () => set(M.keyCards(match, n)), {
      disabled: active === null,
      "aria-label": n === 0 ? "Went out" : `${n} cards left`,
      "aria-pressed": String(active !== null && draft.cards[active] === n),
    }),
  );
  const allIn = draft.cards.every((c) => c !== null);
  const hint = score ? "Tap a player to change their cards." : allIn ? "Someone has to go out. Tap the player who did." : `Cards left for ${active === null ? "…" : M.nameOf(match, active)}`;
  const round = (editing ?? match.rounds.length) + 1;
  return h(
    "section",
    { class: "panel felt", "aria-label": `Round ${round}` },
    ...rows,
    h("p", { class: "hint", "aria-live": "polite" }, hint),
    h("div", { class: "pad" }, ...pad),
    h(
      "div",
      { class: "acts" },
      editing !== null && button("cancel", "ghost", "Cancel", () => set(M.cancelEdit(match))),
      button("write", "primary", editing !== null ? `Save round ${round}` : `Write down round ${round}`, () => {
        set(M.writeRound(match));
        scrollTo(0, 0);
      }, { disabled: !score }),
    ),
  );
}

function ledgerView(): HTMLElement {
  const t = M.totals(match);
  const best = Math.max(...t);
  const lead = (i: number) => (match.rounds.length > 0 && t[i] === best ? "lead" : "");
  const body = Array.from({ length: M.ROUNDS }, (_, r) => {
    const e = match.rounds[r];
    const score = e ? M.entryScore(match, e) : null;
    const fix = () => {
      set(M.editRound(match, r));
      scrollTo(0, 0);
    };
    return h(
      "tr",
      { class: `${e ? "written" : ""}${match.editing === r ? " fixing" : ""}`, ...(e ? { onclick: fix } : {}) },
      // the button's click bubbles to the row, which does the work
      h("th", { scope: "row" }, e ? h("button", { type: "button", "data-key": `fix${r}`, "aria-label": `Change round ${r + 1}` }, String(r + 1)) : String(r + 1)),
      ...match.names.map((_, i) => h("td", { class: score ? tone(score[i]) : "" }, score ? M.signed(score[i]) : "")),
    );
  });
  return h(
    "section",
    { class: "paper", "aria-label": "Tally" },
    h(
      "table",
      {},
      h("thead", {}, h("tr", {}, h("th", { scope: "col", "aria-label": "Round" }), ...match.names.map((_, i) => h("th", { scope: "col", class: lead(i) }, M.nameOf(match, i))))),
      h("tbody", {}, ...body),
      h("tfoot", {}, h("tr", {}, h("th", { scope: "row" }, "Tally"), ...t.map((n, i) => h("td", { class: lead(i) }, M.signed(n))))),
    ),
    match.rounds.length > 0 && h("p", {}, "Tap a round to change it."),
  );
}

async function share(btn: HTMLElement): Promise<void> {
  const text = M.shareText(match);
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      btn.textContent = "Copied";
    }
  } catch (e) {
    // backing out of the share sheet is not a failure
    if (!(e instanceof DOMException && e.name === "AbortError")) btn.textContent = "Couldn’t share";
  }
}

function finalView(): HTMLElement {
  const ranked = M.standings(match);
  const winners = ranked.filter((s) => s.place === 1);
  const shareBtn = button("share", "ghostDark", "Share", () => void share(shareBtn));
  return h(
    "section",
    { class: "paper poster", "aria-label": "Final tally" },
    h("img", { src: wanted, alt: "", width: "122", height: "142" }),
    h("h2", {}, winners.map((s) => M.nameOf(match, s.seat)).join(" & ")),
    h("p", {}, `${winners.length > 1 ? "Tied at" : "Wins with"} ${M.signed(winners[0].total)} over ${M.ROUNDS} rounds`),
    h("ol", {}, ...ranked.map((s) => h("li", {}, h("span", {}, `${s.place}.`), h("span", { class: "name" }, M.nameOf(match, s.seat)), h("span", { class: tone(s.total) }, M.signed(s.total))))),
    h("div", { class: "acts" }, shareBtn, button("again", "primary", "Play again", () => {
      set({ ...M.newMatch(match.names, match.deucesDouble), setup: false });
      scrollTo(0, 0);
    })),
  );
}

function playView(): HTMLElement[] {
  const over = M.isOver(match);
  const { editing } = match;
  const title = editing !== null ? `Fix round ${editing + 1}` : over ? "Final tally" : `Round ${match.rounds.length + 1} of ${M.ROUNDS}`;
  return [
    head(title),
    h("div", { class: "cols" }, over && editing === null ? finalView() : entryView(), ledgerView()),
    h(
      "footer",
      {},
      button("names", "ghost", "Change names", () => set({ ...match, setup: true })),
      button("new", "ghost", "New match", () => {
        if (match.rounds.length === 0 || over || confirm("Start a new match? This one’s tally will be erased.")) set(M.newMatch(match.names, match.deucesDouble));
      }),
    ),
  ];
}

function render(): void {
  // the redraw replaces every element: keep the keyboard and screen-reader focus where it was
  const key = (document.activeElement as HTMLElement | null)?.dataset.key;
  root.classList.toggle("crowd", match.names.length > 4); // five or six: tighter rows and columns
  root.replaceChildren(...(match.setup ? setupView() : playView()));
  if (key) root.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
}

render();
registerOffline(bridge.host);
