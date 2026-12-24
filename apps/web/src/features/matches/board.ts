import type { Court, Match, PlayerSummary, Registration } from '@/api/models';
import { ON_COURT } from './status';

const MINUTE = 60_000;
const PLAYED = ['AWAITING_SCORE', 'FINISHED'];

export type TileState =
  | { kind: 'disabled' }
  | { kind: 'free' }
  | { kind: 'warmup'; remainingMs: number }
  | { kind: 'playing' };

export function courtTileState(
  court: Court,
  match: Match | null,
  warmupMinutes: number,
  now: number,
): TileState {
  if (!match) return court.active ? { kind: 'free' } : { kind: 'disabled' };
  if (match.status === 'IN_PROGRESS') return { kind: 'playing' };
  const calledAt = Date.parse(match.calledAt ?? match.updatedAt);
  const warmup = warmupMinutes * MINUTE;
  return { kind: 'warmup', remainingMs: Math.min(warmup, calledAt + warmup - now) };
}

export const warmupMinutesLeft = (remainingMs: number) =>
  remainingMs >= 0 ? Math.ceil(remainingMs / MINUTE) : -Math.floor(-remainingMs / MINUTE);

export type PlayerState =
  { kind: 'ready' } | { kind: 'resting'; until: string } | { kind: 'busy'; matchId: string };

export type PlayerIndex = {
  playersOf: (registrationId: string | null) => PlayerSummary[];
  state: (playerId: string, matchId: string) => PlayerState;
};

export function buildPlayerIndex(
  registrations: Registration[],
  matches: Match[],
  minimumRestMinutes: number,
  now: number,
): PlayerIndex {
  const players = new Map(
    registrations.map((r) => [r.id, [r.player, ...(r.partner ? [r.partner] : [])]]),
  );
  const playersOf = (registrationId: string | null) =>
    registrationId === null ? [] : (players.get(registrationId) ?? []);
  const lastEnded = new Map<string, number>();
  const onCourt = new Map<string, string>();
  for (const match of matches) {
    const ids = [...playersOf(match.sideA), ...playersOf(match.sideB)].map((p) => p.id);
    if (ON_COURT.includes(match.status)) ids.forEach((id) => onCourt.set(id, match.id));
    if (PLAYED.includes(match.status) && match.endedAt) {
      const ended = Date.parse(match.endedAt);
      ids.forEach((id) => lastEnded.set(id, Math.max(lastEnded.get(id) ?? 0, ended)));
    }
  }
  return {
    playersOf,
    state: (playerId, matchId) => {
      const busy = onCourt.get(playerId);
      if (busy && busy !== matchId) return { kind: 'busy', matchId: busy };
      const ended = lastEnded.get(playerId);
      const until = ended === undefined ? 0 : ended + minimumRestMinutes * MINUTE;
      return until > now
        ? { kind: 'resting', until: new Date(until).toISOString() }
        : { kind: 'ready' };
    },
  };
}

export const playsElsewhere = (
  match: Match,
  courtId: string,
  players: PlayerIndex,
  matches: Match[],
) =>
  [...players.playersOf(match.sideA), ...players.playersOf(match.sideB)].some((player) => {
    const state = players.state(player.id, match.id);
    return (
      state.kind === 'busy' && matches.find((m) => m.id === state.matchId)?.courtId !== courtId
    );
  });

const TO_PLAY = ['SCHEDULED', 'READY'];

export const matchesToPlay = (matches: Match[]) =>
  matches
    .filter((m) => TO_PLAY.includes(m.status))
    .sort(
      (a, b) =>
        (a.plannedStartAt ?? '\uffff').localeCompare(b.plannedStartAt ?? '\uffff') ||
        (a.number ?? Number.MAX_SAFE_INTEGER) - (b.number ?? Number.MAX_SAFE_INTEGER),
    );

export const canCall = (match: Match) =>
  match.status === 'READY' && match.sideA !== null && match.sideB !== null;

export const awaitingScore = (matches: Match[]) =>
  matches
    .filter((m) => m.status === 'AWAITING_SCORE')
    .sort((a, b) => (a.endedAt ?? '').localeCompare(b.endedAt ?? ''));
