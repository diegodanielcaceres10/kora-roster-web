// Helpers for specs, not used by the app: a person who signed in earlier, with or without
// preferences already saved in the browser.
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Auth } from '../auth/auth';
import { AuthUser } from '../auth/auth-user';
import { Preferences } from './preferences';
import { PreferencesGateway, StoredPreferences } from './preferences-gateway';

export const TEST_ACCOUNT: AuthUser = {
  id: '1122334455',
  name: 'Diego Daniel Caceres',
  email: 'diego@example.com',
  picture: '',
};

export const TEST_PREFERENCES: Preferences = {
  teamCount: 2,
  teams: [
    { icon: '🟢', color: '#00ff00' },
    { icon: '🟡', color: '#ffff00' },
    { icon: '🔴', color: '#43a047' },
    { icon: '🔵', color: '#fdd835' },
    { icon: '🟣', color: '#8e24aa' },
    { icon: '🟠', color: '#fb8c00' },
  ],
  header: '⚽ Amistoso',
  location: '',
  footer: 'Confirmen',
  numbering: 'paren',
};

// A stand-in for Auth with the person already signed in, for the specs that need somebody
// signed in and do not test how they got there. Sign in is off unless asked otherwise, as in
// a build without configuration. Call it before the first injection, like any TestBed
// configuration.
export function signedInAuth(account: AuthUser = TEST_ACCOUNT, enabled = false) {
  const current = signal<AuthUser | null>(account);
  return {
    enabled,
    user: current.asReadonly(),
    rejected: signal(false).asReadonly(),
    ready: signal(true).asReadonly(),
    renderButton: async () => undefined,
    signOut: async () => current.set(null),
  };
}

export function saveSession(preferences?: Preferences): void {
  try {
    TestBed.configureTestingModule({ providers: [{ provide: Auth, useValue: signedInAuth() }] });
  } catch {
    // An earlier call in the same test already did it; the module cannot be configured again.
  }
  if (preferences) {
    localStorage.setItem(
      `kora:prefs:${TEST_ACCOUNT.id}`,
      JSON.stringify({ version: 2, preferences }),
    );
  }
}

// A fake of the cloud store of preferences, whose answers the spec gives by hand: every
// call waits in `loads` or `saves` until the spec resolves or rejects it.
export class FakePreferencesGateway implements PreferencesGateway {
  loads: {
    resolve: (stored: StoredPreferences | null) => void;
    reject: (error: Error) => void;
  }[] = [];
  saves: {
    userId: string;
    stored: StoredPreferences;
    resolve: () => void;
    reject: (error: Error) => void;
  }[] = [];

  load(): Promise<StoredPreferences | null> {
    return new Promise((resolve, reject) => this.loads.push({ resolve, reject }));
  }

  save(userId: string, stored: StoredPreferences): Promise<void> {
    return new Promise((resolve, reject) =>
      this.saves.push({ userId, stored, resolve: () => resolve(), reject }),
    );
  }
}
