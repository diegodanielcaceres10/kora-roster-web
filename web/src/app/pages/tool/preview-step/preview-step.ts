import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { teamSizesLabel } from '../../../core/draw-teams';
import { I18n } from '../../../i18n/i18n';
import { Entitlements, LockReason } from '../../../plans/entitlements';
import { LockNotice } from '../../../plans/lock-notice/lock-notice';
import { TeamCountPicker } from '../../../plans/team-count-picker/team-count-picker';
import { FriendlyStore, Player } from '../../../state/friendly.store';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiIcon,
  UiIconButton,
  UiInput,
  UiListRow,
  UiStat,
} from '../../../ui';
import { countStatus } from '../count-status';

@Component({
  selector: 'app-preview-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LockNotice,
    TeamCountPicker,
    UiBadge,
    UiButton,
    UiCard,
    UiIcon,
    UiIconButton,
    UiInput,
    UiListRow,
    UiStat,
  ],
  templateUrl: './preview-step.html',
})
export class PreviewStep {
  protected readonly store = inject(FriendlyStore);
  private readonly i18n = inject(I18n);
  private readonly injector = inject(Injector);
  private readonly entitlements = inject(Entitlements);

  protected readonly t = computed(() => this.i18n.t().tool);
  protected readonly editingId = signal<string | null>(null);
  protected readonly draftName = signal('');
  private readonly editor = viewChild(UiInput);

  protected readonly manualNotice = signal<{ reason: LockReason; message: string } | null>(null);
  protected readonly manualLocked = computed(() => this.entitlements.manualLock() !== null);

  protected readonly goalkeeperCount = computed(
    () => this.store.players().filter((p) => p.isGoalkeeper).length,
  );

  protected readonly playersPerTeam = computed(() =>
    teamSizesLabel(this.store.playerCount(), this.store.teamCount()),
  );

  protected readonly isEven = computed(() => {
    const teams = this.store.teamCount();
    return teams > 0 && this.store.playerCount() % teams === 0;
  });
  protected readonly evenNote = computed(() =>
    this.isEven() ? this.t().preview.evenTeams : this.t().preview.unevenTeams,
  );

  // "1 y 2", "1, 2 y 3": the numbers that name the teams, joined the way the language does.
  protected readonly teamNames = computed(() =>
    new Intl.ListFormat(this.i18n.lang(), { style: 'long', type: 'conjunction' }).format(
      Array.from({ length: this.store.teamCount() }, (_, i) => String(i + 1)),
    ),
  );

  // Only said when it is exactly one goalkeeper for each team; anything else is not a promise.
  protected readonly goalkeeperNote = computed(() =>
    this.goalkeeperCount() === this.store.teamCount() ? this.t().preview.onePerTeam : '',
  );

  protected readonly String = String;

  protected readonly status = computed(() =>
    countStatus(this.t().preview.status, this.store.playerCount(), this.store.teamCount()),
  );

  // Goes to the teams without drawing them, to build them by hand. Without an account it
  // explains why it does not.
  protected continueByHand(): void {
    const lock = this.entitlements.manualLock();
    if (lock) {
      this.manualNotice.set({ reason: lock, message: this.t().preview.manualSignIn });
      return;
    }
    this.manualNotice.set(null);
    this.store.startManual();
  }

  protected startEdit(player: Player): void {
    this.draftName.set(player.name);
    this.editingId.set(player.id);
    afterNextRender(
      () => {
        this.editor()?.focus();
        this.editor()?.select();
      },
      { injector: this.injector },
    );
  }

  protected save(id: string): void {
    if (this.editingId() !== id) return;
    this.store.renamePlayer(id, this.draftName());
    this.editingId.set(null);
  }

  protected cancel(): void {
    this.editingId.set(null);
  }
}
