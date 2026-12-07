import { inject, Injectable } from '@angular/core';
import { SupabaseConnection } from '../supabase/supabase-connection';
import { PreferencesGateway, StoredPreferences } from './preferences-gateway';

@Injectable({ providedIn: 'root' })
export class SupabasePreferencesGateway implements PreferencesGateway {
  private readonly connection = inject(SupabaseConnection);

  async load(): Promise<StoredPreferences | null> {
    const client = await this.connection.client();
    if (!client) throw new Error('Supabase is not available');
    // The database only shows the row of this account, so there is at most one.
    const { data, error } = await client.from('preferences').select('version, data').maybeSingle();
    if (error) throw error;
    if (!data) return null;
    // A version that is not a number cannot be one the app reads.
    return { version: typeof data.version === 'number' ? data.version : 0, data: data.data };
  }

  async save(userId: string, stored: StoredPreferences): Promise<void> {
    const client = await this.connection.client();
    if (!client) throw new Error('Supabase is not available');
    const { error } = await client
      .from('preferences')
      .upsert(
        { user_id: userId, version: stored.version, data: stored.data },
        { onConflict: 'user_id' },
      );
    if (error) throw error;
  }
}
