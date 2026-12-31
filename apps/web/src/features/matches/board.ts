import type { Court, Match, MatchSide, PlayerSummary, Registration } from '@/api/models';
import { bySchedule } from './order';
import { ON_COURT } from './status';
import { playStartedAt } from './times';

const MINUTE = 60_000;
const PLAYED = ['AWAITING_SCORE', 'FINISHED'];

export type TileState =
  | { kind: 'disabled' }
  | { kind: 'free' }
  | { kind: 'warmup'; remainingMs: number }
  | { kind: 'playing'; playedMs: number };

export function courtTileState(
  court: Court,
  match: Match | null,
  warmupMinutes: number,
  now: number,
): TileState {
  if (!match) return court.active ? { kind: 'free' } : { kind: 'disabled' };
  const calledAt = Date.parse(match.calledAt ?? match.startedAt ?? match.updatedAt);
  const warmup = warmupMinutes * MINUTE;
  const onCourtMs = Math.max(0, now - calledAt);
  if (onCourtMs < warmup) return { kind: 'warmup', remainingMs: warmup - onCourtMs };
  const start = playStartedAt(match, warmupMinutes) ?? calledAt + warmup;
  return { kind: 'playing', playedMs: Math.max(0, now - start) };
}

export const warmupMinutesLeft = (remainingMs: number) =>
  Math.max(1, Math.ceil(remainingMs / MINUTE));
export const minutesPlayed = (playedMs: number) => Math.floor(playedMs / MINUTE);

export type PlayerState =
  { kind: 'ready' } | { kind: 'resting'; until: string } | { kind: 'busy'; matchId: string };

export type PlayerIndex = {
  playersOf: (registrationId: string | null) => PlayerSummary[];
  sidePlayers: (match: Match, side: MatchSide) => PlayerSummary[];
  state: (playerId: string, matchId: string) => PlayerState;
};

export function buildPlayerIndex(
  registrations: Registration[],
  matches: Match[],
  minimumRestMinutes: number,
  now: number,
  lineupPlayers: Map<string, PlayerSummary> = new Map(),
): PlayerIndex {
  const players = new Map(
    registrations.map((r) => [r.id, [r.player, ...(r.partner ? [r.partner] : [])]]),
  );
  const playersOf = (registrationId: string | null) =>
    registrationId === null ? [] : (players.get(registrationId) ?? []);
  const sidePlayers = (match: Match, side: MatchSide) => {
    if (match.tieId) {
      const ids = (side === 'A' ? match.playersA : match.playersB) ?? [];
      return ids.flatMap((id) => {
        const player = lineupPlayers.get(id);
        return player ? [player] : [];
      });
    }
    return playersOf(side === 'A' ? match.sideA : match.sideB);
  };
  const lastEnded = new Map<string, number>();
  const onCourt = new Map<string, string>();
  for (const match of matches) {
    const ids = [...sidePlayers(match, 'A'), ...sidePlayers(match, 'B')].map((p) => p.id);
    if (ON_COURT.includes(match.status)) ids.forEach((id) => onCourt.set(id, match.id));
    if (PLAYED.includes(match.status) && match.endedAt) {
      const ended = Date.parse(match.endedAt);
      ids.forEach((id) => lastEnded.set(id, Math.max(lastEnded.get(id) ?? 0, ended)));
    }
  }
  return {
    playersOf,
    sidePlayers,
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

export type PlayerAlert = { player: PlayerSummary; state: PlayerState };

export function playerAlerts(match: Match, players: PlayerIndex) {
  const all = [...players.sidePlayers(match, 'A'), ...players.sidePlayers(match, 'B')].map(
    (player) => ({ player, state: players.state(player.id, match.id) }),
  );
  return {
    busy: all.filter((p) => p.state.kind === 'busy'),
    resting: all.filter((p) => p.state.kind === 'resting'),
  };
}

const TO_PLAY = ['SCHEDULED', 'READY'];

export const matchesToPlay = (
  matches: Match[],
  courtNumber?: (courtId: string | null) => number | null,
) => matches.filter((m) => TO_PLAY.includes(m.status)).sort(bySchedule(courtNumber));

export const canCall = (match: Match, players?: PlayerIndex) =>
  match.status === 'READY' &&
  match.sideA !== null &&
  match.sideB !== null &&
  (!players || playerAlerts(match, players).busy.length === 0);

export const awaitingScore = (matches: Match[]) =>
  matches
    .filter((m) => m.status === 'AWAITING_SCORE')
    .sort((a, b) => (a.endedAt ?? '').localeCompare(b.endedAt ?? ''));

const unscoredFinish = (match: Match) =>
  match.status === 'FINISHED' && match.outcome !== 'WALKOVER' && !match.score?.games.length;

const latestEnded = (a: Match, b: Match) => (b.endedAt ?? '').localeCompare(a.endedAt ?? '');

export function lastUnscored(courtId: string, matches: Match[]): Match | null {
  const here = matches.filter((m) => m.courtId === courtId);
  return (
    here.filter((m) => m.status === 'AWAITING_SCORE').sort(latestEnded)[0] ??
    here.find((m) => ON_COURT.includes(m.status)) ??
    here.filter(unscoredFinish).sort(latestEnded)[0] ??
    null
  );
}

export const waitingForScore = (match: Match) =>
  match.status === 'AWAITING_SCORE' || unscoredFinish(match);
