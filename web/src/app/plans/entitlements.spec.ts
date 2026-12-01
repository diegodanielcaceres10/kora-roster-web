import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Auth } from '../auth/auth';
import { makeCredential, provideFakeGoogle } from '../auth/google/testing';
import { MAX_TEAMS, MIN_TEAMS } from '../core/draw-teams';
import { Entitlements } from './entitlements';

async function setup() {
  const google = provideFakeGoogle();
  TestBed.configureTestingModule({ providers: google.providers });
  const auth = TestBed.inject(Auth);
  const entitlements = TestBed.inject(Entitlements);
  await auth.renderButton(document.createElement('div'));
  return {
    auth,
    entitlements,
    signIn: () => google.fake.pick(makeCredential()),
  };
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
      signIn();
      expect(entitlements.plan()).toBe('free');
      await auth.signOut();
      expect(entitlements.plan()).toBe('anonymous');
    });
  });

  describe('how many teams the plan allows', () => {
    it('is 2 without an account and 4 with one', async () => {
      const { entitlements, signIn } = await setup();
      expect(entitlements.maxTeams()).toBe(2);
      signIn();
      expect(entitlements.maxTeams()).toBe(4);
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
      signIn();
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
      signIn();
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
      signIn();
      expect(locksOf(entitlements)).toEqual([null, null, null, 'premium', 'premium']);
    });

    it('never disagrees with the lock on a number of teams', async () => {
      const { entitlements, signIn } = await setup();
      const agree = () =>
        entitlements
          .teamCountChoices()
          .every((choice) => choice.lock === entitlements.teamsLock(choice.count));
      expect(agree()).toBe(true);
      signIn();
      expect(agree()).toBe(true);
    });

    it('is up to date when the person signs in and out', async () => {
      const { entitlements, auth, signIn } = await setup();
      expect(entitlements.teamCountChoices()[1].lock).toBe('sign-in');
      signIn();
      expect(entitlements.teamCountChoices()[1].lock).toBeNull();
      await auth.signOut();
      expect(entitlements.teamCountChoices()[1].lock).toBe('sign-in');
    });
  });

  describe('the lock on the story image', () => {
    it('asks for an account when there is none, and is open with one', async () => {
      const { entitlements, signIn } = await setup();
      expect(entitlements.storyImageLock()).toBe('sign-in');
      signIn();
      expect(entitlements.storyImageLock()).toBeNull();
    });
  });

  describe('the lock on the manual assignment', () => {
    it('asks for an account when there is none, and is open with one', async () => {
      const { entitlements, signIn } = await setup();
      expect(entitlements.manualLock()).toBe('sign-in');
      signIn();
      expect(entitlements.manualLock()).toBeNull();
    });

    it('goes back to asking for an account when they sign out', async () => {
      const { entitlements, auth, signIn } = await setup();
      signIn();
      await auth.signOut();
      expect(entitlements.manualLock()).toBe('sign-in');
    });
  });

  describe('the lock on reviewing the list', () => {
    it('asks for an account when there is none, and is open with one', async () => {
      const { entitlements, signIn } = await setup();
      expect(entitlements.reviewLock()).toBe('sign-in');
      signIn();
      expect(entitlements.reviewLock()).toBeNull();
    });

    it('goes back to asking for an account when they sign out', async () => {
      const { entitlements, auth, signIn } = await setup();
      signIn();
      await auth.signOut();
      expect(entitlements.reviewLock()).toBe('sign-in');
    });
  });
});
