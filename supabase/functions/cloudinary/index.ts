import { createClient } from '@supabase/supabase-js';
import { createHandler } from './handler.ts';

// The preset made in the Cloudinary console for this app. Every Cloudinary account that the
// function is used with needs it.
const UPLOAD_PRESET = 'kora';

// Projects with the new API keys get SUPABASE_PUBLISHABLE_KEYS, a JSON object with the keys
// by name; the ones that still only have the legacy keys get SUPABASE_ANON_KEY.
function publishableKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
    if (typeof keys.default === 'string' && keys.default) return keys.default;
  } catch {
    // Not set, or not JSON: the legacy key is used.
  }
  return Deno.env.get('SUPABASE_ANON_KEY') ?? '';
}

// A client that acts as whoever made the request: it carries their session, so what it reads
// follows their own rules.
function asCaller(authorization: string) {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', publishableKey(), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

Deno.serve(
  createHandler({
    env: {
      cloudName: Deno.env.get('CLOUDINARY_CLOUD_NAME') ?? '',
      apiKey: Deno.env.get('CLOUDINARY_API_KEY') ?? '',
      apiSecret: Deno.env.get('CLOUDINARY_API_SECRET') ?? '',
      uploadPreset: UPLOAD_PRESET,
    },
    now: () => Math.floor(Date.now() / 1000),
    getUser: async (authorization) => {
      // The Auth service checks the token, so a key that is not a session finds nobody.
      const token = authorization.replace(/^Bearer\s+/i, '');
      const { data, error } = await asCaller(authorization).auth.getUser(token);
      return error || !data.user ? null : { id: data.user.id };
    },
    getPlan: async (authorization) => {
      // The view only shows the plan of whoever asks, and applies the expiry date.
      const { data, error } = await asCaller(authorization)
        .from('my_plan')
        .select('plan')
        .maybeSingle();
      if (error) return null;
      return data?.plan === 'pro' ? 'pro' : 'free';
    },
    fetch,
  }),
);
