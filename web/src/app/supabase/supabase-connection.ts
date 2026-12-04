import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, InjectionToken, PLATFORM_ID } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

// Where the Supabase library comes from. It is loaded when it is first needed, so it is not
// part of the first download of the site, which people who never sign in also make. Tests
// swap it, so none of them reaches the real library.
export const SUPABASE_LIBRARY = new InjectionToken<
  () => Promise<Pick<typeof import('@supabase/supabase-js'), 'createClient'>>
>('SUPABASE_LIBRARY', {
  providedIn: 'root',
  factory: () => () => import('@supabase/supabase-js'),
});

// The one Supabase client of the app. It only exists in the browser and only when the
// environment has the address and the key: prerendering and an unconfigured build never
// load the library nor reach Supabase.
@Injectable({ providedIn: 'root' })
export class SupabaseConnection {
  private readonly url = inject(SUPABASE_URL);
  private readonly key = inject(SUPABASE_ANON_KEY);
  private readonly library = inject(SUPABASE_LIBRARY);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private created: Promise<SupabaseClient> | null = null;

  client(): Promise<SupabaseClient | null> {
    if (!this.isBrowser || !this.url || !this.key) return Promise.resolve(null);
    this.created ??= this.library().then(({ createClient }) =>
      createClient(this.url, this.key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      }),
    );
    // If the library could not be loaded, the next call tries again.
    this.created.catch(() => (this.created = null));
    return this.created;
  }
}
