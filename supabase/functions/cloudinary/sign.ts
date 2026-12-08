// Signs the parameters of a call to the Cloudinary upload API, as its documentation describes:
// every parameter except the ones below, as name=value pairs sorted by name and joined with &,
// then the API secret with nothing in between, and the hexadecimal digest of all that. It is
// a plain hash, not an HMAC.
const NEVER_SIGNED = new Set(['file', 'cloud_name', 'resource_type', 'api_key']);

export type SignatureAlgorithm = 'SHA-1' | 'SHA-256';

export async function signParams(
  params: Record<string, string>,
  apiSecret: string,
  algorithm: SignatureAlgorithm = 'SHA-256',
): Promise<string> {
  const toSign = Object.keys(params)
    .filter((name) => !NEVER_SIGNED.has(name))
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join('&');
  const digest = await crypto.subtle.digest(
    algorithm,
    new TextEncoder().encode(toSign + apiSecret),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
