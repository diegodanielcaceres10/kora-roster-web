import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { makeCredential, provideFakeGoogle, settled } from './auth/google/testing';
import { DICTIONARIES } from './i18n/dictionaries';
import { I18n } from './i18n/i18n';
import { saveSession, TEST_PREFERENCES } from './preferences/testing';
import { FriendlyStore } from './state/friendly.store';

async function open(url: string, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), ...providers] });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  const root = harness.fixture.nativeElement as HTMLElement;
  return { harness, root, router: TestBed.inject(Router), i18n: TestBed.inject(I18n) };
}

// The language menu is closed until its globe button is pressed.
function chooseLanguage(
  harness: { fixture: { detectChanges(): void } },
  root: HTMLElement,
  name: string,
) {
  (root.querySelector('header app-language-menu button') as HTMLButtonElement).click();
  harness.fixture.detectChanges();
  const option = Array.from(root.querySelectorAll('header app-language-menu ul button')).find(
    (button) => button.textContent?.trim() === name,
  ) as HTMLButtonElement;
  option.click();
}

const heading = (root: HTMLElement) => root.querySelector('h1')?.textContent;

// The text for WhatsApp, the copy button and the image come with the confirmed teams.
function confirmTeams(harness: { fixture: { detectChanges(): void } }, root: HTMLElement) {
  (
    Array.from(root.querySelectorAll('ui-button button')).find(
      (b) => b.textContent?.trim() === DICTIONARIES.es.tool.result.confirm,
    ) as HTMLButtonElement
  ).click();
  harness.fixture.detectChanges();
}

// The message for WhatsApp is not shown, so it is read from what the copy button puts in the
// clipboard, which is only there once the teams are confirmed.
async function copiedMessage(root: HTMLElement): Promise<string> {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  (
    Array.from(root.querySelectorAll('ui-button button')).find(
      (b) => b.textContent?.trim() === DICTIONARIES.es.tool.result.copy,
    ) as HTMLButtonElement
  ).click();
  await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
  Reflect.deleteProperty(navigator, 'clipboard');
  return writeText.mock.calls[0][0] as string;
}

describe('app routes', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'languages');
    document.documentElement.lang = 'en';
    document.title = '';
  });

  it.each(['en', 'es', 'pt'] as const)('shows the landing in its language at /%s', async (lang) => {
    const { root, i18n } = await open(`/${lang}`);
    expect(i18n.lang()).toBe(lang);
    expect(heading(root)).toContain(DICTIONARIES[lang].landing.hero.title);
    expect(document.documentElement.lang).toBe(lang);
  });

  it.each(['en', 'es', 'pt'] as const)(
    'shows the tool in its language at /%s/friendly',
    async (lang) => {
      const { root, i18n } = await open(`/${lang}/friendly`);
      expect(i18n.lang()).toBe(lang);
      expect(heading(root)).toContain(DICTIONARIES[lang].tool.stepHeader.paste.title);
    },
  );

  it('wraps both pages in the shared header with the language selector', async () => {
    const { root } = await open('/es/friendly');
    expect(root.querySelector('header app-language-menu')).not.toBeNull();
    expect(root.querySelector('footer')).not.toBeNull();
  });

  it('no longer has a /design-system page: it goes through the language choice', async () => {
    Object.defineProperty(navigator, 'languages', { value: ['es'], configurable: true });
    const { harness, router } = await open('/design-system');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/es');
  });

  it('sends "/" to the first supported browser language', async () => {
    Object.defineProperty(navigator, 'languages', { value: ['fr', 'es-AR'], configurable: true });
    const { harness, router } = await open('/');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/es');
  });

  it('sends "/" to English when the browser language is not supported', async () => {
    Object.defineProperty(navigator, 'languages', { value: ['fr'], configurable: true });
    const { harness, router } = await open('/');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/en');
  });

  it('sends an unknown address through the same language choice', async () => {
    Object.defineProperty(navigator, 'languages', { value: ['pt-BR'], configurable: true });
    const { harness, router } = await open('/no-such-page');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/pt');
  });

  it('changes language from the header and lands on the same page in the new language', async () => {
    const { harness, root, router } = await open('/es/friendly');
    chooseLanguage(harness, root, 'Português');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/pt/friendly');
    expect(heading(root)).toContain(DICTIONARIES.pt.tool.stepHeader.paste.title);
  });

  it('keeps the pasted list when the language changes', async () => {
    saveSession();
    const { harness, root, router } = await open('/es/friendly');
    const store = TestBed.inject(FriendlyStore);
    const field = root.querySelector('textarea') as HTMLTextAreaElement;
    field.value = Array.from({ length: 12 }, (_, i) => `Player ${i + 1}`).join('\n');
    field.dispatchEvent(new Event('input'));
    harness.fixture.detectChanges();
    (
      root.querySelector('app-paste-step footer ui-button button') as HTMLButtonElement
    ).click();
    harness.fixture.detectChanges();
    expect(root.textContent).toContain(DICTIONARIES.es.tool.preview.listSubtitle(12));

    chooseLanguage(harness, root, 'Português');
    await harness.fixture.whenStable();

    expect(router.url).toBe('/pt/friendly');
    expect(store.players()).toHaveLength(12);
    expect(root.textContent).toContain(DICTIONARIES.pt.tool.preview.listSubtitle(12));
  });

  it.each(['en', 'es', 'pt'] as const)(
    'leads from the landing to the tool in the same language: /%s',
    async (lang) => {
      const { harness, root, router } = await open(`/${lang}`);
      (root.querySelector(`main a[href="/${lang}/friendly"]`) as HTMLAnchorElement).click();
      await harness.fixture.whenStable();
      expect(router.url).toBe(`/${lang}/friendly`);
      expect(heading(root)).toContain(DICTIONARIES[lang].tool.stepHeader.paste.title);
    },
  );

  it('brings the person back to the list they left when they return from the landing', async () => {
    saveSession();
    const { harness, root, router } = await open('/es/friendly');
    const field = root.querySelector('textarea') as HTMLTextAreaElement;
    field.value = Array.from({ length: 12 }, (_, i) => `Player ${i + 1}`).join('\n');
    field.dispatchEvent(new Event('input'));
    harness.fixture.detectChanges();
    (
      root.querySelector('app-paste-step footer ui-button button') as HTMLButtonElement
    ).click();
    harness.fixture.detectChanges();
    expect(root.textContent).toContain(DICTIONARIES.es.tool.preview.listSubtitle(12));

    (root.querySelector('header a') as HTMLAnchorElement).click();
    await harness.fixture.whenStable();
    expect(router.url).toBe('/es');
    expect(heading(root)).toContain(DICTIONARIES.es.landing.hero.title);

    (root.querySelector('main a[href="/es/friendly"]') as HTMLAnchorElement).click();
    await harness.fixture.whenStable();
    expect(router.url).toBe('/es/friendly');
    expect(root.textContent).toContain(DICTIONARIES.es.tool.preview.listSubtitle(12));
  });

  describe('the account', () => {
    const pickAccount = async (
      fake: { pick(credential: string): Promise<void> },
      harness: { fixture: { whenStable(): Promise<unknown>; detectChanges(): void } },
    ) => {
      harness.fixture.detectChanges();
      await harness.fixture.whenStable();
      await fake.pick(makeCredential());
      harness.fixture.detectChanges();
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();
    };

    afterEach(() => localStorage.clear());

    it.each(['en', 'es', 'pt'] as const)(
      'shows the account page in its language at /%s/account',
      async (lang) => {
        const { root, i18n } = await open(`/${lang}/account`);
        expect(i18n.lang()).toBe(lang);
        expect(heading(root)).toContain(DICTIONARIES[lang].account.title);
      },
    );

    it('has no sign in link in the header while sign in is off', async () => {
      const { root } = await open('/es');
      expect(root.querySelector('header a[href$="/account"]')).toBeNull();
    });

    it('goes from the header link to the account page, signs in, and the header shows the photo', async () => {
      const google = provideFakeGoogle();
      const { harness, root, router } = await open('/es', google.providers);
      (root.querySelector('header a[href="/es/account"]') as HTMLAnchorElement).click();
      await harness.fixture.whenStable();
      expect(router.url).toBe('/es/account');

      await pickAccount(google.fake, harness);
      expect(root.querySelector('main')?.textContent).toContain('diego@example.com');
      expect(root.querySelector('header app-user-avatar img')).not.toBeNull();
    });

    it('is still signed in after the page is reloaded', async () => {
      const first = provideFakeGoogle();
      const opened = await open('/es/account', first.providers);
      await pickAccount(first.fake, opened.harness);

      TestBed.resetTestingModule();
      const second = provideFakeGoogle();
      second.backend.session = first.backend.session;
      const { harness, root } = await open('/es/account', second.providers);
      await settled();
      harness.fixture.detectChanges();
      expect(root.querySelector('main')?.textContent).toContain('diego@example.com');
      expect(second.fake.hosts).toHaveLength(0);
    });

    it('stays signed in when the language changes', async () => {
      const google = provideFakeGoogle();
      const { harness, root, router } = await open('/es/account', google.providers);
      await pickAccount(google.fake, harness);

      chooseLanguage(harness, root, 'Português');
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();

      expect(router.url).toBe('/pt/account');
      expect(heading(root)).toContain(DICTIONARIES.pt.account.title);
      expect(root.querySelector('main')?.textContent).toContain('diego@example.com');
    });

    it('signs out and the header offers to sign in again', async () => {
      const google = provideFakeGoogle();
      const { harness, root } = await open('/es/account', google.providers);
      await pickAccount(google.fake, harness);

      const signOut = Array.from(root.querySelectorAll('main ui-button button')).find(
        (b) => b.textContent?.trim() === DICTIONARIES.es.account.signOut,
      ) as HTMLButtonElement;
      signOut.click();
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();

      expect(root.querySelector('header app-user-avatar')).toBeNull();
      expect(root.querySelector('header a[href="/es/account"]')?.getAttribute('aria-label')).toBe(
        DICTIONARIES.es.account.signInLink,
      );
    });
  });

  describe('the preferences', () => {
    afterEach(() => localStorage.clear());

    it('are saved on the account page and are still there after a reload', async () => {
      const first = provideFakeGoogle();
      const opened = await open('/es/account', first.providers);
      opened.harness.fixture.detectChanges();
      await opened.harness.fixture.whenStable();
      await first.fake.pick(makeCredential());
      opened.harness.fixture.detectChanges();
      await opened.harness.fixture.whenStable();
      opened.harness.fixture.detectChanges();

      const header = Array.from(opened.root.querySelectorAll('label')).find(
        (l) => l.textContent?.trim() === DICTIONARIES.es.preferences.template.header,
      ) as HTMLLabelElement;
      const input = header.control as HTMLInputElement;
      input.value = 'Mi encabezado';
      input.dispatchEvent(new Event('input'));
      opened.harness.fixture.detectChanges();
      (
        Array.from(opened.root.querySelectorAll('ui-button button')).find(
          (b) => b.textContent?.trim() === DICTIONARIES.es.preferences.save,
        ) as HTMLButtonElement
      ).click();
      opened.harness.fixture.detectChanges();

      TestBed.resetTestingModule();
      const second = provideFakeGoogle();
      second.backend.session = first.backend.session;
      const { harness, root } = await open('/es/account', second.providers);
      await settled();
      harness.fixture.detectChanges();
      const again = Array.from(root.querySelectorAll('label')).find(
        (l) => l.textContent?.trim() === DICTIONARIES.es.preferences.template.header,
      ) as HTMLLabelElement;
      expect((again.control as HTMLInputElement).value).toBe('Mi encabezado');
    });
  });

  describe('the tool with the preferences of the person', () => {
    afterEach(() => localStorage.clear());

    it('has no warning about the team size, and draws with their icons and message', async () => {
      saveSession(TEST_PREFERENCES);
      const { harness, root } = await open('/es/friendly');
      const T = DICTIONARIES.es.tool;

      const field = root.querySelector('textarea') as HTMLTextAreaElement;
      field.value = Array.from({ length: 12 }, (_, i) => `Player ${i + 1}`).join('\n');
      field.dispatchEvent(new Event('input'));
      harness.fixture.detectChanges();
      (
      root.querySelector('app-paste-step footer ui-button button') as HTMLButtonElement
    ).click();
      harness.fixture.detectChanges();
      expect(root.textContent).not.toContain('Sueles jugar');

      const draw = Array.from(root.querySelectorAll('ui-button button')).find(
        (b) => b.textContent?.trim() === T.preview.drawTeams,
      ) as HTMLButtonElement;
      draw.click();
      harness.fixture.detectChanges();
      confirmTeams(harness, root);
      const message = await copiedMessage(root);
      expect(message.startsWith('⚽ Amistoso\n\n🟢 Equipo 1')).toBe(true);
      expect(message).toContain('🟡 Equipo 2');
    });

    it('is the plain tool for somebody who is not signed in: they can only draw straight away', async () => {
      const { harness, root } = await open('/es/friendly');
      const T = DICTIONARIES.es.tool;
      const field = root.querySelector('textarea') as HTMLTextAreaElement;
      field.value = Array.from({ length: 12 }, (_, i) => `Player ${i + 1}`).join('\n');
      field.dispatchEvent(new Event('input'));
      harness.fixture.detectChanges();
      const button = (text: string) =>
        Array.from(root.querySelectorAll('ui-button button')).find(
          (b) => b.textContent?.trim() === text,
        ) as HTMLButtonElement;

      button(T.paste.advanced).click();
      harness.fixture.detectChanges();
      expect(root.textContent).toContain(T.paste.reviewSignIn);
      expect(root.querySelector('app-lock-notice a[href="/es/account"]')).not.toBeNull();
      expect(root.textContent).not.toContain('Sueles jugar');

      button(T.preview.draw).click();
      harness.fixture.detectChanges();
      expect(await copiedMessage(root)).toContain('🔴 Equipo 1\n1. ');
    });
  });

  describe('the number of teams in the tool', () => {
    afterEach(() => localStorage.clear());

    const teamRadio = (root: HTMLElement, label: string) =>
      Array.from(
        root.querySelectorAll(
          `[role="radiogroup"][aria-label="${DICTIONARIES.es.tool.preview.teamsLabel}"] [role="radio"]`,
        ),
      ).find((r) => r.textContent?.trim().startsWith(label)) as HTMLButtonElement;

    async function pasted(count: number) {
      const opened = await open('/es/friendly');
      const field = opened.root.querySelector('textarea') as HTMLTextAreaElement;
      field.value = Array.from({ length: count }, (_, i) => `Player ${i + 1}`).join('\n');
      field.dispatchEvent(new Event('input'));
      opened.harness.fixture.detectChanges();
      (
        opened.root.querySelector('app-paste-step footer ui-button button') as HTMLButtonElement
      ).click();
      opened.harness.fixture.detectChanges();
      return opened;
    }

    it('starts at the number of teams the person prefers, and draws that many', async () => {
      saveSession({ ...TEST_PREFERENCES, teamCount: 4 });
      const { harness, root } = await pasted(20);
      expect(teamRadio(root, '4').getAttribute('aria-checked')).toBe('true');
      (
        Array.from(root.querySelectorAll('ui-button button')).find(
          (b) => b.textContent?.trim() === DICTIONARIES.es.tool.preview.drawTeams,
        ) as HTMLButtonElement
      ).click();
      harness.fixture.detectChanges();
      expect(root.querySelectorAll('ui-card')).toHaveLength(4);
    });

    it('lets somebody swap two players of different teams by tapping them', async () => {
      saveSession();
      const { harness, root } = await pasted(12);
      (
        Array.from(root.querySelectorAll('ui-button button')).find(
          (b) => b.textContent?.trim() === DICTIONARIES.es.tool.preview.drawTeams,
        ) as HTMLButtonElement
      ).click();
      harness.fixture.detectChanges();
      // The tile of a player has its number and role too, so the name is read from its own element.
      const nameOf = (button: Element | null) =>
        button?.querySelector('.font-display')?.textContent?.trim();
      const playerButton = (card: Element) =>
        card.querySelector('li button[data-player]') as HTMLButtonElement;
      const cards = Array.from(root.querySelectorAll('ui-card'));
      const first = playerButton(cards[0]);
      const second = playerButton(cards[1]);
      const [nameA, nameB] = [nameOf(first), nameOf(second)];
      first.click();
      harness.fixture.detectChanges();
      second.click();
      harness.fixture.detectChanges();
      const after = Array.from(root.querySelectorAll('ui-card'));
      expect(nameOf(playerButton(after[0]))).toBe(nameB);
      expect(nameOf(playerButton(after[1]))).toBe(nameA);
      confirmTeams(harness, root);
      expect(await copiedMessage(root)).toContain(nameB);
    });

    it('explains that the image needs an account, and offers to sign in', async () => {
      const { harness, root } = await open('/es/friendly');
      const field = root.querySelector('textarea') as HTMLTextAreaElement;
      field.value = Array.from({ length: 12 }, (_, i) => `Player ${i + 1}`).join('\n');
      field.dispatchEvent(new Event('input'));
      harness.fixture.detectChanges();
      const button = (text: string) =>
        Array.from(root.querySelectorAll('ui-button button')).find((b) =>
          b.textContent?.trim().startsWith(text),
        ) as HTMLButtonElement;
      button(DICTIONARIES.es.tool.preview.draw).click();
      harness.fixture.detectChanges();
      button(DICTIONARIES.es.tool.result.downloadImage).click();
      harness.fixture.detectChanges();
      expect(root.textContent).toContain(DICTIONARIES.es.tool.result.imageSignIn);
      expect(root.querySelector('app-lock-notice a[href="/es/account"]')).not.toBeNull();
      expect(root.querySelector('app-story-image-panel img')).toBeNull();
    });

    it('lets a signed in person draw 4 teams and shows them all', async () => {
      saveSession();
      const { harness, root } = await pasted(20);
      teamRadio(root, '4').click();
      harness.fixture.detectChanges();
      (
        Array.from(root.querySelectorAll('ui-button button')).find(
          (b) => b.textContent?.trim() === DICTIONARIES.es.tool.preview.drawTeams,
        ) as HTMLButtonElement
      ).click();
      harness.fixture.detectChanges();
      expect(root.querySelectorAll('ui-card')).toHaveLength(4);
      confirmTeams(harness, root);
      expect(await copiedMessage(root)).toContain('Equipo 4');
    });
  });
});
