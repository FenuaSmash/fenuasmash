import type { Draw, Match, PoolStanding, PoolStandingRow, ScoringRules } from '@/api/models';
import { DEFAULT_SCORING } from '@/features/matches/scoring';

const ENDED = ['FINISHED', 'WALKOVER', 'CANCELLED'];

type Result = {
  winner: string;
  loser: string;
  winnerGames: number;
  loserGames: number;
  winnerPoints: number;
  loserPoints: number;
};

type Totals = Omit<PoolStandingRow, 'rank' | 'registrationId' | 'decidedByLot'>;

function result(match: Match, scoring: ScoringRules): Result | null {
  if (!match.winner || !match.sideA || !match.sideB) return null;
  const [winner, loser] =
    match.winner === 'A' ? [match.sideA, match.sideB] : [match.sideB, match.sideA];
  if (match.status === 'WALKOVER') {
    const games = scoring.gamesToWin;
    return {
      winner,
      loser,
      winnerGames: games,
      loserGames: 0,
      winnerPoints: games * scoring.pointsToWin,
      loserPoints: 0,
    };
  }
  const games = match.score?.games ?? [];
  if (games.length === 0) {
    return {
      winner,
      loser,
      winnerGames: scoring.gamesToWin,
      loserGames: 0,
      winnerPoints: 0,
      loserPoints: 0,
    };
  }
  const won = { a: 0, b: 0 };
  const points = { a: 0, b: 0 };
  for (const game of games) {
    points.a += game.a;
    points.b += game.b;
    if (game.a !== game.b) won[game.a > game.b ? 'a' : 'b'] += 1;
  }
  const [w, l] = match.winner === 'A' ? (['a', 'b'] as const) : (['b', 'a'] as const);
  return {
    winner,
    loser,
    winnerGames: won[w],
    loserGames: won[l],
    winnerPoints: points[w],
    loserPoints: points[l],
  };
}

function groups(sorted: string[], value: (id: string) => number) {
  const out: string[][] = [];
  for (const id of sorted) {
    const last = out.at(-1);
    if (last && value(last[0]) === value(id)) last.push(id);
    else out.push([id]);
  }
  return out;
}

export function rankPool(entries: string[], results: Result[]) {
  const totals = new Map<string, Totals>(
    entries.map((id) => [
      id,
      { played: 0, won: 0, lost: 0, gamesWon: 0, gamesLost: 0, pointsWon: 0, pointsLost: 0 },
    ]),
  );
  const headToHead = new Map<string, string>();
  const pairKey = (a: string, b: string) => [a, b].sort().join('|');
  for (const r of results) {
    const w = totals.get(r.winner);
    const l = totals.get(r.loser);
    if (!w || !l) continue;
    w.played += 1;
    w.won += 1;
    w.gamesWon += r.winnerGames;
    w.gamesLost += r.loserGames;
    w.pointsWon += r.winnerPoints;
    w.pointsLost += r.loserPoints;
    l.played += 1;
    l.lost += 1;
    l.gamesWon += r.loserGames;
    l.gamesLost += r.winnerGames;
    l.pointsWon += r.loserPoints;
    l.pointsLost += r.winnerPoints;
    headToHead.set(pairKey(r.winner, r.loser), r.winner);
  }
  const get = (id: string) => totals.get(id)!;
  const byLot = new Set<string>();
  const differences = [
    (id: string) => get(id).gamesWon - get(id).gamesLost,
    (id: string) => get(id).pointsWon - get(id).pointsLost,
  ];

  const breakTie = (group: string[], step: number): string[] => {
    if (group.length === 1) return group;
    if (group.length === 2) {
      const winner = headToHead.get(pairKey(group[0], group[1]));
      if (winner) return winner === group[0] ? group : [group[1], group[0]];
    }
    const difference = differences[step];
    if (!difference) {
      group.forEach((id) => byLot.add(id));
      return group;
    }
    const sorted = [...group].sort((a, b) => difference(b) - difference(a));
    return groups(sorted, difference).flatMap((sub) => breakTie(sub, step + 1));
  };

  const wins = (id: string) => get(id).won;
  const byWins = [...entries].sort((a, b) => wins(b) - wins(a));
  const order = groups(byWins, wins).flatMap((group) => breakTie(group, 0));
  return order.map((id, index): PoolStandingRow => ({
    rank: index + 1,
    registrationId: id,
    ...get(id),
    decidedByLot: byLot.has(id),
  }));
}

export function poolStandings(
  draw: Draw,
  matches: Match[],
  scoring: ScoringRules = DEFAULT_SCORING,
): PoolStanding[] {
  return draw.pools.map((pool) => {
    const poolMatches = matches.filter((m) => m.eventId === draw.eventId && m.pool === pool.name);
    const results = poolMatches
      .map((m) => result(m, scoring))
      .filter((r): r is Result => r !== null);
    return {
      pool: pool.name,
      qualifiers: pool.qualifiers,
      complete: poolMatches.length > 0 && poolMatches.every((m) => ENDED.includes(m.status)),
      rows: rankPool(
        pool.entries.map((e) => e.registrationId),
        results,
      ),
    };
  });
}
