import { LOGO_URL_SIZE, TEAM_URL_SIZE } from './sizes';
import { storyLogoUrl, storyTeamImageUrl } from './story-urls';

describe('the addresses of the images of the story', () => {
  const images = {
    urlFor: vi.fn((slot: string, size: number) => (slot === 'team-3' ? null : `x/${slot}/${size}`)),
  };

  it('asks for the logo at the size the story needs', () => {
    expect(storyLogoUrl(images)).toBe(`x/logo/${LOGO_URL_SIZE}`);
  });

  it('asks for the image of a team by its index, which starts at zero', () => {
    expect(storyTeamImageUrl(images, 0)).toBe(`x/team-1/${TEAM_URL_SIZE}`);
    expect(storyTeamImageUrl(images, 5)).toBe(`x/team-6/${TEAM_URL_SIZE}`);
  });

  it('gives nothing, not null, when there is no image to show', () => {
    expect(storyTeamImageUrl(images, 2)).toBeUndefined();
    expect(storyLogoUrl({ urlFor: () => null })).toBeUndefined();
  });
});
