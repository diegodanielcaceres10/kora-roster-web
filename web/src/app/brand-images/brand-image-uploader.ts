import { inject, InjectionToken } from '@angular/core';
import { CloudinaryUploader } from './cloudinary-uploader';
import type { BrandSlot } from './slots';

// Where an image is kept in the cloud: its path and the version Cloudinary gave that upload.
export interface BrandImageRef {
  publicId: string;
  version: number;
}

// Puts the image of a position in the cloud and takes it out. BrandImages talks to this
// interface, so tests use a fake. Both reject with a BrandImageProblem.
export interface BrandImageUploader {
  upload(slot: BrandSlot, image: Blob): Promise<BrandImageRef>;
  remove(slot: BrandSlot): Promise<void>;
}

export const BRAND_IMAGE_UPLOADER = new InjectionToken<BrandImageUploader>('BRAND_IMAGE_UPLOADER', {
  providedIn: 'root',
  factory: () => inject(CloudinaryUploader),
});
