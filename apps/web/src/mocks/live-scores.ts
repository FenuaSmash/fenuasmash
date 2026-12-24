import type { Draw, Match, Tournament } from '@/api/models';
import { addPoint, DEFAULT_SCORING } from '@/features/matches/scoring';
import { advance } from './advance';

const TICK_MS = 6000;
const lastTick = new Map<string, number>();

export function tickLiveScores(
  tournament: Tournament,
  matches: Match[],
  draws: Draw[],
  random = Math.random,
) {
  const rules = tournament.scoring ?? DEFAULT_SCORING;
  const now = Date.now();
  for (const match of matches) {
    if (match.tournamentId !== tournament.id || match.status !== 'IN_PROGRESS') continue;
    const last = lastTick.get(match.id) ?? 0;
    if (now - last < TICK_MS) continue;
    lastTick.set(match.id, now);
    const score = addPoint(
      match.score ?? { games: [], winner: null },
      random() < 0.52 ? 'A' : 'B',
      rules,
    );
    match.score = score;
    match.updatedAt = new Date(now).toISOString();
    if (score.winner) {
      match.status = 'FINISHED';
      match.winner = score.winner;
      match.outcome = 'NORMAL';
      match.endedAt = match.updatedAt;
      match.stateVersion += 1;
      advance(match, matches, draws, rules);
    }
  }
}
