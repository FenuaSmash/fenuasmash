import { describe, expect, it } from 'vitest';
import type { Gender, PlayerRankings, TieSlot } from '@/api/models';
import {
  captainLock,
  lineupIssues,
  lineupMissing,
  reopenDefault,
  type RosterEntry,
} from './lineup';

const ranked = (singles: number, doubles = singles, mixed = singles): PlayerRankings => ({
  singles: { points: singles, position: null },
  doubles: { points: doubles, position: null },
  mixed: { points: mixed, position: null },
});
const player = (id: string, gender: Gender, points: number): RosterEntry => ({
  id,
  gender,
  rankings: ranked(points),
});

const roster = [
  player('m1', 'MALE', 900),
  player('m2', 'MALE', 800),
  player('m3', 'MALE', 700),
  player('w1', 'FEMALE', 850),
  player('w2', 'FEMALE', 750),
  player('w3', 'FEMALE', 650),
];

const slots: TieSlot[] = [
  { slot: 1, discipline: 'MS', label: 'MS1' },
  { slot: 2, discipline: 'MS', label: 'MS2' },
  { slot: 3, discipline: 'WS', label: 'WS' },
  { slot: 4, discipline: 'MD', label: 'MD' },
  { slot: 5, discipline: 'XD', label: 'XD' },
];

const rules = {
  slots,
  maxMatchesPerPlayer: 2,
  disciplineGenders: true,
  forbiddenCombinations: [['MS', 'MS']] as ['MS', 'MS'][],
  strengthOrder: true,
};

const valid = [
  { slot: 1, playerIds: ['m1'] },
  { slot: 2, playerIds: ['m2'] },
  { slot: 3, playerIds: ['w1'] },
  { slot: 4, playerIds: ['m2', 'm3'] },
  { slot: 5, playerIds: ['m1', 'w2'] },
];

const codes = (choices: typeof valid, complete = true) =>
  lineupIssues(rules, roster, choices, { complete }).map((i) => [i.code, i.slot, i.playerId]);

describe('lineupIssues', () => {
  it('accepts a valid line-up', () => {
    expect(codes(valid)).toEqual([]);
  });

  it('only checks what is filled in a draft', () => {
    expect(codes([{ slot: 1, playerIds: ['m1'] }], false)).toEqual([]);
    expect(codes([{ slot: 1, playerIds: ['m1'] }])).toContainEqual(['MISSING_SLOT', 3, null]);
  });

  it('finds genders, counts and players out of the team', () => {
    const wrong = valid.map((c) =>
      c.slot === 3
        ? { slot: 3, playerIds: ['m3'] }
        : c.slot === 4
          ? { slot: 4, playerIds: ['m2'] }
          : c,
    );
    expect(codes(wrong)).toEqual(
      expect.arrayContaining([
        ['WRONG_GENDER', 3, 'm3'],
        ['WRONG_PLAYER_COUNT', 4, null],
      ]),
    );
    expect(codes([...valid.slice(0, 4), { slot: 5, playerIds: ['m1', 'x'] }])).toContainEqual([
      'PLAYER_NOT_IN_TEAM',
      5,
      'x',
    ]);
  });

  it('limits the matches per player and the forbidden combinations', () => {
    const tired = valid.map((c) =>
      c.slot === 2
        ? { slot: 2, playerIds: ['m1'] }
        : c.slot === 4
          ? { slot: 4, playerIds: ['m1', 'm3'] }
          : c,
    );
    expect(codes(tired)).toEqual(
      expect.arrayContaining([
        ['TOO_MANY_MATCHES', null, 'm1'],
        ['FORBIDDEN_COMBINATION', null, 'm1'],
      ]),
    );
  });

  it('wants the stronger player in the first singles', () => {
    const swapped = valid.map((c) =>
      c.slot === 1
        ? { slot: 1, playerIds: ['m2'] }
        : c.slot === 2
          ? { slot: 2, playerIds: ['m1'] }
          : c,
    );
    expect(codes(swapped)).toContainEqual(['STRENGTH_ORDER', 2, null]);
  });
});

describe('deadlines', () => {
  const now = Date.parse('2027-01-16T08:00:00Z');
  const tie = { lineupDeadline: '2027-01-16T07:30:00Z', lineupsPublishedAt: null };

  it('locks the captain after the deadline unless reopened', () => {
    expect(captainLock(tie, null, now)).toBe('DEADLINE_PASSED');
    expect(
      captainLock(tie, { status: 'DRAFT', reopenedUntil: '2027-01-16T08:15:00Z' }, now),
    ).toBeNull();
    expect(captainLock({ ...tie, lineupDeadline: '2027-01-16T09:00:00Z' }, null, now)).toBeNull();
    expect(captainLock(tie, { status: 'VALIDATED', reopenedUntil: null }, now)).toBe('VALIDATED');
  });

  it('flags the line-ups still missing at the deadline', () => {
    expect(lineupMissing(tie, null, now)).toBe(true);
    expect(lineupMissing(tie, 'SUBMITTED', now)).toBe(false);
    expect(lineupMissing({ lineupDeadline: null }, null, now)).toBe(false);
  });
});

describe('reopenDefault', () => {
  const now = Date.parse('2026-05-01T10:00:00Z');

  it('gives half an hour when the tie starts later', () => {
    expect(reopenDefault({ startsAt: '2026-05-01T12:00:00Z' }, now)).toBe(
      '2026-05-01T10:30:00.000Z',
    );
    expect(reopenDefault({ startsAt: null }, now)).toBe('2026-05-01T10:30:00.000Z');
  });

  it('never goes past the start of the tie', () => {
    expect(reopenDefault({ startsAt: '2026-05-01T10:20:00Z' }, now)).toBe(
      '2026-05-01T10:20:00.000Z',
    );
  });
});
