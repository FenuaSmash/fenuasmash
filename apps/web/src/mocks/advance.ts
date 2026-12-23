import type { Draw, Match, MatchSide, MatchSource, ScoringRules } from '@/api/models';
import { DEFAULT_SCORING } from '@/features/matches/scoring';
import { poolStandings } from './standings';

const DONE = ['FINISHED', 'WALKOVER', 'CANCELLED'];

const sideOf = (match: Match, side: MatchSide) => (side === 'A' ? match.sideA : match.sideB);

function fill(
  matches: Match[],
  eventId: string,
  isSource: (s: MatchSource) => boolean,
  id: string,
) {
  for (const match of matches) {
    if (match.eventId !== eventId) continue;
    if (match.sourceA && isSource(match.sourceA) && match.sideA === null) match.sideA = id;
    if (match.sourceB && isSource(match.sourceB) && match.sideB === null) match.sideB = id;
    if (match.status === 'SCHEDULED' && match.sideA && match.sideB) match.status = 'READY';
  }
}

export function advance(
  match: Match,
  matches: Match[],
  draws: Draw[],
  scoring: ScoringRules = DEFAULT_SCORING,
) {
  if (match.winner) {
    const winner = sideOf(match, match.winner);
    const loser = sideOf(match, match.winner === 'A' ? 'B' : 'A');
    if (winner) {
      fill(matches, match.eventId, (s) => s.kind === 'WINNER' && s.matchId === match.id, winner);
    }
    if (loser) {
      fill(matches, match.eventId, (s) => s.kind === 'LOSER' && s.matchId === match.id, loser);
    }
  }

  if (match.phase !== 'POOL' || !match.pool) return;
  const poolMatches = matches.filter((m) => m.eventId === match.eventId && m.pool === match.pool);
  if (!poolMatches.every((m) => DONE.includes(m.status))) return;
  const draw = draws.find((d) => d.eventId === match.eventId);
  if (!draw) return;
  const standing = poolStandings(draw, matches, scoring).find((p) => p.pool === match.pool);
  for (const row of standing?.rows ?? []) {
    fill(
      matches,
      match.eventId,
      (s) => s.kind === 'POOL_RANK' && s.pool === match.pool && s.rank === row.rank,
      row.registrationId,
    );
  }
}
