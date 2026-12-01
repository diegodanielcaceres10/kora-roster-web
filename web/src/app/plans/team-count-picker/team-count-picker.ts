import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { I18n } from '../../i18n/i18n';
import { SegmentedOption, UiSegmented } from '../../ui';
import { Entitlements, LockReason } from '../entitlements';
import { LockNotice } from '../lock-notice/lock-notice';

// How many teams to make. The numbers the plan keeps closed are shown with a lock, and touching
// one explains why under the choice. The screen only says which number is chosen.
@Component({
  selector: 'app-team-count-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LockNotice, UiSegmented],
  host: { class: 'block space-y-2' },
  templateUrl: './team-count-picker.html',
})
export class TeamCountPicker {
  private readonly entitlements = inject(Entitlements);
  private readonly i18n = inject(I18n);

  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly valueChange = output<number>();

  protected readonly options = computed<SegmentedOption[]>(() =>
    this.entitlements.teamCountChoices().map(({ count, lock }) => ({
      value: String(count),
      label: String(count),
      ...(lock && { locked: lock }),
    })),
  );
  protected readonly selected = computed(() => String(this.value()));
  protected readonly lock = signal<{ reason: LockReason; message: string } | null>(null);

  protected choose(value: string): void {
    this.lock.set(null);
    this.valueChange.emit(Number(value));
  }

  protected touchLocked(option: SegmentedOption): void {
    if (!option.locked) return;
    const { teamsSignIn, teamsPremium } = this.i18n.t().tool.preview;
    this.lock.set({
      reason: option.locked,
      message: option.locked === 'sign-in' ? teamsSignIn : teamsPremium,
    });
  }
}
