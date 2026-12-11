import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BrandImages } from '../../../brand-images/brand-images';
import { BrandImageProblemCode } from '../../../brand-images/problem';
import { BRAND_SLOTS, BrandSlot } from '../../../brand-images/slots';
import { DICTIONARIES } from '../../../i18n/dictionaries';
import { I18n } from '../../../i18n/i18n';
import { Entitlements, Plan } from '../../../plans/entitlements';
import { BrandImagesEditor } from './brand-images-editor';

const P = DICTIONARIES.en.brandImages;
const CODES: BrandImageProblemCode[] = [
  'unsupported_type',
  'source_too_large',
  'unreadable',
  'too_heavy',
  'not_pro',
  'config_mismatch',
  'upload_failed',
  'save_failed',
  'remove_failed',
];

function setup(plan: Plan = 'pro') {
  const urls = signal<Partial<Record<BrandSlot, string>>>({});
  const busySlots = signal<ReadonlySet<BrandSlot>>(new Set());
  const problems = signal<Partial<Record<BrandSlot, BrandImageProblemCode>>>({});
  const images = {
    urlFor: vi.fn((slot: BrandSlot) => urls()[slot] ?? null),
    has: (slot: BrandSlot) => urls()[slot] !== undefined,
    busy: (slot: BrandSlot) => busySlots().has(slot),
    problem: (slot: BrandSlot) => problems()[slot] ?? null,
    set: vi.fn(async () => undefined),
    clear: vi.fn(async () => undefined),
  };
  const currentPlan = signal<Plan>(plan);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: BrandImages, useValue: images },
      { provide: Entitlements, useValue: { plan: currentPlan.asReadonly() } },
    ],
  });
  TestBed.inject(I18n).setLang('en');
  const fixture = TestBed.createComponent(BrandImagesEditor);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const card = (slot: BrandSlot) => el.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
  const button = (slot: BrandSlot, label: string) =>
    [...(card(slot)?.querySelectorAll('button') ?? [])].find((b) => b.textContent?.includes(label));
  const fileInput = (slot: BrandSlot) =>
    card(slot)?.querySelector<HTMLInputElement>('input[type="file"]') ?? null;
  const detect = () => fixture.detectChanges();
  const pick = (slot: BrandSlot, file: File | null) => {
    const input = fileInput(slot) as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true });
    input.dispatchEvent(new Event('change'));
  };
  return {
    el,
    images,
    urls,
    busySlots,
    problems,
    currentPlan,
    card,
    button,
    fileInput,
    detect,
    pick,
  };
}

describe('BrandImagesEditor', () => {
  describe('for a Pro account', () => {
    it('has a place for the logo and one for each of the six teams, with their names', () => {
      const { el, card } = setup();
      expect(
        [...el.querySelectorAll('[data-slot]')].map((c) => c.getAttribute('data-slot')),
      ).toEqual([...BRAND_SLOTS]);
      expect(card('logo')?.textContent).toContain(P.logo);
      expect(card('team-3')?.textContent).toContain(P.team(3));
    });

    it('offers to choose an image where there is none, and nothing to remove', () => {
      const { card, button } = setup();
      expect(button('logo', P.choose)).toBeDefined();
      expect(button('logo', P.remove)).toBeUndefined();
      expect(button('logo', P.replace)).toBeUndefined();
      expect(card('logo')?.querySelector('img')).toBeNull();
    });

    it('shows the image of a position, with its name as description, and offers to replace or remove it', () => {
      const { card, button, urls, detect } = setup();
      urls.set({ 'team-2': 'https://img.test/team-2' });
      detect();
      const img = card('team-2')?.querySelector('img');
      expect(img?.getAttribute('src')).toBe('https://img.test/team-2');
      expect(img?.getAttribute('alt')).toBe(P.team(2));
      expect(button('team-2', P.replace)).toBeDefined();
      expect(button('team-2', P.remove)).toBeDefined();
      expect(button('team-2', P.choose)).toBeUndefined();
      expect(card('team-1')?.querySelector('img')).toBeNull();
    });

    it('accepts only the kinds of image that can be prepared, and describes the control for each position', () => {
      const { fileInput } = setup();
      for (const slot of BRAND_SLOTS) {
        const input = fileInput(slot);
        expect(input?.getAttribute('accept')).toBe('image/jpeg,image/png,image/webp');
        expect(input?.getAttribute('aria-label')).toBeTruthy();
      }
      expect(fileInput('logo')?.getAttribute('aria-label')).toContain(P.logo);
      expect(fileInput('team-4')?.getAttribute('aria-label')).toContain(P.team(4));
    });

    it('sends the chosen file to its position, and lets the same file be chosen again', () => {
      const { images, pick, fileInput } = setup();
      const file = new File(['x'], 'crest.png', { type: 'image/png' });
      pick('team-5', file);
      expect(images.set).toHaveBeenCalledTimes(1);
      expect(images.set).toHaveBeenCalledWith('team-5', file);
      expect(fileInput('team-5')?.value).toBe('');
    });

    it('does nothing when the window to choose a file is closed without choosing', () => {
      const { images, pick } = setup();
      pick('logo', null);
      expect(images.set).not.toHaveBeenCalled();
    });

    it('removes the image of the position it was asked in', () => {
      const { images, button, urls, detect } = setup();
      urls.set({ logo: 'https://img.test/logo' });
      detect();
      button('logo', P.remove)?.click();
      expect(images.clear).toHaveBeenCalledWith('logo');
    });

    it('says a position is busy and keeps its buttons off, without touching the others', () => {
      const { card, button, busySlots, urls, detect } = setup();
      urls.set({ logo: 'https://img.test/logo', 'team-1': 'https://img.test/team-1' });
      busySlots.set(new Set<BrandSlot>(['logo']));
      detect();
      expect(card('logo')?.textContent).toContain(P.busy);
      expect(button('logo', P.replace)?.disabled).toBe(true);
      expect(button('logo', P.remove)?.disabled).toBe(true);
      expect(card('team-1')?.textContent).not.toContain(P.busy);
      expect(button('team-1', P.replace)?.disabled).toBe(false);
    });

    it.each(CODES)('says what went wrong in a position, for the problem %s', (code) => {
      const { card, problems, detect } = setup();
      problems.set({ 'team-6': code });
      detect();
      const alert = card('team-6')?.querySelector('[role="alert"]');
      expect(alert?.textContent?.trim()).toBe(P.errors[code]);
      expect(P.errors[code].length).toBeGreaterThan(0);
      expect(card('team-1')?.querySelector('[role="alert"]')).toBeNull();
    });

    it('stops saying it once the problem is gone', () => {
      const { card, problems, detect } = setup();
      problems.set({ logo: 'unreadable' });
      detect();
      problems.set({});
      detect();
      expect(card('logo')?.querySelector('[role="alert"]')).toBeNull();
    });

    it('has the texts of every problem in the three languages', () => {
      for (const lang of ['en', 'es', 'pt'] as const) {
        for (const code of CODES) {
          expect(DICTIONARIES[lang].brandImages.errors[code]).toBeTruthy();
        }
      }
    });
  });

  describe('for an account that is not Pro', () => {
    it.each<Plan>(['free', 'anonymous'])(
      'shows no controls, only the notice, with the plan %s',
      (plan) => {
        const { el, card, fileInput } = setup(plan);
        expect(el.querySelectorAll('[data-slot]')).toHaveLength(0);
        expect(el.querySelector('input[type="file"]')).toBeNull();
        expect(el.querySelector('button')).toBeNull();
        expect(card('logo')).toBeNull();
        expect(fileInput('logo')).toBeNull();
        const notice = el.querySelector('app-lock-notice');
        expect(notice?.textContent).toContain(P.lockedNote);
      },
    );

    it('shows the controls when the plan becomes Pro and takes them away when it stops being Pro', () => {
      const { el, currentPlan, detect } = setup('free');
      currentPlan.set('pro');
      detect();
      expect(el.querySelectorAll('[data-slot]')).toHaveLength(7);
      expect(el.querySelector('app-lock-notice')).toBeNull();
      currentPlan.set('free');
      detect();
      expect(el.querySelectorAll('[data-slot]')).toHaveLength(0);
    });
  });
});
