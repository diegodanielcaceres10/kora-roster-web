// Helpers for specs: a fake Google client and a fake of the service that validates sign in.
// Not used by the app.
import { SupabaseConnection } from '../../supabase/supabase-connection';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../../supabase/config';
import { AUTH_BACKEND, AuthBackend } from '../auth-backend';
import { AuthUser } from '../auth-user';
import { GOOGLE_CLIENT_ID } from './config';
import { GOOGLE_IDENTITY, GoogleButtonOptions, GoogleIdentity } from './google-identity';

export const TEST_CLIENT_ID = 'client-1.apps.googleusercontent.com';

export const TEST_USER: AuthUser = {
  id: '1122334455',
  name: 'Diego Daniel Caceres',
  email: 'diego@example.com',
  picture: 'https://lh3.googleusercontent.com/a/photo=s96-c',
};

// Any credential will do: the fake backend decides whether it is accepted.
export function makeCredential(): string {
  return 'google-credential';
}

// Lets what is already waiting (a restored session, a finished sign in) finish.
export const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

export class FakeGoogleIdentity implements GoogleIdentity {
  hosts: HTMLElement[] = [];
  options: { clientId: string; locale: string; nonce: string }[] = [];
  autoSelectDisabled = 0;
  renderFailure: Error | null = null;
  autoSelectFailure: Error | null = null;
  private onCredential: GoogleButtonOptions['onCredential'] | null = null;

  async renderButton(host: HTMLElement, options: GoogleButtonOptions): Promise<void> {
    if (this.renderFailure) throw this.renderFailure;
    this.hosts.push(host);
    this.options.push({
      clientId: options.clientId,
      locale: options.locale,
      nonce: options.nonce,
    });
    this.onCredential = options.onCredential;
  }

  async disableAutoSelect(): Promise<void> {
    this.autoSelectDisabled++;
    if (this.autoSelectFailure) throw this.autoSelectFailure;
  }

  // What Google does when the person chooses an account. It resolves once the app has
  // finished handling the credential.
  async pick(credential: string): Promise<void> {
    await this.onCredential?.(credential);
  }
}

export class FakeAuthBackend implements AuthBackend {
  // The saved session: what restore() finds and what a sign in leaves behind.
  session: AuthUser | null = null;
  // Who signs in when a credential is accepted.
  account: AuthUser = TEST_USER;
  signIns: { credential: string; nonce: string }[] = [];
  signedOut = 0;
  // Refuses the next credential, as Supabase does with one that is not valid.
  rejectNext = false;
  restoreFailure: Error | null = null;
  signOutFailure: Error | null = null;
  // Keeps restore() pending until it is resolved.
  restoreGate: Promise<void> | null = null;
  private readonly listeners = new Set<(user: AuthUser | null) => void>();

  async signInWithGoogle(credential: string, nonce: string): Promise<AuthUser> {
    this.signIns.push({ credential, nonce });
    if (this.rejectNext) {
      this.rejectNext = false;
      throw new Error('credential refused');
    }
    this.change(this.account);
    return this.account;
  }

  async restore(): Promise<AuthUser | null> {
    await this.restoreGate;
    if (this.restoreFailure) throw this.restoreFailure;
    return this.session;
  }

  onChange(listener: (user: AuthUser | null) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async signOut(): Promise<void> {
    this.signedOut++;
    if (this.signOutFailure) throw this.signOutFailure;
    this.change(null);
  }

  // What happens when the session changes somewhere else, such as another tab.
  change(user: AuthUser | null): void {
    this.session = user;
    this.listeners.forEach((listener) => listener(user));
  }
}

export function provideFakeGoogle(clientId = TEST_CLIENT_ID) {
  const fake = new FakeGoogleIdentity();
  const backend = new FakeAuthBackend();
  return {
    fake,
    backend,
    providers: [
      { provide: GOOGLE_CLIENT_ID, useValue: clientId },
      { provide: GOOGLE_IDENTITY, useValue: fake },
      { provide: AUTH_BACKEND, useValue: backend },
      { provide: SUPABASE_URL, useValue: 'https://test.supabase.co' },
      { provide: SUPABASE_ANON_KEY, useValue: 'test-anon-key' },
      // No spec reaches the real Supabase: without a client every read of data fails.
      { provide: SupabaseConnection, useValue: { client: async () => null } },
    ],
  };
}
