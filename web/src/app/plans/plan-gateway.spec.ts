import { toPlanInfo } from './plan-gateway';

describe('toPlanInfo', () => {
  it('reads a Pro plan with its expiry date', () => {
    expect(toPlanInfo({ plan: 'pro', expires_at: '2027-01-31T00:00:00Z' })).toEqual({
      plan: 'pro',
      expiresAt: new Date('2027-01-31T00:00:00Z'),
    });
  });

  it('reads a plan that does not expire', () => {
    expect(toPlanInfo({ plan: 'pro', expires_at: null })).toEqual({ plan: 'pro', expiresAt: null });
    expect(toPlanInfo({ plan: 'free', expires_at: null })).toEqual({
      plan: 'free',
      expiresAt: null,
    });
  });

  it.each([
    ['an unknown plan', { plan: 'enterprise', expires_at: null }],
    ['a plan that is not text', { plan: 1, expires_at: null }],
    ['a row without a plan', { expires_at: null }],
    ['a row that is not an object', 'pro'],
    ['no row', null],
  ])('never gives Pro for %s', (_label, row) => {
    expect(toPlanInfo(row).plan).toBe('free');
  });

  it('ignores an expiry date that is not a date', () => {
    expect(toPlanInfo({ plan: 'pro', expires_at: 'soon' }).expiresAt).toBeNull();
    expect(toPlanInfo({ plan: 'pro', expires_at: 42 }).expiresAt).toBeNull();
  });
});
