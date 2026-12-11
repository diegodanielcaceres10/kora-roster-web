import { InjectionToken } from '@angular/core';

// The name of the Cloudinary account the images of the accounts live in. It is public: it is part
// of the address of every image. It is set in src/environments/ and handed over by
// environment-providers.ts, and it has to be the account the Supabase project signs uploads for.
// While it is empty there are no images.
export const CLOUDINARY_CLOUD_NAME = new InjectionToken<string>('CLOUDINARY_CLOUD_NAME', {
  providedIn: 'root',
  factory: () => '',
});
