import type { Match, MatchStatus } from '@/api/models';
import { canMove, NEEDS_BOTH_SIDES, ON_COURT } from './status';

export type MatchAction =
  | 'enterScore'
  | 'playedLater'
  | 'pick'
  | 'move'
  | 'backToQueue'
  | 'ready'
  | 'backToScheduled'
  | 'walkover'
  | 'cancel'
  | 'reopen'
  | 'correct'
  | 'officials';

export type MenuPlace = 'court' | 'toPlay' | 'list';

export const CONFIRMED_ACTIONS: MatchAction[] = [
  'playedLater',
  'backToQueue',
  'backToScheduled',
  'walkover',
  'cancel',
  'reopen',
];

export const DANGER_ACTIONS: MatchAction[] = ['walkover', 'cancel'];

export const ACTION_STATUS: Partial<Record<MatchAction, MatchStatus>> = {
  playedLater: 'AWAITING_SCORE',
  backToQueue: 'READY',
  ready: 'READY',
  backToScheduled: 'SCHEDULED',
  walkover: 'WALKOVER',
  cancel: 'CANCELLED',
  reopen: 'IN_PROGRESS',
};

const OVER: MatchStatus[] = ['FINISHED', 'WALKOVER', 'CANCELLED'];

export function menuActions(
  match: Match,
  place: MenuPlace,
  { callable = false }: { callable?: boolean } = {},
): MatchAction[] {
  const complete = match.sideA !== null && match.sideB !== null;
  const allowed = (status: MatchStatus) =>
    canMove(match.status, status) && (complete || !NEEDS_BOTH_SIDES(status));
  const actions: MatchAction[] = [];
  const add = (action: MatchAction, when: boolean) => when && actions.push(action);

  add('enterScore', allowed('FINISHED') && match.status !== 'FINISHED');
  add('playedLater', allowed('AWAITING_SCORE'));
  add('pick', place === 'toPlay' && callable);
  add('move', place === 'court' && ON_COURT.includes(match.status));
  add('backToQueue', match.status === 'CALLED' && allowed('READY'));
  add('ready', allowed('READY') && match.status === 'SCHEDULED');
  add('backToScheduled', match.status === 'READY' && allowed('SCHEDULED'));
  add('correct', place === 'list' && match.status === 'FINISHED');
  add('reopen', place === 'list' && match.status === 'FINISHED' && allowed('IN_PROGRESS'));
  add('officials', !OVER.includes(match.status));
  add('walkover', allowed('WALKOVER'));
  add('cancel', allowed('CANCELLED'));
  return actions;
}

export type MenuAnchor = { x: number; y: number };

export const anchorOf = (event: { clientX: number; clientY: number; currentTarget: Element }) => {
  if (event.clientX !== 0 || event.clientY !== 0) return { x: event.clientX, y: event.clientY };
  const rect = event.currentTarget.getBoundingClientRect();
  return { x: rect.left + 16, y: rect.top + 40 };
};
