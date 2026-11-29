import { computed, inject, Injectable, signal } from '@angular/core';
import { I18n } from '../../../i18n/i18n';
import { Entitlements } from '../../../plans/entitlements';
import { FriendlyStore, Player } from '../../../state/friendly.store';

// Where a player can be dropped: on another player, on a free place of a team, or on the
// players who have no team.
export type DropTarget =
  { kind: 'player'; id: string } | { kind: 'team'; index: number } | { kind: 'pool' };

const keyOf = (target: DropTarget): string =>
  target.kind === 'player' ? target.id : target.kind === 'team' ? `team-${target.index}` : 'pool';

// What the screen of the teams knows and does: who is selected or being dragged, what it says
// to assistive technology, and every move of a player. The screen only draws it.
@Injectable()
export class ResultViewModel {
  private readonly store = inject(FriendlyStore);
  private readonly i18n = inject(I18n);
  private readonly entitlements = inject(Entitlements);

  readonly t = computed(() => this.i18n.t().tool);
  readonly teams = computed(() => this.store.teams() ?? []);
  readonly pool = computed(() => this.store.pool());
  // Building the teams by hand is for people with an account. Without one the screen only
  // swaps players, as it always did.
  readonly manual = computed(() => this.entitlements.manualLock() === null);
  // Places in each team, which is the same for all of them.
  readonly teamSize = computed(() => this.store.teamSize() ?? 0);
  readonly totalPlayers = computed(() => this.store.players().length);
  readonly placedCount = computed(() => this.totalPlayers() - this.pool().length);
  readonly hasRoom = computed(() => this.teams().some((team) => team.length < this.teamSize()));
  readonly allWaiting = computed(() => this.teams().every((team) => team.length === 0));
  readonly progress = computed(() =>
    this.store.isComplete()
      ? this.t().result.complete
      : this.t().result.missing(this.pool().length),
  );

  readonly poolTarget: DropTarget = { kind: 'pool' };

  // A move or a swap always makes a new list of teams, so what depends on the teams as they
  // were is dropped by comparing against the current one.
  private readonly selection = signal<{ id: string; teams: unknown } | null>(null);
  private readonly dragging = signal<string | null>(null);
  private readonly hovered = signal<string | null>(null);
  private readonly note = signal<{ text: string; teams: unknown } | null>(null);

  readonly draggingId = this.dragging.asReadonly();
  readonly over = this.hovered.asReadonly();

  readonly selected = computed(() => {
    const selection = this.selection();
    return selection && selection.teams === this.store.teams() ? selection.id : null;
  });
  readonly announcement = computed(() => {
    const note = this.note();
    return note && note.teams === this.store.teams() ? note.text : '';
  });
  // The selected player can be taken out of their team unless they have none already.
  readonly canSendToPool = computed(() => {
    const id = this.selected();
    return id !== null && this.placeOf(id) !== this.teams().length;
  });
  readonly poolTargetText = computed(() => {
    const id = this.selected();
    const { poolDrop, poolHint } = this.t().result;
    return this.canSendToPool() && id !== null ? poolDrop(this.nameOf(id)) : poolHint;
  });

  playerTarget(id: string): DropTarget {
    return { kind: 'player', id };
  }

  teamTarget(index: number): DropTarget {
    return { kind: 'team', index };
  }

  freeSlots(team: Player[]): number[] {
    const missing = Math.max(0, (this.store.teamSize() ?? team.length) - team.length);
    return Array.from({ length: missing }, (_, i) => i);
  }

  goalkeepersIn(team: Player[]): number {
    return team.filter((p) => p.isGoalkeeper).length;
  }

  slotLabel(team: number): string {
    const { freeSlot, moveHere } = this.t().result;
    const title = this.t().teamTitle(team + 1);
    const id = this.selected();
    return id === null ? `${freeSlot}, ${title}` : moveHere(this.nameOf(id), title);
  }

  tap(id: string): void {
    const current = this.selected();
    if (current === null) return this.select(id);
    if (current === id) return this.clearSelection();
    if (this.placeOf(current) === this.placeOf(id)) return this.select(id);
    this.swap(current, id);
  }

  tapSlot(team: number): void {
    const current = this.selected();
    if (current === null || this.placeOf(current) === team) return;
    this.move(current, team);
  }

  // Puts a player who has no team in the first team that still has room.
  placeInTeam(id: string): void {
    const index = this.teams().findIndex((team) => team.length < this.teamSize());
    if (index >= 0) this.move(id, index);
  }

  removeFromTeam(id: string): void {
    this.move(id, 'pool');
  }

  sendToPool(): void {
    const current = this.selected();
    if (current !== null && this.canSendToPool()) this.move(current, 'pool');
  }

  clearSelection(): void {
    this.selection.set(null);
    this.note.set(null);
  }

  drawRemaining(): void {
    this.store.drawRemaining();
    this.say(this.t().result.remainingDrawn);
  }

  confirm(): void {
    this.store.confirm();
    this.say(this.t().result.confirmed);
  }

  clearTeams(): void {
    this.store.clearTeams();
    this.say(this.t().result.teamsCleared);
  }

  startDrag(id: string): void {
    this.dragging.set(id);
  }

  canDropOn(target: DropTarget): boolean {
    const from = this.dragging();
    if (from === null) return false;
    const place = this.placeOf(from);
    if (target.kind === 'player') return place !== this.placeOf(target.id);
    if (target.kind === 'team') return place !== target.index;
    return place !== this.teams().length;
  }

  enter(target: DropTarget): void {
    this.hovered.set(keyOf(target));
  }

  leave(target: DropTarget): void {
    if (this.hovered() === keyOf(target)) this.hovered.set(null);
  }

  // Ends the drag. Tells whether the drop was accepted, and then the player has been moved.
  drop(target: DropTarget): boolean {
    const from = this.dragging();
    const accepted = this.canDropOn(target);
    this.endDrag();
    if (!accepted || from === null) return false;
    if (target.kind === 'player') this.swap(from, target.id);
    else this.move(from, target.kind === 'team' ? target.index : 'pool');
    return true;
  }

  endDrag(): void {
    this.dragging.set(null);
    this.hovered.set(null);
  }

  private select(id: string): void {
    const { selected, selectedManual } = this.t().result;
    this.selection.set({ id, teams: this.store.teams() });
    this.say((this.manual() ? selectedManual : selected)(this.nameOf(id)));
  }

  private swap(a: string, b: string): void {
    const names = [this.nameOf(a), this.nameOf(b)];
    this.store.swapPlayers(a, b);
    this.selection.set(null);
    this.say(this.t().result.swapped(names[0], names[1]));
  }

  // The store ignores a move it does not accept, and then nothing is announced.
  private move(id: string, to: number | 'pool'): void {
    const name = this.nameOf(id);
    const before = this.placeOf(id);
    this.store.movePlayer(id, to);
    if (this.placeOf(id) === before) return;
    this.selection.set(null);
    const { moved, leftTeam } = this.t().result;
    this.say(to === 'pool' ? leftTeam(name) : moved(name, this.t().teamTitle(to + 1)));
  }

  private say(text: string): void {
    this.note.set({ text, teams: this.store.teams() });
  }

  // The number of the team the player is in, or the number after the last team for those
  // who have none.
  private placeOf(id: string): number {
    const team = this.teams().findIndex((members) => members.some((p) => p.id === id));
    if (team >= 0) return team;
    return this.pool().some((p) => p.id === id) ? this.teams().length : -1;
  }

  private nameOf(id: string): string {
    return [...this.teams().flat(), ...this.pool()].find((p) => p.id === id)?.name ?? '';
  }
}
