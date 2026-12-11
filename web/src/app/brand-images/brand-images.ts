import {
  computed,
  effect,
  inject,
  Injectable,
  InjectionToken,
  linkedSignal,
  PendingTasks,
  untracked,
} from '@angular/core';
import { Auth } from '../auth/auth';
import { Entitlements } from '../plans/entitlements';
import { BRAND_IMAGE_UPLOADER, BrandImageRef } from './brand-image-uploader';
import { BRAND_IMAGES_GATEWAY } from './brand-images-gateway';
import { CLOUDINARY_CLOUD_NAME } from './config';
import { prepareBrandImage } from './prepare-image';
import { BrandImageProblem, BrandImageProblemCode } from './problem';
import { BrandSlot } from './slots';

// How an image is made ready to be kept. Specs replace it.
export const PREPARE_BRAND_IMAGE = new InjectionToken<(file: Blob) => Promise<Blob>>(
  'PREPARE_BRAND_IMAGE',
  { providedIn: 'root', factory: () => (file) => prepareBrandImage(file) },
);

// A step that fails as a BrandImageProblem: the one it already is, or `fallback` for anything else
// (always `fallback` when `always`, because the step cannot name its own problem).
function failAs(fallback: BrandImageProblemCode, always = false) {
  return (error: unknown): never => {
    throw !always && error instanceof BrandImageProblem ? error : new BrandImageProblem(fallback);
  };
}

type Images = Partial<Record<BrandSlot, BrandImageRef>>;
type Problems = Partial<Record<BrandSlot, BrandImageProblemCode>>;

// The logo and the team images of the signed-in account. Only a Pro account has them: they are
// read, shown and changed while the plan is Pro, and kept (not shown) when it ends.
@Injectable({ providedIn: 'root' })
export class BrandImages {
  private readonly auth = inject(Auth);
  private readonly entitlements = inject(Entitlements);
  private readonly gateway = inject(BRAND_IMAGES_GATEWAY);
  private readonly uploader = inject(BRAND_IMAGE_UPLOADER);
  private readonly cloudName = inject(CLOUDINARY_CLOUD_NAME);
  private readonly prepare = inject(PREPARE_BRAND_IMAGE);
  private readonly tasks = inject(PendingTasks);

  private readonly userId = computed(() => this.auth.user()?.id ?? null);
  // The account whose images are read and shown: the signed-in one, while it is Pro.
  private readonly proId = computed(() =>
    this.entitlements.plan() === 'pro' ? this.userId() : null,
  );

  private readonly images = linkedSignal<string | null, Images>({
    source: this.proId,
    computation: () => ({}),
  });
  private readonly loaded = linkedSignal<string | null, boolean>({
    source: this.proId,
    computation: (id) => id === null,
  });
  private readonly busyPositions = linkedSignal<string | null, ReadonlySet<BrandSlot>>({
    source: this.userId,
    computation: () => new Set(),
  });
  private readonly problems = linkedSignal<string | null, Problems>({
    source: this.userId,
    computation: () => ({}),
  });

  // False while the images of a Pro account are being read.
  readonly ready = this.loaded.asReadonly();

  private runs = 0;

  constructor() {
    // Once for each account that is Pro, not each time its session is refreshed.
    effect(() => {
      const id = this.proId();
      if (id !== null) untracked(() => void this.load(id));
    });
  }

  has(slot: BrandSlot): boolean {
    return this.proId() !== null && this.images()[slot] !== undefined;
  }

  // The address to show the image of a position at about `size` pixels, or nothing.
  urlFor(slot: BrandSlot, size: number): string | null {
    const image = this.proId() !== null ? this.images()[slot] : undefined;
    if (!image || !this.cloudName) return null;
    const fit = `c_limit,w_${size},h_${size},f_auto,q_auto`;
    return `https://res.cloudinary.com/${this.cloudName}/image/upload/${fit}/v${image.version}/${image.publicId}`;
  }

  busy(slot: BrandSlot): boolean {
    return this.busyPositions().has(slot);
  }

  problem(slot: BrandSlot): BrandImageProblemCode | null {
    return this.problems()[slot] ?? null;
  }

  // Prepares the file, puts it in the cloud and saves where it is. The image that was there is
  // only replaced when all of that worked.
  async set(slot: BrandSlot, file: File): Promise<void> {
    const account = this.userId();
    if (!account || this.busy(slot)) return;
    const proId = this.proId();
    if (proId === null) {
      this.setProblem(slot, 'not_pro');
      return;
    }
    this.begin(slot);
    try {
      const image = await this.prepare(file).catch(failAs('unreadable'));
      const ref = await this.uploader.upload(slot, image).catch(failAs('upload_failed'));
      await this.gateway.save(proId, slot, ref).catch(failAs('save_failed', true));
      if (this.proId() === proId) this.images.update((images) => ({ ...images, [slot]: ref }));
      this.finish(account, slot, null);
    } catch (error) {
      this.finish(account, slot, (error as BrandImageProblem).code);
    }
  }

  // Takes the image out of the cloud first and out of the database after, so a row never points
  // to an image that is still there without anybody knowing.
  async clear(slot: BrandSlot): Promise<void> {
    const account = this.userId();
    if (!account || this.busy(slot)) return;
    this.begin(slot);
    try {
      await this.uploader.remove(slot);
      await this.gateway.remove(slot);
      if (this.userId() === account) {
        this.images.update((images) => {
          const next = { ...images };
          delete next[slot];
          return next;
        });
      }
      this.finish(account, slot, null);
    } catch {
      this.finish(account, slot, 'remove_failed');
    }
  }

  private async load(id: string): Promise<void> {
    const run = ++this.runs;
    const done = this.tasks.add();
    try {
      const rows = await this.gateway.load();
      // Another account, or no longer Pro, while waiting.
      if (run !== this.runs || this.proId() !== id) return;
      const images: Images = {};
      for (const { slot, publicId, version } of rows) images[slot] = { publicId, version };
      this.images.set(images);
    } catch {
      // No images could be read: there are none to show.
    } finally {
      if (run === this.runs && this.proId() === id) this.loaded.set(true);
      done();
    }
  }

  private begin(slot: BrandSlot): void {
    this.busyPositions.update((busy) => new Set(busy).add(slot));
    this.problems.update((problems) => ({ ...problems, [slot]: undefined }));
  }

  // Ends what began for `account`; if the account changed meanwhile, the new one is left alone.
  private finish(account: string, slot: BrandSlot, problem: BrandImageProblemCode | null): void {
    if (this.userId() !== account) return;
    this.busyPositions.update((busy) => {
      const next = new Set(busy);
      next.delete(slot);
      return next;
    });
    if (problem) this.setProblem(slot, problem);
  }

  private setProblem(slot: BrandSlot, code: BrandImageProblemCode): void {
    this.problems.update((problems) => ({ ...problems, [slot]: code }));
  }
}
