import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Auth } from '../auth/auth';
import { makeCredential, provideFakeGoogle, settled, TEST_USER } from '../auth/google/testing';
import { MAX_TEAMS, MIN_TEAMS } from '../core/draw-teams';
import { Entitlements } from './entitlements';
import { PLAN_GATEWAY } from './plan-gateway';
import { FakePlanGateway, FREE_PLAN, PRO_PLAN } from './testing';

async function setup() {
  const google = provideFakeGoogle();
  const plans = new FakePlanGateway();
  TestBed.configureTestingModule({
    providers: [...google.providers, { provide: PLAN_GATEWAY, useValue: plans }],
  });
  const auth = TestBed.inject(Auth);
  const entitlements = TestBed.inject(Entitlements);
  await auth.renderButton(document.createElement('div'));
  const signIn = async (id = TEST_USER.id) => {
    google.backend.account = { ...TEST_USER, id };
    await google.fake.pick(makeCredential());
    // The plan of the account is asked for once the app notices the person is signed in.
    TestBed.tick();
    await settled();
  };
  return { auth, entitlements, plans, backend: google.backend, signIn };
}

describe('Entitlements', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'en';
  });

  describe('the plan', () => {
    it('is "anonymous" for somebody who is not signed in', async () => {
      const { entitlements } = await setup();
      expect(entitlements.plan()).toBe('anonymous');
    });

    it('is "free" once they sign in, and goes back when they sign out', async () => {
      const { entitlements, auth, signIn } = await setup();
      await signIn();
      expect(entitlements.plan()).toBe('free');
      await auth.signOut();
      expect(entitlements.plan()).toBe('anonymous');
    });
  });

  describe('the plan of the account', () => {
    it('is free while the plan is still being read', async () => {
      const { entitlements, plans, signIn } = await setup();
      await signIn();
      expect(plans.loads).toHaveLength(1);
      expect(entitlements.plan()).toBe('free');
      expect(entitlements.planExpiresAt()).toBeNull();
    });

    it('is pro, with its expiry, once the plan says so', async () => {
      const { entitlements, plans, signIn } = await setup();
      await signIn();
      plans.loads[0].resolve(PRO_PLAN);
      await settled();
      expect(entitlements.plan()).toBe('pro');
      expect(entitlements.maxTeams()).toBe(MAX_TEAMS);
      expect(entitlements.planExpiresAt()).toEqual(PRO_PLAN.expiresAt);
    });

    it('is free when the plan says free', async () => {
      const { entitlements, plans, signIn } = await setup();
      await signIn();
      plans.loads[0].resolve(FREE_PLAN);
      await settled();
      expect(entitlements.plan()).toBe('free');
    });

    it('stays free, never pro, when the plan cannot be read', async () => {
      const { entitlements, plans, signIn } = await setup();
      await signIn();
      plans.loads[0].reject(new Error('offline'));
      await settled();
      expect(entitlements.plan()).toBe('free');
    });

    it('goes back to anonymous when the person signs out', async () => {
      const { entitlements, auth, plans, signIn } = await setup();
      await signIn();
      plans.loads[0].resolve(PRO_PLAN);
      await settled();
      await auth.signOut();
      expect(entitlements.plan()).toBe('anonymous');
      expect(entitlements.planExpiresAt()).toBeNull();
    });

    it('is not the plan of the previous account for the next one', async () => {
      const { entitlements, auth, plans, signIn } = await setup();
      await signIn('account-a');
      plans.loads[0].resolve(PRO_PLAN);
      await settled();
      await auth.signOut();
      await signIn('account-b');
      expect(entitlements.plan()).toBe('free');
      expect(entitlements.planExpiresAt()).toBeNull();
    });

    it('ignores an answer that arrives after the person signed out or changed account', async () => {
      const { entitlements, auth, plans, signIn } = await setup();
      await signIn('account-a');
      await auth.signOut();
      await signIn('account-b');
      expect(plans.loads).toHaveLength(2);
      plans.loads[0].resolve(PRO_PLAN);
      await settled();
      expect(entitlements.plan()).toBe('free');
      plans.loads[1].resolve(FREE_PLAN);
      await settled();
      expect(entitlements.plan()).toBe('free');
    });

    it('asks for the plan once per session, not every time the session is refreshed', async () => {
      const { backend, plans, signIn } = await setup();
      await signIn();
      backend.change({ ...TEST_USER });
      TestBed.tick();
      await settled();
      expect(plans.loads).toHaveLength(1);
    });

    it('asks again for another account', async () => {
      const { auth, plans, signIn } = await setup();
      await signIn('account-a');
      await auth.signOut();
      await signIn('account-b');
      expect(plans.loads).toHaveLength(2);
    });
  });

  describe('how many teams the plan allows', () => {
    it('is 2 without an account, 4 with one and 6 with Pro', async () => {
      const { entitlements, plans, signIn } = await setup();
      expect(entitlements.maxTeams()).toBe(2);
      await signIn();
      expect(entitlements.maxTeams()).toBe(4);
      plans.loads[0].resolve(PRO_PLAN);
      await settled();
      expect(entitlements.maxTeams()).toBe(6);
    });
  });

  describe('the lock on a number of teams', () => {
    it.each([
      [1, null],
      [2, null],
      [3, 'sign-in'],
      [4, 'sign-in'],
      [5, 'premium'],
      [6, 'premium'],
      [7, 'premium'],
    ])('without an account, %i teams: %s', async (count, expected) => {
      const { entitlements } = await setup();
      expect(entitlements.teamsLock(count)).toBe(expected);
    });

    it.each([
      [2, null],
      [3, null],
      [4, null],
      [5, 'premium'],
      [6, 'premium'],
      [7, 'premium'],
    ])('with an account, %i teams: %s', async (count, expected) => {
      const { entitlements, signIn } = await setup();
      await signIn();
      expect(entitlements.teamsLock(count)).toBe(expected);
    });

    it.each([
      [2, null],
      [3, null],
      [4, null],
      [5, null],
      [6, null],
      [7, 'premium'],
    ])('with Pro, %i teams: %s', async (count, expected) => {
      const { entitlements, plans, signIn } = await setup();
      await signIn();
      plans.loads[0].resolve(PRO_PLAN);
      await settled();
      expect(entitlements.teamsLock(count)).toBe(expected);
    });

    it('asks for Premium, not for an account, from 5 teams on, because an account is not enough', async () => {
      const { entitlements } = await setup();
      expect(entitlements.teamsLock(5)).toBe('premium');
    });

    it('is up to date for whoever reads it inside a computed value', async () => {
      const { entitlements, signIn } = await setup();
      const three = TestBed.runInInjectionContext(() => computed(() => entitlements.teamsLock(3)));
      expect(three()).toBe('sign-in');
      await signIn();
      expect(three()).toBeNull();
    });
  });

  describe('the choices of how many teams', () => {
    const locksOf = (entitlements: Entitlements) =>
      entitlements.teamCountChoices().map((choice) => choice.lock);

    it('offers every number of teams from the fewest to the most, in order', async () => {
      const { entitlements } = await setup();
      const expected = Array.from({ length: MAX_TEAMS - MIN_TEAMS + 1 }, (_, i) => MIN_TEAMS + i);
      expect(entitlements.teamCountChoices().map((choice) => choice.count)).toEqual(expected);
    });

    it('locks them as the lock on a number of teams does, without an account', async () => {
      const { entitlements } = await setup();
      expect(locksOf(entitlements)).toEqual([null, 'sign-in', 'sign-in', 'premium', 'premium']);
    });

    it('opens up to 4 teams with an account, and keeps 5 and 6 for Premium', async () => {
      const { entitlements, signIn } = await setup();
      await signIn();
      expect(locksOf(entitlements)).toEqual([null, null, null, 'premium', 'premium']);
    });

    it('opens every number of teams to Pro', async () => {
      const { entitlements, plans, signIn } = await setup();
      await signIn();
      plans.loads[0].resolve(PRO_PLAN);
      await settled();
      expect(locksOf(entitlements)).toEqual([null, null, null, null, null]);
    });

    it('never disagrees with the lock on a number of teams', async () => {
      const { entitlements, signIn } = await setup();
      const agree = () =>
        entitlements
          .teamCountChoices()
          .every((choice) => choice.lock === entitlements.teamsLock(choice.count));
      expect(agree()).toBe(true);
      await signIn();
      expect(agree()).toBe(true);
    });

    it('is up to date when the person signs in and out', async () => {
      const { entitlements, auth, signIn } = await setup();
      expect(entitlements.teamCountChoices()[1].lock).toBe('sign-in');
      await signIn();
      expect(entitlements.teamCountChoices()[1].lock).toBeNull();
      await auth.signOut();
      expect(entitlements.teamCountChoices()[1].lock).toBe('sign-in');
    });
  });

  describe('the lock on the story image', () => {
    it('asks for an account when there is none, and is open with one', async () => {
      const { entitlements, signIn } = await setup();
      expect(entitlements.storyImageLock()).toBe('sign-in');
      await signIn();
      expect(entitlements.storyImageLock()).toBeNull();
    });
  });

  describe('the lock on the manual assignment', () => {
    it('asks for an account when there is none, and is open with one', async () => {
      const { entitlements, signIn } = await setup();
      expect(entitlements.manualLock()).toBe('sign-in');
      await signIn();
      expect(entitlements.manualLock()).toBeNull();
    });

    it('goes back to asking for an account when they sign out', async () => {
      const { entitlements, auth, signIn } = await setup();
      await signIn();
      await auth.signOut();
      expect(entitlements.manualLock()).toBe('sign-in');
    });
  });

  describe('the lock on reviewing the list', () => {
    it('asks for an account when there is none, and is open with one', async () => {
      const { entitlements, signIn } = await setup();
      expect(entitlements.reviewLock()).toBe('sign-in');
      await signIn();
      expect(entitlements.reviewLock()).toBeNull();
    });

    it('goes back to asking for an account when they sign out', async () => {
      const { entitlements, auth, signIn } = await setup();
      await signIn();
      await auth.signOut();
      expect(entitlements.reviewLock()).toBe('sign-in');
    });
  });
});
