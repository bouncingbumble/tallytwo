/**
 * The daily challenge's book of results on this device: hydrated once from the StoragePort (the
 * same one the settings use, so a native shell keeps it too), then kept in step with the game —
 * an attempt is written the moment the day's first round is dealt and updated as each round is
 * scored (daily.ts recordDaily). The port arrives as a constructor argument. PURE apart from it.
 */
import type { StoragePort } from "../settings/storage";
import { DAILY_KEY, type DailyBook, type DailyResult, type DailyStats, EMPTY_BOOK, bestDays, dailyStats, dayOf, parseBook, recordDaily, serializeBook } from "./daily";
import { Observable } from "./observable";
import type { GameStore } from "./store";

export class DailyStore extends Observable {
  #book: DailyBook = EMPTY_BOOK;
  #loaded = false;
  readonly #storage: StoragePort;
  readonly #now: () => number;

  constructor(storage: StoragePort, now: () => number = Date.now) {
    super();
    this.#storage = storage;
    this.#now = now;
  }

  get book(): DailyBook {
    return this.#book;
  }
  get loaded(): boolean {
    return this.#loaded;
  }
  /** Today, on the player's calendar. */
  get today(): string {
    return dayOf(this.#now());
  }
  /** Today's attempt, if it has been started. */
  get todays(): DailyResult | null {
    return this.#book.results[this.today] ?? null;
  }
  get stats(): DailyStats {
    return dailyStats(this.#book, this.today);
  }
  best(n?: number): DailyResult[] {
    return bestDays(this.#book, n);
  }

  /** Read the port once; an unreadable store is an empty book. */
  async hydrate(): Promise<void> {
    let book = EMPTY_BOOK;
    try {
      book = parseBook(await this.#storage.get(DAILY_KEY));
    } catch {
      book = EMPTY_BOOK;
    }
    // anything recorded before the read finished (a very fast first deal) is kept on top
    for (const r of Object.values(this.#book.results)) book = { results: { ...book.results, [r.day]: r } };
    this.#book = book;
    this.#loaded = true;
    this.emit();
  }

  /** Follow the game: every change to a daily match is recorded under its day. Returns the unsubscribe. */
  follow(game: GameStore): () => void {
    return game.subscribe(() => {
      const { daily, game: g } = game.state;
      if (!daily) return;
      const next = recordDaily(this.#book, daily, g);
      if (next === this.#book) return;
      this.#book = next;
      this.#storage.set(DAILY_KEY, serializeBook(next)).catch(() => {});
      this.emit();
    });
  }
}
