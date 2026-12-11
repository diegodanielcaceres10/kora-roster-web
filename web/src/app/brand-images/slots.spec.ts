import { BRAND_SLOTS, teamSlot } from './slots';

describe('brand image slots', () => {
  it('has the logo and one position for each of the six teams', () => {
    expect([...BRAND_SLOTS]).toEqual([
      'logo',
      'team-1',
      'team-2',
      'team-3',
      'team-4',
      'team-5',
      'team-6',
    ]);
  });

  it('names the position of a team from its index, which starts at zero', () => {
    expect(teamSlot(0)).toBe('team-1');
    expect(teamSlot(5)).toBe('team-6');
  });

  it.each([-1, 6, 1.5, Number.NaN])('has no position for the team index %s', (index) => {
    expect(() => teamSlot(index)).toThrow(RangeError);
  });
});
