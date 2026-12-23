import type { Court, Draw, Match, Tournament } from '@/api/models';
import { ON_COURT } from '@/features/matches/status';
import { addPoint, DEFAULT_SCORING } from '@/features/matches/scoring';
import { advance } from './advance';

const TICK_MS = 2500;
const lastTick = new Map<string, number>();

const sides = (match: Match) => [match.sideA, match.sideB].filter((s) => s !== null);

function keepFirstCourtBusy(tournament: Tournament, matches: Match[], courts: Court[]) {
  const first = courts
    .filter((c) => c.tournamentId === tournament.id && c.active)
    .sort((a, b) => a.number - b.number)[0];
  if (!first) return;
  const playing = matches.filter(
    (m) => m.tournamentId === tournament.id && ON_COURT.includes(m.status),
  );
  if (playing.some((m) => m.courtId === first.id)) return;
  const busy = new Set(playing.flatMap(sides));
  const next = matches
    .filter((m) => m.tournamentId === tournament.id && m.status === 'READY')
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
    .find((m) => !sides(m).some((side) => busy.has(side)));
  if (!next) return;
  const now = new Date().toISOString();
  Object.assign(next, {
    status: 'IN_PROGRESS',
    courtId: first.id,
    score: { games: [], winner: null },
    startedAt: now,
    updatedAt: now,
    stateVersion: next.stateVersion + 1,
  } satisfies Partial<Match>);
}

export function tickLiveScores(
  tournament: Tournament,
  matches: Match[],
  draws: Draw[],
  courts: Court[] = [],
  random = Math.random,
) {
  keepFirstCourtBusy(tournament, matches, courts);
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
