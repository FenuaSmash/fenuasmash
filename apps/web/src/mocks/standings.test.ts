import { describe, expect, it } from 'vitest';
import { rankPool } from './standings';

const r = (winner: string, loser: string, wg: number, lg: number, wp: number, lp: number) => ({
  winner,
  loser,
  winnerGames: wg,
  loserGames: lg,
  winnerPoints: wp,
  loserPoints: lp,
});
const order = (rows: ReturnType<typeof rankPool>) =>
  rows.map((row) => row.registrationId + (row.decidedByLot ? '*' : '')).join(' ');

describe('rankPool', () => {
  it('ranks by matches won', () => {
    const results = [
      r('c', 'a', 2, 0, 42, 20),
      r('c', 'b', 2, 0, 42, 20),
      r('b', 'a', 2, 0, 42, 20),
    ];
    expect(order(rankPool(['a', 'b', 'c'], results))).toBe('c b a');
  });

  it('breaks a tie of two by their match, before any difference', () => {
    const results = [
      r('a', 'c', 2, 0, 42, 10),
      r('a', 'd', 2, 0, 42, 10),
      r('b', 'a', 2, 1, 55, 54),
      r('b', 'd', 2, 1, 50, 49),
      r('c', 'b', 2, 0, 42, 30),
      r('d', 'c', 2, 0, 42, 30),
    ];
    expect(order(rankPool(['a', 'b', 'c', 'd'], results))).toBe('b a d c');
  });

  it('breaks a tie of three by games, then points', () => {
    const byGames = [
      r('a', 'b', 2, 0, 42, 30),
      r('b', 'c', 2, 1, 55, 50),
      r('c', 'a', 2, 1, 55, 50),
    ];
    expect(order(rankPool(['a', 'b', 'c'], byGames))).toBe('a c b');
    const byPoints = [
      r('a', 'b', 2, 0, 42, 20),
      r('b', 'c', 2, 0, 42, 38),
      r('c', 'a', 2, 0, 42, 38),
    ];
    expect(order(rankPool(['a', 'b', 'c'], byPoints))).toBe('a c b');
  });

  it('goes back to their match when two of three remain tied', () => {
    const results = [
      r('a', 'c', 2, 1, 54, 57),
      r('b', 'd', 2, 0, 42, 28),
      r('c', 'd', 2, 1, 61, 50),
      r('a', 'b', 2, 0, 42, 29),
      r('b', 'c', 2, 1, 54, 57),
      r('a', 'd', 2, 0, 42, 20),
    ];
    expect(order(rankPool(['a', 'b', 'c', 'd'], results))).toBe('a b c d');
  });

  it('keeps the draw order, by lot, when everything is equal', () => {
    const results = [
      r('b', 'c', 2, 0, 42, 34),
      r('c', 'a', 2, 0, 42, 34),
      r('a', 'b', 2, 0, 42, 34),
    ];
    expect(order(rankPool(['a', 'b', 'c'], results))).toBe('a* b* c*');
  });

  it('uses the differences when two tied have not played each other yet', () => {
    const results = [r('a', 'c', 2, 0, 42, 10), r('b', 'c', 2, 1, 50, 45)];
    expect(order(rankPool(['a', 'b', 'c'], results))).toBe('a b c');
  });
});
