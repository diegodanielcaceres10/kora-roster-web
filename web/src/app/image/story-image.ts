import { InjectionToken } from '@angular/core';
import {
  FontWeight,
  layoutStory,
  Measure,
  STORY_HEIGHT,
  STORY_WIDTH,
  StoryInput,
  StoryLayout,
} from '../core/story-layout';

// System fonts, with the emoji fonts of each platform as a fallback for the team icons
// and the goalkeeper glove.
export const STORY_FONT =
  'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, ' +
  '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

const fontOf = (size: number, weight: FontWeight) => `${weight} ${size}px ${STORY_FONT}`;

// The mark of Kora is the favicon of the site, the same picture as the one in the header.
export const LOGO_URL = 'favicon.png';
// The logo and the team images are decoration: the image is made without them rather than waiting
// for them for ever.
const LOGO_TIMEOUT_MS = 3000;

// Loads a picture to draw on the canvas. A picture from another address has to allow it, and it is
// asked for that way so that the canvas stays clean and the story can still be exported.
export function loadStoryImage(
  url: string,
  makeImage: () => HTMLImageElement = () => new Image(),
): Promise<CanvasImageSource | null> {
  return new Promise((resolve) => {
    const image = makeImage();
    image.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), LOGO_TIMEOUT_MS);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    image.src = url;
  });
}

export function loadStoryLogo(
  makeImage: () => HTMLImageElement = () => new Image(),
  url: string = LOGO_URL,
): Promise<CanvasImageSource | null> {
  return loadStoryImage(url, makeImage);
}

export function canvasMeasure(ctx: CanvasRenderingContext2D): Measure {
  return (text, size, weight) => {
    ctx.font = fontOf(size, weight);
    return ctx.measureText(text).width;
  };
}

// A rounded rectangle made of four arcs, which every browser draws the same way, with an
// outline when it has one.
function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  {
    x,
    y,
    width,
    height,
    radius,
    fill,
    stroke,
  }: Extract<StoryLayout['commands'][number], { kind: 'rect' }>,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
  ctx.fill();
  // The outline follows the same path, so it is drawn right after the fill.
  if (stroke) {
    ctx.lineWidth = stroke.width;
    ctx.strokeStyle = stroke.color;
    ctx.stroke();
  }
}

export function drawStory(
  ctx: CanvasRenderingContext2D,
  layout: StoryLayout,
  logo?: CanvasImageSource | null,
  teamImages?: readonly (CanvasImageSource | null)[],
): void {
  ctx.fillStyle = layout.background;
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.textBaseline = 'middle';
  for (const command of layout.commands) {
    if (command.kind === 'rect') {
      fillRoundedRect(ctx, command);
    } else if (command.kind === 'image') {
      const image = command.role === 'logo' ? logo : teamImages?.[command.team ?? -1];
      if (image) ctx.drawImage(image, command.x, command.y, command.width, command.height);
    } else {
      ctx.font = fontOf(command.size, command.weight);
      ctx.fillStyle = command.color;
      ctx.textAlign = command.align;
      ctx.fillText(command.text, command.x, command.y);
    }
  }
}

// The logo of the organization when it loads, else the mark of Kora, else nothing.
async function pickLogo(
  input: StoryInput,
  loadLogo: (url?: string) => Promise<CanvasImageSource | null>,
): Promise<CanvasImageSource | null> {
  const own = input.logoUrl ? await loadLogo(input.logoUrl).catch(() => null) : null;
  return own ?? (await loadLogo().catch(() => null));
}

export async function createStoryBlob(
  input: StoryInput,
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
  loadLogo: (url?: string) => Promise<CanvasImageSource | null> = (url) =>
    loadStoryLogo(undefined, url),
  loadImage: (url: string) => Promise<CanvasImageSource | null> = (url) => loadStoryImage(url),
): Promise<Blob> {
  const canvas = createCanvas();
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The 2D canvas is not available in this browser');
  // Without the logo or the images the story is still worth making, so a failure to load them
  // is not an error.
  const [logo, teamImages] = await Promise.all([
    pickLogo(input, loadLogo),
    Promise.all(
      input.teams.map((team) =>
        team.imageUrl ? loadImage(team.imageUrl).catch(() => null) : Promise.resolve(null),
      ),
    ),
  ]);
  // A team whose image did not load is made without room for it, so its title leaves no gap.
  const drawable: StoryInput = {
    ...input,
    teams: input.teams.map((team, i) => {
      if (teamImages[i] || !team.imageUrl) return team;
      const without = { ...team };
      delete without.imageUrl;
      return without;
    }),
  };
  drawStory(ctx, layoutStory(drawable, canvasMeasure(ctx)), logo, teamImages);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('The browser could not create the image')),
      'image/png',
    ),
  );
}

// A token so that screens and tests can replace how the image is made.
export const STORY_BLOB = new InjectionToken<(input: StoryInput) => Promise<Blob>>('STORY_BLOB', {
  providedIn: 'root',
  factory: () => (input) => createStoryBlob(input),
});
