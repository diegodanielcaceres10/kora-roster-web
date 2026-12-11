import { inject, Injectable, InjectionToken } from '@angular/core';
import { SupabaseConnection } from '../supabase/supabase-connection';
import type { BrandImageRef, BrandImageUploader } from './brand-image-uploader';
import { CLOUDINARY_CLOUD_NAME } from './config';
import { BrandImageProblem, BrandImageProblemCode } from './problem';
import type { BrandSlot } from './slots';

// How the file is sent to Cloudinary. Specs replace it.
export const CLOUDINARY_FETCH = new InjectionToken<typeof fetch>('CLOUDINARY_FETCH', {
  providedIn: 'root',
  factory: () => (input, init) => fetch(input, init),
});

interface Signed {
  cloudName: string;
  apiKey: string;
  signature: string;
  publicId: string;
  params: Record<string, string>;
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

// What the cloudinary function sends to be able to upload: the signature and the parameters it was
// made of. Anything else is not a usable answer.
function readSigned(data: unknown): Signed | null {
  if (typeof data !== 'object' || data === null) return null;
  const { cloud_name, api_key, signature, public_id, params } = data as Record<string, unknown>;
  if (!isText(cloud_name) || !isText(api_key) || !isText(signature) || !isText(public_id)) {
    return null;
  }
  if (typeof params !== 'object' || params === null || Array.isArray(params)) return null;
  const entries = Object.entries(params);
  if (!entries.every(([, value]) => typeof value === 'string')) return null;
  return {
    cloudName: cloud_name,
    apiKey: api_key,
    signature,
    publicId: public_id,
    params: Object.fromEntries(entries) as Record<string, string>,
  };
}

// Whether the function refused because the account is not Pro.
async function refusedAsNotPro(error: unknown): Promise<boolean> {
  const context = (error as { context?: unknown } | null)?.context;
  if (!(context instanceof Response) || context.status !== 403) return false;
  const body: unknown = await context.json().catch(() => null);
  return (body as { error?: unknown } | null)?.error === 'pro_required';
}

@Injectable({ providedIn: 'root' })
export class CloudinaryUploader implements BrandImageUploader {
  private readonly connection = inject(SupabaseConnection);
  private readonly cloudName = inject(CLOUDINARY_CLOUD_NAME);
  private readonly send = inject(CLOUDINARY_FETCH);

  async upload(slot: BrandSlot, image: Blob): Promise<BrandImageRef> {
    const client = await this.connection.client();
    if (!client) throw new BrandImageProblem('upload_failed');

    const { data, error } = await client.functions.invoke('cloudinary', {
      body: { action: 'sign', slot },
    });
    if (error) {
      throw new BrandImageProblem((await refusedAsNotPro(error)) ? 'not_pro' : 'upload_failed');
    }
    const signed = readSigned(data);
    if (!signed) throw new BrandImageProblem('upload_failed');

    // An image sent to an account the app does not look at would be lost.
    if (!this.cloudName || signed.cloudName !== this.cloudName) {
      throw new BrandImageProblem('config_mismatch');
    }

    // Exactly what was signed, plus the file: the key and the signature are what proves it.
    const form = new FormData();
    form.append('file', image, slot);
    form.append('api_key', signed.apiKey);
    form.append('signature', signed.signature);
    for (const [name, value] of Object.entries(signed.params)) form.append(name, value);

    try {
      const response = await this.send(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/image/upload`,
        { method: 'POST', body: form },
      );
      const uploaded: unknown = await response.json();
      const { public_id, version } = (uploaded ?? {}) as Record<string, unknown>;
      if (
        !response.ok ||
        public_id !== signed.publicId ||
        typeof version !== 'number' ||
        !Number.isInteger(version) ||
        version <= 0
      ) {
        throw new BrandImageProblem('upload_failed');
      }
      return { publicId: public_id, version };
    } catch (problem) {
      throw problem instanceof BrandImageProblem ? problem : new BrandImageProblem('upload_failed');
    }
  }

  async remove(slot: BrandSlot): Promise<void> {
    const fail = (code: BrandImageProblemCode = 'remove_failed') => new BrandImageProblem(code);
    const client = await this.connection.client();
    if (!client) throw fail();
    const { data, error } = await client.functions.invoke('cloudinary', {
      body: { action: 'delete', slot },
    });
    if (error || (data as { result?: unknown } | null)?.result !== 'deleted') throw fail();
  }
}
