import { Numbering } from '../core/format-teams';
import { StoryInput, StoryTeam } from '../core/story-layout';

export interface StoryInputOptions {
  teams: readonly StoryTeam[];
  header?: string;
  location: string;
  footer: string;
  numbering: Numbering;
  brand: string;
  theme: 'light' | 'dark';
  // The logo of the organization, when the account has one to show.
  logoUrl?: string;
}

/**
 * Builds the shared `StoryInput` payload used by both the preferences preview
 * and the downloaded/shared story image so both always include the same elements.
 */
export function buildStoryInput(options: StoryInputOptions): StoryInput {
  return {
    teams: options.teams,
    header: options.header ?? '',
    location: options.location,
    footer: options.footer,
    numbering: options.numbering,
    brand: options.brand,
    theme: options.theme,
    ...(options.logoUrl ? { logoUrl: options.logoUrl } : {}),
  };
}
