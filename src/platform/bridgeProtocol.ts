/**
 * The shell protocol, written down once: every message the web app and its host (a WKWebView,
 * an Android WebView or an iframe parent) exchange, as types plus the pure encode / decode /
 * validate helpers. No DOM in here, so bridgeProtocol.test.ts runs under node and docs/SHELL.md
 * can be checked against this file line for line. bridge.ts is the one that touches `window`.
 *
 * Envelope: `{ tally: 1, type, payload, id? }`. Native handlers get it as a JSON string, an
 * iframe parent as a structured object. `id` is set on a request (settings:*, purchase:*) and
 * the host echoes it back inside the reply's payload (`settings`, `purchase`).
 */

export const PROTOCOL = 1;

export type HapticKind = "slap" | "win" | "deal";

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** App -> host. */
export interface OutboundPayloads {
  /** Sent once, after the first render: the host may push `insets` and `pause` from here on. */
  ready: Record<string, never>;
  /** A round has been scored. */
  score: { round: number; totals: number[] };
  /** The last round has been scored; `winner` is a seat index. */
  matchOver: { winner: number; totals: number[] };
  haptic: { kind: HapticKind };
  /** Show the native share sheet with this text (a finished daily challenge). */
  share: { text: string };
  /** A good moment to ask for an App Store rating; the host decides whether to show it. */
  review: Record<string, never>;
  /** Submit a score to a Game Center leaderboard. */
  leaderboard: { id: string; score: number };
  /** Report a Game Center / Play Games achievement as complete. */
  achievement: { id: string };
  /** Android: the back button had nothing left to close (the title screen): the host may close the app. */
  exit: Record<string, never>;
  /** Request: the host answers with `settings { id, json }`. `key` names the blob; absent means the settings. */
  "settings:get": { key?: string };
  /** Request: persist this blob under `key` (absent: the settings); the host acknowledges with `settings { id, json }`. */
  "settings:set": { json: string; key?: string };
  /** Request: the full game unlock's localized price; the host answers `purchase { id, owned, price }`. */
  "purchase:product": { productId: string };
  /** Request: show the store's purchase sheet; the host answers `purchase { id, owned, result }` when it closes. */
  "purchase:buy": { productId: string };
  /** Request: restore purchases; the host answers `purchase { id, owned }`. */
  "purchase:restore": { productId: string };
  /** Request, at launch: is the unlock owned (a verified entitlement)? The host answers `purchase { id, owned }`. */
  "purchase:status": { productId: string };
}

export type PurchaseResult = "purchased" | "cancelled" | "pending" | "failed";

/** The reply to any purchase:* request. */
export interface PurchaseReply {
  id: number;
  /** Whether the unlock is owned now (a verified entitlement). */
  owned: boolean;
  /** purchase:product: the localized price ("$1.99"), or null when the store has no such product. */
  price?: string | null;
  /** purchase:buy: how the purchase sheet ended. */
  result?: PurchaseResult;
}

/** Host -> app. */
export interface InboundPayloads {
  pause: Record<string, never>;
  resume: Record<string, never>;
  /** The reply to a settings:get / settings:set; `json` null when nothing is stored. */
  settings: { id: number; json: string | null };
  /** The reply to a purchase:* request. */
  purchase: PurchaseReply;
  /** Safe-area insets in CSS px, forwarded by a native host (the web view cannot see them). */
  insets: Insets;
  /** A deep link opened the app (tallytwo://daily): its host part, lowercase. */
  open: { path: string };
  /** Android: the back button or gesture. The game closes what is open, or answers `exit`. */
  back: Record<string, never>;
}

export type OutboundType = keyof OutboundPayloads;
export type InboundType = keyof InboundPayloads;
/** The outbound types that carry an id and expect a reply. */
export type RequestType = "settings:get" | "settings:set" | "purchase:product" | "purchase:buy" | "purchase:restore" | "purchase:status";
/** What each request is answered with. */
export type ReplyOf<K extends RequestType> = K extends `purchase:${string}` ? InboundPayloads["purchase"] : InboundPayloads["settings"];

export interface Envelope<T extends string, P> {
  tally: typeof PROTOCOL;
  type: T;
  payload: P;
  id?: number;
}

export type OutboundMessage = { [K in OutboundType]: Envelope<K, OutboundPayloads[K]> }[OutboundType];
export type InboundMessage = { [K in InboundType]: Envelope<K, InboundPayloads[K]> }[InboundType];

export const REQUEST_TYPES: ReadonlySet<string> = new Set<RequestType>(["settings:get", "settings:set", "purchase:product", "purchase:buy", "purchase:restore", "purchase:status"]);
const OUTBOUND_TYPES: ReadonlySet<string> = new Set<string>(["ready", "score", "matchOver", "haptic", "share", "review", "leaderboard", "achievement", "exit", ...REQUEST_TYPES]);
const INBOUND_TYPES: ReadonlySet<string> = new Set<InboundType>(["pause", "resume", "settings", "purchase", "insets", "open", "back"]);

export const isOutboundType = (t: unknown): t is OutboundType => typeof t === "string" && OUTBOUND_TYPES.has(t);
export const isInboundType = (t: unknown): t is InboundType => typeof t === "string" && INBOUND_TYPES.has(t);
export const isRequestType = (t: unknown): t is RequestType => typeof t === "string" && REQUEST_TYPES.has(t);

/** Build an outbound envelope; `id` only on requests. The parameters are typed per K; the result is the union. */
export function envelope<K extends OutboundType>(type: K, payload: OutboundPayloads[K], id?: number): OutboundMessage {
  return (id === undefined ? { tally: PROTOCOL, type, payload } : { tally: PROTOCOL, type, payload, id }) as OutboundMessage;
}

/** The wire form for native handlers (they take strings only). */
export const encode = (msg: OutboundMessage): string => JSON.stringify(msg);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Validate one inbound payload. Returns the normalised payload or null. `id` is the envelope's
 * id, accepted as a fallback for a `settings` reply whose payload forgot it.
 */
function validatePayload<K extends InboundType>(type: K, payload: unknown, id: unknown): InboundPayloads[K] | null {
  const p = isRecord(payload) ? payload : {};
  switch (type) {
    case "pause":
    case "resume":
    case "back":
      return {} as InboundPayloads[K];
    case "settings": {
      const replyId = isFiniteNumber(p.id) ? p.id : isFiniteNumber(id) ? id : null;
      if (replyId === null) return null;
      const json = p.json === undefined || p.json === null ? null : typeof p.json === "string" ? p.json : null;
      if (json === null && p.json !== undefined && p.json !== null) return null; // a non-string json is junk, not "nothing stored"
      return { id: replyId, json } as InboundPayloads[K];
    }
    case "purchase": {
      const replyId = isFiniteNumber(p.id) ? p.id : isFiniteNumber(id) ? id : null;
      if (replyId === null || typeof p.owned !== "boolean") return null;
      const out: PurchaseReply = { id: replyId, owned: p.owned };
      if (p.price === null || typeof p.price === "string") out.price = p.price;
      if (p.result === "purchased" || p.result === "cancelled" || p.result === "pending" || p.result === "failed") out.result = p.result;
      return out as InboundPayloads[K];
    }
    case "insets": {
      const { top, right, bottom, left } = p;
      if (!isFiniteNumber(top) || !isFiniteNumber(right) || !isFiniteNumber(bottom) || !isFiniteNumber(left)) return null;
      return { top: Math.max(0, top), right: Math.max(0, right), bottom: Math.max(0, bottom), left: Math.max(0, left) } as InboundPayloads[K];
    }
    case "open":
      return typeof p.path === "string" && /^[a-z0-9-]{0,32}$/.test(p.path) ? ({ path: p.path } as InboundPayloads[K]) : null;
    default:
      return null;
  }
}

/**
 * Turn whatever arrived (a JSON string from a native host, a structured object from a parent
 * window, or garbage) into a validated InboundMessage, or null. Never throws, never evals.
 */
export function decode(raw: unknown): InboundMessage | null {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!isRecord(obj) || obj.tally !== PROTOCOL || !isInboundType(obj.type)) return null;
  const payload = validatePayload(obj.type, obj.payload, obj.id);
  if (payload === null) return null;
  const msg = { tally: PROTOCOL, type: obj.type, payload } as InboundMessage;
  if (isFiniteNumber(obj.id)) msg.id = obj.id;
  return msg;
}

/** The request id a reply answers, or null for a plain event. */
export const replyId = (msg: InboundMessage): number | null => (msg.type === "settings" || msg.type === "purchase" ? msg.payload.id : null);
