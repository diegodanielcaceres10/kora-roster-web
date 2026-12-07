import { inject, InjectionToken } from '@angular/core';
import { SupabasePreferencesGateway } from './supabase-preferences-gateway';

// What is kept in the cloud for an account: the version of the format and the document. The
// document is whatever was saved, so it is checked before it is used.
export interface StoredPreferences {
  version: number;
  data: unknown;
}

// Where the preferences of the signed-in account are kept in the cloud. UserPreferences
// talks to this interface, so tests use a fake.
export interface PreferencesGateway {
  // Gives nothing when the account has no row yet, and rejects when it cannot be read.
  load(): Promise<StoredPreferences | null>;
  // Replaces the row of the account, and rejects when it cannot be written.
  save(userId: string, stored: StoredPreferences): Promise<void>;
}

export const PREFERENCES_GATEWAY = new InjectionToken<PreferencesGateway>('PREFERENCES_GATEWAY', {
  providedIn: 'root',
  factory: () => inject(SupabasePreferencesGateway),
});
