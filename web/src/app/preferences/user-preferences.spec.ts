import { TestBed } from '@angular/core/testing';
import { Auth } from '../auth/auth';
import { AuthUser } from '../auth/auth-user';
import { makeCredential, provideFakeGoogle, settled, TEST_USER } from '../auth/google/testing';
import { DEFAULT_PREFERENCES, Preferences } from './preferences';
import { PREFERENCES_GATEWAY } from './preferences-gateway';
import { FakePreferencesGateway, TEST_PREFERENCES } from './testing';
import { PREFERENCES_LOAD_TIMEOUT, UserPreferences } from './user-preferences';

const KEY = (id: string) => `kora:prefs:${id}`;
const ME = '1122334455';
const OTHER = '9988776655';

const mine = TEST_PREFERENCES;
const theirs: Preferences = { ...DEFAULT_PREFERENCES, header: 'Otro', numbering: 'dash' };

const stored = (preferences: unknown, version: unknown = 2) =>
  JSON.stringify({ version, preferences });

async function setup(
  session: AuthUser | null = null,
  cloud?: FakePreferencesGateway,
  timeout?: number,
) {
  const google = provideFakeGoogle();
  google.backend.session = session;
  TestBed.configureTestingModule({
    providers: [
      ...google.providers,
      ...(cloud ? [{ provide: PREFERENCES_GATEWAY, useValue: cloud }] : []),
      ...(timeout ? [{ provide: PREFERENCES_LOAD_TIMEOUT, useValue: timeout }] : []),
    ],
  });
  const auth = TestBed.inject(Auth);
  const service = TestBed.inject(UserPreferences);
  await auth.renderButton(document.createElement('div'));
  await settled();
  // The cloud is asked for the preferences once the app notices the person is signed in.
  TestBed.tick();
  await settled();
  const signIn = async (sub = ME) => {
    google.backend.account = { ...TEST_USER, id: sub };
    await google.fake.pick(makeCredential());
    TestBed.tick();
    await settled();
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
  describe('in the cloud', () => {
    const row = (data: unknown, version = 2) => ({ version, data });
    const savedLocally = (id = ME) => {
      const text = localStorage.getItem(KEY(id));
      return text ? (JSON.parse(text) as { version: number; preferences: unknown }) : null;
    };

    async function cloudSetup(
      options: { local?: Preferences; session?: AuthUser | null; timeout?: number } = {},
    ) {
      const cloud = new FakePreferencesGateway();
      if (options.local) localStorage.setItem(KEY(ME), stored(options.local));
      const ctx = await setup(options.session ?? null, cloud, options.timeout);
      return { ...ctx, cloud };
    }

    it('is ready at once while signed out', async () => {
      const { service } = await cloudSetup();
      expect(service.ready()).toBe(true);
    });

    it('shows what the browser has at once and is not ready until the cloud answers', async () => {
      const { service, signIn, cloud } = await cloudSetup({ local: mine });
      await signIn();
      expect(cloud.loads).toHaveLength(1);
      expect(service.active()).toEqual(mine);
      expect(service.ready()).toBe(false);
    });

    it('takes what the cloud has when it has something, and keeps it in the browser too', async () => {
      const { service, signIn, cloud } = await cloudSetup({ local: mine });
      await signIn();
      cloud.loads[0].resolve(row(theirs));
      await settled();
      expect(service.active()).toEqual(theirs);
      expect(savedLocally()?.preferences).toEqual(theirs);
      expect(service.ready()).toBe(true);
      expect(cloud.saves).toHaveLength(0);
    });

    it('reads what the cloud has in an earlier version, completing what it lacks', async () => {
      const { service, signIn, cloud } = await cloudSetup();
      await signIn();
      cloud.loads[0].resolve(row({ header: 'Old' }, 1));
      await settled();
      expect(service.active()).toEqual({ ...DEFAULT_PREFERENCES, header: 'Old' });
    });

    it('sends what the browser has when the account has nothing in the cloud yet', async () => {
      const { service, signIn, cloud } = await cloudSetup({ local: mine });
      await signIn();
      cloud.loads[0].resolve(null);
      await settled();
      expect(cloud.saves).toHaveLength(1);
      expect(cloud.saves[0].userId).toBe(ME);
      expect(cloud.saves[0].stored).toEqual({ version: 2, data: mine });
      expect(service.active()).toEqual(mine);
      expect(service.ready()).toBe(true);
    });

    it('does not say anything when sending what the browser had does not work', async () => {
      const { service, signIn, cloud } = await cloudSetup({ local: mine });
      await signIn();
      cloud.loads[0].resolve(null);
      await settled();
      cloud.saves[0].reject(new Error('offline'));
      await settled();
      expect(service.saveFailed()).toBe(false);
      expect(service.active()).toEqual(mine);
    });

    it('uses the defaults and sends nothing when there is nothing anywhere', async () => {
      const { service, signIn, cloud } = await cloudSetup();
      await signIn();
      cloud.loads[0].resolve(null);
      await settled();
      expect(service.active()).toEqual(DEFAULT_PREFERENCES);
      expect(cloud.saves).toHaveLength(0);
      expect(service.ready()).toBe(true);
    });

    it.each([
      ['a version nobody reads', row(theirs, 99)],
      ['a version of zero', row({}, 0)],
      ['a document that is text', row('broken')],
      ['a document that is a list', row([1, 2])],
      ['a document that is empty of meaning', row(null)],
    ])('ignores a row with %s and does not write over it', async (_label, unreadable) => {
      const { service, signIn, cloud } = await cloudSetup({ local: mine });
      await signIn();
      cloud.loads[0].resolve(unreadable);
      await settled();
      expect(service.active()).toEqual(mine);
      expect(cloud.saves).toHaveLength(0);
      expect(service.ready()).toBe(true);
    });

    it('keeps using what the browser has when the cloud cannot be read', async () => {
      const { service, signIn, cloud } = await cloudSetup({ local: mine });
      await signIn();
      cloud.loads[0].reject(new Error('offline'));
      await settled();
      expect(service.active()).toEqual(mine);
      expect(service.ready()).toBe(true);
      expect(service.saveFailed()).toBe(false);
    });

    it('stops waiting for the cloud after the time limit and ignores a late answer', async () => {
      const { service, signIn, cloud } = await cloudSetup({ local: mine, timeout: 20 });
      await signIn();
      expect(service.ready()).toBe(false);
      await new Promise((resolve) => setTimeout(resolve, 80));
      expect(service.ready()).toBe(true);
      expect(service.active()).toEqual(mine);
      cloud.loads[0].resolve(row(theirs));
      await settled();
      expect(service.active()).toEqual(mine);
    });

    it('lets what the person saves while the cloud loads win over the answer', async () => {
      const { service, signIn, cloud } = await cloudSetup({ local: mine });
      await signIn();
      service.save(theirs);
      cloud.loads[0].resolve(row({ ...DEFAULT_PREFERENCES, header: 'From the cloud' }));
      await settled();
      expect(service.active()).toEqual(theirs);
      expect(savedLocally()?.preferences).toEqual(theirs);
      expect(cloud.saves[0].stored.data).toEqual(theirs);
      expect(service.ready()).toBe(true);
    });

    it('ignores an answer that arrives after another account took over', async () => {
      const { service, auth, signIn, cloud } = await cloudSetup();
      await signIn(ME);
      await auth.signOut();
      await signIn(OTHER);
      expect(cloud.loads).toHaveLength(2);
      cloud.loads[0].resolve(row(theirs));
      await settled();
      expect(service.active()).toEqual(DEFAULT_PREFERENCES);
      expect(service.ready()).toBe(false);
      expect(savedLocally(ME)).toBeNull();
      expect(savedLocally(OTHER)).toBeNull();
      cloud.loads[1].resolve(null);
      await settled();
      expect(service.ready()).toBe(true);
    });

    it('starts over for the next account: not ready and with nothing failed', async () => {
      const { service, auth, signIn, cloud } = await cloudSetup();
      await signIn(ME);
      cloud.loads[0].resolve(null);
      await settled();
      service.save(mine);
      await settled();
      cloud.saves[0].reject(new Error('offline'));
      await settled();
      expect(service.saveFailed()).toBe(true);
      await auth.signOut();
      await signIn(OTHER);
      expect(service.ready()).toBe(false);
      expect(service.saveFailed()).toBe(false);
    });

    it('does not ask the cloud again when the session of the same account is refreshed', async () => {
      const { signIn, backend, cloud } = await cloudSetup();
      await signIn();
      backend.change({ ...TEST_USER });
      TestBed.tick();
      await settled();
      expect(cloud.loads).toHaveLength(1);
    });

    it('uses what is saved right away and sends it to the cloud one at a time, in order', async () => {
      const { service, signIn, cloud } = await cloudSetup();
      await signIn();
      cloud.loads[0].resolve(null);
      await settled();
      service.save(mine);
      service.save(theirs);
      expect(service.active()).toEqual(theirs);
      expect(savedLocally()?.preferences).toEqual(theirs);
      await settled();
      expect(cloud.saves).toHaveLength(1);
      expect(cloud.saves[0].stored).toEqual({ version: 2, data: mine });
      cloud.saves[0].resolve();
      await settled();
      expect(cloud.saves).toHaveLength(2);
      expect(cloud.saves[1].stored).toEqual({ version: 2, data: theirs });
    });

    it('says when saving to the cloud did not work, and stops saying it after one that did', async () => {
      const { service, signIn, cloud } = await cloudSetup();
      await signIn();
      cloud.loads[0].resolve(null);
      await settled();
      service.save(mine);
      await settled();
      cloud.saves[0].reject(new Error('offline'));
      await settled();
      expect(service.saveFailed()).toBe(true);
      expect(service.active()).toEqual(mine);
      service.save(theirs);
      await settled();
      cloud.saves[1].resolve();
      await settled();
      expect(service.saveFailed()).toBe(false);
    });

    it('sends nothing while signed out', async () => {
      const { service, cloud } = await cloudSetup();
      service.save(mine);
      await settled();
      expect(cloud.saves).toHaveLength(0);
    });
  });
});
