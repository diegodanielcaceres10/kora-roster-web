import { TestBed } from '@angular/core/testing';
import { SupabaseConnection } from '../supabase/supabase-connection';
import { SupabaseBrandImagesGateway } from './supabase-brand-images-gateway';

interface Answer {
  data: unknown;
  error: unknown;
}

function setup(options: { answer?: Answer; noClient?: boolean } = {}) {
  const answer = options.answer ?? { data: null, error: null };
  const eq = vi.fn(async () => answer);
  const remove = vi.fn(() => ({ eq }));
  const select = vi.fn(async () => answer);
  const upsert = vi.fn(async () => answer);
  const from = vi.fn(() => ({ select, upsert, delete: remove }));
  TestBed.configureTestingModule({
    providers: [
      {
        provide: SupabaseConnection,
        useValue: { client: async () => (options.noClient ? null : { from }) },
      },
    ],
  });
  return { gateway: TestBed.inject(SupabaseBrandImagesGateway), from, select, upsert, remove, eq };
}

describe('SupabaseBrandImagesGateway', () => {
  describe('load', () => {
    it('reads the position, the path and the version of every image of the account', async () => {
      const { gateway, from, select } = setup({
        answer: {
          data: [
            { slot: 'logo', public_id: 'kora/u/logo', version: 3 },
            { slot: 'team-2', public_id: 'kora/u/team-2', version: 7 },
          ],
          error: null,
        },
      });
      await expect(gateway.load()).resolves.toEqual([
        { slot: 'logo', publicId: 'kora/u/logo', version: 3 },
        { slot: 'team-2', publicId: 'kora/u/team-2', version: 7 },
      ]);
      expect(from).toHaveBeenCalledWith('brand_images');
      expect(select).toHaveBeenCalledWith('slot, public_id, version');
    });

    it('leaves out rows that cannot be used', async () => {
      const { gateway } = setup({
        answer: {
          data: [
            { slot: 'banner', public_id: 'kora/u/banner', version: 1 },
            { slot: 'logo', public_id: 5, version: 1 },
            { slot: 'logo', public_id: 'kora/u/logo', version: 0 },
            { slot: 'logo', public_id: 'kora/u/logo', version: 1.5 },
            { slot: 'logo', public_id: 'kora/u/logo', version: '2' },
            null,
            'row',
            { slot: 'team-1', public_id: 'kora/u/team-1', version: 2 },
          ],
          error: null,
        },
      });
      await expect(gateway.load()).resolves.toEqual([
        { slot: 'team-1', publicId: 'kora/u/team-1', version: 2 },
      ]);
    });

    it('gives nothing when the answer is not a list', async () => {
      const { gateway } = setup({ answer: { data: null, error: null } });
      await expect(gateway.load()).resolves.toEqual([]);
    });

    it('fails when Supabase answers with an error', async () => {
      const { gateway } = setup({ answer: { data: null, error: new Error('denied') } });
      await expect(gateway.load()).rejects.toThrow();
    });

    it('fails when there is no client', async () => {
      await expect(setup({ noClient: true }).gateway.load()).rejects.toThrow();
    });
  });

  describe('save', () => {
    it('writes the image of the account in the position, replacing the one it has', async () => {
      const { gateway, from, upsert } = setup();
      await gateway.save('user-1', 'team-3', { publicId: 'kora/user-1/team-3', version: 9 });
      expect(from).toHaveBeenCalledWith('brand_images');
      expect(upsert).toHaveBeenCalledWith(
        { user_id: 'user-1', slot: 'team-3', public_id: 'kora/user-1/team-3', version: 9 },
        { onConflict: 'user_id,slot' },
      );
    });

    it('fails when Supabase answers with an error', async () => {
      const { gateway } = setup({ answer: { data: null, error: new Error('denied') } });
      await expect(
        gateway.save('user-1', 'logo', { publicId: 'kora/user-1/logo', version: 1 }),
      ).rejects.toThrow();
    });

    it('fails when there is no client', async () => {
      const { gateway } = setup({ noClient: true });
      await expect(
        gateway.save('user-1', 'logo', { publicId: 'kora/user-1/logo', version: 1 }),
      ).rejects.toThrow();
    });
  });

  describe('remove', () => {
    it('deletes the image of the position', async () => {
      const { gateway, from, remove, eq } = setup();
      await gateway.remove('team-4');
      expect(from).toHaveBeenCalledWith('brand_images');
      expect(remove).toHaveBeenCalled();
      expect(eq).toHaveBeenCalledWith('slot', 'team-4');
    });

    it('fails when Supabase answers with an error', async () => {
      const { gateway } = setup({ answer: { data: null, error: new Error('denied') } });
      await expect(gateway.remove('logo')).rejects.toThrow();
    });

    it('fails when there is no client', async () => {
      const { gateway } = setup({ noClient: true });
      await expect(gateway.remove('logo')).rejects.toThrow();
    });
  });
});
