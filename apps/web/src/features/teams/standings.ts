import type { Draw, PoolStanding, PoolStandingRow, Tie, TieBreak, TiePoints } from '@/api/models';

type Row = Omit<PoolStandingRow, 'rank' | 'registrationId' | 'decidedByLot'> &
  Required<Pick<PoolStandingRow, 'drawn' | 'tiePoints' | 'matchesWon' | 'matchesLost'>>;

const emptyRow = (): Row => ({
  played: 0,
  won: 0,
  drawn: 0,
  lost: 0,
  tiePoints: 0,
  matchesWon: 0,
  matchesLost: 0,
  gamesWon: 0,
  gamesLost: 0,
  pointsWon: 0,
  pointsLost: 0,
});

export const tieOver = (tie: Pick<Tie, 'status'>) => tie.status === 'FINISHED';

function pointsOf(tie: Tie, teamId: string, points: TiePoints) {
  const side = tie.teamA?.id === teamId ? 'A' : 'B';
  if (tie.outcome === 'DRAW' || !tie.winner) return points.draw;
  if (tie.winner === side) return points.win;
  return tie.outcome === 'WALKOVER' ? points.forfeit : points.loss;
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

export function rankTeams(
  entries: string[],
  ties: Tie[],
  points: TiePoints,
  tieBreaks: TieBreak[],
): PoolStandingRow[] {
  const rows = new Map(entries.map((id) => [id, emptyRow()]));
  const over = ties.filter(tieOver);
  for (const tie of over) {
    for (const side of ['A', 'B'] as const) {
      const team = side === 'A' ? tie.teamA : tie.teamB;
      const row = team && rows.get(team.id);
      if (!team || !row) continue;
      const mine = side === 'A';
      row.played += 1;
      if (tie.outcome === 'DRAW' || !tie.winner) row.drawn += 1;
      else if (tie.winner === side) row.won += 1;
      else row.lost += 1;
      row.tiePoints += pointsOf(tie, team.id, points);
      row.matchesWon += mine ? tie.matchesWonA : tie.matchesWonB;
      row.matchesLost += mine ? tie.matchesWonB : tie.matchesWonA;
      row.gamesWon += mine ? tie.gamesWonA : tie.gamesWonB;
      row.gamesLost += mine ? tie.gamesWonB : tie.gamesWonA;
      row.pointsWon += mine ? tie.rallyPointsA : tie.rallyPointsB;
      row.pointsLost += mine ? tie.rallyPointsB : tie.rallyPointsA;
    }
  }
  const get = (id: string) => rows.get(id) as Row;
  const headToHead = (group: string[]) => {
    const inGroup = new Set(group);
    const scores = new Map(group.map((id) => [id, 0]));
    for (const tie of over) {
      if (!tie.teamA || !tie.teamB) continue;
      if (!inGroup.has(tie.teamA.id) || !inGroup.has(tie.teamB.id)) continue;
      for (const team of [tie.teamA, tie.teamB]) {
        scores.set(team.id, (scores.get(team.id) ?? 0) + pointsOf(tie, team.id, points));
      }
    }
    return (id: string) => scores.get(id) ?? 0;
  };
  const criterion = (rule: TieBreak, group: string[]) => {
    if (rule === 'HEAD_TO_HEAD') return headToHead(group);
    if (rule === 'MATCHES_DIFFERENCE')
      return (id: string) => get(id).matchesWon - get(id).matchesLost;
    if (rule === 'GAMES_DIFFERENCE') return (id: string) => get(id).gamesWon - get(id).gamesLost;
    return (id: string) => get(id).pointsWon - get(id).pointsLost;
  };

  const byLot = new Set<string>();
  const breakTie = (group: string[], step: number): string[] => {
    if (group.length === 1) return group;
    const rule = tieBreaks[step];
    if (!rule) {
      group.forEach((id) => byLot.add(id));
      return group;
    }
    const value = criterion(rule, group);
    const sorted = [...group].sort((a, b) => value(b) - value(a));
    return groups(sorted, value).flatMap((sub) =>
      breakTie(sub, sub.length < group.length ? 0 : step + 1),
    );
  };
  const tiePointsOf = (id: string) => get(id).tiePoints;
  const sorted = [...entries].sort((a, b) => tiePointsOf(b) - tiePointsOf(a));
  const order = groups(sorted, tiePointsOf).flatMap((group) => breakTie(group, 0));
  return order.map((id, index) => ({
    rank: index + 1,
    registrationId: id,
    ...get(id),
    decidedByLot: byLot.has(id),
  }));
}

export function teamStandings(
  draw: Draw,
  ties: Tie[],
  points: TiePoints,
  tieBreaks: TieBreak[],
): PoolStanding[] {
  return draw.pools.map((pool) => {
    const poolTies = ties.filter((t) => t.eventId === draw.eventId && t.pool === pool.name);
    return {
      pool: pool.name,
      qualifiers: pool.qualifiers,
      complete: poolTies.length > 0 && poolTies.every(tieOver),
      rows: rankTeams(
        pool.entries.map((e) => e.registrationId),
        poolTies,
        points,
        tieBreaks,
      ),
    };
  });
}
