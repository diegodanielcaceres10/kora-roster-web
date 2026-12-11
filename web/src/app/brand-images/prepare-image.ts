import { BrandImageProblem } from './problem';

export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
// The longest side of the stored image. It matches the limit the upload is signed with.
export const MAX_SIDE = 512;
export const QUALITIES: readonly number[] = [0.85, 0.7, 0.55];
export const MAX_RESULT_BYTES = 250 * 1024;

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface Bitmap {
  width: number;
  height: number;
  close?: () => void;
}

// What the browser does for the preparation. Specs replace it, since jsdom cannot decode or
// draw images.
export interface PrepareDeps {
  decode(file: Blob): Promise<Bitmap>;
  encode(bitmap: Bitmap, width: number, height: number, quality: number): Promise<Blob | null>;
}

export const browserDeps: PrepareDeps = {
  decode: (file) => createImageBitmap(file),
  async encode(bitmap, width, height, quality) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(bitmap as ImageBitmap, 0, 0, width, height);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  },
};

// Makes the image the cloud will keep: it fits in MAX_SIDE without being enlarged or cropped, and
// weighs no more than MAX_RESULT_BYTES. Cloudinary cannot limit the size of a file, so this is
// where it is limited.
export async function prepareBrandImage(
  file: Blob,
  deps: PrepareDeps = browserDeps,
): Promise<Blob> {
  if (!ACCEPTED_TYPES.includes(file.type)) throw new BrandImageProblem('unsupported_type');
  if (file.size > MAX_SOURCE_BYTES) throw new BrandImageProblem('source_too_large');

  let bitmap: Bitmap;
  try {
    bitmap = await deps.decode(file);
  } catch {
    throw new BrandImageProblem('unreadable');
  }

  try {
    if (!(bitmap.width > 0) || !(bitmap.height > 0)) throw new BrandImageProblem('unreadable');
    const scale = Math.min(1, MAX_SIDE / bitmap.width, MAX_SIDE / bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    for (const quality of QUALITIES) {
      const result = await deps.encode(bitmap, width, height, quality);
      if (!result) throw new BrandImageProblem('unreadable');
      if (result.size <= MAX_RESULT_BYTES) return result;
    }
    throw new BrandImageProblem('too_heavy');
  } finally {
    bitmap.close?.();
  }
}
