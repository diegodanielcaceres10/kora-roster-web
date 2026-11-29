import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FriendlyStore } from '../../../state/friendly.store';
import { Toast, UiBadge, UiButton, UiCard, UiIcon, UiIconButton, UiKbd } from '../../../ui';
import { StoryImagePanel } from '../story-image-panel/story-image-panel';
import { DropTarget, ResultViewModel } from './result-view-model';

const PANEL = 'rounded-2xl border border-line bg-surface shadow-xs';
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
const TILE = 'flex min-h-14 items-center gap-1 rounded-xl border pr-2 transition-all duration-150';
const IDLE = 'border-line bg-surface-muted/60 hover:border-ink/20';
const SELECTED = 'border-primary bg-primary/15 ring-2 ring-primary';
const OVER = 'border-primary bg-primary/10 ring-2 ring-primary';
const DRAGGING = 'border-line bg-surface-muted/60 opacity-50';
const SLOT =
  'flex min-h-14 w-full select-none items-center gap-3 rounded-xl border border-dashed px-3 py-2 text-left text-sm transition-colors ' +
  FOCUS;
const ICON_TILE =
  'inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-xl text-amber-700 dark:text-primary';

const pad = (n: number): string => String(n).padStart(2, '0');

// The view of the teams: classes, the browser events of dragging and the clipboard. What the
// screen knows and does lives in `ResultViewModel`.
@Component({
  selector: 'app-result-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryImagePanel, UiBadge, UiButton, UiCard, UiIcon, UiIconButton, UiKbd],
  providers: [ResultViewModel],
  templateUrl: './result-step.html',
})
export class ResultStep {
  protected readonly vm = inject(ResultViewModel);
  protected readonly store = inject(FriendlyStore);
  private readonly toast = inject(Toast);

  protected readonly t = this.vm.t;
  protected readonly panel = PANEL;
  protected readonly iconTile = ICON_TILE;
  protected readonly selectClass = `flex min-w-0 flex-1 select-none items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${FOCUS}`;
  protected readonly pad = pad;
  // The confirmed teams side by side; the editor stacks them in its own column.
  protected readonly gridClass = computed(() => 'grid grid-cols-1 gap-4');
  protected readonly teamsClass = computed(() => {
    const base = 'grid grid-cols-1 gap-5 lg:col-span-8 lg:col-start-5 lg:row-span-2 lg:row-start-1';
    return base;
  });

  protected tileClass(id: string): string {
    const state =
      this.vm.selected() === id
        ? SELECTED
        : this.vm.over() === id
          ? OVER
          : this.vm.draggingId() === id
            ? DRAGGING
            : IDLE;
    return `${TILE} ${state}`;
  }

  protected slotClass(team: number): string {
    const state =
      this.vm.over() === `team-${team}`
        ? 'border-primary bg-primary/10 text-ink ring-2 ring-primary'
        : 'border-ink/25 text-ink-muted hover:bg-ink/5';
    return `${SLOT} ${state}`;
  }

  protected poolClass(): string {
    const state = this.vm.over() === 'pool' ? 'border-primary bg-primary/5' : 'border-line';
    return `${PANEL} space-y-4 border-2 border-dashed p-4 transition-colors sm:p-5 ${state}`;
  }

  protected poolTargetClass(): string {
    return `flex min-h-11 w-full select-none items-center justify-center rounded-xl border border-dashed border-ink/25 px-3 text-center text-sm text-ink-muted transition-colors enabled:hover:bg-ink/5 disabled:cursor-default ${FOCUS}`;
  }

  protected dragStart(event: DragEvent, id: string): void {
    this.vm.startDrag(id);
    event.dataTransfer?.setData('text/plain', id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  protected dragOver(event: DragEvent, target: DropTarget): void {
    // An element inside another one that also takes drops has already answered.
    if (event.defaultPrevented || !this.vm.canDropOn(target)) return;
    event.preventDefault();
    this.vm.enter(target);
  }

  protected dragLeave(event: DragEvent, target: DropTarget): void {
    const next = event.relatedTarget;
    const current = event.currentTarget;
    if (next instanceof Node && current instanceof Node && current.contains(next)) return;
    this.vm.leave(target);
  }

  protected drop(event: DragEvent, target: DropTarget): void {
    if (this.vm.drop(target)) event.preventDefault();
  }

  protected dragEnd(): void {
    this.vm.endDrag();
  }

  protected async copy(): Promise<void> {
    const { copied, copyFailed } = this.t().result;
    try {
      await navigator.clipboard.writeText(this.store.whatsappText());
      this.toast.show(copied);
    } catch {
      this.toast.show(copyFailed, 4000);
    }
  }
}
