import { TestBed } from '@angular/core/testing';
import { DICTIONARIES } from '../../../i18n/dictionaries';
import { I18n } from '../../../i18n/i18n';
import { saveSession } from '../../../preferences/testing';
import { FriendlyStore } from '../../../state/friendly.store';
import { ResultViewModel } from './result-view-model';

const T = DICTIONARIES.es.tool;
const list = (count: number) =>
  Array.from({ length: count }, (_, i) => `Player ${i + 1}`).join('\n');

// Twelve players, two of them goalkeepers, in two teams of six.
function setup({ account = true, start = 'manual' as 'manual' | 'draw' } = {}) {
  if (account) saveSession();
  TestBed.configureTestingModule({ providers: [ResultViewModel] });
  TestBed.inject(I18n).setLang('es');
  const store = TestBed.inject(FriendlyStore);
  store.setRawText('Jugador A 🧤\nJugador E 🧤\n' + list(10));
  store.continueToPreview();
  if (start === 'manual') store.startManual();
  else store.draw(() => 0.3);
  const vm = TestBed.inject(ResultViewModel);
  const team = (index: number) => store.teams()?.[index] ?? [];
  const has = (index: number, id: string) => team(index).some((p) => p.id === id);
  return { vm, store, team, has };
}

describe('ResultViewModel', () => {
  afterEach(() => localStorage.clear());

  describe('who builds the teams', () => {
    it('is manual for people with an account', () => {
      expect(setup().vm.manual()).toBe(true);
    });

    it('is not manual without an account', () => {
      expect(setup({ account: false, start: 'draw' }).vm.manual()).toBe(false);
    });
  });

  describe('selecting', () => {
    it('starts with nothing selected and nothing to announce', () => {
      const { vm } = setup();
      expect([vm.selected(), vm.announcement()]).toEqual([null, '']);
    });

    it('selects a player who is tapped, and announces it for building by hand', () => {
      const { vm, store } = setup();
      const [a] = store.pool();
      vm.tap(a.id);
      expect(vm.selected()).toBe(a.id);
      expect(vm.announcement()).toBe(T.result.selectedManual(a.name));
    });

    it('announces it in the plain way without an account', () => {
      const { vm, team } = setup({ account: false, start: 'draw' });
      const [a] = team(0);
      vm.tap(a.id);
      expect(vm.announcement()).toBe(T.result.selected(a.name));
    });

    it('clears the selection when the same player is tapped again', () => {
      const { vm, store } = setup();
      const [a] = store.pool();
      vm.tap(a.id);
      vm.tap(a.id);
      expect([vm.selected(), vm.announcement()]).toEqual([null, '']);
    });

    it('moves the selection to another player of the same place', () => {
      const { vm, store } = setup();
      const [a, b] = store.pool();
      vm.tap(a.id);
      vm.tap(b.id);
      expect(vm.selected()).toBe(b.id);
    });

    it('swaps the selected player with a player of another team, and announces it', () => {
      const { vm, team, has } = setup({ start: 'draw' });
      const a = team(0)[0];
      const b = team(1)[0];
      vm.tap(a.id);
      vm.tap(b.id);
      expect([has(0, b.id), has(0, a.id), has(1, a.id)]).toEqual([true, false, true]);
      expect(vm.selected()).toBeNull();
      expect(vm.announcement()).toBe(T.result.swapped(a.name, b.name));
    });

    it('forgets the selection and the announcement when the teams change otherwise', () => {
      const { vm, store, team } = setup({ start: 'draw' });
      vm.tap(team(0)[0].id);
      store.draw(() => 0.9);
      expect([vm.selected(), vm.announcement()]).toEqual([null, '']);
    });

    it('clears the selection and the announcement on demand', () => {
      const { vm, store } = setup();
      vm.tap(store.pool()[0].id);
      vm.clearSelection();
      expect([vm.selected(), vm.announcement()]).toEqual([null, '']);
    });
  });

  describe('placing players', () => {
    it('moves the selected player to a team, and announces it', () => {
      const { vm, store, has } = setup();
      const [a] = store.pool();
      vm.tap(a.id);
      vm.tapSlot(0);
      expect(has(0, a.id)).toBe(true);
      expect(vm.selected()).toBeNull();
      expect(vm.announcement()).toBe(T.result.moved(a.name, T.teamTitle(1)));
    });

    it('does nothing with a free place when nobody is selected', () => {
      const { vm, team } = setup();
      vm.tapSlot(0);
      expect(team(0)).toHaveLength(0);
      expect(vm.announcement()).toBe('');
    });

    it('does nothing with the team the selected player is already in', () => {
      const { vm, store } = setup();
      const [a] = store.pool();
      vm.placeInTeam(a.id);
      vm.tap(a.id);
      vm.tapSlot(0);
      expect(vm.selected()).toBe(a.id);
      expect(vm.announcement()).toBe(T.result.selectedManual(a.name));
    });

    it('keeps the selection and says nothing when the store refuses the move', () => {
      const { vm, store, team } = setup();
      store
        .pool()
        .slice(0, 6)
        .forEach((p) => vm.placeInTeam(p.id));
      expect(team(0)).toHaveLength(6);
      const [x] = store.pool();
      vm.tap(x.id);
      vm.tapSlot(0);
      expect(team(0)).toHaveLength(6);
      expect(vm.selected()).toBe(x.id);
      expect(vm.announcement()).toBe(T.result.selectedManual(x.name));
    });

    it('puts a player in the first team that still has room', () => {
      const { vm, store, team } = setup();
      store
        .pool()
        .slice(0, 7)
        .forEach((p) => vm.placeInTeam(p.id));
      expect([team(0).length, team(1).length]).toEqual([6, 1]);
    });

    it('takes the selected player out of their team, and announces it', () => {
      const { vm, store, has } = setup();
      const [a] = store.pool();
      vm.placeInTeam(a.id);
      vm.tap(a.id);
      expect(vm.canSendToPool()).toBe(true);
      vm.sendToPool();
      expect(has(0, a.id)).toBe(false);
      expect(store.pool().some((p) => p.id === a.id)).toBe(true);
      expect(vm.announcement()).toBe(T.result.leftTeam(a.name));
    });

    it('cannot take out a player who has no team', () => {
      const { vm, store } = setup();
      vm.tap(store.pool()[0].id);
      expect(vm.canSendToPool()).toBe(false);
      vm.sendToPool();
      expect(vm.selected()).not.toBeNull();
    });

    it('takes a player out of their team on demand', () => {
      const { vm, store, has } = setup();
      const [a] = store.pool();
      vm.placeInTeam(a.id);
      vm.removeFromTeam(a.id);
      expect(has(0, a.id)).toBe(false);
      expect(vm.announcement()).toBe(T.result.leftTeam(a.name));
    });
  });

  describe('what it says about the teams', () => {
    it('counts the places, the players and who is still waiting', () => {
      const { vm, store } = setup();
      expect([vm.teamSize(), vm.totalPlayers(), vm.placedCount(), vm.pool().length]).toEqual([
        6, 12, 0, 12,
      ]);
      expect([vm.allWaiting(), vm.hasRoom()]).toEqual([true, true]);
      store
        .pool()
        .slice(0, 3)
        .forEach((p) => vm.placeInTeam(p.id));
      expect([vm.placedCount(), vm.allWaiting()]).toEqual([3, false]);
    });

    it('says how many are missing until every player has a team', () => {
      const { vm, store } = setup();
      expect(vm.progress()).toBe(T.result.missing(12));
      store.pool().forEach((p) => vm.placeInTeam(p.id));
      expect(vm.progress()).toBe(T.result.complete);
      expect(vm.hasRoom()).toBe(false);
    });

    it('says what the pool button does, according to the selected player', () => {
      const { vm, store } = setup();
      const [a, b] = store.pool();
      expect(vm.poolTargetText()).toBe(T.result.poolHint);
      vm.placeInTeam(a.id);
      vm.tap(a.id);
      expect(vm.poolTargetText()).toBe(T.result.poolDrop(a.name));
      vm.tap(b.id);
      expect(vm.poolTargetText()).toBe(T.result.poolHint);
    });

    it('labels a free place for assistive technology', () => {
      const { vm, store } = setup();
      const [a] = store.pool();
      expect(vm.slotLabel(0)).toBe(`${T.result.freeSlot}, ${T.teamTitle(1)}`);
      vm.tap(a.id);
      expect(vm.slotLabel(1)).toBe(T.result.moveHere(a.name, T.teamTitle(2)));
    });

    it('works out the free places of a team', () => {
      const { vm, store } = setup();
      expect(vm.freeSlots(vm.teams()[0])).toEqual([0, 1, 2, 3, 4, 5]);
      store
        .pool()
        .slice(0, 2)
        .forEach((p) => vm.placeInTeam(p.id));
      expect(vm.freeSlots(vm.teams()[0])).toEqual([0, 1, 2, 3]);
    });

    it('counts the goalkeepers of a team', () => {
      const { vm } = setup({ start: 'draw' });
      const counts = vm.teams().map((t) => vm.goalkeepersIn(t));
      expect(counts.reduce((sum, n) => sum + n, 0)).toBe(2);
    });
  });

  describe('dragging', () => {
    it('knows who is being dragged until the drag ends', () => {
      const { vm, store } = setup();
      const [a] = store.pool();
      vm.startDrag(a.id);
      expect(vm.draggingId()).toBe(a.id);
      vm.endDrag();
      expect([vm.draggingId(), vm.over()]).toEqual([null, null]);
    });

    it('accepts nothing when nobody is being dragged', () => {
      const { vm } = setup();
      expect(vm.canDropOn(vm.teamTarget(0))).toBe(false);
    });

    it('accepts a drop anywhere but on the place the player already is', () => {
      const { vm, store } = setup();
      const [a, b] = store.pool();
      vm.startDrag(a.id);
      expect(vm.canDropOn(vm.teamTarget(0))).toBe(true);
      expect(vm.canDropOn(vm.poolTarget)).toBe(false);
      expect(vm.canDropOn(vm.playerTarget(b.id))).toBe(false);
      vm.placeInTeam(b.id);
      expect(vm.canDropOn(vm.playerTarget(b.id))).toBe(true);
    });

    it('tells where the drag is over, and forgets it only when it leaves that place', () => {
      const { vm, store } = setup();
      const [a] = store.pool();
      vm.enter(vm.teamTarget(1));
      expect(vm.over()).toBe('team-1');
      vm.leave(vm.teamTarget(0));
      expect(vm.over()).toBe('team-1');
      vm.leave(vm.teamTarget(1));
      expect(vm.over()).toBeNull();
      vm.enter(vm.poolTarget);
      expect(vm.over()).toBe('pool');
      vm.enter(vm.playerTarget(a.id));
      expect(vm.over()).toBe(a.id);
    });

    it('moves the dragged player to the team where it is dropped, and announces it', () => {
      const { vm, store, has } = setup();
      const [a] = store.pool();
      vm.startDrag(a.id);
      vm.enter(vm.teamTarget(0));
      expect(vm.drop(vm.teamTarget(0))).toBe(true);
      expect(has(0, a.id)).toBe(true);
      expect([vm.draggingId(), vm.over()]).toEqual([null, null]);
      expect(vm.announcement()).toBe(T.result.moved(a.name, T.teamTitle(1)));
    });

    it('sends the dragged player back to the pool when it is dropped there', () => {
      const { vm, store, has } = setup();
      const [a] = store.pool();
      vm.placeInTeam(a.id);
      vm.startDrag(a.id);
      expect(vm.drop(vm.poolTarget)).toBe(true);
      expect(has(0, a.id)).toBe(false);
      expect(vm.announcement()).toBe(T.result.leftTeam(a.name));
    });

    it('swaps the dragged player with the player where it is dropped', () => {
      const { vm, store, has } = setup();
      const [a, b] = store.pool();
      vm.placeInTeam(a.id);
      vm.tap(b.id);
      vm.tapSlot(1);
      vm.startDrag(a.id);
      expect(vm.drop(vm.playerTarget(b.id))).toBe(true);
      expect([has(0, b.id), has(1, a.id)]).toEqual([true, true]);
      expect(vm.announcement()).toBe(T.result.swapped(a.name, b.name));
    });

    it('does not accept a drop on the place of the player, but ends the drag', () => {
      const { vm, store } = setup();
      const [a] = store.pool();
      vm.startDrag(a.id);
      vm.enter(vm.poolTarget);
      expect(vm.drop(vm.poolTarget)).toBe(false);
      expect([vm.draggingId(), vm.over(), vm.announcement()]).toEqual([null, null, '']);
    });

    it('does not accept a drop when nobody is being dragged', () => {
      const { vm } = setup();
      expect(vm.drop(vm.teamTarget(0))).toBe(false);
    });
  });

  describe('the actions of the screen', () => {
    it('draws the players who have no team, and announces it', () => {
      const { vm, store } = setup();
      vm.placeInTeam(store.pool()[0].id);
      vm.drawRemaining();
      expect(store.pool()).toHaveLength(0);
      expect(vm.announcement()).toBe(T.result.remainingDrawn);
    });

    it('confirms the teams, and announces it', () => {
      const { vm, store } = setup({ start: 'draw' });
      vm.confirm();
      expect(store.confirmed()).toBe(true);
      expect(vm.announcement()).toBe(T.result.confirmed);
    });

    it('takes every player out of their team, and announces it', () => {
      const { vm, store } = setup({ start: 'draw' });
      vm.clearTeams();
      expect(store.pool()).toHaveLength(12);
      expect(vm.announcement()).toBe(T.result.teamsCleared);
    });
  });
});
