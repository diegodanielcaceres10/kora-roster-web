import { inject, Injectable } from '@angular/core';
import { SupabaseConnection } from '../supabase/supabase-connection';
import type { BrandImageRef } from './brand-image-uploader';
import type { BrandImagesGateway, StoredBrandImage } from './brand-images-gateway';
import { BRAND_SLOTS, BrandSlot } from './slots';

const isSlot = (value: unknown): value is BrandSlot =>
  (BRAND_SLOTS as readonly unknown[]).includes(value);

@Injectable({ providedIn: 'root' })
export class SupabaseBrandImagesGateway implements BrandImagesGateway {
  private readonly connection = inject(SupabaseConnection);

  async load(): Promise<StoredBrandImage[]> {
    const client = await this.connection.client();
    if (!client) throw new Error('Supabase is not available');
    // The database only shows the rows of this account.
    const { data, error } = await client.from('brand_images').select('slot, public_id, version');
    if (error) throw error;
    if (!Array.isArray(data)) return [];
    const images: StoredBrandImage[] = [];
    for (const row of data as unknown[]) {
      const { slot, public_id, version } = (row ?? {}) as Record<string, unknown>;
      if (
        isSlot(slot) &&
        typeof public_id === 'string' &&
        typeof version === 'number' &&
        Number.isInteger(version) &&
        version > 0
      ) {
        images.push({ slot, publicId: public_id, version });
      }
    }
    return images;
  }

  async save(userId: string, slot: BrandSlot, ref: BrandImageRef): Promise<void> {
    const client = await this.connection.client();
    if (!client) throw new Error('Supabase is not available');
    const { error } = await client
      .from('brand_images')
      .upsert(
        { user_id: userId, slot, public_id: ref.publicId, version: ref.version },
        { onConflict: 'user_id,slot' },
      );
    if (error) throw error;
  }

  async remove(slot: BrandSlot): Promise<void> {
    const client = await this.connection.client();
    if (!client) throw new Error('Supabase is not available');
    const { error } = await client.from('brand_images').delete().eq('slot', slot);
    if (error) throw error;
  }
}
