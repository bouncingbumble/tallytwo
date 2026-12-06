/**
 * The daily challenge's book of results on this device: hydrated once from the StoragePort (the
 * same one the settings use, so a native shell keeps it too), then kept in step with the game —
 * an attempt is written the moment the day's first round is dealt and updated as each round is
 * scored (daily.ts recordDaily). The port arrives as a constructor argument. PURE apart from it.
 */
import type { StoragePort } from "../settings/storage";
import { DAILY_KEY, type DailyBook, type DailyResult, type DailyStats, EMPTY_BOOK, bestDays, dailyStats, dayOf, parseBook, recentBook, recordDaily, serializeBook } from "./daily";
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
  /** The record: every day, or (`recentDays`) only the last few, as without the full game. */
  stats(recentDays?: number): DailyStats {
    return dailyStats(this.#view(recentDays), this.today);
  }
  best(n?: number, recentDays?: number): DailyResult[] {
    return bestDays(this.#view(recentDays), n);
  }
  /** A past day's practice go, if any. */
  practiced(day: string): DailyResult | null {
    return this.#book.practice[day] ?? null;
  }

  #view(recentDays?: number): DailyBook {
    return recentDays ? recentBook(this.#book, this.today, recentDays) : this.#book;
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
    book = { results: { ...book.results, ...this.#book.results }, practice: { ...book.practice, ...this.#book.practice } };
    this.#book = book;
    this.#loaded = true;
    this.emit();
  }

  /**
   * Follow the game: every change to a daily match is recorded under its day. `onFinish` hears
   * each real (not practice) day the moment its last round is recorded. Returns the unsubscribe.
   */
  follow(game: GameStore, onFinish?: (r: DailyResult) => void): () => void {
    return game.subscribe(() => {
      const { daily, practice, game: g } = game.state;
      if (!daily) return;
      const before = this.#book;
      const next = recordDaily(before, daily, g, practice);
      if (next === before) return;
      this.#book = next;
      this.#storage.set(DAILY_KEY, serializeBook(next)).catch(() => {});
      this.emit();
      const finished = next.results[daily];
      if (!practice && finished?.done && !before.results[daily]?.done) onFinish?.(finished);
    });
  }
}
