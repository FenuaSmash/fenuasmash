import { describe, expect, it } from 'vitest';
import type { Court, Draw, DrawEntry, Event, Match, TieSlot } from '@/api/models';
import { createTies } from '@/features/teams/ties';
import {
  keptSlots,
  planTies,
  proposeOrder,
  restWarnings,
  tieCourtCount,
  tieTimeline,
  validOrder,
  type SlotPlayers,
} from './tie-planner';

const MIN = 60_000;
const D = 25 * MIN;

const slots: TieSlot[] = [
  { slot: 1, discipline: 'MS', label: 'MS' },
  { slot: 2, discipline: 'WS', label: 'WS' },
  { slot: 3, discipline: 'MD', label: 'MD' },
  { slot: 4, discipline: 'WD', label: 'WD' },
  { slot: 5, discipline: 'XD', label: 'XD' },
];

const players: SlotPlayers = new Map([
  [1, ['m1', 'x1']],
  [2, ['w1', 'y1']],
  [3, ['m2', 'm3', 'x2', 'x3']],
  [4, ['w2', 'w3', 'y2', 'y3']],
  [5, ['m1', 'w1', 'x1', 'y1']],
]);

describe('tie timeline', () => {
  it('plays the matches in order on the courts of the tie', () => {
    const timeline = tieTimeline([1, 2, 3, 4, 5], new Map(), 2, D);
    expect(timeline.map((e) => [e.slot, e.start / MIN, e.court])).toEqual([
      [1, 0, 0],
      [2, 0, 1],
      [3, 25, 0],
      [4, 25, 1],
      [5, 50, 0],
    ]);
  });

  it('plays one match at a time on one court', () => {
    const timeline = tieTimeline([1, 2, 3], new Map(), 1, D);
    expect(timeline.map((e) => e.start / MIN)).toEqual([0, 25, 50]);
  });

  it('never puts a player on two courts at once and never starts before the previous match', () => {
    const timeline = tieTimeline([1, 5, 2], players, 2, D);
    expect(timeline.map((e) => [e.slot, e.start / MIN])).toEqual([
      [1, 0],
      [5, 25],
      [2, 50],
    ]);
  });

  it('warns for each player below the minimum rest', () => {
    const timeline = tieTimeline([1, 5, 2, 3, 4], players, 2, D);
    const warnings = restWarnings(timeline, players, D, 20 * MIN);
    expect(warnings.map((w) => [w.slot, w.playerId, w.restMinutes])).toEqual([
      [2, 'w1', 0],
      [2, 'y1', 0],
      [5, 'm1', 0],
      [5, 'x1', 0],
    ]);
  });
});

describe('courts of a tie', () => {
  const tie = { maxCourts: null, matchCount: 5 };
  it('uses every free court by default, at most one per match', () => {
    expect(tieCourtCount(tie, { simultaneousMatches: true, maxCourtsPerTie: null }, false, 8)).toBe(
      5,
    );
    expect(tieCourtCount(tie, { simultaneousMatches: true, maxCourtsPerTie: 2 }, false, 8)).toBe(2);
    expect(
      tieCourtCount(
        { ...tie, maxCourts: 3 },
        { simultaneousMatches: true, maxCourtsPerTie: 2 },
        false,
        8,
      ),
    ).toBe(3);
  });

  it('uses one court in relay or without simultaneous matches', () => {
    expect(tieCourtCount(tie, { simultaneousMatches: true, maxCourtsPerTie: null }, true, 8)).toBe(
      1,
    );
    expect(
      tieCourtCount(tie, { simultaneousMatches: false, maxCourtsPerTie: null }, false, 8),
    ).toBe(1);
  });
});

describe('order proposal', () => {
  it('gives the most rest to the player with the least', () => {
    const order = proposeOrder({
      order: [1, 2, 3, 4, 5],
      players,
      courts: 1,
      duration: D,
      rest: 20 * MIN,
    });
    const timeline = tieTimeline(order, players, 1, D);
    const at = new Map(timeline.map((e) => [e.slot, e.start]));
    expect(Math.abs((at.get(5) ?? 0) - (at.get(1) ?? 0))).toBeGreaterThanOrEqual(2 * D);
    expect(Math.abs((at.get(5) ?? 0) - (at.get(2) ?? 0))).toBeGreaterThanOrEqual(2 * D);
    expect(restWarnings(timeline, players, D, 20 * MIN)).toEqual([]);
  });

  it('keeps the composition order when it is already the best', () => {
    expect(
      proposeOrder({ order: [1, 2, 3, 4, 5], players: new Map(), courts: 2, duration: D, rest: 0 }),
    ).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps the matches already played at the start', () => {
    const order = proposeOrder({
      order: [5, 1, 2, 3, 4],
      players,
      courts: 1,
      duration: D,
      rest: 20 * MIN,
      keep: 1,
    });
    expect(order[0]).toBe(5);
  });

  it('accepts a new order only with every slot once and the started ones in place', () => {
    const matches = [
      { tieSlot: 1, status: 'FINISHED' },
      { tieSlot: 2, status: 'SCHEDULED' },
      { tieSlot: 3, status: 'SCHEDULED' },
    ] as Pick<Match, 'tieSlot' | 'status'>[];
    const { keep, valid } = keptSlots([1, 2, 3], matches);
    expect([keep, valid]).toEqual([1, true]);
    expect(validOrder([1, 3, 2], [1, 2, 3], keep)).toBe(true);
    expect(validOrder([3, 1, 2], [1, 2, 3], keep)).toBe(false);
    expect(validOrder([1, 2, 2], [1, 2, 3], keep)).toBe(false);
    expect(validOrder([1, 2], [1, 2, 3], keep)).toBe(false);
  });
});

describe('tie planner', () => {
  const event = { id: 'e', tournamentId: 't', name: 'Coupe', plannedDate: null } as Event;
  const court = (n: number): Court => ({ id: `c${n}`, number: n, active: true }) as Court;
  const entry = (id: string): DrawEntry => ({
    registrationId: id,
    seed: null,
    points: null,
    player: null,
    partner: null,
    team: { id, name: id },
  });
  const draw = (teams: string[], bracket: Draw['bracket'] = null): Draw => ({
    eventId: 'e',
    status: 'PUBLISHED',
    seedCount: 0,
    pools: bracket ? [] : [{ name: 'A', qualifiers: 0, entries: teams.map(entry) }],
    bracket,
    excludedRegistrationIds: [],
    createdAt: '2027-01-01T00:00:00Z',
    publishedAt: '2027-01-01T00:00:00Z',
  });
  const build = (teams: string[], bracket: Draw['bracket'] = null) => {
    let n = 0;
    return createTies({
      event,
      draw: draw(teams, bracket),
      slots,
      teams: new Map(teams.map((id) => [id, { id, name: id, clubName: null }])),
      firstTieNumber: 1,
      firstMatchNumber: 1,
      newId: () => `id-${++n}`,
      now: '2027-01-01T00:00:00Z',
    });
  };
  const tournament = {
    startsAt: '2027-03-01T18:00:00Z',
    minimumRestMinutes: 20,
    averageMatchMinutes: 25,
    playMode: 'SETS' as const,
  };

  it('places ties of different teams side by side and a team one tie at a time', () => {
    const { ties, matches } = build(['a', 'b', 'c', 'd']);
    const plan = planTies({
      tournament,
      events: [event],
      courts: [1, 2, 3, 4].map(court),
      ties,
      matches,
      rules: { simultaneousMatches: true, maxCourtsPerTie: 2 },
    });
    expect(plan.ties).toHaveLength(6);
    expect(plan.matches).toHaveLength(30);
    const placed = new Map(plan.ties.map((p) => [p.tieId, p]));
    const span = 3 * D;
    for (const a of ties) {
      for (const b of ties) {
        if (a.id >= b.id) continue;
        const shared = [a.teamA?.id, a.teamB?.id].some(
          (id) => id === b.teamA?.id || id === b.teamB?.id,
        );
        const sa = Date.parse(placed.get(a.id)?.startsAt ?? '');
        const sb = Date.parse(placed.get(b.id)?.startsAt ?? '');
        if (shared) expect(Math.abs(sa - sb)).toBeGreaterThanOrEqual(span + 20 * MIN);
        if (sa === sb) {
          const courts = new Set([
            ...(placed.get(a.id)?.courtIds ?? []),
            ...(placed.get(b.id)?.courtIds ?? []),
          ]);
          expect(courts.size).toBe(4);
        }
      }
    }
    const starts = [...new Set(plan.ties.map((p) => p.startsAt))];
    expect(starts).toHaveLength(3);
  });

  it('uses one court per tie in relay', () => {
    const { ties, matches } = build(['a', 'b']);
    const plan = planTies({
      tournament: { ...tournament, playMode: 'RELAY' },
      events: [event],
      courts: [1, 2, 3].map(court),
      ties,
      matches,
      rules: { simultaneousMatches: true, maxCourtsPerTie: null },
    });
    expect(plan.ties[0].courtIds).toEqual(['c1']);
    expect(new Set(plan.matches.map((m) => m.plannedCourtId))).toEqual(new Set(['c1']));
    expect(
      plan.matches.map(
        (m) => (Date.parse(m.plannedStartAt) - Date.parse(tournament.startsAt)) / MIN,
      ),
    ).toEqual([0, 25, 50, 75, 100]);
  });

  it('plays a knockout tie after the ties it comes from, with rest', () => {
    const bracket = {
      size: 4,
      slots: ['a', 'b', 'c', 'd'].map((id, i) => ({
        position: i + 1,
        entry: entry(id),
        qualifier: null,
        bye: false,
      })),
    } as Draw['bracket'];
    const { ties, matches } = build(['a', 'b', 'c', 'd'], bracket);
    const plan = planTies({
      tournament,
      events: [event],
      courts: [1, 2, 3, 4, 5, 6].map(court),
      ties,
      matches,
      rules: { simultaneousMatches: true, maxCourtsPerTie: 3 },
    });
    const final = ties.find((t) => t.sourceA !== null);
    const semis = ties.filter((t) => t !== final);
    expect(semis).toHaveLength(2);
    const startOf = (id: string) =>
      Date.parse(plan.ties.find((p) => p.tieId === id)?.startsAt ?? '');
    expect(startOf(semis[0].id)).toBe(startOf(semis[1].id));
    expect(startOf(final?.id ?? '') - startOf(semis[0].id)).toBe(2 * D + 20 * MIN);
  });
});
