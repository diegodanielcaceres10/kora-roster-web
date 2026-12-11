// Helpers for specs, not used by the app: fakes of the cloud store of images and of the
// database that keeps where they are. Every call waits in a list until the spec resolves or
// rejects it by hand.
import type { BrandImageRef, BrandImageUploader } from './brand-image-uploader';
import type { BrandImagesGateway, StoredBrandImage } from './brand-images-gateway';
import type { BrandSlot } from './slots';

export class FakeBrandImageUploader implements BrandImageUploader {
  uploads: {
    slot: BrandSlot;
    image: Blob;
    resolve: (ref: BrandImageRef) => void;
    reject: (error: Error) => void;
  }[] = [];
  removals: { slot: BrandSlot; resolve: () => void; reject: (error: Error) => void }[] = [];

  upload(slot: BrandSlot, image: Blob): Promise<BrandImageRef> {
    return new Promise((resolve, reject) => this.uploads.push({ slot, image, resolve, reject }));
  }

  remove(slot: BrandSlot): Promise<void> {
    return new Promise((resolve, reject) =>
      this.removals.push({ slot, resolve: () => resolve(), reject }),
    );
  }
}

export class FakeBrandImagesGateway implements BrandImagesGateway {
  loads: {
    resolve: (images: StoredBrandImage[]) => void;
    reject: (error: Error) => void;
  }[] = [];
  saves: {
    userId: string;
    slot: BrandSlot;
    ref: BrandImageRef;
    resolve: () => void;
    reject: (error: Error) => void;
  }[] = [];
  removals: { slot: BrandSlot; resolve: () => void; reject: (error: Error) => void }[] = [];

  load(): Promise<StoredBrandImage[]> {
    return new Promise((resolve, reject) => this.loads.push({ resolve, reject }));
  }

  save(userId: string, slot: BrandSlot, ref: BrandImageRef): Promise<void> {
    return new Promise((resolve, reject) =>
      this.saves.push({ userId, slot, ref, resolve: () => resolve(), reject }),
    );
  }

  remove(slot: BrandSlot): Promise<void> {
    return new Promise((resolve, reject) =>
      this.removals.push({ slot, resolve: () => resolve(), reject }),
    );
  }
}
