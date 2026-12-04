import { InjectionToken } from '@angular/core';

// The address and the public key of the Supabase project. They are set in src/environments/
// and handed over by app.config.ts. While either is empty, sign in is off. The key is public
// by design: what protects the data is row level security, never this key.
export const SUPABASE_URL = new InjectionToken<string>('SUPABASE_URL', {
  providedIn: 'root',
  factory: () => '',
});

export const SUPABASE_ANON_KEY = new InjectionToken<string>('SUPABASE_ANON_KEY', {
  providedIn: 'root',
  factory: () => '',
});
