import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Auth } from '../auth/auth';
import { MAX_TEAMS, MIN_TEAMS } from '../core/draw-teams';
import { PLAN_GATEWAY, PlanInfo } from './plan-gateway';

export type Plan = 'anonymous' | 'free' | 'pro';

// Why something is closed: the person has no account, or it is a Premium feature.
export type LockReason = 'sign-in' | 'premium';

// How many teams each plan can build.
const TEAMS_BY_PLAN: Record<Plan, number> = { anonymous: 2, free: 4, pro: MAX_TEAMS };

// One of the numbers of teams a story can have, and why it is closed, if it is.
export interface TeamCountChoice {
  count: number;
  lock: LockReason | null;
}

// The one place that knows what each plan can do. Screens ask it and never compare plans
// themselves. It only gates what the screen offers: it can be bypassed, and what protects
// the data is the database, which decides with the same plan.
@Injectable({ providedIn: 'root' })
export class Entitlements {
  private readonly auth = inject(Auth);
  private readonly gateway = inject(PLAN_GATEWAY);

  private readonly userId = computed(() => this.auth.user()?.id ?? null);
  // What was read for one account. It only counts for that account.
  private readonly loaded = signal<{ userId: string; info: PlanInfo } | null>(null);
  private readonly info = computed(() => {
    const id = this.userId();
    const loaded = this.loaded();
    return id !== null && loaded?.userId === id ? loaded.info : null;
  });

  // Free while the plan is being read or when it cannot be read, never Pro by default.
  readonly plan = computed<Plan>(() => {
    if (this.userId() === null) return 'anonymous';
    return this.info()?.plan ?? 'free';
  });
  readonly planExpiresAt = computed(() => this.info()?.expiresAt ?? null);
  readonly maxTeams = computed(() => TEAMS_BY_PLAN[this.plan()]);

  constructor() {
    // The plan is read once for each account that signs in, not every time its session is
    // refreshed.
    effect(() => {
      const id = this.userId();
      if (id === null) return;
      untracked(() => {
        this.gateway
          .load()
          .then((info) => {
            // The answer may arrive after the person signed out or changed account.
            if (untracked(this.userId) === id) this.loaded.set({ userId: id, info });
          })
          .catch(() => undefined);
      });
    });
  }

  // Beyond what a free account allows it is Premium: an account alone would not help.
  teamsLock(count: number): LockReason | null {
    if (count <= TEAMS_BY_PLAN.anonymous) return null;
    if (count <= TEAMS_BY_PLAN.free) return this.plan() === 'anonymous' ? 'sign-in' : null;
    if (count <= TEAMS_BY_PLAN.pro && this.plan() === 'pro') return null;
    return 'premium';
  }

  // Every number of teams a story can have, from the fewest to the most, each with its lock.
  readonly teamCountChoices = computed<TeamCountChoice[]>(() =>
    Array.from({ length: MAX_TEAMS - MIN_TEAMS + 1 }, (_, i) => MIN_TEAMS + i).map((count) => ({
      count,
      lock: this.teamsLock(count),
    })),
  );

  storyImageLock(): LockReason | null {
    return this.accountLock();
  }

  manualLock(): LockReason | null {
    return this.accountLock();
  }

  // Going on to review the list, and with it to edit the teams, needs an account.
  reviewLock(): LockReason | null {
    return this.accountLock();
  }

  // What is open to any account, free or Premium, and closed to somebody who is not signed in.
  private accountLock(): LockReason | null {
    return this.plan() === 'anonymous' ? 'sign-in' : null;
  }
}
