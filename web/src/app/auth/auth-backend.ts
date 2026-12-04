import { inject, InjectionToken } from '@angular/core';
import type { AuthUser } from './auth-user';
import { SupabaseAuthBackend } from './supabase-auth-backend';

// What the app needs from the service that validates sign in and keeps the session. Auth
// talks to this interface, so tests use a fake.
export interface AuthBackend {
  // Rejects when the credential is not valid for this app.
  signInWithGoogle(credential: string, nonce: string): Promise<AuthUser>;
  restore(): Promise<AuthUser | null>;
  // Returns the function that stops listening.
  onChange(listener: (user: AuthUser | null) => void): () => void;
  signOut(): Promise<void>;
}

export const AUTH_BACKEND = new InjectionToken<AuthBackend>('AUTH_BACKEND', {
  providedIn: 'root',
  factory: () => inject(SupabaseAuthBackend),
});
