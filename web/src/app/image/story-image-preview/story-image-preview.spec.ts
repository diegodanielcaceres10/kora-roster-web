import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StoryInput } from '../../core/story-layout';
import { STORY_BLOB } from '../story-image';
import { StoryImagePreview } from './story-image-preview';

const PAUSE = 300;
const ALT = 'Vista previa de la imagen';
const LOADING = 'Generando la imagen…';
const FAILED = 'No se pudo generar la imagen';

const story = (player: string): StoryInput => ({
  teams: [{ title: 'Team 1', color: '#e53935', players: [{ name: player, isGoalkeeper: false }] }],
  location: '',
  footer: '',
  numbering: 'dot',
  brand: '',
});

@Component({
  imports: [StoryImagePreview],
  template: `<app-story-image-preview
    [storyInput]="input()"
    alt="${ALT}"
    loadingText="${LOADING}"
    failedText="${FAILED}"
  />`,
})
class Host {
  readonly input = signal<StoryInput>(story('Ana'));
}

// A promise that the test settles when it wants, to decide the order in which images arrive.
function deferred() {
  let resolve!: (blob: Blob) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<Blob>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup() {
  // The image is made with this stand-in, not with a canvas.
  const create = vi.fn<(input: StoryInput) => Promise<Blob>>(() =>
    Promise.resolve(new Blob(['png'], { type: 'image/png' })),
  );
  TestBed.configureTestingModule({ providers: [{ provide: STORY_BLOB, useValue: create }] });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;

  const image = () => el.querySelector('img');
  const loading = () => el.querySelector('[role="status"]');
  const failure = () => el.querySelector('[role="alert"]');
  const wait = async (ms = PAUSE) => {
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
  };
  const change = (input: StoryInput) => {
    fixture.componentInstance.input.set(input);
    fixture.detectChanges();
  };
  return { fixture, create, image, loading, failure, wait, change };
}

describe('StoryImagePreview', () => {
  let made = 0;

  beforeEach(() => {
    made = 0;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    URL.createObjectURL = vi.fn(() => `blob:image-${++made}`);
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  });

  describe('the first image', () => {
    it('says that the image is being made until it arrives', () => {
      const t = setup();
      expect(t.loading()?.textContent?.trim()).toBe(LOADING);
      expect(t.image()).toBeNull();
      expect(t.failure()).toBeNull();
    });

    it('waits for the input to stay still before making the image', async () => {
      const t = setup();
      await t.wait(PAUSE - 1);
      expect(t.create).not.toHaveBeenCalled();
      await t.wait(1);
      expect(t.create).toHaveBeenCalledTimes(1);
      expect(t.create).toHaveBeenCalledWith(t.fixture.componentInstance.input());
    });

    it('shows the image with its alt text when it arrives', async () => {
      const t = setup();
      await t.wait();
      expect(t.image()?.getAttribute('src')).toBe('blob:image-1');
      expect(t.image()?.getAttribute('alt')).toBe(ALT);
      expect(t.loading()).toBeNull();
      expect(t.failure()).toBeNull();
    });
  });

  describe('when the input changes', () => {
    it('makes only the last image when it changes during the pause', async () => {
      const t = setup();
      const next = story('Beto');
      await t.wait(200);
      t.change(next);
      await t.wait(PAUSE - 1);
      expect(t.create).not.toHaveBeenCalled();
      await t.wait(1);
      expect(t.create).toHaveBeenCalledTimes(1);
      expect(t.create).toHaveBeenCalledWith(next);
    });

    it('makes a new image for any other object, even with the same content', async () => {
      const t = setup();
      await t.wait();
      t.change({ ...t.fixture.componentInstance.input() });
      await t.wait();
      expect(t.create).toHaveBeenCalledTimes(2);
      expect(t.image()?.getAttribute('src')).toBe('blob:image-2');
    });

    it('does not make the image again for the very same input', async () => {
      const t = setup();
      await t.wait();
      t.change(t.fixture.componentInstance.input());
      await t.wait();
      expect(t.create).toHaveBeenCalledTimes(1);
      expect(t.image()?.getAttribute('src')).toBe('blob:image-1');
    });

    it('replaces the image and lets go of the previous one', async () => {
      const t = setup();
      await t.wait();
      t.change(story('Beto'));
      await t.wait();
      expect(t.image()?.getAttribute('src')).toBe('blob:image-2');
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:image-1');
      expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:image-2');
    });

    it('keeps the previous image on screen while the next one is being made', async () => {
      const t = setup();
      await t.wait();
      const next = deferred();
      t.create.mockReturnValueOnce(next.promise);
      t.change(story('Beto'));
      await t.wait();
      expect(t.image()?.getAttribute('src')).toBe('blob:image-1');
      expect(t.loading()).toBeNull();
    });
  });

  describe('when the images arrive out of order', () => {
    it('ignores an older image that arrives after a newer one', async () => {
      const t = setup();
      const older = deferred();
      t.create.mockReturnValueOnce(older.promise);
      await t.wait();
      t.change(story('Beto'));
      await t.wait();
      expect(t.image()?.getAttribute('src')).toBe('blob:image-1');
      older.resolve(new Blob(['old']));
      await t.wait(0);
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
      expect(t.image()?.getAttribute('src')).toBe('blob:image-1');
    });

    it('ignores an older failure that arrives after a newer image', async () => {
      const t = setup();
      const older = deferred();
      t.create.mockReturnValueOnce(older.promise);
      await t.wait();
      t.change(story('Beto'));
      await t.wait();
      older.reject(new Error('canvas'));
      await t.wait(0);
      expect(t.failure()).toBeNull();
      expect(t.image()?.getAttribute('src')).toBe('blob:image-1');
    });
  });

  describe('when the image cannot be made', () => {
    it('says so, and stops saying that it is being made', async () => {
      const t = setup();
      t.create.mockRejectedValueOnce(new Error('canvas'));
      await t.wait();
      expect(t.failure()?.textContent?.trim()).toBe(FAILED);
      expect(t.loading()).toBeNull();
      expect(t.image()).toBeNull();
    });

    it('tries again when the input changes, and the message goes away', async () => {
      const t = setup();
      t.create.mockRejectedValueOnce(new Error('canvas'));
      await t.wait();
      t.change(story('Beto'));
      await t.wait();
      expect(t.failure()).toBeNull();
      expect(t.image()?.getAttribute('src')).toBe('blob:image-1');
    });

    it('drops the message as soon as it tries again', async () => {
      const t = setup();
      t.create.mockRejectedValueOnce(new Error('canvas'));
      await t.wait();
      const next = deferred();
      t.create.mockReturnValueOnce(next.promise);
      t.change(story('Beto'));
      await t.wait();
      expect(t.failure()).toBeNull();
      expect(t.loading()?.textContent?.trim()).toBe(LOADING);
    });

    it('keeps the previous image on screen and says so when a later image fails', async () => {
      const t = setup();
      await t.wait();
      t.create.mockRejectedValueOnce(new Error('canvas'));
      t.change(story('Beto'));
      await t.wait();
      expect(t.image()?.getAttribute('src')).toBe('blob:image-1');
      expect(t.failure()?.textContent?.trim()).toBe(FAILED);
    });
  });

  describe('when it goes away', () => {
    it('lets go of the image it was showing', async () => {
      const t = setup();
      await t.wait();
      t.fixture.destroy();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:image-1');
    });

    it('makes no image if it goes away during the pause', async () => {
      const t = setup();
      await t.wait(100);
      t.fixture.destroy();
      await vi.advanceTimersByTimeAsync(PAUSE);
      expect(t.create).not.toHaveBeenCalled();
    });

    it('ignores an image that arrives after it went away', async () => {
      const t = setup();
      const late = deferred();
      t.create.mockReturnValueOnce(late.promise);
      await t.wait();
      t.fixture.destroy();
      late.resolve(new Blob(['late']));
      await vi.advanceTimersByTimeAsync(0);
      expect(URL.createObjectURL).not.toHaveBeenCalled();
    });
  });
});
