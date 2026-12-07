import { DOCUMENT } from '@angular/common';
import {
  computed,
  effect,
  inject,
  Injectable,
  InjectionToken,
  linkedSignal,
  PendingTasks,
  untracked,
} from '@angular/core';
import { Auth } from '../auth/auth';
import { browserStorage } from '../platform/browser-storage';
import { Preferences, sanitizePreferences } from './preferences';
import { PREFERENCES_GATEWAY, StoredPreferences } from './preferences-gateway';

const KEY_PREFIX = 'kora:prefs:';
// Version 1 held two teams and no number of teams; reading it completes the missing parts.
const READABLE_VERSIONS: readonly unknown[] = [1, 2];
const VERSION = 2;

// How long to wait for the cloud before going on with what the browser has. Specs lower it.
export const PREFERENCES_LOAD_TIMEOUT = new InjectionToken<number>('PREFERENCES_LOAD_TIMEOUT', {
  providedIn: 'root',
  factory: () => 10_000,
});

// The preferences of whoever is signed in. The browser keeps a copy under their account, which
// is shown at once and works without a connection, and the cloud keeps the real ones: when the
// account has preferences there, they win. Without a session there are none: the app behaves
// as it does for any visitor.
@Injectable({ providedIn: 'root' })
export class UserPreferences {
  private readonly auth = inject(Auth);
  private readonly gateway = inject(PREFERENCES_GATEWAY);
  private readonly timeout = inject(PREFERENCES_LOAD_TIMEOUT);
  private readonly tasks = inject(PendingTasks);
  private readonly storage = browserStorage(inject(DOCUMENT));

  private readonly userId = computed(() => this.auth.user()?.id ?? null);

  private readonly current = linkedSignal<string | null, Preferences | null>({
    source: this.userId,
    computation: (id) => (id ? (this.readLocal(id) ?? sanitizePreferences(null)) : null),
  });
  private readonly loaded = linkedSignal<string | null, boolean>({
    source: this.userId,
    computation: (id) => id === null,
  });
  private readonly failed = linkedSignal<string | null, boolean>({
    source: this.userId,
    computation: () => false,
  });

  readonly active = this.current.asReadonly();
  // False while the cloud is still being asked, so nobody edits an old draft and saves it over
  // what the account has there.
  readonly ready = this.loaded.asReadonly();
  // True when the last save to the cloud did not work. The preferences are used here anyway.
  readonly saveFailed = this.failed.asReadonly();

  // Each time the cloud is asked gets a number, and what was saved since then is remembered, so
  // a late answer never covers what the person saved while waiting.
  private runs = 0;
  private savedDuringRun = -1;
  private queue: Promise<void> = Promise.resolve();

  constructor() {
    // Once for each account, not each time its session is refreshed.
    effect(() => {
      const id = this.userId();
      if (id !== null) untracked(() => void this.load(id));
    });
  }

  save(preferences: Preferences): void {
    const id = this.userId();
    if (!id) return;
    const clean = sanitizePreferences(preferences);
    this.savedDuringRun = this.runs;
    this.writeLocal(id, clean);
    this.current.set(clean);
    this.send(id, clean, true);
  }

  private async load(id: string): Promise<void> {
    const run = ++this.runs;
    // The app is not stable while the cloud is being asked, so rendering and tests wait for it.
    const done = this.tasks.add();
    try {
      const answer = await this.fromCloud();
      // Another account or session took over while waiting.
      if (run !== this.runs || this.userId() !== id) return;
      if (answer !== undefined && this.savedDuringRun !== run) this.apply(id, answer);
      this.loaded.set(true);
    } finally {
      done();
    }
  }

  // Gives nothing when the account has no row, and undefined when it could not be read in time.
  private async fromCloud(): Promise<StoredPreferences | null | undefined> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), this.timeout);
    });
    try {
      return await Promise.race([this.gateway.load(), timedOut]);
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  private apply(id: string, answer: StoredPreferences | null): void {
    if (answer === null) {
      // The account has nothing in the cloud yet: what the browser has goes there.
      const local = this.readLocal(id);
      if (local) this.send(id, local, false);
      return;
    }
    // A row that cannot be read may come from a newer version of the app: it is left alone.
    const fromCloud = this.parse(answer);
    if (!fromCloud) return;
    this.current.set(fromCloud);
    this.writeLocal(id, fromCloud);
  }

  // One at a time and in order, so the last save the person made is the one that stays.
  private send(id: string, preferences: Preferences, reportFailure: boolean): void {
    const stored: StoredPreferences = { version: VERSION, data: preferences };
    this.queue = this.queue
      .then(() => this.gateway.save(id, stored))
      .then(
        () => {
          if (reportFailure && this.userId() === id) this.failed.set(false);
        },
        () => {
          if (reportFailure && this.userId() === id) this.failed.set(true);
        },
      );
  }

  private parse(stored: StoredPreferences): Preferences | null {
    const { version, data } = stored;
    if (!READABLE_VERSIONS.includes(version)) return null;
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
    return sanitizePreferences(data);
  }

  private writeLocal(userId: string, preferences: Preferences): void {
    try {
      this.storage?.setItem(KEY_PREFIX + userId, JSON.stringify({ version: VERSION, preferences }));
    } catch {
      // The browser would not save them: they are used until the page closes.
    }
  }

  // What the browser has saved for the account, or nothing when there is nothing readable.
  private readLocal(userId: string): Preferences | null {
    try {
      const saved: unknown = JSON.parse(this.storage?.getItem(KEY_PREFIX + userId) ?? 'null');
      if (
        typeof saved === 'object' &&
        saved !== null &&
        READABLE_VERSIONS.includes((saved as { version?: unknown }).version)
      ) {
        return sanitizePreferences((saved as { preferences?: unknown }).preferences);
      }
    } catch {
      // Unreadable or damaged: it counts as nothing saved.
    }
    return null;
  }
}
