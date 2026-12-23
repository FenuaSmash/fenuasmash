import type { GameScore, MatchScore, MatchSide, ScoringRules } from '@/api/models';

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

export const MAX_CORRECTION_GAMES = 9;

export function isFinishedGame(a: number, b: number, rules: ScoringRules) {
  const winner = gameWinner(a, b, rules);
  if (!winner) return false;
  const [w, l] = winner === 'A' ? [a, b] : [b, a];
  if (rules.pointCap !== null && w > rules.pointCap) return false;
  if (w === rules.pointsToWin) return l <= rules.pointsToWin - (rules.twoPointLead ? 2 : 1);
  if (!rules.twoPointLead) return false;
  if (rules.pointCap !== null && w === rules.pointCap) return l >= w - 2;
  return w - l === 2;
}

export type CorrectionIssue =
  | { code: 'gameIncomplete'; game: number }
  | { code: 'gameImpossible'; game: number }
  | { code: 'afterWin'; game: number }
  | { code: 'notWon' }
  | { code: 'wonOnPoints' }
  | { code: 'winnerRequired' }
  | { code: 'winnerMismatch' }
  | { code: 'tooManyGames' };

export function validateCorrection(
  games: GameScore[],
  outcome: 'NORMAL' | 'RETIRED',
  winner: MatchSide | null,
  rules: ScoringRules,
): { winner: MatchSide } | { issue: CorrectionIssue } {
  if (games.length > MAX_CORRECTION_GAMES) return { issue: { code: 'tooManyGames' } };
  const won = { A: 0, B: 0 };
  let matchWinner: MatchSide | null = null;
  for (const [index, game] of games.entries()) {
    const number = index + 1;
    if (matchWinner) return { issue: { code: 'afterWin', game: number } };
    if (game.a < 0 || game.b < 0 || !Number.isInteger(game.a) || !Number.isInteger(game.b)) {
      return { issue: { code: 'gameImpossible', game: number } };
    }
    const last = index === games.length - 1;
    const gameWon = gameWinner(game.a, game.b, rules);
    if (gameWon && !isFinishedGame(game.a, game.b, rules)) {
      return { issue: { code: 'gameImpossible', game: number } };
    }
    if (!gameWon) {
      if (outcome === 'RETIRED' && last) break;
      return { issue: { code: 'gameIncomplete', game: number } };
    }
    won[gameWon] += 1;
    if (won[gameWon] >= rules.gamesToWin) matchWinner = gameWon;
  }
  if (outcome === 'NORMAL') {
    if (!matchWinner) return { issue: { code: 'notWon' } };
    if (winner && winner !== matchWinner) return { issue: { code: 'winnerMismatch' } };
    return { winner: matchWinner };
  }
  if (matchWinner) return { issue: { code: 'wonOnPoints' } };
  if (!winner) return { issue: { code: 'winnerRequired' } };
  return { winner };
}

export const gamesText = (games: GameScore[]) => games.map((g) => `${g.a}–${g.b}`).join('  ');
