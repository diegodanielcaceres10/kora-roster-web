import { signParams } from './sign.ts';

// The positions an account can put an image in: the logo and each of the six teams.
export const SLOTS = ['logo', 'team-1', 'team-2', 'team-3', 'team-4', 'team-5', 'team-6'] as const;
type Slot = (typeof SLOTS)[number];
type Action = 'sign' | 'delete';

export interface Deps {
  env: { cloudName: string; apiKey: string; apiSecret: string; uploadPreset: string };
  // Unix time in seconds.
  now(): number;
  // Who is behind the session in the Authorization header, or nobody.
  getUser(authorization: string): Promise<{ id: string } | null>;
  // The plan of that session, read with the session itself, or null when it cannot be read.
  getPlan(authorization: string): Promise<'free' | 'pro' | null>;
  fetch: typeof fetch;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
const fail = (error: string, status: number) => json({ error }, status);

async function readRequest(request: Request): Promise<{ action: Action; slot: Slot } | null> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const { action, slot } = body as Record<string, unknown>;
  if (action !== 'sign' && action !== 'delete') return null;
  if (typeof slot !== 'string' || !(SLOTS as readonly string[]).includes(slot)) return null;
  return { action, slot: slot as Slot };
}

export function createHandler(deps: Deps): (request: Request) => Promise<Response> {
  const { env } = deps;

  // The image of an account in a position always has the same path, so uploading another one
  // replaces it. The account comes from the verified session, never from the request.
  async function sign(authorization: string, publicId: string): Promise<Response> {
    const plan = await deps.getPlan(authorization).catch(() => null);
    if (plan === null) return fail('server_error', 500);
    if (plan !== 'pro') return fail('pro_required', 403);

    const timestamp = deps.now();
    const params = {
      allowed_formats: 'jpg,png,webp',
      invalidate: 'true',
      overwrite: 'true',
      public_id: publicId,
      timestamp: String(timestamp),
      transformation: 'c_limit,h_512,w_512',
      upload_preset: env.uploadPreset,
    };
    return json({
      cloud_name: env.cloudName,
      api_key: env.apiKey,
      timestamp,
      signature: await signParams(params, env.apiSecret),
      public_id: publicId,
      params,
    });
  }

  // Removing does not ask for Pro: whoever was Pro and no longer is can still take images down.
  async function remove(publicId: string): Promise<Response> {
    const params = {
      invalidate: 'true',
      public_id: publicId,
      timestamp: String(deps.now()),
    };
    const form = new URLSearchParams({
      ...params,
      api_key: env.apiKey,
      signature: await signParams(params, env.apiSecret),
    });
    try {
      const response = await deps.fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/image/destroy`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        },
      );
      const answer = await response.json().catch(() => null);
      // An image that was not there is as good as one that was removed.
      const removed = answer?.result === 'ok' || answer?.result === 'not found';
      return response.ok && removed ? json({ result: 'deleted' }) : fail('cloudinary_error', 502);
    } catch {
      return fail('cloudinary_error', 502);
    }
  }

  return async (request) => {
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (request.method !== 'POST') return fail('method_not_allowed', 405);

      const asked = await readRequest(request);
      if (!asked) return fail('bad_request', 400);
      if (!env.cloudName || !env.apiKey || !env.apiSecret || !env.uploadPreset) {
        return fail('server_error', 500);
      }

      const authorization = request.headers.get('authorization');
      if (!authorization) return fail('unauthorized', 401);
      const user = await deps.getUser(authorization).catch(() => null);
      if (!user) return fail('unauthorized', 401);

      const publicId = `kora/${user.id}/${asked.slot}`;
      return asked.action === 'sign' ? await sign(authorization, publicId) : await remove(publicId);
    } catch {
      return fail('server_error', 500);
    }
  };
}
