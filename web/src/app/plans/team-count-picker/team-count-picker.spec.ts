import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DICTIONARIES } from '../../i18n/dictionaries';
import { I18n } from '../../i18n/i18n';
import { saveSession } from '../../preferences/testing';
import { TeamCountPicker } from './team-count-picker';

const LABEL = 'Cantidad de equipos';

@Component({
  imports: [TeamCountPicker],
  template: `<app-team-count-picker
    label="${LABEL}"
    [value]="value()"
    (valueChange)="choose($event)"
  />`,
})
class Host {
  readonly value = signal(2);
  readonly chosen: number[] = [];

  choose(count: number): void {
    this.chosen.push(count);
    this.value.set(count);
  }
}

function setup({ account = false, lang = 'es' as 'es' | 'en' } = {}) {
  if (account) saveSession();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.inject(I18n).setLang(lang);
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;

  const radios = () =>
    Array.from(
      el.querySelectorAll(`[role="radiogroup"][aria-label="${LABEL}"] [role="radio"]`),
    ) as HTMLElement[];
  const notice = () =>
    el.querySelector('app-lock-notice [role="status"]')?.textContent?.replace(/\s+/g, ' ').trim();
  const press = (index: number) => {
    radios()[index].click();
    fixture.detectChanges();
  };
  const isLocked = (radio: HTMLElement) => radio.getAttribute('aria-disabled') === 'true';
  return { fixture, host: fixture.componentInstance, el, radios, notice, press, isLocked };
}

describe('TeamCountPicker', () => {
  afterEach(() => localStorage.clear());

  describe('the numbers it offers', () => {
    it('offers every number of teams, named with the label it is given', () => {
      const { radios } = setup();
      expect(radios().map((r) => r.textContent?.trim())).toEqual(['2', '3', '4', '5', '6']);
    });

    it('has the current number chosen, and follows it when it changes', () => {
      const { radios, host, fixture } = setup({ account: true });
      const checked = () => radios().map((r) => r.getAttribute('aria-checked'));
      expect(checked()).toEqual(['true', 'false', 'false', 'false', 'false']);
      host.value.set(4);
      fixture.detectChanges();
      expect(checked()).toEqual(['false', 'false', 'true', 'false', 'false']);
    });

    it('locks the numbers the plan does not allow, without an account', () => {
      const { radios, isLocked } = setup();
      expect(radios().map(isLocked)).toEqual([false, true, true, true, true]);
    });

    it('opens up to 4 with an account, and keeps 5 and 6 for Premium', () => {
      const { radios, isLocked } = setup({ account: true });
      expect(radios().map(isLocked)).toEqual([false, false, false, true, true]);
    });
  });

  describe('choosing', () => {
    it('tells the number that is chosen', () => {
      const { host, press, radios } = setup({ account: true });
      press(2);
      expect(host.chosen).toEqual([4]);
      expect(radios()[2].getAttribute('aria-checked')).toBe('true');
    });

    it('tells nothing when a locked number is touched', () => {
      const { host, press } = setup();
      press(1);
      press(4);
      expect(host.chosen).toEqual([]);
    });
  });

  describe('explaining the locks', () => {
    const T = DICTIONARIES.es;

    it('says nothing about locks until one is touched', () => {
      const { notice } = setup();
      expect(notice()).toBe('');
    });

    it('asks to sign in when the number is locked for lack of an account', () => {
      const { notice, press, el } = setup();
      press(1);
      expect(notice()).toBe(`${T.tool.preview.teamsSignIn} ${T.locks.signInLink}`);
      expect(el.querySelector('app-lock-notice a')?.getAttribute('href')).toBe('/es/account');
    });

    it('says it is for Premium when the number is locked for the plan, with no way to sign in', () => {
      const { notice, press, el } = setup({ account: true });
      press(3);
      expect(notice()).toBe(T.tool.preview.teamsPremium);
      expect(el.querySelector('app-lock-notice a')).toBeNull();
    });

    it('forgets the explanation when an open number is chosen afterwards', () => {
      const { notice, press } = setup({ account: true });
      press(4);
      expect(notice()).not.toBe('');
      press(1);
      expect(notice()).toBe('');
    });

    it('explains in the language of the person', () => {
      const { notice, press } = setup({ account: true, lang: 'en' });
      press(3);
      expect(notice()).toBe(DICTIONARIES.en.tool.preview.teamsPremium);
    });
  });
});
