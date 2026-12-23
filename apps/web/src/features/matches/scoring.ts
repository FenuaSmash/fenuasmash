import type { MatchScore, MatchSide, ScoringRules } from '@/api/models';

export const DEFAULT_SCORING: ScoringRules = {
  gamesToWin: 2,
  pointsToWin: 21,
  twoPointLead: true,
  pointCap: 30,
};

export function gameWinner(a: number, b: number, rules: ScoringRules): MatchSide | null {
  const won = (x: number, y: number) =>
    (rules.pointCap !== null && x >= rules.pointCap) ||
    (x >= rules.pointsToWin && (!rules.twoPointLead || x - y >= 2));
  if (won(a, b)) return 'A';
  if (won(b, a)) return 'B';
  return null;
}

export function gamesWon(score: MatchScore, rules: ScoringRules) {
  let a = 0;
  let b = 0;
  for (const game of score.games) {
    const winner = gameWinner(game.a, game.b, rules);
    if (winner === 'A') a += 1;
    if (winner === 'B') b += 1;
  }
  return { a, b };
}

export function addPoint(score: MatchScore, side: MatchSide, rules: ScoringRules): MatchScore {
  if (score.winner) return score;
  const games = score.games.length ? score.games.map((g) => ({ ...g })) : [{ a: 0, b: 0 }];
  let current = games[games.length - 1];
  if (gameWinner(current.a, current.b, rules)) {
    current = { a: 0, b: 0 };
    games.push(current);
  }
  if (side === 'A') current.a += 1;
  else current.b += 1;
  const next = { games, winner: null as MatchSide | null };
  const won = gamesWon(next, rules);
  if (won.a >= rules.gamesToWin) next.winner = 'A';
  if (won.b >= rules.gamesToWin) next.winner = 'B';
  return next;
}
