import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Auth } from '../auth/auth';
import { AuthUser } from '../auth/auth-user';
import { settled } from '../auth/google/testing';
import { Entitlements, Plan } from '../plans/entitlements';
import { TEST_ACCOUNT } from '../preferences/testing';
import { BRAND_IMAGE_UPLOADER } from './brand-image-uploader';
import { BRAND_IMAGES_GATEWAY, StoredBrandImage } from './brand-images-gateway';
import { BrandImages, PREPARE_BRAND_IMAGE } from './brand-images';
import { CLOUDINARY_CLOUD_NAME } from './config';
import { BrandImageProblem } from './problem';
import { BrandSlot } from './slots';
import { FakeBrandImagesGateway, FakeBrandImageUploader } from './testing';

const ME: AuthUser = { ...TEST_ACCOUNT, id: 'user-1' };
const OTHER: AuthUser = { ...TEST_ACCOUNT, id: 'user-2' };

const stored = (slot: BrandSlot, version: number, user = 'user-1'): StoredBrandImage => ({
  slot,
  publicId: `kora/${user}/${slot}`,
  version,
});
const ref = (slot: BrandSlot, version: number, user = 'user-1') => {
  const { publicId } = stored(slot, version, user);
  return { publicId, version };
};
const url = (slot: BrandSlot, version: number, size = 128) =>
  `https://res.cloudinary.com/my-cloud/image/upload/c_limit,w_${size},h_${size},f_auto,q_auto/v${version}/kora/user-1/${slot}`;
const picked = () => new File(['x'], 'picked.png', { type: 'image/png' });

function setup(options: { plan?: Plan; user?: AuthUser | null; cloudName?: string } = {}) {
  const user = signal<AuthUser | null>(options.user === undefined ? ME : options.user);
  const plan = signal<Plan>(options.plan ?? 'pro');
  const gateway = new FakeBrandImagesGateway();
  const uploader = new FakeBrandImageUploader();
  const prepared = new Blob(['prepared'], { type: 'image/webp' });
  const prepare = vi.fn<(file: Blob) => Promise<Blob>>(() => Promise.resolve(prepared));
  TestBed.configureTestingModule({
    providers: [
      { provide: Auth, useValue: { user: user.asReadonly() } },
      { provide: Entitlements, useValue: { plan: plan.asReadonly() } },
      { provide: BRAND_IMAGES_GATEWAY, useValue: gateway },
      { provide: BRAND_IMAGE_UPLOADER, useValue: uploader },
      { provide: CLOUDINARY_CLOUD_NAME, useValue: options.cloudName ?? 'my-cloud' },
      { provide: PREPARE_BRAND_IMAGE, useValue: prepare },
    ],
  });
  const images = TestBed.inject(BrandImages);
  TestBed.tick();
  // What the app does once it notices a change in the account or the plan.
  const notice = async () => {
    TestBed.tick();
    await settled();
  };
  // Answers the read of the images and waits for it to be taken in.
  const loaded = async (rows: StoredBrandImage[] = [], index = 0) => {
    gateway.loads[index].resolve(rows);
    await settled();
  };
  return { images, user, plan, gateway, uploader, prepare, prepared, notice, loaded };
}

describe('BrandImages', () => {
  describe('reading the images', () => {
    it('reads them once for a Pro account and gives the address of each', async () => {
      const { images, gateway, loaded } = setup();
      expect(gateway.loads).toHaveLength(1);
      expect(images.ready()).toBe(false);
      await loaded([stored('logo', 3), stored('team-2', 7)]);
      expect(images.ready()).toBe(true);
      expect(images.has('logo')).toBe(true);
      expect(images.has('team-1')).toBe(false);
      expect(images.urlFor('logo', 128)).toBe(url('logo', 3));
      expect(images.urlFor('team-2', 256)).toBe(url('team-2', 7, 256));
      expect(images.urlFor('team-1', 128)).toBeNull();
    });

    it.each<[string, Plan, AuthUser | null]>([
      ['an account that is not Pro', 'free', ME],
      ['a visitor', 'anonymous', null],
    ])('does not read anything for %s, and shows nothing', (_label, plan, account) => {
      const { images, gateway } = setup({ plan, user: account });
      expect(gateway.loads).toHaveLength(0);
      expect(images.ready()).toBe(true);
      expect(images.urlFor('logo', 128)).toBeNull();
      expect(images.has('logo')).toBe(false);
    });

    it('reads when the plan becomes Pro, hides the images when it stops being Pro, and reads again when it returns', async () => {
      const { images, plan, gateway, notice, loaded } = setup({ plan: 'free' });
      expect(gateway.loads).toHaveLength(0);

      plan.set('pro');
      await notice();
      expect(gateway.loads).toHaveLength(1);
      await loaded([stored('logo', 3)]);
      expect(images.urlFor('logo', 128)).toBe(url('logo', 3));

      plan.set('free');
      await notice();
      expect(images.urlFor('logo', 128)).toBeNull();
      expect(images.has('logo')).toBe(false);
      expect(images.ready()).toBe(true);

      plan.set('pro');
      await notice();
      expect(gateway.loads).toHaveLength(2);
    });

    it('does not read again when the session of the same account is refreshed', async () => {
      const { user, gateway, notice } = setup();
      user.set({ ...ME });
      await notice();
      expect(gateway.loads).toHaveLength(1);
    });

    it('has no images, and is ready, when they cannot be read', async () => {
      const { images, gateway } = setup();
      gateway.loads[0].reject(new Error('offline'));
      await settled();
      expect(images.urlFor('logo', 128)).toBeNull();
      expect(images.ready()).toBe(true);
    });

    it('gives no address while the app has no Cloudinary account set', async () => {
      const { images, loaded } = setup({ cloudName: '' });
      await loaded([stored('logo', 3)]);
      expect(images.urlFor('logo', 128)).toBeNull();
    });

    it('forgets everything when the person signs out', async () => {
      const { images, user, notice, loaded } = setup();
      await loaded([stored('logo', 3)]);
      user.set(null);
      await notice();
      expect(images.urlFor('logo', 128)).toBeNull();
      expect(images.ready()).toBe(true);
    });

    it('ignores an answer that arrives after another account took over', async () => {
      const { images, user, gateway, notice, loaded } = setup();
      user.set(OTHER);
      await notice();
      expect(gateway.loads).toHaveLength(2);
      await loaded([stored('logo', 3)], 0);
      expect(images.has('logo')).toBe(false);
      expect(images.ready()).toBe(false);
      await loaded([], 1);
      expect(images.ready()).toBe(true);
    });
  });

  describe('putting an image', () => {
    it('prepares it, uploads it, saves where it is, and only then shows it', async () => {
      const { images, gateway, uploader, prepare, prepared, loaded } = setup();
      await loaded();
      const file = picked();
      const done = images.set('logo', file);
      await settled();
      expect(prepare).toHaveBeenCalledWith(file);
      expect(images.busy('logo')).toBe(true);
      expect(uploader.uploads).toHaveLength(1);
      expect(uploader.uploads[0].slot).toBe('logo');
      expect(uploader.uploads[0].image).toBe(prepared);
      expect(gateway.saves).toHaveLength(0);

      uploader.uploads[0].resolve(ref('logo', 5));
      await settled();
      expect(gateway.saves).toHaveLength(1);
      expect(gateway.saves[0]).toMatchObject({
        userId: 'user-1',
        slot: 'logo',
        ref: ref('logo', 5),
      });
      expect(images.urlFor('logo', 128)).toBeNull();

      gateway.saves[0].resolve();
      await done;
      expect(images.urlFor('logo', 128)).toBe(url('logo', 5));
      expect(images.busy('logo')).toBe(false);
      expect(images.problem('logo')).toBeNull();
    });

    it('shows the new version when it replaces one', async () => {
      const { images, gateway, uploader, loaded } = setup();
      await loaded([stored('logo', 3)]);
      const done = images.set('logo', picked());
      await settled();
      uploader.uploads[0].resolve(ref('logo', 4));
      await settled();
      gateway.saves[0].resolve();
      await done;
      expect(images.urlFor('logo', 128)).toBe(url('logo', 4));
    });

    it.each<[string, (c: ReturnType<typeof setup>) => Promise<void>, string]>([
      [
        'the upload fails',
        async (c) => {
          await settled();
          c.uploader.uploads[0].reject(new BrandImageProblem('upload_failed'));
        },
        'upload_failed',
      ],
      [
        'the function says the account is not Pro',
        async (c) => {
          await settled();
          c.uploader.uploads[0].reject(new BrandImageProblem('not_pro'));
        },
        'not_pro',
      ],
      [
        'the upload fails for a reason nobody named',
        async (c) => {
          await settled();
          c.uploader.uploads[0].reject(new Error('boom'));
        },
        'upload_failed',
      ],
      [
        'saving where it is fails',
        async (c) => {
          await settled();
          c.uploader.uploads[0].resolve(ref('logo', 9));
          await settled();
          c.gateway.saves[0].reject(new Error('denied'));
        },
        'save_failed',
      ],
    ])('keeps the image it had and says why when %s', async (_label, fail, code) => {
      const ctx = setup();
      await ctx.loaded([stored('logo', 3)]);
      const done = ctx.images.set('logo', picked());
      await fail(ctx);
      await done;
      expect(ctx.images.problem('logo')).toBe(code);
      expect(ctx.images.urlFor('logo', 128)).toBe(url('logo', 3));
      expect(ctx.images.busy('logo')).toBe(false);
      if (code !== 'save_failed') expect(ctx.gateway.saves).toHaveLength(0);
    });

    it('keeps the image it had and uploads nothing when the image cannot be prepared', async () => {
      const { images, gateway, uploader, prepare, loaded } = setup();
      await loaded([stored('logo', 3)]);
      prepare.mockRejectedValueOnce(new BrandImageProblem('unsupported_type'));
      await images.set('logo', picked());
      expect(images.problem('logo')).toBe('unsupported_type');
      expect(images.urlFor('logo', 128)).toBe(url('logo', 3));
      expect(images.busy('logo')).toBe(false);
      expect(uploader.uploads).toHaveLength(0);
      expect(gateway.saves).toHaveLength(0);

      prepare.mockRejectedValueOnce(new Error('boom'));
      await images.set('logo', picked());
      expect(images.problem('logo')).toBe('unreadable');
    });

    it('stops showing a problem after an action that works', async () => {
      const { images, gateway, uploader, prepare, prepared, loaded } = setup();
      await loaded();
      prepare.mockRejectedValueOnce(new BrandImageProblem('unreadable'));
      await images.set('logo', picked());
      expect(images.problem('logo')).toBe('unreadable');

      prepare.mockResolvedValue(prepared);
      const done = images.set('logo', picked());
      await settled();
      expect(images.problem('logo')).toBeNull();
      uploader.uploads[0].resolve(ref('logo', 1));
      await settled();
      gateway.saves[0].resolve();
      await done;
      expect(images.problem('logo')).toBeNull();
    });

    it('tells an account that is not Pro, without touching anything', async () => {
      const { images, gateway, uploader, prepare } = setup({ plan: 'free' });
      await images.set('logo', picked());
      expect(images.problem('logo')).toBe('not_pro');
      expect(prepare).not.toHaveBeenCalled();
      expect(uploader.uploads).toHaveLength(0);
      expect(gateway.saves).toHaveLength(0);
    });

    it('ignores a second action on a position while the first one is going on, and lets other positions go', async () => {
      const { images, uploader, loaded } = setup();
      await loaded();
      void images.set('logo', picked());
      await settled();
      await images.set('logo', picked());
      void images.set('team-1', picked());
      await settled();
      expect(uploader.uploads.map((u) => u.slot)).toEqual(['logo', 'team-1']);
      expect(images.busy('logo')).toBe(true);
      expect(images.busy('team-1')).toBe(true);
    });

    it('does not show the image of the old account, nor its state, to the new one', async () => {
      const { images, user, gateway, uploader, notice, loaded } = setup();
      await loaded();
      const done = images.set('logo', picked());
      await settled();

      user.set(OTHER);
      await notice();
      expect(images.busy('logo')).toBe(false);

      uploader.uploads[0].resolve(ref('logo', 5));
      await settled();
      expect(gateway.saves[0].userId).toBe('user-1');
      gateway.saves[0].resolve();
      await done;
      expect(images.has('logo')).toBe(false);
      expect(images.busy('logo')).toBe(false);
      expect(images.problem('logo')).toBeNull();
    });

    it('does not report to the new account a problem of what the old one was doing', async () => {
      const { images, user, uploader, notice, loaded } = setup();
      await loaded();
      const done = images.set('logo', picked());
      await settled();
      user.set(OTHER);
      await notice();
      uploader.uploads[0].reject(new BrandImageProblem('upload_failed'));
      await done;
      expect(images.problem('logo')).toBeNull();
      expect(images.busy('logo')).toBe(false);
    });

    it('starts the next account without the problems of the previous one', async () => {
      const { images, user, prepare, notice, loaded } = setup();
      await loaded();
      prepare.mockRejectedValueOnce(new BrandImageProblem('unreadable'));
      await images.set('logo', picked());
      expect(images.problem('logo')).toBe('unreadable');
      user.set(OTHER);
      await notice();
      expect(images.problem('logo')).toBeNull();
    });
  });

  describe('taking an image out', () => {
    it('removes it from the cloud first and from the database after, and then it is gone', async () => {
      const { images, gateway, uploader, loaded } = setup();
      await loaded([stored('logo', 3)]);
      const done = images.clear('logo');
      await settled();
      expect(images.busy('logo')).toBe(true);
      expect(uploader.removals.map((r) => r.slot)).toEqual(['logo']);
      expect(gateway.removals).toHaveLength(0);
      expect(images.has('logo')).toBe(true);

      uploader.removals[0].resolve();
      await settled();
      expect(gateway.removals.map((r) => r.slot)).toEqual(['logo']);
      gateway.removals[0].resolve();
      await done;
      expect(images.has('logo')).toBe(false);
      expect(images.urlFor('logo', 128)).toBeNull();
      expect(images.busy('logo')).toBe(false);
    });

    it('keeps the image and the row when the cloud cannot remove it', async () => {
      const { images, gateway, uploader, loaded } = setup();
      await loaded([stored('logo', 3)]);
      const done = images.clear('logo');
      await settled();
      uploader.removals[0].reject(new BrandImageProblem('remove_failed'));
      await done;
      expect(gateway.removals).toHaveLength(0);
      expect(images.has('logo')).toBe(true);
      expect(images.problem('logo')).toBe('remove_failed');
    });

    it('keeps the image and says so when the database cannot remove the row', async () => {
      const { images, gateway, uploader, loaded } = setup();
      await loaded([stored('logo', 3)]);
      const done = images.clear('logo');
      await settled();
      uploader.removals[0].resolve();
      await settled();
      gateway.removals[0].reject(new Error('denied'));
      await done;
      expect(images.has('logo')).toBe(true);
      expect(images.problem('logo')).toBe('remove_failed');
    });

    it('lets an account that is no longer Pro remove, since removing does not ask for Pro', async () => {
      const { images, uploader } = setup({ plan: 'free' });
      void images.clear('logo');
      await settled();
      expect(uploader.removals.map((r) => r.slot)).toEqual(['logo']);
    });
  });
});
