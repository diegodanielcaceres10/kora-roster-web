import type { BrandImages } from './brand-images';
import { LOGO_URL_SIZE, TEAM_URL_SIZE } from './sizes';
import { LOGO_SLOT, teamSlot } from './slots';

type Source = Pick<BrandImages, 'urlFor'>;

// The addresses the story is made with: the logo, and the image of the team at an index. Nothing
// when the account has none to show, so the story is made as it always was.
export const storyLogoUrl = (images: Source): string | undefined =>
  images.urlFor(LOGO_SLOT, LOGO_URL_SIZE) ?? undefined;

export const storyTeamImageUrl = (images: Source, teamIndex: number): string | undefined =>
  images.urlFor(teamSlot(teamIndex), TEAM_URL_SIZE) ?? undefined;
