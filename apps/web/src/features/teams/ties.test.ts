import { describe, expect, it } from 'vitest';
import type { Draw, DrawEntry, Event, Team, TieSlot } from '@/api/models';
import { createTies, teamDrawEntries } from './ties';

const team = (id: string, strength: number | null, override: number | null = null): Team => ({
  id,
  tournamentId: 't',
  eventId: 'e',
  name: `Team ${id}`,
  clubId: null,
  clubName: `Club ${id}`,
  managerAccountId: null,
  captain: null,
  playerCount: 6,
  strength,
  strengthOverride: override,
  issues: [],
  players: null,
  createdAt: '2027-01-01T00:00:00Z',
});

const event = {
  id: 'e',
  tournamentId: 't',
  name: 'Division 1',
  discipline: 'MS',
} as Event;

const slots: TieSlot[] = [
  { slot: 1, discipline: 'MS', label: 'MS' },
  { slot: 2, discipline: 'WS', label: 'WS' },
  { slot: 3, discipline: 'XD', label: 'XD' },
];

const entry = (id: string): DrawEntry => ({
  registrationId: id,
  seed: null,
  points: null,
  player: null,
  partner: null,
  team: { id, name: `Team ${id}` },
});

const draw = (pools: string[][], bracket: Draw['bracket'] = null): Draw => ({
  eventId: 'e',
  status: 'PUBLISHED',
  seedCount: 0,
  pools: pools.map((ids, i) => ({ name: 'AB'[i], qualifiers: 0, entries: ids.map(entry) })),
  bracket,
  excludedRegistrationIds: [],
  createdAt: '2027-01-01T00:00:00Z',
  publishedAt: '2027-01-01T00:00:00Z',
});

const ids = () => {
  let n = 0;
  return () => `id-${++n}`;
};

describe('team draw entries', () => {
  it('keeps the complete teams, by strength, with the override first', () => {
    const incomplete = {
      ...team('d', 2000),
      issues: [{ code: 'TEAM_SIZE', slot: null, playerId: null, message: '' }],
    };
    const entries = teamDrawEntries([
      team('a', 700),
      team('b', 900),
      team('c', 500, 950),
      incomplete,
    ]);
    expect(entries.map((e) => e.registrationId)).toEqual(['c', 'b', 'a']);
    expect(entries[0]).toMatchObject({ points: 950, player: null, team: { name: 'Team c' } });
  });
});

describe('createTies', () => {
  it('creates the ties of a pool, each with one match per slot', () => {
    const teams = new Map(['a', 'b', 'c', 'd'].map((id) => [id, { id, name: `Team ${id}` }]));
    const { ties, matches } = createTies({
      event,
      draw: draw([['a', 'b', 'c', 'd']]),
      slots,
      teams,
      firstTieNumber: 1,
      firstMatchNumber: 40,
      newId: ids(),
      now: '2027-01-01T00:00:00Z',
    });
    expect(ties.map((t) => t.number)).toEqual(ties.map((_, i) => i + 1));
    expect(ties.every((t) => t.phase === 'POOL' && t.pool === 'A')).toBe(true);
    const first = ties[0];
    expect(first).toMatchObject({ status: 'READY', matchCount: 3, order: [1, 2, 3] });
    expect(first.teamA?.id).not.toBe(first.teamB?.id);
    expect(matches).toHaveLength(ties.length * 3);
    const own = matches.filter((m) => m.tieId === first.id);
    expect(own.map((m) => m.tieSlot)).toEqual([1, 2, 3]);
    expect(own[0]).toMatchObject({
      number: 40,
      sideA: first.teamA?.id,
      sideB: first.teamB?.id,
      status: 'SCHEDULED',
      phase: null,
    });
  });

  it('gives both teams to every tie of a pool of 3 or 4', () => {
    const teams = new Map(['a', 'b', 'c', 'd'].map((id) => [id, { id, name: `Team ${id}` }]));
    for (const pool of [
      ['a', 'b', 'c'],
      ['a', 'b', 'c', 'd'],
    ]) {
      const { ties } = createTies({
        event,
        draw: draw([pool]),
        slots,
        teams,
        firstTieNumber: 1,
        firstMatchNumber: 1,
        newId: ids(),
        now: '2027-01-01T00:00:00Z',
      });
      expect(ties).toHaveLength((pool.length * (pool.length - 1)) / 2);
      expect(ties.every((t) => t.teamA && t.teamB && t.status === 'READY')).toBe(true);
      const pairs = new Set(ties.map((t) => [t.teamA?.id, t.teamB?.id].sort().join()));
      expect(pairs.size).toBe(ties.length);
    }
  });

  it('links later ties to the earlier ones and to the pool ranks', () => {
    const teams = new Map(['a', 'b', 'c', 'd'].map((id) => [id, { id, name: `Team ${id}` }]));
    const bracket: Draw['bracket'] = {
      size: 4,
      slots: [1, 2, 3, 4].map((position) => ({
        position,
        entry: null,
        qualifier: { pool: position % 2 ? 'A' : 'B', rank: position <= 2 ? 1 : 2 },
        bye: false,
      })),
    } as Draw['bracket'];
    const { ties } = createTies({
      event,
      draw: draw(
        [
          ['a', 'b', 'c'],
          ['d', 'e', 'f'],
        ],
        bracket,
      ),
      slots,
      teams,
      firstTieNumber: 1,
      firstMatchNumber: 1,
      newId: ids(),
      now: '2027-01-01T00:00:00Z',
    });
    const knockout = ties.filter((t) => t.phase === 'KNOCKOUT');
    expect(knockout.length).toBeGreaterThan(0);
    const semi = knockout.find((t) => t.round === 1);
    expect(semi?.sourceA?.kind).toBe('POOL_RANK');
    expect(semi?.teamA).toBeNull();
    expect(semi?.status).toBe('SCHEDULED');
    const final = knockout.find((t) => t.round === 2);
    expect(final?.sourceA).toEqual({ kind: 'WINNER', tieId: semi?.id });
  });
});
