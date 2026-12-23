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

const NOT_STARTED = ['SCHEDULED', 'READY'];
const RESULT = ['FINISHED', 'WALKOVER'];

type SideChange = { target: Match; side: MatchSide; value: string | null };

function expectedSide(
  source: MatchSource,
  matches: Match[],
  draw: Draw | undefined,
  scoring: ScoringRules,
): string | null {
  if (source.kind === 'POOL_RANK') {
    if (!draw) return null;
    const standing = poolStandings(draw, matches, scoring).find((p) => p.pool === source.pool);
    if (!standing?.complete) return null;
    return standing.rows.find((r) => r.rank === source.rank)?.registrationId ?? null;
  }
  const from = matches.find((m) => m.id === source.matchId);
  if (!from?.winner || !RESULT.includes(from.status)) return null;
  const side = source.kind === 'WINNER' ? from.winner : from.winner === 'A' ? 'B' : 'A';
  return sideOf(from, side);
}

export function sideChanges(
  match: Match,
  matches: Match[],
  draws: Draw[],
  scoring: ScoringRules = DEFAULT_SCORING,
): SideChange[] {
  const draw = draws.find((d) => d.eventId === match.eventId);
  const changes: SideChange[] = [];
  for (const target of matches) {
    if (target.eventId !== match.eventId || target.id === match.id) continue;
    for (const side of ['A', 'B'] as const) {
      const source = side === 'A' ? target.sourceA : target.sourceB;
      if (!source) continue;
      const related =
        source.kind === 'POOL_RANK' ? source.pool === match.pool : source.matchId === match.id;
      if (!related) continue;
      const value = expectedSide(source, matches, draw, scoring);
      if (value !== sideOf(target, side)) changes.push({ target, side, value });
    }
  }
  return changes;
}

export const blockedChange = (changes: SideChange[]) =>
  changes.some((c) => !NOT_STARTED.includes(c.target.status));

export function applySideChanges(changes: SideChange[]) {
  for (const { target, side, value } of changes) {
    if (side === 'A') target.sideA = value;
    else target.sideB = value;
    const complete = target.sideA !== null && target.sideB !== null;
    if (target.status === 'SCHEDULED' && complete) target.status = 'READY';
    if (target.status === 'READY' && !complete) target.status = 'SCHEDULED';
    target.stateVersion += 1;
    target.updatedAt = new Date().toISOString();
  }
}
