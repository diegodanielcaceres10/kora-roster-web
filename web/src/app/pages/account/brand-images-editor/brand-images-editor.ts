import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { BrandImages } from '../../../brand-images/brand-images';
import { BRAND_SLOTS, BrandSlot } from '../../../brand-images/slots';
import { I18n } from '../../../i18n/i18n';
import { LockNotice } from '../../../plans/lock-notice/lock-notice';
import { Entitlements } from '../../../plans/entitlements';
import { UiButton, UiCard, UiIcon, UiIconTile } from '../../../ui';

// The size, in pixels, the preview of an image is asked for: twice the box it is shown in.
const PREVIEW_SIZE = 192;

// Where a Pro account puts the logo of its organization and the image of each team. An account
// that is not Pro sees only a notice: the images are part of the plan.
@Component({
  selector: 'app-brand-images-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LockNotice, UiButton, UiCard, UiIcon, UiIconTile],
  host: { class: 'block' },
  templateUrl: './brand-images-editor.html',
})
export class BrandImagesEditor {
  private readonly i18n = inject(I18n);
  private readonly entitlements = inject(Entitlements);
  protected readonly images = inject(BrandImages);

  protected readonly t = computed(() => this.i18n.t().brandImages);
  protected readonly isPro = computed(() => this.entitlements.plan() === 'pro');
  protected readonly slots = BRAND_SLOTS;

  protected label(slot: BrandSlot): string {
    const t = this.t();
    return slot === 'logo' ? t.logo : t.team(Number(slot.slice('team-'.length)));
  }

  protected previewUrl(slot: BrandSlot): string | null {
    return this.images.urlFor(slot, PREVIEW_SIZE);
  }

  protected choose(slot: BrandSlot, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // So that the same file can be chosen again, for instance after a failure.
    input.value = '';
    if (file) void this.images.set(slot, file);
  }

  protected remove(slot: BrandSlot): void {
    void this.images.clear(slot);
  }
}
