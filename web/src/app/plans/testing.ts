// Helpers for specs, not used by the app: a fake of the service that tells which plan an
// account has, whose answers the spec gives by hand.
import { PlanGateway, PlanInfo } from './plan-gateway';

export const FREE_PLAN: PlanInfo = { plan: 'free', expiresAt: null };
export const PRO_PLAN: PlanInfo = { plan: 'pro', expiresAt: new Date('2027-01-31T00:00:00Z') };

export class FakePlanGateway implements PlanGateway {
  // One entry for every time the plan was asked for, in order, waiting for an answer.
  loads: { resolve: (info: PlanInfo) => void; reject: (error: Error) => void }[] = [];

  load(): Promise<PlanInfo> {
    return new Promise((resolve, reject) => this.loads.push({ resolve, reject }));
  }
}
