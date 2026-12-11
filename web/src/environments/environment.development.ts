import { Environment } from './environment.model';

// Local settings, used by `ng serve` and the Docker container. They replace
// environment.ts when the development configuration is built (see angular.json).
//
// None of these values is secret: the client id and the site address are public and anyone
// can read them in the page. Never add a client secret, API key or password here.
export const environment: Environment = {
  // OAuth client id from Google Cloud Console, like '1234-abc.apps.googleusercontent.com'.
  // Its authorized origins must include http://localhost:4004. Empty keeps sign in off.
  googleClientId: '715944364484-sfcj050bicla7pkkitoi3bo6cugj1pck.apps.googleusercontent.com',
  // Leave empty locally: the canonical and hreflang links only make sense on the real site.
  siteUrl: '',
  // Address of the Supabase project, like 'https://abcd.supabase.co'. Empty keeps sign in off.
  supabaseUrl: 'https://jscphppeewwdbwnpjznk.supabase.co',
  // Public (anon or publishable) key of the Supabase project. Empty keeps sign in off. Never
  // put the service_role or secret key here.
  supabaseAnonKey: 'sb_publishable_HIvKpoaFYFSGo_v5QO2d9A_OU9v67Tl',
  // Name of the Cloudinary account that holds the images, public. It has to be the same one as
  // the CLOUDINARY_CLOUD_NAME secret of the Supabase project of this environment. Empty keeps
  // the images off.
  cloudinaryCloudName: 'diegodanielcaceres-development',
};
