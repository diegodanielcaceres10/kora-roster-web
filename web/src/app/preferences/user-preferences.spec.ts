import { TestBed } from '@angular/core/testing';
import { Auth } from '../auth/auth';
import { AuthUser } from '../auth/auth-user';
import { makeCredential, provideFakeGoogle, settled, TEST_USER } from '../auth/google/testing';
import { DEFAULT_PREFERENCES, Preferences } from './preferences';
import { UserPreferences } from './user-preferences';
import { TEST_PREFERENCES } from './testing';

const KEY = (id: string) => `kora:prefs:${id}`;
const ME = '1122334455';
const OTHER = '9988776655';

const mine = TEST_PREFERENCES;
const theirs: Preferences = { ...DEFAULT_PREFERENCES, header: 'Otro', numbering: 'dash' };

const stored = (preferences: unknown, version: unknown = 2) =>
  JSON.stringify({ version, preferences });

async function setup(session: AuthUser | null = null) {
  const google = provideFakeGoogle();
  google.backend.session = session;
  TestBed.configureTestingModule({ providers: google.providers });
  const auth = TestBed.inject(Auth);
  const service = TestBed.inject(UserPreferences);
  await auth.renderButton(document.createElement('div'));
  await settled();
  const signIn = (sub = ME) => {
    google.backend.account = { ...TEST_USER, id: sub };
    return google.fake.pick(makeCredential());
  };
  return { auth, service, signIn, backend: google.backend };
}

describe('UserPreferences', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    document.documentElement.lang = 'en';
  });

  describe('who has preferences', () => {
    it('nobody while signed out', async () => {
      const { service } = await setup();
      expect(service.active()).toBeNull();
    });

    it('someone who signs in with nothing saved gets the defaults', async () => {
      const { service, signIn } = await setup();
      await signIn();
      expect(service.active()).toEqual(DEFAULT_PREFERENCES);
    });

    it('goes back to nobody when they sign out', async () => {
      const { service, auth, signIn } = await setup();
      await signIn();
      await auth.signOut();
      expect(service.active()).toBeNull();
    });
  });

  describe('reading what was saved', () => {
    it('gives back what the account saved', async () => {
      localStorage.setItem(KEY(ME), stored(mine));
      const { service, signIn } = await setup();
      await signIn();
      expect(service.active()).toEqual(mine);
    });

    it('keeps each account apart', async () => {
      localStorage.setItem(KEY(ME), stored(mine));
      localStorage.setItem(KEY(OTHER), stored(theirs));
      const { service, auth, signIn } = await setup();
      await signIn(ME);
      expect(service.active()).toEqual(mine);
      await auth.signOut();
      await signIn(OTHER);
      expect(service.active()).toEqual(theirs);
    });

    it('repairs damaged values one by one without losing the good ones', async () => {
      localStorage.setItem(KEY(ME), stored({ numbering: 'roman', header: 'Hola', teams: 'x' }));
      const { service, signIn } = await setup();
      await signIn();
      expect(service.active()).toEqual({
        ...DEFAULT_PREFERENCES,
        header: 'Hola',
        numbering: 'dot',
      });
    });

    it.each([
      ['text that is not JSON', 'not json'],
      ['JSON of another kind', '[]'],
      ['nothing', 'null'],
      ['a version it does not know', stored(mine, 3)],
      ['no version', JSON.stringify({ preferences: mine })],
    ])('uses the defaults for %s', async (_label, saved) => {
      localStorage.setItem(KEY(ME), saved);
      const { service, signIn } = await setup();
      await signIn();
      expect(service.active()).toEqual(DEFAULT_PREFERENCES);
    });

    it('uses the defaults when the browser will not let the storage be read', async () => {
      const { service, signIn } = await setup();
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });
      await signIn();
      expect(service.active()).toEqual(DEFAULT_PREFERENCES);
    });
  });

  describe('saving', () => {
    it('writes them under the account, with a version, and uses them right away', async () => {
      const { service, signIn } = await setup();
      await signIn();
      service.save(mine);
      expect(service.active()).toEqual(mine);
      expect(JSON.parse(localStorage.getItem(KEY(ME)) as string)).toEqual({
        version: 2,
        preferences: mine,
      });
    });

    it('cleans what it is given before keeping it', async () => {
      const { service, signIn } = await setup();
      await signIn();
      service.save({ ...mine, numbering: 'roman' as never, header: 'x'.repeat(300) });
      expect(service.active()?.numbering).toBe('dot');
      expect(service.active()?.header).toBe('x'.repeat(200));
    });

    it('does not touch the preferences of another account', async () => {
      localStorage.setItem(KEY(OTHER), stored(theirs));
      const { service, signIn } = await setup();
      await signIn(ME);
      service.save(mine);
      expect(JSON.parse(localStorage.getItem(KEY(OTHER)) as string).preferences).toEqual(theirs);
    });

    it('does nothing while signed out', async () => {
      const { service } = await setup();
      service.save(mine);
      expect(service.active()).toBeNull();
      expect(localStorage.length).toBe(0);
    });

    it('still lets the person use them when the browser will not save', async () => {
      const { service, signIn } = await setup();
      await signIn();
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });
      expect(() => service.save(mine)).not.toThrow();
      expect(service.active()).toEqual(mine);
    });

    it('are still there after the page is reloaded', async () => {
      const first = await setup();
      await first.signIn();
      first.service.save(mine);

      TestBed.resetTestingModule();
      const second = await setup(first.backend.session);
      expect(second.service.active()).toEqual(mine);
    });
  });

  describe('what an earlier version saved', () => {
    const earlier = {
      playersPerTeam: 7,
      teams: [
        { icon: '🟢', color: '#00ff00' },
        { icon: '🟡', color: '#ffff00' },
      ],
      header: '⚽ Amistoso',
      footer: 'Confirmen',
      numbering: 'paren',
    };

    it('is read without a location, as it had none, and the rest is kept', async () => {
      localStorage.setItem(KEY(ME), stored(earlier, 1));
      const { service, signIn } = await setup();
      await signIn();
      expect(service.active()?.location).toBe('');
      expect(service.active()?.header).toBe('⚽ Amistoso');
    });

    it('reads what it saved with a team size, and does not keep the size any more', async () => {
      localStorage.setItem(KEY(ME), stored(earlier, 1));
      const { service, signIn } = await setup();
      await signIn();
      expect(service.active()).not.toHaveProperty('playersPerTeam');
      service.save({ ...service.active()!, header: 'Otro' });
      expect(JSON.parse(localStorage.getItem(KEY(ME)) as string).preferences).not.toHaveProperty(
        'playersPerTeam',
      );
    });

    it('keeps the location of the pitch when it is saved and read again', async () => {
      const { service, signIn } = await setup();
      await signIn();
      service.save({
        ...TEST_PREFERENCES,
        location: 'Cancha de ejemplo, Calle Principal 123. https://maps.app.goo.gl/ejemplo',
      });
      expect(service.active()?.location).toBe(
        'Cancha de ejemplo, Calle Principal 123. https://maps.app.goo.gl/ejemplo',
      );
      expect(JSON.parse(localStorage.getItem(KEY(ME)) as string).preferences.location).toBe(
        'Cancha de ejemplo, Calle Principal 123. https://maps.app.goo.gl/ejemplo',
      );
    });

    it('is read with its two teams and completed with the four that were missing', async () => {
      localStorage.setItem(KEY(ME), stored(earlier, 1));
      const { service, signIn } = await setup();
      await signIn();
      expect(service.active()).toEqual(TEST_PREFERENCES);
    });

    it('is written back in the new version once something is saved', async () => {
      localStorage.setItem(KEY(ME), stored(earlier, 1));
      const { service, signIn } = await setup();
      await signIn();
      service.save({ ...service.active()!, teamCount: 4 });
      expect(JSON.parse(localStorage.getItem(KEY(ME)) as string).version).toBe(2);
      expect(service.active()?.teamCount).toBe(4);
    });

    it('keeps every icon different after completing it', async () => {
      localStorage.setItem(KEY(ME), stored(earlier, 1));
      const { service, signIn } = await setup();
      await signIn();
      expect(new Set(service.active()?.teams.map((team) => team.icon)).size).toBe(6);
    });
  });
});
