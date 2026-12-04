import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18n } from '../i18n/i18n';
import { Auth } from './auth';
import { GOOGLE_CLIENT_ID } from './google/config';
import { sha256Hex } from './google/nonce';
import { makeCredential, provideFakeGoogle, settled, TEST_USER } from './google/testing';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../supabase/config';

const LEGACY_SESSION_KEY = 'kora:session';

function setup(clientId?: string, extra: unknown[] = []) {
  const { fake, backend, providers } = provideFakeGoogle(clientId);
  TestBed.configureTestingModule({ providers: [...providers, ...(extra as never[])] });
  return { fake, backend, auth: TestBed.inject(Auth) };
}

describe('Auth', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    document.documentElement.lang = 'en';
  });

  describe('configuration', () => {
    it('is off when there is no client id, and is ready at once', () => {
      TestBed.configureTestingModule({});
      expect(TestBed.inject(GOOGLE_CLIENT_ID)).toBe('');
      const auth = TestBed.inject(Auth);
      expect(auth.enabled).toBe(false);
      expect(auth.ready()).toBe(true);
    });

    it('is on when it has a client id and a Supabase project', () => {
      expect(setup().auth.enabled).toBe(true);
    });

    it.each([
      ['client id', { clientId: '' }],
      ['Supabase address', { url: '' }],
      ['Supabase key', { key: '' }],
    ])('is off without the %s, and never asks the backend for a session', async (_label, off) => {
      const { providers, backend } = provideFakeGoogle(
        'clientId' in off ? off.clientId : undefined,
      );
      const restore = vi.spyOn(backend, 'restore');
      TestBed.configureTestingModule({
        providers: [
          ...providers,
          ...('url' in off ? [{ provide: SUPABASE_URL, useValue: off.url }] : []),
          ...('key' in off ? [{ provide: SUPABASE_ANON_KEY, useValue: off.key }] : []),
        ],
      });
      const auth = TestBed.inject(Auth);
      await settled();
      expect(auth.enabled).toBe(false);
      expect(auth.ready()).toBe(true);
      expect(restore).not.toHaveBeenCalled();
    });
  });

  describe('restoring the session', () => {
    it('starts signed out when nothing was saved, and is ready once it knows', async () => {
      const { auth } = setup();
      expect(auth.ready()).toBe(false);
      await settled();
      expect(auth.user()).toBeNull();
      expect(auth.ready()).toBe(true);
    });

    it('restores the saved session', async () => {
      const { auth, backend } = setup();
      backend.session = TEST_USER;
      await settled();
      expect(auth.user()).toEqual(TEST_USER);
      expect(auth.ready()).toBe(true);
    });

    it('is not ready while the session is still being restored', async () => {
      const { providers, backend } = provideFakeGoogle();
      let release!: () => void;
      backend.restoreGate = new Promise<void>((resolve) => (release = resolve));
      backend.session = TEST_USER;
      TestBed.configureTestingModule({ providers });
      const auth = TestBed.inject(Auth);
      await settled();
      expect(auth.ready()).toBe(false);
      expect(auth.user()).toBeNull();
      release();
      await settled();
      expect(auth.ready()).toBe(true);
      expect(auth.user()).toEqual(TEST_USER);
    });

    it('starts signed out, and ready, when the session cannot be restored', async () => {
      const { providers, backend } = provideFakeGoogle();
      backend.restoreFailure = new Error('offline');
      TestBed.configureTestingModule({ providers });
      const auth = TestBed.inject(Auth);
      await settled();
      expect(auth.user()).toBeNull();
      expect(auth.ready()).toBe(true);
    });

    it('follows a change made somewhere else, such as another tab signing out', async () => {
      const { auth, backend } = setup();
      backend.session = TEST_USER;
      await settled();
      backend.change(null);
      expect(auth.user()).toBeNull();
      backend.change(TEST_USER);
      expect(auth.user()).toEqual(TEST_USER);
    });

    it('does not look for a session on the server, so the page it writes is the same one the browser starts from', async () => {
      const { providers, backend } = provideFakeGoogle();
      const restore = vi.spyOn(backend, 'restore');
      TestBed.configureTestingModule({
        providers: [...providers, { provide: PLATFORM_ID, useValue: 'server' }],
      });
      const auth = TestBed.inject(Auth);
      await settled();
      expect(restore).not.toHaveBeenCalled();
      expect(auth.ready()).toBe(false);
    });

    it('removes the session the previous sign in left in the browser', () => {
      localStorage.setItem(LEGACY_SESSION_KEY, JSON.stringify(TEST_USER));
      setup();
      expect(localStorage.getItem(LEGACY_SESSION_KEY)).toBeNull();
    });

    it('starts even when the browser will not let that old session be removed', () => {
      vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });
      expect(() => setup()).not.toThrow();
    });
  });

  describe('drawing the Google button', () => {
    it('gives Google the client id, the current language, the place and the hashed nonce', async () => {
      const { auth, fake, backend } = setup();
      TestBed.inject(I18n).setLang('pt');
      const host = document.createElement('div');
      await auth.renderButton(host);
      expect(fake.hosts).toEqual([host]);
      expect(fake.options).toHaveLength(1);
      expect(fake.options[0]).toMatchObject({
        clientId: 'client-1.apps.googleusercontent.com',
        locale: 'pt',
      });
      expect(fake.options[0].nonce).toMatch(/^[0-9a-f]{64}$/);

      await fake.pick(makeCredential());
      expect(await sha256Hex(backend.signIns[0].nonce)).toBe(fake.options[0].nonce);
    });

    it('passes on the failure when Google cannot be loaded', async () => {
      const { auth, fake } = setup();
      fake.renderFailure = new Error('offline');
      await expect(auth.renderButton(document.createElement('div'))).rejects.toThrow('offline');
    });
  });

  describe('signing in', () => {
    it('takes the person Supabase accepts, without saving anything of its own', async () => {
      const { auth, fake, backend } = setup();
      await auth.renderButton(document.createElement('div'));
      await fake.pick(makeCredential());
      expect(backend.signIns.map((s) => s.credential)).toEqual([makeCredential()]);
      expect(auth.user()).toEqual(TEST_USER);
      expect(auth.rejected()).toBe(false);
      expect(localStorage.getItem(LEGACY_SESSION_KEY)).toBeNull();
    });

    it('refuses a credential Supabase does not accept', async () => {
      const { auth, fake, backend } = setup();
      await auth.renderButton(document.createElement('div'));
      backend.rejectNext = true;
      await fake.pick('garbage');
      expect(auth.user()).toBeNull();
      expect(auth.rejected()).toBe(true);
    });

    it('stops showing the refusal after a good sign in', async () => {
      const { auth, fake, backend } = setup();
      await auth.renderButton(document.createElement('div'));
      backend.rejectNext = true;
      await fake.pick('garbage');
      await fake.pick(makeCredential());
      expect(auth.rejected()).toBe(false);
      expect(auth.user()).not.toBeNull();
    });

    it('is still signed in after the page is reloaded', async () => {
      const first = setup();
      await first.auth.renderButton(document.createElement('div'));
      await first.fake.pick(makeCredential());
      const saved = first.backend.session;
      TestBed.resetTestingModule();
      const second = provideFakeGoogle();
      second.backend.session = saved;
      TestBed.configureTestingModule({ providers: second.providers });
      const auth = TestBed.inject(Auth);
      await settled();
      expect(auth.user()).toEqual(TEST_USER);
    });

    it('uses the same nonce for every sign in of the page, because Google was given only the first', async () => {
      const { auth, fake, backend } = setup();
      await auth.renderButton(document.createElement('div'));
      await fake.pick(makeCredential());
      await auth.signOut();
      await auth.renderButton(document.createElement('div'));
      await fake.pick(makeCredential());
      expect(backend.signIns).toHaveLength(2);
      expect(backend.signIns[1].nonce).toBe(backend.signIns[0].nonce);
      expect(fake.options[1].nonce).toBe(fake.options[0].nonce);
    });
  });

  describe('signing out', () => {
    async function signedIn() {
      const ctx = setup();
      await ctx.auth.renderButton(document.createElement('div'));
      await ctx.fake.pick(makeCredential());
      return ctx;
    }

    it('forgets the person, ends the session and tells Google', async () => {
      const { auth, fake, backend } = await signedIn();
      await auth.signOut();
      expect(auth.user()).toBeNull();
      expect(backend.signedOut).toBe(1);
      expect(fake.autoSelectDisabled).toBe(1);
    });

    it('signs out in the page even when the session cannot be ended', async () => {
      const { auth, backend, fake } = await signedIn();
      backend.signOutFailure = new Error('offline');
      await expect(auth.signOut()).resolves.toBeUndefined();
      expect(auth.user()).toBeNull();
      expect(fake.autoSelectDisabled).toBe(1);
    });

    it('signs out even when Google cannot be told', async () => {
      const { auth, fake } = await signedIn();
      fake.autoSelectFailure = new Error('offline');
      await expect(auth.signOut()).resolves.toBeUndefined();
      expect(auth.user()).toBeNull();
    });

    it('clears an earlier refusal', async () => {
      const { auth, fake, backend } = setup();
      await auth.renderButton(document.createElement('div'));
      backend.rejectNext = true;
      await fake.pick('garbage');
      await auth.signOut();
      expect(auth.rejected()).toBe(false);
    });
  });
});
