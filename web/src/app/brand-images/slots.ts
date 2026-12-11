// The places an account can put an image in: the logo of its organization and one for each of
// the six teams. They are the same names the database and the Cloudinary function use.
export const BRAND_SLOTS = [
  'logo',
  'team-1',
  'team-2',
  'team-3',
  'team-4',
  'team-5',
  'team-6',
] as const;

export type BrandSlot = (typeof BRAND_SLOTS)[number];

export const LOGO_SLOT: BrandSlot = 'logo';

// The position of the team at an index, which starts at zero like the teams of a draw do.
export function teamSlot(index: number): BrandSlot {
  if (!Number.isInteger(index) || index < 0 || index > 5) {
    throw new RangeError(`There is no team at index ${index}`);
  }
  return BRAND_SLOTS[index + 1];
}
