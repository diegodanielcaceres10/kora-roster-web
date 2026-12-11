import { inject, InjectionToken } from '@angular/core';
import type { BrandImageRef } from './brand-image-uploader';
import type { BrandSlot } from './slots';
import { SupabaseBrandImagesGateway } from './supabase-brand-images-gateway';

export type StoredBrandImage = BrandImageRef & { slot: BrandSlot };

// Where the references to the images of the signed-in account are kept in the database.
// BrandImages talks to this interface, so tests use a fake. All three reject when they cannot
// reach the database.
export interface BrandImagesGateway {
  load(): Promise<StoredBrandImage[]>;
  save(userId: string, slot: BrandSlot, ref: BrandImageRef): Promise<void>;
  remove(slot: BrandSlot): Promise<void>;
}

export const BRAND_IMAGES_GATEWAY = new InjectionToken<BrandImagesGateway>('BRAND_IMAGES_GATEWAY', {
  providedIn: 'root',
  factory: () => inject(SupabaseBrandImagesGateway),
});
