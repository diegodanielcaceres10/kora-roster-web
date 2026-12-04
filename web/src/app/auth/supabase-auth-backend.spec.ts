import { TestBed } from '@angular/core/testing';
import { SupabaseConnection } from '../supabase/supabase-connection';
import { SupabaseAuthBackend } from './supabase-auth-backend';

const account = {
  id: 'user-1',
  email: 'diego@example.com',
  user_metadata: { full_name: 'Diego', avatar_url: 'https://x.test/p.png' },
};
const user = {
  id: 'user-1',
  name: 'Diego',
  email: 'diego@example.com',
  picture: 'https://x.test/p.png',
};

function setup(withClient = true) {
  const unsubscribe = vi.fn();
  const auth = {
    signInWithIdToken: vi.fn(),
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe } } })),
    signOut: vi.fn(async () => ({ error: null })),
  };
  TestBed.configureTestingModule({
    providers: [
      {
        provide: SupabaseConnection,
        useValue: { client: async () => (withClient ? { auth } : null) },
      },
    ],
  });
  return { backend: TestBed.inject(SupabaseAuthBackend), auth, unsubscribe };
}

describe('SupabaseAuthBackend', () => {
  describe('signInWithGoogle', () => {
    it('gives Supabase the credential and the nonce, and returns who signed in', async () => {
      const { backend, auth } = setup();
      auth.signInWithIdToken.mockResolvedValue({ data: { user: account }, error: null });
      await expect(backend.signInWithGoogle('the.jwt', 'raw-nonce')).resolves.toEqual(user);
      expect(auth.signInWithIdToken).toHaveBeenCalledWith({
        provider: 'google',
        token: 'the.jwt',
        nonce: 'raw-nonce',
      });
    });

    it('fails when Supabase refuses the credential', async () => {
      const { backend, auth } = setup();
      auth.signInWithIdToken.mockResolvedValue({ data: { user: null }, error: new Error('bad') });
      await expect(backend.signInWithGoogle('x', 'n')).rejects.toThrow();
    });

    it('fails when Supabase answers without an account', async () => {
      const { backend, auth } = setup();
      auth.signInWithIdToken.mockResolvedValue({ data: { user: null }, error: null });
      await expect(backend.signInWithGoogle('x', 'n')).rejects.toThrow();
    });

    it('fails when there is no client', async () => {
      await expect(setup(false).backend.signInWithGoogle('x', 'n')).rejects.toThrow();
    });
  });

  describe('restore', () => {
    it('returns the account of the saved session', async () => {
      const { backend, auth } = setup();
      auth.getSession.mockResolvedValue({ data: { session: { user: account } }, error: null });
      await expect(backend.restore()).resolves.toEqual(user);
    });

    it('returns nobody when there is no saved session', async () => {
      const { backend, auth } = setup();
      auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
      await expect(backend.restore()).resolves.toBeNull();
    });

    it('returns nobody when there is no client', async () => {
      await expect(setup(false).backend.restore()).resolves.toBeNull();
    });
  });

  describe('onChange', () => {
    it('tells the listener who is signed in, or nobody, and can stop listening', async () => {
      const { backend, auth, unsubscribe } = setup();
      const listener = vi.fn();
      const stop = backend.onChange(listener);
      await Promise.resolve();
      const callback = (
        auth.onAuthStateChange.mock.calls as unknown as [
          (event: string, session: unknown) => void,
        ][]
      )[0][0];
      callback('SIGNED_IN', { user: account });
      callback('SIGNED_OUT', null);
      expect(listener).toHaveBeenNthCalledWith(1, user);
      expect(listener).toHaveBeenNthCalledWith(2, null);
      stop();
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });

    it('never starts listening when it is stopped before the client is ready', async () => {
      const { backend, auth } = setup();
      backend.onChange(vi.fn())();
      await Promise.resolve();
      await Promise.resolve();
      expect(auth.onAuthStateChange).not.toHaveBeenCalled();
    });

    it('does nothing without a client', async () => {
      const { backend } = setup(false);
      const stop = backend.onChange(vi.fn());
      await Promise.resolve();
      expect(() => stop()).not.toThrow();
    });
  });

  describe('signOut', () => {
    it('ends the session of this browser only', async () => {
      const { backend, auth } = setup();
      await backend.signOut();
      expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    });

    it('resolves without a client', async () => {
      await expect(setup(false).backend.signOut()).resolves.toBeUndefined();
    });
  });
});
