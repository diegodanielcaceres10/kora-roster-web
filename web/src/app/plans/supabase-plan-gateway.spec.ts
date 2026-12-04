import { TestBed } from '@angular/core/testing';
import { SupabaseConnection } from '../supabase/supabase-connection';
import { SupabasePlanGateway } from './supabase-plan-gateway';

function setup(answer: { data: unknown; error: unknown } | null) {
  const single = vi.fn(async () => answer);
  const select = vi.fn(() => ({ single }));
  const from = vi.fn(() => ({ select }));
  TestBed.configureTestingModule({
    providers: [
      { provide: SupabaseConnection, useValue: { client: async () => (answer ? { from } : null) } },
    ],
  });
  return { gateway: TestBed.inject(SupabasePlanGateway), from, select, single };
}

describe('SupabasePlanGateway', () => {
  it('reads the one row of the plan view, with the plan and its expiry', async () => {
    const { gateway, from, select } = setup({
      data: { plan: 'pro', expires_at: '2027-01-31T00:00:00Z' },
      error: null,
    });
    await expect(gateway.load()).resolves.toEqual({
      plan: 'pro',
      expiresAt: new Date('2027-01-31T00:00:00Z'),
    });
    expect(from).toHaveBeenCalledWith('my_plan');
    expect(select).toHaveBeenCalledWith('plan, expires_at');
  });

  it('fails when Supabase answers with an error', async () => {
    const { gateway } = setup({ data: null, error: new Error('permission denied') });
    await expect(gateway.load()).rejects.toThrow();
  });

  it('fails when there is no client', async () => {
    const { gateway } = setup(null);
    await expect(gateway.load()).rejects.toThrow();
  });
});
