import { describe, expect, it } from 'vitest';
import { DEFAULT_SCORING as R, isFinishedGame, validateCorrection } from './scoring';

const g = (...games: [number, number][]) => games.map(([a, b]) => ({ a, b }));

describe('isFinishedGame', () => {
  it.each([
    [21, 19, true],
    [21, 20, false],
    [22, 20, true],
    [23, 20, false],
    [30, 29, true],
    [30, 28, true],
    [30, 27, false],
    [25, 10, false],
  ])('%i–%i is finished: %s', (a, b, finished) => {
    expect(isFinishedGame(a, b, R)).toBe(finished);
  });
});

describe('validateCorrection', () => {
  it('finds the winner of a match played to the end', () => {
    expect(validateCorrection(g([21, 15], [21, 18]), 'NORMAL', null, R)).toEqual({ winner: 'A' });
    expect(validateCorrection(g([21, 15], [18, 21], [19, 21]), 'NORMAL', null, R)).toEqual({
      winner: 'B',
    });
  });

  it.each([
    [
      'a winner who lost the games',
      g([21, 15], [21, 18]),
      'NORMAL',
      'B',
      { code: 'winnerMismatch' },
    ],
    [
      'an unfinished game',
      g([21, 15], [11, 8]),
      'NORMAL',
      null,
      { code: 'gameIncomplete', game: 2 },
    ],
    [
      'a game after the win',
      g([21, 15], [21, 18], [21, 3]),
      'NORMAL',
      null,
      { code: 'afterWin', game: 3 },
    ],
    [
      'an impossible game',
      g([25, 10], [21, 18]),
      'NORMAL',
      null,
      { code: 'gameImpossible', game: 1 },
    ],
    ['no game', [], 'NORMAL', null, { code: 'notWon' }],
    [
      'a retirement without winner',
      g([21, 15], [5, 3]),
      'RETIRED',
      null,
      { code: 'winnerRequired' },
    ],
    ['a retirement already won', g([21, 15], [21, 3]), 'RETIRED', 'B', { code: 'wonOnPoints' }],
    [
      'an unfinished game before the last',
      g([5, 3], [21, 3]),
      'RETIRED',
      'B',
      { code: 'gameIncomplete', game: 1 },
    ],
  ] as const)('refuses %s', (_, games, outcome, winner, issue) => {
    expect(validateCorrection([...games], outcome, winner, R)).toEqual({ issue });
  });

  it('accepts a retirement during or before the first game', () => {
    expect(validateCorrection(g([21, 15], [5, 3]), 'RETIRED', 'B', R)).toEqual({ winner: 'B' });
    expect(validateCorrection([], 'RETIRED', 'A', R)).toEqual({ winner: 'A' });
  });
});
