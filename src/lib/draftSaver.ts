import type { ErrorCode } from "@/lib/errors";
import type { ActionResult } from "@/types/action";

export interface SaveState {
  status: "saved" | "waiting" | "saving" | "failed";
  message: string | null;
}

interface DraftSaverOptions<T, R> {
  value: T;
  revision: number;
  save: (value: T, revision: number) => Promise<ActionResult<R>>;
  onSaved?: (result: R) => void;
}

const TYPING_PAUSE_MS = 1_200;
const RETRY_MS = 10_000;
/** Failures that may pass by themselves. */
const TEMPORARY: ReadonlySet<ErrorCode> = new Set<ErrorCode>(["UNAVAILABLE", "UNEXPECTED"]);

/**
 * Saves a draft shortly after typing stops, one request at a time. Every save
 * names the revision it replaces, so an outdated tab cannot overwrite newer work.
 */
export class DraftSaver<T, R extends { revision: number }> {
  private value: T;
  private savedValue: T;
  private revision: number;
  /** Sent, but the answer was lost. It is sent again unchanged, which the database recognises. */
  private unanswered: { value: T } | null = null;
  private running: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private state: SaveState = { status: "saved", message: null };
  private readonly listeners = new Set<() => void>();
  private isFinished = false;

  constructor(private readonly options: DraftSaverOptions<T, R>) {
    this.value = this.savedValue = options.value;
    this.revision = options.revision;
  }

  /** True once anything was typed, so other pages may be showing old content. */
  hasChanged = false;

  readonly getState = (): SaveState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  change(value: T): void {
    this.value = value;
    this.hasChanged = true;
    if (this.state.status !== "saving") this.setState({ status: "waiting", message: this.state.message });
    this.schedule(TYPING_PAUSE_MS);
  }

  /** Saves everything typed so far. Returns the saved revision, or null if that failed. */
  async flush(): Promise<number | null> {
    clearTimeout(this.timer);
    while (this.running || (this.value !== this.savedValue && !this.isFinished)) {
      this.running ??= this.saveOnce().finally(() => { this.running = null; });
      if (!(await this.running)) return null;
    }
    return this.revision;
  }

  /** The record is signed or discarded: nothing may be saved any more. */
  finish(): void {
    this.isFinished = true;
    clearTimeout(this.timer);
    this.savedValue = this.value;
    this.setState({ status: "saved", message: null });
  }

  private schedule(delay: number): void {
    clearTimeout(this.timer);
    if (!this.isFinished) this.timer = setTimeout(() => void this.flush(), delay);
  }

  private async saveOnce(): Promise<boolean> {
    const value = this.unanswered ? this.unanswered.value : this.value;
    this.setState({ status: "saving", message: null });
    const result = await this.options.save(value, this.revision).catch(() => null);
    if (result?.success) {
      this.unanswered = null;
      this.savedValue = value;
      this.revision = result.data.revision;
      this.setState({ status: this.value === value ? "saved" : "waiting", message: null });
      this.options.onSaved?.(result.data);
      return true;
    }
    const isTemporary = !result || TEMPORARY.has(result.code);
    this.unanswered = isTemporary ? { value } : null;
    this.setState({ status: "failed", message: isTemporary ? "The last changes could not be saved. Keep this page open: it tries again every few seconds." : result.message });
    if (isTemporary) this.schedule(RETRY_MS);
    return false;
  }

  private setState(state: SaveState): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}
