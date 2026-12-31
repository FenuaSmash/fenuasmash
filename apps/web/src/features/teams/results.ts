import type {
  GameScore,
  Match,
  MatchSide,
  ScoringRules,
  Tie,
  TieOutcome,
  TieStatus,
} from '@/api/models';
import { gameWinner } from '@/features/matches/scoring';

export const MATCH_DONE = ['FINISHED', 'WALKOVER', 'CANCELLED'];
const RESULT = ['FINISHED', 'WALKOVER'];
const WAITING = ['SCHEDULED', 'READY'];

export type TieMatchResult = Pick<
  Match,
  'status' | 'winner' | 'outcome' | 'score' | 'tieSlot' | 'relayStart' | 'relayTarget'
>;

export type TieScore = Pick<
  Tie,
  | 'status'
  | 'pointsA'
  | 'pointsB'
  | 'winner'
  | 'outcome'
  | 'matchesWonA'
  | 'matchesWonB'
  | 'gamesWonA'
  | 'gamesWonB'
  | 'rallyPointsA'
  | 'rallyPointsB'
>;

export const relayTarget = (index: number, count: number, step: number, pointsToWin: number) =>
  index >= count - 1 ? pointsToWin : (index + 1) * step;

export function relayRules(target: number, last: boolean, scoring: ScoringRules): ScoringRules {
  return {
    gamesToWin: 1,
    pointsToWin: target,
    twoPointLead: last ? scoring.twoPointLead : false,
    pointCap: last && scoring.twoPointLead ? scoring.pointCap : null,
  };
}

export function relayEnd(match: TieMatchResult): GameScore | null {
  if (!RESULT.includes(match.status) || !match.winner) return null;
  const start = match.relayStart ?? { a: 0, b: 0 };
  const target = match.relayTarget ?? 0;
  const game = match.score?.games.at(-1);
  if (match.status === 'FINISHED' && match.outcome === 'NORMAL' && game) return game;
  const loser = match.winner === 'A' ? 'b' : 'a';
  const kept = game ? game[loser] : start[loser];
  return match.winner === 'A' ? { a: target, b: kept } : { a: kept, b: target };
}

export function relayStartIssue(game: GameScore, start: GameScore) {
  return game.a < start.a || game.b < start.b;
}

function matchTotals(match: TieMatchResult, scoring: ScoringRules) {
  const totals = { gamesA: 0, gamesB: 0, pointsA: 0, pointsB: 0 };
  if (!RESULT.includes(match.status) || !match.winner) return totals;
  if (match.status === 'WALKOVER' || !match.score?.games.length) {
    const games = scoring.gamesToWin;
    const points = match.status === 'WALKOVER' ? games * scoring.pointsToWin : 0;
    if (match.winner === 'A') Object.assign(totals, { gamesA: games, pointsA: points });
    else Object.assign(totals, { gamesB: games, pointsB: points });
    return totals;
  }
  for (const game of match.score.games) {
    totals.pointsA += game.a;
    totals.pointsB += game.b;
    const won = gameWinner(game.a, game.b, scoring);
    if (won === 'A') totals.gamesA += 1;
    if (won === 'B') totals.gamesB += 1;
  }
  if (match.outcome === 'RETIRED') {
    const needed = scoring.gamesToWin;
    if (match.winner === 'A') totals.gamesA = Math.max(totals.gamesA, needed);
    else totals.gamesB = Math.max(totals.gamesB, needed);
  }
  return totals;
}

const sign = (value: number): MatchSide | null => (value > 0 ? 'A' : value < 0 ? 'B' : null);

export function tieResult({
  tie,
  matches,
  scoring,
  relay,
}: {
  tie: Pick<Tie, 'teamA' | 'teamB' | 'phase' | 'outcome' | 'winner' | 'order'>;
  matches: TieMatchResult[];
  scoring: ScoringRules;
  relay: boolean;
}): TieScore {
  const won = (side: MatchSide) =>
    matches.filter((m) => RESULT.includes(m.status) && m.winner === side).length;
  const score: TieScore = {
    status: tie.teamA && tie.teamB ? 'READY' : 'SCHEDULED',
    pointsA: 0,
    pointsB: 0,
    winner: null,
    outcome: null,
    matchesWonA: won('A'),
    matchesWonB: won('B'),
    gamesWonA: 0,
    gamesWonB: 0,
    rallyPointsA: 0,
    rallyPointsB: 0,
  };
  const ordered = [...matches].sort(
    (a, b) => tie.order.indexOf(a.tieSlot ?? 0) - tie.order.indexOf(b.tieSlot ?? 0),
  );
  if (relay) {
    let running: GameScore = { a: 0, b: 0 };
    for (const match of ordered) {
      const end = relayEnd(match);
      if (end) running = end;
      else if (!WAITING.includes(match.status) && match.score?.games.at(-1)) {
        running = match.score.games.at(-1) as GameScore;
      }
    }
    Object.assign(score, {
      pointsA: running.a,
      pointsB: running.b,
      gamesWonA: score.matchesWonA,
      gamesWonB: score.matchesWonB,
      rallyPointsA: running.a,
      rallyPointsB: running.b,
    });
  } else {
    for (const match of matches) {
      const totals = matchTotals(match, scoring);
      score.gamesWonA += totals.gamesA;
      score.gamesWonB += totals.gamesB;
      score.rallyPointsA += totals.pointsA;
      score.rallyPointsB += totals.pointsB;
    }
    score.pointsA = score.matchesWonA;
    score.pointsB = score.matchesWonB;
  }

  if (tie.outcome === 'WALKOVER') {
    return { ...score, status: 'FINISHED', winner: tie.winner, outcome: 'WALKOVER' };
  }
  if (score.status === 'SCHEDULED') return score;
  const started = matches.some((m) => !WAITING.includes(m.status));
  const last = ordered.at(-1);
  const done = relay
    ? Boolean(last && MATCH_DONE.includes(last.status))
    : matches.length > 0 && matches.every((m) => MATCH_DONE.includes(m.status));
  if (!done) return { ...score, status: started ? 'IN_PROGRESS' : 'READY' };

  const knockout = tie.phase === 'KNOCKOUT' || tie.phase === 'THIRD_PLACE';
  let winner = sign(score.pointsA - score.pointsB);
  let outcome: TieOutcome | null = winner ? 'WIN' : null;
  let status: TieStatus = 'FINISHED';
  if (!winner && knockout) {
    winner =
      sign(score.gamesWonA - score.gamesWonB) ?? sign(score.rallyPointsA - score.rallyPointsB);
    outcome = winner ? 'WIN' : null;
    if (!winner && tie.outcome === 'DECIDED' && tie.winner) {
      winner = tie.winner;
      outcome = 'DECIDED';
    }
    if (!winner) status = 'LEVEL';
  } else if (!winner) {
    outcome = 'DRAW';
  }
  return { ...score, status, winner, outcome };
}

export function matchScoring(
  match: Pick<Match, 'relayTarget'>,
  scoring: ScoringRules,
): ScoringRules {
  if (match.relayTarget == null) return scoring;
  return relayRules(match.relayTarget, match.relayTarget >= scoring.pointsToWin, scoring);
}

export const relayScoreIssue = (match: Pick<Match, 'relayStart'>, games: GameScore[]) =>
  Boolean(match.relayStart) &&
  (games.length !== 1 || relayStartIssue(games[0], match.relayStart as GameScore));

export function groupByTie<T extends Pick<Match, 'tieId'>>(matches: T[]) {
  const groups: { tieId: string | null; matches: T[] }[] = [];
  for (const match of matches) {
    const tieId = match.tieId ?? null;
    const group = tieId ? groups.find((g) => g.tieId === tieId) : undefined;
    if (group) group.matches.push(match);
    else groups.push({ tieId, matches: [match] });
  }
  return groups;
}
