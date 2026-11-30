import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { UiIcon } from '../icon/icon';
import type { IconName } from '../icon/icons';

export type IconTileSize = 'md' | 'sm';

const BASE =
  'inline-flex shrink-0 items-center justify-center rounded-xl bg-primary/15 text-amber-700 dark:text-primary';

const SIZES: Record<IconTileSize, string> = {
  md: 'size-10 text-xl',
  sm: 'size-9 text-lg',
};

// An icon on a tinted rounded square, to open a section or a step.
@Component({
  selector: 'ui-icon-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiIcon],
  host: { class: 'inline-flex shrink-0' },
  templateUrl: './icon-tile.html',
})
export class UiIconTile {
  readonly name = input.required<IconName>();
  readonly size = input<IconTileSize>('md');

  protected readonly classes = computed(() => `${BASE} ${SIZES[this.size()]}`);
}
