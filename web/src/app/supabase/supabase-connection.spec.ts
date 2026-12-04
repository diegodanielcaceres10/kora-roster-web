import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { SUPABASE_LIBRARY, SupabaseConnection } from './supabase-connection';

const createClient = vi.fn(() => ({ marker: 'client' }));
const library = vi.fn(async () => ({ createClient }));

function setup({
  platform = 'browser',
  url = 'https://abcd.supabase.co',
  key = 'public-key',
} = {}) {
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: platform },
      { provide: SUPABASE_URL, useValue: url },
      { provide: SUPABASE_ANON_KEY, useValue: key },
      { provide: SUPABASE_LIBRARY, useValue: library },
    ],
  });
  return TestBed.inject(SupabaseConnection);
}

describe('SupabaseConnection', () => {
  beforeEach(() => {
    createClient.mockClear();
    library.mockClear();
  });

  it('gives no client on the server, where nothing should reach Supabase', async () => {
    await expect(setup({ platform: 'server' }).client()).resolves.toBeNull();
    expect(library).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('gives no client while the address is empty, without loading the library', async () => {
    await expect(setup({ url: '' }).client()).resolves.toBeNull();
    expect(library).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('gives no client while the key is empty, without loading the library', async () => {
    await expect(setup({ key: '' }).client()).resolves.toBeNull();
    expect(library).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('loads the library and creates the client once, keeping the session in the browser', async () => {
    const connection = setup();
    const [first, second] = await Promise.all([connection.client(), connection.client()]);
    expect(second).toBe(first);
    expect(await connection.client()).toBe(first);
    expect(library).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledWith('https://abcd.supabase.co', 'public-key', {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  });

  it('tries to load the library again when it could not be loaded', async () => {
    library.mockRejectedValueOnce(new Error('offline'));
    const connection = setup();
    await expect(connection.client()).rejects.toThrow('offline');
    await expect(connection.client()).resolves.toEqual({ marker: 'client' });
    expect(library).toHaveBeenCalledTimes(2);
  });
});
