import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FriendlyStore } from '../../../state/friendly.store';
import {
  Toast,
  UiBadge,
  UiButton,
  UiCard,
  UiIcon,
  UiIconButton,
  UiIconTile,
  UiKbd,
} from '../../../ui';
import { StoryImagePanel } from '../story-image-panel/story-image-panel';
import { DropTarget, ResultViewModel } from './result-view-model';

const IDLE = 'border-line bg-surface-muted/60 hover:border-ink/20';
const SELECTED = 'border-primary bg-primary/15 ring-2 ring-primary';
const OVER = 'border-primary bg-primary/10 ring-2 ring-primary';
const DRAGGING = 'border-line bg-surface-muted/60 opacity-50';

const pad = (n: number): string => String(n).padStart(2, '0');

// The view of the teams: classes, the browser events of dragging and the clipboard. What the
// screen knows and does lives in `ResultViewModel`.
@Component({
  selector: 'app-result-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryImagePanel, UiBadge, UiButton, UiCard, UiIcon, UiIconButton, UiIconTile, UiKbd],
  providers: [ResultViewModel],
  templateUrl: './result-step.html',
})
export class ResultStep {
  protected readonly vm = inject(ResultViewModel);
  protected readonly store = inject(FriendlyStore);
  private readonly toast = inject(Toast);

  protected readonly t = this.vm.t;
  protected readonly pad = pad;

  // The classes that change with what is happening; the rest are in the template.
  protected tileState(id: string): string {
    if (this.vm.selected() === id) return SELECTED;
    if (this.vm.over() === id) return OVER;
    return this.vm.draggingId() === id ? DRAGGING : IDLE;
  }

  protected slotState(team: number): string {
    return this.vm.over() === `team-${team}`
      ? 'border-primary bg-primary/10 text-ink ring-2 ring-primary'
      : 'border-ink/25 text-ink-muted hover:bg-ink/5';
  }

  protected poolState(): string {
    return this.vm.over() === 'pool' ? 'border-primary bg-primary/5' : 'border-line';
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
