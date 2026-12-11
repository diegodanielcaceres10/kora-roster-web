import { Provider } from '@angular/core';
import { Environment } from '../environments/environment.model';
import { GOOGLE_CLIENT_ID } from './auth/google/config';
import { CLOUDINARY_CLOUD_NAME } from './brand-images/config';
import { SITE_URL } from './i18n/site';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase/config';

// Hands the settings of the environment being built to the parts of the app that need them.
export function provideEnvironment(environment: Environment): Provider[] {
  return [
    { provide: GOOGLE_CLIENT_ID, useValue: environment.googleClientId },
    { provide: SITE_URL, useValue: environment.siteUrl },
    { provide: SUPABASE_URL, useValue: environment.supabaseUrl },
    { provide: SUPABASE_ANON_KEY, useValue: environment.supabaseAnonKey },
    { provide: CLOUDINARY_CLOUD_NAME, useValue: environment.cloudinaryCloudName },
  ];
}
