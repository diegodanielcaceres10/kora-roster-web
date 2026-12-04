import { inject, InjectionToken } from '@angular/core';
import { SupabasePlanGateway } from './supabase-plan-gateway';

export type AccountPlan = 'free' | 'pro';

export interface PlanInfo {
  plan: AccountPlan;
  expiresAt: Date | null;
}

// A row of the plan view, as Supabase sends it. Only exactly 'pro' counts as Pro, and a date
// that is not a date is ignored, so a strange row can never open more than Free does.
export function toPlanInfo(row: unknown): PlanInfo {
  const { plan, expires_at } = (typeof row === 'object' && row !== null ? row : {}) as Record<
    string,
    unknown
  >;
  const date = typeof expires_at === 'string' ? new Date(expires_at) : null;
  return {
    plan: plan === 'pro' ? 'pro' : 'free',
    expiresAt: date && !Number.isNaN(date.getTime()) ? date : null,
  };
}

// Where the plan of the signed-in account is read from. Entitlements talks to this
// interface, so tests use a fake.
export interface PlanGateway {
  // Rejects when the plan cannot be read.
  load(): Promise<PlanInfo>;
}

export const PLAN_GATEWAY = new InjectionToken<PlanGateway>('PLAN_GATEWAY', {
  providedIn: 'root',
  factory: () => inject(SupabasePlanGateway),
});
