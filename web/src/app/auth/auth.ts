import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PendingTasks, PLATFORM_ID, signal } from '@angular/core';
import { I18n } from '../i18n/i18n';
import { browserStorage } from '../platform/browser-storage';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../supabase/config';
import { AUTH_BACKEND } from './auth-backend';
import { AuthUser } from './auth-user';
import { GOOGLE_CLIENT_ID } from './google/config';
import { GOOGLE_IDENTITY } from './google/google-identity';
import { createNonce } from './google/nonce';

// The session the first sign in of the app kept in the browser, before Supabase took over.
const LEGACY_SESSION_KEY = 'kora:session';

// Who is signed in. Google identifies the person and Supabase validates the credential and
// keeps the session.
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly clientId = inject(GOOGLE_CLIENT_ID);
  private readonly identity = inject(GOOGLE_IDENTITY);
  private readonly backend = inject(AUTH_BACKEND);
  private readonly i18n = inject(I18n);
  private readonly storage = browserStorage(inject(DOCUMENT));
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly tasks = inject(PendingTasks);

  readonly enabled =
    this.clientId !== '' && inject(SUPABASE_URL) !== '' && inject(SUPABASE_ANON_KEY) !== '';

  private readonly current = signal<AuthUser | null>(null);
  private readonly refused = signal(false);
  private readonly restored = signal(!this.enabled);

  readonly user = this.current.asReadonly();
  // True when the credential Google sent was not valid for this app.
  readonly rejected = this.refused.asReadonly();
  // False until the saved session, if any, has been looked for. The server never looks, so
  // the page it writes is the one the browser starts from.
  readonly ready = this.restored.asReadonly();

  // Google is started once with the first nonce, so every sign in of the page reuses it.
  private nonce: ReturnType<typeof createNonce> | null = null;

  constructor() {
    try {
      this.storage?.removeItem(LEGACY_SESSION_KEY);
    } catch {
      // The browser would not let it be removed; it is not used anymore.
    }
    if (this.enabled && this.isBrowser) void this.track(this.start());
  }

  async renderButton(host: HTMLElement): Promise<void> {
    const { hashed } = await this.track(this.pageNonce());
    return this.identity.renderButton(host, {
      clientId: this.clientId,
      locale: this.i18n.lang(),
      nonce: hashed,
      onCredential: (credential) => this.accept(credential),
    });
  }

  async signOut(): Promise<void> {
    this.current.set(null);
    this.refused.set(false);
    try {
      await this.backend.signOut();
    } catch {
      // The session could not be ended; the person is signed out in the page anyway.
    }
    try {
      await this.identity.disableAutoSelect();
    } catch {
      // Google could not be told; nothing else to do.
    }
  }

  private async start(): Promise<void> {
    this.backend.onChange((user) => this.current.set(user));
    try {
      this.current.set(await this.backend.restore());
    } catch {
      // No saved session could be read: the person starts signed out.
    } finally {
      this.restored.set(true);
    }
  }

  private pageNonce(): ReturnType<typeof createNonce> {
    return (this.nonce ??= createNonce());
  }

  // The app is not stable while this is going on, so rendering and tests wait for it.
  private track<T>(work: Promise<T>): Promise<T> {
    const done = this.tasks.add();
    return work.finally(done);
  }

  private accept(credential: string): Promise<void> {
    return this.track(this.signIn(credential));
  }

  private async signIn(credential: string): Promise<void> {
    const { raw } = await this.pageNonce();
    try {
      const user = await this.backend.signInWithGoogle(credential, raw);
      this.refused.set(false);
      this.current.set(user);
    } catch {
      this.refused.set(true);
    }
  }
}
