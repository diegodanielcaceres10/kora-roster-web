import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiIconTile } from './icon-tile';

@Component({
  imports: [UiIconTile],
  template: `<ui-icon-tile name="shield" /><ui-icon-tile name="star" size="sm" />`,
})
class Host {}

describe('UiIconTile', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const tiles = Array.from(el.querySelectorAll('ui-icon-tile > span')) as HTMLElement[];
    return { el, tiles };
  }

  it('draws the icon it is given', () => {
    const { el } = setup();
    const names = Array.from(el.querySelectorAll('ui-icon-tile ui-icon')).map((i) =>
      i.getAttribute('data-icon'),
    );
    expect(names).toEqual(['shield', 'star']);
  });

  it('hides the icon from assistive technology, as it only decorates', () => {
    const { el } = setup();
    const svgs = Array.from(el.querySelectorAll('ui-icon-tile svg'));
    expect(svgs).toHaveLength(2);
    expect(svgs.every((svg) => svg.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  it('is a tinted rounded square', () => {
    const { tiles } = setup();
    for (const tile of tiles) {
      expect(tile.classList.contains('rounded-xl')).toBe(true);
      expect(tile.classList.contains('bg-primary/15')).toBe(true);
    }
  });

  it('is the medium size unless it is asked for the small one', () => {
    const { tiles } = setup();
    expect(['size-10', 'text-xl'].every((c) => tiles[0].classList.contains(c))).toBe(true);
    expect(['size-9', 'text-lg'].some((c) => tiles[0].classList.contains(c))).toBe(false);
  });

  it('is smaller with the small size, and has no trace of the medium one', () => {
    const { tiles } = setup();
    expect(['size-9', 'text-lg'].every((c) => tiles[1].classList.contains(c))).toBe(true);
    expect(['size-10', 'text-xl'].some((c) => tiles[1].classList.contains(c))).toBe(false);
  });
});
