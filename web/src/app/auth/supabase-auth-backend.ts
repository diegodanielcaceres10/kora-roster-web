import { inject, Injectable } from '@angular/core';
import { SupabaseConnection } from '../supabase/supabase-connection';
import type { AuthBackend } from './auth-backend';
import { AuthUser, userFromSupabase } from './auth-user';

@Injectable({ providedIn: 'root' })
export class SupabaseAuthBackend implements AuthBackend {
  private readonly connection = inject(SupabaseConnection);

  async signInWithGoogle(credential: string, nonce: string): Promise<AuthUser> {
    const client = await this.connection.client();
    if (!client) throw new Error('Supabase is not available');
    const { data, error } = await client.auth.signInWithIdToken({
      provider: 'google',
      token: credential,
      nonce,
    });
    const user = data.user ? userFromSupabase(data.user) : null;
    if (error || !user) throw error ?? new Error('Supabase did not return an account');
    return user;
  }

  async restore(): Promise<AuthUser | null> {
    const client = await this.connection.client();
    if (!client) return null;
    const { data } = await client.auth.getSession();
    return data.session ? userFromSupabase(data.session.user) : null;
  }

  onChange(listener: (user: AuthUser | null) => void): () => void {
    let stopped = false;
    let unsubscribe = () => undefined as void;
    // The client may still be loading, so listening starts as soon as it is ready.
    void this.connection
      .client()
      .then((client) => {
        if (!client || stopped) return;
        const { data } = client.auth.onAuthStateChange((_event, session) =>
          listener(session ? userFromSupabase(session.user) : null),
        );
        unsubscribe = () => data.subscription.unsubscribe();
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
      unsubscribe();
    };
  }

  async signOut(): Promise<void> {
    // Only this browser is signed out: other devices keep their own session.
    await (await this.connection.client())?.auth.signOut({ scope: 'local' });
  }
}
