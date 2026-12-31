import { describe, expect, it } from 'vitest';
import type { GameScore, MatchSide, ScoringRules, Tie } from '@/api/models';
import { validateCorrection } from '@/features/matches/scoring';
import { relayEnd, relayRules, relayTarget, tieResult, type TieMatchResult } from './results';
import { rankTeams } from './standings';

const scoring: ScoringRules = { gamesToWin: 2, pointsToWin: 21, twoPointLead: true, pointCap: 30 };
const relayScoring: ScoringRules = {
  gamesToWin: 1,
  pointsToWin: 35,
  twoPointLead: true,
  pointCap: 40,
};
const team = (id: string) => ({ id, name: id, clubName: null });
const baseTie = {
  teamA: team('a'),
  teamB: team('b'),
  phase: 'POOL' as const,
  outcome: null,
  winner: null,
  order: [1, 2, 3, 4, 5],
};

const won = (slot: number, winner: MatchSide, games: GameScore[]): TieMatchResult => ({
  status: 'FINISHED',
  winner,
  outcome: 'NORMAL',
  score: { games, winner },
  tieSlot: slot,
});
const waiting = (slot: number): TieMatchResult => ({
  status: 'READY',
  winner: null,
  outcome: null,
  score: null,
  tieSlot: slot,
});

describe('tie result', () => {
  it('counts one point per match won, a walkover too', () => {
    const result = tieResult({
      tie: baseTie,
      scoring,
      relay: false,
      matches: [
        won(1, 'A', [
          { a: 21, b: 10 },
          { a: 21, b: 12 },
        ]),
        won(2, 'B', [
          { a: 15, b: 21 },
          { a: 18, b: 21 },
        ]),
        { ...waiting(3), status: 'WALKOVER', winner: 'A', outcome: 'WALKOVER' },
        waiting(4),
        waiting(5),
      ],
    });
    expect(result).toMatchObject({
      status: 'IN_PROGRESS',
      pointsA: 2,
      pointsB: 1,
      gamesWonA: 4,
      gamesWonB: 2,
      winner: null,
    });
  });

  it('ends with a winner, or a draw in a pool', () => {
    const four = [
      won(1, 'A', [
        { a: 21, b: 10 },
        { a: 21, b: 12 },
      ]),
      won(2, 'B', [
        { a: 15, b: 21 },
        { a: 18, b: 21 },
      ]),
      won(3, 'A', [
        { a: 21, b: 19 },
        { a: 21, b: 19 },
      ]),
      won(4, 'B', [
        { a: 10, b: 21 },
        { a: 10, b: 21 },
      ]),
    ];
    const tie = { ...baseTie, order: [1, 2, 3, 4] };
    expect(tieResult({ tie, scoring, relay: false, matches: four })).toMatchObject({
      status: 'FINISHED',
      outcome: 'DRAW',
      winner: null,
    });
    expect(
      tieResult({ tie: { ...tie, phase: 'KNOCKOUT' }, scoring, relay: false, matches: four }),
    ).toMatchObject({ status: 'FINISHED', outcome: 'WIN', winner: 'B' });
  });

  it('waits for the organizer when a knockout tie is level on everything', () => {
    const level = [
      won(1, 'A', [
        { a: 21, b: 10 },
        { a: 21, b: 10 },
      ]),
      won(2, 'B', [
        { a: 10, b: 21 },
        { a: 10, b: 21 },
      ]),
    ];
    const tie = { ...baseTie, phase: 'KNOCKOUT' as const, order: [1, 2] };
    expect(tieResult({ tie, scoring, relay: false, matches: level })).toMatchObject({
      status: 'LEVEL',
      winner: null,
    });
    expect(
      tieResult({
        tie: { ...tie, outcome: 'DECIDED', winner: 'A' },
        scoring,
        relay: false,
        matches: level,
      }),
    ).toMatchObject({ status: 'FINISHED', outcome: 'DECIDED', winner: 'A' });
  });

  it('keeps a forfeit', () => {
    const result = tieResult({
      tie: { ...baseTie, outcome: 'WALKOVER', winner: 'B' },
      scoring,
      relay: false,
      matches: [1, 2, 3, 4, 5].map((slot) => ({
        ...waiting(slot),
        status: 'WALKOVER' as const,
        winner: 'B' as const,
        outcome: 'WALKOVER' as const,
      })),
    });
    expect(result).toMatchObject({ status: 'FINISHED', outcome: 'WALKOVER', pointsB: 5 });
  });
});

describe('relay', () => {
  it('sets the target of each match from the step, the last one at the final target', () => {
    expect([0, 1, 2, 3, 4].map((i) => relayTarget(i, 5, 7, 35))).toEqual([7, 14, 21, 28, 35]);
    expect([0, 1, 2].map((i) => relayTarget(i, 3, 7, 30))).toEqual([7, 14, 30]);
  });

  it('ends a step at the target, first to it; the last match with the tournament end rule', () => {
    const step = relayRules(14, false, relayScoring);
    expect(validateCorrection([{ a: 14, b: 13 }], 'NORMAL', null, step)).toEqual({ winner: 'A' });
    expect('issue' in validateCorrection([{ a: 15, b: 13 }], 'NORMAL', null, step)).toBe(true);
    const last = relayRules(35, true, relayScoring);
    expect('issue' in validateCorrection([{ a: 35, b: 34 }], 'NORMAL', null, last)).toBe(true);
    expect(validateCorrection([{ a: 36, b: 34 }], 'NORMAL', null, last)).toEqual({ winner: 'A' });
    expect(validateCorrection([{ a: 40, b: 39 }], 'NORMAL', null, last)).toEqual({ winner: 'A' });
  });

  it('gives the other team the points of the step on a walkover', () => {
    expect(
      relayEnd({
        status: 'WALKOVER',
        winner: 'B',
        outcome: 'WALKOVER',
        score: null,
        tieSlot: 2,
        relayStart: { a: 7, b: 6 },
        relayTarget: 14,
      }),
    ).toEqual({ a: 7, b: 14 });
  });

  it('carries the running score and ends with the last match', () => {
    const match = (
      slot: number,
      winner: MatchSide,
      start: GameScore,
      end: GameScore,
      target: number,
    ): TieMatchResult => ({
      ...won(slot, winner, [end]),
      relayStart: start,
      relayTarget: target,
    });
    const tie = { ...baseTie, order: [1, 2, 3] };
    const two = [
      match(1, 'A', { a: 0, b: 0 }, { a: 7, b: 6 }, 7),
      match(2, 'B', { a: 7, b: 6 }, { a: 12, b: 14 }, 14),
      { ...waiting(3), relayStart: { a: 12, b: 14 }, relayTarget: 35 },
    ];
    expect(tieResult({ tie, scoring: relayScoring, relay: true, matches: two })).toMatchObject({
      status: 'IN_PROGRESS',
      pointsA: 12,
      pointsB: 14,
    });
    const three = [...two.slice(0, 2), match(3, 'A', { a: 12, b: 14 }, { a: 35, b: 30 }, 35)];
    expect(tieResult({ tie, scoring: relayScoring, relay: true, matches: three })).toMatchObject({
      status: 'FINISHED',
      winner: 'A',
      pointsA: 35,
      pointsB: 30,
      matchesWonA: 2,
    });
  });
});

describe('team standings', () => {
  const points = { win: 3, draw: 2, loss: 1, forfeit: 0 };
  const result = (a: string, b: string, winner: MatchSide | null, ma: number, mb: number) =>
    ({
      teamA: team(a),
      teamB: team(b),
      status: 'FINISHED',
      winner,
      outcome: winner ? 'WIN' : 'DRAW',
      matchesWonA: ma,
      matchesWonB: mb,
      gamesWonA: ma * 2,
      gamesWonB: mb * 2,
      rallyPointsA: ma * 42,
      rallyPointsB: mb * 42,
    }) as Tie;

  it('ranks by tie points, then head-to-head, then the matches difference', () => {
    const rows = rankTeams(
      ['a', 'b', 'c'],
      [result('a', 'b', 'B', 2, 3), result('b', 'c', 'B', 1, 4), result('a', 'c', 'A', 5, 0)],
      points,
      ['HEAD_TO_HEAD', 'MATCHES_DIFFERENCE', 'GAMES_DIFFERENCE', 'POINTS_DIFFERENCE'],
    );
    expect(rows.map((r) => [r.registrationId, r.tiePoints, r.matchesWon, r.matchesLost])).toEqual([
      ['a', 4, 7, 3],
      ['c', 4, 4, 6],
      ['b', 4, 4, 6],
    ]);
    expect(rows.map((r) => r.decidedByLot)).toEqual([false, false, false]);
  });

  it('gives a forfeit its points and counts draws', () => {
    const forfeit = { ...result('a', 'b', 'A', 5, 0), outcome: 'WALKOVER' } as Tie;
    const rows = rankTeams(['a', 'b'], [forfeit], points, []);
    expect(rows.map((r) => [r.registrationId, r.tiePoints])).toEqual([
      ['a', 3],
      ['b', 0],
    ]);
    const draw = rankTeams(['a', 'b'], [result('a', 'b', null, 2, 2)], points, []);
    expect(draw.map((r) => [r.drawn, r.tiePoints])).toEqual([
      [1, 2],
      [1, 2],
    ]);
  });
});
