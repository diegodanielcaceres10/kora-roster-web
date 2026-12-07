import { TestBed } from '@angular/core/testing';
import { SupabaseConnection } from '../supabase/supabase-connection';
import { SupabasePreferencesGateway } from './supabase-preferences-gateway';

interface Answer {
  data: unknown;
  error: unknown;
}

function setup(options: { load?: Answer; save?: Answer; noClient?: boolean } = {}) {
  const maybeSingle = vi.fn(async () => options.load ?? { data: null, error: null });
  const select = vi.fn(() => ({ maybeSingle }));
  const upsert = vi.fn(async () => options.save ?? { data: null, error: null });
  const from = vi.fn(() => ({ select, upsert }));
  TestBed.configureTestingModule({
    providers: [
      {
        provide: SupabaseConnection,
        useValue: { client: async () => (options.noClient ? null : { from }) },
      },
    ],
  });
  return { gateway: TestBed.inject(SupabasePreferencesGateway), from, select, upsert };
}

describe('SupabasePreferencesGateway', () => {
  describe('load', () => {
    it('reads the version and the document of the one row of the account', async () => {
      const { gateway, from, select } = setup({
        load: { data: { version: 2, data: { teamCount: 3 } }, error: null },
      });
      await expect(gateway.load()).resolves.toEqual({ version: 2, data: { teamCount: 3 } });
      expect(from).toHaveBeenCalledWith('preferences');
      expect(select).toHaveBeenCalledWith('version, data');
    });

    it('gives nothing when the account has no row yet', async () => {
      const { gateway } = setup({ load: { data: null, error: null } });
      await expect(gateway.load()).resolves.toBeNull();
    });

    it('gives a version nobody can read when the row has none', async () => {
      const { gateway } = setup({ load: { data: { version: 'two', data: {} }, error: null } });
      await expect(gateway.load()).resolves.toEqual({ version: 0, data: {} });
    });

    it('fails when Supabase answers with an error', async () => {
      const { gateway } = setup({ load: { data: null, error: new Error('permission denied') } });
      await expect(gateway.load()).rejects.toThrow();
    });

    it('fails when there is no client', async () => {
      await expect(setup({ noClient: true }).gateway.load()).rejects.toThrow();
    });
  });

  describe('save', () => {
    it('writes the row of the account, replacing the one it has', async () => {
      const { gateway, from, upsert } = setup();
      await gateway.save('user-1', { version: 2, data: { teamCount: 4 } });
      expect(from).toHaveBeenCalledWith('preferences');
      expect(upsert).toHaveBeenCalledWith(
        { user_id: 'user-1', version: 2, data: { teamCount: 4 } },
        { onConflict: 'user_id' },
      );
    });

    it('fails when Supabase answers with an error', async () => {
      const { gateway } = setup({ save: { data: null, error: new Error('offline') } });
      await expect(gateway.save('user-1', { version: 2, data: {} })).rejects.toThrow();
    });

    it('fails when there is no client', async () => {
      const { gateway } = setup({ noClient: true });
      await expect(gateway.save('user-1', { version: 2, data: {} })).rejects.toThrow();
    });
  });
});
